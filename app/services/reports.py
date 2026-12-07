from datetime import date, timedelta
from sqlalchemy import extract, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Location, Observation, WeeklyReport


async def generate_weekly_report(
    session: AsyncSession, reference_date: date | None = None
) -> dict:
    today = reference_date or date.today()
    # Most recently completed Monday -> Sunday window
    week_end = today - timedelta(days=today.weekday() + 1)
    week_start = week_end - timedelta(days=6)
    target_iso_week = week_start.isocalendar().week

    locations = (await session.scalars(select(Location).order_by(Location.id))).all()
    entries: list[dict] = []

    for loc in locations:
        recent_rain = await session.scalar(
            select(func.coalesce(func.sum(Observation.precip_mm), 0.0)).where(
                Observation.location_id == loc.id,
                Observation.source == "open_meteo",
                Observation.obs_date.between(week_start, week_end),
            )
        )

        # Historical average for the same ISO week across prior years
        yearly_totals = (
            select(
                extract("year", Observation.obs_date).label("yr"),
                func.sum(Observation.precip_mm).label("yr_rain"),
            )
            .where(
                Observation.location_id == loc.id,
                Observation.source == "open_meteo",
                extract("week", Observation.obs_date) == target_iso_week,
                Observation.obs_date < week_start,
            )
            .group_by("yr")
            .subquery()
        )
        hist_avg = await session.scalar(select(func.avg(yearly_totals.c.yr_rain)))

        entries.append(
            {
                "location_id": loc.id,
                "location_name": loc.name,
                "week_rain_mm": round(float(recent_rain or 0.0), 2),
                "historical_avg_mm": round(float(hist_avg), 2) if hist_avg is not None else None,
            }
        )

    stmt = (
        insert(WeeklyReport)
        .values(week_start=week_start, week_end=week_end, summary=entries)
        .on_conflict_do_update(
            index_elements=["week_start"],
            set_={"week_end": week_end, "summary": entries},
        )
    )
    await session.execute(stmt)
    return {
        "week_start": week_start.isoformat(),
        "week_end": week_end.isoformat(),
        "locations": entries,
    }