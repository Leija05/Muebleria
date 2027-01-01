from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

from pymongo.client_session import ClientSession

from .db import by_id, col, find, insert, out, tx
from .util import fail

SESSION_TTL_HOURS = 12


def assert_active_tutorial_session(
    session_id: Any,
    user_id: int,
    db_session: ClientSession | None = None,
) -> dict[str, Any] | None:
    if not session_id:
        return None
    record = out(col("tutorial_sessions").find_one({"_id": str(session_id)}, session=db_session))
    now = datetime.now(timezone.utc)
    expires_at = record.get("expires_at") if record else None
    if expires_at and expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if (
        not record
        or int(record["user_id"]) != int(user_id)
        or record.get("status") != "active"
        or (expires_at is not None and expires_at <= now)
    ):
        fail("La sesión de capacitación ya no está activa. Reinicia la guía.")
    return record


def start_tutorial_session(user_id: int) -> dict[str, Any]:
    previous = find("tutorial_sessions", {"user_id": int(user_id), "status": "active"})
    for old in previous:
        cleanup_tutorial_session(old["id"], user_id)

    sid = str(uuid.uuid4())
    now = datetime.now(timezone.utc)
    expires_at = now + timedelta(hours=SESSION_TTL_HOURS)

    def _run(db_session: ClientSession | None) -> dict[str, Any]:
        products = find("products", {"active": True, "stock": {"$gt": 0}}, sort=[("name", 1)], limit=1, session=db_session)
        product = products[0] if products else None
        if not product:
            product = insert(
                "products",
                {
                    "sku": f"PRAC-{sid[:4].upper()}",
                    "name": f"Sofá de Práctica ({sid[:4].upper()})",
                    "category": "sala",
                    "cost": 4200,
                    "price_cash": 8500,
                    "price_credit": 9800,
                    "stock": 5,
                    "min_stock": 1,
                    "shape_3d": "sofa",
                    "width_cm": 210,
                    "height_cm": 85,
                    "depth_cm": 92,
                    "color_hex": "#b4532a",
                    "active": True,
                    "tutorial_session_id": sid,
                    "created_at": now,
                },
                session=db_session,
            )
            insert(
                "movements",
                {
                    "product_id": product["id"],
                    "type": "entrada",
                    "qty": 5,
                    "reason": "Stock inicial de práctica (guía)",
                    "user_id": int(user_id),
                    "tutorial_session_id": sid,
                    "created_at": now,
                },
                session=db_session,
            )

        customer = insert(
            "customers",
            {
                "name": f"Cliente de Prueba ({sid[:6].upper()})",
                "phone": f"867000{sid[:4]}",
                "address": "Domicilio de práctica #100",
                "neighborhood": "Zona Centro",
                "city": "Nuevo Laredo",
                "references_text": "Registro temporal de capacitación",
                "id_checked": True,
                "credit_approved": True,
                "credit_limit": 1000000,
                "tutorial_session_id": sid,
                "created_at": now,
            },
            session=db_session,
        )
        supplier = insert(
            "suppliers",
            {
                "name": f"Proveedor de Práctica ({sid[:4].upper()})",
                "phone": "8671110000",
                "contact": "Asesor de Capacitación",
                "credit_days": 30,
                "category": "Salas y recámaras",
                "tutorial_session_id": sid,
                "created_at": now,
            },
            session=db_session,
        )
        col("tutorial_sessions").insert_one(
            {
                "_id": sid,
                "user_id": int(user_id),
                "customer_id": customer["id"],
                "supplier_id": supplier["id"],
                "product_id": product["id"],
                "status": "active",
                "created_at": now,
                "expires_at": expires_at,
            },
            session=db_session,
        )
        return {
            "id": sid,
            "customer_id": customer["id"],
            "customer_name": customer["name"],
            "supplier_id": supplier["id"],
            "supplier_name": supplier["name"],
            "product_id": product["id"],
            "product_name": product["name"],
            "expires_at": expires_at.isoformat(),
        }

    return tx(_run)


