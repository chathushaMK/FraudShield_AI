"""Live ML prediction and SHAP explainability routes."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from ..core.ml_service import get_ml_engine
from ..core.security import get_current_user
from ..db.database import get_db
from ..db.models import PredictionLogRow, TransactionRow, UserRow
from ..schemas.api import (
    PredictFraudRequest,
    PredictFraudResponse,
    ShapContributionOut,
    ShapExplanationOut,
)

router = APIRouter(tags=["Predictions & Explainability"])


@router.post("/predictions/fraud", response_model=PredictFraudResponse)
def predict_fraud(
    payload: PredictFraudRequest,
    current_user: UserRow = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PredictFraudResponse:
    engine = get_ml_engine()
    try:
        result = engine.predict(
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

    # Persist prediction audit trail
    log_row = PredictionLogRow(
        id=result.requestId,
        transaction_id=None,
        amount=payload.amount,
        time_sec=payload.time,
        model_name=result.model,
        threshold=result.threshold,
        probability=result.probability,
        label=result.label,
        risk_score=result.riskScore,
        risk_level=result.riskLevel,
        anomaly_score=result.anomalyScore,
        latency_ms=result.latencyMs,
        top_factors=[f.model_dump() for f in result.topFactors],
        requested_by=current_user.email,
        analyzed_at=result.analyzedAt,
    )
    db.add(log_row)
    db.commit()

    return PredictFraudResponse(
        request_id=result.requestId,
        probability=result.probability,
        label=result.label,
        risk_score=result.riskScore,
        risk_level=result.riskLevel,
        recommended_status=result.recommendedStatus,
        anomaly_score=result.anomalyScore,
        anomaly_severity=result.anomalySeverity,
        model=result.model,
        threshold=result.threshold,
        top_factors=[
            ShapContributionOut(feature=f.feature, value=f.value, shap=f.shap)
            for f in result.topFactors
        ],
        latency_ms=result.latencyMs,
        is_simulated=False,
        analyzed_at=result.analyzedAt,
    )


@router.get("/explainability/{transaction_id}", response_model=ShapExplanationOut)
def get_transaction_explanation(
    transaction_id: str,
    _: UserRow = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ShapExplanationOut:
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

    engine = get_ml_engine()
    explanation = engine.explain(
        {
            "amount": txn.amount,
            "time": txn.time_sec,
            "features": list(txn.features),
            "model": txn.prediction_model,
        },
        transaction_id=txn.id,
    )

    return ShapExplanationOut(
        transaction_id=explanation.transactionId,
        model=explanation.model,
        base_value=explanation.baseValue,
        output_value=explanation.outputValue,
        probability=explanation.probability,
        contributions=[
            ShapContributionOut(feature=c.feature, value=c.value, shap=c.shap)
            for c in explanation.contributions
        ],
        is_illustrative=False,
    )
