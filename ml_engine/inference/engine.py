"""
FraudShield AI ML Inference Engine (Task 3).

Loads trained pipelines and evaluation metadata from ml_engine/artifacts/,
produces real-time fraud probabilities, calibrated risk scores (0..100),
Isolation Forest anomaly scores, and SHAP explanations.
"""
from __future__ import annotations

from datetime import datetime, timezone
import json
from pathlib import Path
import time
from typing import Any, Optional, Sequence
import uuid

import joblib
import numpy as np
import pandas as pd

from .explainer import PipelineExplainer, top_shap_factors
from .risk_scoring import (
    DEFAULT_RISK_THRESHOLDS,
    calculate_risk_score,
    derive_recommended_status,
    get_anomaly_severity,
    get_risk_level,
)
from .schemas import (
    CLASSIFIER_KEY_TO_NAME,
    FEATURE_COLUMNS,
    PCA_FEATURE_NAMES,
    AnomalyScoreResult,
    ClassifierName,
    FeatureDeviation,
    FraudPredictionRequest,
    FraudPredictionResponse,
    RiskThresholds,
    ShapExplanation,
    normalize_classifier_key,
)

DEFAULT_ARTIFACT_DIR = Path(__file__).resolve().parents[1] / "artifacts"


class FraudInferenceEngine:
    """In-memory inference service wrapping all FraudShield AI ML models."""

    def __init__(
        self,
        artifact_dir: Path | str = DEFAULT_ARTIFACT_DIR,
        risk_thresholds: RiskThresholds = DEFAULT_RISK_THRESHOLDS,
    ) -> None:
        self.artifact_dir = Path(artifact_dir)
        self.risk_thresholds = risk_thresholds

        self._classifiers: dict[str, Any] = {}
        self._explainers: dict[str, PipelineExplainer] = {}
        self._model_thresholds: dict[str, float] = {}
        self._evaluation_summary: dict[str, Any] = {}
        self._production_config: dict[str, Any] = {}
        self._production_model_key: str = "xgboost"

        self._isolation_forest: Any = None
        self._isolation_forest_metadata: dict[str, Any] = {}
        self._anomaly_threshold: float = 0.6191

        self._load_artifacts()

    def _load_json_if_exists(self, filename: str) -> dict[str, Any]:
        path = self.artifact_dir / filename
        if not path.exists():
            return {}
        with path.open("r", encoding="utf-8") as file:
            return json.load(file)

    def _load_artifacts(self) -> None:
        if not self.artifact_dir.exists():
            raise FileNotFoundError(
                f"Artifact directory not found: {self.artifact_dir}. "
                "Run training/train_models.py and evaluation/evaluate_models.py first."
            )

        self._production_config = self._load_json_if_exists("production_model.json")
        self._evaluation_summary = self._load_json_if_exists(
            "model_evaluation_summary.json"
        )
        self._isolation_forest_metadata = self._load_json_if_exists(
            "isolation_forest_metadata.json"
        )

        # Load tuned thresholds per model from evaluation summary
        for model_entry in self._evaluation_summary.get("models", []):
            key = model_entry.get("key")
            thr = model_entry.get("selectedThreshold")
            if key and thr is not None:
                self._model_thresholds[key] = float(thr)

        if self._production_config.get("modelKey"):
            self._production_model_key = str(self._production_config["modelKey"])
            if self._production_config.get("threshold") is not None:
                self._model_thresholds[self._production_model_key] = float(
                    self._production_config["threshold"]
                )

        # Load all available supervised classifier pipelines
        for key in CLASSIFIER_KEY_TO_NAME:
            artifact_path = self.artifact_dir / f"{key}.joblib"
            if artifact_path.exists():
                pipeline = joblib.load(artifact_path)
                self._classifiers[key] = pipeline
                self._explainers[key] = PipelineExplainer(key, pipeline)
                self._model_thresholds.setdefault(key, 0.50)

        if not self._classifiers:
            raise FileNotFoundError(
                f"No classifier .joblib files found in {self.artifact_dir}. "
                "Run training/train_models.py first."
            )

        if self._production_model_key not in self._classifiers:
            self._production_model_key = next(iter(self._classifiers))

        # Load Isolation Forest anomaly detector (optional if not yet trained)
        iforest_path = self.artifact_dir / "isolation_forest.joblib"
        if iforest_path.exists():
            self._isolation_forest = joblib.load(iforest_path)
            if self._isolation_forest_metadata.get("threshold") is not None:
                self._anomaly_threshold = float(
                    self._isolation_forest_metadata["threshold"]
                )
            elif hasattr(self._isolation_forest.named_steps.get("detector"), "offset_"):
                self._anomaly_threshold = round(
                    float(-self._isolation_forest.named_steps["detector"].offset_), 4
                )

    @property
    def production_model_key(self) -> str:
        return self._production_model_key

    @property
    def production_model_name(self) -> ClassifierName:
        return CLASSIFIER_KEY_TO_NAME[self._production_model_key]

    @property
    def loaded_models(self) -> list[ClassifierName]:
        return [CLASSIFIER_KEY_TO_NAME[k] for k in self._classifiers]

    def get_default_threshold(self, model_key: str) -> float:
        return float(self._model_thresholds.get(model_key, 0.50))

    def _resolve_model(self, model: Optional[str]) -> tuple[str, ClassifierName, Any]:
        key = (
            self._production_model_key
            if model is None or not model.strip()
            else normalize_classifier_key(model)
        )
        if key not in self._classifiers:
            raise ValueError(
                f"Model '{CLASSIFIER_KEY_TO_NAME[key]}' is not loaded. "
                f"Available models: {', '.join(self.loaded_models)}."
            )
        return key, CLASSIFIER_KEY_TO_NAME[key], self._classifiers[key]

    @staticmethod
    def _build_dataframe(
        requests: Sequence[FraudPredictionRequest],
    ) -> pd.DataFrame:
        rows = [
            [req.time, *req.features, req.amount]
            for req in requests
        ]
        return pd.DataFrame(rows, columns=list(FEATURE_COLUMNS))

    @staticmethod
    def _coerce_request(
        payload: FraudPredictionRequest | dict[str, Any],
    ) -> FraudPredictionRequest:
        if isinstance(payload, FraudPredictionRequest):
            return payload
        return FraudPredictionRequest.model_validate(payload)

    def score_anomaly(
        self,
        amount: float,
        time_sec: float,
        features: Sequence[float],
    ) -> AnomalyScoreResult:
        """Score a single transaction using the trained Isolation Forest pipeline."""
        req = FraudPredictionRequest(
            amount=amount,
            time=time_sec,
            features=list(features),
        )
        df = self._build_dataframe([req])
        score = self._score_anomaly_dataframe(df)[0]
        return self._format_anomaly_result(score, req.features)

    def _score_anomaly_dataframe(self, df: pd.DataFrame) -> np.ndarray:
        if self._isolation_forest is None:
            return np.zeros(len(df), dtype=float)
        raw = -self._isolation_forest.score_samples(df)
        return np.clip(np.asarray(raw, dtype=float), 0.0, 1.0)

    def _format_anomaly_result(
        self,
        score: float,
        features: Sequence[float],
    ) -> AnomalyScoreResult:
        rounded_score = round(float(score), 4)
        top_devs = sorted(
            (
                FeatureDeviation(feature=name, value=round(float(val), 4))
                for name, val in zip(PCA_FEATURE_NAMES, features)
            ),
            key=lambda item: abs(item.value),
            reverse=True,
        )[:3]
        return AnomalyScoreResult(
            anomalyScore=rounded_score,
            isAnomaly=rounded_score >= self._anomaly_threshold,
            threshold=round(self._anomaly_threshold, 4),
            severity=get_anomaly_severity(rounded_score, self._anomaly_threshold),
            topDeviations=top_devs,
        )

    def predict(
        self,
        payload: FraudPredictionRequest | dict[str, Any],
        top_k_factors: int = 6,
    ) -> FraudPredictionResponse:
        """Score a single transaction and return probability, risk score, anomaly, and SHAP."""
        started = time.perf_counter()
        req = self._coerce_request(payload)
        model_key, model_name, pipeline = self._resolve_model(req.model)
        threshold = (
            float(req.threshold)
            if req.threshold is not None
            else self.get_default_threshold(model_key)
        )

        df = self._build_dataframe([req])
        probability = float(pipeline.predict_proba(df)[0, 1])
        anomaly_score = round(float(self._score_anomaly_dataframe(df)[0]), 4)

        label = "fraud" if probability >= threshold else "legitimate"
        risk_score = calculate_risk_score(
            probability, threshold, self.risk_thresholds
        )
        risk_level = get_risk_level(risk_score, self.risk_thresholds)
        anomaly_severity = get_anomaly_severity(
            anomaly_score, self._anomaly_threshold
        )
        recommended_status = derive_recommended_status(
            risk_score=risk_score,
            anomaly_score=anomaly_score,
            anomaly_threshold=self._anomaly_threshold,
            risk_thresholds=self.risk_thresholds,
        )

        shap_result = self._explainers[model_key].explain_row(df)
        top_factors = top_shap_factors(shap_result.contributions, top_k=top_k_factors)
        latency_ms = round((time.perf_counter() - started) * 1000.0, 2)

        return FraudPredictionResponse(
            requestId=f"PRD-{uuid.uuid4().hex[:10].upper()}",
            probability=round(probability, 6),
            label=label,
            riskScore=risk_score,
            riskLevel=risk_level,
            recommendedStatus=recommended_status,
            anomalyScore=anomaly_score,
            anomalySeverity=anomaly_severity,
            model=model_name,
            threshold=threshold,
            topFactors=top_factors,
            latencyMs=latency_ms,
            isSimulated=False,
            analyzedAt=datetime.now(timezone.utc).isoformat(),
        )

    def predict_batch(
        self,
        payloads: Sequence[FraudPredictionRequest | dict[str, Any]],
        model: Optional[str] = None,
        threshold: Optional[float] = None,
        include_shap: bool = False,
        top_k_factors: int = 6,
    ) -> list[FraudPredictionResponse]:
        """Vectorized batch scoring for bulk transactions (e.g., CSV ingest or backfill)."""
        if not payloads:
            return []

        started = time.perf_counter()
        requests = [self._coerce_request(p) for p in payloads]
        model_key, model_name, pipeline = self._resolve_model(
            model if model is not None else requests[0].model
        )
        resolved_threshold = (
            float(threshold)
            if threshold is not None
            else (
                float(requests[0].threshold)
                if requests[0].threshold is not None
                else self.get_default_threshold(model_key)
            )
        )

        df = self._build_dataframe(requests)
        probabilities = np.asarray(pipeline.predict_proba(df)[:, 1], dtype=float)
        anomaly_scores = self._score_anomaly_dataframe(df)
        analyzed_at = datetime.now(timezone.utc).isoformat()
        total_ms = (time.perf_counter() - started) * 1000.0
        per_item_ms = round(total_ms / len(requests), 2)

        results: list[FraudPredictionResponse] = []
        for idx, (prob, anom) in enumerate(zip(probabilities, anomaly_scores)):
            prob_f = float(prob)
            anom_f = round(float(anom), 4)
            label = "fraud" if prob_f >= resolved_threshold else "legitimate"
            risk_score = calculate_risk_score(
                prob_f, resolved_threshold, self.risk_thresholds
            )
            risk_level = get_risk_level(risk_score, self.risk_thresholds)
            anomaly_severity = get_anomaly_severity(anom_f, self._anomaly_threshold)
            recommended_status = derive_recommended_status(
                risk_score=risk_score,
                anomaly_score=anom_f,
                anomaly_threshold=self._anomaly_threshold,
                risk_thresholds=self.risk_thresholds,
            )

            factors = (
                top_shap_factors(
                    self._explainers[model_key].explain_row(df.iloc[[idx]]).contributions,
                    top_k=top_k_factors,
                )
                if include_shap
                else []
            )

            results.append(
                FraudPredictionResponse(
                    requestId=f"PRD-{uuid.uuid4().hex[:10].upper()}",
                    probability=round(prob_f, 6),
                    label=label,
                    riskScore=risk_score,
                    riskLevel=risk_level,
                    recommendedStatus=recommended_status,
                    anomalyScore=anom_f,
                    anomalySeverity=anomaly_severity,
                    model=model_name,
                    threshold=resolved_threshold,
                    topFactors=factors,
                    latencyMs=per_item_ms,
                    isSimulated=False,
                    analyzedAt=analyzed_at,
                )
            )
        return results

    def explain(
        self,
        payload: FraudPredictionRequest | dict[str, Any],
        transaction_id: str = "TXN-PREVIEW",
    ) -> ShapExplanation:
        """Compute full 30-feature SHAP explanation for a transaction."""
        req = self._coerce_request(payload)
        model_key, model_name, pipeline = self._resolve_model(req.model)
        df = self._build_dataframe([req])

        probability = float(pipeline.predict_proba(df)[0, 1])
        raw_shap = self._explainers[model_key].explain_row(df)

        return ShapExplanation(
            transactionId=transaction_id,
            model=model_name,
            baseValue=raw_shap.base_value,
            outputValue=raw_shap.output_value,
            probability=round(probability, 6),
            contributions=raw_shap.contributions,
            isIllustrative=False,
        )

    def set_production_model(
        self,
        model: str,
        persist: bool = False,
    ) -> dict[str, Any]:
        """Promote a loaded classifier to be the active production model."""
        key, display_name, _ = self._resolve_model(model)
        self._production_model_key = key

        if self._evaluation_summary:
            self._evaluation_summary["productionModel"] = display_name
            self._evaluation_summary["productionModelKey"] = key

        if persist:
            updated_config = {
                **self._production_config,
                "modelKey": key,
                "modelName": display_name,
                "artifact": f"{key}.joblib",
                "threshold": self.get_default_threshold(key),
                "selectedAt": datetime.now(timezone.utc).isoformat(),
            }
            self._production_config = updated_config
            with (self.artifact_dir / "production_model.json").open(
                "w", encoding="utf-8"
            ) as file:
                json.dump(updated_config, file, indent=2)

        return self.get_model_performance()

    def get_model_performance(self) -> dict[str, Any]:
        """Return evaluation metrics & active production model metadata."""
        return {
            **self._evaluation_summary,
            "productionModel": self.production_model_name,
            "productionModelKey": self._production_model_key,
        }

    def get_isolation_forest_info(self) -> dict[str, Any]:
        """Return Isolation Forest metadata matching IsolationForestInfo."""
        return dict(self._isolation_forest_metadata)

    def health(self) -> dict[str, Any]:
        """Return engine readiness metadata for FastAPI /health checks."""
        return {
            "status": "ready",
            "productionModel": self.production_model_name,
            "productionThreshold": self.get_default_threshold(
                self._production_model_key
            ),
            "loadedClassifiers": self.loaded_models,
            "isolationForestLoaded": self._isolation_forest is not None,
            "anomalyThreshold": self._anomaly_threshold,
            "artifactDir": str(self.artifact_dir),
        }


_ENGINE_SINGLETON: Optional[FraudInferenceEngine] = None


def get_inference_engine(
    artifact_dir: Path | str = DEFAULT_ARTIFACT_DIR,
    reload: bool = False,
) -> FraudInferenceEngine:
    """Return a cached FraudInferenceEngine instance (ideal for FastAPI startup)."""
    global _ENGINE_SINGLETON
    if _ENGINE_SINGLETON is None or reload:
        _ENGINE_SINGLETON = FraudInferenceEngine(artifact_dir=artifact_dir)
    return _ENGINE_SINGLETON
