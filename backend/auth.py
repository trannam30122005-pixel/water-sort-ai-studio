from __future__ import annotations

import hashlib
import hmac
import time

from fastapi import Header, HTTPException, Query

from backend.config import ADMIN_PASSCODE, ADMIN_SECRET

TOKEN_TTL_SECONDS = 60 * 60 * 24  # 24 hours


def verify_passcode(passcode: str) -> bool:
    return hmac.compare_digest(passcode.strip(), ADMIN_PASSCODE)


def issue_admin_token() -> str:
    ts = str(int(time.time()))
    sig = hmac.new(ADMIN_SECRET.encode("utf-8"), ts.encode("utf-8"), hashlib.sha256).hexdigest()
    return f"{ts}.{sig}"


def verify_admin_token(token: str | None) -> bool:
    if not token or "." not in token:
        return False
    ts_str, sig = token.split(".", 1)
    if not ts_str.isdigit():
        return False
    ts = int(ts_str)
    if abs(int(time.time()) - ts) > TOKEN_TTL_SECONDS:
        return False
    expected = hmac.new(ADMIN_SECRET.encode("utf-8"), ts_str.encode("utf-8"), hashlib.sha256).hexdigest()
    return hmac.compare_digest(sig, expected)


def require_admin(
    x_admin_token: str | None = Header(default=None, alias="X-Admin-Token"),
    token: str | None = Query(default=None),
) -> bool:
    supplied = x_admin_token or token
    if not verify_admin_token(supplied):
        raise HTTPException(status_code=401, detail="Admin studio authentication required.")
    return True
