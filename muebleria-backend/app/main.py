from __future__ import annotations

import asyncio
import os
import time
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pymongo.errors import DuplicateKeyError

from .db import col, create_indexes, out
from . import storage
from .routes import ai, ai_actions, catalog, cfdi, delivery_routes, geo, license, ops, sales, settings
from .tutorial_sessions import cleanup_expired_tutorial_sessions
from .util import HttpError, fail, get_tenant_id, read_json_dict, sign_token, verify_password

# Freno sencillo contra intentos repetidos de contraseña (acotado por TTL y tamaño)
_attempts: dict[str, dict[str, Any]] = {}
_ATTEMPT_WINDOW_MS = 15 * 60_000
_ATTEMPTS_MAX_KEYS = 2000


def _prune_attempts(now_ms: float) -> None:
    if len(_attempts) <= 500:
        return
    expired = [k for k, v in _attempts.items() if now_ms - v["first"] >= _ATTEMPT_WINDOW_MS]
    for k in expired:
        _attempts.pop(k, None)
    while len(_attempts) >= _ATTEMPTS_MAX_KEYS:
        oldest_key = min(_attempts, key=lambda k: _attempts[k]["first"])
        _attempts.pop(oldest_key, None)


async def _tutorial_cleanup_loop() -> None:
    while True:
        await asyncio.sleep(15 * 60)
        try:
            cleanup_expired_tutorial_sessions()
        except Exception as exc:
            print(f"[tutorial] Error en limpieza automática: {exc}")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    jwt_sec = os.getenv("JWT_SECRET", "")
    if not jwt_sec:
        raise RuntimeError("Falta JWT_SECRET en el archivo .env")
    lic_sec = os.getenv("LICENSE_SECRET", "")
    if not lic_sec or lic_sec == jwt_sec:
        print("[security] AVISO: define LICENSE_SECRET distinta de JWT_SECRET en entorno de producción.")
    if os.getenv("CORS_ORIGINS", "*") == "*":
        print("[security] AVISO: CORS_ORIGINS='*' activo; restringe dominios en producción.")
    try:
        create_indexes()
        cleanup_expired_tutorial_sessions()
    except Exception as exc:
        print(f"[startup] Advertencia inicializando MongoDB: {exc}")
    task = asyncio.create_task(_tutorial_cleanup_loop())
    try:
        yield
    finally:
        task.cancel()


def create_app() -> FastAPI:
    application = FastAPI(title="Nova Furniture API", version="2.0.0", lifespan=lifespan)

    raw_origins = os.getenv("CORS_ORIGINS", "*")
    origins = ["*"] if raw_origins == "*" else [o.strip() for o in raw_origins.split(",") if o.strip()]
    application.add_middleware(
        CORSMiddleware,
        allow_origins=origins,
        allow_credentials=False,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @application.exception_handler(HttpError)
    async def http_error_handler(_req: Request, exc: HttpError):
        return JSONResponse(status_code=exc.status, content={"error": exc.message})

    @application.exception_handler(DuplicateKeyError)
    async def duplicate_key_handler(_req: Request, _exc: DuplicateKeyError):
        return JSONResponse(status_code=400, content={"error": "Ese registro ya existe"})

    @application.exception_handler(Exception)
    async def unhandled_handler(_req: Request, exc: Exception):
        print(f"[error] {exc}")
        return JSONResponse(status_code=500, content={"error": "Error interno"})

    @application.get("/")
    @application.get("/health")
    @application.get("/api/health")
    def health():
        return {"ok": True, "engine": "python-fastapi"}

    @application.post("/api/login")
    async def login(request: Request):
        b = await read_json_dict(request)
        raw_user = b.get("username")
        username = raw_user if isinstance(raw_user, str) else ""
        client_ip = request.client.host if request.client else "unknown"
        key = f"{client_ip}|{username}"
        now_ms = time.time() * 1000.0
        _prune_attempts(now_ms)
        a = _attempts.get(key)
        if a and a["count"] >= 8 and now_ms - a["first"] < _ATTEMPT_WINDOW_MS:
            fail("Demasiados intentos, espera 15 minutos", 429)

        u = out(col("users").find_one({"username": username, "active": True})) if username else None
        if not u or not verify_password(str(b.get("password") or ""), str(u.get("password_hash") or "")):
            fresh = not a or (now_ms - a["first"] >= _ATTEMPT_WINDOW_MS)
            _attempts[key] = {"count": 1, "first": now_ms} if fresh else {"count": a["count"] + 1, "first": a["first"]}
            fail("Usuario o contraseña incorrectos", 401)

        _attempts.pop(key, None)
        tenant_id = get_tenant_id(u)
        return {
            "token": sign_token(int(u["id"]), int(u.get("token_version") or 0), tenant_id=tenant_id),
            "user": {
                "id": u["id"],
                "name": u["name"],
                "role": u["role"],
                "tenant_id": tenant_id,
                "tutorial_pending": bool(u.get("tutorial_pending", False)),
            },
        }

    for r in (
        license.router,
        catalog.router,
        sales.router,
        ops.router,
        delivery_routes.router,
        settings.router,
        ai.router,
        ai_actions.router,
        geo.router,
        cfdi.router,
        storage.router,
    ):
        application.include_router(r, prefix="/api")

    return application


app = create_app()
