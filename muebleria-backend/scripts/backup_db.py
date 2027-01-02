"""Script independiente de respaldo JSON completo desde MongoDB para cron o consola."""
from __future__ import annotations

import json
import os
import sys
from datetime import datetime, timezone
from pathlib import Path

from dotenv import load_dotenv
from pymongo import MongoClient

COLLECTIONS = (
    "settings",
    "users",
    "branches",
    "products",
    "customers",
    "sales",
    "payments",
    "expenses",
    "closings",
    "cash_openings",
    "deliveries",
    "warranties",
    "suppliers",
    "purchases",
    "quotes",
    "movements",
    "price_changes",
    "room_designs",
    "leads",
    "audit_logs",
    "licenses",
    "license_activations",
    "counters",
)


def main() -> int:
    load_dotenv()
    mongo_url = (os.getenv("MONGO_URL") or "").strip()
    db_name = (os.getenv("MONGO_DB") or "muebleria").strip()
    if not mongo_url:
        print("ERROR: Define MONGO_URL antes de ejecutar backup_db.py", file=sys.stderr)
        return 1

    out_dir = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("backups")
    out_dir.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    target = out_dir / f"novafurniture_backup_{stamp}.json"

    client = MongoClient(mongo_url, serverSelectionTimeoutMS=8000)
    db = client[db_name]
    payload: dict[str, object] = {
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "database": db_name,
        "collections": {},
    }
    cols_out: dict[str, list[dict[str, object]]] = {}
    for name in COLLECTIONS:
        docs = []
        for doc in db[name].find({}):
            clean = {k: (v.isoformat() if isinstance(v, datetime) else v) for k, v in doc.items()}
            if name == "settings":
                clean.pop("ai_keys", None)
                clean.pop("ai_api_key", None)
            elif name == "users":
                clean.pop("password_hash", None)
            docs.append(clean)
        cols_out[name] = docs
    payload["collections"] = cols_out
    target.write_text(json.dumps(payload, ensure_ascii=False, indent=2, default=str), encoding="utf-8")
    print(f"Respaldo guardado en {target}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
