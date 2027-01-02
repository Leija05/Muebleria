from __future__ import annotations

import os
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, Request

from ..audit import log_audit
from ..db import col, find, insert, next_id, out, reload_env
from ..demo_data import DEMO_CUSTOMERS, DEMO_PRODUCTS
from ..notifications import notify_admins
from ..storage import decrypt_secret, encrypt_secret
from .geo import geocode_address, parse_coords
from ..tutorial_sessions import cleanup_tutorial_session, start_tutorial_session
from ..util import (
    add_days,
    fail,
    get_current_user,
    hash_password,
    num,
    opt,
    require_roles,
    today,
    verify_password,
)

router = APIRouter()

AI_PROVIDER_LIST = ("gemini", "openai", "groq", "cohere")

DEFAULT_SETTINGS = {
    "name": "Nova Furniture",
    "legalName": "Nova Furniture S.A. de C.V.",
    "address": "Av. Niños Héroes #2021",
    "city": "Nuevo Laredo, Tamps.",
    "branch_lat": None,
    "branch_lng": None,
    "phone": "867-104-81-42",
    "lateInterest": "3% mensual sobre saldo vencido",
    "late_fee_pct_monthly": 0.0,
    "apartado_valid_days": 30,
    "creditTerms": "El cliente puede liquidar anticipadamente sin penalización.",
    "warranty": "12 meses contra defectos de fabricación en estructura y herrajes.",
    "privacy": "Sus datos se usan para la operacion, credito, entrega y garantia.",
    "seller_max_discount_pct": 10,
    "quote_valid_days": 15,
    "whatsapp_prefix": "52",
    "public_catalog_url": "",
    "schedule_hours": "Lunes a sábado 10:00am a 7:00pm",
    "ai_provider": "auto",
    "ai_api_key": "",
    "ai_keys": {},
    "fiscal_profile": {
        "rfc": "",
        "razon_social": "",
        "regimen_fiscal": "601",
        "cp_expedicion": "88000",
        "iva_pct": 16,
        "pac_provider": "",
    },
}


@router.post("/tutorial/session/start")
def api_tutorial_start(user: dict[str, Any] = Depends(get_current_user)):
    return start_tutorial_session(user["id"])


@router.post("/tutorial/session/cleanup")
async def api_tutorial_cleanup(request: Request, user: dict[str, Any] = Depends(get_current_user)):
    b = await request.json() if (await request.body()) else {}
    return cleanup_tutorial_session(b.get("session_id"), user["id"])


@router.post("/tutorial/complete")
def api_tutorial_complete(user: dict[str, Any] = Depends(get_current_user)):
    col("users").update_one(
        {"_id": user["id"]},
        {"$set": {"tutorial_pending": False, "tutorial_completed_at": datetime.now(timezone.utc)}},
    )
    return {"ok": True}


def _mask_key(key: str | None) -> str:
    clean = str(key or "").strip()
    return f"••••••••{clean[-4:]}" if clean else ""


def _env_key_for(provider: str) -> str:
    if provider == "gemini":
        return (os.getenv("GOOGLE_API_KEY") or os.getenv("GEMINI_API_KEY") or "").strip()
    if provider == "openai":
        return (os.getenv("OPENAI_API_KEY") or "").strip()
    if provider == "groq":
        return (os.getenv("GROQ_API_KEY") or "").strip()
    if provider == "cohere":
        return (os.getenv("COHERE_API_KEY") or "").strip()
    return ""


def _provider_meta(provider: str) -> tuple[str, str]:
    meta = {
        "gemini": ("Google Gemini", "gemini-2.5-flash"),
        "openai": ("OpenAI", "gpt-4o-mini"),
        "groq": ("Groq Vision", "meta-llama/llama-4-scout-17b-16e-instruct"),
        "cohere": ("Cohere", "command-a-vision-07-2025"),
    }
    return meta.get(provider, (provider, ""))


def env_providers() -> dict[str, bool]:
    return {k: bool(_env_key_for(k)) for k in AI_PROVIDER_LIST}


def build_ai_providers_status(stored: dict[str, Any] | None = None) -> dict[str, dict[str, Any]]:
    stored = stored or {}
    db_keys: dict[str, str] = {}
    raw_map = stored.get("ai_keys")
    if isinstance(raw_map, dict):
        for k, v in raw_map.items():
            if k in AI_PROVIDER_LIST and isinstance(v, str) and v.strip():
                dec = decrypt_secret(v.strip())
                if dec:
                    db_keys[k] = dec
    # Backwards compatibility for legacy single ai_api_key
    legacy_key = decrypt_secret(str(stored.get("ai_api_key") or "").strip())
    if legacy_key:
        legacy_prov = stored.get("ai_provider")
        target = legacy_prov if legacy_prov in AI_PROVIDER_LIST else "gemini"
        db_keys.setdefault(target, legacy_key)

    status_map: dict[str, dict[str, Any]] = {}
    for prov in AI_PROVIDER_LIST:
        label, default_model = _provider_meta(prov)
        db_val = db_keys.get(prov, "")
        env_val = _env_key_for(prov)
        has_db = bool(db_val)
        has_env = bool(env_val)
        if has_db and has_env:
            source = "both"
        elif has_db:
            source = "database"
        elif has_env:
            source = "env"
        else:
            source = "none"
        effective_key = db_val or env_val
        status_map[prov] = {
            "id": prov,
            "label": label,
            "default_model": default_model,
            "configured": has_db or has_env,
            "has_db_key": has_db,
            "has_env_key": has_env,
            "source": source,
            "masked_key": _mask_key(effective_key),
            "db_masked_key": _mask_key(db_val),
            "env_masked_key": _mask_key(env_val),
        }
    return status_map


def available_providers(stored: dict[str, Any] | None = None) -> list[str]:
    status_map = build_ai_providers_status(stored)
    return [k for k in AI_PROVIDER_LIST if status_map[k]["configured"]]


