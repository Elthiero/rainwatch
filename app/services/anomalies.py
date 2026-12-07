from dataclasses import dataclass
from datetime import date
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Alert, Observation


@dataclass
class DetectedAlert:
    alert_date: date
    kind: str
    severity: str
    details: str


def detect_heavy_rain(
    observations: list[tuple[date, float | None]], threshold_mm: float = 50.0
) -> list[DetectedAlert]:
    alerts: list[DetectedAlert] = []
    for obs_date, precip in observations:
        if precip is not None and precip >= threshold_mm:
            alerts.append(
                DetectedAlert(
                    alert_date=obs_date,
                    kind="heavy_rain",
                    severity="high" if precip >= threshold_mm * 1.5 else "warning",
                    details=f"Daily rainfall {precip:.1f} mm exceeded {threshold_mm:.1f} mm threshold",
                )
            )
    return alerts


def detect_dry_spells(
    observations: list[tuple[date, float | None]], min_consecutive_days: int = 10
) -> list[DetectedAlert]:
    # Expects observations sorted ascending by obs_date
    alerts: list[DetectedAlert] = []
    streak = 0
    for obs_date, precip in observations:
        if precip is not None and precip < 1.0:
            streak += 1
            if streak == min_consecutive_days:
                alerts.append(
                    DetectedAlert(
                        alert_date=obs_date,
                        kind="dry_spell",
                        severity="warning",
                        details=f"Reached {min_consecutive_days} consecutive dry days (< 1.0 mm)",
                    )
                )
        elif precip is not None:
            streak = 0
    return alerts


async def evaluate_location_anomalies(session: AsyncSession, location_id: int) -> int:
    stmt = (
        select(Observation.obs_date, Observation.precip_mm)
        .where(
            Observation.location_id == location_id,
            Observation.source == "open_meteo",
        )
        .order_by(Observation.obs_date.asc())
    )
    rows = (await session.execute(stmt)).all()
    series = [(r.obs_date, r.precip_mm) for r in rows]

    detected = detect_heavy_rain(series) + detect_dry_spells(series)
    if not detected:
        return 0

    payload = [
        {
            "location_id": location_id,
            "alert_date": a.alert_date,
            "kind": a.kind,
            "severity": a.severity,
            "details": a.details,
        }
        for a in detected
    ]
    stmt = insert(Alert).values(payload).on_conflict_do_nothing(
        constraint="uq_alert_loc_date_kind"
    )
    await session.execute(stmt)
    return len(payload)