"""
Tune decision thresholds on validation data, select the production fraud model,
and run a single final evaluation on the held-out test set.

Run from the ml_engine directory:
    python evaluation/evaluate_models.py

Expected inputs:
    data/processed/validation.csv
    data/processed/test.csv
    artifacts/logistic_regression.joblib
    artifacts/random_forest.joblib
    artifacts/xgboost.joblib

Outputs:
    artifacts/production_model.json
    artifacts/model_evaluation_summary.json
    artifacts/test_metrics.csv
    evaluation/validation_threshold_sweep.csv
    evaluation/plots/pr_curves_test.png
    evaluation/plots/roc_curves_test.png
    evaluation/plots/confusion_matrices_test.png
"""
from __future__ import annotations

from datetime import datetime, timezone
import json
from pathlib import Path
import time
from typing import Any

import joblib
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from sklearn.metrics import (
    average_precision_score,
    confusion_matrix,
    f1_score,
    precision_recall_curve,
    precision_score,
    recall_score,
    roc_auc_score,
    roc_curve,
)

ROOT = Path(__file__).resolve().parents[1]
PROCESSED_DIR = ROOT / "data" / "processed"
ARTIFACT_DIR = ROOT / "artifacts"
EVAL_DIR = ROOT / "evaluation"
PLOTS_DIR = EVAL_DIR / "plots"
PLOTS_DIR.mkdir(parents=True, exist_ok=True)

VALIDATION_PATH = PROCESSED_DIR / "validation.csv"
TEST_PATH = PROCESSED_DIR / "test.csv"

MODEL_SPECS: list[dict[str, Any]] = [
    {
        "key": "logistic_regression",
        "name": "Logistic Regression",
        "version": "lr-v1.0.0",
        "description": (
            "Interpretable linear baseline with class-weight balancing "
            "and standardized Time/Amount inputs."
        ),
        "artifact": "logistic_regression.joblib",
        "param_keys": ["C", "penalty", "solver", "class_weight", "max_iter"],
    },
    {
        "key": "random_forest",
        "name": "Random Forest",
        "version": "rf-v1.0.0",
        "description": (
            "Bagged ensemble of decision trees with balanced subsample "
            "weighting; robust to outliers and non-linear interactions."
        ),
        "artifact": "random_forest.joblib",
        "param_keys": [
            "n_estimators",
            "max_depth",
            "min_samples_leaf",
            "max_features",
            "class_weight",
        ],
    },
    {
        "key": "xgboost",
        "name": "XGBoost",
        "version": "xgb-v1.0.0",
        "description": (
            "Gradient-boosted trees with scale_pos_weight imbalance handling "
            "and validation-tuned decision threshold."
        ),
        "artifact": "xgboost.joblib",
        "param_keys": [
            "n_estimators",
            "max_depth",
            "learning_rate",
            "subsample",
            "scale_pos_weight",
        ],
    },
]


def compute_classification_metrics(
    y_true: np.ndarray,
    probabilities: np.ndarray,
    threshold: float,
) -> tuple[dict[str, float], dict[str, int]]:
    """Compute core classification metrics and confusion matrix at threshold."""
    predictions = (probabilities >= threshold).astype(int)
    tn, fp, fn, tp = confusion_matrix(y_true, predictions, labels=[0, 1]).ravel()

    metrics = {
        "precision": round(
            float(precision_score(y_true, predictions, zero_division=0)), 6
        ),
        "recall": round(
            float(recall_score(y_true, predictions, zero_division=0)), 6
        ),
        "f1": round(float(f1_score(y_true, predictions, zero_division=0)), 6),
        "rocAuc": round(float(roc_auc_score(y_true, probabilities)), 6),
        "prAuc": round(
            float(average_precision_score(y_true, probabilities)), 6
        ),
    }
    cm = {
        "tn": int(tn),
        "fp": int(fp),
        "fn": int(fn),
        "tp": int(tp),
    }
    return metrics, cm


def tune_threshold_on_validation(
    y_val: np.ndarray,
    val_probs: np.ndarray,
) -> tuple[float, dict[str, float], dict[str, int]]:
    """
    Find the probability threshold that maximizes F1 on validation data.

    Uses all candidate thresholds from precision_recall_curve so tuning is
    exact without touching the held-out test set.
    """
    precisions, recalls, thresholds = precision_recall_curve(y_val, val_probs)

    # precision_recall_curve returns len(thresholds) + 1 precision/recall pairs
    p = precisions[:-1]
    r = recalls[:-1]
    denom = p + r
    f1_scores = np.where(denom > 0, (2.0 * p * r) / np.where(denom > 0, denom, 1.0), 0.0)

    best_idx = int(np.argmax(f1_scores))
    raw_threshold = float(thresholds[best_idx])
    rounded = round(raw_threshold, 6)
    best_threshold = rounded if (0.0 < rounded < 1.0) else raw_threshold

    val_metrics, val_cm = compute_classification_metrics(
        y_val, val_probs, best_threshold
    )
    return best_threshold, val_metrics, val_cm


