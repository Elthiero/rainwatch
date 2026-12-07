from datetime import date, timedelta
from fastapi import APIRouter, Depends
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import AppError
from app.core.security import require_role
from app.db.models import Alert, Location, Observation, WeeklyReport
from app.db.session import get_session

router = APIRouter()


@router.get("/reports/latest")
async def get_latest_report(
    session: AsyncSession = Depends(get_session),
    user=Depends(require_role("viewer", "analyst", "admin")),
):
    report = await session.scalar(
        select(WeeklyReport).order_by(desc(WeeklyReport.week_start)).limit(1)
    )
    if not report:
        raise AppError(404, "not_found", "No weekly report generated yet")
    return {
        "week_start": report.week_start,
        "week_end": report.week_end,
        "summary": report.summary,
        "attribution": "Weather data by Open-Meteo.com (CC BY 4.0) and NASA POWER.",
    }


@router.get("/demo")
async def public_demo(session: AsyncSession = Depends(get_session)):
    """Public read-only snapshot of recent rainfall and active alerts."""
    cutoff = date.today() - timedelta(days=7)
    locations = (await session.scalars(select(Location).order_by(Location.id))).all()
    alerts = (
        await session.scalars(
            select(Alert).order_by(desc(Alert.alert_date)).limit(10)
        )
    ).all()

    snapshot = []
    for loc in locations:
        obs = (
            await session.scalars(
                select(Observation)
                .where(
                    Observation.location_id == loc.id,
                    Observation.source == "open_meteo",
                    Observation.obs_date >= cutoff,
                )
                .order_by(desc(Observation.obs_date))
            )
        ).all()
        snapshot.append(
            {
                "id": loc.id,
                "name": loc.name,
                "latitude": loc.latitude,
                "longitude": loc.longitude,
                "recent_observations": [
                    {
                        "date": o.obs_date,
                        "precip_mm": o.precip_mm,
                        "temp_max_c": o.temp_max_c,
                        "temp_min_c": o.temp_min_c,
                    }
                    for o in obs
                ],
            }
        )

    return {
        "locations": snapshot,
        "recent_alerts": [
            {
                "location_id": a.location_id,
                "date": a.alert_date,
                "kind": a.kind,
                "severity": a.severity,
                "details": a.details,
            }
            for a in alerts
        ],
        "attribution": "Weather data by Open-Meteo.com (CC BY 4.0) and NASA POWER.",
    }