"""
Analytics, serialization, and ML-backed aggregation services.

Builds DashboardSummary, ReportResponse, AnomalyResponse, and
ModelPerformanceResponse directly from persisted database records and
real Task 2/3 ML evaluation artifacts.
"""
from __future__ import annotations

from collections import defaultdict
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy.orm import Session

from ..core.ml_service import get_ml_engine
from ..db.models import (
    AuditLogRow,
    InvestigationCaseRow,
    ModelRegistryRow,
    NotificationRow,
    SystemConfigRow,
    TrainingExperimentRow,
    TransactionRow,
    UserRow,
)
from ..core.security import make_initials
from ml_engine.inference import get_anomaly_severity
from ml_engine.inference.schemas import PCA_FEATURE_NAMES

STATUS_COLORS = {
    "Legitimate": "#16a34a",
    "Suspicious": "#f59e0b",
    "Under Review": "#f97316",
    "Fraudulent": "#dc2626",
}


def serialize_auth_user(user: UserRow) -> dict[str, Any]:
    return {
        "id": user.id,
        "name": user.name,
        "email": user.email,
        "role": user.role,
        "title": user.title,
        "department": user.department,
        "avatar_initials": make_initials(user.name),
    }


def serialize_managed_user(user: UserRow) -> dict[str, Any]:
    return {
        "id": user.id,
        "name": user.name,
        "email": user.email,
        "role": user.role,
        "title": user.title,
        "department": user.department,
        "status": user.status,
        "mfa_enabled": user.mfa_enabled,
        "last_active": user.last_active,
        "created_at": user.created_at,
    }


def serialize_transaction(row: TransactionRow) -> dict[str, Any]:
    return {
        "id": row.id,
        "amount": round(float(row.amount), 2),
        "currency": row.currency,
        "timestamp": row.timestamp,
        "time": float(row.time_sec),
        "features": list(row.features),
        "risk_score": int(row.risk_score),
        "risk_level": row.risk_level,
        "status": row.status,
        "prediction": {
            "label": row.prediction_label,
            "probability": round(float(row.prediction_probability), 6),
            "model": row.prediction_model,
            "threshold": float(row.prediction_threshold),
        },
        "merchant": row.merchant,
        "merchant_category": row.merchant_category,
        "channel": row.channel,
        "location": row.location,
        "card_last4": row.card_last4,
        "anomaly_score": round(float(row.anomaly_score), 4),
    }


def serialize_case(row: InvestigationCaseRow) -> dict[str, Any]:
    return {
        "id": row.id,
        "title": row.title,
        "transaction_id": row.transaction_id,
        "merchant": row.merchant,
        "amount": round(float(row.amount), 2),
        "risk_score": int(row.risk_score),
        "priority": row.priority,
        "status": row.status,
        "assignee": row.assignee,
        "created_at": row.created_at,
        "updated_at": row.updated_at,
        "summary": row.summary,
        "notes": [
            {
                "id": note.id,
                "author": note.author,
                "created_at": note.created_at,
                "content": note.content,
            }
            for note in row.notes
        ],
    }


def serialize_audit_log(row: AuditLogRow) -> dict[str, Any]:
    return {
        "id": row.id,
        "timestamp": row.timestamp,
        "actor_name": row.actor_name,
        "actor_email": row.actor_email,
        "actor_role": row.actor_role,
        "category": row.category,
        "action": row.action,
        "resource": row.resource,
        "severity": row.severity,
        "ip_address": row.ip_address,
        "details": row.details,
    }


def serialize_registry_item(row: ModelRegistryRow) -> dict[str, Any]:
    return {
        "id": row.id,
        "name": row.name,
        "version": row.version,
        "stage": row.stage,
        "traffic_percent": row.traffic_percent,
        "inference_ms": round(float(row.inference_ms), 2),
        "artifact_size_mb": round(float(row.artifact_size_mb), 3),
        "last_deployed": row.last_deployed,
        "dataset_version": row.dataset_version,
        "owner": row.owner,
        "auto_rollback_enabled": row.auto_rollback_enabled,
    }


