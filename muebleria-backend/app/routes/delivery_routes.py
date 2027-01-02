from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, Request

from ..db import by_id, col, find, insert, lookup, out
from ..storage import offload_media
from .geo import _haversine_meters, geocode_address, parse_coords, road_distance_matrix
from .settings import DEFAULT_BRANCH_COORDS, branch_location
from ..util import fail, get_current_user, num, require_roles

router = APIRouter()

AVG_SPEED_KMH = 30.0
ROAD_FACTOR = 1.35
STOP_SERVICE_MIN = 10.0


def distance_km(a: dict[str, float], b: dict[str, float]) -> float:
    return round((_haversine_meters(a, b) / 1000.0) * ROAD_FACTOR, 2)


def travel_minutes(a: dict[str, float], b: dict[str, float]) -> float:
    return round((distance_km(a, b) / AVG_SPEED_KMH) * 60.0 + STOP_SERVICE_MIN, 1)


def _step_cost(a: dict[str, float], b: dict[str, float], cost_map: dict[tuple[int, int], float] | None = None,
               a_idx: int | None = None, b_idx: int | None = None) -> float:
    if cost_map is not None and a_idx is not None and b_idx is not None:
        cached = cost_map.get((a_idx, b_idx))
        if cached is not None:
            return cached
    return distance_km(a, b)


def optimize_order(branch: dict[str, float], stops: list[dict[str, Any]],
                   cost_map: dict[tuple[int, int], float] | None = None) -> list[dict[str, Any]]:
    """Nearest neighbour + 2-opt sobre distancias viales reales (o estimadas) para minimizar el recorrido."""
    if not stops:
        return []
    idx = {s["id"]: i + 1 for i, s in enumerate(stops)}
    pending = list(stops)
    ordered: list[dict[str, Any]] = []
    current = branch
    current_idx = 0
    while pending:
        nearest = min(
            pending,
            key=lambda s: _step_cost(current, {"lat": s["lat"], "lng": s["lng"]}, cost_map, current_idx, idx[s["id"]]),
        )
        ordered.append(nearest)
        pending.remove(nearest)
        current = {"lat": nearest["lat"], "lng": nearest["lng"]}
        current_idx = idx[nearest["id"]]

    def _route_cost(seq: list[dict[str, Any]]) -> float:
        prev = branch
        prev_idx = 0
        total = 0.0
        for s in seq:
            s_idx = idx[s["id"]]
            total += _step_cost(prev, {"lat": s["lat"], "lng": s["lng"]}, cost_map, prev_idx, s_idx)
            prev = {"lat": s["lat"], "lng": s["lng"]}
            prev_idx = s_idx
        return total

    improved = True
    while improved:
        improved = False
        best_cost = _route_cost(ordered)
        for i in range(len(ordered) - 1):
            for j in range(i + 1, len(ordered)):
                candidate = ordered[:i] + list(reversed(ordered[i : j + 1])) + ordered[j + 1 :]
                cost = _route_cost(candidate)
                if cost + 1e-6 < best_cost:
                    ordered = candidate
                    best_cost = cost
                    improved = True
    return ordered


def annotate_route(branch: dict[str, float], ordered: list[dict[str, Any]],
                   cost_map: dict[tuple[int, int], float] | None = None,
                   time_map: dict[tuple[int, int], float] | None = None,
                   index_map: dict[int, int] | None = None) -> tuple[list[dict[str, Any]], float, float]:
    prev = branch
    prev_idx = 0
    total_km = 0.0
    total_min = 0.0
    result: list[dict[str, Any]] = []
    for index, stop in enumerate(ordered, 1):
        point = {"lat": stop["lat"], "lng": stop["lng"]}
        s_idx = (index_map or {}).get(stop["id"], index)
        leg_km = round(_step_cost(prev, point, cost_map, prev_idx, s_idx), 2)
        leg_min = round((time_map or {}).get((prev_idx, s_idx), travel_minutes(prev, point)), 1)
        total_km += leg_km
        total_min += leg_min
        result.append(
            {
                **stop,
                "sequence": index,
                "distance_from_prev_km": leg_km,
                "distance_from_branch_km": round(_step_cost(branch, point, cost_map, 0, s_idx), 2),
                "travel_min": leg_min,
                "cumulative_min": round(total_min, 1),
            }
        )
        prev = point
        prev_idx = s_idx
    return result, round(total_km, 2), round(total_min, 1)


