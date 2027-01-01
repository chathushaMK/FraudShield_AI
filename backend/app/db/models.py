"""
SQLAlchemy ORM models for FraudShield AI.

Uses portable SQLAlchemy types (String, Float, Integer, Boolean, Text, JSON)
so the exact same schema runs cleanly on both SQLite (Task 4) and PostgreSQL
(Task 5).
"""
from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import Boolean, Float, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base


def utcnow_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class UserRow(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    email: Mapped[str] = mapped_column(String(180), unique=True, index=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[str] = mapped_column(String(32), nullable=False, default="analyst")
    title: Mapped[str] = mapped_column(String(120), nullable=False, default="Fraud Analyst")
    department: Mapped[str] = mapped_column(String(120), nullable=False, default="Fraud Operations")
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="active")
    mfa_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    last_active: Mapped[str] = mapped_column(String(64), nullable=False, default=utcnow_iso)
    created_at: Mapped[str] = mapped_column(String(64), nullable=False, default=utcnow_iso)


class TransactionRow(Base):
    __tablename__ = "transactions"

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    amount: Mapped[float] = mapped_column(Float, nullable=False)
    currency: Mapped[str] = mapped_column(String(8), nullable=False, default="USD")
    timestamp: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    time_sec: Mapped[float] = mapped_column(Float, nullable=False)
    features: Mapped[list[float]] = mapped_column(JSON, nullable=False)
    risk_score: Mapped[int] = mapped_column(Integer, index=True, nullable=False)
    risk_level: Mapped[str] = mapped_column(String(24), index=True, nullable=False)
    status: Mapped[str] = mapped_column(String(32), index=True, nullable=False)
    prediction_label: Mapped[str] = mapped_column(String(24), nullable=False)
    prediction_probability: Mapped[float] = mapped_column(Float, nullable=False)
    prediction_model: Mapped[str] = mapped_column(String(64), nullable=False)
    prediction_threshold: Mapped[float] = mapped_column(Float, nullable=False)
    merchant: Mapped[str] = mapped_column(String(160), nullable=False)
    merchant_category: Mapped[str] = mapped_column(String(80), nullable=False)
    channel: Mapped[str] = mapped_column(String(40), nullable=False)
    location: Mapped[str] = mapped_column(String(120), nullable=False)
    card_last4: Mapped[str] = mapped_column(String(8), nullable=False)
    anomaly_score: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)


class PredictionLogRow(Base):
    __tablename__ = "prediction_logs"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    transaction_id: Mapped[str | None] = mapped_column(String(32), nullable=True, index=True)
    amount: Mapped[float] = mapped_column(Float, nullable=False)
    time_sec: Mapped[float] = mapped_column(Float, nullable=False)
    model_name: Mapped[str] = mapped_column(String(64), nullable=False)
    threshold: Mapped[float] = mapped_column(Float, nullable=False)
    probability: Mapped[float] = mapped_column(Float, nullable=False)
    label: Mapped[str] = mapped_column(String(24), nullable=False)
    risk_score: Mapped[int] = mapped_column(Integer, nullable=False)
    risk_level: Mapped[str] = mapped_column(String(24), nullable=False)
    anomaly_score: Mapped[float] = mapped_column(Float, nullable=False)
    latency_ms: Mapped[float] = mapped_column(Float, nullable=False)
    top_factors: Mapped[list[dict]] = mapped_column(JSON, nullable=False)
    requested_by: Mapped[str | None] = mapped_column(String(180), nullable=True)
    analyzed_at: Mapped[str] = mapped_column(String(64), nullable=False, default=utcnow_iso)


class InvestigationCaseRow(Base):
    __tablename__ = "investigation_cases"

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    transaction_id: Mapped[str] = mapped_column(
        String(32), ForeignKey("transactions.id"), index=True, nullable=False
    )
    merchant: Mapped[str] = mapped_column(String(160), nullable=False)
    amount: Mapped[float] = mapped_column(Float, nullable=False)
    risk_score: Mapped[int] = mapped_column(Integer, nullable=False)
    priority: Mapped[str] = mapped_column(String(24), nullable=False)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="open")
    assignee: Mapped[str] = mapped_column(String(120), nullable=False)
    created_at: Mapped[str] = mapped_column(String(64), nullable=False, default=utcnow_iso)
    updated_at: Mapped[str] = mapped_column(String(64), nullable=False, default=utcnow_iso)
    summary: Mapped[str] = mapped_column(Text, nullable=False)

    notes: Mapped[list[CaseNoteRow]] = relationship(
        "CaseNoteRow",
        back_populates="case",
        cascade="all, delete-orphan",
        order_by="CaseNoteRow.created_at",
    )


