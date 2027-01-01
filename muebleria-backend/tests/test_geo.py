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

