from datetime import datetime, timezone
from fastapi import APIRouter, Depends
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import AppError
from app.core.redis import (
    is_refresh_token_revoked,
    rate_limit,
    revoke_refresh_token,
)
from app.core.security import (
    create_token,
    decode_token,
    hash_password,
    verify_password,
)
from app.db.models import User
from app.db.session import get_session
from app.schemas.auth import RefreshIn, RegisterIn, TokenOut, UserRead

router = APIRouter()


@router.post("/register", response_model=UserRead, status_code=201)
async def register(data: RegisterIn, session: AsyncSession = Depends(get_session)):
    existing = await session.scalar(select(User).where(User.email == data.email))
    if existing:
        raise AppError(409, "email_taken", "Email already registered")

    user = User(
        email=data.email,
        password_hash=hash_password(data.password),
        role="viewer",
    )
    session.add(user)
    await session.commit()
    await session.refresh(user)
    return user


@router.post(
    "/login",
    response_model=TokenOut,
    dependencies=[Depends(rate_limit("login", limit=5, window_seconds=60))],
)
async def login(
    form: OAuth2PasswordRequestForm = Depends(),
    session: AsyncSession = Depends(get_session),
):
    user = await session.scalar(select(User).where(User.email == form.username))
    if not user or not verify_password(form.password, user.password_hash):
        raise AppError(401, "bad_credentials", "Incorrect email or password")

    return {
        "access_token": create_token(str(user.id), user.role, "access"),
        "refresh_token": create_token(str(user.id), user.role, "refresh"),
        "token_type": "bearer",
    }


@router.post("/refresh", response_model=TokenOut)
async def refresh(data: RefreshIn):
    claims = decode_token(data.refresh_token, "refresh")
    if await is_refresh_token_revoked(claims["jti"]):
        raise AppError(401, "token_revoked", "Refresh token has been revoked")

    return {
        "access_token": create_token(claims["sub"], claims["role"], "access"),
        "token_type": "bearer",
    }


@router.post("/logout", status_code=204)
async def logout(data: RefreshIn):
    claims = decode_token(data.refresh_token, "refresh")
    remaining = int(claims["exp"] - datetime.now(timezone.utc).timestamp())
    await revoke_refresh_token(claims["jti"], remaining)