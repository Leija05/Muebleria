from __future__ import annotations

import calendar
import hashlib
import hmac
import os
import re
from datetime import date, datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, Request
from pymongo.client_session import ClientSession

from ..audit import log_audit
from ..db import assert_day_open, by_id, col, find, insert, lookup, next_id, out, tx
from ..notifications import notify_admins
from ..tutorial_sessions import assert_active_tutorial_session
from ..util import (
    add_days,
    cents,
    fail,
    get_tenant_id,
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
    total,
    valid_date,
)
from .catalog import _public_business_info, move_stock
from .cfdi import build_cfdi_40_payload

router = APIRouter()

DEFAULT_MAX_DISCOUNT_SELLER = 10.0
DEFAULT_QUOTE_VALID_DAYS = 15
DEFAULT_APARTADO_VALID_DAYS = 30
CASH_DISCOUNT_PCT = 0.20
DAYS = {"semanal": 7, "quincenal": 15}


def _business_settings(session: ClientSession | None = None) -> dict[str, Any]:
    return out(col("settings").find_one({"_id": 1}, session=session)) or {}


def _quote_valid_days(session: ClientSession | None = None) -> int:
    s = _business_settings(session)
    raw = s.get("quote_valid_days")
    return max(1, int(raw)) if raw is not None else DEFAULT_QUOTE_VALID_DAYS


def _apartado_valid_days(session: ClientSession | None = None) -> int:
    s = _business_settings(session)
    raw = s.get("apartado_valid_days")
    return max(1, int(raw)) if raw is not None else DEFAULT_APARTADO_VALID_DAYS


def _late_fee_pct_monthly(session: ClientSession | None = None) -> float:
    s = _business_settings(session)
    raw = s.get("late_fee_pct_monthly")
    try:
        return max(0.0, float(raw)) if raw is not None else 0.0
    except (TypeError, ValueError):
        return 0.0


def _seller_max_discount_pct(session: ClientSession | None = None) -> float:
    s = _business_settings(session)
    raw = s.get("seller_max_discount_pct")
    return max(0.0, float(raw)) if raw is not None else DEFAULT_MAX_DISCOUNT_SELLER


