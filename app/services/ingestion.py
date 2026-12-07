from datetime import date, datetime, timezone
import logging
import httpx
from pydantic import BaseModel, ValidationError, field_validator
from sqlalchemy import func
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import IngestionRun, Location, Observation

logger = logging.getLogger(__name__)


class DailyRow(BaseModel):
    obs_date: date
    precip_mm: float | None = None
    temp_max_c: float | None = None
    temp_min_c: float | None = None

    @field_validator("precip_mm")
    @classmethod
    def plausible_rain(cls, v: float | None) -> float | None:
        if v is not None and not (0 <= v <= 1000):
            raise ValueError(f"precipitation {v} outside plausible range [0, 1000]")
        return v


async def fetch_open_meteo(
    client: httpx.AsyncClient, lat: float, lon: float, start: date, end: date
) -> list[DailyRow]:
    r = await client.get(
        "https://archive-api.open-meteo.com/v1/archive",
        timeout=30,
        params={
            "latitude": lat,
            "longitude": lon,
            "start_date": start.isoformat(),
            "end_date": end.isoformat(),
            "daily": "precipitation_sum,temperature_2m_max,temperature_2m_min",
            "timezone": "Africa/Kigali",
        },
    )
    r.raise_for_status()
    d = r.json()["daily"]

    valid_rows: list[DailyRow] = []
    for t, p, hi, lo in zip(
        d["time"],
        d["precipitation_sum"],
        d["temperature_2m_max"],
        d["temperature_2m_min"],
    ):
        try:
            valid_rows.append(
                DailyRow(obs_date=t, precip_mm=p, temp_max_c=hi, temp_min_c=lo)
            )
        except ValidationError as exc:
            logger.warning("Skipping invalid Open-Meteo row (%s): %s", t, exc)
    return valid_rows


async def fetch_nasa_power(
    client: httpx.AsyncClient, lat: float, lon: float, start: date, end: date
) -> list[DailyRow]:
    r = await client.get(
        "https://power.larc.nasa.gov/api/temporal/daily/point",
        timeout=60,
        params={
            "start": start.strftime("%Y%m%d"),
            "end": end.strftime("%Y%m%d"),
            "latitude": lat,
            "longitude": lon,
            "community": "ag",
            "parameters": "PRECTOTCORR,T2M_MAX,T2M_MIN",
            "format": "json",
        },
    )
    r.raise_for_status()
    p = r.json()["properties"]["parameter"]
    clean = lambda v: None if v == -999 else v  # -999 is NASA POWER missing marker

    valid_rows: list[DailyRow] = []
    for day in p["PRECTOTCORR"]:
        try:
            valid_rows.append(
                DailyRow(
                    obs_date=datetime.strptime(day, "%Y%m%d").date(),
                    precip_mm=clean(p["PRECTOTCORR"][day]),
                    temp_max_c=clean(p["T2M_MAX"][day]),
                    temp_min_c=clean(p["T2M_MIN"][day]),
                )
            )
        except ValidationError as exc:
            logger.warning("Skipping invalid NASA POWER row (%s): %s", day, exc)
    return valid_rows


async def upsert_observations(session: AsyncSession, rows: list[dict]) -> int:
    if not rows:
        return 0
    written = 0
    for i in range(0, len(rows), 1000):  # chunk to stay under driver bind param limits
        chunk = rows[i : i + 1000]
        stmt = insert(Observation).values(chunk)
        stmt = stmt.on_conflict_do_update(
            constraint="uq_obs_loc_date_source",
            set_={
                "precip_mm": stmt.excluded.precip_mm,
                "temp_max_c": stmt.excluded.temp_max_c,
                "temp_min_c": stmt.excluded.temp_min_c,
                "ingested_at": func.now(),
            },
        )
        await session.execute(stmt)
        written += len(chunk)
    return written


async def run_ingestion_for_location(
    session: AsyncSession,
    client: httpx.AsyncClient,
    location: Location,
    source: str,
    start: date,
    end: date,
) -> IngestionRun:
    run = IngestionRun(location_id=location.id, source=source, status="running")
    session.add(run)
    await session.flush()

    if source == "open_meteo":
        rows = await fetch_open_meteo(
            client, location.latitude, location.longitude, start, end
        )
    elif source == "nasa_power":
        rows = await fetch_nasa_power(
            client, location.latitude, location.longitude, start, end
        )
    else:
        raise ValueError(f"Unsupported source: {source}")

    payload = [
        {"location_id": location.id, "source": source, **r.model_dump()} for r in rows
    ]
    run.rows_written = await upsert_observations(session, payload)
    run.status = "ok"
    run.finished_at = datetime.now(timezone.utc)
    return run