DEFAULT_BRANCH_COORDS = {"lat": 27.48149, "lng": -99.5191}
LEGACY_DEFAULT_BRANCH_COORDS = {"lat": 27.4858, "lng": -99.5075}


def _is_default_ninos_heroes_address(merged: dict[str, Any]) -> bool:
    addr = str(merged.get("address") or "").lower()
    city = str(merged.get("city") or "").lower()
    return ("niños héroes" in addr or "ninos heroes" in addr) and "2021" in addr and "nuevo laredo" in city


def _is_legacy_fallback_coords(coords: dict[str, float] | None) -> bool:
    if not coords:
        return False
    return (
        abs(coords["lat"] - LEGACY_DEFAULT_BRANCH_COORDS["lat"]) < 0.00025
        and abs(coords["lng"] - LEGACY_DEFAULT_BRANCH_COORDS["lng"]) < 0.00025
    )


def branch_location() -> dict[str, Any]:
    stored = out(col("settings").find_one({"_id": 1})) or {}
    merged = {**DEFAULT_SETTINGS, **stored}
    address = ", ".join(x for x in [merged.get("address"), merged.get("city")] if x)
    coords = parse_coords({"lat": merged.get("branch_lat"), "lng": merged.get("branch_lng")})
    is_default_addr = _is_default_ninos_heroes_address(merged)

    if is_default_addr and (not coords or _is_legacy_fallback_coords(coords)):
        coords = dict(DEFAULT_BRANCH_COORDS)
        if stored and _is_legacy_fallback_coords(parse_coords({"lat": stored.get("branch_lat"), "lng": stored.get("branch_lng")})):
            col("settings").update_one(
                {"_id": 1},
                {"$set": {"branch_lat": coords["lat"], "branch_lng": coords["lng"]}},
                upsert=True,
            )

    if not coords and address:
        found = geocode_address(address)
        if found:
            coords = {"lat": found["lat"], "lng": found["lng"]}
            col("settings").update_one(
                {"_id": 1},
                {"$set": {"branch_lat": coords["lat"], "branch_lng": coords["lng"]}},
                upsert=True,
            )
    if not coords and "nuevo laredo" in address.lower():
        coords = dict(DEFAULT_BRANCH_COORDS)
    return {
        "lat": coords["lat"] if coords else None,
        "lng": coords["lng"] if coords else None,
        "address": address,
        "city": merged.get("city") or "",
    }


@router.get("/settings")
def get_settings(user: dict[str, Any] = Depends(get_current_user)):
    reload_env()
    stored = out(col("settings").find_one({"_id": 1})) or {}
    branch = branch_location()
    is_admin = user.get("role") == "admin"
    excluded = {"rfc", "regimen_fiscal", "cp_expedicion", "iva_pct", "pac_provider", "ai_keys", "brand_color", "ai_model"}
    safe_stored = {k: v for k, v in stored.items() if k not in excluded}
    status_map = build_ai_providers_status(stored)
    base = {
        **DEFAULT_SETTINGS,
        **safe_stored,
        "branch_lat": branch["lat"],
        "branch_lng": branch["lng"],
        "id": 1,
    }
    if is_admin:
        base.update(
            {
                "ai_keys": {},
                "ai_api_key": _mask_key(decrypt_secret(stored.get("ai_api_key"))),
                "has_ai_api_key": any(v["has_db_key"] for v in status_map.values()),
                "ai_providers_available": [k for k, v in status_map.items() if v["configured"]],
                "ai_providers_status": status_map,
            }
        )
    else:
        base.pop("ai_api_key", None)
        base.pop("ai_provider", None)
        base.pop("fiscal_profile", None)
    return base


