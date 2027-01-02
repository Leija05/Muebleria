from __future__ import annotations

from app.routes.geo import geocode_address, parse_coords


def test_parse_coords():
    assert parse_coords({"lat": 27.5, "lng": -99.5}) == {"lat": 27.5, "lng": -99.5}
    assert parse_coords("27.5, -99.5") == {"lat": 27.5, "lng": -99.5}
    assert parse_coords({"lat": 95, "lng": 0}) is None
    assert parse_coords("invalida") is None
    assert parse_coords(None) is None


def test_geocode_address(monkeypatch):
    def fake_fetch(url: str, timeout_s: float = 8.0):
        assert "photon.komoot.io/api" in url
        return {
            "features": [
                {
                    "geometry": {"coordinates": [-99.5, 27.5]},
                    "properties": {"name": "Calle Central", "city": "Nuevo Laredo"},
                }
            ]
        }

    monkeypatch.setattr("app.routes.geo._fetch_json", fake_fetch)
    point = geocode_address("Calle Central, Nuevo Laredo, test photon")
    assert point is not None
    assert point["lat"] == 27.5
    assert point["lng"] == -99.5


def test_geocode_falls_back_to_nominatim_without_caching_none(monkeypatch):
    from app.routes import geo as geo_mod

    geo_mod._geocode_cache.clear()
    calls: list[str] = []

    def fake_fetch(url: str, timeout_s: float = 8.0):
        calls.append(url)
        if "photon.komoot.io" in url:
            return {"features": []}
        if "nominatim.openstreetmap.org" in url:
            return [{"lat": "27.4925", "lon": "-99.5082", "display_name": "Av. Guerrero 405, Juárez, Nuevo Laredo"}]
        return None

    monkeypatch.setattr("app.routes.geo._fetch_json", fake_fetch)
    hit = geocode_address("Av. Guerrero #405, Juárez, Nuevo Laredo")
    assert hit is not None
    assert hit["lat"] == 27.4925
    assert hit["lng"] == -99.5082
    assert any("nominatim.openstreetmap.org" in c for c in calls)

    # Si ambos fallan temporalmente, NO debe cachear None permanentemente
    def failing_fetch(url: str, timeout_s: float = 8.0):
        return {"features": []} if "photon" in url else []

    monkeypatch.setattr("app.routes.geo._fetch_json", failing_fetch)
    assert geocode_address("Domicilio Temporal Falla") is None
    assert not any("domicilio temporal falla" in k for k in geo_mod._geocode_cache)


def test_road_distance_matrix_no_cache_on_error_and_safe_duration(monkeypatch):
    from app.routes import geo as geo_mod

    geo_mod._matrix_cache.clear()
    pts = [{"lat": 27.50, "lng": -99.50}, {"lat": 27.51, "lng": -99.51}]

    def failing_osrm(url: str, timeout_s: float = 8.0):
        raise RuntimeError("OSRM caído")

    monkeypatch.setattr("app.routes.geo._fetch_json", failing_osrm)
    assert geo_mod.road_distance_matrix(pts) is None
    assert len(geo_mod._matrix_cache) == 0

    def missing_durations_osrm(url: str, timeout_s: float = 8.0):
        return {"distances": [[0, 3000], [3000, 0]]}

    monkeypatch.setattr("app.routes.geo._fetch_json", missing_durations_osrm)
    mat = geo_mod.road_distance_matrix(pts)
    assert mat is not None
    assert mat["distance_km"][0][1] == 3.0
    # 3 km at ~30 km/h should be ~6 minutes, NOT 3000 / 60 = 50 minutes
    assert mat["duration_min"][0][1] <= 10.0


def test_photon_does_not_send_unsupported_lang_es(monkeypatch):
    from app.routes import geo as geo_mod

    geo_mod._geocode_cache.clear()
    seen_urls: list[str] = []

    def fake_fetch(url: str, timeout_s: float = 8.0):
        seen_urls.append(url)
        return {
            "features": [
                {
                    "geometry": {"coordinates": [-99.5191, 27.48149]},
                    "properties": {"name": "Av. Niños Héroes", "city": "Nuevo Laredo"},
                }
            ]
        }

    monkeypatch.setattr("app.routes.geo._fetch_json", fake_fetch)
    hit = geocode_address("Av. Niños Héroes 2021, Nuevo Laredo, Tamps")
    assert hit is not None
    assert seen_urls and "lang=es" not in seen_urls[0]