def split_into_trips(stops: list[dict[str, Any]], max_stops: int) -> list[list[dict[str, Any]]]:
    return [stops[i : i + max_stops] for i in range(0, len(stops), max_stops)]


@router.get("/delivery-routes")
def get_delivery_routes(
    date: str | None = None,
    ready_only: bool = False,
    max_stops: int = 5,
    user: dict[str, Any] = Depends(require_roles("repartidor", "bodega", "vendedor")),
):
    max_stops = int(num(max_stops, "entregas por vuelta", min_val=1, integer=True))
    if max_stops > 30:
        fail("Máximo 30 entregas por vuelta")
    flt: dict[str, Any] = {"status": {"$in": ["programada", "en_ruta"]}}
    if date:
        flt["scheduled_date"] = date
    if user["role"] == "repartidor":
        flt["driver_id"] = user["id"]
    rows = find("deliveries", flt, sort=[("scheduled_date", 1), ("route", 1), ("stop_order", 1)])
    sales = lookup("sales", [d.get("sale_id") for d in rows])
    customers = lookup("customers", [s.get("customer_id") for s in sales.values()])

    branch_raw = branch_location() or {}
    branch = parse_coords(branch_raw) or dict(DEFAULT_BRANCH_COORDS)
    branch_city = branch_raw.get("city") or ""

    located: list[dict[str, Any]] = []
    unlocated: list[dict[str, Any]] = []
    geocoded_count = 0
    for d in rows:
        sale = sales.get(d.get("sale_id"), {})
        customer = customers.get(sale.get("customer_id"), {})
        coords = parse_coords({"lat": d.get("lat"), "lng": d.get("lng")}) or parse_coords(
            {"lat": customer.get("lat"), "lng": customer.get("lng")}
        )
        source = "entrega" if parse_coords({"lat": d.get("lat"), "lng": d.get("lng")}) else (
            "cliente" if parse_coords({"lat": customer.get("lat"), "lng": customer.get("lng")}) else None
        )
        address = ", ".join(
            x for x in [customer.get("address"), customer.get("neighborhood"), customer.get("city")] if x
        )
        geocoded = False
        if not coords and address and geocoded_count < 20:
            found = geocode_address(f"{address}, {branch_city}" if branch_city and branch_city not in address else address, near=branch)
            if found:
                coords = {"lat": found["lat"], "lng": found["lng"]}
                source = "geocodificada"
                geocoded = True
                geocoded_count += 1
                if customer.get("id"):
                    col("customers").update_one(
                        {"_id": customer["id"]},
                        {"$set": {"lat": found["lat"], "lng": found["lng"], "location_source": "geocodificada"}},
                    )
                    customer["lat"], customer["lng"] = found["lat"], found["lng"]
        ready = bool(d.get("ready"))
        checklist_ok = bool((d.get("checklist") or {}).get("all_ok"))
        entry = {
            "id": d["id"],
            "sale_id": d["sale_id"],
            "customer": customer.get("name"),
            "address": address,
            "phone": customer.get("phone"),
            "scheduled_date": d.get("scheduled_date"),
            "status": d.get("status"),
            "driver_id": d.get("driver_id"),
            "trip_no": d.get("trip_no"),
            "ready": ready,
            "checklist_ok": checklist_ok,
            "detail": ", ".join(f"{i['qty']} x {i['name']}" for i in d.get("items", [])),
            "lat": coords["lat"] if coords else None,
            "lng": coords["lng"] if coords else None,
            "location_source": source,
            "geocoded": geocoded,
            "geocode_display": None,
        }
        if coords:
            located.append(entry)
        else:
            unlocated.append(entry)

    if ready_only:
        located = [s for s in located if s["ready"]]

    points = [branch] + [{"lat": s["lat"], "lng": s["lng"]} for s in located]
    matrix = road_distance_matrix(points) if located else None
    cost_map: dict[tuple[int, int], float] = {}
    time_map: dict[tuple[int, int], float] = {}
    distance_source = "estimada"
    if matrix:
        for i in range(len(points)):
            for j in range(len(points)):
                km = matrix["distance_km"][i][j]
                mins = matrix["duration_min"][i][j]
                if km is not None and km > 0:
                    cost_map[(i, j)] = km
                if mins is not None and mins > 0:
                    time_map[(i, j)] = round(mins + STOP_SERVICE_MIN, 1)
        if cost_map:
            distance_source = "vial_real"
    index_map = {s["id"]: i + 1 for i, s in enumerate(located)}

    for stop in located:
        idx = index_map[stop["id"]]
        stop["distance_from_branch_km"] = round(_step_cost(branch, {"lat": stop["lat"], "lng": stop["lng"]}, cost_map, 0, idx), 2)
        stop["estimated_minutes"] = round(time_map.get((0, idx), travel_minutes(branch, {"lat": stop["lat"], "lng": stop["lng"]})), 1)

    by_priority = sorted(located, key=lambda s: s["distance_from_branch_km"])
    priority_map = {s["id"]: idx for idx, s in enumerate(by_priority, 1)}
    for stop in located:
        stop["priority"] = priority_map[stop["id"]]

    ordered = optimize_order(branch, located, cost_map)
    ordered, total_km, total_min = annotate_route(branch, ordered, cost_map, time_map, index_map)

    explicit_groups: dict[int, list[dict[str, Any]]] = {}
    unassigned: list[dict[str, Any]] = []
    for s in ordered:
        raw_t = s.get("trip_no")
        if raw_t is not None and int(raw_t) >= 1:
            explicit_groups.setdefault(int(raw_t), []).append(s)
        else:
            unassigned.append(s)

    batches_with_no: list[tuple[int, list[dict[str, Any]]]] = sorted(explicit_groups.items(), key=lambda x: x[0])
    next_trip = 1
    for batch in split_into_trips(unassigned, max_stops):
        while next_trip in explicit_groups:
            next_trip += 1
        batches_with_no.append((next_trip, batch))
        next_trip += 1
    batches_with_no.sort(key=lambda x: x[0])

    trips = []
    for trip_no, batch in batches_with_no:
        batch_opt = optimize_order(branch, batch, cost_map)
        batch_stops, batch_km, batch_min = annotate_route(
            branch, [{**s, "sequence": 0} for s in batch_opt], cost_map, time_map, index_map
        )
        for s in batch_stops:
            s.pop("sequence", None)
        trips.append(
            {
                "trip_no": trip_no,
                "stops": batch_stops,
                "total_distance_km": batch_km,
                "total_minutes": batch_min,
                "ready_count": sum(1 for s in batch_stops if s["ready"]),
                "all_ready": all(s["ready"] for s in batch_stops),
                "all_checklists_ok": all(s["checklist_ok"] for s in batch_stops),
            }
        )

    return {
        "branch": {**branch, "address": branch_raw.get("address")},
        "max_stops": max_stops,
        "total_stops": len(ordered),
        "total_distance_km": total_km,
        "total_minutes": total_min,
        "distance_source": distance_source,
        "geocoded_count": geocoded_count,
        "priorities": by_priority,
        "trips": trips,
        "unlocated": unlocated,
    }


