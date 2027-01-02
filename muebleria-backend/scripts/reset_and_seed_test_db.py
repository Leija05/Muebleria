from __future__ import annotations

import argparse
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.db import col, create_indexes, get_client, get_db, insert
from app.routes.settings import DEFAULT_BRANCH_COORDS, DEFAULT_SETTINGS, seed_full_demo_data
from app.util import hash_password

OPERATIONAL_COLLECTIONS = (
    "customers",
    "products",
    "sales",
    "payments",
    "deliveries",
    "quotes",
    "warranties",
    "purchases",
    "suppliers",
    "movements",
    "expenses",
    "closings",
    "driver_locations",
    "invoices",
    "notifications",
    "alerts",
    "tutorial_sessions",
    "ai_action_tokens",
    "counters",
)


def main() -> None:
    parser = argparse.ArgumentParser(description="Limpia datos operativos de la BD y carga datos de prueba de Nuevo Laredo.")
    parser.add_argument("--confirm", action="store_true", help="Confirma el borrado de datos operativos.")
    args = parser.parse_args()
    if not args.confirm:
        raise SystemExit("Ejecuta con --confirm para confirmar el reinicio de datos de prueba.")

    db = get_db()
    print(f"Conectado a BD: {db.name}")

    # Preservar el usuario administrador principal (p. ej. _id=1 / LeijaPro)
    primary_admin = col("users").find_one({"_id": 1, "role": "admin"}) or col("users").find_one({"role": "admin"})
    col("users").delete_many({})
    if primary_admin:
        primary_admin["_id"] = 1
        primary_admin["active"] = True
        primary_admin["tutorial_pending"] = False
        col("users").insert_one(primary_admin)
        admin_id = 1
    else:
        pw = os.getenv("ADMIN_PASSWORD") or "Muebleria2026"
        created = insert(
            "users",
            {
                "username": os.getenv("ADMIN_USER", "admin"),
                "name": "Administrador",
                "password_hash": hash_password(pw),
                "role": "admin",
                "commission_pct": 0,
                "active": True,
                "tutorial_pending": False,
            },
        )
        admin_id = int(created["id"])

    # Limpiar colecciones operativas manteniendo settings (llaves IA/negocio) y licencias activas
    for name in OPERATIONAL_COLLECTIONS:
        if name in db.list_collection_names():
            res = col(name).delete_many({})
            print(f"  - {name}: eliminados {res.deleted_count}")

    col("counters").insert_one({"_id": "users", "n": admin_id})

    # Asegurar sucursal en Av. Niños Héroes #2021, Nuevo Laredo con coordenadas exactas
    col("settings").update_one(
        {"_id": 1},
        {
            "$set": {
                "address": DEFAULT_SETTINGS["address"],
                "city": DEFAULT_SETTINGS["city"],
                "branch_lat": DEFAULT_BRANCH_COORDS["lat"],
                "branch_lng": DEFAULT_BRANCH_COORDS["lng"],
            }
        },
        upsert=True,
    )

    create_indexes()
    summary = seed_full_demo_data(admin_id)
    print("Seed Nuevo Laredo completado:", summary)
    for cname in ("users", "products", "customers", "sales", "payments", "deliveries", "quotes", "driver_locations", "warranties", "purchases"):
        print(f"  * {cname}: {col(cname).count_documents({})}")
    get_client().close()


if __name__ == "__main__":
    main()
