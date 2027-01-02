from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi import APIRouter, Depends, Request
from pymongo import ReturnDocument
from pymongo.client_session import ClientSession

from ..audit import log_audit
from ..db import assert_day_open, by_id, col, find, insert, lookup, out, tx
from ..tutorial_sessions import assert_active_tutorial_session
from ..util import (
    add_days,
    cents,
    fail,
    get_tenant_id,
    hash_password,
    like,
    method,
    money,
    num,
    one_of,
    opt,
    read_json_dict,
    require_roles,
    text,
    today,
    valid_date,
)

router = APIRouter()

ROLES = ["admin", "vendedor", "cobrador", "repartidor", "bodega"]
NEW_USER_ROLES = list(ROLES)


def _update(name: str, item_id: Any, set_fields: dict[str, Any]) -> dict[str, Any]:
    try:
        numeric_id = int(item_id)
    except (TypeError, ValueError):
        fail("Registro no encontrado", 404)
    doc = col(name).find_one_and_update(
        {"_id": numeric_id},
        {"$set": set_fields},
        return_document=ReturnDocument.AFTER,
    )
    if not doc:
        fail("Registro no encontrado", 404)
    return out(doc)  # type: ignore[return-value]


# ---------- Usuarios ----------
@router.get("/users")
def list_users(user: dict[str, Any] = Depends(require_roles("vendedor", "bodega"))):
    rows = find("users", {}, sort=[("name", 1)])
    result = []
    for u in rows:
        u_clean = {k: v for k, v in u.items() if k != "password_hash"}
        result.append(u_clean)
    return result


@router.post("/users")
async def create_user(request: Request, user: dict[str, Any] = Depends(require_roles())):
    b = await request.json()
    password = str(b.get("password") or "")
    if len(password) < 8:
        fail("La contraseña debe tener al menos 8 caracteres")
    pct = num(b.get("commission_pct", 0), "comisión")
    if pct > 100:
        fail("Comisión no válida")
    created = insert(
        "users",
        {
            "username": text(b.get("username"), "usuario"),
            "name": text(b.get("name"), "nombre"),
            "password_hash": hash_password(password),
            "role": one_of(b.get("role"), NEW_USER_ROLES, "puesto"),
            "commission_pct": pct,
            "active": True,
            "tutorial_pending": True,
            "created_at": datetime.now(timezone.utc),
        },
    )
    return {"id": created["id"]}


@router.put("/users/{user_id}/active")
async def toggle_user_active(
    user_id: int,
    request: Request,
    user: dict[str, Any] = Depends(require_roles()),
):
    if int(user_id) == int(user["id"]):
        fail("No puedes desactivar tu propio usuario")
    b = await request.json()
    is_active = bool(b.get("active"))
    update_doc: dict[str, Any] = {"$set": {"active": is_active}}
    if not is_active:
        update_doc["$inc"] = {"token_version": 1}
    doc = col("users").find_one_and_update(
        {"_id": int(user_id)},
        update_doc,
        return_document=ReturnDocument.AFTER,
    )
    if not doc:
        fail("Registro no encontrado", 404)
    return {"ok": True}


@router.put("/users/{user_id}")
async def update_user_account(
    user_id: int,
    request: Request,
    user: dict[str, Any] = Depends(require_roles()),
):
    existing = by_id("users", user_id)
    if not existing:
        fail("Registro no encontrado", 404)
    b = await read_json_dict(request)
    upd: dict[str, Any] = {"updated_at": datetime.now(timezone.utc)}
    if "name" in b:
        upd["name"] = text(b.get("name"), "nombre")
    role_changed = False
    if "role" in b:
        new_role = one_of(b.get("role"), ["admin", "vendedor", "cobrador", "repartidor", "bodega"], "rol")
        if int(user_id) == int(user["id"]) and new_role != "admin":
            fail("No puedes quitar el rol de administrador a tu propia cuenta")
        role_changed = new_role != existing.get("role")
        upd["role"] = new_role
    if "commission_pct" in b:
        pct = num(b.get("commission_pct"), "comisión", min_val=0)
        if pct > 100:
            fail("Comisión no válida")
        upd["commission_pct"] = pct
    password_changed = False
    if opt(b.get("password")):
        pw = str(b.get("password") or "")
        if len(pw) < 8:
            fail("La contraseña debe tener al menos 8 caracteres")
        upd["password_hash"] = hash_password(pw)
        password_changed = True
    update_doc: dict[str, Any] = {"$set": upd}
    if role_changed or password_changed:
        update_doc["$inc"] = {"token_version": 1}
    doc = out(
        col("users").find_one_and_update(
            {"_id": int(user_id)},
            update_doc,
            return_document=ReturnDocument.AFTER,
        )
    )
    if not doc:
        fail("Registro no encontrado", 404)
    log_audit("user_updated", "users", int(user_id), user, {"role": doc.get("role"), "commission_pct": doc.get("commission_pct")})
    return {k: v for k, v in doc.items() if k != "password_hash"}


# ---------- Clientes ----------
@router.get("/customers")
def list_customers(q: str = "", user: dict[str, Any] = Depends(require_roles("vendedor", "cobrador"))):
    customers = find(
        "customers",
        {"$or": [{"name": like(q)}, {"phone": like(q)}]},
        sort=[("name", 1)],
        limit=300,
    )
    hidden = {"rfc", "razon_social", "regimen_fiscal", "codigo_postal", "uso_cfdi", "email"}
    return [{k: v for k, v in c.items() if k not in hidden} for c in customers]


def _clean_credit_application_refs(b: dict[str, Any]) -> dict[str, Any]:
    extra: dict[str, Any] = {}
    if isinstance(b.get("personal_refs"), list):
        refs = []
        for item in b["personal_refs"][:3]:
            if isinstance(item, dict):
                refs.append({
                    "name": opt(item.get("name")) or "",
                    "address": opt(item.get("address")) or "",
                    "phone": opt(item.get("phone")) or "",
                    "relation": opt(item.get("relation")) or "",
                })
        extra["personal_refs"] = refs
    if isinstance(b.get("commercial_refs"), list):
        crefs = []
        for item in b["commercial_refs"][:2]:
            if isinstance(item, dict):
                crefs.append({
                    "company": opt(item.get("company")) or "",
                    "client_time": opt(item.get("client_time")) or "",
                    "active_account": opt(item.get("active_account")) or "",
                    "paid_account": opt(item.get("paid_account")) or "",
                    "authorized_amount": opt(item.get("authorized_amount")) or "",
                })
        extra["commercial_refs"] = crefs
    if isinstance(b.get("rental_info"), dict):
        r = b["rental_info"]
        extra["rental_info"] = {
            "landlord_name": opt(r.get("landlord_name")) or "",
            "rent_years": opt(r.get("rent_years")) or "",
            "rent_amount": opt(r.get("rent_amount")) or "",
            "landlord_phone": opt(r.get("landlord_phone")) or "",
        }
    return extra


