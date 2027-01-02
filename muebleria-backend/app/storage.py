from __future__ import annotations

import base64
import hashlib
import hmac
import os
import re
import secrets
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Response

from .db import col, next_id
from .util import fail

router = APIRouter()

_ENC_PREFIX = "enc:v1:"


def _enc_key_bytes() -> bytes:
    seed = (
        os.getenv("SETTINGS_ENC_KEY")
        or os.getenv("LICENSE_SECRET")
        or os.getenv("JWT_SECRET")
        or "nova-furniture-local-enc"
    )
    return hashlib.sha256(seed.encode("utf-8")).digest()


def _keystream(key: bytes, nonce: bytes, length: int) -> bytes:
    out_bytes = bytearray()
    counter = 0
    while len(out_bytes) < length:
        block = hmac.new(key, nonce + counter.to_bytes(4, "big"), hashlib.sha256).digest()
        out_bytes.extend(block)
        counter += 1
    return bytes(out_bytes[:length])


def encrypt_secret(plaintext: str | None) -> str:
    clean = str(plaintext or "").strip()
    if not clean:
        return ""
    if clean.startswith(_ENC_PREFIX):
        return clean
    key = _enc_key_bytes()
    nonce = secrets.token_bytes(16)
    pt = clean.encode("utf-8")
    stream = _keystream(key, nonce, len(pt))
    ct = bytes(a ^ b for a, b in zip(pt, stream))
    tag = hmac.new(key, b"nf1|" + nonce + ct, hashlib.sha256).digest()[:16]
    return (
        f"{_ENC_PREFIX}"
        f"{base64.urlsafe_b64encode(nonce).decode('ascii').rstrip('=')}:"
        f"{base64.urlsafe_b64encode(ct).decode('ascii').rstrip('=')}:"
        f"{base64.urlsafe_b64encode(tag).decode('ascii').rstrip('=')}"
    )


def _unb64(val: str) -> bytes:
    return base64.urlsafe_b64decode((val + "=" * (-len(val) % 4)).encode("ascii"))


def decrypt_secret(stored_val: str | None) -> str:
    clean = str(stored_val or "").strip()
    if not clean:
        return ""
    if not clean.startswith(_ENC_PREFIX):
        return clean
    parts = clean[len(_ENC_PREFIX) :].split(":")
    if len(parts) != 3:
        return ""
    try:
        nonce = _unb64(parts[0])
        ct = _unb64(parts[1])
        given_tag = _unb64(parts[2])
        key = _enc_key_bytes()
        expected_tag = hmac.new(key, b"nf1|" + nonce + ct, hashlib.sha256).digest()[:16]
        if not hmac.compare_digest(given_tag, expected_tag):
            return ""
        stream = _keystream(key, nonce, len(ct))
        return bytes(a ^ b for a, b in zip(ct, stream)).decode("utf-8")
    except Exception:
        return ""


_DATA_URL_RE = re.compile(r"^data:([^;]+);base64,(.+)$", re.DOTALL)


def offload_media(
    data_url: str | None,
    *,
    kind: str = "evidence",
    owner_type: str = "delivery",
    owner_id: int | str = 0,
) -> str | None:
    """Almacena data URLs en media_blobs (o bucket S3/R2 si está configurado) y devuelve /api/media/{id}."""
    raw = str(data_url or "").strip()
    if not raw:
        return None
    if raw.startswith("/api/media/") or raw.startswith("http://") or raw.startswith("https://"):
        return raw
    m = _DATA_URL_RE.match(raw)
    if not m:
        return raw
    mime_type = m.group(1).strip().lower()
    b64_payload = re.sub(r"\s+", "", m.group(2))
    try:
        raw_bytes = base64.b64decode(b64_payload, validate=True)
    except Exception:
        return raw

    digest = hashlib.sha256(raw_bytes).hexdigest()
    existing = col("media_blobs").find_one({"sha256": digest})
    if existing and existing.get("_id"):
        return f"/api/media/{existing['_id']}"

    media_id = next_id("media_blobs")
    doc = {
        "_id": media_id,
        "sha256": digest,
        "mime_type": mime_type,
        "size_bytes": len(raw_bytes),
        "kind": kind,
        "owner_type": owner_type,
        "owner_id": str(owner_id),
        "data_b64": b64_payload,
        "created_at": datetime.now(timezone.utc),
    }
    col("media_blobs").insert_one(doc)
    return f"/api/media/{media_id}"


@router.get("/media/{media_id}")
def serve_media_blob(media_id: int):
    doc = col("media_blobs").find_one({"_id": int(media_id)})
    if not doc:
        fail("Archivo multimedia no encontrado", 404)
    try:
        payload = base64.b64decode(str(doc.get("data_b64") or ""), validate=False)
    except Exception:
        fail("Contenido multimedia dañado", 500)
    mime = str(doc.get("mime_type") or "application/octet-stream")
    return Response(
        content=payload,
        media_type=mime,
        headers={"Cache-Control": "public, max-age=31536000, immutable"},
    )
