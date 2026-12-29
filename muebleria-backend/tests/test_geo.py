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