def build_threshold_sweep(
    model_key: str,
    y_val: np.ndarray,
    val_probs: np.ndarray,
    best_threshold: float,
) -> list[dict[str, Any]]:
    """Evaluate a readable grid of thresholds on validation data."""
    selected_thr = (
        round(best_threshold, 4)
        if round(best_threshold, 4) < 1.0
        else best_threshold
    )
    grid = sorted(
        set([round(x, 2) for x in np.arange(0.10, 0.96, 0.05)] + [selected_thr])
    )
    rows: list[dict[str, Any]] = []
    for thr in grid:
        metrics, cm = compute_classification_metrics(y_val, val_probs, thr)
        rows.append(
            {
                "model": model_key,
                "threshold": thr,
                "is_selected": abs(thr - selected_thr) < 1e-12,
                "precision": metrics["precision"],
                "recall": metrics["recall"],
                "f1": metrics["f1"],
                "tp": cm["tp"],
                "fp": cm["fp"],
                "fn": cm["fn"],
                "tn": cm["tn"],
            }
        )
    return rows


def extract_hyperparameters(
    pipeline: Any,
    param_keys: list[str],
) -> dict[str, str | int | float]:
    """Extract clean, JSON-serializable hyperparameters from the classifier."""
    classifier = pipeline.named_steps["classifier"]
    all_params = classifier.get_params()
    cleaned: dict[str, str | int | float] = {}
    for key in param_keys:
        if key not in all_params:
            continue
        val = all_params[key]
        if val is None or val == "deprecated":
            continue
        if isinstance(val, (np.floating, float)):
            cleaned[key] = round(float(val), 4)
        elif isinstance(val, (np.integer, int)):
            cleaned[key] = int(val)
        else:
            cleaned[key] = str(val)
    return cleaned


def measure_inference_ms(pipeline: Any, X_sample: pd.DataFrame) -> float:
    """Measure average inference latency in milliseconds per single transaction."""
    single_row = X_sample.iloc[[0]]
    # Warm-up call
    _ = pipeline.predict_proba(single_row)

    runs = 25
    start = time.perf_counter()
    for _ in range(runs):
        _ = pipeline.predict_proba(single_row)
    elapsed_ms = ((time.perf_counter() - start) / runs) * 1000.0
    return round(elapsed_ms, 2)


def save_evaluation_plots(
    y_test: np.ndarray,
    plot_payloads: list[dict[str, Any]],
) -> None:
    """Save PR curves, ROC curves, and confusion matrices for the test set."""
    # 1. Precision-Recall Curves
    plt.figure(figsize=(8, 6))
    for item in plot_payloads:
        p, r, _ = precision_recall_curve(y_test, item["test_probs"])
        plt.plot(
            r,
            p,
            linewidth=2,
            label=f"{item['name']} (PR-AUC = {item['test_metrics']['prAuc']:.4f})",
        )
    baseline = float(y_test.mean())
    plt.axhline(
        y=baseline,
        color="gray",
        linestyle="--",
        linewidth=1,
        label=f"Baseline fraud rate ({baseline:.4f})",
    )
    plt.xlabel("Recall")
    plt.ylabel("Precision")
    plt.title("Precision-Recall Curves (Held-Out Test Set)")
    plt.legend(loc="lower left")
    plt.grid(alpha=0.3)
    plt.tight_layout()
    plt.savefig(PLOTS_DIR / "pr_curves_test.png", dpi=150)
    plt.close()

    # 2. ROC Curves
    plt.figure(figsize=(8, 6))
    for item in plot_payloads:
        fpr, tpr, _ = roc_curve(y_test, item["test_probs"])
        plt.plot(
            fpr,
            tpr,
            linewidth=2,
            label=f"{item['name']} (ROC-AUC = {item['test_metrics']['rocAuc']:.4f})",
        )
    plt.plot([0, 1], [0, 1], color="gray", linestyle="--", linewidth=1)
    plt.xlabel("False Positive Rate")
    plt.ylabel("True Positive Rate")
    plt.title("ROC Curves (Held-Out Test Set)")
    plt.legend(loc="lower right")
    plt.grid(alpha=0.3)
    plt.tight_layout()
    plt.savefig(PLOTS_DIR / "roc_curves_test.png", dpi=150)
    plt.close()

    # 3. Confusion Matrices
    fig, axes = plt.subplots(1, len(plot_payloads), figsize=(15, 4.5))
    for ax, item in zip(axes, plot_payloads):
        cm = item["test_cm"]
        matrix = np.array([[cm["tn"], cm["fp"]], [cm["fn"], cm["tp"]]])
        ax.imshow(matrix, cmap="Blues")
        thr_label = (
            f"{item['threshold']:.4f}"
            if item["threshold"] < 0.9999
            else f"{item['threshold']:.8f}"
        )
        ax.set_title(
            f"{item['name']}\n(threshold = {thr_label})",
            fontsize=10,
        )
        ax.set_xticks([0, 1], labels=["Pred Legit", "Pred Fraud"])
        ax.set_yticks([0, 1], labels=["Actual Legit", "Actual Fraud"])
        for row in range(2):
            for col in range(2):
                value = matrix[row, col]
                text_color = "white" if value > matrix.max() * 0.5 else "black"
                ax.text(
                    col,
                    row,
                    f"{value:,}",
                    ha="center",
                    va="center",
                    color=text_color,
                    fontsize=11,
                    fontweight="bold",
                )
    plt.suptitle("Confusion Matrices at Validation-Tuned Thresholds (Test Set)")
    plt.tight_layout()
    plt.savefig(PLOTS_DIR / "confusion_matrices_test.png", dpi=150)
    plt.close()