@router.put("/settings")
async def update_settings(request: Request, user: dict[str, Any] = Depends(require_roles())):
    reload_env()
    b = await request.json()
    stored = out(col("settings").find_one({"_id": 1})) or {}
    coords = parse_coords({"lat": b.get("branch_lat"), "lng": b.get("branch_lng")})

    # Per-provider key dictionary in DB (always decrypted in memory, encrypted on write)
    next_ai_keys: dict[str, str] = {}
    existing_map = stored.get("ai_keys")
    if isinstance(existing_map, dict):
        for k, v in existing_map.items():
            if k in AI_PROVIDER_LIST and isinstance(v, str) and v.strip():
                next_ai_keys[k] = encrypt_secret(decrypt_secret(v.strip()))

    raw_key = str(b.get("ai_api_key") or "").strip()
    if b.get("ai_api_key_clear"):
        ai_key = ""
    elif raw_key and not raw_key.startswith("••••"):
        ai_key = encrypt_secret(raw_key)
    else:
        ai_key = stored.get("ai_api_key") or ""

    prov = b.get("ai_provider")
    if prov not in ("auto", "groq", "cohere", "gemini", "openai"):
        prov = stored.get("ai_provider") or DEFAULT_SETTINGS["ai_provider"]

    # Update individual keys
    keys_update = b.get("ai_keys_update")
    if isinstance(keys_update, dict):
        for k, val in keys_update.items():
            if k in AI_PROVIDER_LIST and isinstance(val, str):
                cleaned = val.strip()
                if cleaned and not cleaned.startswith("••••"):
                    next_ai_keys[k] = encrypt_secret(cleaned)

    # Clear individual keys
    keys_clear = b.get("ai_keys_clear")
    if isinstance(keys_clear, list):
        for k in keys_clear:
            if k in AI_PROVIDER_LIST:
                next_ai_keys.pop(k, None)
                if stored.get("ai_provider") == k or (k == "gemini" and stored.get("ai_provider") in (None, "auto", "gemini")):
                    ai_key = ""

    next_address = opt(b.get("address")) or stored.get("address") or DEFAULT_SETTINGS["address"]
    next_city = opt(b.get("city")) or stored.get("city") or DEFAULT_SETTINGS["city"]
    address_changed = (
        ("address" in b and next_address != (stored.get("address") or DEFAULT_SETTINGS["address"]))
        or ("city" in b and next_city != (stored.get("city") or DEFAULT_SETTINGS["city"]))
    )
    coords_explicitly_cleared = (
        ("branch_lat" in b or "branch_lng" in b)
        and b.get("branch_lat") in (None, "")
        and b.get("branch_lng") in (None, "")
    )
    if coords:
        next_branch_lat: float | None = coords["lat"]
        next_branch_lng: float | None = coords["lng"]
    elif coords_explicitly_cleared or address_changed:
        next_branch_lat = None
        next_branch_lng = None
    else:
        next_branch_lat = stored.get("branch_lat")
        next_branch_lng = stored.get("branch_lng")

    nxt = {
        "name": opt(b.get("name")) or stored.get("name") or DEFAULT_SETTINGS["name"],
        "legalName": opt(b.get("legalName")) or stored.get("legalName") or DEFAULT_SETTINGS["legalName"],
        "address": next_address,
        "city": next_city,
        "branch_lat": next_branch_lat,
        "branch_lng": next_branch_lng,
        "phone": opt(b.get("phone")) or stored.get("phone") or DEFAULT_SETTINGS["phone"],
        "lateInterest": opt(b.get("lateInterest")) or stored.get("lateInterest") or DEFAULT_SETTINGS["lateInterest"],
        "late_fee_pct_monthly": (
            num(b.get("late_fee_pct_monthly"), "tasa moratoria mensual", min_val=0)
            if b.get("late_fee_pct_monthly") is not None
            else float(stored.get("late_fee_pct_monthly") if stored.get("late_fee_pct_monthly") is not None else DEFAULT_SETTINGS["late_fee_pct_monthly"])
        ),
        "apartado_valid_days": (
            int(num(b.get("apartado_valid_days"), "días de vigencia de apartado", min_val=1, integer=True))
            if b.get("apartado_valid_days") is not None
            else int(stored.get("apartado_valid_days") if stored.get("apartado_valid_days") is not None else DEFAULT_SETTINGS["apartado_valid_days"])
        ),
        "creditTerms": opt(b.get("creditTerms")) or stored.get("creditTerms") or DEFAULT_SETTINGS["creditTerms"],
        "warranty": opt(b.get("warranty")) or stored.get("warranty") or DEFAULT_SETTINGS["warranty"],
        "privacy": opt(b.get("privacy")) or stored.get("privacy") or DEFAULT_SETTINGS["privacy"],
        "seller_max_discount_pct": (
            num(b.get("seller_max_discount_pct"), "descuento máximo", min_val=0)
            if b.get("seller_max_discount_pct") is not None
            else (
                stored["seller_max_discount_pct"]
                if stored.get("seller_max_discount_pct") is not None
                else DEFAULT_SETTINGS["seller_max_discount_pct"]
            )
        ),
        "quote_valid_days": (
            int(num(b.get("quote_valid_days"), "días vigencia", min_val=1, integer=True))
            if b.get("quote_valid_days") is not None
            else (
                stored["quote_valid_days"]
                if stored.get("quote_valid_days") is not None
                else DEFAULT_SETTINGS["quote_valid_days"]
            )
        ),
        "whatsapp_prefix": opt(b.get("whatsapp_prefix")) or stored.get("whatsapp_prefix") or DEFAULT_SETTINGS["whatsapp_prefix"],
        "public_catalog_url": (opt(b.get("public_catalog_url")) if "public_catalog_url" in b else (stored.get("public_catalog_url") or "")),
        "schedule_hours": (opt(b.get("schedule_hours")) if "schedule_hours" in b else (stored.get("schedule_hours") or DEFAULT_SETTINGS["schedule_hours"])),
        "ai_provider": prov,
        "ai_api_key": ai_key,
        "ai_keys": next_ai_keys,
        "fiscal_profile": (
            {
                "rfc": (opt(b["fiscal_profile"].get("rfc")) or "").upper()[:13],
                "razon_social": opt(b["fiscal_profile"].get("razon_social")) or "",
                "regimen_fiscal": opt(b["fiscal_profile"].get("regimen_fiscal")) or "601",
                "cp_expedicion": opt(b["fiscal_profile"].get("cp_expedicion")) or "88000",
                "iva_pct": int(num(b["fiscal_profile"].get("iva_pct", 16), "IVA", min_val=0, integer=True)),
                "pac_provider": opt(b["fiscal_profile"].get("pac_provider")) or "",
            }
            if isinstance(b.get("fiscal_profile"), dict)
            else (stored.get("fiscal_profile") or DEFAULT_SETTINGS["fiscal_profile"])
        ),
        "updated_at": datetime.now(timezone.utc),
    }
    col("settings").update_one(
        {"_id": 1},
        {
            "$set": nxt,
            "$unset": {"rfc": "", "regimen_fiscal": "", "cp_expedicion": "", "iva_pct": "", "pac_provider": "", "brand_color": "", "ai_model": ""},
        },
        upsert=True,
    )
    status_map = build_ai_providers_status(nxt)
    resolved_branch = branch_location()
    log_audit("settings_updated", "settings", 1, user, {"keys_updated": list(keys_update.keys()) if isinstance(keys_update, dict) else []})
    return {
        "id": 1,
        **nxt,
        "branch_lat": resolved_branch["lat"],
        "branch_lng": resolved_branch["lng"],
        "ai_keys": {},
        "ai_api_key": _mask_key(decrypt_secret(nxt["ai_api_key"])),
        "has_ai_api_key": any(v["has_db_key"] for v in status_map.values()),
        "ai_providers_available": [k for k, v in status_map.items() if v["configured"]],
        "ai_providers_status": status_map,
    }


