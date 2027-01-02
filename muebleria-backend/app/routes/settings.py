from __future__ import annotations

import os
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, Request

from ..db import col, find, insert, next_id, out, reload_env
from ..demo_data import DEMO_CUSTOMERS, DEMO_PRODUCTS
from ..notifications import notify_admins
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
    "creditTerms": "El cliente puede liquidar anticipadamente sin penalización.",
    "warranty": "12 meses contra defectos de fabricación en estructura y herrajes.",
    "privacy": "Sus datos se usan para la operacion, credito, entrega y garantia.",
    "seller_max_discount_pct": 10,
    "quote_valid_days": 15,
    "whatsapp_prefix": "52",
    "ai_provider": "auto",
    "ai_api_key": "",
    "ai_keys": {},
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
                db_keys[k] = v.strip()
    # Backwards compatibility for legacy single ai_api_key
    legacy_key = str(stored.get("ai_api_key") or "").strip()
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
                "ai_api_key": _mask_key(stored.get("ai_api_key")),
                "has_ai_api_key": any(v["has_db_key"] for v in status_map.values()),
                "ai_providers_available": [k for k, v in status_map.items() if v["configured"]],
                "ai_providers_status": status_map,
            }
        )
    else:
        base.pop("ai_api_key", None)
        base.pop("ai_provider", None)
    return base


@router.put("/settings")
async def update_settings(request: Request, user: dict[str, Any] = Depends(require_roles())):
    reload_env()
    b = await request.json()
    stored = out(col("settings").find_one({"_id": 1})) or {}
    coords = parse_coords({"lat": b.get("branch_lat"), "lng": b.get("branch_lng")})

    # Per-provider key dictionary in DB
    next_ai_keys: dict[str, str] = {}
    existing_map = stored.get("ai_keys")
    if isinstance(existing_map, dict):
        for k, v in existing_map.items():
            if k in AI_PROVIDER_LIST and isinstance(v, str) and v.strip():
                next_ai_keys[k] = v.strip()

    raw_key = str(b.get("ai_api_key") or "").strip()
    if b.get("ai_api_key_clear"):
        ai_key = ""
    elif raw_key and not raw_key.startswith("••••"):
        ai_key = raw_key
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
                    next_ai_keys[k] = cleaned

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
        "ai_provider": prov,
        "ai_api_key": ai_key,
        "ai_keys": next_ai_keys,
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
    return {
        "id": 1,
        **nxt,
        "branch_lat": resolved_branch["lat"],
        "branch_lng": resolved_branch["lng"],
        "ai_keys": {},
        "ai_api_key": _mask_key(nxt["ai_api_key"]),
        "has_ai_api_key": any(v["has_db_key"] for v in status_map.values()),
        "ai_providers_available": [k for k, v in status_map.items() if v["configured"]],
        "ai_providers_status": status_map,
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

    if col("sales").count_documents({}) == 0 and len(seeded_products) >= 5 and len(seeded_customers) >= 3:
        seller_id = staff_ids.get("vendedor") or actor_id
        driver_id = staff_ids.get("repartidor") or actor_id
        sofa, comedor, cama, comoda, escritorio = seeded_products[:5]
        c1, c2, c3 = seeded_customers[:3]

        # Cotizaciones
        insert(
            "quotes",
            {
                "customer_id": c1["id"],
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
                "customer_id": c3["id"],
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

        # Venta 1: Contado hoy (liquidada)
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
                "notes": "Entrega inmediata en tienda",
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

        # Venta 2: Crédito activo + entrega en ruta + garantía abierta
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
                "notes": "Entregar comedor por la tarde",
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
        insert(
            "deliveries",
            {
                "sale_id": sale2["id"],
                "items": [{"sale_item_id": s2_item2, "product_id": comedor["id"], "name": comedor["name"], "qty": 1}],
                "scheduled_date": now_day,
                "driver_id": driver_id,
                "route": "Norte",
                "stop_order": 1,
                "notes": "Llamar 15 min antes",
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

        # Venta 3: Crédito con atraso + entrega completada + aviso de pago reportado en domicilio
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
                "notes": "Cuenta de prueba con atraso y pago reportado en domicilio",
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
                "route": "Centro",
                "stop_order": 1,
                "notes": "Recibido conforme",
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
                "title": "Datos de prueba listos",
                "message": "Se cargaron productos 3D, ventas, cobranza, entregas y caja para pruebas completas.",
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
