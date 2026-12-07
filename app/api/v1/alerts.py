from datetime import date
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, ConfigDict
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import require_role
from app.db.models import Alert
from app.db.session import get_session

router = APIRouter()


class AlertRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    location_id: int
    alert_date: date
    kind: str
    severity: str
    details: str


@router.get("", response_model=list[AlertRead])
async def list_alerts(
    location_id: int | None = None,
    limit: int = Query(default=50, ge=1, le=500),
    session: AsyncSession = Depends(get_session),
    user=Depends(require_role("viewer", "analyst", "admin")),
):
    stmt = select(Alert).order_by(Alert.alert_date.desc()).limit(limit)
    if location_id is not None:
        stmt = stmt.where(Alert.location_id == location_id)
    result = await session.scalars(stmt)
    return result.all()