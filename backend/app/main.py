from contextlib import asynccontextmanager
from arq import create_pool
from arq.connections import RedisSettings
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select

from app.api.v1 import alerts, auth, health, locations, observations, reports
from app.core.config import settings
from app.core.errors import register_handlers
from app.core.logging import configure_logging, request_context_middleware
from app.core.security import hash_password
from app.db.models import User
from app.db.session import SessionLocal

from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import ProgrammingError

configure_logging()


async def seed_admin() -> None:
    if not (settings.admin_email and settings.admin_password):
        return
    try:
        async with SessionLocal() as session:
            stmt = (
                insert(User)
                .values(
                    email=settings.admin_email,
                    password_hash=hash_password(settings.admin_password),
                    role="admin",
                )
                .on_conflict_do_nothing(index_elements=["email"])
            )
            await session.execute(stmt)
            await session.commit()
    except ProgrammingError:
        pass


@asynccontextmanager
async def lifespan(app: FastAPI):
    await seed_admin()
    app.state.arq_pool = await create_pool(
        RedisSettings.from_dsn(settings.redis_url)
    )
    yield
    await app.state.arq_pool.aclose()


app = FastAPI(
    title="RainWatch",
    version="1.0.0",
    description="Daily rainfall & temperature ingestion, anomaly alerts, and weekly reporting. Data attribution: Open-Meteo.com (CC BY 4.0) & NASA POWER.",
    lifespan=lifespan,
)
register_handlers(app)
app.middleware("http")(request_context_middleware)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
)

app.include_router(health.router, tags=["health"])
app.include_router(auth.router, prefix="/api/v1/auth", tags=["auth"])
app.include_router(locations.router, prefix="/api/v1/locations", tags=["locations"])
app.include_router(observations.router, prefix="/api/v1/locations", tags=["observations"])
app.include_router(alerts.router, prefix="/api/v1/alerts", tags=["alerts"])
app.include_router(reports.router, prefix="/api/v1", tags=["reports"])