def compute_max_cash_discount_c(items: list[dict[str, Any]], session: ClientSession | None) -> int:
    """Deduce cuánto descuento de contado (hasta 20%) admite cada producto según costo y margen."""
    prod_ids = list({int(i["product_id"]) for i in items})
    prods = lookup("products", prod_ids, session)
    allowed_c = 0
    for item in items:
        prod = prods.get(int(item["product_id"]), {})
        qty = int(item.get("qty") or 0)
        line_cash_c = cents(item.get("price_cash") or 0) * qty
        cost_c = cents(prod.get("cost") or 0) * qty
        twenty_c = round(line_cash_c * CASH_DISCOUNT_PCT)
        if cost_c > 0:
            margin_c = max(0, line_cash_c - cost_c)
            allowed_c += min(twenty_c, margin_c)
        else:
            allowed_c += twenty_c
    return allowed_c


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
    if any(not isinstance(item, dict) for item in raw_items):
        fail("Producto no válido")
    products = lookup("products", [item.get("product_id") for item in raw_items], session=session)
    result = []
    for item in raw_items:
        try:
            pid = int(item.get("product_id"))
        except (TypeError, ValueError):
            pid = 0
        p = products.get(pid)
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
    now_dt = date.fromisoformat(now)
    late_pct = _late_fee_pct_monthly(session)
    result = []
    for raw in sales:
        s = {k: v for k, v in raw.items() if k not in ("invoice_id", "invoice_status")}
        paid = total([p for p in payments if p["sale_id"] == s["id"]], "amount")
        due = total([i for i in s.get("installments", []) if i["due_date"] < now], "amount")
        cust = customers.get(s.get("customer_id"), {})
        seller = users.get(s.get("seller_id"), {})
        refunded = total([r for r in s.get("return_records", []) if r.get("refund")], "refund")
        paid_base_c = (
            cents(s.get("restructured_covered"))
            if s.get("restructured_covered") is not None
            else cents(s.get("down_payment", 0))
        )
        balance = (
            0.0
            if s.get("status") == "cancelada"
            else max(0.0, money(cents(s["total"]) - cents(paid) + cents(refunded)))
        )
        overdue = (
            max(0.0, money(paid_base_c + cents(due) - cents(paid)))
            if s.get("status") == "activa"
            else 0.0
        )
        days_overdue = 0
        if s.get("status") == "activa" and overdue > 0:
            covered_c = max(0, cents(paid) - paid_base_c)
            for inst in s.get("installments", []):
                inst_c = cents(inst.get("amount") or 0)
                if covered_c >= inst_c:
                    covered_c -= inst_c
                    continue
                if str(inst.get("due_date") or "") < now:
                    try:
                        days_overdue = max(1, (now_dt - date.fromisoformat(str(inst["due_date"]))).days)
                    except ValueError:
                        days_overdue = 1
                    break
        late_fee_condoned = bool(s.get("late_fee_condoned"))
        late_fee_c = (
            round(cents(overdue) * (late_pct / 100.0) * (days_overdue / 30.0))
            if (s.get("status") == "activa" and overdue > 0 and days_overdue > 0 and late_pct > 0 and not late_fee_condoned)
            else 0
        )
        notes_list = [n for n in (s.get("collection_notes") or []) if isinstance(n, dict)]
        latest_note = notes_list[-1] if notes_list else None
        promised_date = latest_note.get("promised_date") if latest_note else None
        promised_amount = latest_note.get("promised_amount") if latest_note else None
        apartado_expires = s.get("apartado_expires_at")
        apartado_expired = bool(s.get("status") == "apartado" and apartado_expires and str(apartado_expires) < now)
        sale_items = s.get("items", [])
        total_qty = sum(int(i.get("qty") or 0) for i in sale_items)
        delivered_qty = sum(min(int(i.get("qty") or 0), int(i.get("delivered_qty") or 0)) for i in sale_items)
        if s.get("status") == "cancelada":
            delivery_status = "cancelada"
        elif total_qty > 0 and delivered_qty >= total_qty:
            delivery_status = "entregado"
        elif delivered_qty > 0:
            delivery_status = "parcial"
        else:
            delivery_status = "pendiente"
        result.append(
            {
                **s,
                "customer": cust.get("name"),
                "phone": cust.get("phone"),
                "seller": seller.get("name"),
                "paid": paid,
                "refunded": refunded,
                "balance": balance,
                "overdue": overdue,
                "days_overdue": days_overdue,
                "late_fee": money(late_fee_c),
                "late_fee_condoned": late_fee_condoned,
                "total_with_late_fee": money(cents(balance) + late_fee_c),
                "latest_collection_note": latest_note,
                "promised_date": promised_date,
                "promised_amount": promised_amount,
                "promised_today": bool(promised_date and promised_date == now),
                "apartado_expired": apartado_expired,
                "total_qty": total_qty,
                "delivered_qty": delivered_qty,
                "delivery_status": delivery_status,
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
        "valid_until": add_days(today(), _quote_valid_days()),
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
    hidden: set[str] = {"email"}
    if user["role"] in ("bodega", "repartidor"):
        hidden |= {
            "rfc",
            "razon_social",
            "regimen_fiscal",
            "codigo_postal",
            "uso_cfdi",
            "curp",
            "ine_folio",
            "birth_date",
            "monthly_income",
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
            "personal_refs",
            "commercial_refs",
            "rental_info",
            "emergency_contact_name",
            "emergency_contact_phone",
            "emergency_contact_relation",
            "credit_officer_name",
        }
    customer_data = {k: v for k, v in stored_customer.items() if k not in hidden}
    payments = find("payments", {"sale_id": sale["id"]})
    users = lookup("users", [p.get("user_id") for p in payments])

    effective_paid_c = max(0, cents(sale["paid"]) - cents(sale.get("refunded", 0)))
    paid_base_c = (
        cents(sale.get("restructured_covered"))
        if sale.get("restructured_covered") is not None
        else cents(sale.get("down_payment", 0))
    )
    left = max(0, effective_paid_c - paid_base_c)
    installments = []
    for inst in sale.get("installments", []):
        covered = min(left, cents(inst["amount"]))
        left -= covered
        installments.append({**inst, "paid": money(covered)})

    events: list[tuple[str, int, int, str, int]] = []
    for p in payments:
        if not p.get("voided"):
            events.append((str(p.get("created_at") or ""), int(p["id"]), 1, "payment", -cents(p["amount"])))
    for idx, r in enumerate(sale.get("return_records", [])):
        events.append(
            (
                str(r.get("created_at") or ""),
                idx,
                0,
                "return",
                cents(r.get("refund", 0)) - cents(r.get("amount", 0)),
            )
        )
    events.sort(key=lambda e: (e[0], e[1], e[2]))
    running_c = cents(sale["total"]) + sum(cents(r.get("amount", 0)) for r in sale.get("return_records", []))
    receipt_balances: dict[int, dict[str, float]] = {}
    for _ts, eid, _order, kind, delta_c in events:
        if kind == "payment":
            receipt_balances[eid] = {
                "balance_before": money(max(0, running_c)),
                "balance_after": money(max(0, running_c + delta_c)),
            }
        running_c += delta_c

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
            {
                **p,
                "user_name": users.get(p.get("user_id"), {}).get("name"),
                **receipt_balances.get(int(p["id"]), {}),
            }
            for p in payments
        ],
    }


