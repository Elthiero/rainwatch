from datetime import date
import json
from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import AppError
from app.core.redis import redis_client
from app.core.security import require_role
from app.db.models import Location, Observation
from app.db.session import get_session
from app.schemas.observation import MonthlySummaryRead, ObservationRead

router = APIRouter()


@router.get("/{location_id}/observations", response_model=list[ObservationRead])
async def get_observations(
    location_id: int,
    start: date | None = None,
    end: date | None = None,
    source: str = Query(default="open_meteo"),
    limit: int = Query(default=100, ge=1, le=1000),
    offset: int = Query(default=0, ge=0),
    session: AsyncSession = Depends(get_session),
    user=Depends(require_role("viewer", "analyst", "admin")),
):
    loc = await session.get(Location, location_id)
    if not loc:
        raise AppError(404, "not_found", "Location not found")

    stmt = select(Observation).where(
        Observation.location_id == location_id,
        Observation.source == source,
    )
    if start:
        stmt = stmt.where(Observation.obs_date >= start)
    if end:
        stmt = stmt.where(Observation.obs_date <= end)

    stmt = stmt.order_by(Observation.obs_date.desc()).limit(limit).offset(offset)
    result = await session.scalars(stmt)
    return result.all()


@router.get("/{location_id}/summary/monthly", response_model=list[MonthlySummaryRead])
async def get_monthly_summary(
    location_id: int,
    source: str = Query(default="open_meteo"),
    session: AsyncSession = Depends(get_session),
    user=Depends(require_role("viewer", "analyst", "admin")),
):
    cache_key = f"summary:monthly:{location_id}:{source}"
    cached = await redis_client.get(cache_key)
    if cached:
        return json.loads(cached)

    loc = await session.get(Location, location_id)
    if not loc:
        raise AppError(404, "not_found", "Location not found")

    month = func.date_trunc("month", Observation.obs_date).label("month")
    stmt = (
        select(
            month,
            func.sum(Observation.precip_mm).label("rain_mm"),
            func.count().filter(Observation.precip_mm >= 1).label("rainy_days"),
        )
        .where(
            Observation.location_id == location_id,
            Observation.source == source,
        )
        .group_by(month)
        .order_by(month)
    )
    rows = (await session.execute(stmt)).all()
    data = [
        {
            "month": row.month.date().isoformat(),
            "rain_mm": float(row.rain_mm) if row.rain_mm is not None else None,
            "rainy_days": int(row.rainy_days),
        }
        for row in rows
    ]
    await redis_client.set(cache_key, json.dumps(data), ex=3000)
    return data