def _customer_fields(b: dict[str, Any]) -> dict[str, Any]:
    lat_raw = b.get("lat")
    lng_raw = b.get("lng")
    fields: dict[str, Any] = {
        "name": text(b.get("name"), "nombre"),
        "phone": text(b.get("phone"), "teléfono"),
        "email": opt(b.get("email")),
        "address": opt(b.get("address")),
        "neighborhood": opt(b.get("neighborhood")),
        "city": opt(b.get("city")),
        "references_text": opt(b.get("references_text")),
        "curp": opt(b.get("curp")),
        "ine_folio": opt(b.get("ine_folio")),
        "birth_date": opt(b.get("birth_date")),
        "marital_status": opt(b.get("marital_status")),
        "occupation": opt(b.get("occupation")),
        "workplace": opt(b.get("workplace")),
        "work_address": opt(b.get("work_address")),
        "job_position": opt(b.get("job_position")),
        "work_phone": opt(b.get("work_phone")),
        "housing_type": opt(b.get("housing_type")),
        "years_at_address": opt(b.get("years_at_address")),
        "spouse_name": opt(b.get("spouse_name")),
        "spouse_address": opt(b.get("spouse_address")),
        "spouse_phone": opt(b.get("spouse_phone")),
        "spouse_email": opt(b.get("spouse_email")),
        "spouse_marital_status": opt(b.get("spouse_marital_status")),
        "spouse_occupation": opt(b.get("spouse_occupation")),
        "spouse_company": opt(b.get("spouse_company")),
        "spouse_work_address": opt(b.get("spouse_work_address")),
        "spouse_work_phone": opt(b.get("spouse_work_phone")),
        "spouse_position": opt(b.get("spouse_position")),
        "spouse_income": opt(b.get("spouse_income")),
        "emergency_contact_name": opt(b.get("emergency_contact_name")),
        "emergency_contact_phone": opt(b.get("emergency_contact_phone")),
        "emergency_contact_relation": opt(b.get("emergency_contact_relation")),
        "credit_officer_name": opt(b.get("credit_officer_name")),
        "credit_notes": opt(b.get("credit_notes")),
        "rfc": (opt(b.get("rfc")) or "").upper()[:13] or None,
        "razon_social": opt(b.get("razon_social")),
        "regimen_fiscal": opt(b.get("regimen_fiscal")),
        "codigo_postal": opt(b.get("codigo_postal")),
        "uso_cfdi": opt(b.get("uso_cfdi")),
        **_clean_credit_application_refs(b),
    }
    if b.get("monthly_income") not in (None, ""):
        fields["monthly_income"] = num(b.get("monthly_income"), "ingreso mensual", min_val=0)
    else:
        fields["monthly_income"] = None
    if lat_raw not in (None, ""):
        fields["lat"] = num(lat_raw, "latitud", min_val=-90)
    if lng_raw not in (None, ""):
        fields["lng"] = num(lng_raw, "longitud", min_val=-180)
    return fields


@router.post("/customers")
async def create_customer(request: Request, user: dict[str, Any] = Depends(require_roles("vendedor"))):
    b = await request.json()
    training = (
        assert_active_tutorial_session(b.get("tutorial_session_id"), user["id"])
        if b.get("tutorial_session_id")
        else None
    )
    doc = {
        **_customer_fields(b),
        "tenant_id": get_tenant_id(user),
        "id_checked": bool(training),
        "credit_approved": bool(training),
        "credit_limit": 500000 if training else 0,
        "created_by_name": user["name"],
        "created_at": datetime.now(timezone.utc),
    }
    if training:
        doc["tutorial_session_id"] = training["id"]
    return insert("customers", doc)


@router.put("/customers/{customer_id}")
async def update_customer(
    customer_id: int,
    request: Request,
    user: dict[str, Any] = Depends(require_roles("vendedor")),
):
    b = await read_json_dict(request)
    existing = by_id("customers", customer_id)
    if not existing:
        fail("Registro no encontrado", 404)
    update_fields: dict[str, Any] = {}
    if "name" in b:
        update_fields["name"] = text(b.get("name"), "nombre")
    if "phone" in b:
        update_fields["phone"] = text(b.get("phone"), "teléfono")
    opt_keys = (
        "email", "address", "neighborhood", "city", "references_text", "curp", "ine_folio",
        "birth_date", "marital_status", "occupation", "workplace", "work_address",
        "job_position", "work_phone", "housing_type", "years_at_address",
        "spouse_name", "spouse_address", "spouse_phone", "spouse_email",
        "spouse_marital_status", "spouse_occupation", "spouse_company",
        "spouse_work_address", "spouse_work_phone", "spouse_position", "spouse_income",
        "emergency_contact_name", "emergency_contact_phone", "emergency_contact_relation",
        "credit_officer_name", "credit_notes", "razon_social", "regimen_fiscal", "codigo_postal", "uso_cfdi",
    )
    for key in opt_keys:
        if key in b:
            update_fields[key] = opt(b.get(key))
    if "rfc" in b:
        update_fields["rfc"] = (opt(b.get("rfc")) or "").upper()[:13] or None
    update_fields.update(_clean_credit_application_refs(b))
    if "monthly_income" in b:
        update_fields["monthly_income"] = (
            num(b.get("monthly_income"), "ingreso mensual", min_val=0)
            if b.get("monthly_income") not in (None, "")
            else None
        )
    if "lat" in b:
        update_fields["lat"] = num(b.get("lat"), "latitud", min_val=-90) if b.get("lat") not in (None, "") else None
    if "lng" in b:
        update_fields["lng"] = num(b.get("lng"), "longitud", min_val=-180) if b.get("lng") not in (None, "") else None
    if not update_fields:
        return existing
    return _update("customers", customer_id, update_fields)


