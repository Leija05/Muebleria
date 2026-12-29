from __future__ import annotations

import calendar
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, Request
from pymongo.client_session import ClientSession

from ..db import by_id, col, find, insert, lookup, next_id, out, tx
from ..notifications import notify_admins
from ..tutorial_sessions import assert_active_tutorial_session
from ..util import (
    add_days,
    cents,
    fail,
    like,
    method,
    money,
    num,
    one_of,
    opt,
    require_roles,
    today,
    total,
    valid_date,
)
from .catalog import move_stock

router = APIRouter()

MAX_DISCOUNT_SELLER = 0.10
DAYS = {"semanal": 7, "quincenal": 15}


def due_date(start: str, frequency: str, n: int) -> str:
    if frequency != "mensual":
        return add_days(start, DAYS[frequency] * n)
    y, m, d = [int(part) for part in start.split("-")]
    total_months = (m - 1) + n
    target_y = y + total_months // 12
    target_m = (total_months % 12) + 1
    last_day = calendar.monthrange(target_y, target_m)[1]
    return f"{target_y:04d}-{target_m:02d}-{min(d, last_day):02d}"


def _price_items(raw_items: Any, session: ClientSession | None = None) -> list[dict[str, Any]]:
    if not isinstance(raw_items, list) or not raw_items:
        fail("Agrega al menos un producto")
    result = []
    for item in raw_items:
        p = by_id("products", item.get("product_id"), session=session)
        if not p or not p.get("active"):
            fail("Producto no encontrado")
        result.append(
            {
                "product_id": p["id"],
                "sku": p["sku"],
                "name": p["name"],
                "qty": int(num(item.get("qty"), "cantidad", min_val=1, integer=True)),
                "price_cash": p["price_cash"],
                "price_credit": p["price_credit"],
            }
        )
    return result


def _sum_items(items: list[dict[str, Any]], field: str) -> int:
    return sum(cents(i[field]) * int(i["qty"]) for i in items)


def summarize(sales: list[dict[str, Any]], session: ClientSession | None = None) -> list[dict[str, Any]]:
    if not sales:
        return []
    customers = lookup("customers", [s.get("customer_id") for s in sales], session=session)
    users = lookup("users", [s.get("seller_id") for s in sales], session=session)
    payments = find(
        "payments",
        {"sale_id": {"$in": [s["id"] for s in sales]}, "voided": False},
        session=session,
    )
    now = today()
    result = []
    for raw in sales:
        s = {k: v for k, v in raw.items() if k not in ("invoice_id", "invoice_status")}
        paid = total([p for p in payments if p["sale_id"] == s["id"]], "amount")
        due = total([i for i in s.get("installments", []) if i["due_date"] < now], "amount")
        cust = customers.get(s.get("customer_id"), {})
        seller = users.get(s.get("seller_id"), {})
        balance = 0.0 if s.get("status") == "cancelada" else money(cents(s["total"]) - cents(paid))
        overdue = (
            max(0.0, money(cents(s.get("down_payment", 0)) + cents(due) - cents(paid)))
            if s.get("status") == "activa"
            else 0.0
        )
        result.append(
            {
                **s,
                "customer": cust.get("name"),
                "phone": cust.get("phone"),
                "seller": seller.get("name"),
                "paid": paid,
                "balance": balance,
                "overdue": overdue,
            }
        )
    return result


@router.get("/quotes")
def list_quotes(user: dict[str, Any] = Depends(require_roles("vendedor"))):
    rows = find("quotes", {}, sort=[("_id", -1)], limit=200)
    customers = lookup("customers", [q.get("customer_id") for q in rows])
    users = lookup("users", [q.get("seller_id") for q in rows])
    return [
        {
            **q,
            "customer": customers.get(q.get("customer_id"), {}).get("name"),
            "seller": users.get(q.get("seller_id"), {}).get("name"),
        }
        for q in rows
    ]


@router.post("/quotes")
async def create_quote(request: Request, user: dict[str, Any] = Depends(require_roles("vendedor"))):
    b = await request.json()
    customer = by_id("customers", b.get("customer_id"))
    if not customer:
        fail("Cliente no encontrado")
    sid = b.get("tutorial_session_id") or customer.get("tutorial_session_id")
    training = assert_active_tutorial_session(sid, user["id"]) if sid else None
    items = _price_items(b.get("items"))
    doc: dict[str, Any] = {
        "customer_id": customer["id"],
        "seller_id": user["id"],
        "items": items,
        "total_cash": money(_sum_items(items, "price_cash")),
        "total_credit": money(_sum_items(items, "price_credit")),
        "valid_until": add_days(today(), 15),
        "created_at": datetime.now(timezone.utc),
    }
    if training:
        doc["tutorial_session_id"] = training["id"]
    return insert("quotes", doc)