@router.post("/sales")
async def create_sale(request: Request, user: dict[str, Any] = Depends(require_roles("vendedor"))):
    b = await read_json_dict(request)
    idem_key = opt(b.get("idempotency_key"))
    if idem_key:
        prev = col("idempotency_keys").find_one({"key": idem_key, "user_id": user["id"], "path": "create_sale"})
        if prev and isinstance(prev.get("result"), dict):
            return prev["result"]
    sale_type = one_of(b.get("type"), ["contado", "credito", "apartado"], "tipo de venta")
    customer_id = int(num(b.get("customer_id"), "cliente", min_val=1, integer=True))

    def _run(session: ClientSession | None):
        now = datetime.now(timezone.utc)
        customer_doc = col("customers").find_one_and_update(
            {"_id": customer_id},
            {"$set": {"last_sale_at": now}},
            session=session,
        )
        customer = out(customer_doc)
        if not customer:
            fail("Cliente no encontrado")

        sid = b.get("tutorial_session_id") or customer.get("tutorial_session_id")
        training = assert_active_tutorial_session(sid, user["id"], session) if sid else None

        quote = None
        quote_prices: dict[int, dict[str, Any]] = {}
        raw_items_payload = b.get("items")
        if b.get("quote_id") not in (None, ""):
            quote = by_id("quotes", b.get("quote_id"), session=session)
            if not quote:
                fail("Cotización no encontrada", 404)
            if quote.get("status") == "convertida":
                fail("Esta cotización ya fue convertida en venta")
            if str(quote.get("valid_until") or "") < today():
                fail("La cotización ya venció; genera una nueva cotización")
            for qi in quote.get("items", []):
                quote_prices[int(qi["product_id"])] = qi
            if not raw_items_payload:
                raw_items_payload = [{"product_id": qi["product_id"], "qty": qi["qty"]} for qi in quote.get("items", [])]

        items = _price_items(raw_items_payload, session)
        if quote_prices:
            for item in items:
                qp = quote_prices.get(int(item["product_id"]))
                if qp:
                    item["price_cash"] = qp.get("price_cash", item["price_cash"])
                    item["price_credit"] = qp.get("price_credit", item["price_credit"])

        price_field = "price_credit" if sale_type == "credito" else "price_cash"
        day_str = today()
        subtotal_c = _sum_items(items, price_field)
        discount_c = cents(num(b.get("discount", 0), "descuento"))
        if discount_c > subtotal_c:
            fail("El descuento es mayor que el subtotal")
        if user["role"] != "admin":
            if sale_type == "contado":
                max_cash_c = compute_max_cash_discount_c(items, session)
                if discount_c > max_cash_c:
                    fail("El descuento supera el límite de contado permitido sin vender debajo del costo")
            elif sale_type == "apartado":
                seller_pct = _seller_max_discount_pct(session)
                max_apartado_c = round(subtotal_c * (seller_pct / 100.0))
                if discount_c > max_apartado_c:
                    fail(f"El apartado admite hasta {seller_pct:g}% de descuento sin autorización de administrador")
            elif discount_c > 0:
                fail("Las ventas a crédito no admiten descuento sin autorización de administrador")

        sale_total_c = subtotal_c - discount_c
        down_c = sale_total_c if sale_type == "contado" else cents(num(b.get("down_payment", 0), "enganche" if sale_type == "credito" else "anticipo"))
        if down_c > sale_total_c:
            fail("El enganche o anticipo es mayor que el total")

        apartado_expires_at = None
        if sale_type == "apartado":
            apartado_expires_at = (
                valid_date(b.get("apartado_expires_at"), "fecha límite de apartado")
                if b.get("apartado_expires_at")
                else add_days(day_str, _apartado_valid_days(session))
            )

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

        if down_c > 0 and not training:
            assert_day_open(day_str, session)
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

        initial_status = "liquidada" if down_c == sale_total_c else ("apartado" if sale_type == "apartado" else "activa")
        branch_id = int(b["branch_id"]) if b.get("branch_id") not in (None, "") else None
        sale_doc: dict[str, Any] = {
            "tenant_id": get_tenant_id(user),
            "customer_id": customer["id"],
            "seller_id": user["id"],
            "branch_id": branch_id,
            "type": sale_type,
            "status": initial_status,
            "items": sale_items,
            "installments": installments,
            "cash_price": money(_sum_items(items, "price_cash")),
            "subtotal": money(subtotal_c),
            "discount": money(discount_c),
            "total": money(sale_total_c),
            "down_payment": money(down_c),
            "frequency": frequency,
            "num_payments": num_payments,
            "apartado_expires_at": apartado_expires_at,
            "commission": money(round(sale_total_c * float(user.get("commission_pct") or 0) / 100.0)),
            "notes": opt(b.get("notes")),
            "day": day_str,
            "created_at": now,
        }
        if training:
            sale_doc["tutorial_session_id"] = training["id"]

        sale = insert("sales", sale_doc, session=session)
        if quote:
            col("quotes").update_one(
                {"_id": quote["id"]},
                {"$set": {"status": "convertida", "converted_sale_id": sale["id"], "converted_at": now}},
                session=session,
            )
        if down_c > 0:
            payment_method = method(b.get("method"))
            concept = (
                "pago de contado"
                if sale_type == "contado"
                else ("anticipo apartado" if sale_type == "apartado" else "enganche")
            )
            pay_doc: dict[str, Any] = {
                "sale_id": sale["id"],
                "amount": money(down_c),
                "method": payment_method,
                "concept": concept,
                "user_id": user["id"],
                "voided": False,
                "day": day_str,
                "created_at": now,
            }
            if training:
                pay_doc["tutorial_session_id"] = training["id"]
            insert("payments", pay_doc, session=session)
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

    res = tx(_run)
    if idem_key:
        insert("idempotency_keys", {"key": idem_key, "user_id": user["id"], "path": "create_sale", "result": res, "created_at": datetime.now(timezone.utc)})
    return res


