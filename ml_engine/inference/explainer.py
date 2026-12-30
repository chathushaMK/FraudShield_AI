"""
SHAP explainability wrapper for FraudShield AI trained pipelines.

Supports all three scikit-learn pipelines saved in ml_engine/artifacts/:
  - XGBoost: exact TreeExplainer in log-odds space
  - Random Forest: exact TreeExplainer (positive class contributions)
  - Logistic Regression: exact linear log-odds contributions over the
    standardized/PCA feature space (zero-mean reference matches StandardScaler
    and PCA V1..V28 distributions, so base_value + sum(shap) == exact logit).
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any

import numpy as np
import pandas as pd
import shap

from .schemas import ShapContribution


@dataclass
class RawShapResult:
    """Internal unformatted SHAP output."""

    base_value: float
    output_value: float
    contributions: list[ShapContribution]


def _extract_scalar(value: Any) -> float:
    """Normalize numpy scalar / 1-element / 2-class array to positive-class float."""
    arr = np.asarray(value, dtype=float).ravel()
    if arr.size == 0:
        return 0.0
    if arr.size == 2:
        return float(arr[1])
    return float(arr[0])


def _extract_positive_shap_vector(shap_values: Any, n_features: int) -> np.ndarray:
    """Normalize SHAP outputs across shap/sklearn/xgboost versions to shape (n_features,)."""
    if isinstance(shap_values, list):
        # Older binary-class format: [class0_array, class1_array]
        arr = np.asarray(shap_values[1] if len(shap_values) > 1 else shap_values[0], dtype=float)
        return arr.reshape(-1)[:n_features]

    arr = np.asarray(shap_values, dtype=float)
    if arr.ndim == 3:
        # Shape: (n_samples, n_features, n_classes)
        return arr[0, :, 1] if arr.shape[2] > 1 else arr[0, :, 0]
    if arr.ndim == 2:
        # Either (1, n_features) or (n_features, 2)
        if arr.shape[0] == 1 and arr.shape[1] == n_features:
            return arr[0]
        if arr.shape[0] == n_features and arr.shape[1] == 2:
            return arr[:, 1]
    return arr.reshape(-1)[:n_features]


class PipelineExplainer:
    """Lazily initializes and caches per-model explainers for fast inference."""

    def __init__(self, model_key: str, pipeline: Any) -> None:
        self.model_key = model_key
        self.pipeline = pipeline
        self.preprocessor = pipeline.named_steps["preprocessing"]
        self.classifier = pipeline.named_steps["classifier"]
        self.transformed_feature_names: list[str] = list(
            self.preprocessor.get_feature_names_out()
        )
        self._tree_explainer: Any = None

    def _get_tree_explainer(self) -> Any:
        if self._tree_explainer is None:
            if self.model_key == "xgboost":
                # XGBoost booster TreeExplainer operates cleanly in margin/log-odds space
                self._tree_explainer = shap.TreeExplainer(self.classifier)
            else:
                self._tree_explainer = shap.TreeExplainer(self.classifier)
        return self._tree_explainer

    def _explain_xgboost_native(self, X_transformed: np.ndarray) -> tuple[float, np.ndarray]:
        """
        Fallback using XGBoost's built-in pred_contribs (exact TreeSHAP in C++),
        immune to any shap/xgboost version serialization quirks.
        """
        import xgboost as xgb

        booster = self.classifier.get_booster()
        dmatrix = xgb.DMatrix(
            X_transformed, feature_names=self.transformed_feature_names
        )
        contribs = booster.predict(dmatrix, pred_contribs=True)[0]
        # Last entry is the bias (base_value); preceding entries are feature SHAPs
        return float(contribs[-1]), np.asarray(contribs[:-1], dtype=float)

    def explain_row(self, X_row: pd.DataFrame) -> RawShapResult:
        """Compute exact per-feature SHAP contributions for a single-row DataFrame."""
        X_transformed = np.asarray(self.preprocessor.transform(X_row), dtype=float)
        n_features = len(self.transformed_feature_names)

        if self.model_key == "logistic_regression":
            coef = np.asarray(self.classifier.coef_, dtype=float).ravel()
            intercept = float(np.asarray(self.classifier.intercept_, dtype=float).ravel()[0])
            shap_vec = coef * X_transformed[0]
            base_value = intercept
        elif self.model_key == "xgboost":
            try:
                explainer = self._get_tree_explainer()
                raw_vals = explainer.shap_values(X_transformed)
                shap_vec = _extract_positive_shap_vector(raw_vals, n_features)
                base_value = _extract_scalar(explainer.expected_value)
            except Exception:
                base_value, shap_vec = self._explain_xgboost_native(X_transformed)
        else:
            explainer = self._get_tree_explainer()
            raw_vals = explainer.shap_values(X_transformed)
            shap_vec = _extract_positive_shap_vector(raw_vals, n_features)
            base_value = _extract_scalar(explainer.expected_value)

        output_value = float(base_value + float(np.sum(shap_vec)))

        # Report raw (unscaled) feature values from X_row so UI displays readable Amount/Time
        raw_values_map = {col: float(X_row[col].iloc[0]) for col in X_row.columns}
        contributions: list[ShapContribution] = []
        for feature_name, shap_val in zip(self.transformed_feature_names, shap_vec):
            raw_val = raw_values_map[feature_name]
            rounded_val = (
                round(raw_val, 2)
                if feature_name == "Amount"
                else (round(raw_val, 0) if feature_name == "Time" else round(raw_val, 4))
            )
            contributions.append(
                ShapContribution(
                    feature=feature_name,
                    value=float(rounded_val),
                    shap=round(float(shap_val), 4),
                )
            )

        return RawShapResult(
            base_value=round(base_value, 4),
            output_value=round(output_value, 4),
            contributions=contributions,
        )


def top_shap_factors(
    contributions: list[ShapContribution],
    top_k: int = 6,
) -> list[ShapContribution]:
    """Return the top_k features ranked by absolute SHAP contribution."""
    return sorted(contributions, key=lambda c: abs(c.shap), reverse=True)[:top_k]