def cleanup_tutorial_session(session_id: Any, user_id: int) -> dict[str, Any]:
    if not session_id:
        active_rows = find("tutorial_sessions", {"user_id": int(user_id), "status": "active"})
        if not active_rows:
            return {"ok": True, "cleaned": False, "cleaned_count": 0}
        cleaned_count = 0
        for row in active_rows:
            res = cleanup_tutorial_session(row["id"], user_id)
            if res.get("cleaned"):
                cleaned_count += 1
        return {"ok": True, "cleaned": cleaned_count > 0, "cleaned_count": cleaned_count}
    sid = str(session_id)

    def _run(db_session: ClientSession | None) -> dict[str, Any]:
        record = out(col("tutorial_sessions").find_one({"_id": sid}, session=db_session))
        if not record:
            return {"ok": True, "cleaned": False}
        if int(record["user_id"]) != int(user_id):
            fail("La sesión de capacitación pertenece a otro usuario", 403)

        sales = find("sales", {"tutorial_session_id": sid}, session=db_session)
        sale_ids = [s["id"] for s in sales]
        deliveries = (
            find("deliveries", {"sale_id": {"$in": sale_ids}}, session=db_session)
            if sale_ids
            else []
        )
        delivery_ids = [d["id"] for d in deliveries]

        # Revert exact stock movements linked to this tutorial session
        movements = find("movements", {"tutorial_session_id": sid}, session=db_session)
        deltas: dict[int, int] = {}
        for m in movements:
            pid = int(m["product_id"])
            deltas[pid] = deltas.get(pid, 0) + int(m.get("qty") or 0)

        for product_id, delta in deltas.items():
            if not delta:
                continue
            product = by_id("products", product_id, session=db_session)
            if not product:
                continue
            next_stock = int(product.get("stock") or 0) - delta
            if next_stock < 0:
                next_stock = 0
                col("products").update_one(
                    {"_id": product_id}, {"$set": {"stock": 0}}, session=db_session
                )
            else:
                col("products").update_one(
                    {"_id": product_id}, {"$inc": {"stock": -delta}}, session=db_session
                )

        if sale_ids:
            col("payments").delete_many({"sale_id": {"$in": sale_ids}}, session=db_session)
            col("deliveries").delete_many({"sale_id": {"$in": sale_ids}}, session=db_session)
            col("warranties").delete_many({"folio": {"$in": sale_ids}}, session=db_session)

        col("deliveries").delete_many({"tutorial_session_id": sid}, session=db_session)
        col("payments").delete_many({"tutorial_session_id": sid}, session=db_session)
        col("warranties").delete_many({"tutorial_session_id": sid}, session=db_session)
        col("sales").delete_many({"tutorial_session_id": sid}, session=db_session)
        col("quotes").delete_many({"tutorial_session_id": sid}, session=db_session)
        col("purchases").delete_many({"tutorial_session_id": sid}, session=db_session)
        col("expenses").delete_many({"tutorial_session_id": sid}, session=db_session)
        col("movements").delete_many({"tutorial_session_id": sid}, session=db_session)
        col("products").delete_many({"tutorial_session_id": sid}, session=db_session)

        notif_or: list[dict[str, Any]] = [{"data.tutorial_session_id": sid}]
        if sale_ids:
            notif_or.append({"data.sale_id": {"$in": sale_ids}})
        if delivery_ids:
            notif_or.append({"data.delivery_id": {"$in": delivery_ids}})
        col("notifications").delete_many({"$or": notif_or}, session=db_session)

        col("suppliers").delete_many({"tutorial_session_id": sid}, session=db_session)
        col("customers").delete_many({"tutorial_session_id": sid}, session=db_session)
        col("tutorial_sessions").delete_one({"_id": sid}, session=db_session)
        return {"ok": True, "cleaned": True}

    return tx(_run)


def cleanup_expired_tutorial_sessions() -> None:
    expired = find(
        "tutorial_sessions",
        {"status": "active", "expires_at": {"$lte": datetime.now(timezone.utc)}},
    )
    for sess in expired:
        try:
            cleanup_tutorial_session(sess["id"], sess["user_id"])
        except Exception as exc:
            print(f"[tutorial] No se pudo limpiar la sesión {sess.get('id')}: {exc}")