def add_payment(
    session: ClientSession | None,
    sale_id: Any,
    value: Any,
    how: Any,
    user_id: int,
) -> dict[str, Any]:
    amount_c = cents(num(value, "monto", min_val=0.01))
    sale_doc = col("sales").find_one_and_update(
        {"_id": int(sale_id), "status": {"$in": ["activa", "apartado"]}},
        {"$inc": {"rev": 1}},
        session=session,
    )
    sale = out(sale_doc)
    if not sale:
        fail("La venta no admite abonos")
    if not sale.get("tutorial_session_id"):
        assert_day_open(today(), session)
    paid = total(find("payments", {"sale_id": sale["id"], "voided": False}, session=session), "amount")
    balance_c = max(0, cents(sale["total"]) - cents(paid) + cents(sale.get("refunded", 0)))
    if amount_c > balance_c:
        fail(f"El abono es mayor que el saldo ({money(balance_c)})")
    payment_method = method(how)
    pay_doc: dict[str, Any] = {
        "sale_id": sale["id"],
        "amount": money(amount_c),
        "method": payment_method,
        "concept": "abono",
        "user_id": user_id,
        "voided": False,
        "day": today(),
        "created_at": datetime.now(timezone.utc),
    }
    if sale.get("tutorial_session_id"):
        pay_doc["tutorial_session_id"] = sale["tutorial_session_id"]
    p = insert("payments", pay_doc, session=session)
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
    idem_key = opt(b.get("idempotency_key"))
    if idem_key:
        prev = col("idempotency_keys").find_one({"key": idem_key, "user_id": user["id"], "path": f"payment:{sale_id}"})
        if prev and isinstance(prev.get("result"), dict):
            return prev["result"]
    res = tx(lambda s: add_payment(s, sale_id, b.get("amount"), b.get("method"), user["id"]))
    if idem_key:
        insert("idempotency_keys", {"key": idem_key, "user_id": user["id"], "path": f"payment:{sale_id}", "result": res, "created_at": datetime.now(timezone.utc)})
    return res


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
        existing_p = by_id("payments", payment_id, session=session)
        if not existing_p or existing_p.get("voided"):
            fail("El pago no existe o ya estaba anulado")
        linked_sale = by_id("sales", existing_p.get("sale_id"), session=session)
        if not (linked_sale and linked_sale.get("tutorial_session_id")):
            assert_day_open(str(existing_p.get("day") or today()), session)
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
        log_audit("payment_voided", "payments", payment_id, user, {"sale_id": p["sale_id"], "amount": p.get("amount"), "reason": reason}, session=session)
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
        if refund_c + cents(sale.get("refunded", 0)) > cents(paid):
            fail("El reembolso es mayor que lo pagado")
        if refund_c > 0 and not sale.get("tutorial_session_id"):
            assert_day_open(today(), session)
        tut_meta = {"tutorial_session_id": sale["tutorial_session_id"]} if sale.get("tutorial_session_id") else None
        for item in sale.get("items", []):
            to_return = int(item.get("delivered_qty") or 0) - int(item.get("returned_qty") or 0)
            if to_return > 0:
                move_stock(
                    item["product_id"],
                    to_return,
                    "devolución",
                    f"Folio {sale['id']}",
                    user["id"],
                    session,
                    metadata=tut_meta,
                )
        col("deliveries").update_many(
            {"sale_id": sale["id"], "status": {"$in": ["programada", "en_ruta", "fallida"]}},
            {"$set": {"status": "cancelada"}},
            session=session,
        )
        if refund_c > 0:
            exp_doc: dict[str, Any] = {
                "concept": f"Reembolso folio {sale['id']}",
                "category": "Devoluciones",
                "amount": money(refund_c),
                "method": method(b.get("method")),
                "user_id": user["id"],
                "sale_id": sale["id"],
                "day": today(),
                "created_at": datetime.now(timezone.utc),
            }
            if sale.get("tutorial_session_id"):
                exp_doc["tutorial_session_id"] = sale["tutorial_session_id"]
            insert("expenses", exp_doc, session=session)
        log_audit("sale_cancelled", "sales", sale["id"], user, {"reason": reason, "refund": money(refund_c)}, session=session)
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
    idem_key = opt(b.get("idempotency_key"))
    if idem_key:
        prev = col("idempotency_keys").find_one({"key": idem_key, "user_id": user["id"], "path": f"collection_note:{sale_id}"})
        if prev and isinstance(prev.get("result"), dict):
            return prev["result"]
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
    if idem_key:
        insert("idempotency_keys", {"key": idem_key, "user_id": user["id"], "path": f"collection_note:{sale_id}", "result": entry, "created_at": datetime.now(timezone.utc)})
    return entry


