from __future__ import annotations

import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.db import col, create_indexes, get_client, insert, tx
from app.util import hash_password


def main() -> None:
    create_indexes()
    tx(lambda session: col("counters").find_one({}, session=session))
    if col("users").count_documents({}) == 0:
        password = os.getenv("ADMIN_PASSWORD") or ""
        if len(password) < 8:
            raise RuntimeError("Define ADMIN_PASSWORD (8+ caracteres) en .env")
        insert(
            "users",
            {
                "username": os.getenv("ADMIN_USER", "admin"),
                "name": "Administrador",
                "password_hash": hash_password(password),
                "role": "admin",
                "commission_pct": 0,
                "active": True,
                "tutorial_pending": False,
            },
        )
        print("Usuario administrador creado")
    print("Base de datos lista")
    get_client().close()


if __name__ == "__main__":
    main()
