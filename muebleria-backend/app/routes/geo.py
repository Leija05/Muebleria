from __future__ import annotations

import math
import os
import re
import threading
from collections import OrderedDict
from typing import Any
from urllib.parse import urlencode

import httpx
from fastapi import APIRouter, Depends, Query

from ..util import get_current_user

router = APIRouter()

_cache_lock = threading.Lock()
_geocode_cache: OrderedDict[str, Any] = OrderedDict()
_reverse_cache: OrderedDict[str, Any] = OrderedDict()
_route_cache: OrderedDict[str, Any] = OrderedDict()
_matrix_cache: OrderedDict[str, Any] = OrderedDict()
CACHE_LIMIT = 300
UA = "NovaFurniture/1.0 (gestion de entregas)"


def _remember(cache: OrderedDict[str, Any], key: str, value: Any) -> Any:
    with _cache_lock:
        if len(cache) >= CACHE_LIMIT:
            cache.popitem(last=False)
        cache[key] = value
    return value


def _cached(cache: OrderedDict[str, Any], key: str) -> tuple[bool, Any]:
    with _cache_lock:
        if key in cache:
            cache.move_to_end(key)
            return True, cache[key]
    return False, None


def parse_coords(value: Any) -> dict[str, float] | None:
    if isinstance(value, str):
        parts = [p.strip() for p in value.split(",")]
        if len(parts) >= 2:
            try:
                lat = float(parts[0])
                lng = float(parts[1])
            except ValueError:
                return None
            if math.isfinite(lat) and math.isfinite(lng) and -90 <= lat <= 90 and -180 <= lng <= 180:
                return {"lat": lat, "lng": lng}
        return None
    if isinstance(value, dict):
        try:
            raw_lat = value.get("lat")
            raw_lng = value.get("lng") if value.get("lng") is not None else value.get("lon")
            if raw_lat is None or raw_lng is None:
                return None
            lat = float(raw_lat)
            lng = float(raw_lng)
        except (TypeError, ValueError):
            return None
        if math.isfinite(lat) and math.isfinite(lng) and -90 <= lat <= 90 and -180 <= lng <= 180:
            return {"lat": lat, "lng": lng}
    return None


def _fetch_json(url: str, timeout_s: float = 8.0) -> Any:
    with httpx.Client(timeout=timeout_s, headers={"User-Agent": UA, "Accept": "application/json"}) as client:
        res = client.get(url)
        res.raise_for_status()
        return res.json()


def _query_photon(query: str, near: dict[str, float] | None = None) -> dict[str, Any] | None:
    base = os.getenv("GEOCODER_URL", "https://photon.komoot.io/api/").strip()
    if not base.endswith("/"):
        base += "/"
    params: dict[str, str] = {"q": query, "limit": "1", "lang": "es"}
    if near:
        params["lat"] = str(near["lat"])
        params["lon"] = str(near["lng"])
    data = _fetch_json(f"{base}?{urlencode(params)}", 6.0)
    features = data.get("features") if isinstance(data, dict) else None
    first = features[0] if isinstance(features, list) and features else None
    coords = (first or {}).get("geometry", {}).get("coordinates") or []
    if len(coords) < 2:
        return None
    lat = float(coords[1])
    lng = float(coords[0])
    if not (math.isfinite(lat) and math.isfinite(lng) and -90 <= lat <= 90 and -180 <= lng <= 180):
        return None
    props = (first or {}).get("properties") or {}
    display_name = ", ".join(
        str(x)
        for x in [
            props.get("name"),
            props.get("street"),
            props.get("housenumber"),
            props.get("city") or props.get("locality"),
            props.get("state"),
            props.get("country"),
        ]
        if x
    )
    return {
        "lat": round(lat, 6),
        "lng": round(lng, 6),
        "display_name": (display_name or query)[:200],
    }


