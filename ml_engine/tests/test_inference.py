"""
Verification test suite for the FraudShield AI ML Inference Engine (Task 3).

Run from the ml_engine directory:
    python -m unittest discover -s tests -v
"""
from __future__ import annotations

import math
from pathlib import Path
import sys
import unittest

import pandas as pd
from pydantic import ValidationError

ML_ENGINE_ROOT = Path(__file__).resolve().parents[1]
if str(ML_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(ML_ENGINE_ROOT))

from inference import (
    DEFAULT_RISK_THRESHOLDS,
    FraudInferenceEngine,
    FraudPredictionRequest,
    calculate_risk_score,
    get_risk_level,
)

TEST_CSV = ML_ENGINE_ROOT / "data" / "processed" / "test.csv"
PCA_COLS = [f"V{i}" for i in range(1, 29)]
EXPECTED_FEATURE_SET = {"Time", "Amount", *PCA_COLS}


def _row_to_payload(row: pd.Series, model: str | None = None) -> dict:
    payload = {
        "time": float(row["Time"]),
        "amount": float(row["Amount"]),
        "features": [float(row[c]) for c in PCA_COLS],
    }
    if model is not None:
        payload["model"] = model
    return payload


class TestRiskScoring(unittest.TestCase):
    def test_boundary_consistency_across_thresholds(self) -> None:
        for threshold in (0.265, 0.50, 0.960912, 0.999999998):
            at_thr = calculate_risk_score(threshold, threshold)
            below_thr = calculate_risk_score(threshold * 0.5, threshold)
            above_thr = calculate_risk_score(min(1.0, threshold + (1.0 - threshold) * 0.9), threshold)

            self.assertGreaterEqual(at_thr, DEFAULT_RISK_THRESHOLDS.high)
            self.assertLess(below_thr, DEFAULT_RISK_THRESHOLDS.high)
            self.assertGreaterEqual(above_thr, at_thr)
            self.assertEqual(get_risk_level(0), "low")
            self.assertEqual(get_risk_level(35), "medium")
            self.assertEqual(get_risk_level(65), "high")
            self.assertEqual(get_risk_level(92), "critical")

    def test_extreme_probabilities(self) -> None:
        self.assertEqual(calculate_risk_score(0.0, 0.5), 0)
        self.assertEqual(calculate_risk_score(1.0, 0.5), 100)