@router.put("/customers/{customer_id}/credit")
async def update_customer_credit(
    customer_id: int,
    request: Request,
    user: dict[str, Any] = Depends(require_roles()),
):
    b = await request.json()
    approved = bool(b.get("credit_approved"))
    if approved and not b.get("id_checked"):
        fail("Revisa la identificación antes de aprobar crédito")
    update_fields: dict[str, Any] = {
        "id_checked": bool(b.get("id_checked")),
        "credit_approved": approved,
        "credit_limit": num(b.get("credit_limit", 0), "límite"),
        "credit_officer_name": opt(b.get("credit_officer_name")) or user["name"],
    }
    if approved:
        update_fields["credit_approved_at"] = datetime.now(timezone.utc)
    for key in (
        "email",
        "curp",
        "ine_folio",
        "birth_date",
        "marital_status",
        "occupation",
        "workplace",
        "work_address",
        "job_position",
        "work_phone",
        "housing_type",
        "years_at_address",
        "spouse_name",
        "spouse_address",
        "spouse_phone",
        "spouse_email",
        "spouse_marital_status",
        "spouse_occupation",
        "spouse_company",
        "spouse_work_address",
        "spouse_work_phone",
        "spouse_position",
        "spouse_income",
        "emergency_contact_name",
        "emergency_contact_phone",
        "emergency_contact_relation",
        "credit_notes",
    ):
        if key in b:
            update_fields[key] = opt(b.get(key))
    update_fields.update(_clean_credit_application_refs(b))
    if "monthly_income" in b:
        update_fields["monthly_income"] = (
            num(b.get("monthly_income"), "ingreso mensual", min_val=0)
            if b.get("monthly_income") not in (None, "")
            else None
        )
    _update("customers", customer_id, update_fields)
    log_audit("credit_updated", "customers", customer_id, user, {"credit_approved": update_fields.get("credit_approved"), "credit_limit": update_fields.get("credit_limit")})
    return {"ok": True}


@router.put("/users/{user_id}")
async def update_user_account(
    user_id: int,
    request: Request,
    user: dict[str, Any] = Depends(require_roles()),
):
    existing = by_id("users", user_id)
    if not existing:
        fail("Registro no encontrado", 404)
    b = await read_json_dict(request)
    upd: dict[str, Any] = {"updated_at": datetime.now(timezone.utc)}
    if "name" in b:
        upd["name"] = text(b.get("name"), "nombre")
    role_changed = False
    if "role" in b:
        new_role = one_of(b.get("role"), ["admin", "vendedor", "cobrador", "repartidor", "bodega"], "rol")
        if int(user_id) == int(user["id"]) and new_role != "admin":
            fail("No puedes quitar el rol de administrador a tu propia cuenta")
        role_changed = new_role != existing.get("role")
        upd["role"] = new_role
    if "commission_pct" in b:
        pct = num(b.get("commission_pct"), "comisión", min_val=0)
        if pct > 100:
            fail("Comisión no válida")
        upd["commission_pct"] = pct
    password_changed = False
    if opt(b.get("password")):
        pw = str(b.get("password") or "")
        if len(pw) < 8:
            fail("La contraseña debe tener al menos 8 caracteres")
        upd["password_hash"] = hash_password(pw)
        password_changed = True
    update_doc: dict[str, Any] = {"$set": upd}
    if role_changed or password_changed:
        update_doc["$inc"] = {"token_version": 1}
    doc = out(
        col("users").find_one_and_update(
            {"_id": int(user_id)},
            update_doc,
            return_document=ReturnDocument.AFTER,
        )
    )
    if not doc:
        fail("Registro no encontrado", 404)
    log_audit("user_updated", "users", int(user_id), user, {"role": doc.get("role"), "commission_pct": doc.get("commission_pct")})
    return {k: v for k, v in doc.items() if k != "password_hash"}


# ---------- Productos e inventario ----------
def reserved_by_product(session: ClientSession | None = None) -> dict[int, int]:
    agg = col("sales").aggregate(
        [
            {"$match": {"status": {"$ne": "cancelada"}, "tutorial_session_id": {"$exists": False}}},
            {"$unwind": "$items"},
            {
                "$group": {
                    "_id": "$items.product_id",
                    "n": {
                        "$sum": {
                            "$subtract": [
                                {"$ifNull": ["$items.qty", 0]},
                                {"$ifNull": ["$items.delivered_qty", 0]},
                            ]
                        }
                    },
                }
            },
        ],
        session=session,
    )
    return {int(x["_id"]): max(0, int(x["n"] or 0)) for x in agg if x.get("_id") is not None}


def is_low_stock(product: dict[str, Any], reserved_qty: int = 0) -> bool:
    min_s = int(product.get("min_stock") or 0)
    if not product.get("active") or min_s <= 0:
        return False
    available = int(product.get("stock") or 0) - int(reserved_qty or 0)
    return available <= min_s


def _public_business_info() -> dict[str, Any]:
    stored = out(col("settings").find_one({"_id": 1})) or {}
    return {
        "name": stored.get("name") or "Nova Furniture",
        "address": stored.get("address") or "Av. Niños Héroes #2021",
        "city": stored.get("city") or "Nuevo Laredo, Tamps.",
        "phone": stored.get("phone") or "867-104-81-42",
        "whatsapp_prefix": stored.get("whatsapp_prefix") or "52",
        "public_catalog_url": stored.get("public_catalog_url") or "",
        "schedule_hours": stored.get("schedule_hours") or "Lunes a sábado 10:00am a 7:00pm",
    }


def _public_product_shape(p: dict[str, Any], reserved_qty: int) -> dict[str, Any]:
    stock = int(p.get("stock") or 0)
    return {
        "id": p["id"],
        "sku": p.get("sku") or "",
        "name": p.get("name") or "",
        "model": p.get("model"),
        "color": p.get("color"),
        "size": p.get("size"),
        "category": p.get("category"),
        "shape_3d": p.get("shape_3d"),
        "width_cm": p.get("width_cm"),
        "height_cm": p.get("height_cm"),
        "depth_cm": p.get("depth_cm"),
        "material": p.get("material"),
        "color_hex": p.get("color_hex"),
        "image_url": p.get("image_url"),
        "spec_3d": p.get("spec_3d"),
        "price_cash": p.get("price_cash", 0),
        "price_credit": p.get("price_credit", 0),
        "available": max(0, stock - int(reserved_qty or 0)),
        "stock": stock,
        "reserved": int(reserved_qty or 0),
        "min_stock": 0,
        "active": True,
    }


@router.get("/public/catalog")
def get_public_catalog(q: str = ""):
    flt: dict[str, Any] = {"active": True, "tutorial_session_id": {"$exists": False}}
    if q:
        flt["$or"] = [{"name": like(q)}, {"sku": like(q)}]
    rows = find("products", flt, sort=[("name", 1)], limit=200)
    reserved = reserved_by_product()
    return {
        "business": _public_business_info(),
        "products": [_public_product_shape(p, int(reserved.get(p["id"], 0) or 0)) for p in rows],
    }