@router.get("/sales")
def list_sales(q: str = "", user: dict[str, Any] = Depends(require_roles("vendedor", "cobrador", "bodega"))):
    flt: dict[str, Any] = {}
    if q:
        ids = [c["id"] for c in find("customers", {"$or": [{"name": like(q)}, {"phone": like(q)}]})]
        or_parts: list[dict[str, Any]] = [{"customer_id": {"$in": ids}}]
        try:
            or_parts.append({"_id": int(q)})
        except (TypeError, ValueError):
            pass
        flt = {"$or": or_parts}
    return summarize(find("sales", flt, sort=[("_id", -1)], limit=300))


@router.get("/sales/{sale_id}")
def get_sale_detail(sale_id: int, user: dict[str, Any] = Depends(require_roles("vendedor", "cobrador", "bodega"))):
    found = by_id("sales", sale_id)
    if not found:
        fail("Venta no encontrada", 404)
    sale = summarize([found])[0]
    stored_customer = by_id("customers", sale["customer_id"]) or {}
    hidden = {"rfc", "razon_social", "regimen_fiscal", "codigo_postal", "uso_cfdi", "email"}
    customer_data = {k: v for k, v in stored_customer.items() if k not in hidden}
    payments = find("payments", {"sale_id": sale["id"]})
    users = lookup("users", [p.get("user_id") for p in payments])

    left = max(0, cents(sale["paid"]) - cents(sale.get("down_payment", 0)))
    installments = []
    for inst in sale.get("installments", []):
        covered = min(left, cents(inst["amount"]))
        left -= covered
        installments.append({**inst, "paid": money(covered)})

    deliveries = [
        {
            "id": d["id"],
            "scheduled_date": d.get("scheduled_date"),
            "status": d.get("status"),
            "route": d.get("route"),
            "received_by": d.get("received_by"),
        }
        for d in find("deliveries", {"sale_id": sale["id"]})
    ]
    return {
        **sale,
        "customerData": customer_data,
        "installments": installments,
        "deliveries": deliveries,
        "payments": [
            {**p, "user_name": users.get(p.get("user_id"), {}).get("name")}
            for p in payments
        ],
    }


