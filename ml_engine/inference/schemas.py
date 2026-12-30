"""
Pydantic data contracts for the FraudShield AI ML Inference Engine.

Field names and types mirror shared/src/types/index.ts so FastAPI (Task 4)
can serialize inference responses directly to the React frontend.
"""
from __future__ import annotations

import math
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator

ClassifierName = Literal["Logistic Regression", "Random Forest", "XGBoost"]
PredictionLabel = Literal["fraud", "legitimate"]
RiskLevel = Literal["low", "medium", "high", "critical"]
AnomalySeverity = Literal["low", "medium", "high", "critical"]
TransactionStatus = Literal["legitimate", "suspicious", "fraudulent", "under_review"]

EXPECTED_PCA_FEATURE_COUNT = 28
PCA_FEATURE_NAMES: tuple[str, ...] = tuple(f"V{i}" for i in range(1, 29))
FEATURE_COLUMNS: tuple[str, ...] = ("Time", *PCA_FEATURE_NAMES, "Amount")

CLASSIFIER_KEY_TO_NAME: dict[str, ClassifierName] = {
    "logistic_regression": "Logistic Regression",
    "random_forest": "Random Forest",
    "xgboost": "XGBoost",
}

CLASSIFIER_NAME_TO_KEY: dict[str, str] = {
    "logistic regression": "logistic_regression",
    "logistic_regression": "logistic_regression",
    "lr": "logistic_regression",
    "random forest": "random_forest",
    "random_forest": "random_forest",
    "rf": "random_forest",
    "xgboost": "xgboost",
    "xgb": "xgboost",
}


def normalize_classifier_key(model: str) -> str:
    """Resolve a display name or internal key to a canonical classifier key."""
    normalized = model.strip().lower()
    if normalized not in CLASSIFIER_NAME_TO_KEY:
        supported = ", ".join(CLASSIFIER_KEY_TO_NAME.values())
        raise ValueError(f"Unsupported model '{model}'. Choose one of: {supported}.")
    return CLASSIFIER_NAME_TO_KEY[normalized]


class RiskThresholds(BaseModel):
    """Risk score cutoffs (0..100) matching shared/src/utils/risk.ts."""

    medium: int = Field(default=30, ge=1, le=98)
    high: int = Field(default=60, ge=2, le=99)
    critical: int = Field(default=85, ge=3, le=100)


class FraudPredictionRequest(BaseModel):
    """Single transaction scoring payload."""

    model_config = ConfigDict(extra="ignore")

    amount: float = Field(..., ge=0.0, description="Transaction amount in USD")
    time: float = Field(
        ..., ge=0.0, description="Seconds elapsed since observation window start"
    )
    features: list[float] = Field(
        ...,
        min_length=EXPECTED_PCA_FEATURE_COUNT,
        max_length=EXPECTED_PCA_FEATURE_COUNT,
        description="PCA-anonymized transaction features V1..V28",
    )
    model: Optional[str] = Field(
        default=None,
        description=(
            "Classifier display name or key ('XGBoost', 'Random Forest', "
            "'Logistic Regression'). Defaults to the active production model."
        ),
    )
    threshold: Optional[float] = Field(
        default=None,
        ge=0.0,
        le=1.0,
        description="Optional decision threshold override (0..1).",
    )

    @field_validator("amount", "time")
    @classmethod
    def validate_finite_scalar(cls, value: float) -> float:
        if not math.isfinite(value):
            raise ValueError("Value must be finite (not NaN or Inf).")
        return float(value)

    @field_validator("features")
    @classmethod
    def validate_finite_features(cls, values: list[float]) -> list[float]:
        if len(values) != EXPECTED_PCA_FEATURE_COUNT:
            raise ValueError(
                f"Expected exactly {EXPECTED_PCA_FEATURE_COUNT} PCA features (V1..V28), "
                f"got {len(values)}."
            )
        cleaned: list[float] = []
        for idx, val in enumerate(values, start=1):
            if not math.isfinite(val):
                raise ValueError(f"Feature V{idx} must be finite (not NaN or Inf).")
            cleaned.append(float(val))
        return cleaned


class ShapContribution(BaseModel):
    """Single feature attribution in SHAP space."""

    feature: str
    value: float
    shap: float


class FeatureDeviation(BaseModel):
    """Top deviating feature for anomaly inspection."""

    feature: str
    value: float


class AnomalyScoreResult(BaseModel):
    """Isolation Forest anomaly evaluation result for a transaction."""

    anomalyScore: float = Field(..., ge=0.0, le=1.0)
    isAnomaly: bool
    threshold: float = Field(..., ge=0.0, le=1.0)
    severity: AnomalySeverity
    topDeviations: list[FeatureDeviation]


class FraudPredictionResponse(BaseModel):
    """Prediction response aligned with FraudPredictionResponse in shared/src/types/index.ts."""

    requestId: str
    probability: float = Field(..., ge=0.0, le=1.0)
    label: PredictionLabel
    riskScore: int = Field(..., ge=0, le=100)
    riskLevel: RiskLevel
    recommendedStatus: TransactionStatus
    anomalyScore: float = Field(..., ge=0.0, le=1.0)
    anomalySeverity: AnomalySeverity
    model: ClassifierName
    threshold: float = Field(..., ge=0.0, le=1.0)
    topFactors: list[ShapContribution]
    latencyMs: float = Field(..., ge=0.0)
    isSimulated: bool = False
    analyzedAt: str


class ShapExplanation(BaseModel):
    """Full 30-feature explanation aligned with ShapExplanation in shared/src/types/index.ts."""

    transactionId: str
    model: ClassifierName
    baseValue: float
    outputValue: float
    probability: float = Field(..., ge=0.0, le=1.0)
    contributions: list[ShapContribution]
    isIllustrative: bool = False
