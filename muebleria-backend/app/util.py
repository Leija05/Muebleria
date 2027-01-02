from __future__ import annotations

import math
import os
import re
from datetime import datetime, timedelta, timezone
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from typing import Any
from zoneinfo import ZoneInfo

import bcrypt
import jwt
from fastapi import Depends, Request

from .db import by_id


class HttpError(Exception):
    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status
        self.message = message


def fail(message: str, status: int = 400):
    raise HttpError(status, message)


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt(rounds=10)).decode("utf-8")


def verify_password(password: str, password_hash: str) -> bool:
    if not password or not password_hash:
        return False
    try:
        return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))
    except Exception:
        return False


def get_tenant_id(user: dict[str, Any] | None = None) -> str:
    raw = (user or {}).get("tenant_id") or os.getenv("DEFAULT_TENANT_ID") or "default"
    clean = re.sub(r"[^a-zA-Z0-9_-]", "", str(raw).strip().lower())
    return clean or "default"


def sign_token(user_id: int, token_version: int = 0, tenant_id: str | None = None) -> str:
    secret = os.getenv("JWT_SECRET", "")
    if not secret:
        raise RuntimeError("Falta JWT_SECRET en el archivo .env")
    now = datetime.now(timezone.utc)
    payload = {
        "id": user_id,
        "tv": int(token_version),
        "tid": get_tenant_id({"tenant_id": tenant_id} if tenant_id else None),
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(hours=12)).timestamp()),
    }
    return jwt.encode(payload, secret, algorithm="HS256")


def cents(n: Any) -> int:
    if isinstance(n, bool) or n is None or n == "":
        return 0
    try:
        d = n if isinstance(n, Decimal) else Decimal(str(n).strip())
        if not d.is_finite():
            return 0
        return int((d * Decimal("100")).quantize(Decimal("1"), rounding=ROUND_HALF_UP))
    except (InvalidOperation, ValueError, TypeError):
        return 0


def money(c: int | float) -> float:
    return round(float(c) / 100.0, 2)


def total(rows: list[dict[str, Any]], field: str) -> float:
    return money(sum(cents(r.get(field, 0)) for r in rows))


def num(value: Any, name: str, *, min_val: float = 0, integer: bool = False) -> float | int:
    if value == "" or value is None or isinstance(value, bool):
        fail(f"Valor no válido: {name}")
    try:
        n = float(value)
    except (TypeError, ValueError):
        fail(f"Valor no válido: {name}")
    if not math.isfinite(n) or n < min_val:
        fail(f"Valor no válido: {name}")
    if integer:
        if not n.is_integer():
            fail(f"Valor no válido: {name}")
        return int(n)
    return n


def text(value: Any, name: str) -> str:
    if not isinstance(value, str) or not value.strip():
        fail(f"Falta: {name}")
    return value.strip()


def opt(value: Any) -> str | None:
    if isinstance(value, str) and value.strip():
        return value.strip()
    return None


def one_of(value: Any, choices: list[str], name: str) -> str:
    if value not in choices:
        fail(f"Valor no válido: {name}")
    return str(value)


def method(value: Any) -> str:
    return one_of(value or "efectivo", ["efectivo", "tarjeta", "transferencia"], "forma de pago")


async def read_json_dict(request: Request) -> dict[str, Any]:
    try:
        data = await request.json()
    except Exception:
        fail("Cuerpo JSON no válido")
    if not isinstance(data, dict):
        fail("El cuerpo de la petición debe ser un objeto JSON")
    return data


def valid_date(value: Any, name: str) -> str:
    if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
        fail(f"Fecha no válida: {name}")
    try:
        datetime.strptime(value, "%Y-%m-%d")
    except ValueError:
        fail(f"Fecha no válida: {name}")
    return value


def like(value: Any) -> dict[str, Any]:
    escaped = re.escape(str(value or ""))
    return {"$regex": escaped, "$options": "i"}


def today() -> str:
    tz_name = os.getenv("TZ_NEGOCIO", "America/Matamoros")
    try:
        tz = ZoneInfo(tz_name)
        return datetime.now(tz).strftime("%Y-%m-%d")
    except Exception:
        return datetime.now(timezone.utc).strftime("%Y-%m-%d")


def add_days(day_str: str, n: int) -> str:
    dt = datetime.strptime(day_str[:10], "%Y-%m-%d") + timedelta(days=n)
    return dt.strftime("%Y-%m-%d")


def get_current_user(request: Request) -> dict[str, Any]:
    auth_header = request.headers.get("authorization", "")
    token = auth_header.replace("Bearer ", "", 1).strip()
    if not token:
        fail("Sesión no válida", 401)
    secret = os.getenv("JWT_SECRET", "")
    try:
        payload = jwt.decode(token, secret, algorithms=["HS256"])
        user_id = payload.get("id")
    except Exception:
        fail("Sesión no válida", 401)

    user = by_id("users", user_id)
    if not user or not user.get("active"):
        fail("Sesión no válida", 401)
    if int(payload.get("tv") or 0) != int(user.get("token_version") or 0):
        fail("Sesión no válida", 401)
    from .licenses import verify_active_license_for_request

    verify_active_license_for_request(
        request.headers.get("x-device-code"),
        request.headers.get("x-license-slot"),
    )
    return {
        "id": user["id"],
        "name": user["name"],
        "role": user["role"],
        "commission_pct": user.get("commission_pct", 0),
    }


def require_roles(*roles: str):
    """El administrador siempre pasa. Sin roles = solo administrador."""
    def _dep(user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
        if user["role"] == "admin" or user["role"] in roles:
            return user
        fail("No tienes permiso para esta acción", 403)
    return _dep
