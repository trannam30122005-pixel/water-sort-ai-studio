from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from backend.auth import issue_admin_token, require_admin, verify_passcode

router = APIRouter(prefix="/api/admin", tags=["admin"])


class AdminLoginRequest(BaseModel):
    passcode: str = Field(..., min_length=1, max_length=128)


@router.post("/login")
def admin_login(body: AdminLoginRequest) -> dict:
    if not verify_passcode(body.passcode):
        raise HTTPException(status_code=401, detail="Sai mật khẩu Admin.")
    return {"token": issue_admin_token(), "is_admin": True}


@router.get("/verify")
def admin_verify(_: bool = Depends(require_admin)) -> dict:
    return {"is_admin": True}
