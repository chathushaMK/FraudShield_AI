"""
Risk score calculation, risk level bucketing, and anomaly severity helpers.

Aligns with shared/src/utils/risk.ts:
    DEFAULT_RISK_THRESHOLDS = { medium: 30, high: 60, critical: 85 }
    getAnomalySeverity: >=0.80 critical, >=0.70 high, >=0.62 medium, else low
"""
from __future__ import annotations

import math

from .schemas import AnomalySeverity, RiskLevel, RiskThresholds, TransactionStatus

DEFAULT_RISK_THRESHOLDS = RiskThresholds(medium=30, high=60, critical=85)
_EPS = 1e-12


def _logit(p: float) -> float:
    clipped = min(max(p, _EPS), 1.0 - _EPS)
    return math.log(clipped / (1.0 - clipped))


def _sigmoid(x: float) -> float:
    if x >= 0:
        z = math.exp(-x)
        return 1.0 / (1.0 + z)
    z = math.exp(x)
    return z / (1.0 + z)


def calculate_risk_score(
    probability: float,
    threshold: float,
    risk_thresholds: RiskThresholds = DEFAULT_RISK_THRESHOLDS,
) -> int:
    """
    Convert a model's raw fraud probability and decision threshold into a
    calibrated 0..100 integer risk score.

    Models trained with class-imbalance weights (e.g. XGBoost scale_pos_weight,
    LogisticRegression class_weight='balanced', or RandomForest balanced_subsample)
    operate at very different probability thresholds. Anchoring the decision
    threshold `threshold` directly to `risk_thresholds.high` (default 60) in
    log-odds space ensures consistent, monotonic risk scores across all models:
      - probability >= threshold  => riskScore in [60, 100] (high / critical)
      - probability <  threshold  => riskScore in [0, 59]   (low / medium)
    """
    prob = min(max(float(probability), 0.0), 1.0)
    thr = min(max(float(threshold), _EPS), 1.0 - _EPS)

    if prob <= 0.0:
        return 0
    if prob >= 1.0:
        return 100

    anchor_ratio = risk_thresholds.high / 100.0
    anchor_logit = _logit(anchor_ratio)
    margin = _logit(prob) - _logit(thr)
    calibrated_score = _sigmoid(margin + anchor_logit) * 100.0

    rounded = int(round(calibrated_score))
    if prob >= threshold:
        return min(100, max(risk_thresholds.high, rounded))
    return max(0, min(risk_thresholds.high - 1, rounded))


def get_risk_level(
    risk_score: int,
    risk_thresholds: RiskThresholds = DEFAULT_RISK_THRESHOLDS,
) -> RiskLevel:
    """Map a 0..100 risk score to low / medium / high / critical."""
    if risk_score >= risk_thresholds.critical:
        return "critical"
    if risk_score >= risk_thresholds.high:
        return "high"
    if risk_score >= risk_thresholds.medium:
        return "medium"
    return "low"


def get_anomaly_severity(
    anomaly_score: float,
    anomaly_threshold: float = 0.6191,
) -> AnomalySeverity:
    """
    Map a 0..1 Isolation Forest anomaly score to severity.

    Respects both the frontend severity tiers and the fitted model threshold.
    """
    if anomaly_score >= 0.80:
        return "critical"
    if anomaly_score >= 0.70:
        return "high"
    if anomaly_score >= max(0.62, anomaly_threshold):
        return "medium"
    return "low"


def derive_recommended_status(
    risk_score: int,
    anomaly_score: float,
    anomaly_threshold: float = 0.6191,
    risk_thresholds: RiskThresholds = DEFAULT_RISK_THRESHOLDS,
) -> TransactionStatus:
    """Derive a default transaction workflow status from risk & anomaly scores."""
    if risk_score >= risk_thresholds.critical:
        return "fraudulent"
    if risk_score >= risk_thresholds.high:
        return "under_review"
    if risk_score >= risk_thresholds.medium or anomaly_score >= anomaly_threshold:
        return "suspicious"
    return "legitimate"
