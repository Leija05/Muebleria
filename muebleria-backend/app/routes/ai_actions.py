from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import re
import time
import uuid
from typing import Any

from fastapi import APIRouter, Depends, Request
from pymongo.errors import DuplicateKeyError

from ..db import assert_day_open, by_id, col, find, insert, tx
from ..util import fail, get_current_user, method, num, today

router = APIRouter()

TOKEN_TTL_S = 900
ACTION_ROLES = {
    "create_customer": ("vendedor",),
    "update_customer": ("vendedor",),
    "update_credit": ("admin",),
    "create_product": ("admin",),
    "update_product": ("admin",),
    "adjust_stock": ("bodega",),
    "create_expense": ("admin",),
}
ACTION_LABELS = {
    "create_customer": "Alta de cliente",
    "update_customer": "Actualización de cliente",
    "update_credit": "Actualización de crédito",
    "create_product": "Alta de producto",
    "update_product": "Actualización de producto",
    "adjust_stock": "Ajuste de inventario",
    "create_expense": "Registro de gasto",
}

CUSTOMER_EXTRA_TEXT_FIELDS = (
    "email",
    "curp",
    "ine_folio",
    "occupation",
    "workplace",
    "work_address",
    "job_position",
    "work_phone",
    "emergency_contact_name",
    "emergency_contact_phone",
    "emergency_contact_relation",
    "credit_officer_name",
    "credit_notes",
)


def _secret() -> str:
    secret = os.getenv("JWT_SECRET", "")
    if not secret:
        raise RuntimeError("Falta JWT_SECRET en el archivo .env")
    return secret + ":ai-actions"


