from __future__ import annotations

import base64
import calendar
import hashlib
import hmac
import json
import os
import platform
import re
import uuid
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any

from .db import col
from .util import fail, today, valid_date

LICENSE_PREFIX = "NF1"
DEFAULT_MAX_USES = 2
DEFAULT_SLOTS = ("web", "mobile")
SLOTS = ("web", "mobile")
WARNING_DAYS = 7

def _load_shared_manifest() -> dict[str, Any]:
    candidate = Path(__file__).resolve().parents[2] / "generador-licencias" / "plans.json"
    if candidate.exists():
        try:
            return json.loads(candidate.read_text(encoding="utf-8"))
        except Exception:
            pass
    return {}


_SHARED_MANIFEST = _load_shared_manifest()

CONTACT = _SHARED_MANIFEST.get("contact") or {
    "email": "leijahector5@gmail.com",
    "phone": "8674718298",
    "whatsapp": "528674718298",
}

IMPLEMENTATION_PRICE = int(_SHARED_MANIFEST.get("implementation_price", 7500))
MONTHLY_RENT = int(_SHARED_MANIFEST.get("monthly_rent", 4597))
QUARTER_DISCOUNT = int(_SHARED_MANIFEST.get("quarter_discount", 2000))
YEAR_DISCOUNT = int(_SHARED_MANIFEST.get("year_discount", 3500))
EXTRA_COMPUTER_PRICE = int(_SHARED_MANIFEST.get("extra_computer_price", 1800))

LICENSE_PLANS: dict[str, dict[str, Any]] = {
    "mes": {
        "id": "mes",
        "name": "Primer mes",
        "months": 1,
        "price": IMPLEMENTATION_PRICE + MONTHLY_RENT,
        "renewal_price": MONTHLY_RENT,
        "renewal_name": "Renovación mensual",
        "includes": "Implementación y 1 renta",
        "renewal_includes": "1 mes de licencia y nube",
        "detail": "Arranque inmediato",
    },
    "trimestre": {
        "id": "trimestre",
        "name": "Primer trimestre",
        "months": 3,
        "price": IMPLEMENTATION_PRICE + MONTHLY_RENT * 3 - QUARTER_DISCOUNT,
        "renewal_price": MONTHLY_RENT * 3 - QUARTER_DISCOUNT,
        "renewal_name": "Renovación trimestral",
        "includes": "Implementación y 3 rentas",
        "renewal_includes": "3 meses con $2,000 de descuento",
        "detail": "3 meses con $2,000 de descuento",
    },
    "anio": {
        "id": "anio",
        "name": "Primer año",
        "months": 12,
        "price": IMPLEMENTATION_PRICE + MONTHLY_RENT * 12 - YEAR_DISCOUNT,
        "renewal_price": MONTHLY_RENT * 12 - YEAR_DISCOUNT,
        "renewal_name": "Renovación anual",
        "includes": "Implementación y 12 rentas",
        "renewal_includes": "12 meses con $3,500 de descuento",
        "detail": "Precio fijo durante todo el año",
    },
    "personalizado": {
        "id": "personalizado",
        "name": "Personalizado",
        "months": 1,
        "price": 0,
        "renewal_price": 0,
        "renewal_name": "Renovación a medida",
        "includes": "Plazo definido por el desarrollador",
        "renewal_includes": "Plazo definido por el desarrollador",
        "detail": "Pruebas, renovación o plazo a medida",
    },
    "trial": {
        "id": "trial",
        "name": "Prueba gratuita (7 días)",
        "months": 0,
        "days": 7,
        "price": 0,
        "renewal_price": 0,
        "renewal_name": "Fin de prueba",
        "includes": "Demo guiada por 7 días sin costo (1 uso por equipo)",
        "renewal_includes": "Activar plan mensual, trimestral o anual",
        "detail": "Prueba gratuita limitada a 1 activación por equipo",
    },
}

_DEVICE_FILE = Path(__file__).resolve().parent.parent / ".nova-device.json"