@router.get("/public/products/{product_id}")
def get_public_product(product_id: int):
    p = by_id("products", product_id)
    if not p or not p.get("active") or p.get("tutorial_session_id"):
        fail("Producto no disponible", 404)
    reserved = reserved_by_product()
    return {
        "business": _public_business_info(),
        "product": _public_product_shape(p, int(reserved.get(p["id"], 0) or 0)),
    }


@router.get("/products")
def list_products(q: str = "", user: dict[str, Any] = Depends(require_roles("vendedor", "bodega", "cobrador", "repartidor"))):
    rows = find(
        "products",
        {"active": True, "$or": [{"name": like(q)}, {"sku": like(q)}]},
        sort=[("name", 1)],
        limit=500,
    )
    reserved = reserved_by_product()
    res: list[dict[str, Any]] = []
    for p in rows:
        item = dict(p)
        cost_val = float(p.get("cost") or 0)
        cash_val = float(p.get("price_cash") or 0)
        if cash_val <= 0:
            max_cash_pct = 0.0
        elif cost_val <= 0:
            max_cash_pct = 20.0
        elif cash_val > cost_val:
            max_cash_pct = round(min(20.0, ((cash_val - cost_val) / cash_val) * 100.0), 2)
        else:
            max_cash_pct = 0.0
        item["max_cash_discount_pct"] = max_cash_pct
        item["cash_discount_eligible"] = max_cash_pct > 0
        if user["role"] != "admin":
            item.pop("cost", None)
        res_qty = int(reserved.get(p["id"], 0) or 0)
        stock = int(p.get("stock") or 0)
        item["reserved"] = res_qty
        item["available"] = stock - res_qty
        item["low_stock"] = is_low_stock(p, res_qty)
        res.append(item)
    return res


def _opt_num(value: Any, name: str, *, min_val: float = 0, integer: bool = False):
    if value is None or value == "":
        return None
    return num(value, name, min_val=min_val, integer=integer)


def _opt_spec_3d(value: Any) -> dict[str, Any] | None:
    if not isinstance(value, dict):
        return None
    parts = value.get("parts")
    clean_parts = parts[:120] if isinstance(parts, list) else []
    st = value.get("style") if isinstance(value.get("style"), dict) else None
    spec: dict[str, Any] = {
        "shape_3d": opt(value.get("shape_3d")) or "sofa",
        "category": opt(value.get("category")) or "sala",
        "name": opt(value.get("name")) or "Mueble 3D",
        "width_cm": float(value.get("width_cm") or 180),
        "height_cm": float(value.get("height_cm") or 85),
        "depth_cm": float(value.get("depth_cm") or 90),
        "color_hex": opt(value.get("color_hex")) or "#b4532a",
        "material": opt(value.get("material")) or "madera",
        "confidence": float(value.get("confidence") or 0.9),
        "description": opt(value.get("description")) or "",
        "notes": [str(x) for x in (value.get("notes") or [])[:8]],
        "parts": clean_parts,
    }
    if st:
        style_obj: dict[str, Any] = {
            "upholsteryStyle": opt(st.get("upholsteryStyle")) or "plain",
            "legStyle": opt(st.get("legStyle")) or "tapered",
            "armStyle": opt(st.get("armStyle")) or "track",
            "backStyle": opt(st.get("backStyle")) or "tight",
        }
        if st.get("tuftCols"):
            style_obj["tuftCols"] = int(st["tuftCols"])
        if st.get("tuftRows"):
            style_obj["tuftRows"] = int(st["tuftRows"])
        spec["style"] = style_obj
    return spec


PARTS_PRESETS: dict[str, list[dict[str, Any]]] = {
    "recamara": [
        {"name": "Piecera", "qty": 1},
        {"name": "Respaldo", "qty": 1},
        {"name": "Base de cama", "qty": 1},
        {"name": "Buros", "qty": 2},
        {"name": "Vanity", "qty": 1},
        {"name": "Espejo grande", "qty": 1},
        {"name": "Cajonera", "qty": 1},
    ],
    "sala": [
        {"name": "Sofá", "qty": 1},
        {"name": "Cojines", "qty": 2},
        {"name": "Mesa de centro", "qty": 1},
        {"name": "Mesas laterales", "qty": 2},
    ],
    "sofa-cama": [
        {"name": "Sofá cama", "qty": 1},
        {"name": "Cojines", "qty": 2},
        {"name": "Funda", "qty": 1},
    ],
    "comedor": [
        {"name": "Mesa", "qty": 1},
        {"name": "Sillas", "qty": 4},
    ],
    "sillas-comedor": [{"name": "Silla", "qty": 1}],
    "oficina": [
        {"name": "Escritorio", "qty": 1},
        {"name": "Silla de oficina", "qty": 1},
        {"name": "Cajonera", "qty": 1},
    ],
    "almacenamiento": [
        {"name": "Estructura", "qty": 1},
        {"name": "Puertas", "qty": 2},
        {"name": "Herrajes", "qty": 1},
    ],
}

DEFAULT_PARTS = [{"name": "Mueble", "qty": 1}, {"name": "Herrajes", "qty": 1}]


def default_parts(category: Any, shape_3d: Any = None, name: Any = None) -> list[dict[str, Any]]:
    cat = str(category or "").strip().lower()
    shape = str(shape_3d or "").strip().lower()
    label = str(name or "").strip().lower()
    key = cat
    if cat == "sala" and ("cama" in shape or "cama" in label):
        key = "sofa-cama"
    if key in PARTS_PRESETS:
        return [dict(p) for p in PARTS_PRESETS[key]]
    return [dict(p) for p in DEFAULT_PARTS]


def _parts(value: Any) -> list[dict[str, Any]]:
    if not isinstance(value, list):
        return []
    result: list[dict[str, Any]] = []
    for part in value:
        if not isinstance(part, dict):
            continue
        pname = opt(part.get("name"))
        if not pname:
            continue
        qty = int(num(part.get("qty", 1), "cantidad de pieza", min_val=1, integer=True))
        result.append({"name": pname[:80], "qty": qty})
    return result[:40]