@router.post("/sales/{sale_id}/condone-late-fee")
async def condone_late_fee(
    sale_id: int,
    request: Request,
    user: dict[str, Any] = Depends(require_roles()),
):
    b = await request.json() if (await request.body()) else {}
    reason = opt(b.get("reason")) or "Condonación autorizada por administración"
    sale = by_id("sales", sale_id)
    if not sale:
        fail("Venta no encontrada", 404)
    col("sales").update_one(
        {"_id": sale["id"]},
        {
            "$set": {
                "late_fee_condoned": True,
                "late_fee_condoned_by": user["name"],
                "late_fee_condoned_reason": reason,
                "late_fee_condoned_at": datetime.now(timezone.utc),
            }
        },
    )
    log_audit("late_fee_condoned", "sales", sale["id"], user, {"reason": reason})
    return {"ok": True}


@router.post("/sales/{sale_id}/convert-apartado")
async def convert_apartado(
    sale_id: int,
    request: Request,
    user: dict[str, Any] = Depends(require_roles("vendedor", "cobrador")),
):
    b = await request.json() if (await request.body()) else {}
    target_type = one_of(b.get("type") or "contado", ["contado", "credito"], "tipo de venta destino")

    def _run(session: ClientSession | None):
        sale = by_id("sales", sale_id, session=session)
        if not sale:
            fail("Venta no encontrada", 404)
        if sale.get("status") != "apartado":
            fail("Solo los apartados vigentes pueden convertirse a venta")
        customer = by_id("customers", sale["customer_id"], session=session)
        if not customer:
            fail("Cliente no encontrado", 404)

        paid = total(find("payments", {"sale_id": sale["id"], "voided": False}, session=session), "amount")
        paid_c = cents(paid)
        day_str = today()
        new_items = []
        prods = lookup("products", [i["product_id"] for i in sale.get("items", [])], session=session)
        subtotal_c = 0
        for it in sale.get("items", []):
            prod = prods.get(int(it["product_id"]), {})
            unit_price = (
                prod.get("price_credit", it["unit_price"])
                if target_type == "credito"
                else prod.get("price_cash", it["unit_price"])
            )
            subtotal_c += cents(unit_price) * int(it["qty"])
            new_items.append({**it, "unit_price": unit_price})

        discount_c = cents(sale.get("discount", 0)) if target_type == "contado" or user["role"] == "admin" else 0
        sale_total_c = max(paid_c, subtotal_c - discount_c) if target_type == "contado" else max(0, subtotal_c - discount_c)
        if sale_total_c < paid_c:
            fail("El total resultante es menor a lo ya abonado en el apartado")

        installments: list[dict[str, Any]] = []
        num_payments = None
        frequency = None
        if target_type == "credito":
            if not customer.get("credit_approved"):
                fail("El cliente no tiene crédito aprobado para convertir este apartado a crédito")
            num_payments = int(num(b.get("num_payments"), "número de pagos", min_val=1, integer=True))
            if num_payments > 104:
                fail("Demasiados pagos")
            frequency = one_of(b.get("frequency"), ["semanal", "quincenal", "mensual"], "frecuencia")
            active = summarize(
                find("sales", {"customer_id": customer["id"], "status": "activa"}, session=session),
                session,
            )
            financed_c = max(0, sale_total_c - paid_c)
            if cents(total(active, "balance")) + financed_c > cents(customer.get("credit_limit", 0)):
                fail("La conversión rebasa el límite de crédito del cliente")
            if financed_c > 0:
                base = financed_c // num_payments
                for n in range(1, num_payments + 1):
                    amt_c = financed_c - base * (num_payments - 1) if n == num_payments else base
                    installments.append(
                        {"number": n, "due_date": due_date(day_str, frequency, n), "amount": money(amt_c)}
                    )

        seller = by_id("users", sale.get("seller_id"), session=session) or user
        next_status = "liquidada" if paid_c >= sale_total_c else "activa"
        col("sales").update_one(
            {"_id": sale["id"]},
            {
                "$set": {
                    "type": target_type,
                    "status": next_status,
                    "items": new_items,
                    "subtotal": money(subtotal_c),
                    "discount": money(discount_c),
                    "total": money(sale_total_c),
                    "down_payment": money(paid_c),
                    "frequency": frequency,
                    "num_payments": num_payments,
                    "installments": installments,
                    "apartado_converted_at": datetime.now(timezone.utc),
                    "commission": money(round(sale_total_c * float(seller.get("commission_pct") or 0) / 100.0)),
                    "updated_at": datetime.now(timezone.utc),
                }
            },
            session=session,
        )
        return {"ok": True, "type": target_type, "status": next_status, "total": money(sale_total_c), "balance": money(max(0, sale_total_c - paid_c))}

    return tx(_run)


