"""
Train baseline fraud-classification models.

Run from the ml_engine directory:
    python training/train_models.py

Expected input files:
    data/processed/train.csv
    data/processed/validation.csv

The test split is intentionally not used here. Use it once after choosing
the model and decision threshold using validation data.
"""
from pathlib import Path
import json

import joblib
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    average_precision_score,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from xgboost import XGBClassifier

ROOT = Path(__file__).resolve().parents[1]
PROCESSED_DIR = ROOT / "data" / "processed"
ARTIFACT_DIR = ROOT / "artifacts"
ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)

TRAIN_PATH = PROCESSED_DIR / "train.csv"
VALIDATION_PATH = PROCESSED_DIR / "validation.csv"

for path in (TRAIN_PATH, VALIDATION_PATH):
    if not path.exists():
        raise FileNotFoundError(
            f"Missing {path}. Run notebooks/02_preprocessing.ipynb first."
        )

train_df = pd.read_csv(TRAIN_PATH)
val_df = pd.read_csv(VALIDATION_PATH)

X_train = train_df.drop(columns=["Class"])
y_train = train_df["Class"].astype(int)
X_val = val_df.drop(columns=["Class"])
y_val = val_df["Class"].astype(int)

# Calculate the positive-class weight using training data only.
negative_count = int((y_train == 0).sum())
positive_count = int((y_train == 1).sum())
scale_pos_weight = negative_count / max(positive_count, 1)

def build_preprocessor():
    """Return a fresh transformer for each model pipeline."""
    return ColumnTransformer(
        transformers=[
            ("scale_numeric", StandardScaler(), ["Time", "Amount"]),
        ],
        remainder="passthrough",
        verbose_feature_names_out=False,
    )

models = {
    "logistic_regression": LogisticRegression(
        max_iter=2000,
        class_weight="balanced",
        random_state=42,
    ),
    "random_forest": RandomForestClassifier(
        n_estimators=200,
        class_weight="balanced_subsample",
        random_state=42,
        n_jobs=-1,
    ),
    "xgboost": XGBClassifier(
        n_estimators=300,
        max_depth=4,
        learning_rate=0.05,
        scale_pos_weight=scale_pos_weight,
        eval_metric="logloss",
        random_state=42,
        n_jobs=-1,
    ),
}

results = []

for model_name, estimator in models.items():
    print(f"\nTraining {model_name}...")
    pipeline = Pipeline(
        steps=[
            ("preprocessing", build_preprocessor()),
            ("classifier", estimator),
        ]
    )
    pipeline.fit(X_train, y_train)

    probabilities = pipeline.predict_proba(X_val)[:, 1]
    # 0.50 is a baseline threshold, not necessarily the best operational choice.
    predictions = (probabilities >= 0.50).astype(int)

    metrics = {
        "model": model_name,
        "precision_at_0.50": precision_score(
            y_val, predictions, zero_division=0
        ),
        "recall_at_0.50": recall_score(
            y_val, predictions, zero_division=0
        ),
        "f1_at_0.50": f1_score(y_val, predictions, zero_division=0),
        "average_precision_pr_auc": average_precision_score(
            y_val, probabilities
        ),
        "roc_auc": roc_auc_score(y_val, probabilities),
    }

    artifact_path = ARTIFACT_DIR / f"{model_name}.joblib"
    joblib.dump(pipeline, artifact_path)
    metrics["artifact"] = artifact_path.name
    results.append(metrics)

    print(pd.Series(metrics).to_string())

results_df = pd.DataFrame(results).sort_values(
    by="average_precision_pr_auc", ascending=False
)
results_df.to_csv(ARTIFACT_DIR / "validation_metrics.csv", index=False)

with (ARTIFACT_DIR / "validation_metrics.json").open("w", encoding="utf-8") as file:
    json.dump(results, file, indent=2)

print("\nValidation comparison:")
print(results_df.to_string(index=False))
print(f"\nSaved model pipelines and metrics in: {ARTIFACT_DIR}")
print(
    "\nReminder: choose a model and decision threshold using validation data, "
    "then evaluate the selected model once on the held-out test set."
)