@router.post("/sales")
async def create_sale(request: Request, user: dict[str, Any] = Depends(require_roles("vendedor"))):
    b = await request.json()
    sale_type = one_of(b.get("type"), ["contado", "credito"], "tipo de venta")

    def _run(session: ClientSession | None):
        now = datetime.now(timezone.utc)
        customer_doc = col("customers").find_one_and_update(
            {"_id": int(b.get("customer_id") or 0)},
            {"$set": {"last_sale_at": now}},
            session=session,
        )
        customer = out(customer_doc)
        if not customer:
            fail("Cliente no encontrado")

        sid = b.get("tutorial_session_id") or customer.get("tutorial_session_id")
        training = assert_active_tutorial_session(sid, user["id"], session) if sid else None

        items = _price_items(b.get("items"), session)
        price_field = "price_cash" if sale_type == "contado" else "price_credit"
        subtotal_c = _sum_items(items, price_field)
        discount_c = cents(num(b.get("discount", 0), "descuento"))
        if discount_c > subtotal_c:
            fail("El descuento es mayor que el subtotal")
        if user["role"] != "admin" and discount_c > subtotal_c * MAX_DISCOUNT_SELLER:
            fail("Ese descuento necesita a un administrador")

        sale_total_c = subtotal_c - discount_c
        down_c = sale_total_c if sale_type == "contado" else cents(num(b.get("down_payment", 0), "enganche"))
        if down_c > sale_total_c:
            fail("El enganche es mayor que el total")

        num_payments = None
        frequency = None
        if sale_type == "credito":
            num_payments = int(num(b.get("num_payments"), "número de pagos", min_val=1, integer=True))
            if num_payments > 104:
                fail("Demasiados pagos")
            frequency = one_of(b.get("frequency"), ["semanal", "quincenal", "mensual"], "frecuencia")
            if not customer.get("credit_approved"):
                fail("El cliente no tiene crédito aprobado")
            active = summarize(find("sales", {"customer_id": customer["id"], "status": "activa"}, session=session), session)
            if cents(total(active, "balance")) + sale_total_c - down_c > cents(customer.get("credit_limit", 0)):
                fail("La venta rebasa el límite de crédito del cliente")

        day_str = today()
        rest_c = sale_total_c - down_c
        installments = []
        if sale_type == "credito" and rest_c > 0 and num_payments and frequency:
            base = rest_c // num_payments
            for n in range(1, num_payments + 1):
                amt_c = rest_c - base * (num_payments - 1) if n == num_payments else base
                installments.append(
                    {
                        "number": n,
                        "due_date": due_date(day_str, frequency, n),
                        "amount": money(amt_c),
                    }
                )

        sale_items = []
        for i in items:
            sale_items.append(
                {
                    "id": next_id("sale_items", session),
                    "product_id": i["product_id"],
                    "sku": i["sku"],
                    "name": i["name"],
                    "qty": i["qty"],
                    "unit_price": i[price_field],
                    "delivered_qty": 0,
                }
            )

        sale_doc: dict[str, Any] = {
            "customer_id": customer["id"],
            "seller_id": user["id"],
            "type": sale_type,
            "status": "liquidada" if down_c == sale_total_c else "activa",
            "items": sale_items,
            "installments": installments,
            "cash_price": money(_sum_items(items, "price_cash")),
            "subtotal": money(subtotal_c),
            "discount": money(discount_c),
            "total": money(sale_total_c),
            "down_payment": money(down_c),
            "frequency": frequency,
            "num_payments": num_payments,
            "commission": money(round(sale_total_c * float(user.get("commission_pct") or 0) / 100.0)),
            "notes": opt(b.get("notes")),
            "day": day_str,
            "created_at": now,
        }
        if training:
            sale_doc["tutorial_session_id"] = training["id"]

        sale = insert("sales", sale_doc, session=session)
        if down_c > 0:
            payment_method = method(b.get("method"))
            concept = "pago de contado" if sale_type == "contado" else "enganche"
            insert(
                "payments",
                {
                    "sale_id": sale["id"],
                    "amount": money(down_c),
                    "method": payment_method,
                    "concept": concept,
                    "user_id": user["id"],
                    "voided": False,
                    "day": day_str,
                    "created_at": now,
                },
                session=session,
            )
            notif_data: dict[str, Any] = {
                "sale_id": sale["id"],
                "sale_type": sale_type,
                "amount": money(down_c),
                "method": payment_method,
                "concept": concept,
            }
            if training:
                notif_data["tutorial_session_id"] = training["id"]
            notify_admins(
                session,
                {
                    "type": "payment_received",
                    "title": "Pago de contado registrado" if sale_type == "contado" else "Enganche de crédito recibido",
                    "message": f"{customer['name']} · Venta #{sale['id']} a {sale_type} · {money(down_c)} por {payment_method} · {user['name']}",
                    "href": f"/ventas/{sale['id']}",
                    "data": notif_data,
                },
            )
        return {"id": sale["id"]}

    return tx(_run)


def add_payment(
    session: ClientSession | None,
    sale_id: Any,
    value: Any,
    how: Any,
    user_id: int,
) -> dict[str, Any]:
    amount_c = cents(num(value, "monto", min_val=0.01))
    sale_doc = col("sales").find_one_and_update(
        {"_id": int(sale_id), "status": "activa"},
        {"$inc": {"rev": 1}},
        session=session,
    )
    sale = out(sale_doc)
    if not sale:
        fail("La venta no admite abonos")
    paid = total(find("payments", {"sale_id": sale["id"], "voided": False}, session=session), "amount")
    balance_c = cents(sale["total"]) - cents(paid)
    if amount_c > balance_c:
        fail(f"El abono es mayor que el saldo ({money(balance_c)})")
    payment_method = method(how)
    p = insert(
        "payments",
        {
            "sale_id": sale["id"],
            "amount": money(amount_c),
            "method": payment_method,
            "concept": "abono",
            "user_id": user_id,
            "voided": False,
            "day": today(),
            "created_at": datetime.now(timezone.utc),
        },
        session=session,
    )
    if amount_c == balance_c:
        col("sales").update_one({"_id": sale["id"]}, {"$set": {"status": "liquidada"}}, session=session)
    customer = by_id("customers", sale["customer_id"], session=session)
    actor = by_id("users", user_id, session=session)
    notif_data: dict[str, Any] = {
        "sale_id": sale["id"],
        "sale_type": sale["type"],
        "amount": money(amount_c),
        "method": payment_method,
        "concept": "abono",
    }
    if sale.get("tutorial_session_id"):
        notif_data["tutorial_session_id"] = sale["tutorial_session_id"]
    notify_admins(
        session,
        {
            "type": "payment_received",
            "title": "Abono a crédito recibido" if sale["type"] == "credito" else "Pago de contado registrado",
            "message": f"{customer.get('name') if customer else 'Cliente'} · Venta #{sale['id']} a {sale['type']} · {money(amount_c)} por {payment_method} · {actor.get('name') if actor else 'Usuario'}",
            "href": f"/ventas/{sale['id']}",
            "data": notif_data,
        },
    )
    return {"id": p["id"], "amount": p["amount"], "method": payment_method, "balance": money(balance_c - amount_c)}


