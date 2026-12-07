import asyncio
from datetime import date, timedelta
import httpx
from arq import cron
from arq.connections import RedisSettings
from sqlalchemy import select

from app.core.config import settings
from app.core.redis import redis_client
from app.db.models import Location
from app.db.session import SessionLocal
from app.services.anomalies import evaluate_location_anomalies
from app.services.ingestion import run_ingestion_for_location
from app.services.reports import generate_weekly_report


async def ingest_location(ctx, location_id: int, days_back: int = 7) -> dict:
    end = date.today()
    start = end - timedelta(days=days_back)

    async with SessionLocal() as session:
        async with session.begin():
            loc = await session.get(Location, location_id)
            if not loc:
                return {"status": "missing_location", "location_id": location_id}

            om_run = await run_ingestion_for_location(
                session, ctx["http"], loc, "open_meteo", start, end
            )
            nasa_run = await run_ingestion_for_location(
                session, ctx["http"], loc, "nasa_power", start, end
            )
            alerts_checked = await evaluate_location_anomalies(session, loc.id)

    # Invalidate cached monthly summaries for this location
    await redis_client.delete(
        f"summary:monthly:{location_id}:open_meteo",
        f"summary:monthly:{location_id}:nasa_power",
    )

    return {
        "location_id": location_id,
        "open_meteo_rows": om_run.rows_written,
        "nasa_power_rows": nasa_run.rows_written,
        "alerts_evaluated": alerts_checked,
    }


async def ingest_all(ctx) -> int:
    async with SessionLocal() as session:
        ids = (await session.scalars(select(Location.id))).all()
    for location_id in ids:
        await ctx["redis"].enqueue_job("ingest_location", location_id)
        await asyncio.sleep(0.5)  # stay polite to upstream rate limits
    return len(ids)


async def startup(ctx):
    ctx["http"] = httpx.AsyncClient()


async def shutdown(ctx):
    await ctx["http"].aclose()
    
    
async def build_weekly_report(ctx) -> dict:
    async with SessionLocal() as session:
        async with session.begin():
            return await generate_weekly_report(session)


class WorkerSettings:
    functions = [ingest_location, ingest_all, build_weekly_report]
    cron_jobs = [
        cron(ingest_all, hour={2}, minute={30}),
        cron(build_weekly_report, weekday={0}, hour={6}, minute={0}),  # Mondays 06:00
    ]
    on_startup = startup
    on_shutdown = shutdown
    redis_settings = RedisSettings.from_dsn(settings.redis_url)
    max_tries = 3