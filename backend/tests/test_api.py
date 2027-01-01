"""
End-to-end verification tests for the FraudShield AI FastAPI Backend (Task 4).

Uses an isolated temporary SQLite database so tests never touch the dev DB.

Run from the project root:
    .\ml_engine\venv\Scripts\python.exe -m unittest discover -s backend/tests -v
"""
from __future__ import annotations

import os
from pathlib import Path
import sys
import tempfile
import unittest

PROJECT_ROOT = Path(__file__).resolve().parents[2]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

# Configure an isolated temp SQLite database BEFORE importing backend.app
_TEMP_DIR = tempfile.TemporaryDirectory()
_TEST_DB_PATH = Path(_TEMP_DIR.name) / "test_fraudshield.db"
os.environ["DATABASE_URL"] = f"sqlite:///{_TEST_DB_PATH.as_posix()}"
os.environ["SEED_DEMO_DATA"] = "true"

from fastapi.testclient import TestClient

from backend.app.db.database import engine as db_engine
from backend.app.main import app


class TestFraudShieldBackendAPI(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.client_cm = TestClient(app)
        cls.client = cls.client_cm.__enter__()

        # Authenticate both Admin and Analyst accounts
        admin_res = cls.client.post(
            "/api/v1/auth/login",
            json={"email": "admin@fraudshield.ai", "password": "Admin123!"},
        )
        assert admin_res.status_code == 200, admin_res.text
        cls.admin_token = admin_res.json()["access_token"]
        cls.admin_headers = {"Authorization": f"Bearer {cls.admin_token}"}

        analyst_res = cls.client.post(
            "/api/v1/auth/login",
            json={"email": "analyst@fraudshield.ai", "password": "Analyst123!"},
        )
        assert analyst_res.status_code == 200, analyst_res.text
        cls.analyst_token = analyst_res.json()["access_token"]
        cls.analyst_headers = {"Authorization": f"Bearer {cls.analyst_token}"}

    @classmethod
    def tearDownClass(cls) -> None:
        cls.client_cm.__exit__(None, None, None)
        db_engine.dispose()
        _TEMP_DIR.cleanup()

    def test_01_health_endpoint_is_public(self) -> None:
        res = self.client.get("/health")
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertEqual(body["status"], "ok")
        self.assertEqual(body["ml_engine"]["status"], "ready")
        self.assertEqual(body["ml_engine"]["productionModel"], "XGBoost")

    def test_02_auth_me_invalid_login_and_logout(self) -> None:
        # Unauthenticated request blocked
        unauth = self.client.get("/api/v1/transactions")
        self.assertEqual(unauth.status_code, 401)

        # Wrong password rejected
        bad = self.client.post(
            "/api/v1/auth/login",
            json={"email": "admin@fraudshield.ai", "password": "WrongPassword!"},
        )
        self.assertEqual(bad.status_code, 401)

        # /me returns current user
        me = self.client.get("/api/v1/auth/me", headers=self.admin_headers)
        self.assertEqual(me.status_code, 200)
        self.assertEqual(me.json()["email"], "admin@fraudshield.ai")
        self.assertEqual(me.json()["role"], "admin")

        # Separate token login + logout revocation
        temp_login = self.client.post(
            "/api/v1/auth/login",
            json={"email": "analyst@fraudshield.ai", "password": "Analyst123!"},
        )
        temp_headers = {"Authorization": f"Bearer {temp_login.json()['access_token']}"}
        logout_res = self.client.post("/api/v1/auth/logout", headers=temp_headers)
        self.assertEqual(logout_res.status_code, 200)
        revoked_me = self.client.get("/api/v1/auth/me", headers=temp_headers)
        self.assertEqual(revoked_me.status_code, 401)

    def test_03_rbac_enforcement_admin_vs_analyst(self) -> None:
        # Analyst cannot access admin-only endpoints
        self.assertEqual(
            self.client.get("/api/v1/admin/users", headers=self.analyst_headers).status_code,
            403,
        )
        self.assertEqual(
            self.client.get("/api/v1/admin/system-config", headers=self.analyst_headers).status_code,
            403,
        )
        self.assertEqual(
            self.client.put(
                "/api/v1/models/production",
                json={"model": "Random Forest"},
                headers=self.analyst_headers,
            ).status_code,
            403,
        )

        # Admin can access admin endpoints
        users_res = self.client.get("/api/v1/admin/users", headers=self.admin_headers)
        self.assertEqual(users_res.status_code, 200)
        self.assertGreaterEqual(len(users_res.json()), 5)

    def test_04_live_ml_fraud_prediction_and_shap_explainability(self) -> None:
        # Pull a real seeded transaction from the DB and verify prediction + SHAP
        txns_res = self.client.get(
            "/api/v1/transactions?page=1&page_size=5&sort_by=riskScore&sort_dir=desc",
            headers=self.analyst_headers,
        )
        self.assertEqual(txns_res.status_code, 200)
        items = txns_res.json()["items"]
        self.assertGreater(len(items), 0)
        top_txn = items[0]

        # Run live prediction using its features
        pred_res = self.client.post(
            "/api/v1/predictions/fraud",
            json={
                "amount": top_txn["amount"],
                "time": top_txn["time"],
                "features": top_txn["features"],
                "model": "XGBoost",
            },
            headers=self.analyst_headers,
        )
        self.assertEqual(pred_res.status_code, 200)
        pred = pred_res.json()
        self.assertFalse(pred["is_simulated"])
        self.assertEqual(pred["model"], "XGBoost")
        self.assertEqual(len(pred["top_factors"]), 6)
        self.assertGreaterEqual(pred["risk_score"], 0)
        self.assertLessEqual(pred["risk_score"], 100)

        # Explain stored transaction via live TreeSHAP
        exp_res = self.client.get(
            f"/api/v1/explainability/{top_txn['id']}",
            headers=self.analyst_headers,
        )
        self.assertEqual(exp_res.status_code, 200)
        exp = exp_res.json()
        self.assertEqual(exp["transaction_id"], top_txn["id"])
        self.assertFalse(exp["is_illustrative"])
        self.assertEqual(len(exp["contributions"]), 30)

    def test_05_transaction_ingest_and_status_update(self) -> None:
        # Ingest & score a new transaction
        new_txn_res = self.client.post(
            "/api/v1/transactions",
            json={
                "amount": 499.95,
                "time": 42000.0,
                "features": [0.0] * 28,
                "merchant": "Test Store",
                "merchant_category": "Retail",
                "channel": "Online",
                "location": "Boston, US",
                "card_last4": "9876",
            },
            headers=self.analyst_headers,
        )
        self.assertEqual(new_txn_res.status_code, 201)
        created = new_txn_res.json()
        txn_id = created["id"]
        self.assertEqual(created["merchant"], "Test Store")

        # Update its status
        patch_res = self.client.patch(
            f"/api/v1/transactions/{txn_id}/status",
            json={"status": "under_review"},
            headers=self.analyst_headers,
        )
        self.assertEqual(patch_res.status_code, 200)
        self.assertEqual(patch_res.json()["status"], "under_review")

    def test_06_dashboard_anomalies_reports_models_notifications(self) -> None:
        dash = self.client.get("/api/v1/dashboard/summary", headers=self.analyst_headers)
        self.assertEqual(dash.status_code, 200)
        self.assertEqual(len(dash.json()["kpis"]), 4)
        self.assertEqual(len(dash.json()["risk_distribution"]), 4)

        anomalies = self.client.get("/api/v1/anomalies", headers=self.analyst_headers)
        self.assertEqual(anomalies.status_code, 200)
        self.assertIn("summary", anomalies.json())
        self.assertIn("model", anomalies.json())
        self.assertIn("distribution", anomalies.json())

        reports = self.client.get("/api/v1/reports", headers=self.analyst_headers)
        self.assertEqual(reports.status_code, 200)
        self.assertIn("from", reports.json()["range"])
        self.assertIn("totals", reports.json())

        perf = self.client.get("/api/v1/models/performance", headers=self.analyst_headers)
        self.assertEqual(perf.status_code, 200)
        self.assertEqual(len(perf.json()["models"]), 3)
        self.assertEqual(perf.json()["production_model"], "XGBoost")

        notifs = self.client.get("/api/v1/notifications", headers=self.analyst_headers)
        self.assertEqual(notifs.status_code, 200)
        self.assertGreaterEqual(len(notifs.json()), 3)

    def test_07_admin_user_crud_config_and_model_promotion(self) -> None:
        # Create user
        create_res = self.client.post(
            "/api/v1/admin/users",
            json={
                "name": "Nadia Perera",
                "email": "nadia@fraudshield.ai",
                "role": "analyst",
                "title": "Risk Analyst",
                "department": "Fraud Operations",
                "mfa_enabled": True,
            },
            headers=self.admin_headers,
        )
        self.assertEqual(create_res.status_code, 201)
        uid = create_res.json()["id"]

        # Update user
        patch_res = self.client.patch(
            f"/api/v1/admin/users/{uid}",
            json={"status": "suspended"},
            headers=self.admin_headers,
        )
        self.assertEqual(patch_res.status_code, 200)
        self.assertEqual(patch_res.json()["status"], "suspended")

        # Delete user
        del_res = self.client.delete(f"/api/v1/admin/users/{uid}", headers=self.admin_headers)
        self.assertEqual(del_res.status_code, 204)

        # System config GET & PUT
        cfg = self.client.get("/api/v1/admin/system-config", headers=self.admin_headers).json()
        cfg["api_rate_limit_per_min"] = 2000
        put_cfg = self.client.put(
            "/api/v1/admin/system-config", json=cfg, headers=self.admin_headers
        )
        self.assertEqual(put_cfg.status_code, 200)
        self.assertEqual(put_cfg.json()["api_rate_limit_per_min"], 2000)

        # Promote Random Forest, then restore XGBoost
        prom = self.client.put(
            "/api/v1/models/production",
            json={"model": "Random Forest"},
            headers=self.admin_headers,
        )
        self.assertEqual(prom.status_code, 200)
        self.assertEqual(prom.json()["production_model"], "Random Forest")

        restore = self.client.put(
            "/api/v1/models/production",
            json={"model": "XGBoost"},
            headers=self.admin_headers,
        )
        self.assertEqual(restore.status_code, 200)
        self.assertEqual(restore.json()["production_model"], "XGBoost")

        # Audit logs recorded
        logs = self.client.get("/api/v1/admin/audit-logs", headers=self.admin_headers)
        self.assertEqual(logs.status_code, 200)
        self.assertGreater(len(logs.json()), 2)

    def test_08_analyst_case_workflow(self) -> None:
        # List seeded cases
        cases = self.client.get("/api/v1/analyst/cases", headers=self.analyst_headers)
        self.assertEqual(cases.status_code, 200)
        self.assertGreaterEqual(len(cases.json()), 1)

        # Pick a transaction and create a new case
        txn_id = self.client.get(
            "/api/v1/transactions?page=1&page_size=1", headers=self.analyst_headers
        ).json()["items"][0]["id"]

        created_case = self.client.post(
            "/api/v1/analyst/cases",
            json={
                "title": "Verify unusual cross-border spend",
                "transaction_id": txn_id,
                "priority": "high",
                "assignee": "Marcus Chen",
                "summary": "Reviewing high SHAP contribution on V14.",
            },
            headers=self.analyst_headers,
        )
        self.assertEqual(created_case.status_code, 201)
        case_id = created_case.json()["id"]

        # Add investigation note
        noted = self.client.post(
            f"/api/v1/analyst/cases/{case_id}/notes",
            json={"author": "Marcus Chen", "content": "Cardholder confirmed unauthorized charge."},
            headers=self.analyst_headers,
        )
        self.assertEqual(noted.status_code, 200)
        self.assertEqual(len(noted.json()["notes"]), 1)

        # Resolve as fraud -> linked transaction should sync to 'fraudulent'
        resolved = self.client.patch(
            f"/api/v1/analyst/cases/{case_id}",
            json={"status": "resolved_fraud"},
            headers=self.analyst_headers,
        )
        self.assertEqual(resolved.status_code, 200)
        self.assertEqual(resolved.json()["status"], "resolved_fraud")

        linked_txn = self.client.get(
            f"/api/v1/transactions/{txn_id}", headers=self.analyst_headers
        ).json()
        self.assertEqual(linked_txn["status"], "fraudulent")


if __name__ == "__main__":
    unittest.main()
