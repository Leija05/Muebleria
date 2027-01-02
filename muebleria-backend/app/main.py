from __future__ import annotations

import asyncio
import html
import os
import time
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse, JSONResponse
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

    @application.get("/catalogo/{product_id}", response_class=HTMLResponse)
    def public_product_qr_page(product_id: int):
        from .db import by_id

        p = by_id("products", product_id)
        if not p or not p.get("active") or p.get("tutorial_session_id"):
            return HTMLResponse(
                "<!doctype html><html lang='es'><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'>"
                "<title>Producto no disponible · Nova Furniture</title>"
                "<body style='font-family:system-ui,sans-serif;background:#f8f5f0;color:#231d18;display:grid;place-items:center;min-height:100vh;padding:24px'>"
                "<div style='max-width:420px;background:#fff;border-radius:16px;padding:24px;text-align:center;border:1px solid #e7dfd5'>"
                "<h1 style='margin:0 0 8px;font-size:20px'>Mueble no disponible</h1>"
                "<p style='margin:0;color:#6b5e53;font-size:14px'>Este artículo ya no está activo en el catálogo.</p></div></body></html>",
                status_code=404,
            )

        biz = catalog._public_business_info()
        biz_name = html.escape(str(biz.get("name") or "Nova Furniture"))
        biz_city = html.escape(str(biz.get("city") or ""))
        biz_phone_raw = "".join(ch for ch in str(biz.get("phone") or "") if ch.isdigit())
        wa_prefix = "".join(ch for ch in str(biz.get("whatsapp_prefix") or "52") if ch.isdigit()) or "52"
        name = html.escape(str(p.get("name") or "Mueble"))
        model = html.escape(str(p.get("model") or ""))
        sku = html.escape(str(p.get("sku") or ""))
        material = html.escape(str(p.get("material") or ""))
        category = html.escape(str(p.get("category") or ""))
        cash = float(p.get("price_cash") or 0)
        credit = float(p.get("price_credit") or cash)
        biweekly = credit / 12.0 if credit > 0 else 0.0
        dims = f"{int(p.get('width_cm') or 0)} × {int(p.get('height_cm') or 0)} × {int(p.get('depth_cm') or 0)} cm"
        img_url = str(p.get("image_url") or "").strip()
        img_html = (
            f"<img src='{html.escape(img_url)}' alt='{name}' style='width:100%;max-height:280px;object-fit:cover;border-radius:14px;border:1px solid #e7dfd5;margin-bottom:16px'>"
            if img_url.startswith(("http://", "https://", "data:image/"))
            else ""
        )
        wa_text = f"Hola {biz.get('name') or 'Nova Furniture'}, me interesa el mueble {p.get('name')} ({p.get('sku')}) de ${cash:,.0f} MXN."
        from urllib.parse import quote
        wa_link = (
            f"https://wa.me/{wa_prefix}{biz_phone_raw}?text={quote(wa_text)}"
            if biz_phone_raw
            else "#"
        )
        wa_btn = (
            f"<a href='{wa_link}' style='display:block;text-align:center;background:#b4532a;color:#fff;text-decoration:none;font-weight:700;padding:14px 18px;border-radius:12px;margin-top:16px'>Cotizar por WhatsApp</a>"
            if biz_phone_raw
            else ""
        )
        page_html = f"""<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>{name} · {biz_name}</title>
</head>
<body style="margin:0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#f8f5f0;color:#231d18;padding:18px">
  <main style="max-width:480px;margin:0 auto;background:#fffdf9;border:1px solid #e5ddd3;border-radius:20px;padding:20px;box-shadow:0 12px 30px rgba(35,29,24,.08)">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;border-bottom:1px solid #efe8df;padding-bottom:12px;margin-bottom:16px">
      <div>
        <div style="font-size:11px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:#b4532a">{biz_name}</div>
        <div style="font-size:12px;color:#6b5e53">{biz_city}</div>
      </div>
      <span style="font-size:11px;font-weight:700;background:#f3ece3;padding:5px 10px;border-radius:999px">SKU {sku}</span>
    </div>
    {img_html}
    <h1 style="margin:0 0 4px;font-size:22px;line-height:1.2">{name}</h1>
    <p style="margin:0 0 14px;font-size:13px;color:#6b5e53">{category}{(' · ' + model) if model else ''}{(' · ' + material) if material else ''}</p>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:14px">
      <div style="background:#f8f5f0;border:1px solid #e7dfd5;border-radius:14px;padding:12px">
        <div style="font-size:11px;font-weight:700;color:#6b5e53;text-transform:uppercase">Precio de contado</div>
        <div style="font-size:26px;font-weight:900;color:#231d18;margin-top:2px">${cash:,.0f} <span style="font-size:12px;font-weight:700">MXN</span></div>
      </div>
      <div style="background:#fff6ef;border:1px solid #f0d7c4;border-radius:14px;padding:12px">
        <div style="font-size:11px;font-weight:700;color:#933e23;text-transform:uppercase">A crédito</div>
        <div style="font-size:19px;font-weight:800;color:#b4532a;margin-top:2px">12 × ${biweekly:,.0f}</div>
        <div style="font-size:11px;color:#6b5e53">Quincenales · Total ${credit:,.0f}</div>
      </div>
    </div>
    <div style="background:#fff;border:1px solid #e7dfd5;border-radius:12px;padding:10px 12px;font-size:13px;display:flex;justify-content:space-between">
      <span style="color:#6b5e53;font-weight:600">Medidas (Ancho × Alto × Fondo)</span>
      <strong style="font-variant-numeric:tabular-nums">{dims}</strong>
    </div>
    {wa_btn}
  </main>
</body>
</html>"""
        return HTMLResponse(page_html)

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