def serialize_system_config(row: SystemConfigRow) -> dict[str, Any]:
    return {
        "api_base_url": row.api_base_url,
        "api_rate_limit_per_min": row.api_rate_limit_per_min,
        "webhook_url": row.webhook_url,
        "webhook_enabled": row.webhook_enabled,
        "strict_rbac_enforcement": row.strict_rbac_enforcement,
        "session_timeout_min": row.session_timeout_min,
        "audit_retention_days": row.audit_retention_days,
        "auto_block_enabled": row.auto_block_enabled,
        "realtime_scoring_enabled": row.realtime_scoring_enabled,
        "maintenance_mode": row.maintenance_mode,
        "default_transaction_disposition": row.default_transaction_disposition,
    }


def serialize_notification(row: NotificationRow) -> dict[str, Any]:
    return {
        "id": row.id,
        "type": row.type,
        "title": row.title,
        "message": row.message,
        "created_at": row.created_at,
        "read": row.read,
        "transaction_id": row.transaction_id,
        "link": row.link,
    }


def _build_daily_stats(
    transactions: list[TransactionRow],
    days: int = 30,
) -> list[dict[str, Any]]:
    today = datetime.now(timezone.utc).date()
    date_keys = [
        (today - timedelta(days=offset)).isoformat()
        for offset in range(days - 1, -1, -1)
    ]
    buckets: dict[str, list[TransactionRow]] = defaultdict(list)
    for txn in transactions:
        date_key = txn.timestamp[:10]
        buckets[date_key].append(txn)

    all_dates = sorted(set(date_keys) | set(buckets.keys()))
    daily: list[dict[str, Any]] = []
    for day in all_dates:
        items = buckets.get(day, [])
        legit = sum(1 for t in items if t.status == "legitimate")
        suspicious = sum(1 for t in items if t.status == "suspicious")
        under_review = sum(1 for t in items if t.status == "under_review")
        fraud_detected = sum(1 for t in items if t.status == "fraudulent")
        false_positives = sum(
            1
            for t in items
            if t.prediction_label == "fraud" and t.status == "legitimate"
        )
        fraud_missed = sum(
            1
            for t in items
            if t.prediction_label == "legitimate" and t.status == "fraudulent"
        )
        total_amount = round(sum(t.amount for t in items), 2)
        fraud_amount = round(
            sum(t.amount for t in items if t.status == "fraudulent"), 2
        )
        prevented_amount = round(
            sum(
                t.amount
                for t in items
                if t.status in ("fraudulent", "under_review")
                and t.prediction_label == "fraud"
            ),
            2,
        )
        daily.append(
            {
                "date": day,
                "total_transactions": len(items),
                "legitimate": legit,
                "suspicious": suspicious,
                "under_review": under_review,
                "fraud_detected": fraud_detected,
                "fraud_missed": fraud_missed,
                "false_positives": false_positives,
                "total_amount": total_amount,
                "fraud_amount": fraud_amount,
                "prevented_amount": prevented_amount,
                "pending_reviews": under_review + suspicious,
            }
        )
    return daily


