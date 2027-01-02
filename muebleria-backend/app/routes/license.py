from __future__ import annotations

import hashlib
import re
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Request

from ..db import col, find, insert, tx
from ..licenses import (
    CONTACT,
    EXTRA_COMPUTER_PRICE,
    LICENSE_PLANS,
    SLOTS,
    WARNING_DAYS,
    days_until,
    device_identity,
    license_status,
    verify_token,
)
from ..util import fail, valid_date

router = APIRouter()


def _active_activation(device_code: str, slot: str) -> dict[str, Any] | None:
    rows = find(
        "license_activations",
        {"device_code": device_code, "slot": slot, "active": True},
        sort=[("_id", -1)],
        limit=1,
    )
    return rows[0] if rows else None


def _status_for(device_code: str, slot: str, *, include_customer: bool = False) -> dict[str, Any]:
    activation = _active_activation(device_code, slot)
    if not activation:
        return {
            **license_status(False, None),
            "device_code": device_code,
            "slot": slot,
            "license_id": None,
            "plan": None,
            "token_id": None,
            "uses": None,
            "max_uses": None,
        }
    lic = col("licenses").find_one({"_id": activation["token_id"]})
    lic_out = dict(lic) if lic else None
    revoked = bool(lic_out and lic_out.get("revoked"))
    status = license_status(
        True,
        activation.get("expires_at"),
        expired_token=revoked,
    )
    web_devices = list(lic_out.get("used_web_devices") or []) if lic_out else []
    mob_devices = list(lic_out.get("used_mobile_devices") or []) if lic_out else []
    web_max = int(lic_out.get("web_max_uses") or lic_out.get("computers_count") or 1) if lic_out else 1
    mob_max = int(lic_out.get("mobile_max_uses") or (1 if "mobile" in (lic_out.get("allowed_slots") or []) else 0)) if lic_out else 1
    return {
        **status,
        "device_code": device_code,
        "slot": slot,
        "license_id": activation.get("license_id"),
        "plan": LICENSE_PLANS.get(activation.get("plan_id") or "", {}).get("name") or activation.get("plan_id"),
        "token_id": activation.get("token_id"),
        "uses": len(lic_out.get("used_slots", [])) if lic_out else None,
        "max_uses": lic_out.get("max_uses") if lic_out else None,
        "web_uses": len(web_devices),
        "web_max_uses": web_max,
        "mobile_uses": len(mob_devices),
        "mobile_max_uses": mob_max,
        "computers_count": int(lic_out.get("computers_count") or activation.get("computers_count") or 1) if lic_out else 1,
        "customer": lic_out.get("customer") if (lic_out and include_customer) else None,
    }


@router.get("/license/plans")
def get_license_plans():
    return {
        "plans": list(LICENSE_PLANS.values()),
        "extra_computer_price": EXTRA_COMPUTER_PRICE,
        "contact": CONTACT,
        "warning_days": WARNING_DAYS,
    }


@router.get("/license/device")
def get_device_code(slot: str = "web", device_code: str | None = None):
    identity = device_identity(device_code)
    return {
        **identity,
        **_status_for(identity["device_code"], slot if slot in SLOTS else "web"),
        "plans": list(LICENSE_PLANS.values()),
        "extra_computer_price": EXTRA_COMPUTER_PRICE,
        "contact": CONTACT,
    }


@router.get("/license/status")
def get_license_status(slot: str = "web", device_code: str | None = None):
    identity = device_identity(device_code)
    return _status_for(identity["device_code"], slot if slot in SLOTS else "web")