def license_secret() -> str:
    secret = os.getenv("LICENSE_SECRET") or os.getenv("JWT_SECRET") or ""
    if not secret:
        fail("Falta la clave de licencias en la configuración", 500)
    return secret


def normalize_device_code(value: Any) -> str:
    code = str(value or "").strip().upper().replace(" ", "")
    if not code.startswith("NF-"):
        fail("El código de computadora no es válido")
    body = code[3:].replace("-", "")
    if len(body) != 16 or any(ch not in "0123456789ABCDEF" for ch in body):
        fail("El código de computadora no es válido")
    return "NF-" + "-".join(body[i : i + 4] for i in range(0, 16, 4))


def device_identity(provided_code: str | None = None, *, label: str | None = None) -> dict[str, str]:
    """Identidad persistente y estable de esta computadora o dispositivo."""
    if provided_code and str(provided_code).strip():
        code = normalize_device_code(provided_code)
        return {
            "device_code": code,
            "device_label": str(label or platform.node() or "Computadora").strip()[:80],
        }

    if _DEVICE_FILE.exists():
        try:
            stored = json.loads(_DEVICE_FILE.read_text(encoding="utf-8"))
            code = normalize_device_code(stored.get("device_code"))
            return {"device_code": code, "device_label": platform.node() or "Computadora"}
        except Exception:
            pass

    mac = f"{uuid.getnode():012x}"
    machine_id = ""
    for candidate in ("/etc/machine-id", "/var/lib/dbus/machine-id"):
        try:
            machine_id = Path(candidate).read_text(encoding="utf-8").strip()
            if machine_id:
                break
        except Exception:
            continue

    seed = "|".join(
        [
            platform.node() or "",
            platform.system() or "",
            platform.machine() or "",
            mac,
            machine_id,
            os.environ.get("COMPUTERNAME", ""),
            os.environ.get("USERDOMAIN", ""),
        ]
    )
    digest = hashlib.sha256(seed.encode("utf-8")).hexdigest()[:16].upper()
    code = "NF-" + "-".join(digest[i : i + 4] for i in range(0, 16, 4))
    try:
        _DEVICE_FILE.write_text(
            json.dumps({"device_code": code, "created_at": datetime.now(timezone.utc).isoformat()}),
            encoding="utf-8",
        )
    except Exception:
        pass
    return {"device_code": code, "device_label": platform.node() or "Computadora"}


def _b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).decode("ascii").rstrip("=")


def _unb64url(data: str) -> bytes:
    padded = data + "=" * (-len(data) % 4)
    return base64.urlsafe_b64decode(padded.encode("ascii"))


def sign_payload(payload: dict[str, Any]) -> str:
    body = _b64url(json.dumps(payload, sort_keys=True, separators=(",", ":")).encode("utf-8"))
    sig = hmac.new(license_secret().encode("utf-8"), body.encode("ascii"), hashlib.sha256).digest()
    return f"{LICENSE_PREFIX}.{body}.{_b64url(sig)}"


