# RainWatch

A production-ready full-stack meteorological telemetry and early-warning platform that ingests daily rainfall and temperature observations for Rwandan cities from two independent weather APIs, stores them idempotently in PostgreSQL, detects extreme rainfall and dry-spell anomalies via background workers, and serves a role-secured FastAPI backend paired with a React + Tailwind telemetry dashboard.

## Problem Statement

Floods and prolonged dry spells directly affect agriculture, urban drainage, and aid planning, yet clean, queryable historical rainfall data and automated threshold alerts are fragmented across raw meteorological feeds. RainWatch consolidates daily observations into a versioned FastAPI service (`/api/v1`) with scheduled background ingestion, Redis caching, rate limiting, automated anomaly alerts, and an interactive telemetry UI.

## Real-World Applications

* **Agricultural Early-Warning Systems:** Powers automated SMS or WhatsApp alerts for smallholder farmers and cooperatives when dry spells (`>= 10` consecutive days `< 1.0 mm`) or heavy rainfall (`>= 50.0 mm/day`) threaten planting and harvest cycles.
* **Urban Flood & Infrastructure Monitoring:** Gives municipal drainage and disaster-response teams clean, queryable precipitation history and weekly anomalies across cities like Kigali, Musanze, Rubavu, and Huye.
* **ML & Climate-Health Feature Pipelines:** Serves validated, deduplicated daily rainfall and temperature series as an upstream feature store for crop-yield forecasting, climate-risk modeling, and public-health early warning systems.

## Architecture

```text
Browser (127.0.0.1:3000 / localhost:3000)
  │
  ├──► Nginx (Alpine, port 3000) ──► React 19 + Vite + Tailwind v4 Dashboard
  │
  └──► Gunicorn (3 UvicornWorker processes, 127.0.0.1:8000) ──► FastAPI (/api/v1)
                                                                     │
                                                ┌────────────────────┴────────────────────┐
                                                ▼                                         ▼
                                     PostgreSQL 16 (Alpine)                        Redis 7 (Alpine)
                                 (users, locations, observations,           (monthly summary cache,
                                  ingestion_runs, alerts, weekly_reports)    login rate limits, JWT
                                                ▲                            denylist, ARQ job queue)
                                                │                                         ▲
                                                └────────── ARQ Worker + Cron ────────────┘
                                                                     │
                                                      ┌──────────────┴──────────────┐
                                                      ▼                             ▼
                                             Open-Meteo Archive              NASA POWER Daily
```

## Project Layout

```text
rainwatch/
├── backend/
│   ├── app/
│   │   ├── main.py                  # App factory, lifespan (idempotent admin seed + ARQ pool), CORS
│   │   ├── api/v1/
│   │   │   ├── auth.py              # Register, rate-limited login, refresh, logout revocation
│   │   │   ├── locations.py         # Role-guarded CRUD + 202 async ingestion trigger
│   │   │   ├── observations.py      # Date-filtered observations + Redis-cached monthly summary
│   │   │   ├── alerts.py            # Heavy rain & dry spell alert queries
│   │   │   ├── reports.py           # Latest weekly report + public unauthenticated /demo
│   │   │   └── health.py            # /health liveness & /ready dependency readiness probes
│   │   ├── core/
│   │   │   ├── config.py            # Pydantic v2 settings from environment / .env
│   │   │   ├── errors.py            # Unified JSON error contract (AppError, 422, 500)
│   │   │   ├── logging.py           # Structlog JSON logging + X-Request-ID middleware
│   │   │   ├── redis.py             # Async Redis client, fixed-window rate limiter, denylist
│   │   │   └── security.py          # Argon2 password hashing + HS256 JWT & RBAC dependencies
│   │   ├── db/
│   │   │   ├── models.py            # SQLAlchemy 2.0 async models & unique constraints
│   │   │   └── session.py           # Async engine (pool_size=10, max_overflow=5) & session
│   │   ├── schemas/                 # Pydantic v2 request/response schemas
│   │   ├── services/
│   │   │   ├── ingestion.py         # Open-Meteo & NASA POWER fetchers, validation, upserts
│   │   │   ├── anomalies.py         # Pure heavy-rain & dry-spell detectors + DB persistence
│   │   │   └── reports.py           # ISO-week rainfall aggregation vs. historical average
│   │   └── workers/
│   │       └── tasks.py             # ARQ tasks (ingest_location, ingest_all, build_weekly_report)
│   ├── migrations/                  # Async Alembic schema migrations
│   ├── tests/
│   │   ├── conftest.py              # Real PostgreSQL (rainwatch_test) & Redis fixtures
│   │   └── test_api.py              # 6 integration & unit tests (auth, RBAC, 429, idempotency)
│   ├── alembic.ini
│   ├── Dockerfile                   # Multi-stage Python 3.12-slim build running as non-root appuser
│   ├── pyproject.toml               # Pytest & pytest-asyncio configuration
│   └── requirements.txt             # Pinned production dependencies
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── PrecipChart.jsx      # 14-day SVG bar + area precipitation chart
│   │   │   └── AddLocationModal.jsx # Modal with Rwandan station presets & 30-day backfill trigger
│   │   ├── hooks/
│   │   │   └── useRainWatch.js      # Live FastAPI client hook, JWT session state & ARQ sync triggers
│   │   ├── App.jsx                  # RainWatch Telemetry dashboard (station cards, source toggle, rollups, alerts)
│   │   ├── index.css                # Tailwind v4 @theme design tokens
│   │   └── main.jsx
│   ├── Dockerfile                   # Multi-stage Node 22 build -> Nginx 1.27 Alpine static server
│   ├── nginx.conf                   # SPA routing & static asset caching
│   ├── package.json
│   └── vite.config.js
├── .github/workflows/ci.yml         # GitHub Actions CI with Postgres 16 & Redis 7 services
├── .env.example                     # Environment template
├── docker-compose.yml               # 5-service stack: db, redis, api, worker, frontend
└── README.md
```