@router.post("/license/activate")
async def activate_license(request: Request):
    b = await request.json()
    raw_token = re.sub(r"\s+", "", str(b.get("token") or ""))
    payload = verify_token(raw_token)
    slot = b.get("slot") or "web"
    if slot not in SLOTS:
        fail("Tipo de activación no válido")

    identity = device_identity(b.get("device_code"), label=b.get("device_label"))
    device_code = identity["device_code"]

    web_max_limit = int(payload.get("web_max_uses") or 0)
    mob_max_limit = int(payload.get("mobile_max_uses") or 0)
    effective_token_id = int(payload.get("token_id") or 0)
    if effective_token_id <= 0:
        # Tokens firmados offline o sin id numérico reciben un identificador determinista único
        effective_token_id = int(hashlib.sha256(raw_token.encode("utf-8")).hexdigest()[:12], 16)

    def _run(session):
        expires_at = valid_date(payload["expires_at"], "vencimiento")
        if days_until(expires_at) < 0:
            fail("El token de licencia ya venció")

        allowed = payload["allowed_slots"]
        if slot not in allowed:
            fail(f"Este token no permite activaciones de tipo {slot}")

        lic_doc = col("licenses").find_one({"_id": effective_token_id}, session=session)
        if not lic_doc:
            # Auto-registra tokens criptográficamente válidos (HMAC verificado) emitidos en modo offline o en otra BD
            now_init = datetime.now(timezone.utc)
            plan_meta = LICENSE_PLANS.get(str(payload.get("plan_id") or ""), {})
            new_lic = {
                "_id": effective_token_id,
                "token_id": effective_token_id,
                "device_code": payload["device_code"],
                "plan_id": payload.get("plan_id") or payload.get("license_id") or "personalizado",
                "plan_name": plan_meta.get("name") or payload.get("plan_id") or "Personalizado",
                "include_implementation": bool(payload.get("include_implementation", True)),
                "computers_count": int(payload.get("computers_count") or 1),
                "web_max_uses": web_max_limit,
                "mobile_max_uses": mob_max_limit,
                "max_uses": int(payload["max_uses"]),
                "allowed_slots": allowed,
                "expires_at": expires_at,
                "customer": payload.get("customer"),
                "used_slots": [],
                "used_web_devices": [],
                "used_mobile_devices": [],
                "revoked": False,
                "auto_registered": True,
                "created_at": now_init,
            }
            col("licenses").insert_one(new_lic, session=session)
            lic_doc = new_lic

        if lic_doc.get("revoked"):
            fail("Esta licencia fue revocada")

        if str(payload.get("plan_id") or "") == "trial":
            prior_trial = col("license_activations").find_one(
                {
                    "device_code": device_code,
                    "plan_id": "trial",
                    "token_id": {"$ne": effective_token_id},
                },
                session=session,
            )
            if prior_trial:
                fail("Este equipo ya utilizó su licencia de prueba gratuita")

        eff_web_max = int(lic_doc.get("web_max_uses") if lic_doc.get("web_max_uses") is not None else web_max_limit)
        eff_mob_max = int(lic_doc.get("mobile_max_uses") if lic_doc.get("mobile_max_uses") is not None else mob_max_limit)

        if slot == "web":
            if eff_web_max <= 0:
                fail("Este token no permite activaciones en Web / Escritorio")
            if eff_web_max == 1 and payload["device_code"] != device_code:
                fail("Este token fue generado para otra computadora")
        else:
            if eff_mob_max <= 0:
                fail("Este token no permite activaciones en app móvil")
            if eff_mob_max == 1 and eff_web_max == 0 and payload["device_code"] != device_code:
                fail("Este token fue generado para otro dispositivo móvil")

        used_slots = [s for s in lic_doc.get("used_slots", []) if s in allowed]
        used_web_devices = [str(x) for x in (lic_doc.get("used_web_devices") or []) if x]
        used_mob_devices = [str(x) for x in (lic_doc.get("used_mobile_devices") or []) if x]

        already = col("license_activations").find_one(
            {"token_id": effective_token_id, "slot": slot, "device_code": device_code},
            session=session,
        )
        if not already:
            if slot == "web":
                if device_code not in used_web_devices and len(used_web_devices) >= eff_web_max:
                    fail(f"Este token ya alcanzó el máximo de {eff_web_max} computadora(s) permitida(s)")
                if device_code not in used_web_devices:
                    used_web_devices.append(device_code)
            else:
                if device_code not in used_mob_devices and len(used_mob_devices) >= eff_mob_max:
                    fail(f"Este token ya alcanzó el máximo de {eff_mob_max} dispositivo(s) móvil(es) permitido(s)")
                if device_code not in used_mob_devices:
                    used_mob_devices.append(device_code)

            if slot not in used_slots:
                other_slots = [s for s in used_slots if s != slot]
                if len(other_slots) >= int(payload["max_uses"]):
                    fail("Este token ya alcanzó el máximo de usos permitidos")
                used_slots = list(dict.fromkeys([*used_slots, slot]))

            col("licenses").update_one(
                {"_id": effective_token_id},
                {
                    "$set": {
                        "used_slots": used_slots,
                        "used_web_devices": used_web_devices,
                        "used_mobile_devices": used_mob_devices,
                        "last_used_at": datetime.now(timezone.utc),
                    }
                },
                session=session,
            )

        now = datetime.now(timezone.utc)
        col("license_activations").update_many(
            {"device_code": device_code, "slot": slot, "active": True, "token_id": {"$ne": effective_token_id}},
            {"$set": {"active": False, "deactivated_at": now}},
            session=session,
        )
        if already:
            col("license_activations").update_one(
                {"_id": already["_id"]},
                {
                    "$set": {
                        "active": True,
                        "last_seen_at": now,
                        "expires_at": expires_at,
                        "computers_count": int(payload.get("computers_count") or 1),
                    }
                },
                session=session,
            )
        else:
            insert(
                "license_activations",
                {
                    "token_id": effective_token_id,
                    "license_id": payload.get("license_id"),
                    "plan_id": payload.get("plan_id"),
                    "computers_count": int(payload.get("computers_count") or 1),
                    "device_code": device_code,
                    "device_label": identity.get("device_label"),
                    "slot": slot,
                    "expires_at": expires_at,
                    "active": True,
                    "activated_at": now,
                    "last_seen_at": now,
                },
                session=session,
            )

    tx(_run)
    return _status_for(device_code, slot, include_customer=True)