def _query_nominatim(query: str) -> dict[str, Any] | None:
    base = os.getenv("NOMINATIM_URL", "https://nominatim.openstreetmap.org/search").strip()
    params: dict[str, str] = {"q": query, "format": "jsonv2", "limit": "1", "countrycodes": "mx"}
    data = _fetch_json(f"{base}?{urlencode(params)}", 6.0)
    if not isinstance(data, list) or not data:
        return None
    first = data[0] if isinstance(data[0], dict) else None
    if not first:
        return None
    lat = float(first.get("lat"))
    lng = float(first.get("lon"))
    if not (math.isfinite(lat) and math.isfinite(lng) and -90 <= lat <= 90 and -180 <= lng <= 180):
        return None
    return {
        "lat": round(lat, 6),
        "lng": round(lng, 6),
        "display_name": str(first.get("display_name") or query)[:200],
    }


def geocode_address(address: str, near: dict[str, float] | None = None) -> dict[str, Any] | None:
    clean = str(address or "").strip()[:240]
    if len(clean) < 5:
        return None
    near_key = f"{near['lat']:.2f},{near['lng']:.2f}" if near else ""
    key = f"{clean.lower()}|{near_key}"
    hit_cached, hit_val = _cached(_geocode_cache, key)
    if hit_cached:
        return hit_val

    try:
        no_hash = re.sub(r"\s+", " ", re.sub(r"#\s*", " ", clean)).strip()
        no_hash = re.sub(r"\b(?:Av\.?|Avenida|Blvd\.?|Calle|C\.|Col\.?|Colonia)\b", "", no_hash, flags=re.IGNORECASE)
        no_hash = re.sub(r"\s*,\s*", ", ", re.sub(r"\s+", " ", no_hash)).strip(" ,")
        parts = [p.strip() for p in clean.split(",") if p.strip()]
        # También intenta calle sin número + ciudad (útil cuando el número exacto no existe en OSM)
        street_without_num = re.sub(r"#?\s*\d+[A-Za-z\-]*", "", parts[0]).strip() if parts else ""
        city_part = parts[-1] if len(parts) >= 2 else ""
        street_city = f"{street_without_num}, {city_part}".strip(" ,") if street_without_num and city_part else ""

        variants = [
            v
            for v in dict.fromkeys([clean, no_hash, f"{clean}, México", street_city, f"{street_city}, México" if street_city else ""])
            if len(v) >= 5
        ]
        for query in variants:
            hit = _query_photon(query, near=near)
            if hit:
                return _remember(_geocode_cache, key, hit)
        for query in variants[:3]:
            hit = _query_nominatim(query)
            if hit:
                return _remember(_geocode_cache, key, hit)
        return None
    except Exception:
        return None


def reverse_geocode(point: dict[str, float]) -> str | None:
    key = f"{point['lat']:.5f},{point['lng']:.5f}"
    hit_cached, hit_val = _cached(_reverse_cache, key)
    if hit_cached:
        return hit_val
    try:
        base = os.getenv("GEOCODER_URL", "https://photon.komoot.io/api/").strip()
        base = base.replace("/api/", "/reverse").replace("/api", "/reverse")
        if not base.endswith("/reverse"):
            base = base.rstrip("/") + "/reverse"
        params = {"lat": str(point["lat"]), "lon": str(point["lng"]), "lang": "es", "limit": "1"}
        data = _fetch_json(f"{base}?{urlencode(params)}", 5.0)
        features = data.get("features") if isinstance(data, dict) else None
        first = features[0] if isinstance(features, list) and features else None
        props = (first or {}).get("properties") or {}
        label = ", ".join(
            str(x)
            for x in [
                props.get("name") or props.get("street"),
                props.get("housenumber"),
                props.get("city") or props.get("locality"),
                props.get("state"),
            ]
            if x
        )
        return _remember(_reverse_cache, key, label[:200] or None)
    except Exception:
        return None