@router.post("/deliveries/assign-trip")
async def assign_delivery_trip(request: Request, user: dict[str, Any] = Depends(require_roles("bodega", "vendedor", "repartidor"))):
    b = await request.json()
    ids = b.get("delivery_ids")
    if not isinstance(ids, list) or not ids:
        fail("Selecciona al menos una entrega")
    trip_no = int(num(b.get("trip_no"), "vuelta", min_val=1, integer=True))
    cleaned = list(dict.fromkeys(int(num(i, "entrega", min_val=1, integer=True)) for i in ids))
    if user["role"] == "repartidor":
        rows = lookup("deliveries", cleaned)
        for did in cleaned:
            d = rows.get(did)
            if not d:
                fail("Entrega no encontrada", 404)
            if d.get("driver_id") != user["id"]:
                fail("Esta entrega no es tuya", 403)
    res = col("deliveries").update_many(
        {"_id": {"$in": cleaned}},
        {"$set": {"trip_no": trip_no, "route": f"Vuelta {trip_no}"}},
    )
    return {"ok": True, "trip_no": trip_no, "updated": res.matched_count}


@router.post("/deliveries/{delivery_id}/ready")
async def set_delivery_ready(
    delivery_id: int,
    request: Request,
    user: dict[str, Any] = Depends(require_roles("bodega", "vendedor", "repartidor")),
):
    b = await request.json()
    ready = b.get("ready") is not False
    delivery = by_id("deliveries", delivery_id)
    if not delivery:
        fail("Entrega no encontrada", 404)
    if user["role"] == "repartidor" and delivery.get("driver_id") != user["id"]:
        fail("Esta entrega no es tuya", 403)
    if delivery.get("status") not in ("programada", "en_ruta"):
        fail("La entrega ya está cerrada")
    col("deliveries").update_one(
        {"_id": int(delivery_id)},
        {"$set": {"ready": ready, "ready_at": datetime.now(timezone.utc) if ready else None, "ready_by": user["id"] if ready else None}},
    )
    return {"ok": True, "ready": ready}


