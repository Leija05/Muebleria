from __future__ import annotations

from app.routes.ai import normalize_spec


def test_bedroom_suite_with_towers_and_foot_bench():
    raw = {
        "shape_3d": "cama-matrimonial",
        "category": "recamara",
        "name": "Recámara Suite con Burós y Banca Piecera",
        "width_cm": 285,
        "height_cm": 185,
        "depth_cm": 255,
        "color_hex": "#cfc5b8",
        "material": "mixto",
        "style": {"upholsteryStyle": "geometric", "legStyle": "block"},
        "visual_features": {
            "frame_color_hex": "#cfc5b8",
            "wood_color_hex": "#6b4730",
            "bedspread_color_hex": "#2d4d34",
            "bedspread_covers_mattress": True,
            "accent_color_hex": "#8bc48a",
            "pillow_count": 2,
            "pillow_colors_hex": ["#8bc48a", "#8bc48a"],
            "headboard_pattern": "geometric",
            "side_nightstands": {
                "present": True,
                "count": 2,
                "has_tall_panels": True,
                "panel_color_hex": "#6b4730",
                "has_sconces": True,
                "drawer_count": 3,
                "total_height_ratio": 0.98,
            },
            "foot_bench": {
                "present": True,
                "top_color_hex": "#d6ccbe",
                "frame_color_hex": "#6b4730",
                "style": "channel",
                "depth_cm": 46,
                "height_cm": 45,
            },
        },
        "detected_items": [
            {
                "name": "Cabecera y Base con Burós Integrados",
                "shape_3d": "cama-matrimonial",
                "category": "recamara",
                "width_cm": 285,
                "height_cm": 185,
                "depth_cm": 205,
                "color_hex": "#cfc5b8",
                "material": "mixto",
                "visual_features": {
                    "frame_color_hex": "#cfc5b8",
                    "wood_color_hex": "#6b4730",
                    "bedspread_color_hex": "#2d4d34",
                    "bedspread_covers_mattress": True,
                    "side_nightstands": {"present": True, "drawer_count": 3},
                },
            },
            {
                "name": "Banca Baúl Piecera Tapizada",
                "shape_3d": "ottomano",
                "category": "recamara",
                "width_cm": 140,
                "height_cm": 46,
                "depth_cm": 45,
                "color_hex": "#d6ccbe",
                "material": "mixto",
            },
            {
                "name": "Cómoda Lateral Nogal 5 Cajones",
                "shape_3d": "comoda",
                "category": "recamara",
                "width_cm": 100,
                "height_cm": 122,
                "depth_cm": 48,
                "color_hex": "#6b4730",
                "material": "madera",
                "visual_features": {"drawer_count": 5},
            },
        ],
    }

    spec = normalize_spec(raw)
    labels = [p["label"] for p in spec["parts"]]
    assert any("Buró izq" in lbl for lbl in labels)
    assert any("Buró der" in lbl for lbl in labels)
    assert any("baúl piecero" in lbl.lower() or "tapa tapizada baúl" in lbl.lower() for lbl in labels)
    assert any("Colcha superior" in lbl for lbl in labels)
    assert any(p["color_hex"] == "#2d4d34" for p in spec["parts"])
    assert len(spec["detected_items"]) == 3
    assert spec["model"]
    assert spec["detected_items"][1]["shape_3d"] == "ottomano"
    assert spec["detected_items"][2]["shape_3d"] == "comoda"
    assert len(spec["detected_items"][2]["parts"]) >= 6


def test_multi_item_living_room_scene_has_models_dimensions_and_curved_round_parts():
    raw = {
        "shape_3d": "sofa",
        "category": "sala",
        "name": "Sofá Curvo Bouclé 3 Plazas",
        "model": "Venecia Curvo",
        "width_cm": 230,
        "height_cm": 82,
        "depth_cm": 96,
        "color_hex": "#dfd8ce",
        "material": "tela",
        "visual_features": {"is_curved": True, "cushion_count": 3, "pillow_count": 2},
        "detected_items": [
            {
                "name": "Sofá Curvo Bouclé 3 Plazas",
                "model": "Venecia Curvo",
                "shape_3d": "sofa",
                "category": "sala",
                "width_cm": 230,
                "height_cm": 82,
                "depth_cm": 96,
                "color_hex": "#dfd8ce",
                "material": "tela",
                "visual_features": {"is_curved": True, "cushion_count": 3},
            },
            {
                "name": "Mesa de Centro Redonda Roble",
                "shape_3d": "mesa-centro",
                "category": "sala",
                "width_cm": 95,
                "height_cm": 40,
                "depth_cm": 95,
                "color_hex": "#7b5336",
                "material": "madera",
                "visual_features": {"table_shape": "round"},
            },
        ],
    }

    spec = normalize_spec(raw)
    assert spec["model"] == "Venecia Curvo"
    assert any("Corona cojín" in p["label"] or "Rodillo brazo" in p["label"] for p in spec["parts"])
    assert len(spec["detected_items"]) == 2
    mesa = spec["detected_items"][1]
    assert mesa["model"]
    assert mesa["width_cm"] == 95 and mesa["height_cm"] == 40
    assert len(mesa["parts"]) >= 4
