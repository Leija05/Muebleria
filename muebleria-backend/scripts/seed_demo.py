from __future__ import annotations

import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.db import col, create_indexes, get_client
from app.routes.settings import seed_full_demo_data


def main() -> None:
    create_indexes()
    admin_user = col("users").find_one({"role": "admin"})
    admin_id = int(admin_user["_id"]) if admin_user else 1
    res = seed_full_demo_data(admin_id)
    print(
        f"Demo completada: {res['products_created']} productos nuevos, "
        f"{res['customers_created']} clientes nuevos, {res['users_created']} empleados nuevos, "
        f"{res['sales_created']} ventas en {os.getenv('MONGO_DB', 'MuebleriaDB')}"
    )
    get_client().close()


if __name__ == "__main__":
    main()