@router.get("/settings/backup")
def export_settings_backup(user: dict[str, Any] = Depends(require_roles())):
    backup_cols = (
        "users",
        "branches",
        "products",
        "customers",
        "sales",
        "payments",
        "expenses",
        "closings",
        "cash_openings",
        "deliveries",
        "warranties",
        "suppliers",
        "purchases",
        "quotes",
        "movements",
        "price_changes",
        "room_designs",
        "leads",
        "audit_logs",
        "licenses",
        "license_activations",
        "counters",
    )
    collections_data: dict[str, list[dict[str, Any]]] = {}
    for name in backup_cols:
        rows = find(name, {}, limit=0)
        if name == "users":
            rows = [{k: v for k, v in r.items() if k != "password_hash"} for r in rows]
        collections_data[name] = rows
    stored = out(col("settings").find_one({"_id": 1})) or {}
    safe_settings = {k: v for k, v in stored.items() if k not in ("ai_keys", "ai_api_key")}
    log_audit("backup_exported", "settings", 1, user, {"collections": list(backup_cols)})
    return {
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "business": safe_settings.get("name") or "Nova Furniture",
        "settings": safe_settings,
        "collections": collections_data,
    }


@router.put("/auth/password")
async def change_password(request: Request, user: dict[str, Any] = Depends(get_current_user)):
    b = await request.json()
    current = str(b.get("current_password") or "")
    nxt = str(b.get("new_password") or "")
    if len(nxt) < 8:
        fail("La nueva contraseña debe tener al menos 8 caracteres")
    stored_user = col("users").find_one({"_id": user["id"]})
    if not stored_user or not verify_password(current, stored_user.get("password_hash", "")):
        fail("La contraseña actual es incorrecta")
    col("users").update_one(
        {"_id": user["id"]},
        {"$set": {"password_hash": hash_password(nxt)}, "$inc": {"token_version": 1}},
    )
    return {"ok": True}


# Small valid 1x1 PNG signature for seeded delivered evidence
_DEMO_PNG_SIG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII="