@router.post("/sales/{sale_id}/payments")
async def create_sale_payment(
    sale_id: int,
    request: Request,
    user: dict[str, Any] = Depends(require_roles("vendedor", "cobrador")),
):
    b = await request.json()
    return tx(lambda s: add_payment(s, sale_id, b.get("amount"), b.get("method"), user["id"]))


@router.post("/payments/{payment_id}/void")
async def void_payment(
    payment_id: int,
    request: Request,
    user: dict[str, Any] = Depends(require_roles()),
):
    b = await request.json()
    reason = opt(b.get("reason"))
    if not reason:
        fail("Escribe el motivo")

    def _run(session: ClientSession | None):
        p = col("payments").find_one_and_update(
            {"_id": int(payment_id), "voided": False},
            {"$set": {"voided": True, "void_reason": reason}},
            session=session,
        )
        if not p:
            fail("El pago no existe o ya estaba anulado")
        col("sales").update_one(
            {"_id": p["sale_id"], "status": "liquidada"},
            {"$set": {"status": "activa"}},
            session=session,
        )
        return {"ok": True}

    return tx(_run)


@router.post("/sales/{sale_id}/cancel")
async def cancel_sale(
    sale_id: int,
    request: Request,
    user: dict[str, Any] = Depends(require_roles()),
):
    b = await request.json()
    reason = opt(b.get("reason"))
    if not reason:
        fail("Escribe el motivo")
    refund_c = cents(num(b.get("refund", 0), "reembolso"))

    def _run(session: ClientSession | None):
        sale_doc = col("sales").find_one_and_update(
            {"_id": int(sale_id), "status": {"$ne": "cancelada"}},
            {"$set": {"status": "cancelada", "cancel_reason": reason, "commission": 0}},
            session=session,
        )
        sale = out(sale_doc)
        if not sale:
            fail("La venta no existe o ya está cancelada")
        paid = total(find("payments", {"sale_id": sale["id"], "voided": False}, session=session), "amount")
        if refund_c > cents(paid):
            fail("El reembolso es mayor que lo pagado")
        for item in sale.get("items", []):
            if int(item.get("delivered_qty") or 0) > 0:
                move_stock(
                    item["product_id"],
                    int(item["delivered_qty"]),
                    "devolución",
                    f"Folio {sale['id']}",
                    user["id"],
                    session,
                )
        col("deliveries").update_many(
            {"sale_id": sale["id"], "status": {"$in": ["programada", "en_ruta", "fallida"]}},
            {"$set": {"status": "cancelada"}},
            session=session,
        )
        if refund_c > 0:
            insert(
                "expenses",
                {
                    "concept": f"Reembolso folio {sale['id']}",
                    "category": "Devoluciones",
                    "amount": money(refund_c),
                    "method": method(b.get("method")),
                    "user_id": user["id"],
                    "day": today(),
                    "created_at": datetime.now(timezone.utc),
                },
                session=session,
            )
        return {"ok": True}

    return tx(_run)


@router.post("/sales/{sale_id}/collection-note")
async def add_collection_note(
    sale_id: int,
    request: Request,
    user: dict[str, Any] = Depends(require_roles("vendedor", "cobrador")),
):
    sale = by_id("sales", sale_id)
    if not sale:
        fail("Venta no encontrada", 404)
    b = await request.json()
    note = opt(b.get("note"))
    if not note:
        fail("Escribe el detalle de la gestión")
    entry = {
        "note": note,
        "promised_date": valid_date(b.get("promised_date"), "fecha promesa") if b.get("promised_date") else None,
        "promised_amount": num(b.get("promised_amount"), "monto promesa", min_val=0.01) if b.get("promised_amount") else None,
        "user_id": user["id"],
        "user_name": user["name"],
        "day": today(),
        "created_at": datetime.now(timezone.utc),
    }
    col("sales").update_one({"_id": sale["id"]}, {"$push": {"collection_notes": entry}})
    return entry