def _product_fields(b: dict[str, Any]) -> dict[str, Any]:
    fields: dict[str, Any] = {
        "sku": text(b.get("sku"), "clave"),
        "name": text(b.get("name"), "nombre"),
        "model": opt(b.get("model")),
        "color": opt(b.get("color")),
        "size": opt(b.get("size")),
        "category": opt(b.get("category")),
        "shape_3d": opt(b.get("shape_3d")),
        "width_cm": _opt_num(b.get("width_cm"), "ancho (cm)", min_val=1),
        "height_cm": _opt_num(b.get("height_cm"), "alto (cm)", min_val=1),
        "depth_cm": _opt_num(b.get("depth_cm"), "fondo (cm)", min_val=1),
        "material": opt(b.get("material")),
        "color_hex": opt(b.get("color_hex")),
        "image_url": opt(b.get("image_url")),
        "spec_3d": _opt_spec_3d(b.get("spec_3d")),
        "zone": opt(b.get("zone")),
        "clave_prod_serv": opt(b.get("clave_prod_serv")) or "56101500",
        "clave_unidad": opt(b.get("clave_unidad")) or "H87",
        "cost": num(b.get("cost", 0), "costo"),
        "price_cash": num(b.get("price_cash"), "precio contado"),
        "price_credit": num(b.get("price_credit"), "precio crédito"),
        "min_stock": num(b.get("min_stock", 0), "mínimo", integer=True),
    }
    if "parts" in b:
        fields["parts"] = _parts(b.get("parts"))
    return fields


@router.post("/products")
async def create_product(request: Request, user: dict[str, Any] = Depends(require_roles())):
    b = await request.json()
    training = (
        assert_active_tutorial_session(b.get("tutorial_session_id"), user["id"])
        if b.get("tutorial_session_id")
        else None
    )
    doc = {**_product_fields(b), "tenant_id": get_tenant_id(user), "stock": 0, "active": True}
    if "parts" not in b:
        doc["parts"] = default_parts(b.get("category"), b.get("shape_3d"), b.get("name"))
    if training:
        doc["tutorial_session_id"] = training["id"]
    return insert("products", doc)


@router.put("/products/{product_id}")
async def update_product(
    product_id: int,
    request: Request,
    user: dict[str, Any] = Depends(require_roles()),
):
    b = await read_json_dict(request)
    existing = by_id("products", product_id)
    if not existing:
        fail("Registro no encontrado", 404)
    update_fields: dict[str, Any] = {}
    if "sku" in b:
        update_fields["sku"] = text(b.get("sku"), "clave")
    if "name" in b:
        update_fields["name"] = text(b.get("name"), "nombre")
    for key in ("model", "color", "size", "category", "shape_3d", "material", "color_hex", "image_url", "zone", "clave_prod_serv", "clave_unidad"):
        if key in b:
            update_fields[key] = opt(b.get(key))
    for key, label in (("width_cm", "ancho (cm)"), ("height_cm", "alto (cm)"), ("depth_cm", "fondo (cm)")):
        if key in b:
            update_fields[key] = _opt_num(b.get(key), label, min_val=1)
    if "spec_3d" in b:
        update_fields["spec_3d"] = _opt_spec_3d(b.get("spec_3d"))
    if "cost" in b:
        update_fields["cost"] = num(b.get("cost") if b.get("cost") is not None else 0, "costo")
    if "price_cash" in b:
        update_fields["price_cash"] = num(b.get("price_cash"), "precio contado")
    if "price_credit" in b:
        update_fields["price_credit"] = num(b.get("price_credit"), "precio crédito")
    if "min_stock" in b:
        update_fields["min_stock"] = num(b.get("min_stock") if b.get("min_stock") is not None else 0, "mínimo", integer=True)
    if "parts" in b:
        update_fields["parts"] = _parts(b.get("parts"))
    if not update_fields:
        return existing
    updated = _update("products", product_id, update_fields)
    log_audit("product_updated", "products", product_id, user, {"fields": list(update_fields.keys())})
    return updated


def _price_patch(b: dict[str, Any]) -> dict[str, int]:
    fields: dict[str, int] = {}
    for key, label in (("price_cash", "precio de contado"), ("price_credit", "precio de crédito")):
        value = b.get(key)
        if value not in (None, ""):
            fields[key] = cents(num(value, label, min_val=0))
    if not fields:
        fail("Especifica al menos el precio de contado o de crédito")
    return fields


def _apply_price_change(
    product_id: Any,
    fields: dict[str, int],
    user: dict[str, Any],
    session: ClientSession | None,
) -> dict[str, Any]:
    before = by_id("products", product_id, session=session)
    if not before:
        fail("Producto no encontrado", 404)
    now = datetime.now(timezone.utc)
    set_fields: dict[str, Any] = {**{k: money(v) for k, v in fields.items()}, "updated_at": now}
    after = col("products").find_one_and_update(
        {"_id": int(before["id"])},
        {"$set": set_fields},
        return_document=ReturnDocument.AFTER,
        session=session,
    )
    change = {
        "product_id": int(before["id"]),
        "sku": before.get("sku"),
        "name": before.get("name"),
        "previous_price_cash": before.get("price_cash", 0),
        "previous_price_credit": before.get("price_credit", 0),
        "new_price_cash": after.get("price_cash", 0),
        "new_price_credit": after.get("price_credit", 0),
        "user_id": user["id"],
        "user_name": user["name"],
        "day": today(),
        "created_at": now,
    }
    insert("price_changes", change, session=session)
    return change


@router.patch("/products/{product_id}/price")
async def update_product_price(
    product_id: int,
    request: Request,
    user: dict[str, Any] = Depends(require_roles("admin")),
):
    b = await request.json()
    fields = _price_patch(b)
    return tx(lambda s: {"ok": True, **_apply_price_change(product_id, fields, user, s)})


@router.patch("/products/prices")
async def update_many_product_prices(
    request: Request,
    user: dict[str, Any] = Depends(require_roles("admin")),
):
    b = await request.json()
    raw_updates = b.get("updates")
    if not isinstance(raw_updates, list) or not raw_updates:
        fail("Selecciona al menos un producto")

    prepared: list[tuple[int, dict[str, int]]] = []
    seen: set[int] = set()
    for entry in raw_updates:
        if not isinstance(entry, dict):
            fail("Actualización no válida")
        pid = int(num(entry.get("product_id"), "producto", min_val=1, integer=True))
        if pid in seen:
            fail("No repitas el mismo producto")
        seen.add(pid)
        prepared.append((pid, _price_patch(entry)))

    def _run(session: ClientSession | None):
        changes = [_apply_price_change(pid, fields, user, session) for pid, fields in prepared]
        return {"ok": True, "updated": len(changes), "changes": changes}

    return tx(_run)


@router.get("/products/price-history")
def list_price_history(user: dict[str, Any] = Depends(require_roles("admin"))):
    return find("price_changes", {}, sort=[("_id", -1)], limit=300)


