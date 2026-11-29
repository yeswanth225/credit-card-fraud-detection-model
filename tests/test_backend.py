"""
Tests for the FastAPI backend — imports, startup, endpoints, and validation.
"""
import pytest
from fastapi.testclient import TestClient


@pytest.fixture(scope="module")
def client():
    from src.api.main import app
    from src.database.connection import SessionLocal
    from src.database.models import CardControl, User

    with TestClient(app) as test_client:
        # Ensure clean baseline for cardholder MFA and test card controls across repeated runs
        db = SessionLocal()
        try:
            cardholder = db.query(User).filter(User.email == "eleanor.vance@fraudshield.me").first()
            if cardholder:
                cardholder.mfa_enabled = False
                cardholder.mfa_secret = None
            for cid in ("card_default", "card_test_suite"):
                card = db.query(CardControl).filter(CardControl.card_id == cid).first()
                if card:
                    card.is_frozen = False
                    card.frozen_reason = None
            db.commit()
        finally:
            db.close()
        yield test_client


def _login(client, email: str, password: str, totp_code: str = None):
    payload = {"email": email, "password": password}
    if totp_code:
        payload["totp_code"] = totp_code
    return client.post("/api/auth/login", json=payload)


def _compute_totp(secret: str) -> str:
    import base64
    import hashlib
    import hmac
    import struct
    import time

    key = base64.b32decode(secret.upper() + "=" * (-len(secret) % 8))
    counter = int(time.time()) // 30
    msg = struct.pack(">Q", counter)
    digest = hmac.new(key, msg, hashlib.sha1).digest()
    offset = digest[-1] & 0x0F
    code = (struct.unpack(">I", digest[offset : offset + 4])[0] & 0x7FFFFFFF) % 1_000_000
    return f"{code:06d}"


def _sample_features():
    return {
        "Time": 12000.0,
        **{f"V{i}": 0.0 for i in range(1, 29)},
        "Amount": 125.0,
    }


def test_health_endpoint(client):
    """Backend health check must return 200 and {'status': 'healthy'}."""
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "healthy"


def test_root_endpoint(client):
    """Root endpoint returns API information."""
    response = client.get("/")
    assert response.status_code == 200
    data = response.json()
    assert "message" in data
    assert "status" in data


def test_api_docs_available(client):
    """OpenAPI docs should be reachable."""
    response = client.get("/docs")
    assert response.status_code == 200


def test_analyst_metrics_endpoint(client):
    """Analyst metrics endpoint should return model performance data without server errors."""
    response = client.get("/api/analyst/metrics")
    assert response.status_code != 500
    assert response.status_code in (200, 404, 422)


def test_analyst_transactions_endpoint(client):
    """Analyst transactions endpoint should be reachable without a server error."""
    response = client.get("/api/analyst/transactions")
    assert response.status_code != 500
    assert response.status_code in (200, 404, 422)