def build_dashboard_summary(db: Session) -> dict[str, Any]:
    transactions = db.query(TransactionRow).all()
    daily = _build_daily_stats(transactions, days=30)
    last_30 = daily[-30:]

    total = len(transactions)
    fraud_count = sum(1 for t in transactions if t.status == "fraudulent")
    suspicious_count = sum(1 for t in transactions if t.status == "suspicious")
    review_count = sum(1 for t in transactions if t.status == "under_review")
    legit_count = sum(1 for t in transactions if t.status == "legitimate")
    pending = review_count + suspicious_count
    fraud_rate = round((fraud_count / total) * 100.0, 2) if total else 0.0

    # Compare recent 15 days vs previous 15 days for trend delta
    prev_half = last_30[:15]
    curr_half = last_30[15:]

    def _pct_change(curr_val: float, prev_val: float) -> float:
        if prev_val <= 0:
            return 0.0 if curr_val <= 0 else 100.0
        return round(((curr_val - prev_val) / prev_val) * 100.0, 1)

    curr_total = sum(d["total_transactions"] for d in curr_half)
    prev_total = sum(d["total_transactions"] for d in prev_half)
    curr_fraud = sum(d["fraud_detected"] for d in curr_half)
    prev_fraud = sum(d["fraud_detected"] for d in prev_half)
    curr_pending = sum(d["pending_reviews"] for d in curr_half)
    prev_pending = sum(d["pending_reviews"] for d in prev_half)
    curr_rate = (curr_fraud / curr_total * 100.0) if curr_total else 0.0
    prev_rate = (prev_fraud / prev_total * 100.0) if prev_total else 0.0

    kpis = [
        {
            "id": "total",
            "label": "Total Transactions",
            "value": total,
            "format": "number",
            "change": _pct_change(curr_total, prev_total),
            "positive_is_good": True,
            "trend": [d["total_transactions"] for d in last_30[-14:]],
            "caption": "Scored transactions in database",
        },
        {
            "id": "fraud",
            "label": "Fraudulent Flagged",
            "value": fraud_count,
            "format": "number",
            "change": _pct_change(curr_fraud, prev_fraud),
            "positive_is_good": False,
            "trend": [d["fraud_detected"] for d in last_30[-14:]],
            "caption": "Confirmed / auto-flagged fraud",
        },
        {
            "id": "rate",
            "label": "Fraud Rate",
            "value": fraud_rate,
            "format": "percent",
            "change": _pct_change(curr_rate, prev_rate),
            "positive_is_good": False,
            "trend": [
                round(
                    (d["fraud_detected"] / d["total_transactions"] * 100.0), 2
                )
                if d["total_transactions"]
                else 0.0
                for d in last_30[-14:]
            ],
            "caption": "Share of flagged fraud transactions",
        },
        {
            "id": "pending",
            "label": "Pending Reviews",
            "value": pending,
            "format": "number",
            "change": _pct_change(curr_pending, prev_pending),
            "positive_is_good": False,
            "trend": [d["pending_reviews"] for d in last_30[-14:]],
            "caption": "Under review or suspicious queue",
        },
    ]

    status_breakdown = [
        {"name": "Legitimate", "value": legit_count, "color": STATUS_COLORS["Legitimate"]},
        {"name": "Suspicious", "value": suspicious_count, "color": STATUS_COLORS["Suspicious"]},
        {"name": "Under Review", "value": review_count, "color": STATUS_COLORS["Under Review"]},
        {"name": "Fraudulent", "value": fraud_count, "color": STATUS_COLORS["Fraudulent"]},
    ]

    # Weekly trend points over the last 4 weeks
    fraud_trends: list[dict[str, Any]] = []
    for idx in range(0, len(last_30), 7):
        chunk = last_30[idx : idx + 7]
        if not chunk:
            continue
        fraud_trends.append(
            {
                "week": chunk[0]["date"][5:],
                "detected": sum(d["fraud_detected"] for d in chunk),
                "false_positives": sum(d["false_positives"] for d in chunk),
                "missed": sum(d["fraud_missed"] for d in chunk),
            }
        )

    risk_distribution = [
        {
            "range": "0–29",
            "count": sum(1 for t in transactions if t.risk_score < 30),
            "level": "low",
        },
        {
            "range": "30–59",
            "count": sum(1 for t in transactions if 30 <= t.risk_score < 60),
            "level": "medium",
        },
        {
            "range": "60–84",
            "count": sum(1 for t in transactions if 60 <= t.risk_score < 85),
            "level": "high",
        },
        {
            "range": "85–100",
            "count": sum(1 for t in transactions if t.risk_score >= 85),
            "level": "critical",
        },
    ]

    return {
        "kpis": kpis,
        "daily_volume": last_30,
        "status_breakdown": status_breakdown,
        "fraud_trends": fraud_trends,
        "risk_distribution": risk_distribution,
        "period_label": "Last 30 days (Live ML Database)",
    }


