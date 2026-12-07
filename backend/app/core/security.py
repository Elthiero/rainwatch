from datetime import datetime, timedelta, timezone
import uuid
import jwt
from fastapi import Depends
from fastapi.security import OAuth2PasswordBearer
from pwdlib import PasswordHash

from app.core.config import settings
from app.core.errors import AppError

_hasher = PasswordHash.recommended()
oauth2 = OAuth2PasswordBearer(tokenUrl="/api/v1/auth/login", auto_error=False)


def hash_password(raw: str) -> str:
    return _hasher.hash(raw)


def verify_password(raw: str, hashed: str) -> bool:
    return _hasher.verify(raw, hashed)


def create_token(user_id: str, role: str, kind: str) -> str:
    minutes = (
        settings.access_token_minutes
        if kind == "access"
        else settings.refresh_token_days * 24 * 60
    )
    now = datetime.now(timezone.utc)
    claims = {
        "sub": user_id,
        "role": role,
        "type": kind,
        "jti": str(uuid.uuid4()),
        "iat": now,
        "exp": now + timedelta(minutes=minutes),
    }
    return jwt.encode(claims, settings.secret_key, algorithm="HS256")


def decode_token(token: str, kind: str) -> dict:
    try:
        claims = jwt.decode(token, settings.secret_key, algorithms=["HS256"])
    except jwt.InvalidTokenError:
        raise AppError(401, "invalid_token", "Token is invalid or expired")

    if claims.get("type") != kind:
        raise AppError(401, "wrong_token_type", "Wrong token type")
    return claims


def get_current_user(token: str | None = Depends(oauth2)) -> dict:
    if not token:
        raise AppError(401, "not_authenticated", "Missing authentication token")
    claims = decode_token(token, "access")
    return {"id": claims["sub"], "role": claims["role"]}


def require_role(*roles: str):
    def checker(user: dict = Depends(get_current_user)) -> dict:
        if user["role"] not in roles:
            raise AppError(403, "forbidden", "Insufficient permissions")
        return user

    return checker