def main() -> None:
    for path in (VALIDATION_PATH, TEST_PATH):
        if not path.exists():
            raise FileNotFoundError(
                f"Missing {path}. Run notebooks/02_preprocessing.ipynb first."
            )

    val_df = pd.read_csv(VALIDATION_PATH)
    test_df = pd.read_csv(TEST_PATH)

    feature_columns = [c for c in val_df.columns if c != "Class"]
    X_val = val_df[feature_columns]
    y_val = val_df["Class"].astype(int).to_numpy()
    X_test = test_df[feature_columns]
    y_test = test_df["Class"].astype(int).to_numpy()

    evaluated_at = datetime.now(timezone.utc).isoformat()
    sweep_rows: list[dict[str, Any]] = []
    model_records: list[dict[str, Any]] = []
    plot_payloads: list[dict[str, Any]] = []
    test_csv_rows: list[dict[str, Any]] = []

    print(
        f"Loaded validation ({len(val_df):,} rows, {int(y_val.sum())} fraud) "
        f"and test ({len(test_df):,} rows, {int(y_test.sum())} fraud)."
    )

    for spec in MODEL_SPECS:
        artifact_path = ARTIFACT_DIR / spec["artifact"]
        if not artifact_path.exists():
            raise FileNotFoundError(
                f"Missing {artifact_path}. Run training/train_models.py first."
            )

        pipeline = joblib.load(artifact_path)
        trained_at = datetime.fromtimestamp(
            artifact_path.stat().st_mtime, tz=timezone.utc
        ).isoformat()

        # 1. Tune decision threshold strictly on validation data
        val_probs = pipeline.predict_proba(X_val)[:, 1]
        val_default_metrics, _ = compute_classification_metrics(
            y_val, val_probs, threshold=0.50
        )
        best_threshold, val_tuned_metrics, val_tuned_cm = tune_threshold_on_validation(
            y_val, val_probs
        )
        sweep_rows.extend(
            build_threshold_sweep(spec["key"], y_val, val_probs, best_threshold)
        )

        # 2. Evaluate ONCE on the held-out test set using validation-selected threshold
        test_probs = pipeline.predict_proba(X_test)[:, 1]
        test_metrics, test_cm = compute_classification_metrics(
            y_test, test_probs, threshold=best_threshold
        )
        inference_ms = measure_inference_ms(pipeline, X_test)
        hyperparameters = extract_hyperparameters(pipeline, spec["param_keys"])

        model_record = {
            "key": spec["key"],
            "name": spec["name"],
            "version": spec["version"],
            "description": spec["description"],
            "artifact": spec["artifact"],
            "selectedThreshold": best_threshold,
            "metrics": test_metrics,
            "confusionMatrix": test_cm,
            "validationMetricsAt050": val_default_metrics,
            "validationMetricsAtTunedThreshold": val_tuned_metrics,
            "validationConfusionMatrix": val_tuned_cm,
            "inferenceMs": inference_ms,
            "lastTrained": trained_at,
            "hyperparameters": hyperparameters,
        }
        model_records.append(model_record)

        plot_payloads.append(
            {
                "key": spec["key"],
                "name": spec["name"],
                "threshold": best_threshold,
                "test_probs": test_probs,
                "test_metrics": test_metrics,
                "test_cm": test_cm,
            }
        )

        test_csv_rows.append(
            {
                "model": spec["key"],
                "display_name": spec["name"],
                "tuned_threshold": best_threshold,
                "val_f1_at_0.50": val_default_metrics["f1"],
                "val_f1_tuned": val_tuned_metrics["f1"],
                "val_pr_auc": val_tuned_metrics["prAuc"],
                "test_precision": test_metrics["precision"],
                "test_recall": test_metrics["recall"],
                "test_f1": test_metrics["f1"],
                "test_pr_auc": test_metrics["prAuc"],
                "test_roc_auc": test_metrics["rocAuc"],
                "tn": test_cm["tn"],
                "fp": test_cm["fp"],
                "fn": test_cm["fn"],
                "tp": test_cm["tp"],
                "inference_ms": inference_ms,
                "artifact": spec["artifact"],
            }
        )

    # Select production model strictly using validation performance:
    # primary: validation PR-AUC, tie-breaker: validation F1 at tuned threshold.
    selected_record = max(
        model_records,
        key=lambda r: (
            r["validationMetricsAtTunedThreshold"]["prAuc"],
            r["validationMetricsAtTunedThreshold"]["f1"],
        ),
    )

    # Save threshold sweep CSV
    pd.DataFrame(sweep_rows).to_csv(
        EVAL_DIR / "validation_threshold_sweep.csv", index=False
    )

    # Save test evaluation CSV
    test_df_summary = pd.DataFrame(test_csv_rows).sort_values(
        by="test_pr_auc", ascending=False
    )
    test_df_summary.to_csv(ARTIFACT_DIR / "test_metrics.csv", index=False)

    # Save production model pointer & configuration for Task 3 (Inference Engine)
    production_payload = {
        "modelKey": selected_record["key"],
        "modelName": selected_record["name"],
        "version": selected_record["version"],
        "artifact": selected_record["artifact"],
        "threshold": selected_record["selectedThreshold"],
        "selectionCriterion": (
            "Highest validation PR-AUC (average precision) with F1-optimal "
            "threshold tuned strictly on validation data."
        ),
        "featureColumns": feature_columns,
        "validationMetrics": selected_record["validationMetricsAtTunedThreshold"],
        "testMetrics": selected_record["metrics"],
        "testConfusionMatrix": selected_record["confusionMatrix"],
        "inferenceMs": selected_record["inferenceMs"],
        "selectedAt": evaluated_at,
    }
    with (ARTIFACT_DIR / "production_model.json").open("w", encoding="utf-8") as f:
        json.dump(production_payload, f, indent=2)

    # Save dashboard-aligned model evaluation summary for Task 4 (FastAPI)
    evaluation_summary = {
        "productionModel": selected_record["name"],
        "productionModelKey": selected_record["key"],
        "evaluatedAt": evaluated_at,
        "evaluationSet": {
            "name": "creditcard-holdout-test (stratified 20%)",
            "samples": int(len(test_df)),
            "fraudCases": int(y_test.sum()),
        },
        "validationSet": {
            "name": "creditcard-validation (stratified 20%)",
            "samples": int(len(val_df)),
            "fraudCases": int(y_val.sum()),
        },
        "models": model_records,
    }
    with (ARTIFACT_DIR / "model_evaluation_summary.json").open(
        "w", encoding="utf-8"
    ) as f:
        json.dump(evaluation_summary, f, indent=2)

    # Save diagnostic plots
    save_evaluation_plots(y_test, plot_payloads)

    print("\n=== Validation Threshold Tuning & Held-Out Test Evaluation ===")
    print(
        test_df_summary[
            [
                "display_name",
                "tuned_threshold",
                "val_f1_at_0.50",
                "val_f1_tuned",
                "test_precision",
                "test_recall",
                "test_f1",
                "test_pr_auc",
                "test_roc_auc",
                "tp",
                "fp",
                "fn",
            ]
        ].to_string(index=False)
    )
    print(
        f"\nSelected production model: {selected_record['name']} "
        f"(artifact={selected_record['artifact']}, "
        f"threshold={selected_record['selectedThreshold']:.4f})"
    )
    print(f"Saved evaluation outputs in: {ARTIFACT_DIR} and {PLOTS_DIR}")


if __name__ == "__main__":
    main()
