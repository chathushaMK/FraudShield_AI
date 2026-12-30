"""
Quick CLI demo for the FraudShield AI ML Inference Engine.

Run from the ml_engine directory:
    python -m inference.run_demo
"""
from __future__ import annotations

import json
from pathlib import Path

import pandas as pd

from inference import FraudInferenceEngine

ROOT = Path(__file__).resolve().parents[1]
TEST_PATH = ROOT / "data" / "processed" / "test.csv"
PCA_COLS = [f"V{i}" for i in range(1, 29)]


def row_to_payload(row: pd.Series, model: str | None = None) -> dict:
    payload = {
        "time": float(row["Time"]),
        "amount": float(row["Amount"]),
        "features": [float(row[col]) for col in PCA_COLS],
    }
    if model is not None:
        payload["model"] = model
    return payload


def main() -> None:
    engine = FraudInferenceEngine()
    print("=== Engine Health ===")
    print(json.dumps(engine.health(), indent=2))

    if not TEST_PATH.exists():
        print(f"\nNo test dataset found at {TEST_PATH}; running synthetic sample.")
        sample_payload = {"time": 50000.0, "amount": 125.50, "features": [0.0] * 28}
        print(json.dumps(engine.predict(sample_payload).model_dump(), indent=2))
        return

    test_df = pd.read_csv(TEST_PATH)
    legit_row = test_df[test_df["Class"] == 0].iloc[0]
    fraud_row = test_df[test_df["Class"] == 1].iloc[0]

    for label, row in [("Legitimate Sample", legit_row), ("Fraud Sample", fraud_row)]:
        print(f"\n=== {label} (Production Model: {engine.production_model_name}) ===")
        pred = engine.predict(row_to_payload(row))
        print(json.dumps(pred.model_dump(), indent=2))

    print("\n=== Full SHAP Explanation (Fraud Sample) ===")
    explanation = engine.explain(row_to_payload(fraud_row), transaction_id="TXN-DEMO-001")
    top_5 = sorted(explanation.contributions, key=lambda c: abs(c.shap), reverse=True)[:5]
    print(
        json.dumps(
            {
                "transactionId": explanation.transactionId,
                "model": explanation.model,
                "baseValue": explanation.baseValue,
                "outputValue": explanation.outputValue,
                "probability": explanation.probability,
                "totalContributions": len(explanation.contributions),
                "top5Factors": [c.model_dump() for c in top_5],
            },
            indent=2,
        )
    )


if __name__ == "__main__":
    main()
