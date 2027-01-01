"""
Idempotent database seeder for FraudShield AI.

Seeds:
  - Default RBAC accounts (admin@fraudshield.ai / Admin123!, analyst@fraudshield.ai / Analyst123!)
  - Initial transactions sampled from held-out test.csv and scored by the real Task 3 ML engine
  - Model registry & experiment history aligned with real Task 2 evaluation outputs
  - Initial investigation cases, audit logs, system config, and notifications
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from pathlib import Path
import random

import pandas as pd
from sqlalchemy.orm import Session

from ..core.config import settings
from ..core.ml_service import get_ml_engine
from ..core.security import hash_password
from .models import (
    AuditLogRow,
    CaseNoteRow,
    InvestigationCaseRow,
    ModelRegistryRow,
    NotificationRow,
    SystemConfigRow,
    TrainingExperimentRow,
    TransactionRow,
    UserRow,
)

MERCHANTS = [
    ("Apex Electronics", "Electronics", "Online", "New York, US"),
    ("Nordic Air Cargo", "Travel", "Online", "London, UK"),
    ("Metro Fuel #408", "Fuel & Transit", "Card Present", "Chicago, US"),
    ("CloudScale Hosting", "SaaS & Cloud", "Online", "San Francisco, US"),
    ("Global Luxury Watches", "Jewelry", "Online", "Zurich, CH"),
    ("GreenLeaf Groceries", "Supermarket", "Card Present", "Austin, US"),
    ("SwiftPay Transfer", "Money Transfer", "Mobile Wallet", "Singapore, SG"),
    ("Skyline Hotel Group", "Hospitality", "Card Present", "Toronto, CA"),
    ("Downtown ATM #19", "Cash Advance", "ATM", "Miami, US"),
    ("HyperMart Retail", "Department Store", "Mobile Wallet", "Seattle, US"),
]

PCA_COLS = [f"V{i}" for i in range(1, 29)]


def _iso_hours_ago(hours: float) -> str:
    return (datetime.now(timezone.utc) - timedelta(hours=hours)).isoformat()


def _iso_days_ago(days: float) -> str:
    return (datetime.now(timezone.utc) - timedelta(days=days)).isoformat()


def seed_database(db: Session) -> None:
    """Seed initial records only if tables are empty."""
    _seed_users(db)
    _seed_system_config(db)
    _seed_model_registry_and_experiments(db)
    _seed_transactions(db)
    _seed_cases(db)
    _seed_notifications(db)
    _seed_audit_logs(db)


def _seed_users(db: Session) -> None:
    if db.query(UserRow).count() > 0:
        return

    admin_hash = hash_password("Admin123!")
    analyst_hash = hash_password("Analyst123!")

    users = [
        UserRow(
            id="USR-1001",
            name="Elena Vance",
            email="admin@fraudshield.ai",
            password_hash=admin_hash,
            role="admin",
            title="Platform Security Admin",
            department="Risk Engineering",
            status="active",
            mfa_enabled=True,
            last_active=_iso_hours_ago(0.2),
            created_at=_iso_days_ago(320),
        ),
        UserRow(
            id="USR-1002",
            name="Marcus Chen",
            email="analyst@fraudshield.ai",
            password_hash=analyst_hash,
            role="analyst",
            title="Senior Fraud Analyst",
            department="Fraud Operations",
            status="active",
            mfa_enabled=True,
            last_active=_iso_hours_ago(0.5),
            created_at=_iso_days_ago(245),
        ),
        UserRow(
            id="USR-1003",
            name="Priya Nair",
            email="priya.nair@fraudshield.ai",
            password_hash=analyst_hash,
            role="analyst",
            title="Fraud Investigator",
            department="Fraud Operations",
            status="active",
            mfa_enabled=True,
            last_active=_iso_hours_ago(2),
            created_at=_iso_days_ago(190),
        ),
        UserRow(
            id="USR-1004",
            name="David Morales",
            email="d.morales@fraudshield.ai",
            password_hash=admin_hash,
            role="admin",
            title="ML Operations Lead",
            department="Risk Engineering",
            status="active",
            mfa_enabled=True,
            last_active=_iso_hours_ago(5),
            created_at=_iso_days_ago(280),
        ),
        UserRow(
            id="USR-1005",
            name="Sophia Alverez",
            email="s.alverez@fraudshield.ai",
            password_hash=analyst_hash,
            role="analyst",
            title="Alert Triage Specialist",
            department="Fraud Operations",
            status="active",
            mfa_enabled=False,
            last_active=_iso_hours_ago(9),
            created_at=_iso_days_ago(110),
        ),
    ]
    db.add_all(users)
    db.commit()


def _seed_system_config(db: Session) -> None:
    if db.get(SystemConfigRow, 1) is not None:
        return
    db.add(SystemConfigRow(id=1))
    db.commit()


def _seed_model_registry_and_experiments(db: Session) -> None:
    engine = get_ml_engine()
    perf = engine.get_model_performance()
    iforest = engine.get_isolation_forest_info()

    if db.query(ModelRegistryRow).count() == 0:
        prod_name = engine.production_model_name
        registry_rows: list[ModelRegistryRow] = []
        for idx, model_entry in enumerate(perf.get("models", []), start=1):
            artifact_file = Path(settings.ml_artifact_dir) / model_entry.get("artifact", "")
            size_mb = (
                round(artifact_file.stat().st_size / (1024 * 1024), 3)
                if artifact_file.exists()
                else 0.5
            )
            is_prod = model_entry["name"] == prod_name
            registry_rows.append(
                ModelRegistryRow(
                    id=f"MDL-{idx:03d}",
                    name=model_entry["name"],
                    version=model_entry.get("version", "v1.0.0"),
                    stage="production" if is_prod else "shadow",
                    traffic_percent=100 if is_prod else 0,
                    inference_ms=float(model_entry.get("inferenceMs", 5.0)),
                    artifact_size_mb=size_mb,
                    last_deployed=model_entry.get("lastTrained", _iso_days_ago(1)),
                    dataset_version="creditcard-2026.12",
                    owner="Risk Engineering",
                    auto_rollback_enabled=True,
                )
            )

        if iforest:
            if_file = Path(settings.ml_artifact_dir) / iforest.get("artifact", "isolation_forest.joblib")
            if_size = (
                round(if_file.stat().st_size / (1024 * 1024), 3)
                if if_file.exists()
                else 1.0
            )
            registry_rows.append(
                ModelRegistryRow(
                    id="MDL-004",
                    name="Isolation Forest",
                    version=iforest.get("version", "iforest-v1.0.0"),
                    stage="production",
                    traffic_percent=100,
                    inference_ms=2.5,
                    artifact_size_mb=if_size,
                    last_deployed=iforest.get("lastTrained", _iso_days_ago(1)),
                    dataset_version="creditcard-2026.12",
                    owner="Risk Engineering",
                    auto_rollback_enabled=True,
                )
            )
        db.add_all(registry_rows)
        db.commit()

    if db.query(TrainingExperimentRow).count() == 0:
        prod_name = engine.production_model_name
        exp_rows: list[TrainingExperimentRow] = []
        sampling_map = {
            "XGBoost": "scale_pos_weight=578.3",
            "Random Forest": "balanced_subsample",
            "Logistic Regression": "class_weight=balanced",
        }
        for idx, model_entry in enumerate(perf.get("models", []), start=1045):
            metrics = model_entry.get("metrics", {})
            is_prod = model_entry["name"] == prod_name
            exp_rows.append(
                TrainingExperimentRow(
                    id=f"EXP-{idx}",
                    model=model_entry["name"],
                    started_at=model_entry.get("lastTrained", _iso_days_ago(1)),
                    duration_min=1.2 if model_entry["name"] == "XGBoost" else 0.8,
                    dataset_version="creditcard-2026.12",
                    sampling=sampling_map.get(model_entry["name"], "stratified"),
                    f1=metrics.get("f1"),
                    roc_auc=metrics.get("rocAuc"),
                    pr_auc=metrics.get("prAuc"),
                    status="deployed" if is_prod else "candidate",
                    notes=f"Validation-tuned threshold = {model_entry.get('selectedThreshold', 0.5):.4f}",
                )
            )
        db.add_all(exp_rows)
        db.commit()


def _seed_transactions(db: Session) -> None:
    if db.query(TransactionRow).count() > 0:
        return

    rng = random.Random(42)
    engine = get_ml_engine()

    payloads: list[dict] = []
    if settings.ml_test_csv_path.exists():
        test_df = pd.read_csv(settings.ml_test_csv_path)
        legit_sample = test_df[test_df["Class"] == 0].sample(n=45, random_state=42)
        fraud_sample = test_df[test_df["Class"] == 1].sample(n=15, random_state=42)
        combined = pd.concat([legit_sample, fraud_sample], ignore_index=True)
        combined = combined.sample(frac=1.0, random_state=42).reset_index(drop=True)
        for _, row in combined.iterrows():
            payloads.append(
                {
                    "time": float(row["Time"]),
                    "amount": float(row["Amount"]),
                    "features": [float(row[c]) for c in PCA_COLS],
                }
            )
    else:
        # Fallback if test.csv is unavailable
        for idx in range(30):
            is_high = idx % 5 == 0
            feats = [rng.gauss(0.0, 1.0) for _ in range(28)]
            if is_high:
                feats[13] = -5.5
                feats[11] = -4.2
                feats[9] = -3.4
                feats[3] = 3.8
            payloads.append(
                {
                    "time": float(10000 + idx * 1800),
                    "amount": round(rng.uniform(15.0, 2400.0), 2),
                    "features": feats,
                }
            )

    predictions = engine.predict_batch(payloads, include_shap=False)
    rows: list[TransactionRow] = []
    for idx, (payload, pred) in enumerate(zip(payloads, predictions), start=1):
        merchant, category, channel, location = MERCHANTS[idx % len(MERCHANTS)]
        days_back = round(rng.uniform(0.1, 28.5), 2)
        rows.append(
            TransactionRow(
                id=f"TXN-{100000 + idx}",
                amount=round(payload["amount"], 2),
                currency="USD",
                timestamp=_iso_days_ago(days_back),
                time_sec=payload["time"],
                features=payload["features"],
                risk_score=pred.riskScore,
                risk_level=pred.riskLevel,
                status=pred.recommendedStatus,
                prediction_label=pred.label,
                prediction_probability=pred.probability,
                prediction_model=pred.model,
                prediction_threshold=pred.threshold,
                merchant=merchant,
                merchant_category=category,
                channel=channel,
                location=location,
                card_last4=f"{rng.randint(1000, 9999)}",
                anomaly_score=pred.anomalyScore,
            )
        )

    db.add_all(rows)
    db.commit()


def _seed_cases(db: Session) -> None:
    if db.query(InvestigationCaseRow).count() > 0:
        return

    high_risk_txns = (
        db.query(TransactionRow)
        .filter(TransactionRow.risk_score >= 60)
        .order_by(TransactionRow.risk_score.desc())
        .limit(4)
        .all()
    )
    statuses = ["open", "in_progress", "escalated", "resolved_fraud"]
    assignees = ["Marcus Chen", "Priya Nair", "Marcus Chen", "Sophia Alverez"]

    for idx, txn in enumerate(high_risk_txns, start=101):
        case_id = f"CASE-{idx}"
        case = InvestigationCaseRow(
            id=case_id,
            title=f"High-risk {txn.channel} alert at {txn.merchant}",
            transaction_id=txn.id,
            merchant=txn.merchant,
            amount=txn.amount,
            risk_score=txn.risk_score,
            priority="critical" if txn.risk_score >= 85 else "high",
            status=statuses[(idx - 101) % len(statuses)],
            assignee=assignees[(idx - 101) % len(assignees)],
            created_at=_iso_hours_ago((idx - 100) * 6),
            updated_at=_iso_hours_ago((idx - 100) * 2),
            summary=(
                f"Model {txn.prediction_model} scored transaction {txn.id} at "
                f"risk {txn.risk_score}/100 (probability {txn.prediction_probability:.4f}, "
                f"anomaly {txn.anomaly_score:.3f})."
            ),
            notes=[
                CaseNoteRow(
                    id=f"NOTE-{idx}-1",
                    author=assignees[(idx - 101) % len(assignees)],
                    created_at=_iso_hours_ago((idx - 100) * 3),
                    content="Initial SHAP feature review completed; verifying cardholder history.",
                )
            ],
        )
        db.add(case)
    db.commit()


def _seed_notifications(db: Session) -> None:
    if db.query(NotificationRow).count() > 0:
        return

    top_txn = (
        db.query(TransactionRow)
        .order_by(TransactionRow.risk_score.desc())
        .first()
    )
    rows = [
        NotificationRow(
            id="NTF-1001",
            type="fraud",
            title="Critical fraud score detected",
            message=(
                f"Transaction {top_txn.id} scored {top_txn.risk_score}/100 "
                f"via {top_txn.prediction_model}."
                if top_txn
                else "High-risk transaction flagged by production classifier."
            ),
            created_at=_iso_hours_ago(0.5),
            read=False,
            transaction_id=top_txn.id if top_txn else None,
            link="/analyst/transactions",
        ),
        NotificationRow(
            id="NTF-1002",
            type="model",
            title="Production model verified",
            message="XGBoost (xgb-v1.0.0) active with validation-tuned threshold 0.9609.",
            created_at=_iso_hours_ago(4),
            read=False,
            link="/admin/models",
        ),
        NotificationRow(
            id="NTF-1003",
            type="anomaly",
            title="Isolation Forest monitoring active",
            message="Unsupervised anomaly scoring enabled with threshold 0.6191.",
            created_at=_iso_hours_ago(12),
            read=True,
            link="/analyst/anomalies",
        ),
    ]
    db.add_all(rows)
    db.commit()


def _seed_audit_logs(db: Session) -> None:
    if db.query(AuditLogRow).count() > 0:
        return

    rows = [
        AuditLogRow(
            id="AUD-9001",
            timestamp=_iso_hours_ago(6),
            actor_name="System",
            actor_email="system@fraudshield.ai",
            actor_role="system",
            category="model_ops",
            action="Loaded production ML inference artifacts",
            resource="model/xgboost",
            severity="info",
            ip_address="127.0.0.1",
            details="Loaded XGBoost, Random Forest, Logistic Regression, and Isolation Forest pipelines.",
        ),
        AuditLogRow(
            id="AUD-9002",
            timestamp=_iso_hours_ago(2),
            actor_name="Elena Vance",
            actor_email="admin@fraudshield.ai",
            actor_role="admin",
            category="configuration",
            action="Verified strict RBAC enforcement",
            resource="config/security",
            severity="info",
            ip_address="10.24.2.19",
            details="Admin governance endpoints locked to admin role; analyst workspace enabled.",
        ),
    ]
    db.add_all(rows)
    db.commit()