def verify_token(token: str) -> dict[str, Any]:
    cleaned = re.sub(r"\s+", "", str(token or ""))
    parts = cleaned.split(".")
    if len(parts) != 3 or parts[0] != LICENSE_PREFIX:
        fail("El token de licencia no es válido")
    body, given_sig = parts[1], parts[2]
    expected_sig = _b64url(
        hmac.new(license_secret().encode("utf-8"), body.encode("ascii"), hashlib.sha256).digest()
    )
    if not hmac.compare_digest(given_sig, expected_sig):
        fail("El token de licencia no es válido o fue alterado")
    try:
        payload = json.loads(_unb64url(body).decode("utf-8"))
    except Exception:
        fail("El token de licencia no es válido")
    if not isinstance(payload, dict):
        fail("El token de licencia no es válido")
    try:
        payload["device_code"] = normalize_device_code(payload.get("device_code"))
        valid_date(payload.get("expires_at"), "vencimiento")
        payload["token_id"] = int(payload.get("token_id") or 0)
        payload["computers_count"] = max(1, int(payload.get("computers_count") or 1))
    except Exception:
        fail("El token de licencia no es válido")
    slots = payload.get("allowed_slots")
    if not isinstance(slots, list) or not slots or any(s not in SLOTS for s in slots):
        fail("El token de licencia no es válido")
    payload["allowed_slots"] = [s for s in SLOTS if s in slots]
    raw_web = payload.get("web_max_uses")
    raw_mob = payload.get("mobile_max_uses")
    payload["web_max_uses"] = (
        max(0, int(raw_web))
        if raw_web is not None
        else (payload["computers_count"] if "web" in payload["allowed_slots"] else 0)
    )
    payload["mobile_max_uses"] = (
        max(0, int(raw_mob))
        if raw_mob is not None
        else (1 if "mobile" in payload["allowed_slots"] else 0)
    )
    if payload["web_max_uses"] + payload["mobile_max_uses"] < 1:
        fail("El token de licencia no tiene equipos habilitados")
    try:
        payload["max_uses"] = max(1, int(payload.get("max_uses") or len(payload["allowed_slots"])))
    except Exception:
        payload["max_uses"] = max(1, len(payload["allowed_slots"]))
    payload["v"] = int(payload.get("v") or 1)
    payload["include_implementation"] = bool(payload.get("include_implementation", True))
    return payload


def add_months(day_str: str, months: int) -> str:
    y, m, d = [int(p) for p in day_str.split("-")]
    total = (m - 1) + int(months)
    ty = y + total // 12
    tm = (total % 12) + 1
    return f"{ty:04d}-{tm:02d}-{min(d, calendar.monthrange(ty, tm)[1]):02d}"


def days_until(expires_at: str) -> int:
    expiry = datetime.strptime(valid_date(expires_at, "vencimiento"), "%Y-%m-%d").date()
    return (expiry - date.fromisoformat(today())).days


def license_status(
    activated: bool,
    expires_at: str | None,
    *,
    expired_token: bool = False,
) -> dict[str, Any]:
    days = days_until(expires_at) if expires_at else None
    is_expired = bool(expired_token or (days is not None and days < 0))
    warning = activated and not is_expired and days is not None and days <= WARNING_DAYS
    message = None
    if not activated:
        message = "Activa tu licencia para usar el sistema."
    elif is_expired:
        message = "Tu licencia venció. Solicita una renovación al desarrollador."
    elif warning:
        message = (
            f"Tu licencia vence en {days} día(s). "
            f"Contacta al desarrollador para renovarla antes de que se bloquee el acceso."
        )
    return {
        "activated": activated and not is_expired,
        "expired": is_expired,
        "days_remaining": days,
        "warning": warning,
        "warning_message": message,
        "expires_at": expires_at,
        "contact": CONTACT,
    }


def verify_active_license_for_request(
    device_code_hdr: str | None = None,
    slot_hdr: str | None = None,
) -> None:
    """Valida que el equipo o tienda cuente con una licencia activa, vigente y no revocada."""
    if os.getenv("ENFORCE_LICENSE", "1") == "0":
        return

    clean_dev = (device_code_hdr or "").strip()
    clean_slot = (slot_hdr or "").strip()
    activations = col("license_activations")
    licenses = col("licenses")

    if clean_dev:
        code = normalize_device_code(clean_dev)
        flt: dict[str, Any] = {"device_code": code, "active": True}
        if clean_slot in SLOTS:
            flt["slot"] = clean_slot
        rows = list(activations.find(flt))
        for act in rows:
            lic = licenses.find_one({"_id": act.get("token_id")})
            exp = act.get("expires_at") or (lic or {}).get("expires_at")
            if lic and not lic.get("revoked") and exp and days_until(str(exp)) >= 0:
                return
        fail("Tu licencia está vencida, revocada o no activada en este equipo.", 403)

    for act in activations.find({"active": True}):
        lic = licenses.find_one({"_id": act.get("token_id")})
        exp = act.get("expires_at") or (lic or {}).get("expires_at")
        if lic and not lic.get("revoked") and exp and days_until(str(exp)) >= 0:
            return
    fail("La licencia del sistema está vencida, revocada o sin activar.", 403)