def move_stock(
    product_id: Any,
    qty: int,
    reason: str,
    ref: str | None,
    user_id: int,
    session: ClientSession | None,
    set_fields: dict[str, Any] | None = None,
    metadata: dict[str, Any] | None = None,
) -> dict[str, Any]:
    pid = int(product_id)
    existing_prod = by_id("products", pid, session=session)
    if not existing_prod:
        fail("Producto no encontrado", 404)
    flt: dict[str, Any] = {"_id": pid}
    if qty < 0:
        flt["stock"] = {"$gte": -qty}
    change: dict[str, Any] = {"$inc": {"stock": qty}}
    branch_id = metadata.get("branch_id") if metadata else None
    merged_set = dict(set_fields or {})
    if branch_id is not None:
        branches = _ensure_default_branch()
        by_branch = {str(k): int(v or 0) for k, v in (existing_prod.get("stock_by_branch") or {}).items()}
        if not by_branch and branches:
            by_branch[str(branches[0]["id"])] = int(existing_prod.get("stock") or 0)
        bkey = str(int(branch_id))
        by_branch[bkey] = max(0, by_branch.get(bkey, 0) + qty)
        merged_set["stock_by_branch"] = by_branch
    if merged_set:
        change["$set"] = merged_set
    p = col("products").find_one_and_update(
        flt, change, return_document=ReturnDocument.AFTER, session=session
    )
    if not p:
        fail("No hay existencia suficiente. Revisa el inventario.")
    mv: dict[str, Any] = {
        "product_id": p["_id"],
        "qty": qty,
        "reason": reason,
        "ref": ref,
        "user_id": user_id,
        "day": today(),
        "created_at": datetime.now(timezone.utc),
    }
    if metadata:
        mv.update({k: v for k, v in metadata.items() if k != "tutorial_session_id"})
        if metadata.get("tutorial_session_id"):
            mv["tutorial_session_id"] = metadata["tutorial_session_id"]
    return {"stock": p["stock"], "stock_by_branch": p.get("stock_by_branch"), "movement": insert("movements", mv, session=session)}


@router.post("/products/{product_id}/adjust")
async def adjust_product_stock(
    product_id: int,
    request: Request,
    user: dict[str, Any] = Depends(require_roles("bodega")),
):
    b = await request.json()
    qty = int(num(b.get("qty"), "cantidad", min_val=-100000, integer=True))
    reason = text(b.get("reason"), "motivo")
    meta = {"branch_id": int(b["branch_id"])} if b.get("branch_id") else None
    return tx(lambda s: move_stock(product_id, qty, reason, None, user["id"], s, metadata=meta))


@router.get("/movements")
def list_movements(user: dict[str, Any] = Depends(require_roles("bodega"))):
    rows = find("movements", {}, sort=[("_id", -1)], limit=200)
    products = lookup("products", [r.get("product_id") for r in rows])
    users = lookup("users", [r.get("user_id") for r in rows])
    return [
        {
            **r,
            "sku": products.get(r["product_id"], {}).get("sku"),
            "product": products.get(r["product_id"], {}).get("name"),
            "user_name": users.get(r["user_id"], {}).get("name"),
        }
        for r in rows
    ]


# ---------- Proveedores y compras (CPP) ----------
@router.get("/suppliers")
def list_suppliers(user: dict[str, Any] = Depends(require_roles("bodega"))):
    return find("suppliers", {}, sort=[("name", 1)])


@router.post("/suppliers")
async def create_supplier(request: Request, user: dict[str, Any] = Depends(require_roles())):
    b = await request.json()
    training = (
        assert_active_tutorial_session(b.get("tutorial_session_id"), user["id"])
        if b.get("tutorial_session_id")
        else None
    )
    rfc_val = opt(b.get("rfc"))
    credit_days = (
        int(num(b.get("credit_days"), "días de crédito", min_val=0, integer=True))
        if b.get("credit_days") not in (None, "")
        else 0
    )
    doc: dict[str, Any] = {
        "name": text(b.get("name"), "nombre"),
        "phone": opt(b.get("phone")),
        "contact": opt(b.get("contact")),
        "rfc": rfc_val.upper() if rfc_val else None,
        "credit_days": credit_days,
        "category": opt(b.get("category")),
        "bank_info": opt(b.get("bank_info")),
    }
    if training:
        doc["tutorial_session_id"] = training["id"]
    return insert("suppliers", doc)


@router.put("/suppliers/{supplier_id}")
async def update_supplier(
    supplier_id: int,
    request: Request,
    user: dict[str, Any] = Depends(require_roles()),
):
    b = await read_json_dict(request)
    existing = by_id("suppliers", supplier_id)
    if not existing:
        fail("Proveedor no encontrado", 404)
    fields: dict[str, Any] = {}
    if "name" in b:
        fields["name"] = text(b.get("name"), "nombre")
    for key in ("phone", "contact", "category", "bank_info"):
        if key in b:
            fields[key] = opt(b.get(key))
    if "rfc" in b:
        rfc_val = opt(b.get("rfc"))
        fields["rfc"] = rfc_val.upper() if rfc_val else None
    if "credit_days" in b:
        fields["credit_days"] = (
            int(num(b.get("credit_days"), "días de crédito", min_val=0, integer=True))
            if b.get("credit_days") not in (None, "")
            else 0
        )
    if not fields:
        return existing
    updated = _update("suppliers", supplier_id, fields)
    log_audit("supplier_updated", "suppliers", supplier_id, user, {"fields": list(fields.keys())})
    return updated


@router.get("/purchases")
def list_purchases(user: dict[str, Any] = Depends(require_roles("bodega"))):
    rows = find("purchases", {}, sort=[("_id", -1)], limit=200)
    suppliers = lookup("suppliers", [r.get("supplier_id") for r in rows])
    res = []
    for raw in rows:
        p = {k: v for k, v in raw.items() if k != "invoice_ref"}
        p["supplier"] = suppliers.get(p.get("supplier_id"), {}).get("name")
        p["detail"] = ", ".join(f"{i['qty']} x {i['name']}" for i in p.get("items", []))
        res.append(p)
    return res


