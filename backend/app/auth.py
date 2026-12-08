import base64
import hashlib
import hmac
import json
import time
from fastapi import Header, HTTPException

from app.core.config import settings


def _b64encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64decode(data: str) -> bytes:
    padding = "=" * (-len(data) % 4)
    return base64.urlsafe_b64decode(data + padding)


def create_admin_token(ttl_seconds: int = 86400) -> str:
    payload = {"role": "admin", "exp": int(time.time()) + ttl_seconds}
    body = _b64encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    sig = hmac.new(settings.SECRET_KEY.encode("utf-8"), body.encode("ascii"), hashlib.sha256).digest()
    return f"{body}.{_b64encode(sig)}"


def verify_admin_token(token: str) -> dict:
    try:
        body, sig = token.split(".", 1)
    except ValueError:
        raise HTTPException(status_code=401, detail="Token inválido")

    expected_sig = hmac.new(
        settings.SECRET_KEY.encode("utf-8"), body.encode("ascii"), hashlib.sha256
    ).digest()
    if not hmac.compare_digest(_b64encode(expected_sig), sig):
        raise HTTPException(status_code=401, detail="Token inválido")

    try:
        payload = json.loads(_b64decode(body).decode("utf-8"))
    except Exception:
        raise HTTPException(status_code=401, detail="Token inválido")

    if payload.get("role") != "admin" or payload.get("exp", 0) < int(time.time()):
        raise HTTPException(status_code=401, detail="Sessão expirada. Faça login novamente.")
    return payload


def require_admin(authorization: str | None = Header(default=None)) -> dict:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Autenticação de Admin SaaS necessária")
    token = authorization.removeprefix("Bearer ").strip()
    return verify_admin_token(token)
