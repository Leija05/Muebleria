from __future__ import annotations

import os
from pathlib import Path
from typing import Any, Callable, TypeVar

from dotenv import dotenv_values, load_dotenv
from pymongo import MongoClient, ReturnDocument
from pymongo.client_session import ClientSession
from pymongo.errors import ConnectionFailure, OperationFailure

_ENV_PATH = Path(__file__).resolve().parent.parent / ".env"
load_dotenv(dotenv_path=_ENV_PATH, override=False)

_AI_ENV_KEYS = (
    "GOOGLE_API_KEY",
    "GEMINI_API_KEY",
    "OPENAI_API_KEY",
    "GROQ_API_KEY",
    "COHERE_API_KEY",
)


def reload_env() -> None:
    if not _ENV_PATH.exists():
        return
    values = dotenv_values(_ENV_PATH)
    for key in _AI_ENV_KEYS:
        val = (values.get(key) or "").strip()
        if val:
            os.environ[key] = val


T = TypeVar("T")

_client: MongoClient | None = None


def get_client() -> MongoClient:
    global _client
    if _client is None:
        mongo_url = os.getenv("MONGO_URL")
        if not mongo_url:
            raise RuntimeError("Falta MONGO_URL en el archivo .env")
        _client = MongoClient(
            mongo_url,
            tz_aware=True,
            serverSelectionTimeoutMS=8000,
            socketTimeoutMS=20000,
        )
    return _client


def reset_client(new_url: str | None = None) -> MongoClient:
    global _client
    if _client is not None:
        try:
            _client.close()
        except Exception:
            pass
    _client = None
    if new_url is not None:
        os.environ["MONGO_URL"] = new_url
    return get_client()


def get_db():
    db_name = os.getenv("MONGO_DB", "muebleria")
    return get_client()[db_name]


def col(name: str):
    return get_db()[name]


def _supports_tx_error(exc: OperationFailure) -> bool:
    msg = str(exc).lower()
    return (
        "transaction numbers are only allowed" in msg
        or "sessions are not supported" in msg
        or exc.code in {20, 263}
    )


def tx(fn: Callable[[ClientSession | None], T]) -> T:
    """Ejecuta una transacción atómica en MongoDB (con respaldo si el nodo es standalone)."""
    client = get_client()
    try:
        with client.start_session() as session:
            try:
                return session.with_transaction(lambda s: fn(s))
            except OperationFailure as exc:
                if _supports_tx_error(exc):
                    return fn(None)
                raise
    except ConnectionFailure:
        raise


def next_id(name: str, session: ClientSession | None = None) -> int:
    res = col("counters").find_one_and_update(
        {"_id": name},
        {"$inc": {"n": 1}},
        upsert=True,
        return_document=ReturnDocument.AFTER,
        session=session,
    )
    return int(res["n"])


def out(doc: dict[str, Any] | None) -> dict[str, Any] | None:
    if doc is None:
        return None
    copied = dict(doc)
    doc_id = copied.pop("_id", None)
    return {"id": doc_id, **copied}


def insert(name: str, doc: dict[str, Any], session: ClientSession | None = None) -> dict[str, Any]:
    new_id = next_id(name, session)
    full = {"_id": new_id, **doc}
    col(name).insert_one(full, session=session)
    return out(full)  # type: ignore[return-value]


def find(
    name: str,
    flt: dict[str, Any] | None = None,
    *,
    sort: list[tuple[str, int]] | None = None,
    limit: int = 0,
    session: ClientSession | None = None,
) -> list[dict[str, Any]]:
    cursor = col(name).find(flt or {}, session=session)
    if sort:
        cursor = cursor.sort(sort)
    if limit > 0:
        cursor = cursor.limit(limit)
    return [out(d) for d in cursor]  # type: ignore[misc]


def by_id(name: str, item_id: Any, session: ClientSession | None = None) -> dict[str, Any] | None:
    try:
        numeric_id = int(item_id)
    except (TypeError, ValueError):
        return None
    doc = col(name).find_one({"_id": numeric_id}, session=session)
    return out(doc)


def lookup(name: str, ids: list[Any], session: ClientSession | None = None) -> dict[int, dict[str, Any]]:
    clean_ids: list[int] = []
    seen: set[int] = set()
    for raw in ids:
        if raw is None:
            continue
        try:
            n = int(raw)
        except (TypeError, ValueError):
            continue
        if n not in seen:
            seen.add(n)
            clean_ids.append(n)
    if not clean_ids:
        return {}
    rows = find(name, {"_id": {"$in": clean_ids}}, session=session)
    return {int(r["id"]): r for r in rows}


def assert_day_open(day_str: str, session: ClientSession | None = None) -> None:
    if col("closings").find_one({"day": day_str}, session=session):
        from .util import fail

        fail(f"La caja del día {day_str} ya está cerrada; no se pueden registrar ni anular movimientos", 409)


def create_indexes() -> None:
    col("users").create_index([("username", 1)], unique=True)
    col("products").create_index([("sku", 1)], unique=True)
    col("closings").create_index([("day", 1)], unique=True)
    col("sales").create_index([("customer_id", 1), ("status", 1)])
    col("sales").create_index([("day", 1), ("status", 1)])
    col("payments").create_index([("sale_id", 1)])
    col("payments").create_index([("day", 1)])
    col("deliveries").create_index([("sale_id", 1)])
    col("deliveries").create_index([("scheduled_date", 1), ("status", 1)])
    col("deliveries").create_index([("driver_id", 1), ("status", 1)])
    col("notifications").create_index([("user_id", 1), ("read_at", 1), ("created_at", -1)])
    col("license_activations").create_index([("device_code", 1), ("slot", 1)])
    col("tutorial_sessions").create_index([("expires_at", 1)])
    col("purchases").create_index([("status", 1), ("supplier_id", 1)])
    col("ai_action_tokens").create_index([("exp", 1)])
    col("idempotency_keys").create_index([("key", 1), ("user_id", 1), ("path", 1)])
    col("room_designs").create_index([("created_at", -1)])
    col("audit_logs").create_index([("created_at", -1)])
    col("media_blobs").create_index([("sha256", 1)])
    col("products").create_index([("tenant_id", 1), ("active", 1)])
    col("customers").create_index([("tenant_id", 1)])
    col("sales").create_index([("tenant_id", 1), ("day", 1)])
