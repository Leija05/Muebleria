from __future__ import annotations

import base64
import re
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, Request
from pymongo.client_session import ClientSession

from ..audit import log_audit
from ..db import assert_day_open, by_id, col, find, insert, lookup, out, tx
from ..notifications import notify_admins
from ..storage import offload_media
from ..util import (
    add_days,
    cents,
    fail,
    get_current_user,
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
from .catalog import is_low_stock, move_stock, reserved_by_product
from .geo import parse_coords, reverse_geocode
from .sales import add_payment, summarize
from .settings import branch_location

router = APIRouter()

OPEN = ["programada", "en_ruta"]
PENDING = {"paid_reported": True, "payment_id": None, "captured_at": None, "dismiss_reason": None}
_PNG_SIG = b"\x89PNG\r\n\x1a\n"
_PHOTO_RE = re.compile(r"^data:image/(?:png|jpeg|jpg|webp);base64,([A-Za-z0-9+/]+={0,2})$")
_MAX_PHOTO_CHARS = 2_500_000


def _photo_data_url(value: Any, label: str) -> str | None:
    raw = opt(value)
    if not raw:
        return None
    match = _PHOTO_RE.fullmatch(raw)
    if not match or len(match.group(1)) > _MAX_PHOTO_CHARS:
        fail(f"La {label} no es válida o excede el tamaño permitido")
    try:
        decoded = base64.b64decode(match.group(1), validate=True)
    except Exception:
        fail(f"La {label} no es válida")
    if len(decoded) < 16:
        fail(f"La {label} no es válida")
    return raw


def _photo_list(value: Any, label: str, limit: int = 3) -> list[str]:
    if value is None:
        return []
    if not isinstance(value, list):
        fail(f"Las {label} no tienen un formato válido")
    if len(value) > limit:
        fail(f"Máximo {limit} {label}")
    return [url for item in value if (url := _photo_data_url(item, label))]


# ---------- Entregas y rutas ----------
@router.get("/deliveries")
def list_deliveries(date: str | None = None, user: dict[str, Any] = Depends(require_roles("repartidor", "bodega", "vendedor"))):
    flt: dict[str, Any] = (
        {"scheduled_date": str(date)}
        if date
        else {"status": {"$in": [*OPEN, "fallida", "entregada"]}}
    )
    if user["role"] == "repartidor":
        flt["driver_id"] = user["id"]

    rows = find("deliveries", flt, sort=[("scheduled_date", 1), ("route", 1), ("stop_order", 1)], limit=500)
    branch = branch_location()
    sale_ids = [d.get("sale_id") for d in rows if d.get("sale_id") is not None]
    sales = lookup("sales", sale_ids)
    payments = find("payments", {"sale_id": {"$in": sale_ids}, "voided": False}) if sale_ids else []
    paid_by_sale: dict[int, int] = {}
    for p in payments:
        sid = int(p["sale_id"])
        paid_by_sale[sid] = paid_by_sale.get(sid, 0) + cents(p.get("amount", 0))
    customers = lookup("customers", [s.get("customer_id") for s in sales.values()])
    users = lookup("users", [d.get("driver_id") for d in rows])

    result = []
    for raw in rows:
        sig = raw.get("signature")
        items = raw.get("items") or []
        d = {k: v for k, v in raw.items() if k not in ("signature", "items")}
        sale = sales.get(d.get("sale_id"), {})
        sale_id_int = int(sale.get("id") or d.get("sale_id") or 0)
        sale_total_c = cents(sale.get("total", 0))
        sale_paid_c = paid_by_sale.get(sale_id_int, 0)
        sale_refunded_c = cents(sale.get("refunded", 0))
        sale_balance_c = 0 if sale.get("status") == "cancelada" else max(0, sale_total_c - sale_paid_c + sale_refunded_c)
        sale_balance = money(sale_balance_c)
        raw_collect = bool(raw.get("collect_on_delivery")) and sale_balance_c > 0 and sale.get("status") == "activa"
        expected_collect_c = min(cents(raw.get("amount_to_collect", 0)), sale_balance_c) if raw_collect else 0
        c = customers.get(sale.get("customer_id"), {})
        coords = parse_coords({"lat": d.get("lat"), "lng": d.get("lng")}) or parse_coords(
            {"lat": c.get("lat"), "lng": c.get("lng")}
        )
        addr = ", ".join(x for x in [c.get("address"), c.get("neighborhood"), c.get("city")] if x)
        result.append(
            {
                **d,
                "has_signature": isinstance(sig, str) and (sig.startswith("data:image/png;base64,") or sig.startswith("/api/media/")),
                "ready": bool(raw.get("ready")),
                "trip_no": raw.get("trip_no"),
                "checklist_ok": bool((raw.get("checklist") or {}).get("all_ok")),
                "driver": users.get(d.get("driver_id"), {}).get("name"),
                "customer": c.get("name"),
                "phone": c.get("phone"),
                "address": addr,
                "lat": coords["lat"] if coords else None,
                "lng": coords["lng"] if coords else None,
                "branch": branch,
                "detail": ", ".join(f"{i['qty']} x {i['name']}" for i in items),
                "sale_type": sale.get("type"),
                "sale_status": sale.get("status"),
                "sale_total": sale.get("total", 0),
                "sale_paid": money(sale_paid_c),
                "sale_balance": sale_balance,
                "collect_on_delivery": raw_collect,
                "amount_to_collect": money(expected_collect_c),
            }
        )
    return result


@router.get("/deliveries/{delivery_id}/evidence")
def get_delivery_evidence(
    delivery_id: int,
    user: dict[str, Any] = Depends(require_roles("repartidor", "bodega", "vendedor")),
):
    delivery = by_id("deliveries", delivery_id)
    if not delivery:
        fail("Entrega no encontrada", 404)
    if user["role"] == "repartidor" and delivery.get("driver_id") != user["id"]:
        fail("Esta entrega no es tuya", 403)
    if delivery.get("status") != "entregada":
        fail("La entrega todavía no está confirmada", 409)
    delivered_by = by_id("users", delivery.get("delivered_by")) if delivery.get("delivered_by") else None
    sale = by_id("sales", delivery.get("sale_id")) if delivery.get("sale_id") else None
    customer = by_id("customers", sale.get("customer_id")) if sale and sale.get("customer_id") else None
    checklist = delivery.get("checklist") or {}
    gps = parse_coords(delivery.get("gps_coords"))
    gps_address = delivery.get("gps_address") or (reverse_geocode(gps) if gps else None)
    return {
        "id": delivery["id"],
        "sale_id": delivery.get("sale_id"),
        "customer": customer.get("name") if customer else None,
        "customer_phone": customer.get("phone") if customer else None,
        "customer_address": ", ".join(
            x for x in [customer.get("address"), customer.get("neighborhood"), customer.get("city")] if x
        ) if customer else None,
        "items": delivery.get("items") or [],
        "received_by": delivery.get("received_by"),
        "receiver_relationship": delivery.get("receiver_relationship"),
        "receiver_phone": delivery.get("receiver_phone"),
        "receiver_id_photo": delivery.get("receiver_id_photo"),
        "signature": delivery.get("signature"),
        "delivery_photo": delivery.get("delivery_photo"),
        "delivery_photos": delivery.get("delivery_photos") or ([delivery["delivery_photo"]] if delivery.get("delivery_photo") else []),
        "pre_load_photos": delivery.get("pre_load_photos") or checklist.get("pre_load_photos") or [],
        "payment_proof_photo": delivery.get("payment_proof_photo"),
        "condition_ok": delivery.get("condition_ok"),
        "checklist_confirmed": bool(checklist.get("confirmed")),
        "checklist_all_ok": bool(checklist.get("all_ok")),
        "checklist_items": checklist.get("items") or [],
        "checklist_notes": checklist.get("notes"),
        "delivered_at": delivery.get("delivered_at"),
        "delivered_by": delivery.get("delivered_by"),
        "delivered_by_name": delivered_by.get("name") if delivered_by else None,
        "gps_coords": delivery.get("gps_coords"),
        "gps_accuracy": delivery.get("gps_accuracy"),
        "gps_address": gps_address,
        "notes": delivery.get("notes"),
        "paid_reported": bool(delivery.get("paid_reported")),
        "reported_method": delivery.get("reported_method"),
        "reported_amount": delivery.get("reported_amount"),
        "evidence_version": delivery.get("evidence_version", 1),
        "scheduled_date": delivery.get("scheduled_date"),
        "route": delivery.get("route"),
    }


@router.post("/deliveries")
async def create_delivery(request: Request, user: dict[str, Any] = Depends(require_roles("bodega", "vendedor"))):
    b = await request.json()

    def _run(session: ClientSession | None):
        sale_doc = col("sales").find_one_and_update(
            {"_id": int(b.get("sale_id") or 0), "status": {"$ne": "cancelada"}},
            {"$inc": {"rev": 1}},
            session=session,
        )
        sale = out(sale_doc)
        if not sale:
            fail("Venta no válida")
        if sale.get("status") == "apartado":
            fail("Un apartado debe liquidarse o convertirse a venta antes de programar entrega")
        raw_items = b.get("items")
        if not isinstance(raw_items, list) or not raw_items:
            fail("Elige qué se va a entregar")

        open_deliveries = find("deliveries", {"sale_id": sale["id"], "status": {"$in": OPEN}}, session=session)
        scheduled: dict[int, int] = {}
        for od in open_deliveries:
            for item in od.get("items", []):
                sid_item = int(item["sale_item_id"])
                scheduled[sid_item] = scheduled.get(sid_item, 0) + int(item["qty"])

        items = []
        for x in raw_items:
            qty = int(num(x.get("qty"), "cantidad", min_val=1, integer=True))
            target_id = int(x.get("sale_item_id") or 0)
            sale_item = next((si for si in sale.get("items", []) if int(si["id"]) == target_id), None)
            already = scheduled.get(target_id, 0)
            if not sale_item or qty > int(sale_item["qty"]) - int(sale_item.get("delivered_qty", 0)) - already:
                fail("Se programa más de lo que falta por entregar")
            scheduled[target_id] = already + qty
            items.append(
                {
                    "sale_item_id": sale_item["id"],
                    "product_id": sale_item["product_id"],
                    "name": sale_item["name"],
                    "qty": qty,
                }
            )

        payments = find("payments", {"sale_id": sale["id"], "voided": False}, session=session)
        paid_c = total(payments, "amount")
        refunded_c = cents(sale.get("refunded", 0))
        balance_c = max(0, cents(sale["total"]) - cents(paid_c) + refunded_c)
        collect_on_delivery = bool(b.get("collect_on_delivery")) and balance_c > 0 and sale.get("status") == "activa"
        raw_amount = b.get("amount_to_collect")
        if collect_on_delivery:
            if raw_amount not in (None, ""):
                collect_c = cents(num(raw_amount, "monto a cobrar al entregar", min_val=0.01))
                if collect_c > balance_c:
                    fail(f"El cobro al entregar no puede superar el saldo pendiente ({money(balance_c)})")
            else:
                collect_c = balance_c
        else:
            if b.get("collect_on_delivery") and balance_c <= 0:
                fail("Esta venta ya fue pagada en sucursal; no corresponde cobrar al entregar")
            collect_c = 0

        coords = parse_coords({"lat": b.get("lat"), "lng": b.get("lng")})
        doc: dict[str, Any] = {
            "sale_id": sale["id"],
            "items": items,
            "scheduled_date": valid_date(b.get("scheduled_date"), "fecha"),
            "driver_id": int(num(b.get("driver_id"), "repartidor")) if b.get("driver_id") else None,
            "route": opt(b.get("route")),
            "stop_order": int(num(b.get("stop_order", 1), "parada")),
            "notes": opt(b.get("notes")),
            "status": "programada",
            "collect_on_delivery": collect_on_delivery,
            "amount_to_collect": money(collect_c),
            "paid_reported": False,
            "payment_id": None,
            "dismiss_reason": None,
        }
        if coords:
            doc["lat"] = coords["lat"]
            doc["lng"] = coords["lng"]
        if sale.get("tutorial_session_id"):
            doc["tutorial_session_id"] = sale["tutorial_session_id"]
        d = insert("deliveries", doc, session=session)
        return {"id": d["id"]}

    return tx(_run)


@router.put("/deliveries/{delivery_id}/location")
async def update_delivery_location(
    delivery_id: int,
    request: Request,
    user: dict[str, Any] = Depends(require_roles("repartidor", "bodega", "vendedor")),
):
    b = await request.json()
    point = parse_coords(b)
    if not point:
        fail("El punto del mapa no contiene coordenadas válidas")

    def _run(session: ClientSession | None):
        delivery = by_id("deliveries", delivery_id, session=session)
        if not delivery or delivery.get("status") not in OPEN:
            fail("La entrega no está abierta")
        if user["role"] == "repartidor" and delivery.get("driver_id") != user["id"]:
            fail("Esta entrega no es tuya", 403)
        col("deliveries").update_one(
            {"_id": delivery["id"]},
            {
                "$set": {
                    "lat": point["lat"],
                    "lng": point["lng"],
                    "location_source": "mapa_confirmado",
                    "location_updated_at": datetime.now(timezone.utc),
                }
            },
            session=session,
        )
        sale = by_id("sales", delivery["sale_id"], session=session)
        if sale and sale.get("customer_id"):
            col("customers").update_one(
                {"_id": sale["customer_id"]},
                {"$set": {"lat": point["lat"], "lng": point["lng"]}},
                session=session,
            )
        return {"ok": True, "lat": point["lat"], "lng": point["lng"]}

    return tx(_run)


@router.post("/deliveries/{delivery_id}/assign")
async def assign_delivery_driver(
    delivery_id: int,
    request: Request,
    user: dict[str, Any] = Depends(require_roles("bodega", "vendedor")),
):
    b = await read_json_dict(request)
    driver_id = int(num(b.get("driver_id"), "repartidor", min_val=1, integer=True))
    driver = by_id("users", driver_id)
    if not driver or not driver.get("active"):
        fail("Repartidor no válido o inactivo")

    def _run(session: ClientSession | None):
        d = by_id("deliveries", delivery_id, session=session)
        if not d or d.get("status") not in OPEN:
            fail("Solo entregas pendientes pueden reasignarse")
        upd: dict[str, Any] = {"driver_id": driver_id, "updated_at": datetime.now(timezone.utc)}
        if opt(b.get("scheduled_date")):
            upd["scheduled_date"] = valid_date(b.get("scheduled_date"), "fecha")
        col("deliveries").update_one({"_id": int(delivery_id)}, {"$set": upd}, session=session)
        log_audit("delivery_reassigned", "deliveries", int(delivery_id), user, {"driver_id": driver_id, "driver_name": driver.get("name")}, session=session)
        return {"ok": True, "driver_id": driver_id, "driver_name": driver.get("name")}

    return tx(_run)


@router.post("/deliveries/{delivery_id}/cancel")
async def cancel_delivery(
    delivery_id: int,
    request: Request,
    user: dict[str, Any] = Depends(require_roles("bodega", "vendedor")),
):
    b = await read_json_dict(request)
    reason = text(b.get("reason") or "Cancelada desde despacho", "motivo")

    def _run(session: ClientSession | None):
        d = by_id("deliveries", delivery_id, session=session)
        if not d or d.get("status") not in OPEN:
            fail("Solo entregas abiertas pueden cancelarse")
        col("deliveries").update_one(
            {"_id": int(delivery_id)},
            {
                "$set": {
                    "status": "cancelada",
                    "cancel_reason": reason,
                    "cancelled_by": user["id"],
                    "cancelled_at": datetime.now(timezone.utc),
                }
            },
            session=session,
        )
        log_audit("delivery_cancelled", "deliveries", int(delivery_id), user, {"reason": reason}, session=session)
        return {"ok": True, "status": "cancelada"}

    return tx(_run)


@router.get("/deliveries/route-close-summary")
def get_route_close_summary(
    date: str | None = None,
    user: dict[str, Any] = Depends(require_roles("repartidor", "cobrador")),
):
    target_day = valid_date(date, "fecha") if date else today()
    flt: dict[str, Any] = {"scheduled_date": target_day, "tutorial_session_id": {"$exists": False}}
    if user["role"] == "repartidor":
        flt["driver_id"] = user["id"]
    rows = find("deliveries", flt)
    completed = [d for d in rows if d.get("status") == "entregada"]
    reported_total = sum(float(d.get("reported_amount") or 0) for d in completed if d.get("paid_reported"))
    by_method: dict[str, float] = {"efectivo": 0.0, "tarjeta": 0.0, "transferencia": 0.0}
    for d in completed:
        if d.get("paid_reported"):
            m = str(d.get("reported_method") or "efectivo")
            by_method[m] = round(by_method.get(m, 0.0) + float(d.get("reported_amount") or 0), 2)
    return {
        "day": target_day,
        "total_assigned": len(rows),
        "completed_count": len(completed),
        "failed_count": sum(1 for d in rows if d.get("status") == "fallida"),
        "pending_count": sum(1 for d in rows if d.get("status") in OPEN),
        "reported_total": round(reported_total, 2),
        "reported_by_method": by_method,
    }


@router.post("/deliveries/{delivery_id}/status")
async def update_delivery_status(
    delivery_id: int,
    request: Request,
    user: dict[str, Any] = Depends(require_roles("repartidor", "bodega")),
):
    b = await read_json_dict(request)
    idem_key = opt(b.get("idempotency_key"))
    if idem_key:
        prev = col("idempotency_keys").find_one({"key": idem_key, "user_id": user["id"], "path": f"delivery:{delivery_id}"})
        if prev and isinstance(prev.get("result"), dict):
            return prev["result"]
    status = one_of(b.get("status"), ["en_ruta", "entregada", "fallida"], "estado")
    gps = parse_coords(b.get("gps_coords"))

    def _run(session: ClientSession | None):
        d = by_id("deliveries", delivery_id, session=session)
        if not d or d.get("status") not in OPEN:
            fail("La entrega ya está cerrada")
        sale = by_id("sales", d["sale_id"], session=session)
        if user["role"] == "repartidor" and d.get("driver_id") != user["id"]:
            fail("Esta entrega no es tuya", 403)
        if status == "fallida" and not opt(b.get("notes")):
            fail("Escribe por qué no se entregó")
        if status == "en_ruta":
            checklist = d.get("checklist") or {}
            if not d.get("ready") or not checklist.get("confirmed") or not checklist.get("all_ok"):
                fail("Confirma el checklist de muebles y piezas antes de iniciar la ruta")

        set_fields: dict[str, Any] = {"status": status}
        if opt(b.get("notes")):
            set_fields["notes"] = opt(b.get("notes"))
        if gps:
            set_fields["gps_coords"] = gps
            if b.get("gps_accuracy") is not None:
                set_fields["gps_accuracy"] = round(num(b.get("gps_accuracy"), "precisión GPS", min_val=0), 1)
            if opt(b.get("gps_address")):
                set_fields["gps_address"] = opt(b.get("gps_address"))
        elif opt(b.get("gps_coords")):
            set_fields["gps_coords"] = opt(b.get("gps_coords"))
        if status == "en_ruta" and gps:
            set_fields["start_gps_coords"] = gps

        if status == "entregada":
            set_fields["received_by"] = text(b.get("received_by"), "quién recibe")
            signature = text(b.get("signature"), "firma de quien recibe")
            encoded_sig = (
                signature[len("data:image/png;base64,") :]
                if signature.startswith("data:image/png;base64,")
                else ""
            )
            if not encoded_sig or len(encoded_sig) > 500000 or not re.fullmatch(r"[A-Za-z0-9+/]+={0,2}", encoded_sig):
                fail("La firma no es válida")
            try:
                png_bytes = base64.b64decode(encoded_sig, validate=True)
            except Exception:
                fail("La firma no es válida")
            if len(png_bytes) < 8 or not png_bytes.startswith(_PNG_SIG):
                fail("La firma no es válida")

            set_fields["signature"] = offload_media(signature, kind="signature", owner_type="delivery", owner_id=delivery_id)
            set_fields["delivered_by"] = user["id"]
            set_fields["delivered_at"] = datetime.now(timezone.utc)
            set_fields["evidence_version"] = 2
            set_fields["receiver_relationship"] = opt(b.get("receiver_relationship"))
            set_fields["receiver_phone"] = opt(b.get("receiver_phone"))
            id_photo = _photo_data_url(b.get("receiver_id_photo"), "identificación del receptor")
            set_fields["receiver_id_photo"] = offload_media(id_photo, kind="id_photo", owner_type="delivery", owner_id=delivery_id) if id_photo else None
            photos = _photo_list(b.get("delivery_photos"), "fotos de entrega")
            single_photo = _photo_data_url(b.get("delivery_photo"), "foto de entrega")
            if single_photo and single_photo not in photos:
                photos.insert(0, single_photo)
            offloaded_photos = [
                offload_media(p, kind="delivery_photo", owner_type="delivery", owner_id=delivery_id) or p
                for p in photos
            ]
            set_fields["delivery_photos"] = offloaded_photos
            set_fields["delivery_photo"] = offloaded_photos[0] if offloaded_photos else None
            pay_proof = _photo_data_url(b.get("payment_proof_photo"), "comprobante de pago")
            set_fields["payment_proof_photo"] = offload_media(pay_proof, kind="payment_proof", owner_type="delivery", owner_id=delivery_id) if pay_proof else None
            set_fields["condition_ok"] = b.get("condition_ok") is not False
            checklist = d.get("checklist") or {}
            set_fields["checklist_confirmed"] = bool(checklist.get("confirmed") and checklist.get("all_ok"))
            payments = find("payments", {"sale_id": d["sale_id"], "voided": False}, session=session) if sale else []
            paid_c = total(payments, "amount")
            refunded_c = cents(sale.get("refunded", 0)) if sale else 0
            sale_balance_c = max(0, cents(sale.get("total", 0)) - cents(paid_c) + refunded_c) if sale else 0

            paid_flag = b.get("paid") is True
            if paid_flag and sale_balance_c <= 0:
                fail("Esta venta ya fue liquidada en sucursal; no debes registrar cobro en la entrega.")
            if paid_flag:
                raw_paid = b.get("paid_amount")
                if raw_paid in (None, ""):
                    raw_paid = d.get("amount_to_collect") or money(sale_balance_c)
                amt_val = num(raw_paid, "monto cobrado", min_val=0.01)
                if cents(amt_val) > sale_balance_c:
                    fail(f"El monto cobrado en entrega supera el saldo pendiente ({money(sale_balance_c)})")
                set_fields["reported_amount"] = amt_val
                set_fields["reported_method"] = method(b.get("paid_method") or "efectivo")
            else:
                set_fields["reported_amount"] = None
                set_fields["reported_method"] = None
            set_fields["paid_reported"] = paid_flag
            meta: dict[str, Any] = {"tutorial_session_id": sale["tutorial_session_id"]} if sale and sale.get("tutorial_session_id") else {}
            if sale and sale.get("branch_id"):
                meta["branch_id"] = sale["branch_id"]
            sale_items_copy = [dict(si) for si in (sale.get("items") or [])] if sale else []
            for x in d.get("items", []):
                move_stock(
                    x["product_id"],
                    -int(x["qty"]),
                    "entrega",
                    f"Folio {d['sale_id']}",
                    user["id"],
                    session,
                    {},
                    meta,
                )
                target_item_id = int(x["sale_item_id"])
                qty_int = int(x["qty"])
                for si in sale_items_copy:
                    if int(si.get("id") or 0) == target_item_id:
                        si["delivered_qty"] = min(int(si.get("qty") or 0), int(si.get("delivered_qty") or 0) + qty_int)
            if sale_items_copy:
                tot_q = sum(int(si.get("qty") or 0) for si in sale_items_copy)
                del_q = sum(int(si.get("delivered_qty") or 0) for si in sale_items_copy)
                del_status = "entregado" if tot_q > 0 and del_q >= tot_q else ("parcial" if del_q > 0 else "pendiente")
                col("sales").update_one(
                    {"_id": d["sale_id"]},
                    {"$set": {"items": sale_items_copy, "delivery_status": del_status}},
                    session=session,
                )

        col("deliveries").update_one({"_id": d["id"]}, {"$set": set_fields}, session=session)

        if status == "entregada":
            customer = by_id("customers", sale["customer_id"], session=session) if sale else None
            cust_name = customer.get("name") if customer else "Cliente"
            sale_type = sale.get("type") if sale else "venta"
            href = f"/ventas/{sale['id']}" if sale else "/entregas"
            base_data: dict[str, Any] = {
                "sale_id": d["sale_id"],
                "sale_type": sale_type,
                "delivery_id": d["id"],
                "received_by": set_fields["received_by"],
                "delivered_by": user["name"],
            }
            if sale and sale.get("tutorial_session_id"):
                base_data["tutorial_session_id"] = sale["tutorial_session_id"]
            notify_admins(
                session,
                {
                    "type": "delivery_completed",
                    "title": "Pedido entregado",
                    "message": f"{cust_name} · Venta #{d['sale_id']} a {sale_type} · Recibió {set_fields['received_by']} · {user['name']}",
                    "href": href,
                    "data": base_data,
                },
            )
            if b.get("paid") is True:
                pay_data = {
                    "sale_id": d["sale_id"],
                    "sale_type": sale_type,
                    "delivery_id": d["id"],
                    "amount": set_fields["reported_amount"],
                    "method": set_fields["reported_method"],
                    "status": "pendiente_de_captura",
                }
                if sale and sale.get("tutorial_session_id"):
                    pay_data["tutorial_session_id"] = sale["tutorial_session_id"]
                amt_prefix = f"{set_fields['reported_amount']} " if set_fields["reported_amount"] else ""
                notify_admins(
                    session,
                    {
                        "type": "payment_reported",
                        "title": "Pago recibido en domicilio",
                        "message": f"{cust_name} · Venta #{d['sale_id']} a {sale_type} · {amt_prefix}por {set_fields['reported_method']} · Reportó {user['name']}",
                        "href": href,
                        "data": pay_data,
                    },
                )
        if idem_key:
            insert("idempotency_keys", {"key": idem_key, "user_id": user["id"], "path": f"delivery:{delivery_id}", "result": {"ok": True}, "created_at": datetime.now(timezone.utc)}, session=session)
        return {"ok": True}

    res = tx(_run)
    if res.get("ok") and status == "entregada" and gps and not opt(b.get("gps_address")):
        addr = reverse_geocode(gps)
        if addr:
            col("deliveries").update_one({"_id": int(delivery_id)}, {"$set": {"gps_address": addr}})
    return res


# ---------- Pagos reportados ----------
@router.get("/pending-payments")
def list_pending_payments(user: dict[str, Any] = Depends(require_roles("cobrador"))):
    rows = find("deliveries", PENDING, sort=[("delivered_at", 1)], limit=200)
    sales = lookup("sales", [d.get("sale_id") for d in rows])
    customers = lookup("customers", [s.get("customer_id") for s in sales.values()])
    users = lookup("users", [d.get("driver_id") for d in rows])
    return [
        {
            "id": d["id"],
            "sale_id": d["sale_id"],
            "delivered_at": d.get("delivered_at"),
            "reported_amount": d.get("reported_amount"),
            "reported_method": d.get("reported_method") or "efectivo",
            "driver": users.get(d.get("driver_id"), {}).get("name"),
            "customer": customers.get(sales.get(d.get("sale_id"), {}).get("customer_id"), {}).get("name"),
        }
        for d in rows
    ]


def _attend(delivery_id: int, set_fields: dict[str, Any], session: ClientSession | None) -> dict[str, Any]:
    doc = col("deliveries").find_one_and_update(
        {"_id": int(delivery_id), **PENDING},
        {"$set": set_fields},
        session=session,
    )
    if not doc:
        fail("Ese aviso de pago ya fue atendido")
    return out(doc)  # type: ignore[return-value]


@router.post("/pending-payments/{delivery_id}/capture")
async def capture_pending_payment(
    delivery_id: int,
    request: Request,
    user: dict[str, Any] = Depends(require_roles("cobrador")),
):
    b = await request.json()

    def _run(session: ClientSession | None):
        now = datetime.now(timezone.utc)
        d = _attend(delivery_id, {"capture_started_at": now}, session)
        sale = by_id("sales", d["sale_id"], session=session)
        if not sale or sale.get("status") == "cancelada":
            fail("No se puede conciliar el pago de una venta cancelada")

        if sale.get("status") == "liquidada":
            amount = money(cents(num(b.get("amount"), "monto", min_val=0.01)))
            pay_method = method(b.get("method"))
            col("deliveries").update_one(
                {"_id": d["id"]},
                {
                    "$set": {
                        "captured_at": now,
                        "captured_amount": amount,
                        "captured_method": pay_method,
                        "captured_by": user["id"],
                        "capture_status": "conciliado_sin_cargo",
                    }
                },
                session=session,
            )
            notify_admins(
                session,
                {
                    "type": "payment_reported",
                    "title": "Pago de entrega conciliado",
                    "message": f"Venta #{sale['id']} ya estaba liquidada · {amount} por {pay_method} · Confirmó {user['name']}; no se agregó otro cargo.",
                    "href": f"/ventas/{sale['id']}",
                    "data": {
                        "sale_id": sale["id"],
                        "delivery_id": d["id"],
                        "amount": amount,
                        "method": pay_method,
                        "status": "conciliado_sin_cargo",
                    },
                },
            )
            return {"id": None, "balance": 0, "reconciled": True}

        payment = add_payment(session, d["sale_id"], b.get("amount"), b.get("method"), user["id"])
        col("deliveries").update_one(
            {"_id": d["id"]},
            {
                "$set": {
                    "captured_at": now,
                    "captured_amount": payment["amount"],
                    "captured_method": payment["method"],
                    "captured_by": user["id"],
                    "capture_status": "aplicado",
                    "payment_id": payment["id"],
                }
            },
            session=session,
        )
        return {**payment, "reconciled": False}

    return tx(_run)


@router.post("/pending-payments/{delivery_id}/dismiss")
async def dismiss_pending_payment(
    delivery_id: int,
    request: Request,
    user: dict[str, Any] = Depends(require_roles("cobrador")),
):
    b = await request.json()
    reason = text(b.get("reason"), "motivo")
    return tx(lambda s: (_attend(delivery_id, {"dismiss_reason": reason}, s), {"ok": True})[1])


# ---------- Notificaciones ----------
@router.get("/notifications")
def list_notifications(user: dict[str, Any] = Depends(require_roles("admin"))):
    items = find("notifications", {"user_id": user["id"]}, sort=[("created_at", -1), ("_id", -1)], limit=40)
    unread_count = col("notifications").count_documents({"user_id": user["id"], "read_at": None})
    return {"items": items, "unread_count": unread_count}


@router.put("/notifications/read-all")
def mark_all_notifications_read(user: dict[str, Any] = Depends(require_roles("admin"))):
    col("notifications").update_many(
        {"user_id": user["id"], "read_at": None},
        {"$set": {"read_at": datetime.now(timezone.utc)}},
    )
    return {"ok": True}


@router.put("/notifications/{notification_id}/read")
def mark_notification_read(notification_id: int, user: dict[str, Any] = Depends(require_roles("admin"))):
    res = col("notifications").update_one(
        {"_id": int(notification_id), "user_id": user["id"], "read_at": None},
        {"$set": {"read_at": datetime.now(timezone.utc)}},
    )
    if res.matched_count == 0:
        exists = col("notifications").find_one({"_id": int(notification_id), "user_id": user["id"]}, {"_id": 1})
        if not exists:
            fail("Notificación no encontrada", 404)
    return {"ok": True}


# ---------- Caja ----------
def _cash_day(day_str: str | None = None, session: ClientSession | None = None) -> dict[str, Any]:
    target_day = day_str or today()
    payments = find("payments", {"day": target_day, "voided": False, "tutorial_session_id": {"$exists": False}}, session=session)
    users = lookup("users", [p.get("user_id") for p in payments], session=session)
    income = [
        {
            "id": p["id"],
            "folio": p["sale_id"],
            "concept": p["concept"],
            "method": p["method"],
            "amount": p["amount"],
            "user_name": users.get(p.get("user_id"), {}).get("name"),
        }
        for p in payments
    ]
    expenses = find("expenses", {"day": target_day, "tutorial_session_id": {"$exists": False}}, session=session)

    def sum_m(rows: list[dict[str, Any]], m: str) -> int:
        return cents(total([x for x in rows if x.get("method") == m], "amount"))

    totals_by_method = {}
    for m in ("efectivo", "tarjeta", "transferencia"):
        inc_c = sum_m(income, m)
        exp_c = sum_m(expenses, m)
        totals_by_method[m] = {
            "income": money(inc_c),
            "expense": money(exp_c),
            "net": money(inc_c - exp_c),
        }

    opening = out(col("cash_openings").find_one({"day": target_day}, session=session))
    opening_float = float(opening.get("amount") or 0) if opening else 0.0
    opening_c = cents(opening_float)
    closings = find("closings", {"day": target_day}, session=session)
    closing = closings[0] if closings else None
    return {
        "day": target_day,
        "income": income,
        "expenses": expenses,
        "totals_by_method": totals_by_method,
        "opening_float": opening_float,
        "expected": money(opening_c + sum_m(income, "efectivo") - sum_m(expenses, "efectivo")),
        "closing": closing,
    }


@router.get("/cash")
def get_cash(date: str | None = None, user: dict[str, Any] = Depends(require_roles())):
    return _cash_day(date if date else None)


@router.post("/cash/opening")
async def set_cash_opening(request: Request, user: dict[str, Any] = Depends(require_roles("admin", "cobrador"))):
    b = await request.json()
    amount = money(cents(num(b.get("amount"), "fondo inicial de caja", min_val=0)))
    day_str = today()

    def _run(session: ClientSession | None):
        assert_day_open(day_str, session)
        col("cash_openings").update_one(
            {"day": day_str},
            {
                "$set": {
                    "day": day_str,
                    "amount": amount,
                    "user_id": user["id"],
                    "user_name": user["name"],
                    "updated_at": datetime.now(timezone.utc),
                }
            },
            upsert=True,
            session=session,
        )
        log_audit("cash_opening_set", "cash", day_str, user, {"amount": amount}, session=session)
        return {"ok": True, "day": day_str, "opening_float": amount}

    return tx(_run)


@router.get("/bitacora")
def list_bitacora(
    start_date: str | None = None,
    end_date: str | None = None,
    initial_balance: float = 0,
    user: dict[str, Any] = Depends(require_roles()),
) -> dict[str, Any]:
    """Bitácora de entrada y salida de dinero (CONTNOVA-01)."""
    start_str = valid_date(start_date, "fecha inicial") if start_date else None
    end_str = valid_date(end_date, "fecha final") if end_date else today()
    if start_str and start_str > end_str:
        fail("La fecha inicial no puede ser mayor que la final")

    base_c = cents(num(initial_balance, "saldo inicial"))
    entries: list[dict[str, Any]] = []
    for p in find("payments", {"voided": False, "tutorial_session_id": {"$exists": False}}):
        concept = p.get("concept") or "Abono"
        folio = p.get("sale_id")
        entries.append(
            {
                "fecha": p.get("day") or today(),
                "orden": str(p.get("created_at") or ""),
                "id": int(p["id"]),
                "source": 0,
                "descripcion": f"{concept} · Folio {folio}" if folio else concept,
                "ingreso_c": cents(p["amount"]),
                "egreso_c": 0,
                "metodo_pago": p.get("method") or "efectivo",
                "tipo": "ingreso",
                "folio": folio,
            }
        )
    for e in find("expenses", {"tutorial_session_id": {"$exists": False}}):
        entries.append(
            {
                "fecha": e.get("day") or today(),
                "orden": str(e.get("created_at") or ""),
                "id": int(e["id"]),
                "source": 1,
                "descripcion": e.get("concept") or "Gasto",
                "ingreso_c": 0,
                "egreso_c": cents(e["amount"]),
                "metodo_pago": e.get("method") or "efectivo",
                "tipo": "egreso",
                "folio": e.get("sale_id"),
            }
        )

    entries.sort(key=lambda x: (x["fecha"], x["orden"], x["id"], x["source"]))
    prior_c = base_c
    if start_str:
        prior_c += sum(e["ingreso_c"] - e["egreso_c"] for e in entries if e["fecha"] < start_str)

    rows: list[dict[str, Any]] = []
    running_c = prior_c
    for e in entries:
        if start_str and e["fecha"] < start_str:
            continue
        if e["fecha"] > end_str:
            continue
        running_c += e["ingreso_c"] - e["egreso_c"]
        rows.append(
            {
                "no": len(rows) + 1,
                "fecha": e["fecha"],
                "descripcion": e["descripcion"],
                "ingreso": money(e["ingreso_c"]),
                "egreso": money(e["egreso_c"]),
                "metodo_pago": e["metodo_pago"],
                "saldo": money(running_c),
                "tipo": e["tipo"],
                "folio": e["folio"],
            }
        )

    return {
        "code": "CONTNOVA-01",
        "initial_balance": money(base_c),
        "prior_balance": money(prior_c),
        "start_date": start_str,
        "end_date": end_str,
        "final_balance": money(running_c),
        "total_ingreso": money(sum(cents(r["ingreso"]) for r in rows)),
        "total_egreso": money(sum(cents(r["egreso"]) for r in rows)),
        "rows": rows,
    }


@router.post("/expenses")
async def create_expense(request: Request, user: dict[str, Any] = Depends(require_roles())):
    b = await request.json()
    concept = text(b.get("concept"), "concepto")
    category = opt(b.get("category")) or "General"
    amount = money(cents(num(b.get("amount"), "monto", min_val=0.01)))
    pay_method = method(b.get("method"))
    day_str = today()

    def _run(session: ClientSession | None):
        assert_day_open(day_str, session)
        insert(
            "expenses",
            {
                "concept": concept,
                "category": category,
                "amount": amount,
                "method": pay_method,
                "user_id": user["id"],
                "day": day_str,
                "created_at": datetime.now(timezone.utc),
            },
            session=session,
        )
        return {"ok": True}

    return tx(_run)


@router.post("/cash/close")
async def close_cash(request: Request, user: dict[str, Any] = Depends(require_roles("admin", "cobrador"))):
    b = await request.json()
    counted = money(cents(num(b.get("counted"), "efectivo contado", min_val=0)))
    expected_confirm = num(b.get("expected_confirm"), "confirmación del esperado", min_val=0)
    confirm_counted = num(b.get("confirm_counted"), "confirmación del contado", min_val=0)
    if cents(confirm_counted) != cents(counted):
        fail("La confirmación del efectivo contado no coincide")

    card_counted = (
        money(cents(num(b.get("card_counted"), "arqueo tarjeta", min_val=0)))
        if b.get("card_counted") not in (None, "")
        else None
    )
    transfer_counted = (
        money(cents(num(b.get("transfer_counted"), "arqueo transferencia", min_val=0)))
        if b.get("transfer_counted") not in (None, "")
        else None
    )

    def _run(session: ClientSession | None):
        current = _cash_day(session=session)
        if current.get("closing"):
            fail("El corte de hoy ya se hizo")
        expected = current["expected"]
        if cents(expected_confirm) != cents(expected):
            fail("El efectivo esperado cambió; recarga la pantalla antes de cerrar")
        difference = money(cents(counted) - cents(expected))
        if difference != 0 and b.get("difference_ack") is not True:
            fail("Confirma que revisaste la diferencia antes de cerrar la caja")
        insert(
            "closings",
            {
                "day": current["day"],
                "opening_float": current.get("opening_float", 0),
                "expected": expected,
                "counted": counted,
                "difference": difference,
                "card_counted": card_counted,
                "transfer_counted": transfer_counted,
                "notes": opt(b.get("notes")),
                "user_id": user["id"],
                "user_name": user["name"],
                "created_at": datetime.now(timezone.utc),
            },
            session=session,
        )
        log_audit("cash_closed", "closings", current["day"], user, {"expected": expected, "counted": counted, "difference": difference}, session=session)
        return {
            "expected": expected,
            "counted": counted,
            "difference": difference,
            "day": current["day"],
            "closed_by_name": user["name"],
        }

    return tx(_run)


# ---------- Garantías ----------
@router.get("/warranties")
def list_warranties(user: dict[str, Any] = Depends(require_roles("vendedor", "bodega"))):
    rows = find("warranties", {}, sort=[("_id", -1)], limit=300)
    sales = lookup("sales", [w.get("folio") for w in rows])
    customers = lookup("customers", [s.get("customer_id") for s in sales.values()])
    return [
        {
            **w,
            "customer": customers.get(sales.get(w.get("folio"), {}).get("customer_id"), {}).get("name"),
            "phone": customers.get(sales.get(w.get("folio"), {}).get("customer_id"), {}).get("phone"),
        }
        for w in rows
    ]


@router.post("/warranties")
async def create_warranty(request: Request, user: dict[str, Any] = Depends(require_roles("vendedor", "bodega"))):
    b = await request.json()
    item_id = int(b.get("sale_item_id") or 0)
    sales = find("sales", {"items": {"$elemMatch": {"id": item_id, "delivered_qty": {"$gt": 0}}}})
    if not sales:
        fail("Solo se registra garantía de algo ya entregado")
    sale = sales[0]
    product_name = next((i["name"] for i in sale["items"] if i["id"] == item_id), "Mueble")
    doc: dict[str, Any] = {
        "sale_item_id": item_id,
        "folio": sale["id"],
        "product": product_name,
        "issue": text(b.get("issue"), "problema"),
        "status": "abierta",
        "resolution": None,
        "created_at": datetime.now(timezone.utc),
    }
    if sale.get("tutorial_session_id"):
        doc["tutorial_session_id"] = sale["tutorial_session_id"]
    insert("warranties", doc)
    return {"ok": True}


@router.put("/warranties/{warranty_id}")
async def update_warranty(
    warranty_id: int,
    request: Request,
    user: dict[str, Any] = Depends(require_roles("bodega")),
):
    b = await read_json_dict(request)
    existing = by_id("warranties", warranty_id)
    if not existing:
        fail("Garantía no encontrada", 404)
    set_fields: dict[str, Any] = {
        "status": one_of(b.get("status"), ["abierta", "en_proveedor", "resuelta", "rechazada"], "estado"),
    }
    if "resolution" in b:
        set_fields["resolution"] = opt(b.get("resolution"))
    col("warranties").update_one(
        {"_id": int(warranty_id)},
        {"$set": set_fields},
    )
    return {"ok": True}


# ---------- Cobranza, dashboard y reportes ----------
def _active_sales() -> list[dict[str, Any]]:
    return summarize(find("sales", {"status": "activa", "tutorial_session_id": {"$exists": False}}))


@router.get("/collections")
def list_collections(
    filter: str = "overdue",
    user: dict[str, Any] = Depends(require_roles("cobrador")),
):
    active = _active_sales()
    if filter == "promises_today":
        overdue = [s for s in active if s.get("promised_today")]
    elif filter == "all":
        overdue = [s for s in active if s.get("overdue", 0) > 0 or s.get("promised_date")]
    else:
        overdue = [s for s in active if s.get("overdue", 0) > 0 or s.get("promised_today")]
    overdue.sort(key=lambda s: (not bool(s.get("promised_today")), -float(s.get("overdue") or 0)))
    return overdue


@router.get("/dashboard")
def get_dashboard(user: dict[str, Any] = Depends(require_roles())):
    day_str = today()
    month = find("sales", {"day": {"$gte": f"{day_str[:7]}-01"}, "status": {"$ne": "cancelada"}, "tutorial_session_id": {"$exists": False}})
    active = _active_sales()
    products = find("products", {"tutorial_session_id": {"$exists": False}}, sort=[("name", 1)])
    reserved = reserved_by_product()
    purchases = find("purchases", {"status": {"$ne": "cancelada"}, "tutorial_session_id": {"$exists": False}})
    users = lookup("users", [s.get("seller_id") for s in month])

    by_seller = []
    for u in users.values():
        mine = [s for s in month if s.get("seller_id") == u["id"]]
        by_seller.append(
            {
                "seller": u["name"],
                "sales": len(mine),
                "total": total(mine, "total"),
                "commission": total(mine, "commission"),
            }
        )
    by_seller.sort(key=lambda r: r["total"], reverse=True)

    payable = money(sum(cents(c.get("total", 0)) - cents(c.get("paid", 0)) for c in purchases))
    receivable = total(active, "balance")
    return {
        "sales_today": total([s for s in month if s.get("day") == day_str], "total"),
        "collected_today": total(find("payments", {"day": day_str, "voided": False, "tutorial_session_id": {"$exists": False}}), "amount"),
        "pending_deliveries": col("deliveries").count_documents({"status": {"$in": [*OPEN, "fallida"]}, "tutorial_session_id": {"$exists": False}}),
        "receivable": receivable,
        "overdue": total(active, "overdue"),
        "payable": payable,
        "net_flow_cpp_cps": money(cents(receivable) - cents(payable)),
        "inventory_value": money(sum(cents(p.get("cost", 0)) * int(p.get("stock", 0)) for p in products)),
        "low_stock": [p for p in products if is_low_stock(p, reserved.get(p["id"], 0))],
        "by_seller": by_seller,
    }


@router.get("/alerts")
def get_alerts(user: dict[str, Any] = Depends(get_current_user)):
    role = user["role"]
    is_admin = role == "admin"
    if is_admin or role in ("bodega", "vendedor"):
        active_products = find("products", {"active": True, "tutorial_session_id": {"$exists": False}})
        reserved = reserved_by_product()
        low_stock = sum(1 for p in active_products if is_low_stock(p, reserved.get(p["id"], 0)))
    else:
        low_stock = 0
    pending_payments = (
        col("deliveries").count_documents(PENDING)
        if (is_admin or role == "cobrador")
        else 0
    )
    overdue_sales = (
        len([s for s in _active_sales() if s.get("overdue", 0) > 0])
        if (is_admin or role == "cobrador")
        else 0
    )
    if is_admin or role in ("bodega", "repartidor", "vendedor"):
        flt = (
            {"status": {"$in": OPEN}, "driver_id": user["id"]}
            if role == "repartidor"
            else {"status": {"$in": [*OPEN, "fallida"]}}
        )
        pending_deliveries = col("deliveries").count_documents(flt)
    else:
        pending_deliveries = 0

    expiring_apartados = 0
    if is_admin or role in ("vendedor", "cobrador"):
        soon = add_days(today(), 3)
        expiring_apartados = len(
            [
                s
                for s in find("sales", {"status": "apartado", "tutorial_session_id": {"$exists": False}})
                if s.get("apartado_expires_at") and str(s.get("apartado_expires_at")) <= soon
            ]
        )

    return {
        "low_stock_count": low_stock,
        "pending_payments_count": pending_payments,
        "overdue_count": overdue_sales,
        "pending_deliveries_count": pending_deliveries,
        "expiring_apartados_count": expiring_apartados,
    }


@router.get("/customers/{customer_id}/summary")
def get_customer_summary(customer_id: int, user: dict[str, Any] = Depends(require_roles("vendedor", "cobrador"))):
    customer = by_id("customers", customer_id)
    if not customer:
        fail("Cliente no encontrado", 404)
    if user["role"] != "admin":
        hidden = {"rfc", "razon_social", "regimen_fiscal", "codigo_postal", "uso_cfdi", "email"}
        customer = {k: v for k, v in customer.items() if k not in hidden}
    sales = summarize(find("sales", {"customer_id": customer["id"]}, sort=[("_id", -1)]))
    active = [s for s in sales if s.get("status") == "activa"]
    used_credit = total(active, "balance")
    overdue_total = total(active, "overdue")
    total_spent = total([s for s in sales if s.get("status") != "cancelada"], "total")
    limit = float(customer.get("credit_limit") or 0)
    utilization_pct = min(100, round((used_credit / limit) * 100)) if limit > 0 else 0
    score = 85 if customer.get("credit_approved") else 55
    if overdue_total > 0:
        score -= min(45, round((overdue_total / max(1.0, used_credit or overdue_total)) * 45))
    if utilization_pct > 85:
        score -= 10
    if any(s.get("status") == "liquidada" for s in sales):
        score += 10
    credit_score = max(10, min(100, score))
    credit_grade = "A" if credit_score >= 80 else ("B" if credit_score >= 60 else "C")
    return {
        "customer": customer,
        "used_credit": used_credit,
        "available_credit": max(0.0, money(cents(limit) - cents(used_credit))),
        "overdue_total": overdue_total,
        "total_spent": total_spent,
        "credit_score": credit_score,
        "credit_grade": credit_grade,
        "utilization_pct": utilization_pct,
        "sales": sales,
    }


@router.get("/reports")
def get_reports(
    start_day: str | None = None,
    end_day: str | None = None,
    user: dict[str, Any] = Depends(require_roles()),
):
    now_day = today()
    start14 = add_days(now_day, -13)
    sales_flt: dict[str, Any] = {"status": {"$ne": "cancelada"}, "tutorial_session_id": {"$exists": False}}
    day_range: dict[str, Any] = {}
    if start_day:
        day_range["$gte"] = valid_date(start_day, "fecha inicial")
    if end_day:
        day_range["$lte"] = valid_date(end_day, "fecha final")
    if day_range:
        sales_flt["day"] = day_range
    sales = find("sales", sales_flt, sort=[("_id", -1)])
    payments = find("payments", {"day": {"$gte": start14}, "voided": False, "tutorial_session_id": {"$exists": False}})
    products = find("products", {"active": True, "tutorial_session_id": {"$exists": False}})
    users_by_id = {u["id"]: u for u in find("users", {})}
    product_map = {p["id"]: p for p in products}

    daily_sales = []
    for i in range(14):
        d = add_days(start14, i)
        ds = [s for s in sales if s.get("day") == d]
        dp = [p for p in payments if p.get("day") == d]
        daily_sales.append(
            {
                "day": d,
                "sales_count": len(ds),
                "sales_total": total(ds, "total"),
                "collected_total": total(dp, "amount"),
            }
        )

    product_stats: dict[int, dict[str, Any]] = {}
    total_revenue = 0.0
    total_est_cost = 0.0
    for s in sales:
        total_revenue = money(cents(total_revenue) + cents(s.get("total", 0)))
        for item in s.get("items", []):
            pid = int(item["product_id"])
            prod = product_map.get(pid)
            item_cost = float(prod.get("cost") or 0) * int(item["qty"]) if prod else 0.0
            total_est_cost = money(cents(total_est_cost) + cents(item_cost))
            cur = product_stats.setdefault(
                pid,
                {
                    "product_id": pid,
                    "sku": item.get("sku"),
                    "name": item.get("name"),
                    "qty": 0,
                    "revenue": 0.0,
                },
            )
            cur["qty"] += int(item["qty"])
            cur["revenue"] = money(cents(cur["revenue"]) + cents(item["unit_price"]) * int(item["qty"]))

    top_products = sorted(product_stats.values(), key=lambda x: x["revenue"], reverse=True)[:8]

    active = _active_sales()
    aging = {"bucket_1_15": 0.0, "bucket_16_30": 0.0, "bucket_31_plus": 0.0}
    now_dt = datetime.strptime(now_day, "%Y-%m-%d")
    for s in active:
        if s.get("overdue", 0) <= 0:
            continue
        oldest = next((inst for inst in s.get("installments", []) if inst["due_date"] < now_day), None)
        days_late = (
            max(1, (now_dt - datetime.strptime(oldest["due_date"], "%Y-%m-%d")).days)
            if oldest
            else 1
        )
        if days_late <= 15:
            aging["bucket_1_15"] = money(cents(aging["bucket_1_15"]) + cents(s["overdue"]))
        elif days_late <= 30:
            aging["bucket_16_30"] = money(cents(aging["bucket_16_30"]) + cents(s["overdue"]))
        else:
            aging["bucket_31_plus"] = money(cents(aging["bucket_31_plus"]) + cents(s["overdue"]))

    gross_profit = money(cents(total_revenue) - cents(total_est_cost))
    margin_pct = round((gross_profit / total_revenue) * 100, 1) if total_revenue > 0 else 0.0

    comm_map: dict[int, dict[str, Any]] = {}
    for s in sales:
        sid = int(s.get("seller_id") or 0)
        u_rec = users_by_id.get(sid, {})
        row = comm_map.setdefault(
            sid,
            {
                "seller_id": sid,
                "seller_name": u_rec.get("name") or s.get("seller") or f"Usuario #{sid}",
                "role": u_rec.get("role") or "vendedor",
                "commission_pct": float(u_rec.get("commission_pct") or 0),
                "sales_count": 0,
                "cash_total": 0.0,
                "credit_total": 0.0,
                "apartado_total": 0.0,
                "total_sold": 0.0,
                "commission_total": 0.0,
            },
        )
        row["sales_count"] += 1
        s_total = float(s.get("total") or 0)
        row["total_sold"] = money(cents(row["total_sold"]) + cents(s_total))
        if s.get("type") == "contado":
            row["cash_total"] = money(cents(row["cash_total"]) + cents(s_total))
        elif s.get("type") == "apartado":
            row["apartado_total"] = money(cents(row["apartado_total"]) + cents(s_total))
        else:
            row["credit_total"] = money(cents(row["credit_total"]) + cents(s_total))
        row["commission_total"] = money(cents(row["commission_total"]) + cents(s.get("commission") or 0))
    commissions_by_seller = sorted(comm_map.values(), key=lambda r: r["total_sold"], reverse=True)

    return {
        "daily_sales": daily_sales,
        "top_products": top_products,
        "aging": aging,
        "commissions_by_seller": commissions_by_seller,
        "margin": {
            "revenue": total_revenue,
            "estimated_cost": total_est_cost,
            "gross_profit": gross_profit,
            "margin_pct": margin_pct,
        },
        "stock_summary": {
            "total_skus": len(products),
            "total_units": sum(int(p.get("stock") or 0) for p in products),
            "low_stock_count": len([p for p in products if int(p.get("stock") or 0) < int(p.get("min_stock") or 0)]),
            "out_of_stock_count": len([p for p in products if int(p.get("stock") or 0) <= 0]),
        },
    }


@router.get("/audit-logs")
def list_audit_logs(limit: int = 200, user: dict[str, Any] = Depends(require_roles())):
    safe_limit = max(1, min(500, int(limit or 200)))
    return find("audit_logs", {}, sort=[("_id", -1)], limit=safe_limit)


@router.post("/public/leads")
async def create_public_lead(request: Request):
    b = await read_json_dict(request)
    name = text(b.get("name"), "nombre")
    contact = text(b.get("contact"), "contacto")
    doc = insert(
        "leads",
        {
            "name": name,
            "business": opt(b.get("business")),
            "contact": contact,
            "plan_id": opt(b.get("plan_id")) or "anual",
            "computers_count": int(num(b.get("computers_count") or 1, "computadoras", min_val=1, integer=True)),
            "mobile_uses": int(num(b.get("mobile_uses") or 1, "dispositivos móviles", min_val=1, integer=True)),
            "include_implementation": b.get("include_implementation", True) is not False,
            "device_code": opt(b.get("device_code")),
            "estimated_total": float(b.get("estimated_total") or 0),
            "status": "nuevo",
            "notes": "",
            "day": today(),
            "created_at": datetime.now(timezone.utc),
        },
    )
    return {"ok": True, "id": doc["id"]}


@router.get("/leads")
def list_leads(user: dict[str, Any] = Depends(require_roles("vendedor"))):
    return find("leads", {}, sort=[("_id", -1)], limit=200)


@router.patch("/leads/{lead_id}")
async def update_lead(
    lead_id: int,
    request: Request,
    user: dict[str, Any] = Depends(require_roles("vendedor")),
):
    b = await read_json_dict(request)
    existing = by_id("leads", lead_id)
    if not existing:
        fail("Prospecto no encontrado", 404)
    upd: dict[str, Any] = {"updated_at": datetime.now(timezone.utc), "updated_by": user["name"]}
    if "status" in b:
        upd["status"] = one_of(b.get("status"), ["nuevo", "contactado", "convertido", "descartado"], "estado")
    if "notes" in b:
        upd["notes"] = opt(b.get("notes")) or ""
    col("leads").update_one({"_id": int(lead_id)}, {"$set": upd})
    return by_id("leads", lead_id)