@router.post("/sales/{sale_id}/restructure")
async def restructure_credit(
    sale_id: int,
    request: Request,
    user: dict[str, Any] = Depends(require_roles()),
):
    b = await request.json()
    num_payments = int(num(b.get("num_payments"), "número de pagos", min_val=1, integer=True))
    if num_payments > 104:
        fail("Demasiados pagos")
    frequency = one_of(b.get("frequency"), ["semanal", "quincenal", "mensual"], "frecuencia")
    start_date = valid_date(b.get("start_date"), "fecha de inicio") if b.get("start_date") else today()
    note = opt(b.get("note")) or "Convenio de reestructuración autorizado"
    condone_late = bool(b.get("condone_late_fee", True))

    def _run(session: ClientSession | None):
        sale = by_id("sales", sale_id, session=session)
        if not sale:
            fail("Venta no encontrada", 404)
        if sale.get("status") != "activa" or sale.get("type") != "credito":
            fail("Solo se pueden reestructurar créditos activos")
        paid = total(find("payments", {"sale_id": sale["id"], "voided": False}, session=session), "amount")
        effective_paid_c = max(0, cents(paid) - cents(sale.get("refunded", 0)))
        balance_c = max(0, cents(sale["total"]) - cents(paid) + cents(sale.get("refunded", 0)))
        if balance_c <= 0:
            fail("El crédito ya no tiene saldo pendiente")

        new_installments = []
        base = balance_c // num_payments
        for n in range(1, num_payments + 1):
            amt_c = balance_c - base * (num_payments - 1) if n == num_payments else base
            new_installments.append(
                {"number": n, "due_date": due_date(start_date, frequency, n), "amount": money(amt_c)}
            )

        now = datetime.now(timezone.utc)
        history_entry = {
            "user_id": user["id"],
            "user_name": user["name"],
            "day": today(),
            "old_num_payments": len(sale.get("installments", [])),
            "new_num_payments": num_payments,
            "frequency": frequency,
            "balance_restructured": money(balance_c),
            "note": note,
            "created_at": now,
        }
        note_entry = {
            "note": f"[Convenio] {note} ({num_payments} pagos {frequency})",
            "promised_date": new_installments[0]["due_date"],
            "promised_amount": new_installments[0]["amount"],
            "user_id": user["id"],
            "user_name": user["name"],
            "day": today(),
            "created_at": now,
        }
        set_fields: dict[str, Any] = {
            "installments": new_installments,
            "num_payments": num_payments,
            "frequency": frequency,
            "restructured_covered": money(effective_paid_c),
            "restructured_at": now,
            "updated_at": now,
        }
        if condone_late:
            set_fields["late_fee_condoned"] = True
            set_fields["late_fee_condoned_by"] = user["name"]
            set_fields["late_fee_condoned_reason"] = note
        col("sales").update_one(
            {"_id": sale["id"]},
            {
                "$set": set_fields,
                "$push": {"restructure_history": history_entry, "collection_notes": note_entry},
            },
            session=session,
        )
        log_audit("credit_restructured", "sales", sale["id"], user, {"num_payments": num_payments, "frequency": frequency, "balance": money(balance_c)}, session=session)
        return {"ok": True, "balance": money(balance_c), "installments": new_installments}

    return tx(_run)


def _proof_photo(value: Any) -> str:
    photo = opt(value)
    if not photo or not re.fullmatch(
        r"data:image/(?:png|jpeg|jpg|webp);base64,[A-Za-z0-9+/]+={0,2}", photo
    ) or len(photo) > 2_500_000:
        fail("La foto de prueba es obligatoria y debe ser una imagen válida")
    return photo


