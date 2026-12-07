from fastapi import APIRouter, Depends, Request, Query
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import AppError
from app.core.security import require_role
from app.db.models import Location
from app.db.session import get_session
from app.schemas.location import LocationCreate, LocationRead, LocationUpdate

router = APIRouter()


@router.get("", response_model=list[LocationRead])
async def list_locations(
    session: AsyncSession = Depends(get_session),
    user=Depends(require_role("viewer", "analyst", "admin")),
):
    result = await session.scalars(select(Location).order_by(Location.id))
    return result.all()


@router.post("", response_model=LocationRead, status_code=201)
async def create_location(
    data: LocationCreate,
    session: AsyncSession = Depends(get_session),
    user=Depends(require_role("admin")),
):
    location = Location(**data.model_dump())
    session.add(location)
    try:
        await session.commit()
    except IntegrityError:
        await session.rollback()
        raise AppError(409, "location_exists", "Location name already exists")
    await session.refresh(location)
    return location


@router.patch("/{location_id}", response_model=LocationRead)
async def update_location(
    location_id: int,
    data: LocationUpdate,
    session: AsyncSession = Depends(get_session),
    user=Depends(require_role("admin")),
):
    location = await session.get(Location, location_id)
    if not location:
        raise AppError(404, "not_found", "Location not found")

    for k, v in data.model_dump(exclude_unset=True).items():
        setattr(location, k, v)

    await session.commit()
    await session.refresh(location)
    return location


@router.delete("/{location_id}", status_code=204)
async def delete_location(
    location_id: int,
    session: AsyncSession = Depends(get_session),
    user=Depends(require_role("admin")),
):
    location = await session.get(Location, location_id)
    if not location:
        raise AppError(404, "not_found", "Location not found")
    await session.delete(location)
    await session.commit()
    
    
@router.post("/{location_id}/ingest", status_code=202)
async def trigger_ingest(
    location_id: int,
    request: Request,
    days_back: int = Query(default=30, ge=1, le=3650),
    session: AsyncSession = Depends(get_session),
    user=Depends(require_role("admin")),
):
    loc = await session.get(Location, location_id)
    if not loc:
        raise AppError(404, "not_found", "Location not found")

    job = await request.app.state.arq_pool.enqueue_job(
        "ingest_location", location_id, days_back
    )
    return {"job_id": job.job_id, "status": "queued"}