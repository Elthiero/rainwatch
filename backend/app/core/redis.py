import redis.asyncio as redis
from fastapi import Request

from app.core.config import settings
from app.core.errors import AppError

redis_client = redis.from_url(settings.redis_url, decode_responses=True)


def get_client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def rate_limit(name: str, limit: int, window_seconds: int):
    async def dependency(request: Request):
        ip = get_client_ip(request)
        key = f"rl:{name}:{ip}"
        count = await redis_client.incr(key)
        if count == 1:
            await redis_client.expire(key, window_seconds)
        if count > limit:
            ttl = await redis_client.ttl(key)
            raise AppError(429, "rate_limited", f"Try again in {max(ttl, 1)} seconds")

    return dependency


async def revoke_refresh_token(jti: str, ttl_seconds: int) -> None:
    if ttl_seconds > 0:
        await redis_client.set(f"revoked:refresh:{jti}", "1", ex=ttl_seconds)


async def is_refresh_token_revoked(jti: str) -> bool:
    return bool(await redis_client.exists(f"revoked:refresh:{jti}"))