def road_distance_matrix(points: list[dict[str, float]]) -> dict[str, Any] | None:
    """Distancias y duraciones reales por carretera (OSRM table) para optimizar rutas."""
    if len(points) < 2:
        return None
    key = "|".join(f"{p['lat']:.4f},{p['lng']:.4f}" for p in points)
    hit_cached, hit_val = _cached(_matrix_cache, key)
    if hit_cached:
        return hit_val
    try:
        coords = ";".join(f"{p['lng']},{p['lat']}" for p in points)
        url = f"https://router.project-osrm.org/table/v1/driving/{coords}?annotations=distance,duration"
        data = _fetch_json(url, 8.0)
        distances = data.get("distances") if isinstance(data, dict) else None
        durations = data.get("durations") if isinstance(data, dict) else None
        if not isinstance(distances, list) or len(distances) != len(points):
            return None
        if not isinstance(durations, list) or len(durations) != len(points):
            # Si OSRM omite duraciones, estimar tiempo a velocidad urbana (~30 km/h = 8.33 m/s)
            durations = [[(float(v) / 8.33) if v is not None else None for v in row] for row in distances]
        return _remember(
            _matrix_cache,
            key,
            {
                "distance_km": [[round(float(v) / 1000.0, 3) if v is not None else None for v in row] for row in distances],
                "duration_min": [[round(float(v) / 60.0, 2) if v is not None else None for v in row] for row in durations],
                "provider": "osrm_table",
            },
        )
    except Exception:
        return None


def _haversine_meters(a: dict[str, float], b: dict[str, float]) -> float:
    rad = math.pi / 180.0
    d_lat = (b["lat"] - a["lat"]) * rad
    d_lng = (b["lng"] - a["lng"]) * rad
    x = math.sin(d_lat / 2) ** 2 + math.cos(a["lat"] * rad) * math.cos(b["lat"] * rad) * math.sin(d_lng / 2) ** 2
    return 6371000.0 * 2.0 * math.atan2(math.sqrt(x), math.sqrt(1.0 - x))


def shortest_route(frm: dict[str, float], to: dict[str, float]) -> dict[str, Any]:
    distance_m = round(_haversine_meters(frm, to))
    fallback = {
        "distance_m": distance_m,
        "duration_s": round(distance_m / 11.0),
        "coordinates": [[frm["lat"], frm["lng"]], [to["lat"], to["lng"]]],
        "provider": "directa",
    }
    key = f"{frm['lat']:.5f},{frm['lng']:.5f}>{to['lat']:.5f},{to['lng']:.5f}"
    hit_cached, hit_val = _cached(_route_cache, key)
    if hit_cached:
        return hit_val
    try:
        url = (
            f"https://router.project-osrm.org/route/v1/driving/"
            f"{frm['lng']},{frm['lat']};{to['lng']},{to['lat']}?overview=full&geometries=geojson&alternatives=3"
        )
        data = _fetch_json(url, 9.0)
        routes = data.get("routes") if isinstance(data, dict) else []
        if not routes:
            return _remember(_route_cache, key, fallback)
        best = min(routes, key=lambda r: float(r.get("distance", float("inf"))))
        coords = best.get("geometry", {}).get("coordinates")
        if not isinstance(coords, list) or len(coords) < 2:
            return _remember(_route_cache, key, fallback)
        return _remember(
            _route_cache,
            key,
            {
                "distance_m": round(float(best["distance"])),
                "duration_s": round(float(best["duration"])),
                "coordinates": [[c[1], c[0]] for c in coords],
                "provider": "osrm_shortest",
            },
        )
    except Exception:
        return fallback


@router.get("/geo/geocode")
def geo_geocode(address: str = "", near: str | None = None, user: dict[str, Any] = Depends(get_current_user)):
    near_coords = parse_coords(near) if near else None
    found = geocode_address(address, near_coords)
    return found or {"lat": None, "lng": None, "display_name": "", "error": "No se encontró la dirección"}


@router.get("/geo/route")
def geo_route(
    frm: str | None = Query(default=None, alias="from"),
    to: str | None = Query(default=None),
    user: dict[str, Any] = Depends(get_current_user),
):
    from_coords = parse_coords(frm)
    to_coords = parse_coords(to)
    if not from_coords or not to_coords:
        return {"error": "Coordenadas de origen o destino no válidas", "coordinates": []}
    return shortest_route(from_coords, to_coords)