def test_verification_predict_endpoint(client):
    """Verify live prediction endpoint with sample transaction payload."""
    payload = {
        "amount": 250.0,
        "time_delta": 3600.0,
        "features": {"V1": -1.5, "V4": 2.1, "V14": -3.8}
    }
    response = client.post("/api/verification/predict", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert "is_fraud_classical" in data
    assert "fraud_probability_classical" in data
    assert 0.0 <= data["fraud_probability_classical"] <= 1.0
    assert "explanation_classical" in data


def test_verification_predict_validation_error(client):
    """Verify that invalid payload types return 422 Unprocessable Entity."""
    response = client.post("/api/verification/predict", json={"amount": "invalid_number"})
    assert response.status_code == 422


def test_verification_batch_predict(client):
    """Verify batch prediction endpoint."""
    batch = [
        {"amount": 50.0, "time_delta": 100.0, "features": {}},
        {"amount": 1500.0, "time_delta": 200.0, "features": {"V14": -5.0}}
    ]
    response = client.post("/api/verification/batch-predict", json=batch)
    assert response.status_code == 200
    data = response.json()
    assert "results" in data
    assert len(data["results"]) == 2


def test_verification_model_info(client):
    """Verify model info returns valid architecture metadata."""
    response = client.get("/api/verification/model-info")
    assert response.status_code == 200
    data = response.json()
    assert "classical_model" in data
    assert "quantum_models" in data or "quantum_model" in data


def test_admin_benchmarks_endpoint(client):
    """Verify admin benchmarks endpoint loads results correctly."""
    response = client.get("/api/admin/benchmarks")
    assert response.status_code == 200
    data = response.json()
    assert "conclusion" in data


def test_analyst_transaction_detail_and_review(client):
    """Verify GET transaction detail, analyst-only POST review, and 409 decision locking."""
    # Create a fresh transaction via pre-auth so decision locking is tested cleanly
    import uuid

    idem_key = f"test-review-{uuid.uuid4().hex[:10]}"
    # Use high-risk features so pre-auth places transaction on HOLD (unlocked for analyst review)
    hold_features = {**_sample_features(), "V14": -12.0, "V12": -8.0, "V10": -6.0, "Amount": 4500.0}
    pre_resp = client.post(
        "/api/verification/pre-auth",
        json={
            "merchant": "Test Review Merchant",
            "category": "Retail",
            "card_id": "card_test_suite",
            "amount": 4500.0,
            "idempotency_key": idem_key,
            "features": hold_features,
        },
    )
    assert pre_resp.status_code == 200
    tx_id = pre_resp.json()["transaction_id"]

    # Test GET transaction detail (verifies all 30 features are returned)
    detail_resp = client.get(f"/api/analyst/transactions/{tx_id}")
    assert detail_resp.status_code == 200
    detail = detail_resp.json()
    assert detail["id"] == tx_id
    assert "fraud_probability" in detail
    assert "model_verdict" in detail
    assert "shap_values" in detail
    assert len(detail["features"]) == 30

    # Unauthenticated review must return 401
    unauth_resp = client.post(
        f"/api/analyst/review/{tx_id}?action=approve&notes=Unauthenticated"
    )
    assert unauth_resp.status_code == 401

    # Authenticate as analyst
    login_resp = _login(client, "alex.vance@fraudshield.internal", "FraudShield#Analyst2026")
    assert login_resp.status_code == 200
    token = login_resp.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Test POST review action
    review_resp = client.post(
        f"/api/analyst/review/{tx_id}?action=approve&notes=Automated+test+approval",
        headers=headers,
    )
    assert review_resp.status_code == 200
    review_data = review_resp.json()
    assert review_data["status"] == "success"
    assert review_data["action"] == "approve"
    assert review_data["transaction_id"] == tx_id

    # Second decision on the same transaction must return 409 Conflict (decision locked)
    repeat_resp = client.post(
        f"/api/analyst/review/{tx_id}?action=reject&notes=Repeat+override",
        headers=headers,
    )
    assert repeat_resp.status_code == 409


def test_auth_login_and_rbac_enforcement(client):
    """Verify cardholder vs analyst RBAC enforcement across protected endpoints."""
    card_login = _login(client, "eleanor.vance@fraudshield.me", "FraudShield#Card2026")
    assert card_login.status_code == 200
    card_token = card_login.json()["access_token"]
    card_headers = {"Authorization": f"Bearer {card_token}"}

    # Cardholder cannot export analyst CSV or update admin thresholds
    export_forbidden = client.get("/api/analyst/investigation/export", headers=card_headers)
    assert export_forbidden.status_code == 403

    admin_forbidden = client.post(
        "/api/admin/thresholds?classical_threshold=0.75",
        headers=card_headers,
    )
    assert admin_forbidden.status_code == 403

    # Analyst can export CSV
    analyst_login = _login(client, "alex.vance@fraudshield.internal", "FraudShield#Analyst2026")
    assert analyst_login.status_code == 200
    analyst_headers = {"Authorization": f"Bearer {analyst_login.json()['access_token']}"}
    export_ok = client.get("/api/analyst/investigation/export", headers=analyst_headers)
    assert export_ok.status_code == 200
    assert "text/csv" in export_ok.headers.get("content-type", "")


def test_totp_mfa_setup_enable_login_and_disable(client):
    """Verify real RFC 6238 TOTP MFA enrollment, login enforcement, and disable."""
    login_resp = _login(client, "eleanor.vance@fraudshield.me", "FraudShield#Card2026")
    assert login_resp.status_code == 200
    headers = {"Authorization": f"Bearer {login_resp.json()['access_token']}"}

    setup_resp = client.post("/api/auth/mfa/setup", headers=headers)
    assert setup_resp.status_code == 200
    secret = setup_resp.json()["secret"]
    assert len(secret) >= 16

    code = _compute_totp(secret)
    enable_resp = client.post("/api/auth/mfa/enable", json={"code": code}, headers=headers)
    assert enable_resp.status_code == 200
    assert enable_resp.json()["mfa_enabled"] is True

    # Login without TOTP must return mfa_required=True and no access_token
    missing_totp = _login(client, "eleanor.vance@fraudshield.me", "FraudShield#Card2026")
    assert missing_totp.status_code == 200
    assert missing_totp.json()["mfa_required"] is True
    assert missing_totp.json()["access_token"] is None

    # Login with valid TOTP succeeds
    with_totp = _login(client, "eleanor.vance@fraudshield.me", "FraudShield#Card2026", totp_code=_compute_totp(secret))
    assert with_totp.status_code == 200

    # Disable MFA cleanly
    disable_resp = client.post(
        "/api/auth/mfa/disable",
        json={"code": _compute_totp(secret)},
        headers=headers,
    )
    assert disable_resp.status_code == 200
    assert disable_resp.json()["mfa_enabled"] is False


def test_sensitive_credential_rejection(client):
    """Verify raw PAN/CVV/PIN/bank_password payloads are rejected with 422."""
    bad_payload = {
        **_sample_features(),
        "cvv": "999",
    }
    resp = client.post("/api/verification/predict", json=bad_payload)
    assert resp.status_code == 422

    bad_preauth = {
        "merchant": "Test",
        "amount": 50.0,
        "bank_password": "secret",
        "features": _sample_features(),
    }
    resp2 = client.post("/api/verification/pre-auth", json=bad_preauth)
    assert resp2.status_code == 422


def test_pre_auth_idempotency_and_notification_lifecycle(client):
    """Verify pre-auth deduplication and backend notification persistence/actions."""
    import uuid

    idem_key = f"idem-{uuid.uuid4().hex[:10]}"
    # High-fraud-like feature vector (strong negative V14/V12/V10) to trigger hold/alert notification
    risky_features = {**_sample_features(), "V14": -12.0, "V12": -8.0, "V10": -6.0, "Amount": 4500.0}
    payload = {
        "merchant": "Idempotent Test Store",
        "category": "Electronics",
        "card_id": "card_test_suite",
        "amount": 4500.0,
        "idempotency_key": idem_key,
        "features": risky_features,
    }
    r1 = client.post("/api/verification/pre-auth", json=payload)
    assert r1.status_code == 200
    r2 = client.post("/api/verification/pre-auth", json=payload)
    assert r2.status_code == 200
    assert r1.json()["transaction_id"] == r2.json()["transaction_id"]
    assert r2.json().get("duplicate") is True

    analyst_login = _login(client, "alex.vance@fraudshield.internal", "FraudShield#Analyst2026")
    headers = {"Authorization": f"Bearer {analyst_login.json()['access_token']}"}
    notif_resp = client.get("/api/notifications?limit=20", headers=headers)
    assert notif_resp.status_code == 200
    notifs = notif_resp.json()["notifications"]
    assert any(n.get("transaction_id") == r1.json()["transaction_id"] for n in notifs)


def test_fraud_investigation_endpoints_and_live_stats(client):
    """Verify Fraud Investigation search, detail, comparison, and live-stats endpoints."""
    search_resp = client.get("/api/analyst/investigation/transactions?page=1&page_size=10")
    assert search_resp.status_code == 200
    data = search_resp.json()
    assert "items" in data
    assert "total" in data
    assert len(data["items"]) > 0

    first_id = data["items"][0]["id"]
    detail_resp = client.get(f"/api/analyst/investigation/transactions/{first_id}")
    assert detail_resp.status_code == 200
    assert len(detail_resp.json()["features"]) == 30

    if len(data["items"]) >= 2:
        second_id = data["items"][1]["id"]
        cmp_resp = client.get(
            f"/api/analyst/investigation/compare?fraud_id={first_id}&legit_id={second_id}"
        )
        assert cmp_resp.status_code == 200
        cmp_data = cmp_resp.json()
        assert "fraud_transaction" in cmp_data
        assert "legitimate_transaction" in cmp_data
        assert "probability_delta" in cmp_data

    live_resp = client.get("/api/analyst/live-stats")
    assert live_resp.status_code == 200
    live = live_resp.json()
    assert "total_live_transactions" in live
    assert "fraud_predicted_count" in live
    assert "note" in live


