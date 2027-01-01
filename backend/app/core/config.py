"""Application configuration loaded from environment variables / backend/.env."""
from __future__ import annotations

from dataclasses import dataclass, field
import os
from pathlib import Path

from dotenv import load_dotenv

BACKEND_ROOT = Path(__file__).resolve().parents[2]
PROJECT_ROOT = BACKEND_ROOT.parent

# Load backend/.env if present (never overrides already-exported env vars)
load_dotenv(BACKEND_ROOT / ".env", override=False)


def _parse_bool(raw: str | None, default: bool) -> bool:
    if raw is None:
        return default
    return raw.strip().lower() in {"1", "true", "yes", "on"}


def _parse_csv(raw: str | None, default: list[str]) -> list[str]:
    if not raw:
        return list(default)
    return [item.strip() for item in raw.split(",") if item.strip()]


@dataclass(frozen=True)
class Settings:
    app_name: str = field(
        default_factory=lambda: os.getenv("APP_NAME", "FraudShield AI API")
    )
    app_env: str = field(
        default_factory=lambda: os.getenv("APP_ENV", "development")
    )
    api_v1_prefix: str = field(
        default_factory=lambda: os.getenv("API_V1_PREFIX", "/api/v1")
    )
    jwt_secret_key: str = field(
        default_factory=lambda: os.getenv(
            "JWT_SECRET_KEY", "fraudshield-dev-secret-change-in-production"
        )
    )
    jwt_access_token_expire_minutes: int = field(
        default_factory=lambda: int(
            os.getenv("JWT_ACCESS_TOKEN_EXPIRE_MINUTES", "480")
        )
    )
    cors_origins: list[str] = field(
        default_factory=lambda: _parse_csv(
            os.getenv("CORS_ORIGINS"),
            [
                "http://localhost:5173",
                "http://127.0.0.1:5173",
                "http://localhost:5174",
                "http://127.0.0.1:5174",
            ],
        )
    )
    database_url: str = field(
        default_factory=lambda: os.getenv(
            "DATABASE_URL",
            f"sqlite:///{(BACKEND_ROOT / 'fraudshield.db').as_posix()}",
        )
    )
    ml_artifact_dir: Path = field(
        default_factory=lambda: Path(
            os.getenv(
                "ML_ARTIFACT_DIR",
                str(PROJECT_ROOT / "ml_engine" / "artifacts"),
            )
        )
    )
    ml_test_csv_path: Path = field(
        default_factory=lambda: Path(
            os.getenv(
                "ML_TEST_CSV_PATH",
                str(PROJECT_ROOT / "ml_engine" / "data" / "processed" / "test.csv"),
            )
        )
    )
    seed_demo_data: bool = field(
        default_factory=lambda: _parse_bool(os.getenv("SEED_DEMO_DATA"), True)
    )


settings = Settings()