def expected_checklist(delivery: dict[str, Any], products: dict[int, dict[str, Any]]) -> list[dict[str, Any]]:
    items: list[dict[str, Any]] = []
    for x in delivery.get("items", []):
        product = products.get(int(x["product_id"]), {})
        parts = product.get("parts") or [{"name": x["name"], "qty": 1}]
        for part in parts:
            qty = int(part.get("qty") or 1) * int(x["qty"])
            items.append(
                {
                    "key": f"{x['sale_item_id']}:{part['name']}",
                    "sale_item_id": int(x["sale_item_id"]),
                    "product_id": int(x["product_id"]),
                    "product": x["name"],
                    "part_name": part["name"],
                    "qty_expected": qty,
                    "qty_checked": 0,
                }
            )
    return items


@router.get("/deliveries/{delivery_id}/checklist")
def get_delivery_checklist(
    delivery_id: int,
    user: dict[str, Any] = Depends(require_roles("repartidor", "bodega", "vendedor")),
):
    delivery = out(col("deliveries").find_one({"_id": int(delivery_id)}))
    if not delivery:
        fail("Entrega no encontrada", 404)
    if user["role"] == "repartidor" and delivery.get("driver_id") != user["id"]:
        fail("Esta entrega no es tuya", 403)
    products = lookup("products", [i["product_id"] for i in delivery.get("items", [])])
    items = expected_checklist(delivery, products)
    saved = delivery.get("checklist") or {}
    checked_map = {i["key"]: int(i.get("qty_checked") or 0) for i in saved.get("items", [])}
    for item in items:
        item["qty_checked"] = checked_map.get(item["key"], 0)
    return {
        "delivery_id": delivery["id"],
        "sale_id": delivery["sale_id"],
        "items": items,
        "ready": bool(delivery.get("ready")),
        "confirmed": bool(saved.get("confirmed")),
        "all_ok": bool(saved.get("all_ok")),
        "confirmed_at": saved.get("confirmed_at"),
        "confirmed_by": saved.get("confirmed_by"),
        "notes": saved.get("notes"),
        "pre_load_photos": saved.get("pre_load_photos") or delivery.get("pre_load_photos") or [],
        "can_start_route": bool(delivery.get("ready") and saved.get("confirmed") and saved.get("all_ok")),
    }