def _b64u(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _unb64u(data: str) -> bytes:
    return base64.urlsafe_b64decode(data + "=" * (-len(data) % 4))


def sign_action(action: dict[str, Any], user: dict[str, Any]) -> str:
    body = {
        "action": action,
        "uid": user["id"],
        "jti": uuid.uuid4().hex,
        "exp": int(time.time()) + TOKEN_TTL_S,
    }
    raw = _b64u(json.dumps(body, ensure_ascii=False, separators=(",", ":")).encode("utf-8"))
    sig = _b64u(hmac.new(_secret().encode("utf-8"), raw.encode("ascii"), hashlib.sha256).digest())
    return f"AIA1.{raw}.{sig}"


def verify_action(token: Any, user: dict[str, Any]) -> dict[str, Any]:
    if not isinstance(token, str) or not token.startswith("AIA1."):
        fail("La confirmación no es válida; vuelve a solicitar la acción")
    parts = token.split(".")
    if len(parts) != 3:
        fail("La confirmación no es válida")
    expected = _b64u(hmac.new(_secret().encode("utf-8"), parts[1].encode("ascii"), hashlib.sha256).digest())
    if not hmac.compare_digest(parts[2], expected):
        fail("La confirmación no es válida")
    try:
        body = json.loads(_unb64u(parts[1]).decode("utf-8"))
    except Exception:
        fail("La confirmación no es válida")
    if int(body.get("exp") or 0) < int(time.time()):
        fail("La confirmación expiró; vuelve a solicitar la acción")
    if body.get("uid") != user["id"]:
        fail("Esta confirmación pertenece a otro usuario")
    jti = body.get("jti")
    if not isinstance(jti, str) or not jti:
        fail("La confirmación no es válida; vuelve a solicitar la acción")
    try:
        col("ai_action_tokens").insert_one({"_id": jti, "uid": user["id"], "exp": int(body["exp"])})
    except DuplicateKeyError:
        fail("Esta confirmación ya fue utilizada; vuelve a solicitar la acción")
    return body["action"] if isinstance(body.get("action"), dict) else fail("Acción no válida")


def can_perform(action_type: str, user: dict[str, Any]) -> bool:
    allowed = ACTION_ROLES.get(action_type)
    return bool(allowed) and (user.get("role") == "admin" or user.get("role") in allowed)


def _clean_text(value: Any, max_len: int = 160) -> str | None:
    if not isinstance(value, str):
        return None
    cleaned = re.sub(r"\s+", " ", value).strip(" .,;:")
    return cleaned[:max_len] or None


def _clean_number(value: Any) -> float | None:
    if isinstance(value, (int, float)):
        return float(value)
    if isinstance(value, str):
        cleaned = re.sub(r"[^0-9.\-]", "", value)
        try:
            return float(cleaned)
        except ValueError:
            return None
    return None


def normalize_action(raw: Any) -> dict[str, Any] | None:
    if not isinstance(raw, dict):
        return None
    action_type = str(raw.get("type") or "")
    payload = raw.get("payload") if isinstance(raw.get("payload"), dict) else {}
    if action_type not in ACTION_ROLES:
        return None
    clean: dict[str, Any] = {}
    if action_type in ("create_customer", "update_customer", "update_credit"):
        for key in ("search_name", "name", "phone", "address", "neighborhood", "city", "references_text", *CUSTOMER_EXTRA_TEXT_FIELDS):
            val = _clean_text(payload.get(key), 200)
            if val:
                clean[key] = val
        if action_type == "create_customer":
            clean.pop("search_name", None)
        for key in ("credit_limit", "monthly_income"):
            val = _clean_number(payload.get(key))
            if val is not None and val >= 0:
                clean[key] = round(val, 2)
        for key in ("credit_approved", "id_checked"):
            if key in payload:
                clean[key] = payload[key] is True or str(payload[key]).lower() in ("true", "sí", "si", "1")
        if "customer_id" in payload:
            cid = _clean_number(payload.get("customer_id"))
            if cid is not None and cid > 0:
                clean["customer_id"] = int(cid)
    elif action_type in ("create_product", "update_product"):
        for key in ("product_ref", "name", "sku", "category", "color", "material", "shape_3d", "zone"):
            val = _clean_text(payload.get(key), 120)
            if val:
                clean[key] = val
        for key in ("price_cash", "price_credit", "cost", "stock", "min_stock", "width_cm", "height_cm", "depth_cm"):
            val = _clean_number(payload.get(key))
            if val is not None and val >= 0:
                clean[key] = round(val, 2)
        if "product_id" in payload:
            pid = _clean_number(payload.get("product_id"))
            if pid is not None and pid > 0:
                clean["product_id"] = int(pid)
    elif action_type == "adjust_stock":
        pid = _clean_number(payload.get("product_id"))
        ref = _clean_text(payload.get("product_ref"), 120)
        qty = _clean_number(payload.get("qty"))
        reason = _clean_text(payload.get("reason"), 200)
        if (pid is None and not ref) or qty is None or qty == 0 or not reason:
            return None
        clean = {"qty": int(qty), "reason": reason}
        if pid is not None and pid > 0:
            clean["product_id"] = int(pid)
        if ref:
            clean["product_ref"] = ref
    elif action_type == "create_expense":
        concept = _clean_text(payload.get("concept"), 160)
        amount = _clean_number(payload.get("amount"))
        if not concept or amount is None or amount <= 0:
            return None
        clean = {"concept": concept, "amount": round(amount, 2), "method": method(payload.get("method") or "efectivo")}
        category = _clean_text(payload.get("category"), 80)
        if category:
            clean["category"] = category

    if not clean or (action_type in ("create_customer", "create_product") and not clean.get("name")):
        return None
    if action_type == "update_customer" and not (clean.get("customer_id") or clean.get("search_name") or clean.get("name") or clean.get("phone")):
        return None
    if action_type == "update_product" and not (clean.get("product_id") or clean.get("product_ref") or clean.get("sku") or clean.get("name")):
        return None
    if action_type == "update_credit" and not (clean.get("customer_id") or clean.get("search_name") or clean.get("name")):
        return None
    summary = _clean_text(raw.get("summary"), 240) or ACTION_LABELS[action_type]
    confirm_message = _clean_text(raw.get("confirm_message"), 400) or f"¿Confirmas {summary.lower()}?"
    return {
        "type": action_type,
        "label": ACTION_LABELS[action_type],
        "summary": summary,
        "confirm_message": confirm_message,
        "payload": clean,
    }


def _customer_lines(action: dict[str, Any]) -> list[str]:
    p = action["payload"]
    lines = []
    for key, label in [
        ("name", "Nombre"),
        ("phone", "Teléfono"),
        ("address", "Dirección"),
        ("neighborhood", "Colonia"),
        ("city", "Ciudad"),
        ("references_text", "Referencias domicilio"),
        ("curp", "CURP"),
        ("ine_folio", "INE"),
        ("occupation", "Ocupación"),
        ("workplace", "Empresa / trabajo"),
        ("monthly_income", "Ingreso mensual"),
        ("emergency_contact_name", "Contacto de respaldo"),
        ("emergency_contact_phone", "Teléfono respaldo"),
        ("emergency_contact_relation", "Parentesco respaldo"),
        ("credit_officer_name", "Asesor que tramitó"),
        ("credit_limit", "Límite de crédito"),
        ("credit_approved", "Crédito aprobado"),
        ("id_checked", "Identificación verificada"),
    ]:
        if key in p:
            val = p[key]
            if isinstance(val, bool):
                val = "Sí" if val else "No"
            lines.append(f"• {label}: {val}")
    return lines


def build_confirm_message(action: dict[str, Any]) -> str:
    kind = action["type"]
    p = action["payload"]
    if kind == "create_customer":
        return "Voy a agregar este cliente:\n" + "\n".join(_customer_lines(action)) + "\n\n¿Confirmas el alta?"
    if kind == "update_customer":
        target_label = p.get("search_name") or p.get("name")
        target = f" (ID #{p['customer_id']})" if p.get("customer_id") else (f" '{target_label}'" if target_label else "")
        return f"Voy a actualizar el cliente{target}:\n" + "\n".join(_customer_lines(action)) + "\n\n¿Confirmas los cambios?"
    if kind == "update_credit":
        return "Voy a actualizar el crédito:\n" + "\n".join(_customer_lines(action)) + "\n\n¿Confirmas?"
    if kind in ("create_product", "update_product"):
        lines = [f"• {k}: {v}" for k, v in p.items()]
        verb = "agregar este producto" if kind == "create_product" else "actualizar este producto"
        return f"Voy a {verb}:\n" + "\n".join(lines) + "\n\n¿Confirmas los cambios?"
    if kind == "adjust_stock":
        sign = "+" if int(p["qty"]) > 0 else ""
        return f"Voy a ajustar el inventario del producto {p.get('product_ref') or '#' + str(p['product_id'])} en {sign}{p['qty']} piezas.\nMotivo: {p['reason']}\n\n¿Confirmas el ajuste?"
    if kind == "create_expense":
        return f"Voy a registrar un gasto por ${p['amount']} · {p['concept']} ({p['method']}).\n\n¿Confirmas?"
    return action["confirm_message"]


def _extract_kv(question: str) -> dict[str, str]:
    """Parse structured `Clave: Valor` fields separated by newlines, pipes, or semicolons."""
    out_map: dict[str, str] = {}
    chunks = re.split(r"[\n|;]+", question)
    for chunk in chunks:
        if ":" not in chunk:
            continue
        k, v = chunk.split(":", 1)
        key_norm = re.sub(r"\s+", " ", k.strip().lower())
        val_clean = v.strip(" .")
        if key_norm and val_clean:
            out_map[key_norm] = val_clean
    return out_map


def _kv_get(kv: dict[str, str], *aliases: str) -> str | None:
    for alias in aliases:
        for k, v in kv.items():
            if alias == k or alias in k:
                return v
    return None


def guided_prompt_for(question: str) -> str | None:
    q = re.sub(r"\s+", " ", question.strip().lower())
    bare_customer_add = q in ("agregar cliente", "nuevo cliente", "crear cliente", "alta cliente")
    bare_customer_mod = q in ("modificar cliente", "editar cliente", "actualizar cliente")
    bare_product_add = q in ("agregar producto", "nuevo producto", "crear producto", "alta producto")
    bare_product_mod = q in ("modificar producto", "editar producto", "actualizar producto")
    bare_stock = q in ("ajustar stock", "ajustar inventario", "modificar stock", "cambiar stock")
    bare_credit = q in ("autorizar crédito", "autorizar credito", "modificar crédito", "modificar credito")

    if bare_customer_add:
        return (
            "Para registrar un cliente completo con todos sus datos, envíame un mensaje con esta estructura (puedes quitar los opcionales):\n\n"
            "Agregar cliente\n"
            "Nombre: Ana López Pérez\n"
            "Teléfono: 8671234567\n"
            "Dirección: Calle Reforma #214\n"
            "Colonia: Centro\n"
            "Ciudad: Nuevo Laredo\n"
            "Referencias: Casa beige frente a parque\n"
            "Contacto respaldo: Juan López (8679998888, Hermano)\n"
            "Crédito: 8000"
        )
    if bare_customer_mod:
        return (
            "Para modificar un cliente existente, indícame a quién buscar (Nombre o ID) y los campos a cambiar:\n\n"
            "Modificar cliente\n"
            "Buscar: Ana López Pérez\n"
            "Teléfono: 8670001122\n"
            "Dirección: Av. Guerrero #405\n"
            "Colonia: Juárez\n"
            "Ciudad: Nuevo Laredo\n"
            "Contacto respaldo: María Pérez (8675554433)\n"
            "Crédito: 12000"
        )
    if bare_product_add:
        return (
            "Para agregar un producto nuevo al catálogo, copia y llena esta estructura:\n\n"
            "Agregar producto\n"
            "Nombre: Sala Modular Oslo 3P\n"
            "SKU: SAL-OSL-01\n"
            "Categoría: sala\n"
            "Color: Gris oxford\n"
            "Material: tela\n"
            "Precio contado: 14500\n"
            "Precio crédito: 16900\n"
            "Costo: 9200\n"
            "Stock: 4"
        )
    if bare_product_mod:
        return (
            "Para modificar precio, categoría o color de un producto existente, usa esta estructura:\n\n"
            "Modificar producto\n"
            "SKU: SAL-OSL-01\n"
            "Nombre: Sala Modular Oslo 3P\n"
            "Precio contado: 15200\n"
            "Precio crédito: 17500\n"
            "Color: Gris grafito"
        )
    if bare_stock:
        return (
            "Para ajustar existencias de inventario en bodega, usa esta estructura:\n\n"
            "Ajustar stock\n"
            "Producto: SAL-OSL-01\n"
            "Cantidad: +3\n"
            "Motivo: Llegada de mercancía a bodega"
        )
    if bare_credit:
        return (
            "Para aprobar o actualizar el crédito de un cliente (requiere ID verificada):\n\n"
            "Autorizar crédito\n"
            "Buscar: Ana López Pérez\n"
            "Límite: 15000\n"
            "Contacto respaldo: Pedro López (8671112233)"
        )
    return None


def _local_intent(question: str) -> dict[str, Any] | None:
    q = question.lower()
    kv = _extract_kv(question)

    is_product = any(w in q for w in ("producto", "mueble", "sku", "artículo", "articulo", "catálogo", "catalogo"))
    is_stock = any(w in q for w in ("ajustar stock", "ajusta stock", "ajustar inventario", "ajusta inventario")) or (
        ("stock" in q or "inventario" in q) and ("ajusta" in q or "cantidad" in kv)
    )
    is_customer = any(w in q for w in ("cliente", "clienta")) or (not is_product and bool(_kv_get(kv, "teléfono", "telefono", "dirección", "direccion")))
    is_create = any(w in q for w in ("agrega", "agregar", "crea", "crear", "alta", "nuevo", "nueva", "registra", "registrar"))
    is_update = any(w in q for w in ("modifica", "modificar", "actualiza", "actualizar", "edita", "editar", "cambia", "cambiar", "autoriza", "autorizar"))

    # 1. Stock adjustment
    if is_stock and kv:
        ref = _kv_get(kv, "producto", "sku", "nombre")
        qty = _clean_number(_kv_get(kv, "cantidad", "qty", "piezas"))
        reason = _kv_get(kv, "motivo", "razón", "razon") or "Ajuste solicitado desde asistente"
        if ref and qty is not None and qty != 0:
            action = normalize_action({
                "type": "adjust_stock",
                "payload": {"product_ref": ref, "qty": int(qty), "reason": reason},
            })
            if action:
                action["confirm_message"] = build_confirm_message(action)
                return action

    # 2. Product create or update
    if is_product and (is_create or is_update):
        action_type = "update_product" if (is_update and not is_create) else "create_product"
        payload: dict[str, Any] = {}
        if kv:
            if v := _kv_get(kv, "id"):
                payload["product_id"] = v
            if v := _kv_get(kv, "buscar", "referencia", "producto"):
                payload["product_ref"] = v
            if v := _kv_get(kv, "nombre"):
                payload["name"] = v
            if v := _kv_get(kv, "sku", "clave"):
                payload["sku"] = v.upper()
            if v := _kv_get(kv, "categoría", "categoria"):
                payload["category"] = v.lower()
            if v := _kv_get(kv, "color"):
                payload["color"] = v
            if v := _kv_get(kv, "material"):
                payload["material"] = v.lower()
            if v := _kv_get(kv, "precio contado", "contado"):
                payload["price_cash"] = v
            if v := _kv_get(kv, "precio crédito", "precio credito", "crédito", "credito"):
                payload["price_credit"] = v
            if v := _kv_get(kv, "costo"):
                payload["cost"] = v
            if v := _kv_get(kv, "stock", "existencias"):
                payload["stock"] = v
            if v := _kv_get(kv, "zona"):
                payload["zone"] = v
        if action_type == "update_product" and not payload.get("product_ref") and (payload.get("sku") or payload.get("name")):
            payload["product_ref"] = payload.get("sku") or payload.get("name")
        action = normalize_action({"type": action_type, "payload": payload})
        if action:
            action["confirm_message"] = build_confirm_message(action)
            return action

    # 3. Customer create / update / credit
    if is_customer and (is_create or is_update):
        is_credit_only = "autorizar" in q and "crédito" in q or "credito" in q and is_update and not _kv_get(kv, "teléfono", "telefono", "dirección", "direccion")
        action_type = "update_credit" if is_credit_only else ("update_customer" if (is_update and not is_create) else "create_customer")
        payload = {}
        if kv:
            if v := _kv_get(kv, "id"):
                payload["customer_id"] = v
            if v := _kv_get(kv, "buscar", "cliente"):
                payload["search_name"] = v
            if v := _kv_get(kv, "nombre"):
                payload["name"] = v
            if v := _kv_get(kv, "teléfono", "telefono", "celular", "whatsapp"):
                payload["phone"] = re.sub(r"[^0-9+\- ]", "", v).strip()
            if v := _kv_get(kv, "dirección", "direccion", "domicilio", "calle"):
                payload["address"] = v
            if v := _kv_get(kv, "colonia"):
                payload["neighborhood"] = v
            if v := _kv_get(kv, "ciudad", "municipio"):
                payload["city"] = v
            if v := _kv_get(kv, "referencias", "entre calles"):
                payload["references_text"] = v
            if v := _kv_get(kv, "contacto respaldo", "aval", "emergencia"):
                m_em = re.match(r"^(.*?)\s*\(([^)]+)\)\s*$", v)
                if m_em:
                    payload["emergency_contact_name"] = m_em.group(1).strip()
                    parts_em = [x.strip() for x in m_em.group(2).split(",")]
                    if parts_em:
                        payload["emergency_contact_phone"] = parts_em[0]
                    if len(parts_em) > 1:
                        payload["emergency_contact_relation"] = parts_em[1]
                else:
                    payload["emergency_contact_name"] = v
            if v := _kv_get(kv, "teléfono respaldo", "telefono respaldo"):
                payload["emergency_contact_phone"] = v
            if v := _kv_get(kv, "crédito", "credito", "límite", "limite"):
                limit = _clean_number(v)
                if limit is not None and limit > 0:
                    payload["credit_limit"] = limit
                    payload["credit_approved"] = True
                    payload["id_checked"] = True
        else:
            name_match = re.search(
                r"(?:nombre|llamad[oa]|se llama|de nombre|cliente)\s*(?:es|:)?\s*([A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ.'\-]+(?:\s+[A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ.'\-]+){0,3})",
                question,
                re.IGNORECASE,
            )
            phone_match = re.search(r"(?:tel[eé]fono|tel\.?|celular|whatsapp|m[oó]vil)\s*(?:es|:)?\s*([0-9+\-\s()]{7,20})", q)
            addr_match = re.search(r"(?:direcci[oó]n|domicilio|calle)\s*(?:es|:)?\s*([^,;\n]+?)(?=,?\s*(?:colonia|col\.|ciudad|tel[eé]fono|cr[eé]dito|referencias|$)|\s*$)", q)
            col_match = re.search(r"(?:colonia|col\.?)\s*(?:es|:)?\s*([^,;\n]+?)(?=,|;|\s+(?:ciudad|cr[eé]dito|tel[eé]fono|referencias)|$)", q)
            city_match = re.search(r"(?:ciudad|municipio)\s*(?:es|:)?\s*([^,;\n]+?)(?=,|;|\s+(?:cr[eé]dito|tel[eé]fono|referencias)|$)", q)
            ref_match = re.search(r"(?:referencias?)\s*(?:es|son|:)?\s*([^,;\n]+?)(?=,|;|\s+(?:cr[eé]dito|tel[eé]fono)|$)", q)
            credit_match = re.search(r"cr[eé]dito\s*(?:de|por|l[ií]mite|autorizado|aprobado)?\s*(?:de|:)?\s*\$?\s*([0-9][0-9,]*(?:\.[0-9]+)?)", q)
            if name_match:
                payload["name"] = _clean_text(name_match.group(1), 100)
            if phone_match:
                payload["phone"] = re.sub(r"[^0-9+]", "", phone_match.group(1))
            if addr_match:
                addr = _clean_text(addr_match.group(1), 160)
                if addr and len(addr) >= 3:
                    payload["address"] = addr
            if col_match:
                payload["neighborhood"] = _clean_text(col_match.group(1), 100)
            if city_match:
                payload["city"] = _clean_text(city_match.group(1), 100)
            if ref_match:
                payload["references_text"] = _clean_text(ref_match.group(1), 200)
            if credit_match:
                limit = _clean_number(credit_match.group(1))
                if limit is not None and limit > 0:
                    payload["credit_limit"] = limit
                    payload["credit_approved"] = True
                    payload["id_checked"] = True
        action = normalize_action({"type": action_type, "payload": payload})
        if action:
            action["confirm_message"] = build_confirm_message(action)
            return action
    return None


def _find_customer(clean: dict[str, Any]) -> dict[str, Any]:
    if clean.get("customer_id"):
        found = by_id("customers", clean["customer_id"])
        if found:
            return found
    if clean.get("phone"):
        found = next((c for c in find("customers", {"phone": clean["phone"]}, limit=1)), None)
        if found:
            return found
    target_name = clean.get("search_name") or clean.get("name")
    if target_name:
        found = next(
            (c for c in find("customers", {"name": {"$regex": re.escape(target_name), "$options": "i"}}, limit=5)
             if target_name.lower() in str(c.get("name", "")).lower()),
            None,
        )
        if found:
            return found
    fail("No encontré ese cliente; verifica el nombre o teléfono")


def _find_product(clean: dict[str, Any]) -> dict[str, Any]:
    if clean.get("product_id"):
        found = by_id("products", clean["product_id"])
        if found:
            return found
    ref = clean.get("product_ref")
    if ref:
        for key in ("sku", "name"):
            found = next((p for p in find("products", {key: {"$regex": re.escape(ref), "$options": "i"}}, limit=5)), None)
            if found:
                return found
    fail("No encontré ese producto; verifica el SKU o nombre")


def execute_action(action: dict[str, Any], user: dict[str, Any]) -> dict[str, Any]:
    action_type = action["type"]
    if not can_perform(action_type, user):
        fail(f"Tu rol no tiene permiso para: {ACTION_LABELS[action_type]}")
    p = action["payload"]

    if action_type == "create_customer":
        if not p.get("name") or not p.get("phone"):
            fail("El cliente necesita nombre y teléfono")
        if user.get("role") != "admin" and (
            p.get("credit_approved") or p.get("id_checked") or float(p.get("credit_limit") or 0) > 0
        ):
            fail("Solo un administrador puede autorizar o fijar límites de crédito", 403)
        if p.get("credit_approved") and not p.get("id_checked"):
            fail("Revisa la identificación antes de aprobar crédito")
        is_admin = user.get("role") == "admin"
        doc = {
            "name": p["name"],
            "phone": p["phone"],
            "address": p.get("address"),
            "neighborhood": p.get("neighborhood"),
            "city": p.get("city"),
            "references_text": p.get("references_text"),
            "id_checked": bool(p.get("id_checked")) if is_admin else False,
            "credit_approved": bool(p.get("credit_approved")) if is_admin else False,
            "credit_limit": float(p.get("credit_limit") or 0) if is_admin else 0.0,
            **{k: p[k] for k in (*CUSTOMER_EXTRA_TEXT_FIELDS, "monthly_income") if k in p and (is_admin or k != "credit_officer_name")},
            **({"credit_officer_name": p.get("credit_officer_name") or user["name"]} if is_admin and p.get("credit_approved") else {}),
            "created_by_name": user["name"],
            "created_at": __import__("datetime").datetime.now(__import__("datetime").timezone.utc),
        }
        created = insert("customers", doc)
        return {"message": f"Cliente agregado: {created['name']} (ID #{created['id']})", "result": created}

    if action_type in ("update_customer", "update_credit"):
        if user.get("role") != "admin" and action_type == "update_customer":
            if any(k in p for k in ("id_checked", "credit_approved", "credit_limit", "credit_officer_name")):
                fail("Solo un administrador puede autorizar o modificar límites de crédito", 403)
        target = _find_customer(p)
        if action_type == "update_credit":
            editable: tuple[str, ...] = ("id_checked", "credit_approved", "credit_limit", *CUSTOMER_EXTRA_TEXT_FIELDS, "monthly_income")
        elif user.get("role") == "admin":
            editable = ("name", "phone", "address", "neighborhood", "city", "references_text", "id_checked", "credit_approved", "credit_limit", *CUSTOMER_EXTRA_TEXT_FIELDS, "monthly_income")
        else:
            editable = ("name", "phone", "address", "neighborhood", "city", "references_text", *[k for k in CUSTOMER_EXTRA_TEXT_FIELDS if k != "credit_officer_name"], "monthly_income")
        changes = {k: p[k] for k in editable if k in p}
        if not changes:
            fail("No hay cambios para aplicar")
        if changes.get("credit_approved"):
            if not (changes.get("id_checked", target.get("id_checked"))):
                fail("Revisa la identificación antes de aprobar crédito")
            changes.setdefault("credit_officer_name", user["name"])
        col("customers").update_one({"_id": target["id"]}, {"$set": changes})
        return {"message": f"Cliente actualizado: {target.get('name')} (ID #{target['id']})", "result": {"id": target["id"], **changes}}

    if action_type == "update_product":
        target = _find_product(p)
        editable = ("name", "sku", "category", "color", "material", "shape_3d", "zone", "price_cash", "price_credit", "cost", "min_stock", "width_cm", "height_cm", "depth_cm")
        changes = {k: p[k] for k in editable if k in p}
        if not changes:
            fail("No hay cambios para aplicar al producto")
        col("products").update_one({"_id": target["id"]}, {"$set": changes})
        return {"message": f"Producto actualizado: {target.get('name')} ({target.get('sku')})", "result": {"id": target["id"], **changes}}

    if action_type == "adjust_stock":
        from .catalog import move_stock

        product = _find_product(p)
        qty = int(p["qty"])
        tx(lambda s: move_stock(product["id"], qty, p["reason"], None, user["id"], s))
        updated = by_id("products", product["id"]) or {}
        return {
            "message": f"Stock de {product.get('name')} ajustado en {'+' if qty > 0 else ''}{qty}. Nuevo stock: {updated.get('stock')}",
            "result": {"id": product["id"], "stock": updated.get("stock")},
        }

    if action_type == "create_product":
        if (p.get("sku") and col("products").find_one({"sku": p["sku"]})):
            fail("Ya existe un producto con ese SKU")
        doc = {
            "sku": p.get("sku") or f"IA-{int(time.time()) % 100000}",
            "name": p["name"],
            "category": p.get("category") or "otro",
            "color": p.get("color"),
            "material": p.get("material"),
            "shape_3d": p.get("shape_3d"),
            "cost": p.get("cost", 0),
            "price_cash": p.get("price_cash", 0),
            "price_credit": p.get("price_credit", 0),
            "stock": int(p.get("stock", 0)),
            "min_stock": int(p.get("min_stock", 1)),
            "active": True,
            "created_at": __import__("datetime").datetime.now(__import__("datetime").timezone.utc),
        }
        for key in ("width_cm", "height_cm", "depth_cm"):
            if key in p:
                doc[key] = p[key]
        created = insert("products", doc)
        return {"message": f"Producto agregado: {created['name']} ({created['sku']})", "result": created}

    if action_type == "create_expense":
        day_str = today()

        def _exp_tx(s):
            assert_day_open(day_str, s)
            doc = {
                "concept": p["concept"],
                "category": p.get("category") or "Otros",
                "amount": p["amount"],
                "method": p["method"],
                "day": day_str,
                "user_id": user["id"],
                "created_at": __import__("datetime").datetime.now(__import__("datetime").timezone.utc),
            }
            return insert("expenses", doc, session=s)

        created = tx(_exp_tx)
        return {"message": f"Gasto registrado por ${p['amount']} · {p['concept']}", "result": created}

    fail("Acción no reconocida")


@router.post("/ai/assistant/confirm")
async def ai_assistant_confirm(request: Request, user: dict[str, Any] = Depends(get_current_user)):
    b = await request.json()
    if not isinstance(b, dict) or b.get("confirmed") is not True:
        fail("Confirma la acción para continuar")
    action = verify_action(b.get("action_token"), user)
    result = execute_action(action, user)
    return {"ok": True, **result}


async def plan_assistant_action(question: str, ctx: dict[str, Any], user: dict[str, Any]) -> dict[str, Any] | None:
    capabilities = [k for k in ACTION_ROLES if can_perform(k, user)]
    prompt = f"""Eres el asistente operativo de Nova Furniture, una mueblería en México.
Analiza la solicitud del usuario y determina si pide MODIFICAR DATOS (agregar cliente, actualizar cliente/crédito, agregar producto, ajustar stock, registrar gasto) o solo PREGUNTAR.
NUNCA ejecutes cambios tú mismo: si hay una modificación, devuelve un plan para confirmación humana.
Datos actuales del negocio (JSON):
{json.dumps(ctx, ensure_ascii=False)}
Rol del usuario: {user.get('role')} | Acciones permitidas: {capabilities}
Solicitud: {question}
Devuelve ÚNICAMENTE un JSON válido con una de estas dos formas:
1) {{"mode":"answer","answer":"respuesta clara y breve en español, máximo 180 palabras"}}
2) {{"mode":"action","answer":"frase corta anunciando lo que se hará tras confirmar","action":{{"type":"{" | ".join(capabilities)}","summary":"resumen breve","payload":{{...}}}}}}
Para "create_customer" incluye name, phone (obligatorios) y address, neighborhood, city, references_text, credit_limit, credit_approved, id_checked si se mencionan.
Para "adjust_stock" incluye product_id o product_ref (nombre/SKU), qty (positivo o negativo) y reason.
Para "update_customer"/"update_credit" incluye customer_id o name o phone y los campos a cambiar.
Para "create_product" incluye name y los campos disponibles.
Para "create_expense" incluye concept, amount, method.
No inventes datos que el usuario no proporcionó. Si la acción no está permitida para este rol, devuelve mode=answer explicándolo."""
    from .ai import call_ai

    res = await call_ai(prompt=prompt, want_json=True)
    raw = res["result"] if isinstance(res["result"], dict) else {}
    if str(raw.get("mode")) != "action":
        return None
    action = normalize_action(raw.get("action"))
    if not action or not can_perform(action["type"], user):
        return None
    action["confirm_message"] = build_confirm_message(action)
    action["action_token"] = sign_action(action, user)
    return {"answer": _clean_text(raw.get("answer"), 400) or action["confirm_message"], "pending_action": action}