@router.post("/purchases")
async def create_purchase(request: Request, user: dict[str, Any] = Depends(require_roles())):
    b = await request.json()
    training = (
        assert_active_tutorial_session(b.get("tutorial_session_id"), user["id"])
        if b.get("tutorial_session_id")
        else None
    )
    supplier = by_id("suppliers", b.get("supplier_id"))
    if not supplier:
        fail("Elige un proveedor")
    if training and supplier.get("tutorial_session_id") != training["id"]:
        fail("Usa el proveedor temporal de esta guía")
    raw_items = b.get("items")
    if not isinstance(raw_items, list) or not raw_items:
        fail("Agrega al menos un producto")
    if any(not isinstance(item, dict) for item in raw_items):
        fail("Producto no válido")
    products_map = lookup("products", [item.get("product_id") for item in raw_items])
    items = []
    for item in raw_items:
        try:
            pid = int(item.get("product_id"))
        except (TypeError, ValueError):
            pid = 0
        p = products_map.get(pid)
        if not p:
            fail("Producto no encontrado")
        items.append(
            {
                "product_id": p["id"],
                "name": p["name"],
                "qty": int(num(item.get("qty"), "cantidad", min_val=1, integer=True)),
                "cost": money(cents(num(item.get("cost"), "costo"))),
            }
        )
    credit_days = int(supplier.get("credit_days") or 0)
    if b.get("due_date"):
        due = valid_date(b.get("due_date"), "vencimiento")
    elif credit_days > 0:
        due = add_days(today(), credit_days)
    else:
        due = None

    doc: dict[str, Any] = {
        "supplier_id": supplier["id"],
        "items": items,
        "status": "pedida",
        "paid": 0,
        "notes": opt(b.get("notes")),
        "due_date": due,
        "payment_history": [],
        "expected_date": valid_date(b.get("expected_date"), "llegada") if b.get("expected_date") else None,
        "total": money(sum(cents(i["cost"]) * i["qty"] for i in items)),
        "created_at": datetime.now(timezone.utc),
    }
    if training:
        doc["tutorial_session_id"] = training["id"]
    return insert("purchases", doc)


@router.post("/purchases/{purchase_id}/receive")
async def receive_purchase(
    purchase_id: int,
    request: Request,
    user: dict[str, Any] = Depends(require_roles("bodega")),
):
    raw_body = await request.body()
    b = await request.json() if raw_body else {}
    partial_map: dict[int, int] = {}
    if isinstance(b, dict) and isinstance(b.get("items"), list):
        for entry in b["items"]:
            if not isinstance(entry, dict):
                continue
            pid = int(num(entry.get("product_id"), "producto", min_val=1, integer=True))
            q_val = int(num(entry.get("qty"), "cantidad recibida", min_val=0, integer=True))
            if q_val > 0:
                partial_map[pid] = partial_map.get(pid, 0) + q_val

    def _run(session: ClientSession | None):
        c = by_id("purchases", purchase_id, session=session)
        if not c or c.get("status") not in ("pedida", "parcial"):
            fail("La compra no está pendiente de recibir")
        meta = {"tutorial_session_id": c["tutorial_session_id"]} if c.get("tutorial_session_id") else {}
        updated_items = []
        any_received = False
        all_received = True
        for i in c.get("items", []):
            ordered = int(i["qty"])
            already = int(i.get("received_qty") or 0)
            pending = max(0, ordered - already)
            to_rec = min(pending, partial_map[int(i["product_id"])]) if partial_map else pending
            if to_rec > 0:
                any_received = True
                move_stock(
                    i["product_id"],
                    to_rec,
                    "compra",
                    f"Compra {c['id']}",
                    user["id"],
                    session,
                    {"cost": i["cost"]},
                    meta,
                )
            next_rec = already + to_rec
            if next_rec < ordered:
                all_received = False
            updated_items.append({**i, "received_qty": next_rec})
        if not any_received:
            fail("Indica al menos una unidad válida por recibir")
        next_status = "recibida" if all_received else "parcial"
        col("purchases").update_one(
            {"_id": c["id"]},
            {"$set": {"items": updated_items, "status": next_status}},
            session=session,
        )
        return {"ok": True, "status": next_status}

    return tx(_run)


@router.post("/purchases/{purchase_id}/pay")
async def pay_purchase(
    purchase_id: int,
    request: Request,
    user: dict[str, Any] = Depends(require_roles()),
):
    b = await request.json()
    amount = money(cents(num(b.get("amount"), "monto", min_val=0.01)))
    how = method(b.get("method") or "transferencia")
    reference = opt(b.get("reference"))

    def _run(session: ClientSession | None):
        c = by_id("purchases", purchase_id, session=session)
        if not c or cents(c.get("paid", 0)) + cents(amount) > cents(c.get("total", 0)):
            fail("El pago excede lo que se debe")
        if c.get("tutorial_session_id"):
            assert_active_tutorial_session(c["tutorial_session_id"], user["id"], session)
        else:
            assert_day_open(today(), session)
        now = datetime.now(timezone.utc)
        entry: dict[str, Any] = {
            "amount": amount,
            "method": how,
            "reference": reference,
            "day": today(),
            "user_id": user["id"],
            "created_at": now,
        }
        if c.get("tutorial_session_id"):
            entry["tutorial_session_id"] = c["tutorial_session_id"]
        col("purchases").update_one(
            {"_id": c["id"]},
            {
                "$set": {"paid": money(cents(c.get("paid", 0)) + cents(amount))},
                "$push": {"payment_history": entry},
            },
            session=session,
        )
        expense: dict[str, Any] = {
            "concept": f"Pago a proveedor, compra {c['id']}" + (f" ({reference})" if reference else ""),
            "category": "Proveedores",
            "amount": amount,
            "method": how,
            "user_id": user["id"],
            "day": today(),
            "created_at": now,
        }
        if c.get("tutorial_session_id"):
            expense["tutorial_session_id"] = c["tutorial_session_id"]
        insert("expenses", expense, session=session)
        return {"ok": True}

    return tx(_run)


@router.put("/users/{user_id}")
async def update_user_account(
    user_id: int,
    request: Request,
    user: dict[str, Any] = Depends(require_roles()),
):
    existing = by_id("users", user_id)
    if not existing:
        fail("Registro no encontrado", 404)
    b = await read_json_dict(request)
    upd: dict[str, Any] = {"updated_at": datetime.now(timezone.utc)}
    if "name" in b:
        upd["name"] = text(b.get("name"), "nombre")
    role_changed = False
    if "role" in b:
        new_role = one_of(b.get("role"), ["admin", "vendedor", "cobrador", "repartidor", "bodega"], "rol")
        if int(user_id) == int(user["id"]) and new_role != "admin":
            fail("No puedes quitar el rol de administrador a tu propia cuenta")
        role_changed = new_role != existing.get("role")
        upd["role"] = new_role
    if "commission_pct" in b:
        pct = num(b.get("commission_pct"), "comisión", min_val=0)
        if pct > 100:
            fail("Comisión no válida")
        upd["commission_pct"] = pct
    password_changed = False
    if opt(b.get("password")):
        pw = str(b.get("password") or "")
        if len(pw) < 8:
            fail("La contraseña debe tener al menos 8 caracteres")
        upd["password_hash"] = hash_password(pw)
        password_changed = True
    update_doc: dict[str, Any] = {"$set": upd}
    if role_changed or password_changed:
        update_doc["$inc"] = {"token_version": 1}
    doc = out(
        col("users").find_one_and_update(
            {"_id": int(user_id)},
            update_doc,
            return_document=ReturnDocument.AFTER,
        )
    )
    if not doc:
        fail("Registro no encontrado", 404)
    log_audit("user_updated", "users", int(user_id), user, {"role": doc.get("role"), "commission_pct": doc.get("commission_pct")})
    return {k: v for k, v in doc.items() if k != "password_hash"}

    return tx(_run)


