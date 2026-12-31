from __future__ import annotations

import os
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

sys_path = str(Path(__file__).resolve().parent.parent)
if sys_path not in os.sys.path:
    os.sys.path.insert(0, sys_path)

from app.db import col, create_indexes, insert, out
from app.util import today

PARTS_BY_CATEGORY: dict[str, list[dict[str, Any]]] = {
    "recamara": [
        {"name": "Piecera", "qty": 1},
        {"name": "Respaldo", "qty": 1},
        {"name": "Base de cama", "qty": 1},
        {"name": "Buros", "qty": 2},
        {"name": "Vanity", "qty": 1},
        {"name": "Espejo grande", "qty": 1},
        {"name": "Cajonera", "qty": 1},
    ],
    "sala": [
        {"name": "Sofá", "qty": 1},
        {"name": "Cojines", "qty": 2},
        {"name": "Mesa de centro", "qty": 1},
        {"name": "Mesas laterales", "qty": 2},
    ],
    "sofa-cama": [
        {"name": "Sofá cama", "qty": 1},
        {"name": "Cojines", "qty": 2},
        {"name": "Funda", "qty": 1},
    ],
    "sillas-comedor": [{"name": "Silla", "qty": 1}],
}

CATALOG: list[tuple[str, str, str, int, str]] = [
    ("recamara", "Colombia", "REC-COL-01", 27500, "cama-individual"),
    ("recamara", "Porte", "REC-POR-01", 23500, "cama-individual"),
    ("recamara", "Onofre", "REC-ONO-01", 27900, "cama-individual"),
    ("recamara", "Yigan", "REC-YIG-01", 19500, "cama-individual"),
    ("recamara", "Doncella", "REC-DON-01", 20500, "cama-individual"),
    ("recamara", "Darian", "REC-DAR-01", 29500, "cama-individual"),
    ("recamara", "Tauro", "REC-TAU-01", 14900, "cama-individual"),
    ("recamara", "Texas", "REC-TEX-01", 26500, "cama-individual"),
    ("recamara", "Jasli", "REC-JAS-01", 19500, "cama-individual"),
    ("sala", "Nube", "SAL-NUB-01", 20500, "sofa"),
    ("sala", "Sienna", "SAL-SIE-01", 22000, "sofa"),
    ("sala", "Nexus", "SAL-NEX-01", 15900, "sofa"),
    ("sala", "Reclinable Negra", "SAL-REC-01", 27500, "reclinable"),
    ("sala", "España (color a elegir)", "SAL-ESP-01", 21500, "sofa"),
    ("sala", "Isabela 3-2 (color a elegir)", "SAL-ISA-01", 20500, "sofa"),
    ("sala", "Isabela 2-2 (color a elegir)", "SAL-ISA-02", 18500, "sofa"),
    ("sala", "Mariel (color a elegir)", "SAL-MAR-01", 19500, "sofa"),
    ("sillas-comedor", "Madrid", "SIL-MAD-01", 3100, "silla-comedor"),
    ("sillas-comedor", "Daniela", "SIL-DAN-01", 3500, "silla-comedor"),
    ("sillas-comedor", "Maxime", "SIL-MAX-01", 3900, "silla-comedor"),
    ("sillas-comedor", "Carly Gris entrelazada", "SIL-CAR-01", 3100, "silla-comedor"),
    ("sillas-comedor", "Gris capitoneado", "SIL-GRI-01", 3200, "silla-comedor"),
    ("sofa-cama", "Dante", "SFA-DAN-01", 12900, "sofa-cama"),
]


def main() -> dict[str, int]:
    create_indexes()
    existing = list(col("products").find({}))
    known_skus = {str(p.get("sku") or "").strip().upper() for p in existing}
    known_names = {
        (str(p.get("name") or "").strip().lower(), str(p.get("category") or "").strip().lower())
        for p in existing
    }

    now = datetime.now(timezone.utc)
    created = 0
    skipped = 0
    for category, name, sku, price, shape in CATALOG:
        key = (name.lower(), category.lower())
        if sku.upper() in known_skus or key in known_names:
            skipped += 1
            continue
        doc: dict[str, Any] = {
            "sku": sku,
            "name": name,
            "model": "Sofá cama" if category == "sofa-cama" else "Estándar",
            "color": "Color a elegir" if "color a elegir" in name.lower() else None,
            "category": category,
            "shape_3d": shape,
            "image_url": "/logo-nova.svg",
            "price_cash": price,
            "price_credit": price,
            "min_stock": 0,
            "stock": 0,
            "active": True,
            "parts": [dict(p) for p in PARTS_BY_CATEGORY.get(category, [{"name": name, "qty": 1}])],
            "created_at": now,
            "updated_at": now,
        }
        insert("products", doc)
        known_skus.add(sku.upper())
        known_names.add(key)
        created += 1

    print(
        f"Carga inicial Nova Furniture: {created} productos nuevos, {skipped} ya existentes "
        f"(base: {os.getenv('MONGO_DB', 'muebleria')}, fecha: {today()})"
    )
    return {"created": created, "skipped": skipped}


if __name__ == "__main__":
    main()