@router.post("/deliveries/{delivery_id}/checklist")
async def save_delivery_checklist(
    delivery_id: int,
    request: Request,
    user: dict[str, Any] = Depends(require_roles("repartidor", "bodega", "vendedor")),
):
    b = await request.json()
    from datetime import datetime, timezone
    idem_key = str(b.get("idempotency_key") or "").strip() or None
    if idem_key:
        prev = col("idempotency_keys").find_one({"key": idem_key, "user_id": user["id"], "path": f"checklist:{delivery_id}"})
        if prev and isinstance(prev.get("result"), dict):
            return prev["result"]

    delivery = out(col("deliveries").find_one({"_id": int(delivery_id)}))
    if not delivery:
        fail("Entrega no encontrada", 404)
    if user["role"] == "repartidor" and delivery.get("driver_id") != user["id"]:
        fail("Esta entrega no es tuya", 403)
    products = lookup("products", [i["product_id"] for i in delivery.get("items", [])])
    expected = expected_checklist(delivery, products)
    by_key = {item["key"]: item for item in expected}
    raw_items = b.get("items")
    if not isinstance(raw_items, list):
        fail("Envía el conteo de piezas revisadas")

    checked: list[dict[str, Any]] = []
    for entry in raw_items:
        if not isinstance(entry, dict):
            fail("Elemento de checklist no válido")
        key = str(entry.get("key") or "")
        if key not in by_key:
            fail("Una pieza no corresponde a esta entrega")
        qty = int(num(entry.get("qty_checked", 0), "cantidad revisada", min_val=0, integer=True))
        checked.append({**by_key[key], "qty_checked": qty})

    for item in expected:
        if item["key"] not in {c["key"] for c in checked}:
            checked.append(item)

    all_ok = all(c["qty_checked"] >= c["qty_expected"] for c in checked)
    confirmed = b.get("confirmed") is True
    if confirmed and not all_ok:
        fail("Faltan muebles o piezas por confirmar; no se puede iniciar la ruta")

    raw_photos = b.get("pre_load_photos")
    pre_load_photos: list[str] = []
    if isinstance(raw_photos, list):
        for p in raw_photos[:4]:
            if isinstance(p, str) and (p.startswith("data:image/") or p.startswith("/api/media/")) and len(p) <= 2_500_000:
                saved_url = offload_media(p, kind="pre_load_photo", owner_type="delivery", owner_id=delivery_id)
                if saved_url:
                    pre_load_photos.append(saved_url)

    now = datetime.now(timezone.utc)
    checklist = {
        "items": checked,
        "all_ok": all_ok,
        "confirmed": confirmed,
        "confirmed_at": now if confirmed else None,
        "confirmed_by": user["id"] if confirmed else None,
        "confirmed_by_name": user["name"] if confirmed else None,
        "notes": b.get("notes") or None,
        "pre_load_photos": pre_load_photos,
    }
    set_fields: dict[str, Any] = {"checklist": checklist}
    if pre_load_photos:
        set_fields["pre_load_photos"] = pre_load_photos
    if confirmed and all_ok:
        set_fields["ready"] = True
        set_fields["ready_by"] = user["id"]
        set_fields["ready_at"] = now
    col("deliveries").update_one({"_id": int(delivery_id)}, {"$set": set_fields})
    res = {
        "ok": True,
        "all_ok": all_ok,
        "confirmed": confirmed,
        "can_start_route": confirmed and all_ok,
        "items": checked,
        "pre_load_photos": pre_load_photos,
    }
    if idem_key:
        insert("idempotency_keys", {"key": idem_key, "user_id": user["id"], "path": f"checklist:{delivery_id}", "result": res, "created_at": now})
    return res


BRANCH_ARRIVAL_RADIUS_M = 150.0


@router.post("/driver-location")
async def update_driver_location(
    request: Request,
    user: dict[str, Any] = Depends(require_roles("repartidor", "bodega", "vendedor")),
):
    b = await request.json()
    coords = parse_coords({"lat": b.get("lat"), "lng": b.get("lng")})
    if not coords:
        fail("Coordenadas GPS no válidas")

    branch = branch_location()
    has_branch = branch.get("lat") is not None and branch.get("lng") is not None
    dist_m = (
        round(_haversine_meters(coords, {"lat": float(branch["lat"]), "lng": float(branch["lng"])}), 1)
        if has_branch
        else None
    )
    returning = bool(b.get("returning_to_branch"))
    explicit_arrival = bool(b.get("arrived_at_branch"))
    arrived = explicit_arrival or (returning and dist_m is not None and dist_m <= BRANCH_ARRIVAL_RADIUS_M)
    now = datetime.now(timezone.utc)
    delivery_id = int(num(b["delivery_id"], "entrega", min_val=1, integer=True)) if b.get("delivery_id") is not None else None

    doc = {
        "user_id": int(user["id"]),
        "user_name": user.get("name") or "Repartidor",
        "role": user.get("role") or "repartidor",
        "lat": coords["lat"],
        "lng": coords["lng"],
        "accuracy": float(num(b["accuracy"], "precisión GPS", min_val=0)) if b.get("accuracy") is not None else None,
        "delivery_id": None if arrived else delivery_id,
        "returning_to_branch": False if arrived else returning,
        "distance_to_branch_m": dist_m,
        "tracking": not arrived,
        "arrived_at_branch": arrived,
        "stopped_reason": "Llegó a sucursal" if arrived else None,
        "stopped_at": now if arrived else None,
        "updated_at": now,
    }
    col("driver_locations").update_one(
        {"_id": int(user["id"])},
        {"$set": doc},
        upsert=True,
    )
    return {
        **doc,
        "updated_at": now.isoformat(),
        "stopped_at": now.isoformat() if arrived else None,
    }