@router.post("/sales/{sale_id}/return")
async def return_items(
    sale_id: int,
    request: Request,
    user: dict[str, Any] = Depends(require_roles("vendedor", "cobrador", "bodega")),
):
    b = await request.json()
    reason = text(b.get("reason"), "motivo de la devolución")
    condition = one_of(b.get("condition"), ["vendible", "dañada"], "condición")
    qty = int(num(b.get("qty"), "cantidad", min_val=1, integer=True))
    sale_item_id = int(num(b.get("sale_item_id"), "producto de la venta", min_val=1, integer=True))
    proof_photo = _proof_photo(b.get("proof_photo"))
    refund_c = cents(num(b.get("refund", 0), "reembolso", min_val=0))
    if refund_c > 0 and user["role"] not in ("admin", "cobrador"):
        fail("Solo un administrador o cobrador puede autorizar reembolsos en efectivo", 403)
    refund_method = method(b.get("method"))

    def _run(session: ClientSession | None):
        sale = by_id("sales", sale_id, session=session)
        if not sale:
            fail("Venta no encontrada", 404)
        if sale.get("status") == "cancelada":
            fail("No se pueden devolver productos de una venta cancelada")
        if refund_c > 0 and not sale.get("tutorial_session_id"):
            assert_day_open(today(), session)

        item = next((i for i in sale.get("items", []) if int(i["id"]) == sale_item_id), None)
        if not item:
            fail("El producto no pertenece a esta venta", 404)
        available = int(item.get("delivered_qty", 0)) - int(item.get("returned_qty", 0))
        if qty > available:
            fail(f"Solo hay {max(0, available)} pieza(s) entregada(s) pendiente(s) de devolver")

        payments = find("payments", {"sale_id": sale_id, "voided": False}, session=session)
        paid_c = total(payments, "amount")
        refunded_before = cents(sale.get("refunded", 0))
        if refund_c + refunded_before > cents(paid_c):
            fail(f"El reembolso es mayor que lo pagado ({money(cents(paid_c) - refunded_before)})")

        now = datetime.now(timezone.utc)
        day_str = today()
        return_value_c = cents(item["unit_price"]) * qty
        old_total_c = cents(sale["total"])
        new_total_c = max(0, old_total_c - return_value_c)
        new_refunded_c = refunded_before + refund_c
        old_balance_c = max(0, old_total_c - cents(paid_c) + refunded_before)
        new_balance_c = max(0, new_total_c - cents(paid_c) + new_refunded_c)
        if sale.get("type") == "contado" and new_balance_c > old_balance_c:
            fail("El reembolso no puede exceder el valor devuelto ni dejar deuda en una venta de contado")

        col("sales").update_one(
            {"_id": sale_id, "items.id": sale_item_id},
            {
                "$inc": {"items.$.returned_qty": qty},
                "$set": {
                    "items.$.return_reason": reason,
                    "items.$.return_condition": condition,
                    "items.$.return_photo": proof_photo,
                },
            },
            session=session,
        )

        record = {
            "sale_item_id": sale_item_id,
            "product_id": item["product_id"],
            "sku": item["sku"],
            "name": item["name"],
            "qty": qty,
            "amount": money(return_value_c),
            "reason": reason,
            "condition": condition,
            "proof_photo": proof_photo,
            "refund": money(refund_c),
            "refund_method": refund_method if refund_c > 0 else None,
            "user_id": user["id"],
            "user_name": user["name"],
            "day": day_str,
            "created_at": now,
            "total_after": money(new_total_c),
        }

        meta: dict[str, Any] = {
            "return_reason": reason,
            "condition": condition,
            "proof_photo": proof_photo,
            "sale_item_id": sale_item_id,
            "sale_id": sale_id,
            "return_qty": qty,
        }
        if sale.get("tutorial_session_id"):
            meta["tutorial_session_id"] = sale["tutorial_session_id"]
        if condition == "vendible":
            movement = move_stock(
                item["product_id"],
                qty,
                f"Devolución: {reason}",
                f"Folio {sale_id}",
                user["id"],
                session,
                metadata=meta,
            )
        else:
            movement = {
                "movement": insert(
                    "movements",
                    {
                        "product_id": item["product_id"],
                        "qty": 0,
                        "reason": f"Devolución: {reason}",
                        "ref": f"Folio {sale_id}",
                        "user_id": user["id"],
                        "day": day_str,
                        "created_at": now,
                        **meta,
                    },
                    session=session,
                )
            }

        delta_c = old_balance_c - new_balance_c
        remaining = delta_c
        adjusted: list[dict[str, Any]] = []
        for inst in reversed(sale.get("installments", [])):
            amt_c = cents(inst["amount"])
            if remaining >= 0:
                take = min(amt_c, remaining)
                amt_c -= take
                remaining -= take
            else:
                amt_c += -remaining
                remaining = 0
            if amt_c > 0:
                adjusted.append({**inst, "amount": money(amt_c)})
        adjusted.reverse()
        if sum(cents(i["amount"]) for i in adjusted) < new_balance_c:
            adjusted.append(
                {
                    "number": len(adjusted) + 1,
                    "due_date": day_str,
                    "amount": money(new_balance_c - sum(cents(i["amount"]) for i in adjusted)),
                }
            )
        for number, inst in enumerate(adjusted, 1):
            inst["number"] = number

        old_comm_c = cents(sale.get("commission") or 0)
        new_comm_c = round(old_comm_c * (new_total_c / old_total_c)) if old_total_c > 0 else 0

        col("sales").update_one(
            {"_id": sale_id},
            {
                "$push": {"return_records": record},
                "$set": {
                    "total": money(new_total_c),
                    "subtotal": money(max(0, cents(sale.get("subtotal", 0)) - return_value_c)),
                    "refunded": money(new_refunded_c),
                    "commission": money(new_comm_c),
                    "installments": adjusted,
                    "status": "liquidada" if new_balance_c == 0 else "activa",
                    "updated_at": now,
                },
            },
            session=session,
        )

        if refund_c > 0:
            exp_ret: dict[str, Any] = {
                "concept": f"Reembolso devolución folio {sale_id} · {item['name']}",
                "category": "Devoluciones",
                "amount": money(refund_c),
                "method": refund_method,
                "user_id": user["id"],
                "sale_id": sale_id,
                "day": day_str,
                "created_at": now,
            }
            if sale.get("tutorial_session_id"):
                exp_ret["tutorial_session_id"] = sale["tutorial_session_id"]
            insert("expenses", exp_ret, session=session)

        return {
            "ok": True,
            "returned_qty": qty,
            "condition": condition,
            "total": money(new_total_c),
            "balance": money(new_balance_c),
            "refund": money(refund_c),
            "movement_id": movement["movement"]["id"],
        }

    return tx(_run)


