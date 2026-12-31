from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import re
import time
from typing import Any

from fastapi import APIRouter, Depends, Request

from ..db import by_id, col, find, insert
from ..util import fail, get_current_user, method, num, today

router = APIRouter()

TOKEN_TTL_S = 900
ACTION_ROLES = {
    "create_customer": ("vendedor",),
    "update_customer": ("vendedor",),
    "update_credit": ("admin",),
    "create_product": ("admin",),
    "adjust_stock": ("bodega",),
    "create_expense": ("admin",),
}
ACTION_LABELS = {
    "create_customer": "Alta de cliente",
    "update_customer": "Actualización de cliente",
    "update_credit": "Actualización de crédito",
    "create_product": "Alta de producto",
    "adjust_stock": "Ajuste de inventario",
    "create_expense": "Registro de gasto",
}


def _secret() -> str:
    return os.getenv("JWT_SECRET", "nova-furniture-local") + ":ai-actions"


def _b64u(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _unb64u(data: str) -> bytes:
    return base64.urlsafe_b64decode(data + "=" * (-len(data) % 4))


def sign_action(action: dict[str, Any], user: dict[str, Any]) -> str:
    body = {
        "action": action,
        "uid": user["id"],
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
        for key in ("name", "phone", "address", "neighborhood", "city", "references_text"):
            val = _clean_text(payload.get(key), 200)
            if val:
                clean[key] = val
        for key in ("credit_limit",):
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
    elif action_type == "create_product":
        for key in ("name", "sku", "category", "color", "material", "shape_3d"):
            val = _clean_text(payload.get(key), 100)
            if val:
                clean[key] = val
        for key in ("price_cash", "price_credit", "cost", "stock", "min_stock", "width_cm", "height_cm", "depth_cm"):
            val = _clean_number(payload.get(key))
            if val is not None and val >= 0:
                clean[key] = round(val, 2)
    elif action_type == "adjust_stock":
        pid = _clean_number(payload.get("product_id"))
        qty = _clean_number(payload.get("qty"))
        reason = _clean_text(payload.get("reason"), 200)
        if pid is None or qty is None or qty == 0 or not reason:
            return None
        clean = {"product_id": int(pid), "qty": int(qty), "reason": reason}
        ref = _clean_text(payload.get("product_ref"), 120)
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
    if action_type == "update_customer" and not (clean.get("customer_id") or clean.get("name") or clean.get("phone")):
        return None
    if action_type == "update_credit" and not (clean.get("customer_id") or clean.get("name")):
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
        ("references_text", "Referencias"),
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
        target = f" (ID #{p['customer_id']})" if p.get("customer_id") else (f" '{p['name']}'" if p.get("name") else "")
        return f"Voy a actualizar el cliente{target}:\n" + "\n".join(_customer_lines(action)) + "\n\n¿Confirmas los cambios?"
    if kind == "update_credit":
        return "Voy a actualizar el crédito:\n" + "\n".join(_customer_lines(action)) + "\n\n¿Confirmas?"
    if kind == "create_product":
        lines = [f"• {k}: {v}" for k, v in p.items()]
        return "Voy a agregar este producto:\n" + "\n".join(lines) + "\n\n¿Confirmas el alta?"
    if kind == "adjust_stock":
        sign = "+" if int(p["qty"]) > 0 else ""
        return f"Voy a ajustar el inventario del producto {p.get('product_ref') or '#' + str(p['product_id'])} en {sign}{p['qty']} piezas.\nMotivo: {p['reason']}\n\n¿Confirmas el ajuste?"
    if kind == "create_expense":
        return f"Voy a registrar un gasto por ${p['amount']} · {p['concept']} ({p['method']}).\n\n¿Confirmas?"
    return action["confirm_message"]


def _local_intent(question: str) -> dict[str, Any] | None:
    q = question.lower()
    is_customer = any(w in q for w in ("cliente", "clienta"))
    is_create = any(w in q for w in ("agrega", "agregar", "crea", "crear", "alta", "nuevo", "nueva", "registra", "registrar"))
    if not (is_customer and is_create):
        return None
    name_match = re.search(
        r"(?:nombre|llamad[oa]|se llama|de nombre|cliente)\s*(?:es|:)?\s*([A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ.'\-]+(?:\s+[A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ.'\-]+){0,3})",
        question,
        re.IGNORECASE,
    )
    phone_match = re.search(r"(?:tel[eé]fono|tel\.?|celular|whatsapp|m[oó]vil)\s*(?:es|:)?\s*([0-9+\-\s()]{7,20})", q)
    addr_match = re.search(r"(?:direcci[oó]n|domicilio|calle)\s*(?:es|:)?\s*([^,;\n]+?)(?=,?\s*(?:colonia|col\.|ciudad|tel[eé]fono|cr[eé]dito|referencias|$)|\s*$)", q)
    col_match = re.search(r"(?:colonia|col\.?)\s*(?:es|:)?\s*([^,;\n]+?)(?=,|;|\s+(?:ciudad|cr[eé]dito|tel[eé]fono|referencias)|$)", q)
    city_match = re.search(r"(?:ciudad|municipio)\s*(?:es|:)?\s*([^,;\n]+?)(?=,|;|\s+(?:cr[eé]dito|tel[eé]fono|referencias)|$)", q)
    credit_match = re.search(r"cr[eé]dito\s*(?:de|por|l[ií]mite|autorizado|aprobado)?\s*(?:de|:)?\s*\$?\s*([0-9][0-9,]*(?:\.[0-9]+)?)", q)
    name = _clean_text(name_match.group(1), 100) if name_match else None
    phone = re.sub(r"[^0-9+]", "", phone_match.group(1)) if phone_match else None
    if not name or not phone:
        return None
    payload: dict[str, Any] = {"name": name, "phone": phone}
    if addr_match:
        addr = _clean_text(addr_match.group(1), 160)
        if addr and len(addr) >= 4:
            payload["address"] = addr
    if col_match:
        payload["neighborhood"] = _clean_text(col_match.group(1), 100)
    if city_match:
        payload["city"] = _clean_text(city_match.group(1), 100)
    if credit_match:
        limit = _clean_number(credit_match.group(1))
        if limit is not None and limit > 0:
            payload["credit_limit"] = limit
            payload["credit_approved"] = True
            payload["id_checked"] = True
    action = normalize_action({"type": "create_customer", "payload": payload})
    if not action:
        return None
    action["confirm_message"] = build_confirm_message(action)
    action["summary"] = f"Alta del cliente {name} ({phone})"
    return action


def _find_customer(clean: dict[str, Any]) -> dict[str, Any]:
    if clean.get("customer_id"):
        found = by_id("customers", clean["customer_id"])
        if found:
            return found
    if clean.get("phone"):
        found = next((c for c in find("customers", {"phone": clean["phone"]}, limit=1)), None)
        if found:
            return found
    if clean.get("name"):
        found = next(
            (c for c in find("customers", {"name": {"$regex": re.escape(clean["name"]), "$options": "i"}}, limit=5)
             if clean["name"].lower() in str(c.get("name", "")).lower()),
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
        if p.get("credit_approved") and not p.get("id_checked"):
            fail("Revisa la identificación antes de aprobar crédito")
        doc = {
            "name": p["name"],
            "phone": p["phone"],
            "address": p.get("address"),
            "neighborhood": p.get("neighborhood"),
            "city": p.get("city"),
            "references_text": p.get("references_text"),
            "id_checked": bool(p.get("id_checked")),
            "credit_approved": bool(p.get("credit_approved")),
            "credit_limit": float(p.get("credit_limit") or 0),
            "created_at": __import__("datetime").datetime.now(__import__("datetime").timezone.utc),
        }
        created = insert("customers", doc)
        return {"message": f"Cliente agregado: {created['name']} (ID #{created['id']})", "result": created}

    if action_type in ("update_customer", "update_credit"):
        target = _find_customer(p)
        editable = (
            ("id_checked", "credit_approved", "credit_limit")
            if action_type == "update_credit"
            else ("name", "phone", "address", "neighborhood", "city", "references_text", "id_checked", "credit_approved", "credit_limit")
        )
        changes = {k: p[k] for k in editable if k in p}
        if not changes:
            fail("No hay cambios para aplicar")
        if changes.get("credit_approved") and not (changes.get("id_checked", target.get("id_checked"))):
            fail("Revisa la identificación antes de aprobar crédito")
        col("customers").update_one({"_id": target["id"]}, {"$set": changes})
        return {"message": f"Cliente actualizado: {target.get('name')} (ID #{target['id']})", "result": {"id": target["id"], **changes}}

    if action_type == "adjust_stock":
        from .catalog import move_stock

        product = _find_product(p)
        qty = int(p["qty"])
        move_stock(product["id"], qty, p["reason"], None, user["id"])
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
        doc = {
            "concept": p["concept"],
            "category": p.get("category") or "Otros",
            "amount": p["amount"],
            "method": p["method"],
            "day": today(),
            "user_id": user["id"],
            "created_at": __import__("datetime").datetime.now(__import__("datetime").timezone.utc),
        }
        created = insert("expenses", doc)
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


def plan_assistant_action(question: str, ctx: dict[str, Any], user: dict[str, Any]) -> dict[str, Any] | None:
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

    res = call_ai(prompt=prompt, want_json=True)
    raw = res["result"] if isinstance(res["result"], dict) else {}
    if str(raw.get("mode")) != "action":
        return None
    action = normalize_action(raw.get("action"))
    if not action or not can_perform(action["type"], user):
        return None
    action["confirm_message"] = build_confirm_message(action)
    action["action_token"] = sign_action(action, user)
    return {"answer": _clean_text(raw.get("answer"), 400) or action["confirm_message"], "pending_action": action}