@router.post("/driver-location/stop")
async def stop_driver_location(
    request: Request,
    user: dict[str, Any] = Depends(require_roles("repartidor", "bodega", "vendedor")),
):
    try:
        b = await request.json()
    except Exception:
        b = {}
    now = datetime.now(timezone.utc)
    reason = str(b.get("reason") or "Llegó a sucursal").strip()[:120]
    col("driver_locations").update_one(
        {"_id": int(user["id"])},
        {
            "$set": {
                "user_id": int(user["id"]),
                "user_name": user.get("name") or "Repartidor",
                "tracking": False,
                "arrived_at_branch": True,
                "returning_to_branch": False,
                "delivery_id": None,
                "stopped_reason": reason,
                "stopped_at": now,
                "updated_at": now,
            }
        },
        upsert=True,
    )
    return {"ok": True, "tracking": False, "stopped_reason": reason}


@router.get("/driver-locations")
def list_driver_locations(user: dict[str, Any] = Depends(require_roles("bodega", "vendedor", "repartidor"))):
    branch = branch_location()
    flt = {"_id": int(user["id"])} if user["role"] == "repartidor" else {}
    rows = find("driver_locations", flt, sort=[("tracking", -1), ("updated_at", -1)], limit=50)
    delivery_ids = [int(r["delivery_id"]) for r in rows if r.get("delivery_id")]
    deliveries = lookup("deliveries", delivery_ids) if delivery_ids else {}
    sales = lookup("sales", [d.get("sale_id") for d in deliveries.values() if d.get("sale_id")]) if deliveries else {}
    customers = lookup("customers", [s.get("customer_id") for s in sales.values() if s.get("customer_id")]) if sales else {}
    drivers: list[dict[str, Any]] = []
    for row in rows:
        did = row.get("delivery_id")
        d = deliveries.get(int(did)) if did else None
        sale = sales.get(d.get("sale_id"), {}) if d else {}
        cust = customers.get(sale.get("customer_id"), {}) if sale else {}
        cust_name = d.get("customer") if d else None
        if not cust_name and cust:
            cust_name = cust.get("name")
        cust_addr = d.get("address") if d else None
        if not cust_addr and cust:
            cust_addr = ", ".join(x for x in [cust.get("address"), cust.get("neighborhood"), cust.get("city")] if x) or None
        dist_m = row.get("distance_to_branch_m")
        if row.get("lat") is not None and row.get("lng") is not None and branch.get("lat") is not None and branch.get("lng") is not None:
            dist_m = round(
                _haversine_meters(
                    {"lat": float(row["lat"]), "lng": float(row["lng"])},
                    {"lat": float(branch["lat"]), "lng": float(branch["lng"])},
                ),
                1,
            )
        drivers.append(
            {
                "user_id": int(row.get("user_id") or row.get("id") or 0),
                "user_name": row.get("user_name") or "Repartidor",
                "role": row.get("role") or "repartidor",
                "lat": row.get("lat"),
                "lng": row.get("lng"),
                "accuracy": row.get("accuracy"),
                "delivery_id": int(did) if did else None,
                "delivery_customer": cust_name,
                "delivery_address": cust_addr,
                "returning_to_branch": bool(row.get("returning_to_branch")),
                "distance_to_branch_m": dist_m,
                "tracking": bool(row.get("tracking")),
                "arrived_at_branch": bool(row.get("arrived_at_branch")),
                "stopped_reason": row.get("stopped_reason"),
                "stopped_at": row.get("stopped_at"),
                "updated_at": row.get("updated_at"),
            }
        )
    return {"branch": branch, "drivers": drivers}
