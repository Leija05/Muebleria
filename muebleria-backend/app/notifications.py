from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from pymongo.client_session import ClientSession

from .db import find, insert


def notify_admins(session: ClientSession | None, notification: dict[str, Any]) -> None:
    admins = find("users", {"role": "admin", "active": True}, session=session)
    now = datetime.now(timezone.utc)
    for admin in admins:
        insert(
            "notifications",
            {
                "user_id": admin["id"],
                "type": notification.get("type"),
                "title": notification.get("title"),
                "message": notification.get("message"),
                "href": notification.get("href"),
                "data": notification.get("data") or {},
                "read_at": None,
                "created_at": now,
            },
            session=session,
        )
