"""
Train and evaluate an Isolation Forest anomaly detection model.

Run from the ml_engine directory:
    python training/train_isolation_forest.py

Expected inputs:
    data/processed/train.csv
    data/processed/validation.csv
    data/processed/test.csv

Outputs:
    artifacts/isolation_forest.joblib
    artifacts/isolation_forest_metadata.json

Scoring convention:
    anomaly_score = -pipeline.score_samples(X)
    Scores lie in (0, 1), where higher values indicate more anomalous
    transactions (matching the FraudShield AI frontend convention).
"""
from __future__ import annotations

from datetime import datetime, timezone
import json
from pathlib import Path
import time

import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import IsolationForest
from sklearn.metrics import average_precision_score, roc_auc_score
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

ROOT = Path(__file__).resolve().parents[1]
PROCESSED_DIR = ROOT / "data" / "processed"
ARTIFACT_DIR = ROOT / "artifacts"
ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)

TRAIN_PATH = PROCESSED_DIR / "train.csv"
VALIDATION_PATH = PROCESSED_DIR / "validation.csv"
TEST_PATH = PROCESSED_DIR / "test.csv"

# Unsupervised anomaly alert rate (~0.42%, slightly broader than the ~0.17% fraud rate)
CONTAMINATION = 0.0042
N_ESTIMATORS = 200
MAX_SAMPLES = 256


def compute_anomaly_scores(pipeline: Pipeline, X: pd.DataFrame) -> np.ndarray:
    """Convert sklearn score_samples (negative) to 0..1 anomaly score (higher = more anomalous)."""
    return np.clip(-pipeline.score_samples(X), 0.0, 1.0)


def summarize_split(
    scores: np.ndarray,
    y_true: np.ndarray,
    threshold: float,
) -> dict[str, float | int]:
    """Summarize anomaly detection behavior against labeled fraud ground truth."""
    flagged = scores >= threshold
    flagged_count = int(flagged.sum())
    fraud_total = int(y_true.sum())
    fraud_flagged = int((flagged & (y_true == 1)).sum())

    return {
        "samples": int(len(scores)),
        "flaggedAnomalies": flagged_count,
        "anomalyRatePercent": round((flagged_count / max(len(scores), 1)) * 100.0, 4),
        "averageScore": round(float(scores.mean()), 4),
        "p95Score": round(float(np.percentile(scores, 95)), 4),
        "maxScore": round(float(scores.max()), 4),
        "fraudCases": fraud_total,
        "fraudFlaggedAsAnomaly": fraud_flagged,
        "fraudCaptureRecall": round(fraud_flagged / max(fraud_total, 1), 4),
        "prAucAgainstFraud": round(float(average_precision_score(y_true, scores)), 6),
        "rocAucAgainstFraud": round(float(roc_auc_score(y_true, scores)), 6),
    }


def main() -> None:
    for path in (TRAIN_PATH, VALIDATION_PATH, TEST_PATH):
        if not path.exists():
            raise FileNotFoundError(
                f"Missing {path}. Run notebooks/02_preprocessing.ipynb first."
            )

    train_df = pd.read_csv(TRAIN_PATH)
    val_df = pd.read_csv(VALIDATION_PATH)
    test_df = pd.read_csv(TEST_PATH)

    feature_columns = [c for c in train_df.columns if c != "Class"]
    X_train = train_df[feature_columns]
    X_val = val_df[feature_columns]
    y_val = val_df["Class"].astype(int).to_numpy()
    X_test = test_df[feature_columns]
    y_test = test_df["Class"].astype(int).to_numpy()

    preprocessor = ColumnTransformer(
        transformers=[
            ("scale_numeric", StandardScaler(), ["Time", "Amount"]),
        ],
        remainder="passthrough",
        verbose_feature_names_out=False,
    )

    iforest = IsolationForest(
        n_estimators=N_ESTIMATORS,
        max_samples=MAX_SAMPLES,
        contamination=CONTAMINATION,
        max_features=1.0,
        random_state=42,
        n_jobs=-1,
    )

    pipeline = Pipeline(
        steps=[
            ("preprocessing", preprocessor),
            ("detector", iforest),
        ]
    )

    print("Training Isolation Forest on training split...")
    start = time.perf_counter()
    pipeline.fit(X_train)
    training_time_sec = round(time.perf_counter() - start, 2)

    # -offset_ is sklearn's exact threshold on the (-score_samples) scale
    fitted_threshold = round(float(-pipeline.named_steps["detector"].offset_), 4)

    val_scores = compute_anomaly_scores(pipeline, X_val)
    test_scores = compute_anomaly_scores(pipeline, X_test)

    val_summary = summarize_split(val_scores, y_val, fitted_threshold)
    test_summary = summarize_split(test_scores, y_test, fitted_threshold)

    artifact_path = ARTIFACT_DIR / "isolation_forest.joblib"
    joblib.dump(pipeline, artifact_path)

    metadata = {
        "version": "iforest-v1.0.0",
        "artifact": artifact_path.name,
        "nEstimators": N_ESTIMATORS,
        "maxSamples": MAX_SAMPLES,
        "contamination": CONTAMINATION,
        "maxFeatures": len(feature_columns),
        "threshold": fitted_threshold,
        "scoringConvention": "anomaly_score = clip(-pipeline.score_samples(X), 0.0, 1.0)",
        "featureColumns": feature_columns,
        "trainingSamples": int(len(X_train)),
        "trainingTimeSec": training_time_sec,
        "lastTrained": datetime.now(timezone.utc).isoformat(),
        "validationSummary": val_summary,
        "testSummary": test_summary,
    }

    metadata_path = ARTIFACT_DIR / "isolation_forest_metadata.json"
    with metadata_path.open("w", encoding="utf-8") as f:
        json.dump(metadata, f, indent=2)

    print(
        f"\nTrained Isolation Forest in {training_time_sec:.2f}s "
        f"(fitted threshold = {fitted_threshold:.4f})"
    )
    print("\nValidation anomaly summary:")
    print(pd.Series(val_summary).to_string())
    print("\nHeld-out test anomaly summary:")
    print(pd.Series(test_summary).to_string())
    print(f"\nSaved artifact and metadata to: {ARTIFACT_DIR}")


if __name__ == "__main__":
    main()
