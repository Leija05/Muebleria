from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from pymongo.client_session import ClientSession

from .db import insert
from .util import today


def log_audit(
    action: str,
    entity: str,
    entity_id: Any,
    user: dict[str, Any] | None = None,
    details: dict[str, Any] | None = None,
    session: ClientSession | None = None,
) -> None:
    """Registra eventos críticos de negocio e integridad en la colección inmutable audit_logs."""
    actor = user or {}
    insert(
        "audit_logs",
        {
            "action": action,
            "entity": entity,
            "entity_id": entity_id,
            "user_id": actor.get("id"),
            "user_name": actor.get("name") or "Sistema",
            "role": actor.get("role") or "system",
            "details": details or {},
            "day": today(),
            "created_at": datetime.now(timezone.utc),
        },
        session=session,
    )