## Frontend Dashboard Features

* **Public Telemetry View (No Login Required):** Loads live system health (`DB: ok | Redis: ok`) and `/api/v1/demo` station snapshots, precipitation charts, and anomaly alerts immediately on load.
* **Authenticated Analyst / Admin Workspace:** Sign in from the top bar to switch between **Open-Meteo** and **NASA POWER** time series, inspect **Redis-cached Monthly Rollups**, view the latest **Weekly Comparative Report**, register new monitoring stations with Rwandan presets, and trigger 30-day background ARQ ingestion jobs.

## API Endpoints

| Method | Endpoint | Auth / Role | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | Public | Process liveness probe |
| `GET` | `/ready` | Public | Readiness probe verifying PostgreSQL (`SELECT 1`) and Redis (`PING`) |
| `GET` | `/api/v1/demo` | Public | Read-only snapshot of last 7 days of rainfall and recent alerts |
| `POST` | `/api/v1/auth/register` | Public | Register a new `viewer` account (Argon2 password hash) |
| `POST` | `/api/v1/auth/login` | Public (5/min IP limit) | Issue short-lived access JWT (15m) and refresh JWT (7d) |
| `POST` | `/api/v1/auth/refresh` | Refresh Token | Issue a new access JWT unless refresh `jti` is revoked |
| `POST` | `/api/v1/auth/logout` | Refresh Token | Revoke refresh token `jti` in Redis for its remaining TTL |
| `GET` | `/api/v1/locations` | `viewer`, `analyst`, `admin` | List monitored locations |
| `POST` | `/api/v1/locations` | `admin` | Create a monitored location |
| `PATCH` | `/api/v1/locations/{id}` | `admin` | Partially update a location |
| `DELETE` | `/api/v1/locations/{id}` | `admin` | Delete a location and cascade its observations |
| `POST` | `/api/v1/locations/{id}/ingest` | `admin` | Enqueue background ingestion (`202 Accepted`) for both sources |
| `GET` | `/api/v1/locations/{id}/observations` | `viewer`, `analyst`, `admin` | Query daily observations filtered by `start`, `end`, and `source` |
| `GET` | `/api/v1/locations/{id}/summary/monthly` | `viewer`, `analyst`, `admin` | Monthly precipitation totals & rainy-day counts (Redis cached, 3000s TTL) |
| `GET` | `/api/v1/alerts` | `viewer`, `analyst`, `admin` | List detected heavy-rain and dry-spell alerts |
| `GET` | `/api/v1/reports/latest` | `viewer`, `analyst`, `admin` | Fetch the latest Monday weekly rainfall report vs. historical average |

## Data Sources & Attribution