def build_model_performance_response(db: Session) -> dict[str, Any]:
    engine = get_ml_engine()
    perf = engine.get_model_performance()

    models_out: list[dict[str, Any]] = []
    for item in perf.get("models", []):
        metrics = item.get("metrics", {})
        cm = item.get("confusionMatrix", {})
        models_out.append(
            {
                "name": item["name"],
                "version": item.get("version", "v1.0.0"),
                "description": item.get("description", ""),
                "metrics": {
                    "precision": metrics.get("precision", 0.0),
                    "recall": metrics.get("recall", 0.0),
                    "f1": metrics.get("f1", 0.0),
                    "roc_auc": metrics.get("rocAuc", 0.0),
                    "pr_auc": metrics.get("prAuc", 0.0),
                },
                "confusion_matrix": {
                    "tn": cm.get("tn", 0),
                    "fp": cm.get("fp", 0),
                    "fn": cm.get("fn", 0),
                    "tp": cm.get("tp", 0),
                },
                "training_time_sec": item.get("trainingTimeSec", 15),
                "inference_ms": item.get("inferenceMs", 1.0),
                "last_trained": item.get("lastTrained", ""),
                "hyperparameters": item.get("hyperparameters", {}),
            }
        )

    experiments = (
        db.query(TrainingExperimentRow)
        .order_by(TrainingExperimentRow.started_at.desc())
        .all()
    )
    experiments_out = [
        {
            "id": e.id,
            "model": e.model,
            "started_at": e.started_at,
            "duration_min": e.duration_min,
            "dataset_version": e.dataset_version,
            "sampling": e.sampling,
            "f1": e.f1,
            "roc_auc": e.roc_auc,
            "pr_auc": e.pr_auc,
            "status": e.status,
            "notes": e.notes,
        }
        for e in experiments
    ]

    eval_set = perf.get(
        "evaluationSet",
        {"name": "creditcard-holdout-test (stratified 20%)", "samples": 56962, "fraudCases": 99},
    )
    return {
        "models": models_out,
        "production_model": engine.production_model_name,
        "experiments": experiments_out,
        "evaluation_set": {
            "name": eval_set.get("name", "creditcard-holdout-test"),
            "samples": eval_set.get("samples", 0),
            "fraud_cases": eval_set.get("fraudCases", 0),
        },
    }


def build_anomaly_response(db: Session) -> dict[str, Any]:
    engine = get_ml_engine()
    iforest = engine.get_isolation_forest_info()
    threshold = float(iforest.get("threshold", 0.6191))

    transactions = db.query(TransactionRow).all()
    total_analyzed = len(transactions)
    flagged = [t for t in transactions if t.anomaly_score >= threshold]
    avg_score = (
        round(sum(t.anomaly_score for t in transactions) / total_analyzed, 4)
        if total_analyzed
        else 0.0
    )

    # Histogram buckets matching frontend 0.20..0.95 (width 0.05)
    buckets: list[dict[str, Any]] = []
    start = 0.20
    while start < 0.999:
        end = round(start + 0.05, 2)
        in_bucket = [
            t for t in transactions if start <= t.anomaly_score < end
        ]
        normal_cnt = sum(1 for t in in_bucket if t.anomaly_score < threshold)
        anomalous_cnt = sum(1 for t in in_bucket if t.anomaly_score >= threshold)
        buckets.append(
            {
                "range": f"{start:.2f}",
                "start": round(start, 2),
                "normal": normal_cnt,
                "anomalous": anomalous_cnt,
            }
        )
        start = end

    anomalies_out: list[dict[str, Any]] = []
    for txn in sorted(flagged, key=lambda r: r.anomaly_score, reverse=True):
        top_devs = sorted(
            (
                {"feature": fname, "value": round(float(val), 4)}
                for fname, val in zip(PCA_FEATURE_NAMES, txn.features)
            ),
            key=lambda d: abs(d["value"]),
            reverse=True,
        )[:3]
        anomalies_out.append(
            {
                "transaction": serialize_transaction(txn),
                "anomaly_score": round(float(txn.anomaly_score), 4),
                "severity": get_anomaly_severity(txn.anomaly_score, threshold),
                "top_deviations": top_devs,
                "detected_at": txn.timestamp,
            }
        )

    return {
        "summary": {
            "total_analyzed": total_analyzed,
            "detected_anomalies": len(flagged),
            "anomaly_rate": round(
                (len(flagged) / total_analyzed * 100.0) if total_analyzed else 0.0,
                3,
            ),
            "average_score": avg_score,
            "change_vs_previous": 0.0,
        },
        "model": {
            "version": iforest.get("version", "iforest-v1.0.0"),
            "n_estimators": iforest.get("nEstimators", 200),
            "max_samples": iforest.get("maxSamples", 256),
            "contamination": iforest.get("contamination", 0.0042),
            "max_features": iforest.get("maxFeatures", 30),
            "threshold": threshold,
            "last_trained": iforest.get("lastTrained", ""),
            "training_samples": iforest.get("trainingSamples", 170884),
        },
        "distribution": buckets,
        "anomalies": anomalies_out,
    }