class TestFraudInferenceEngine(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.engine = FraudInferenceEngine()
        test_df = pd.read_csv(TEST_CSV)
        cls.legit_rows = test_df[test_df["Class"] == 0].head(5)
        cls.fraud_rows = test_df[test_df["Class"] == 1].head(5)

    def test_health_and_loaded_artifacts(self) -> None:
        health = self.engine.health()
        self.assertEqual(health["status"], "ready")
        self.assertEqual(health["productionModel"], "XGBoost")
        self.assertTrue(health["isolationForestLoaded"])
        self.assertCountEqual(
            health["loadedClassifiers"],
            ["Logistic Regression", "Random Forest", "XGBoost"],
        )

    def test_predict_all_classifiers_and_consistency(self) -> None:
        fraud_row = self.fraud_rows.iloc[0]
        legit_row = self.legit_rows.iloc[0]

        for model_name in ("XGBoost", "Random Forest", "Logistic Regression"):
            fraud_pred = self.engine.predict(_row_to_payload(fraud_row, model=model_name))
            legit_pred = self.engine.predict(_row_to_payload(legit_row, model=model_name))

            for pred in (fraud_pred, legit_pred):
                self.assertEqual(pred.model, model_name)
                self.assertFalse(pred.isSimulated)
                self.assertGreaterEqual(pred.probability, 0.0)
                self.assertLessEqual(pred.probability, 1.0)
                self.assertGreaterEqual(pred.riskScore, 0)
                self.assertLessEqual(pred.riskScore, 100)
                self.assertGreaterEqual(pred.anomalyScore, 0.0)
                self.assertLessEqual(pred.anomalyScore, 1.0)
                self.assertEqual(len(pred.topFactors), 6)

                # Label and riskScore must agree with the decision threshold
                if pred.label == "fraud":
                    self.assertGreaterEqual(pred.riskScore, 60)
                    self.assertIn(pred.riskLevel, ("high", "critical"))
                else:
                    self.assertLess(pred.riskScore, 60)
                    self.assertIn(pred.riskLevel, ("low", "medium"))

            # Fraud sample should score strictly higher than legitimate sample
            self.assertGreater(fraud_pred.riskScore, legit_pred.riskScore)

    def test_shap_explanations_all_classifiers(self) -> None:
        fraud_row = self.fraud_rows.iloc[0]
        for model_name in ("XGBoost", "Random Forest", "Logistic Regression"):
            exp = self.engine.explain(
                _row_to_payload(fraud_row, model=model_name),
                transaction_id="TXN-TEST-1",
            )
            self.assertEqual(exp.transactionId, "TXN-TEST-1")
            self.assertEqual(exp.model, model_name)
            self.assertFalse(exp.isIllustrative)
            self.assertEqual(len(exp.contributions), 30)
            self.assertEqual({c.feature for c in exp.contributions}, EXPECTED_FEATURE_SET)
            self.assertTrue(all(math.isfinite(c.shap) for c in exp.contributions))

            reconstructed = exp.baseValue + sum(c.shap for c in exp.contributions)
            self.assertAlmostEqual(reconstructed, exp.outputValue, delta=0.05)

    def test_batch_prediction_matches_single(self) -> None:
        payloads = [_row_to_payload(self.legit_rows.iloc[i]) for i in range(3)] + [
            _row_to_payload(self.fraud_rows.iloc[i]) for i in range(3)
        ]
        batch_results = self.engine.predict_batch(payloads, include_shap=False)
        self.assertEqual(len(batch_results), len(payloads))

        single_first = self.engine.predict(payloads[0])
        single_last = self.engine.predict(payloads[-1])
        self.assertAlmostEqual(batch_results[0].probability, single_first.probability, places=5)
        self.assertEqual(batch_results[0].riskScore, single_first.riskScore)
        self.assertAlmostEqual(batch_results[-1].probability, single_last.probability, places=5)
        self.assertEqual(batch_results[-1].riskScore, single_last.riskScore)

    def test_anomaly_scoring(self) -> None:
        fraud_row = self.fraud_rows.iloc[0]
        result = self.engine.score_anomaly(
            amount=float(fraud_row["Amount"]),
            time_sec=float(fraud_row["Time"]),
            features=[float(fraud_row[c]) for c in PCA_COLS],
        )
        self.assertGreaterEqual(result.anomalyScore, 0.0)
        self.assertLessEqual(result.anomalyScore, 1.0)
        self.assertEqual(len(result.topDeviations), 3)

    def test_model_promotion_and_threshold_override(self) -> None:
        original = self.engine.production_model_name
        try:
            perf = self.engine.set_production_model("Random Forest", persist=False)
            self.assertEqual(perf["productionModel"], "Random Forest")
            self.assertEqual(self.engine.production_model_name, "Random Forest")

            # Custom threshold override
            payload = _row_to_payload(self.legit_rows.iloc[0])
            payload["threshold"] = 0.0001
            pred = self.engine.predict(payload)
            self.assertEqual(pred.threshold, 0.0001)
            self.assertEqual(pred.model, "Random Forest")
        finally:
            self.engine.set_production_model(original, persist=False)

    def test_input_validation_errors(self) -> None:
        with self.assertRaises(ValidationError):
            FraudPredictionRequest(amount=-10.0, time=100.0, features=[0.0] * 28)

        with self.assertRaises(ValidationError):
            FraudPredictionRequest(amount=10.0, time=100.0, features=[0.0] * 10)

        with self.assertRaises(ValidationError):
            FraudPredictionRequest(amount=10.0, time=100.0, features=[float("nan")] + [0.0] * 27)

        with self.assertRaises(ValueError):
            self.engine.predict(
                {"amount": 10.0, "time": 100.0, "features": [0.0] * 28, "model": "UnknownModel"}
            )


if __name__ == "__main__":
    unittest.main()