def seed_full_demo_data(actor_id: int = 1) -> dict[str, Any]:
    """Crea catálogo 3D, personal por rol, proveedores, compras, ventas, abonos, entregas y garantías de prueba."""
    now = datetime.now(timezone.utc)
    now_day = today()
    users_created = 0
    products_created = 0
    customers_created = 0
    sales_created = 0

    demo_staff = [
        {"username": "vendedor1", "name": "Carlos López (Vendedor)", "role": "vendedor", "commission_pct": 5},
        {"username": "cobrador1", "name": "Ana Martínez (Cobranza)", "role": "cobrador", "commission_pct": 3},
        {"username": "repartidor1", "name": "Pedro Martín (Reparto)", "role": "repartidor", "commission_pct": 0},
        {"username": "bodega1", "name": "Luis García (Bodega)", "role": "bodega", "commission_pct": 0},
    ]
    staff_ids: dict[str, int] = {}
    for u in demo_staff:
        existing = col("users").find_one({"username": u["username"]})
        if not existing:
            created = insert(
                "users",
                {
                    "username": u["username"],
                    "name": u["name"],
                    "password_hash": hash_password("Muebleria2026"),
                    "role": u["role"],
                    "commission_pct": u["commission_pct"],
                    "active": True,
                    "tutorial_pending": False,
                    "created_at": now,
                },
            )
            staff_ids[u["role"]] = created["id"]
            users_created += 1
        else:
            staff_ids[u["role"]] = existing["_id"]

    seeded_products: list[dict[str, Any]] = []
    for p in DEMO_PRODUCTS:
        existing = out(col("products").find_one({"sku": p["sku"]}))
        if not existing:
            created = insert("products", {**p, "active": True, "created_at": now})
            insert(
                "movements",
                {
                    "product_id": created["id"],
                    "qty": p["stock"],
                    "reason": "Carga inicial demo",
                    "ref": "DEMO",
                    "user_id": actor_id,
                    "created_at": now,
                },
            )
            seeded_products.append(created)
            products_created += 1
        else:
            col("products").update_one(
                {"_id": existing["id"]},
                {
                    "$set": {
                        "category": p["category"],
                        "shape_3d": p["shape_3d"],
                        "width_cm": p["width_cm"],
                        "height_cm": p["height_cm"],
                        "depth_cm": p["depth_cm"],
                        "material": p["material"],
                        "color_hex": p["color_hex"],
                        "image_url": p["image_url"],
                        "zone": p["zone"],
                    }
                },
            )
            seeded_products.append({**existing, **p})

    suppliers = find("suppliers")
    if not suppliers:
        s1 = insert(
            "suppliers",
            {
                "name": "Maderas y Diseños del Norte S.A.",
                "phone": "8180001122",
                "contact": "Ing. Héctor Salinas",
                "rfc": "MDN980101AB1",
                "credit_days": 30,
                "category": "Comedores y Recámaras",
                "bank_info": "BBVA · CLABE 012180001234567890",
            },
        )
        s2 = insert(
            "suppliers",
            {
                "name": "Tapicería Industrial Regia",
                "phone": "8180003344",
                "contact": "Lic. Mariana Ríos",
                "rfc": "TIR020515CD4",
                "credit_days": 15,
                "category": "Salas y Cabeceras",
                "bank_info": "Banorte · CLABE 072580009876543210",
            },
        )
        suppliers = [s1, s2]

    if col("purchases").count_documents({}) == 0 and len(seeded_products) >= 4:
        p0, p1, p2, p3 = seeded_products[:4]
        insert(
            "purchases",
            {
                "supplier_id": suppliers[0]["id"],
                "items": [
                    {"product_id": p0["id"], "name": p0["name"], "qty": 3, "cost": p0["cost"]},
                    {"product_id": p1["id"], "name": p1["name"], "qty": 2, "cost": p1["cost"]},
                ],
                "status": "recibida",
                "paid": p0["cost"] * 3 + p1["cost"] * 2,
                "due_date": add_days(now_day, -5),
                "expected_date": add_days(now_day, -7),
                "payment_history": [],
                "total": p0["cost"] * 3 + p1["cost"] * 2,
                "created_at": now,
            },
        )
        insert(
            "purchases",
            {
                "supplier_id": suppliers[-1]["id"],
                "items": [{"product_id": p2["id"], "name": p2["name"], "qty": 2, "cost": p2["cost"]}],
                "status": "recibida",
                "paid": 5000,
                "due_date": add_days(now_day, -2),
                "expected_date": add_days(now_day, -12),
                "payment_history": [{"amount": 5000, "method": "transferencia", "day": add_days(now_day, -10), "user_id": actor_id}],
                "total": p2["cost"] * 2,
                "created_at": now,
            },
        )
        insert(
            "purchases",
            {
                "supplier_id": suppliers[0]["id"],
                "items": [{"product_id": p3["id"], "name": p3["name"], "qty": 4, "cost": p3["cost"]}],
                "status": "pedida",
                "paid": 0,
                "due_date": add_days(now_day, 20),
                "expected_date": add_days(now_day, 4),
                "payment_history": [],
                "total": p3["cost"] * 4,
                "created_at": now,
            },
        )

    seeded_customers: list[dict[str, Any]] = []
    for c in DEMO_CUSTOMERS:
        existing = out(col("customers").find_one({"phone": c["phone"]}))
        if not existing:
            seeded_customers.append(insert("customers", {**c, "created_at": now}))
            customers_created += 1
        else:
            seeded_customers.append(existing)

    if col("sales").count_documents({}) == 0 and len(seeded_products) >= 8 and len(seeded_customers) >= 8:
        seller_id = staff_ids.get("vendedor") or actor_id
        driver_id = staff_ids.get("repartidor") or actor_id
        collector_id = staff_ids.get("cobrador") or actor_id
        bodega_id = staff_ids.get("bodega") or actor_id
        sofa, comedor, cama, comoda, escritorio, librero, sillon, ropero = seeded_products[:8]
        mesa = seeded_products[8] if len(seeded_products) > 8 else librero
        banca = seeded_products[9] if len(seeded_products) > 9 else comoda
        c1, c2, c3, c4, c5, _c6, c7, c8 = seeded_customers[:8]

        # Cotizaciones
        insert(
            "quotes",
            {
                "customer_id": c3["id"],
                "seller_id": seller_id,
                "items": [{"product_id": sofa["id"], "sku": sofa["sku"], "name": sofa["name"], "qty": 1, "price_cash": sofa["price_cash"], "price_credit": sofa["price_credit"]}],
                "total_cash": sofa["price_cash"],
                "total_credit": sofa["price_credit"],
                "valid_until": add_days(now_day, 15),
                "created_at": now,
            },
        )
        insert(
            "quotes",
            {
                "customer_id": c5["id"],
                "seller_id": seller_id,
                "items": [
                    {"product_id": comedor["id"], "sku": comedor["sku"], "name": comedor["name"], "qty": 1, "price_cash": comedor["price_cash"], "price_credit": comedor["price_credit"]},
                    {"product_id": comoda["id"], "sku": comoda["sku"], "name": comoda["name"], "qty": 1, "price_cash": comoda["price_cash"], "price_credit": comoda["price_credit"]},
                ],
                "total_cash": comedor["price_cash"] + comoda["price_cash"],
                "total_credit": comedor["price_credit"] + comoda["price_credit"],
                "valid_until": add_days(now_day, 12),
                "created_at": now,
            },
        )

        # Venta 1: Contado hoy (liquidada y entregada en tienda)
        s1_item = next_id("sale_items")
        sale1 = insert(
            "sales",
            {
                "customer_id": c1["id"],
                "seller_id": seller_id,
                "type": "contado",
                "status": "liquidada",
                "items": [{"id": s1_item, "product_id": escritorio["id"], "sku": escritorio["sku"], "name": escritorio["name"], "qty": 1, "unit_price": escritorio["price_cash"], "delivered_qty": 1}],
                "installments": [],
                "cash_price": escritorio["price_cash"],
                "subtotal": escritorio["price_cash"],
                "discount": 0,
                "total": escritorio["price_cash"],
                "down_payment": escritorio["price_cash"],
                "frequency": None,
                "num_payments": None,
                "commission": round(escritorio["price_cash"] * 0.05),
                "notes": "Entrega inmediata en tienda (Sector Centro)",
                "day": now_day,
                "created_at": now,
            },
        )
        insert(
            "payments",
            {
                "sale_id": sale1["id"],
                "amount": escritorio["price_cash"],
                "method": "tarjeta",
                "concept": "pago de contado",
                "user_id": seller_id,
                "voided": False,
                "day": now_day,
                "created_at": now,
            },
        )
        sales_created += 1

        # Venta 2: Crédito quincenal activo + entrega EN RUTA (Sector Centro) + garantía abierta
        s2_item1 = next_id("sale_items")
        s2_item2 = next_id("sale_items")
        s2_total = sofa["price_credit"] + comedor["price_credit"]
        s2_down = 4800
        s2_rest = s2_total - s2_down
        s2_q = s2_rest // 6
        s2_inst = [
            {
                "number": i + 1,
                "due_date": add_days(now_day, (i + 1) * 15),
                "amount": s2_rest - s2_q * 5 if i == 5 else s2_q,
            }
            for i in range(6)
        ]
        sale2 = insert(
            "sales",
            {
                "customer_id": c1["id"],
                "seller_id": seller_id,
                "type": "credito",
                "status": "activa",
                "items": [
                    {"id": s2_item1, "product_id": sofa["id"], "sku": sofa["sku"], "name": sofa["name"], "qty": 1, "unit_price": sofa["price_credit"], "delivered_qty": 1},
                    {"id": s2_item2, "product_id": comedor["id"], "sku": comedor["sku"], "name": comedor["name"], "qty": 1, "unit_price": comedor["price_credit"], "delivered_qty": 0},
                ],
                "installments": s2_inst,
                "cash_price": sofa["price_cash"] + comedor["price_cash"],
                "subtotal": s2_total,
                "discount": 0,
                "total": s2_total,
                "down_payment": s2_down,
                "frequency": "quincenal",
                "num_payments": 6,
                "commission": round(s2_total * 0.05),
                "notes": "Comedor en ruta hacia Av. Vicente Guerrero #412, Centro",
                "day": now_day,
                "created_at": now,
            },
        )
        insert(
            "payments",
            {
                "sale_id": sale2["id"],
                "amount": s2_down,
                "method": "efectivo",
                "concept": "enganche",
                "user_id": seller_id,
                "voided": False,
                "day": now_day,
                "created_at": now,
            },
        )
        d2 = insert(
            "deliveries",
            {
                "sale_id": sale2["id"],
                "items": [{"sale_item_id": s2_item2, "product_id": comedor["id"], "name": comedor["name"], "qty": 1}],
                "scheduled_date": now_day,
                "driver_id": driver_id,
                "route": "Centro",
                "stop_order": 1,
                "lat": c1["lat"],
                "lng": c1["lng"],
                "ready": True,
                "checklist": {
                    "items": [{"sale_item_id": s2_item2, "product_id": comedor["id"], "name": comedor["name"], "qty": 1, "checked": True}],
                    "all_ok": True,
                    "confirmed": True,
                    "confirmed_at": now,
                    "confirmed_by": bodega_id,
                    "confirmed_by_name": "Luis García (Bodega)",
                },
                "notes": "Llamar 15 min antes al llegar a Centro",
                "status": "en_ruta",
                "paid_reported": False,
                "payment_id": None,
                "dismiss_reason": None,
            },
        )
        insert(
            "warranties",
            {
                "sale_item_id": s2_item1,
                "folio": sale2["id"],
                "product": sofa["name"],
                "issue": "Costura suelta en cojín lateral",
                "status": "abierta",
                "resolution": None,
                "created_at": now,
            },
        )
        sales_created += 1

        # Venta 3: Crédito con atraso (12 días vencido) + entrega completada + aviso de pago reportado
        s3_item = next_id("sale_items")
        s3_total = cama["price_credit"]
        s3_down = 3900
        s3_rest = s3_total - s3_down
        s3_q = s3_rest // 4
        s3_inst = [
            {"number": 1, "due_date": add_days(now_day, -12), "amount": s3_q},
            {"number": 2, "due_date": add_days(now_day, 3), "amount": s3_q},
            {"number": 3, "due_date": add_days(now_day, 18), "amount": s3_q},
            {"number": 4, "due_date": add_days(now_day, 33), "amount": s3_rest - s3_q * 3},
        ]
        sale3 = insert(
            "sales",
            {
                "customer_id": c2["id"],
                "seller_id": seller_id,
                "type": "credito",
                "status": "activa",
                "items": [{"id": s3_item, "product_id": cama["id"], "sku": cama["sku"], "name": cama["name"], "qty": 1, "unit_price": cama["price_credit"], "delivered_qty": 1}],
                "installments": s3_inst,
                "cash_price": cama["price_cash"],
                "subtotal": s3_total,
                "discount": 0,
                "total": s3_total,
                "down_payment": s3_down,
                "frequency": "quincenal",
                "num_payments": 4,
                "commission": round(s3_total * 0.05),
                "notes": "Crédito con atraso en Av. Reforma #1890, Jardín",
                "day": add_days(now_day, -25),
                "created_at": now,
            },
        )
        insert(
            "payments",
            {
                "sale_id": sale3["id"],
                "amount": s3_down,
                "method": "efectivo",
                "concept": "enganche",
                "user_id": seller_id,
                "voided": False,
                "day": add_days(now_day, -25),
                "created_at": now,
            },
        )
        insert(
            "deliveries",
            {
                "sale_id": sale3["id"],
                "items": [{"sale_item_id": s3_item, "product_id": cama["id"], "name": cama["name"], "qty": 1}],
                "scheduled_date": add_days(now_day, -20),
                "driver_id": driver_id,
                "route": "Sur Reforma",
                "stop_order": 1,
                "lat": c2["lat"],
                "lng": c2["lng"],
                "ready": True,
                "notes": "Recibido conforme en Jardín",
                "status": "entregada",
                "signature": _DEMO_PNG_SIG,
                "received_by": c2["name"],
                "delivered_by": driver_id,
                "delivered_at": now,
                "paid_reported": True,
                "reported_method": "efectivo",
                "reported_amount": 2500,
                "payment_id": None,
                "dismiss_reason": None,
            },
        )
        sales_created += 1

        # Venta 4: Crédito SEMANAL con 2 abonos capturados + entrega PROGRAMADA HOY lista (Col. Palacios)
        s4_item1 = next_id("sale_items")
        s4_item2 = next_id("sale_items")
        s4_total = sillon["price_credit"] + mesa["price_credit"]
        s4_down = 2800
        s4_rest = s4_total - s4_down
        s4_w = s4_rest // 8
        s4_inst = [
            {
                "number": i + 1,
                "due_date": add_days(now_day, (i - 1) * 7),
                "amount": s4_rest - s4_w * 7 if i == 7 else s4_w,
            }
            for i in range(8)
        ]
        sale4 = insert(
            "sales",
            {
                "customer_id": c4["id"],
                "seller_id": seller_id,
                "type": "credito",
                "status": "activa",
                "items": [
                    {"id": s4_item1, "product_id": sillon["id"], "sku": sillon["sku"], "name": sillon["name"], "qty": 1, "unit_price": sillon["price_credit"], "delivered_qty": 0},
                    {"id": s4_item2, "product_id": mesa["id"], "sku": mesa["sku"], "name": mesa["name"], "qty": 1, "unit_price": mesa["price_credit"], "delivered_qty": 0},
                ],
                "installments": s4_inst,
                "cash_price": sillon["price_cash"] + mesa["price_cash"],
                "subtotal": s4_total,
                "discount": 0,
                "total": s4_total,
                "down_payment": s4_down,
                "frequency": "semanal",
                "num_payments": 8,
                "commission": round(s4_total * 0.05),
                "notes": "Crédito semanal con 2 abonos registrados",
                "day": add_days(now_day, -14),
                "created_at": now,
            },
        )
        insert(
            "payments",
            {
                "sale_id": sale4["id"],
                "amount": s4_down,
                "method": "efectivo",
                "concept": "enganche",
                "user_id": seller_id,
                "voided": False,
                "day": add_days(now_day, -14),
                "created_at": now,
            },
        )
        insert(
            "payments",
            {
                "sale_id": sale4["id"],
                "amount": s4_w,
                "method": "transferencia",
                "concept": "abono semanal #1",
                "user_id": collector_id,
                "voided": False,
                "day": add_days(now_day, -7),
                "created_at": now,
            },
        )
        insert(
            "deliveries",
            {
                "sale_id": sale4["id"],
                "items": [
                    {"sale_item_id": s4_item1, "product_id": sillon["id"], "name": sillon["name"], "qty": 1},
                    {"sale_item_id": s4_item2, "product_id": mesa["id"], "name": mesa["name"], "qty": 1},
                ],
                "scheduled_date": now_day,
                "driver_id": driver_id,
                "route": "Poniente",
                "stop_order": 2,
                "lat": c4["lat"],
                "lng": c4["lng"],
                "ready": True,
                "checklist": {
                    "items": [
                        {"sale_item_id": s4_item1, "product_id": sillon["id"], "name": sillon["name"], "qty": 1, "checked": True},
                        {"sale_item_id": s4_item2, "product_id": mesa["id"], "name": mesa["name"], "qty": 1, "checked": True},
                    ],
                    "all_ok": True,
                    "confirmed": True,
                    "confirmed_at": now,
                    "confirmed_by": bodega_id,
                    "confirmed_by_name": "Luis García (Bodega)",
                },
                "notes": "Simón Bolívar #910, Col. Palacios",
                "status": "programada",
                "paid_reported": False,
                "payment_id": None,
                "dismiss_reason": None,
            },
        )
        sales_created += 1

        # Venta 5: Contado con 20% de descuento + entrega programada HOY (pendiente checklist) en Col. Jardín
        s5_item = next_id("sale_items")
        s5_sub = ropero["price_cash"]
        s5_disc = round(s5_sub * 0.20)
        s5_total = s5_sub - s5_disc
        sale5 = insert(
            "sales",
            {
                "customer_id": c5["id"],
                "seller_id": seller_id,
                "type": "contado",
                "status": "liquidada",
                "items": [{"id": s5_item, "product_id": ropero["id"], "sku": ropero["sku"], "name": ropero["name"], "qty": 1, "unit_price": s5_sub, "delivered_qty": 0}],
                "installments": [],
                "cash_price": s5_sub,
                "subtotal": s5_sub,
                "discount": s5_disc,
                "total": s5_total,
                "down_payment": s5_total,
                "frequency": None,
                "num_payments": None,
                "commission": round(s5_total * 0.05),
                "notes": "Contado con 20% descuento, entrega programada Av. César López de Lara",
                "day": now_day,
                "created_at": now,
            },
        )
        insert(
            "payments",
            {
                "sale_id": sale5["id"],
                "amount": s5_total,
                "method": "efectivo",
                "concept": "pago de contado",
                "user_id": seller_id,
                "voided": False,
                "day": now_day,
                "created_at": now,
            },
        )
        insert(
            "deliveries",
            {
                "sale_id": sale5["id"],
                "items": [{"sale_item_id": s5_item, "product_id": ropero["id"], "name": ropero["name"], "qty": 1}],
                "scheduled_date": now_day,
                "driver_id": driver_id,
                "route": "Sur Reforma",
                "stop_order": 3,
                "lat": c5["lat"],
                "lng": c5["lng"],
                "ready": False,
                "notes": "Av. César López de Lara #3340, Col. Jardín (pendiente revisión)",
                "status": "programada",
                "paid_reported": False,
                "payment_id": None,
                "dismiss_reason": None,
            },
        )
        sales_created += 1

        # Venta 6: Crédito MENSUAL + entrega programada HOY lista (Col. Luis Donaldo Colosio)
        s6_item = next_id("sale_items")
        s6_total = comoda["price_credit"]
        s6_down = 2000
        s6_rest = s6_total - s6_down
        s6_m = s6_rest // 3
        s6_inst = [
            {
                "number": i + 1,
                "due_date": add_days(now_day, (i + 1) * 30),
                "amount": s6_rest - s6_m * 2 if i == 2 else s6_m,
            }
            for i in range(3)
        ]
        sale6 = insert(
            "sales",
            {
                "customer_id": c7["id"],
                "seller_id": seller_id,
                "type": "credito",
                "status": "activa",
                "items": [{"id": s6_item, "product_id": comoda["id"], "sku": comoda["sku"], "name": comoda["name"], "qty": 1, "unit_price": comoda["price_credit"], "delivered_qty": 0}],
                "installments": s6_inst,
                "cash_price": comoda["price_cash"],
                "subtotal": s6_total,
                "discount": 0,
                "total": s6_total,
                "down_payment": s6_down,
                "frequency": "mensual",
                "num_payments": 3,
                "commission": round(s6_total * 0.05),
                "notes": "Entrega en Col. Luis Donaldo Colosio",
                "day": now_day,
                "created_at": now,
            },
        )
        insert(
            "payments",
            {
                "sale_id": sale6["id"],
                "amount": s6_down,
                "method": "transferencia",
                "concept": "enganche",
                "user_id": seller_id,
                "voided": False,
                "day": now_day,
                "created_at": now,
            },
        )
        insert(
            "deliveries",
            {
                "sale_id": sale6["id"],
                "items": [{"sale_item_id": s6_item, "product_id": comoda["id"], "name": comoda["name"], "qty": 1}],
                "scheduled_date": now_day,
                "driver_id": driver_id,
                "route": "Poniente",
                "stop_order": 4,
                "lat": c7["lat"],
                "lng": c7["lng"],
                "ready": True,
                "checklist": {
                    "items": [{"sale_item_id": s6_item, "product_id": comoda["id"], "name": comoda["name"], "qty": 1, "checked": True}],
                    "all_ok": True,
                    "confirmed": True,
                    "confirmed_at": now,
                    "confirmed_by": bodega_id,
                    "confirmed_by_name": "Luis García (Bodega)",
                },
                "notes": "Blvd. Colosio #215, frente a tienda",
                "status": "programada",
                "paid_reported": False,
                "payment_id": None,
                "dismiss_reason": None,
            },
        )
        sales_created += 1

        # Venta 7: Crédito quincenal + entrega programada mañana (Calz. Revolución, Buena Vista)
        s7_item1 = next_id("sale_items")
        s7_item2 = next_id("sale_items")
        s7_total = librero["price_credit"] + banca["price_credit"]
        s7_down = 2500
        s7_rest = s7_total - s7_down
        s7_q = s7_rest // 4
        s7_inst = [
            {
                "number": i + 1,
                "due_date": add_days(now_day, (i + 1) * 15),
                "amount": s7_rest - s7_q * 3 if i == 3 else s7_q,
            }
            for i in range(4)
        ]
        sale7 = insert(
            "sales",
            {
                "customer_id": c8["id"],
                "seller_id": seller_id,
                "type": "credito",
                "status": "activa",
                "items": [
                    {"id": s7_item1, "product_id": librero["id"], "sku": librero["sku"], "name": librero["name"], "qty": 1, "unit_price": librero["price_credit"], "delivered_qty": 0},
                    {"id": s7_item2, "product_id": banca["id"], "sku": banca["sku"], "name": banca["name"], "qty": 1, "unit_price": banca["price_credit"], "delivered_qty": 0},
                ],
                "installments": s7_inst,
                "cash_price": librero["price_cash"] + banca["price_cash"],
                "subtotal": s7_total,
                "discount": 0,
                "total": s7_total,
                "down_payment": s7_down,
                "frequency": "quincenal",
                "num_payments": 4,
                "commission": round(s7_total * 0.05),
                "notes": "Entrega mañana en Calz. Revolución #1420, Buena Vista",
                "day": now_day,
                "created_at": now,
            },
        )
        insert(
            "payments",
            {
                "sale_id": sale7["id"],
                "amount": s7_down,
                "method": "efectivo",
                "concept": "enganche",
                "user_id": seller_id,
                "voided": False,
                "day": now_day,
                "created_at": now,
            },
        )
        insert(
            "deliveries",
            {
                "sale_id": sale7["id"],
                "items": [
                    {"sale_item_id": s7_item1, "product_id": librero["id"], "name": librero["name"], "qty": 1},
                    {"sale_item_id": s7_item2, "product_id": banca["id"], "name": banca["name"], "qty": 1},
                ],
                "scheduled_date": add_days(now_day, 1),
                "driver_id": driver_id,
                "route": "Buena Vista",
                "stop_order": 1,
                "lat": c8["lat"],
                "lng": c8["lng"],
                "ready": True,
                "notes": "Calz. Revolución #1420, Col. Buena Vista",
                "status": "programada",
                "paid_reported": False,
                "payment_id": None,
                "dismiss_reason": None,
            },
        )
        sales_created += 1

        # Ubicación GPS en vivo inicial de repartidor1 en Nuevo Laredo (Av. Vicente Guerrero, Juárez)
        col("driver_locations").update_one(
            {"_id": int(driver_id)},
            {
                "$set": {
                    "user_id": int(driver_id),
                    "user_name": "Pedro Martín (Reparto)",
                    "role": "repartidor",
                    "lat": 27.478446,
                    "lng": -99.507686,
                    "accuracy": 12.0,
                    "delivery_id": d2["id"],
                    "returning_to_branch": False,
                    "distance_to_branch_m": 1180.0,
                    "tracking": True,
                    "arrived_at_branch": False,
                    "stopped_reason": None,
                    "stopped_at": None,
                    "updated_at": now,
                }
            },
            upsert=True,
        )

        # Gasto operativo de ejemplo + aviso inicial para admins
        if col("expenses").count_documents({}) == 0:
            insert(
                "expenses",
                {
                    "concept": "Combustible camioneta de reparto",
                    "category": "Fletes",
                    "amount": 650,
                    "method": "efectivo",
                    "user_id": actor_id,
                    "day": now_day,
                    "created_at": now,
                },
            )
        notify_admins(
            None,
            {
                "type": "payment_reported",
                "title": "Datos de prueba Nuevo Laredo listos",
                "message": "Se cargaron clientes en Nuevo Laredo, créditos, entregas en ruta, GPS y catálogo 3D.",
                "href": "/cobranza",
                "data": {"sale_id": sale3["id"]},
            },
        )

    return {
        "products_created": products_created,
        "customers_created": customers_created,
        "users_created": users_created,
        "sales_created": sales_created,
    }


@router.post("/settings/seed-demo")
def seed_demo_endpoint(user: dict[str, Any] = Depends(require_roles())):
    return seed_full_demo_data(user["id"])