@router.get("/sales/{sale_id}/cfdi-draft")
def get_sale_cfdi_draft(
    sale_id: int,
    user: dict[str, Any] = Depends(require_roles("vendedor", "cobrador")),
):
    sale = by_id("sales", sale_id)
    if not sale:
        fail("Venta no encontrada", 404)
    customer = by_id("customers", sale.get("customer_id")) or {}
    payments = find("payments", {"sale_id": sale_id, "voided": False})
    settings = out(col("settings").find_one({"_id": 1})) or {}
    fiscal = settings.get("fiscal_profile") if isinstance(settings.get("fiscal_profile"), dict) else {}
    prods = lookup("products", [i.get("product_id") for i in sale.get("items", [])])
    return build_cfdi_40_payload(sale, customer, payments, fiscal, settings, prods)


def _portal_secret() -> str:
    return os.getenv("PORTAL_SECRET") or os.getenv("LICENSE_SECRET") or os.getenv("JWT_SECRET") or "nova-portal-dev"


def sign_portal_token(sale_id: int, customer_id: int) -> str:
    payload = f"{int(sale_id)}.{int(customer_id)}"
    sig = hmac.new(_portal_secret().encode("utf-8"), payload.encode("ascii"), hashlib.sha256).hexdigest()[:20]
    return f"{payload}.{sig}"


def verify_portal_token(token: str) -> tuple[int, int]:
    parts = (token or "").strip().split(".")
    if len(parts) != 3:
        fail("Enlace de cuenta no válido", 400)
    try:
        sale_id = int(parts[0])
        customer_id = int(parts[1])
    except ValueError:
        fail("Enlace de cuenta no válido", 400)
    expected = sign_portal_token(sale_id, customer_id)
    if not hmac.compare_digest(token.strip(), expected):
        fail("Enlace de cuenta expirado o no autorizado", 403)
    return sale_id, customer_id


@router.get("/sales/{sale_id}/portal-link")
def get_sale_portal_link(sale_id: int, user: dict[str, Any] = Depends(require_roles("vendedor", "cobrador"))):
    sale = by_id("sales", sale_id)
    if not sale:
        fail("Venta no encontrada", 404)
    if sale.get("tutorial_session_id"):
        fail("Las ventas de capacitación no generan portal público")
    token = sign_portal_token(int(sale["id"]), int(sale["customer_id"]))
    biz = _public_business_info()
    base_url = (biz.get("public_catalog_url") or "").strip().rstrip("/")
    path = f"/mi-cuenta/{token}"
    return {
        "sale_id": sale["id"],
        "token": token,
        "path": path,
        "url": f"{base_url}{path}" if base_url else path,
    }


@router.get("/public/account/{token}")
def get_public_customer_account(token: str):
    sale_id, customer_id = verify_portal_token(token)
    found = by_id("sales", sale_id)
    if not found or int(found.get("customer_id") or 0) != customer_id or found.get("tutorial_session_id"):
        fail("Estado de cuenta no disponible", 404)
    sale = summarize([found])[0]
    stored_customer = by_id("customers", customer_id) or {}
    payments = [p for p in find("payments", {"sale_id": sale["id"]}) if not p.get("voided")]
    effective_paid_c = max(0, cents(sale["paid"]) - cents(sale.get("refunded", 0)))
    paid_base_c = (
        cents(sale.get("restructured_covered"))
        if sale.get("restructured_covered") is not None
        else cents(sale.get("down_payment", 0))
    )
    left = max(0, effective_paid_c - paid_base_c)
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
            "delivered_at": d.get("delivered_at"),
        }
        for d in find("deliveries", {"sale_id": sale["id"]})
    ]
    return {
        "business": _public_business_info(),
        "account": {
            "sale_id": sale["id"],
            "day": sale.get("day"),
            "type": sale.get("type"),
            "status": sale.get("status"),
            "customer_name": stored_customer.get("name") or sale.get("customer") or "Cliente",
            "total": sale.get("total", 0),
            "discount": sale.get("discount", 0),
            "down_payment": sale.get("down_payment", 0),
            "paid": sale.get("paid", 0),
            "refunded": sale.get("refunded", 0),
            "balance": sale.get("balance", 0),
            "overdue": sale.get("overdue", 0),
            "days_overdue": sale.get("days_overdue", 0),
            "late_fee": sale.get("late_fee", 0),
            "late_fee_condoned": bool(sale.get("late_fee_condoned")),
            "frequency": sale.get("frequency"),
            "num_payments": sale.get("num_payments"),
            "apartado_due_date": sale.get("apartado_due_date"),
            "items": [
                {"name": it.get("name"), "sku": it.get("sku"), "qty": it.get("qty"), "unit_price": it.get("unit_price")}
                for it in sale.get("items", [])
            ],
            "payments": [
                {"id": p["id"], "day": p.get("day"), "amount": p.get("amount"), "method": p.get("method"), "concept": p.get("concept")}
                for p in payments
            ],
            "installments": installments,
            "deliveries": deliveries,
        },
    }
