"""Transaction management routes: query, ingest & score, inspect, and update status."""
from __future__ import annotations

from typing import Optional
import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import asc, desc, or_
from sqlalchemy.orm import Session

from ..core.ml_service import get_ml_engine
from ..core.security import get_client_ip, get_current_user
from ..db.database import get_db
from ..db.models import (
    NotificationRow,
    PredictionLogRow,
    TransactionRow,
    UserRow,
    utcnow_iso,
)
from ..schemas.api import (
    CreateTransactionRequest,
    PaginatedTransactionsOut,
    TransactionOut,
    UpdateTransactionStatusRequest,
)
from ..services.analytics import serialize_transaction
from ..services.audit import record_audit_event

router = APIRouter(prefix="/transactions", tags=["Transactions"])


@router.get("", response_model=PaginatedTransactionsOut)
def list_transactions(
    search: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    risk_level: Optional[str] = Query(default=None),
    min_amount: Optional[float] = Query(default=None, ge=0.0),
    max_amount: Optional[float] = Query(default=None, ge=0.0),
    sort_by: str = Query(default="timestamp"),
    sort_dir: str = Query(default="desc"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=10, ge=1, le=200),
    _: UserRow = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PaginatedTransactionsOut:
    query = db.query(TransactionRow)

    if search and search.strip():
        pattern = f"%{search.strip()}%"
        query = query.filter(
            or_(
                TransactionRow.id.ilike(pattern),
                TransactionRow.merchant.ilike(pattern),
                TransactionRow.location.ilike(pattern),
            )
        )

    if status_filter and status_filter != "all":
        query = query.filter(TransactionRow.status == status_filter)

    if risk_level and risk_level != "all":
        query = query.filter(TransactionRow.risk_level == risk_level)

    if min_amount is not None:
        query = query.filter(TransactionRow.amount >= min_amount)

    if max_amount is not None:
        query = query.filter(TransactionRow.amount <= max_amount)

    sort_map = {
        "id": TransactionRow.id,
        "amount": TransactionRow.amount,
        "timestamp": TransactionRow.timestamp,
        "riskScore": TransactionRow.risk_score,
        "risk_score": TransactionRow.risk_score,
        "status": TransactionRow.status,
    }
    sort_col = sort_map.get(sort_by, TransactionRow.timestamp)
    order_fn = asc if sort_dir.lower() == "asc" else desc

    total = query.count()
    total_pages = max(1, (total + page_size - 1) // page_size)
    safe_page = min(page, total_pages)
    offset = (safe_page - 1) * page_size

    rows = (
        query.order_by(order_fn(sort_col))
        .offset(offset)
        .limit(page_size)
        .all()
    )

    return PaginatedTransactionsOut(
        items=[TransactionOut(**serialize_transaction(r)) for r in rows],
        total=total,
        page=safe_page,
        page_size=page_size,
    )


@router.post("", response_model=TransactionOut, status_code=status.HTTP_201_CREATED)
def ingest_and_score_transaction(
    payload: CreateTransactionRequest,
    request: Request,
    current_user: UserRow = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TransactionOut:
    """Ingest a new transaction, score it in real time via ML engine, and persist it."""
    engine = get_ml_engine()
    try:
        prediction = engine.predict(
            {
                "amount": payload.amount,
                "time": payload.time,
                "features": payload.features,
                "model": payload.model,
                "threshold": payload.threshold,
            }
        )
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(exc),
        ) from exc

    txn_id = f"TXN-{uuid.uuid4().hex[:8].upper()}"
    now = utcnow_iso()
    txn = TransactionRow(
        id=txn_id,
        amount=round(payload.amount, 2),
        currency="USD",
        timestamp=now,
        time_sec=payload.time,
        features=payload.features,
        risk_score=prediction.riskScore,
        risk_level=prediction.riskLevel,
        status=prediction.recommendedStatus,
        prediction_label=prediction.label,
        prediction_probability=prediction.probability,
        prediction_model=prediction.model,
        prediction_threshold=prediction.threshold,
        merchant=payload.merchant,
        merchant_category=payload.merchant_category,
        channel=payload.channel,
        location=payload.location,
        card_last4=payload.card_last4,
        anomaly_score=prediction.anomalyScore,
    )
    db.add(txn)

    db.add(
        PredictionLogRow(
            id=prediction.requestId,
            transaction_id=txn_id,
            amount=payload.amount,
            time_sec=payload.time,
            model_name=prediction.model,
            threshold=prediction.threshold,
            probability=prediction.probability,
            label=prediction.label,
            risk_score=prediction.riskScore,
            risk_level=prediction.riskLevel,
            anomaly_score=prediction.anomalyScore,
            latency_ms=prediction.latencyMs,
            top_factors=[f.model_dump() for f in prediction.topFactors],
            requested_by=current_user.email,
            analyzed_at=prediction.analyzedAt,
        )
    )

    if prediction.riskScore >= 60:
        db.add(
            NotificationRow(
                id=f"NTF-{uuid.uuid4().hex[:8].upper()}",
                type="fraud" if prediction.riskScore >= 85 else "review",
                title=(
                    f"Critical fraud alert ({txn_id})"
                    if prediction.riskScore >= 85
                    else f"High-risk transaction queued ({txn_id})"
                ),
                message=(
                    f"${txn.amount:,.2f} at {txn.merchant} scored {txn.risk_score}/100 "
                    f"via {txn.prediction_model}."
                ),
                created_at=now,
                read=False,
                transaction_id=txn_id,
                link="/analyst/transactions",
            )
        )

    db.commit()
    db.refresh(txn)

    record_audit_event(
        db,
        actor_name=current_user.name,
        actor_email=current_user.email,
        actor_role=current_user.role,
        category="investigation",
        action="Ingested and scored transaction",
        resource=txn_id,
        severity="warning" if prediction.riskScore >= 60 else "info",
        ip_address=get_client_ip(request),
        details=(
            f"Scored {txn_id} (${txn.amount:,.2f}) using {txn.prediction_model}: "
            f"label={txn.prediction_label}, risk={txn.risk_score}/100."
        ),
    )

    return TransactionOut(**serialize_transaction(txn))


@router.get("/{transaction_id}", response_model=TransactionOut)
def get_transaction(
    transaction_id: str,
    _: UserRow = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TransactionOut:
    txn = (
        db.query(TransactionRow)
        .filter(TransactionRow.id.ilike(transaction_id.strip()))
        .first()
    )
    if txn is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Transaction '{transaction_id}' was not found.",
        )
    return TransactionOut(**serialize_transaction(txn))


@router.patch("/{transaction_id}/status", response_model=TransactionOut)
def update_transaction_status(
    transaction_id: str,
    payload: UpdateTransactionStatusRequest,
    request: Request,
    current_user: UserRow = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TransactionOut:
    txn = (
        db.query(TransactionRow)
        .filter(TransactionRow.id.ilike(transaction_id.strip()))
        .first()
    )
    if txn is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Transaction '{transaction_id}' was not found.",
        )

    previous_status = txn.status
    txn.status = payload.status
    db.commit()
    db.refresh(txn)

    record_audit_event(
        db,
        actor_name=current_user.name,
        actor_email=current_user.email,
        actor_role=current_user.role,
        category="investigation",
        action=f"Updated transaction status to {payload.status.replace('_', ' ')}",
        resource=txn.id,
        severity="warning" if payload.status == "fraudulent" else "info",
        ip_address=get_client_ip(request),
        details=(
            f"Disposition changed from {previous_status.replace('_', ' ')} "
            f"to {payload.status.replace('_', ' ')}."
        ),
    )

    return TransactionOut(**serialize_transaction(txn))
