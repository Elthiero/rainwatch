from datetime import date
import httpx
from sqlalchemy import func, select

from app.core.security import hash_password
from app.db.models import Location, Observation, User
from app.services.anomalies import detect_dry_spells, detect_heavy_rain
from app.services.ingestion import DailyRow, run_ingestion_for_location
from app.services.reports import generate_weekly_report


async def create_user_token(client, db_session, email: str, role: str = "viewer") -> dict:
    user = User(email=email, password_hash=hash_password("correct-horse-battery"), role=role)
    db_session.add(user)
    await db_session.commit()
    r = await client.post(
        "/api/v1/auth/login",
        data={"username": email, "password": "correct-horse-battery"},
    )
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


async def test_health_and_readiness(client):
    r1 = await client.get("/health")
    assert r1.status_code == 200
    r2 = await client.get("/ready")
    assert r2.status_code == 200
    assert r2.json() == {"database": "ok", "redis": "ok"}


async def test_auth_rbac_and_refresh_revocation(client, db_session):
    viewer_headers = await create_user_token(client, db_session, "v@test.com", "viewer")
    r_forbidden = await client.post(
        "/api/v1/locations",
        headers=viewer_headers,
        json={"name": "Kigali", "latitude": -1.944, "longitude": 30.062},
    )
    assert r_forbidden.status_code == 403

    admin_headers = await create_user_token(client, db_session, "a@test.com", "admin")
    r_ok = await client.post(
        "/api/v1/locations",
        headers=admin_headers,
        json={"name": "Kigali", "latitude": -1.944, "longitude": 30.062},
    )
    assert r_ok.status_code == 201

    # Test refresh + logout revocation
    login_r = await client.post(
        "/api/v1/auth/login",
        data={"username": "a@test.com", "password": "correct-horse-battery"},
    )
    refresh_tok = login_r.json()["refresh_token"]
    await client.post("/api/v1/auth/logout", json={"refresh_token": refresh_tok})
    r_revoked = await client.post("/api/v1/auth/refresh", json={"refresh_token": refresh_tok})
    assert r_revoked.status_code == 401
    assert r_revoked.json()["error"]["code"] == "token_revoked"


async def test_login_rate_limiting(client, db_session):
    await create_user_token(client, db_session, "rate@test.com", "viewer")
    # 1st login already happened in helper; 5 more brings total to 6 in 60s
    statuses = []
    for _ in range(5):
        r = await client.post(
            "/api/v1/auth/login",
            data={"username": "rate@test.com", "password": "wrong-password"},
        )
        statuses.append(r.status_code)
    assert statuses[-1] == 429


async def test_ingestion_idempotency_and_observations_query(client, db_session, monkeypatch):
    loc = Location(name="Musanze", latitude=-1.500, longitude=29.634)
    db_session.add(loc)
    await db_session.commit()
    await db_session.refresh(loc)

    async def fake_fetch(http_client, lat, lon, start, end):
        return [
            DailyRow(obs_date=date(2026, 1, 1), precip_mm=12.5, temp_max_c=24.0, temp_min_c=14.0),
            DailyRow(obs_date=date(2026, 1, 2), precip_mm=0.0, temp_max_c=25.5, temp_min_c=13.5),
        ]

    monkeypatch.setattr("app.services.ingestion.fetch_open_meteo", fake_fetch)

    async with httpx.AsyncClient() as http_client:
        await run_ingestion_for_location(
            db_session, http_client, loc, "open_meteo", date(2026, 1, 1), date(2026, 1, 2)
        )
        await run_ingestion_for_location(
            db_session, http_client, loc, "open_meteo", date(2026, 1, 1), date(2026, 1, 2)
        )
        await db_session.commit()

    count = await db_session.scalar(select(func.count(Observation.id)))
    assert count == 2

    headers = await create_user_token(client, db_session, "obs@test.com", "viewer")
    r = await client.get(
        f"/api/v1/locations/{loc.id}/observations?start=2026-01-01&end=2026-01-01",
        headers=headers,
    )
    assert r.status_code == 200
    assert len(r.json()) == 1
    assert r.json()[0]["precip_mm"] == 12.5


def test_anomaly_detectors():
    series = [(date(2026, 3, d), 0.2) for d in range(1, 12)] + [(date(2026, 3, 12), 65.0)]
    heavy = detect_heavy_rain(series, threshold_mm=50.0)
    dry = detect_dry_spells(series, min_consecutive_days=10)
    assert len(heavy) == 1 and heavy[0].alert_date == date(2026, 3, 12)
    assert len(dry) == 1 and dry[0].alert_date == date(2026, 3, 10)


async def test_weekly_report_and_public_demo(client, db_session):
    loc = Location(name="Huye", latitude=-2.597, longitude=29.739)
    db_session.add(loc)
    await db_session.commit()
    await db_session.refresh(loc)

    await generate_weekly_report(db_session, reference_date=date(2026, 12, 7))
    await db_session.commit()

    headers = await create_user_token(client, db_session, "rep@test.com", "viewer")
    r_rep = await client.get("/api/v1/reports/latest", headers=headers)
    assert r_rep.status_code == 200
    assert r_rep.json()["summary"][0]["location_name"] == "Huye"

    r_demo = await client.get("/api/v1/demo")
    assert r_demo.status_code == 200
    assert r_demo.json()["locations"][0]["name"] == "Huye"