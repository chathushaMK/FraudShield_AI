"""
FraudShield AI FastAPI Backend entrypoint (Task 4).

Run from the project root:
    .\ml_engine\venv\Scripts\python.exe -m uvicorn backend.app.main:app --reload --port 8000
"""
from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .core.config import settings
from .core.ml_service import get_ml_engine
from .db.database import SessionLocal, engine as db_engine, init_db
from .db.seed import seed_database
from .routers import admin, analyst, analytics, auth, models, predictions, transactions
from .schemas.api import HealthOut


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    # Warm up ML inference engine so first request has low latency
    get_ml_engine()
    if settings.seed_demo_data:
        db = SessionLocal()
        try:
            seed_database(db)
        finally:
            db.close()
    try:
        yield
    finally:
        db_engine.dispose()


def create_app() -> FastAPI:
    application = FastAPI(
        title=settings.app_name,
        version="1.0.0",
        description=(
            "FraudShield AI REST API providing JWT + RBAC authentication, "
            "real-time ML fraud scoring, SHAP explainability, anomaly monitoring, "
            "transaction management, admin governance, and analyst case workflows."
        ),
        lifespan=lifespan,
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @application.get("/health", response_model=HealthOut, tags=["Health"])
    def health() -> HealthOut:
        engine = get_ml_engine()
        db_kind = "postgresql" if "postgres" in settings.database_url else "sqlite"
        return HealthOut(
            status="ok",
            database=db_kind,
            ml_engine=engine.health(),
        )

    prefix = settings.api_v1_prefix
    application.include_router(auth.router, prefix=prefix)
    application.include_router(predictions.router, prefix=prefix)
    application.include_router(transactions.router, prefix=prefix)
    application.include_router(analytics.router, prefix=prefix)
    application.include_router(models.router, prefix=prefix)
    application.include_router(admin.router, prefix=prefix)
    application.include_router(analyst.router, prefix=prefix)

    return application


app = create_app()