* **Open-Meteo Archive API** (Primary): Daily `precipitation_sum`, `temperature_2m_max`, and `temperature_2m_min`. Weather data by [Open-Meteo.com](https://open-meteo.com/) licensed under **CC BY 4.0** (free for non-commercial use; attribution required).
* **NASA POWER Daily API** (Secondary cross-check): Daily `PRECTOTCORR`, `T2M_MAX`, and `T2M_MIN` (`-999` missing sentinel normalized to `NULL`) via NASA Langley Research Center's POWER Project.

## Quickstart

### 1. Boot the Full Stack (Linux / macOS / WSL2)

```bash
git clone [https://github.com/elthiero/rainwatch.git](https://github.com/elthiero/rainwatch.git) && cd rainwatch
cp .env.example .env
# Edit .env to set SECRET_KEY, ADMIN_EMAIL, ADMIN_PASSWORD, and:
# ALLOWED_ORIGINS=["http://localhost:3000","[http://127.0.0.1:3000](http://127.0.0.1:3000)"]
docker compose up -d --build
docker compose run --rm api alembic upgrade head
docker compose restart api
```

Once running:

* **Frontend Dashboard:** `http://127.0.0.1:3000` (or `http://localhost:3000`)
* **Interactive API Docs (Swagger):** `http://127.0.0.1:8000/docs`
* **Readiness Probe:** `http://127.0.0.1:8000/ready`

### 2. Seed Starter Locations & Trigger Ingestion

**Linux / macOS / Git Bash:**

```bash
TOKEN=$(curl -s -X POST [http://127.0.0.1:8000/api/v1/auth/login](http://127.0.0.1:8000/api/v1/auth/login) \
  -d "username=admin@rainwatch.local&password=<your-admin-password>" \
  | python3 -c "import sys, json; print(json.load(sys.stdin)['access_token'])")

for loc in \
  '{"name":"Kigali","latitude":-1.944,"longitude":30.062}' \
  '{"name":"Musanze","latitude":-1.500,"longitude":29.634}' \
  '{"name":"Rubavu","latitude":-1.703,"longitude":29.256}' \
  '{"name":"Huye","latitude":-2.597,"longitude":29.739}'; do
  curl -s -X POST [http://127.0.0.1:8000/api/v1/locations](http://127.0.0.1:8000/api/v1/locations) \
    -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d "$loc"
done

for id in 1 2 3 4; do
  curl -s -X POST "[http://127.0.0.1:8000/api/v1/locations/$](http://127.0.0.1:8000/api/v1/locations/$){id}/ingest?days_back=30" \
    -H "Authorization: Bearer $TOKEN"
done
```

*(You can also sign in on the frontend dashboard at `http://127.0.0.1:3000` and use the **+ Add Location** modal with one-click Rwandan station presets and automatic 30-day backfill.)*

## Running Tests

Backend integration and unit tests run with `pytest` and `pytest-asyncio` against PostgreSQL and Redis:

```bash
docker compose run --rm api pytest -v
```

## Decisions & Trade-offs

* **ARQ instead of Celery:** RainWatch is built end-to-end on `asyncio` (`FastAPI`, `SQLAlchemy 2.0 asyncpg`, `httpx`, `redis.asyncio`). ARQ runs natively on the same event loop model and shares the existing Redis container for both cron jobs (`02:30` daily ingestion, `06:00` Monday weekly reports) and on-demand jobs. *When to change:* Move to Celery or Temporal when workflows require multi-step DAG dependencies or non-Python workers.
* **PostgreSQL instead of a dedicated Time-Series DB:** A composite unique constraint `uq_obs_loc_date_source` on `(location_id, obs_date, source)` enforces idempotent `ON CONFLICT DO UPDATE` upserts while providing a B-tree index for location + date-range queries without maintaining a second database engine. *When to change:* Partition `observations` by year or adopt TimescaleDB hypertables once row counts reach hundreds of millions.
* **Connection Pool Sizing:** Each Gunicorn worker configures `pool_size=10` and `max_overflow=5` (up to 15 connections per process). Across 3 Gunicorn workers plus the ARQ worker, peak connections stay well below PostgreSQL's default 100-connection limit.
* **Alpine Container Footprint:** Using `postgres:16-alpine`, `redis:7-alpine`, `nginx:1.27-alpine`, and a multi-stage `python:3.12-slim` image keeps the entire five-service stack under ~870 MB on disk.
* **Dual-Source Storage (`source` column):** Open-Meteo and NASA POWER can diverge due to grid resolution and reanalysis vs. satellite modeling. Storing both rows side-by-side preserves auditability instead of silently discarding one provider.

## Limitations & Production Notes

* **Reverse Proxy / TLS:** `docker-compose.yml` binds the frontend to `127.0.0.1:3000` and the API to `127.0.0.1:8000` with Gunicorn configured with `--forwarded-allow-ips 127.0.0.1`, ready to sit behind a host-level reverse proxy (such as Nginx + Certbot) for HTTPS termination when deployed to a public VPS. When deploying to a custom domain, set `VITE_API_URL` before rebuilding the `frontend` image and add the domain to `ALLOWED_ORIGINS`.
* **Non-commercial license:** Open-Meteo's free tier is limited to non-commercial use; commercial deployment requires a paid Open-Meteo plan.
* **Fixed anomaly thresholds:** Heavy rain (`>= 50.0 mm/day`) and dry spells (`>= 10 consecutive days < 1.0 mm`) currently use fixed thresholds rather than location-specific seasonal percentiles.
* **Archive lag:** Open-Meteo's historical archive lags behind real time by a few days; recent days can be supplemented via Open-Meteo's forecast endpoint (`past_days`).