def build_report_response(
    db: Session,
    from_date: str | None = None,
    to_date: str | None = None,
) -> dict[str, Any]:
    transactions = db.query(TransactionRow).all()
    daily_all = _build_daily_stats(transactions, days=30)

    resolved_from = from_date or (daily_all[0]["date"] if daily_all else datetime.now(timezone.utc).date().isoformat())
    resolved_to = to_date or (daily_all[-1]["date"] if daily_all else datetime.now(timezone.utc).date().isoformat())

    daily = [
        d for d in daily_all if resolved_from <= d["date"] <= resolved_to
    ]

    # Weekly aggregation
    weekly: list[dict[str, Any]] = []
    for idx in range(0, len(daily), 7):
        chunk = daily[idx : idx + 7]
        if not chunk:
            continue
        txns = sum(d["total_transactions"] for d in chunk)
        fraud = sum(d["fraud_detected"] for d in chunk)
        weekly.append(
            {
                "week_start": chunk[0]["date"],
                "label": f"{chunk[0]['date'][5:]} – {chunk[-1]['date'][5:]}",
                "total_transactions": txns,
                "fraud_detected": fraud,
                "suspicious": sum(d["suspicious"] for d in chunk),
                "false_positives": sum(d["false_positives"] for d in chunk),
                "total_amount": round(sum(d["total_amount"] for d in chunk), 2),
                "fraud_amount": round(sum(d["fraud_amount"] for d in chunk), 2),
                "fraud_rate": round((fraud / txns * 100.0), 3) if txns else 0.0,
            }
        )

    # Monthly aggregation
    month_groups: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for d in daily:
        month_groups[d["date"][:7]].append(d)

    monthly: list[dict[str, Any]] = []
    for month_key in sorted(month_groups):
        chunk = month_groups[month_key]
        txns = sum(d["total_transactions"] for d in chunk)
        fraud = sum(d["fraud_detected"] for d in chunk)
        monthly.append(
            {
                "month": month_key,
                "label": month_key,
                "total_transactions": txns,
                "fraud_detected": fraud,
                "fraud_rate": round((fraud / txns * 100.0), 3) if txns else 0.0,
                "fraud_amount": round(sum(d["fraud_amount"] for d in chunk), 2),
                "prevented_amount": round(sum(d["prevented_amount"] for d in chunk), 2),
            }
        )

    total_txns = sum(d["total_transactions"] for d in daily)
    total_fraud = sum(d["fraud_detected"] for d in daily)
    totals = {
        "transactions": total_txns,
        "fraud_detected": total_fraud,
        "fraud_rate": round((total_fraud / total_txns * 100.0), 3) if total_txns else 0.0,
        "fraud_amount": round(sum(d["fraud_amount"] for d in daily), 2),
        "prevented_amount": round(sum(d["prevented_amount"] for d in daily), 2),
        "false_positives": sum(d["false_positives"] for d in daily),
    }

    perf = build_model_performance_response(db)
    prod = perf["production_model"]
    model_summary = [
        {
            "name": m["name"],
            "precision": m["metrics"]["precision"],
            "recall": m["metrics"]["recall"],
            "f1": m["metrics"]["f1"],
            "roc_auc": m["metrics"]["roc_auc"],
            "is_production": m["name"] == prod,
        }
        for m in perf["models"]
    ]

    return {
        "range": {"from": resolved_from, "to": resolved_to},
        "daily": daily,
        "weekly": weekly,
        "monthly": monthly,
        "totals": totals,
        "model_summary": model_summary,
    }