class CaseNoteRow(Base):
    __tablename__ = "case_notes"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    case_id: Mapped[str] = mapped_column(
        String(32), ForeignKey("investigation_cases.id"), index=True, nullable=False
    )
    author: Mapped[str] = mapped_column(String(120), nullable=False)
    created_at: Mapped[str] = mapped_column(String(64), nullable=False, default=utcnow_iso)
    content: Mapped[str] = mapped_column(Text, nullable=False)

    case: Mapped[InvestigationCaseRow] = relationship(
        "InvestigationCaseRow", back_populates="notes"
    )


class AuditLogRow(Base):
    __tablename__ = "audit_logs"

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    timestamp: Mapped[str] = mapped_column(String(64), index=True, nullable=False, default=utcnow_iso)
    actor_name: Mapped[str] = mapped_column(String(120), nullable=False)
    actor_email: Mapped[str] = mapped_column(String(180), nullable=False)
    actor_role: Mapped[str] = mapped_column(String(32), nullable=False)
    category: Mapped[str] = mapped_column(String(40), nullable=False)
    action: Mapped[str] = mapped_column(String(200), nullable=False)
    resource: Mapped[str] = mapped_column(String(160), nullable=False)
    severity: Mapped[str] = mapped_column(String(24), nullable=False)
    ip_address: Mapped[str] = mapped_column(String(64), nullable=False, default="127.0.0.1")
    details: Mapped[str] = mapped_column(Text, nullable=False)


class ModelRegistryRow(Base):
    __tablename__ = "model_registry"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    name: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    version: Mapped[str] = mapped_column(String(40), nullable=False)
    stage: Mapped[str] = mapped_column(String(24), nullable=False)
    traffic_percent: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    inference_ms: Mapped[float] = mapped_column(Float, nullable=False, default=1.0)
    artifact_size_mb: Mapped[float] = mapped_column(Float, nullable=False, default=0.5)
    last_deployed: Mapped[str] = mapped_column(String(64), nullable=False, default=utcnow_iso)
    dataset_version: Mapped[str] = mapped_column(String(64), nullable=False, default="creditcard-2026.12")
    owner: Mapped[str] = mapped_column(String(120), nullable=False, default="Risk Engineering")
    auto_rollback_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)


class TrainingExperimentRow(Base):
    __tablename__ = "training_experiments"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    model: Mapped[str] = mapped_column(String(64), nullable=False)
    started_at: Mapped[str] = mapped_column(String(64), nullable=False, default=utcnow_iso)
    duration_min: Mapped[float] = mapped_column(Float, nullable=False, default=1.0)
    dataset_version: Mapped[str] = mapped_column(String(64), nullable=False, default="creditcard-2026.12")
    sampling: Mapped[str] = mapped_column(String(80), nullable=False)
    f1: Mapped[float | None] = mapped_column(Float, nullable=True)
    roc_auc: Mapped[float | None] = mapped_column(Float, nullable=True)
    pr_auc: Mapped[float | None] = mapped_column(Float, nullable=True)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="candidate")
    notes: Mapped[str] = mapped_column(Text, nullable=False, default="")


class SystemConfigRow(Base):
    __tablename__ = "system_config"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, default=1)
    api_base_url: Mapped[str] = mapped_column(String(255), nullable=False, default="http://localhost:8000")
    api_rate_limit_per_min: Mapped[int] = mapped_column(Integer, nullable=False, default=1200)
    webhook_url: Mapped[str] = mapped_column(String(255), nullable=False, default="https://hooks.fraudshield.internal/alerts")
    webhook_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    strict_rbac_enforcement: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    session_timeout_min: Mapped[int] = mapped_column(Integer, nullable=False, default=60)
    audit_retention_days: Mapped[int] = mapped_column(Integer, nullable=False, default=365)
    auto_block_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    realtime_scoring_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    maintenance_mode: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    default_transaction_disposition: Mapped[str] = mapped_column(String(32), nullable=False, default="under_review")


class NotificationRow(Base):
    __tablename__ = "notifications"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    type: Mapped[str] = mapped_column(String(32), nullable=False)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[str] = mapped_column(String(64), nullable=False, default=utcnow_iso)
    read: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    transaction_id: Mapped[str | None] = mapped_column(String(32), nullable=True)
    link: Mapped[str | None] = mapped_column(String(200), nullable=True)