# ---------- Sucursales y Traspasos ----------
def _ensure_default_branch() -> list[dict[str, Any]]:
    rows = find("branches", {}, sort=[("_id", 1)])
    if not rows:
        stored = out(col("settings").find_one({"_id": 1})) or {}
        insert(
            "branches",
            {
                "name": stored.get("name") or "Sucursal Principal",
                "address": stored.get("address") or "Av. Niños Héroes #2021",
                "city": stored.get("city") or "Nuevo Laredo, Tamps.",
                "phone": stored.get("phone") or "867-104-81-42",
                "is_default": True,
                "created_at": datetime.now(timezone.utc),
            },
        )
        rows = find("branches", {}, sort=[("_id", 1)])
    return rows


@router.get("/branches")
def list_branches(user: dict[str, Any] = Depends(require_roles("vendedor", "bodega", "repartidor"))):
    return _ensure_default_branch()


@router.post("/branches")
async def create_branch(request: Request, user: dict[str, Any] = Depends(require_roles())):
    _ensure_default_branch()
    b = await read_json_dict(request)
    doc = insert(
        "branches",
        {
            "name": text(b.get("name"), "nombre de sucursal"),
            "address": opt(b.get("address")) or "",
            "city": opt(b.get("city")) or "Nuevo Laredo, Tamps.",
            "phone": opt(b.get("phone")) or "",
            "is_default": False,
            "created_at": datetime.now(timezone.utc),
        },
    )
    log_audit("branch_created", "branches", doc["id"], user, {"name": doc["name"]})
    return doc


@router.post("/products/{product_id}/transfer")
async def transfer_product_stock(
    product_id: int,
    request: Request,
    user: dict[str, Any] = Depends(require_roles("bodega")),
):
    branches = _ensure_default_branch()
    branch_ids = {int(br["id"]): br for br in branches}
    b = await read_json_dict(request)
    from_id = int(num(b.get("from_branch_id"), "sucursal origen", min_val=1, integer=True))
    to_id = int(num(b.get("to_branch_id"), "sucursal destino", min_val=1, integer=True))
    qty = int(num(b.get("qty"), "cantidad", min_val=1, integer=True))
    if from_id == to_id:
        fail("La sucursal de origen y destino deben ser distintas")
    if from_id not in branch_ids or to_id not in branch_ids:
        fail("Sucursal no encontrada", 404)

    def _run(session: ClientSession | None):
        p = by_id("products", product_id, session=session)
        if not p:
            fail("Producto no encontrado", 404)
        total_stock = int(p.get("stock") or 0)
        by_branch = {str(k): int(v or 0) for k, v in (p.get("stock_by_branch") or {}).items()}
        if not by_branch:
            default_id = str(branches[0]["id"])
            by_branch[default_id] = total_stock
        from_key = str(from_id)
        to_key = str(to_id)
        from_qty = by_branch.get(from_key, 0)
        if from_qty < qty:
            fail(f"Existencia insuficiente en {branch_ids[from_id]['name']} ({from_qty} disponibles)")
        by_branch[from_key] = from_qty - qty
        by_branch[to_key] = by_branch.get(to_key, 0) + qty
        col("products").update_one(
            {"_id": p["id"]},
            {"$set": {"stock_by_branch": by_branch, "updated_at": datetime.now(timezone.utc)}},
            session=session,
        )
        mv = insert(
            "stock_movements",
            {
                "product_id": p["id"],
                "qty": qty,
                "reason": "traspaso",
                "ref": f"{branch_ids[from_id]['name']} -> {branch_ids[to_id]['name']}" + (f" ({opt(b.get('notes'))})" if opt(b.get("notes")) else ""),
                "from_branch_id": from_id,
                "to_branch_id": to_id,
                "user_id": user["id"],
                "day": today(),
                "created_at": datetime.now(timezone.utc),
            },
            session=session,
        )
        log_audit("stock_transferred", "products", p["id"], user, {"from": from_id, "to": to_id, "qty": qty}, session=session)
        return {"ok": True, "stock_by_branch": by_branch, "movement_id": mv["id"]}

    return tx(_run)


# ---------- Proyectos de Simulador 3D de Cuartos ----------
@router.get("/room-designs")
def list_room_designs(user: dict[str, Any] = Depends(require_roles("vendedor"))):
    return find("room_designs", {"tutorial_session_id": {"$exists": False}}, sort=[("_id", -1)], limit=100)


@router.post("/room-designs")
async def save_room_design(request: Request, user: dict[str, Any] = Depends(require_roles("vendedor"))):
    b = await read_json_dict(request)
    name = text(b.get("name"), "nombre del diseño")
    raw_items = b.get("items")
    if not isinstance(raw_items, list) or not raw_items:
        fail("Agrega al menos un mueble al cuarto antes de guardar")
    clean_items = []
    for it in raw_items[:40]:
        if isinstance(it, dict):
            clean_items.append(
                {
                    "product_id": int(num(it.get("product_id"), "producto", min_val=1, integer=True)),
                    "x_cm": float(it.get("x_cm") or 0),
                    "z_cm": float(it.get("z_cm") or 0),
                    "rot_deg": int(it.get("rot_deg") or 0),
                }
            )
    doc = insert(
        "room_designs",
        {
            "name": name[:80],
            "customer_id": int(b["customer_id"]) if b.get("customer_id") else None,
            "room_width_cm": float(num(b.get("room_width_cm") or 450, "ancho", min_val=120)),
            "room_depth_cm": float(num(b.get("room_depth_cm") or 380, "largo", min_val=120)),
            "floor_finish": opt(b.get("floor_finish")) or "roble",
            "items": clean_items,
            "created_by": user["id"],
            "created_by_name": user["name"],
            "day": today(),
            "created_at": datetime.now(timezone.utc),
        },
    )
    return doc


@router.delete("/room-designs/{design_id}")
def delete_room_design(design_id: int, user: dict[str, Any] = Depends(require_roles("vendedor"))):
    res = col("room_designs").delete_one({"_id": int(design_id)})
    deleted = res if isinstance(res, int) else getattr(res, "deleted_count", 0)
    if not deleted:
        fail("Diseño no encontrado", 404)
    return {"ok": True}
