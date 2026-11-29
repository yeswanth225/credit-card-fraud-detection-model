"""Verification endpoint for processing new transactions with classical and quantum models."""
from fastapi import APIRouter, HTTPException, Query, Depends
from pydantic import BaseModel, ConfigDict, Field
from typing import Optional, Dict, List, Any
from sqlalchemy.orm import Session
from datetime import datetime, timezone
import math
import uuid
import numpy as np
import shap
import warnings
from .analyst import get_model_data, get_or_create_card_control
from .notifications import create_notification_record
from .security_utils import assert_no_sensitive_credentials, sanitize_text
from ..ml.quantum_model import predict_quantum, get_quantum_model_info
from ..database.connection import get_db
from ..database.models import RiskPolicyConfig, SecurityEvent, Transaction, TransactionStatus
from ..config import (
    CLASSICAL_DECISION_THRESHOLD,
    ANALYST_TRIAGE_CLEAR_THRESHOLD,
    CANONICAL_FEATURE_NAMES,
    CLASSICAL_MODEL_METADATA,
)

router = APIRouter()


class TransactionInput(BaseModel):
    """Input transaction data."""
    model_config = ConfigDict(extra="allow")
    amount: float = Field(default=100.0, gt=0.0, le=10_000_000.0, description="Transaction amount (> 0)")
    time_delta: float = Field(default=0.0, description="Seconds elapsed since reference")
    features: Dict[str, float] = Field(default_factory=dict, description="Feature dictionary e.g. {'V1': 0.0, ..., 'V28': 0.0}")


class SHAPExplanation(BaseModel):
    """SHAP-based explanation."""
    feature: str
    shap_value: float
    original_value: float


class PredictionResponse(BaseModel):
    """Prediction with explanations and standardized model metadata."""
    transaction_id: str
    is_fraud: bool = Field(description="Fraud decision using canonical decision threshold")
    fraud_probability: float = Field(description="Raw XGBoost predicted fraud probability score")
    decision_threshold: float = Field(description="Production classical decision threshold")
    prediction_certainty: float = Field(description="Distance from 0.50 decision boundary max(p, 1-p); not empirical confidence")
    model: Dict[str, Any] = Field(description="Canonical model metadata")
    is_fraud_classical: bool
    fraud_probability_classical: float
    confidence_classical: float
    is_fraud_quantum: Optional[bool] = None
    fraud_probability_quantum: Optional[float] = None
    confidence_quantum: Optional[float] = None
    explanation_classical: Dict
    explanation_quantum: Optional[Dict] = None
    model_agreement: Optional[bool] = None
    recommendation: str

    class Config:
        from_attributes = True


class BatchPredictionResponse(BaseModel):
    """Batch prediction response."""
    results: List[PredictionResponse]
    summary: Dict

    class Config:
        from_attributes = True


@router.post("/predict", response_model=PredictionResponse)
async def predict(
    transaction: TransactionInput,
    use_quantum: bool = Query(False, description="Whether to also run quantum model"),
):
    """
    Predict fraud status for a single transaction using classical (and optionally quantum) models.

    The classical model uses all 30 features trained on the real European dataset.
    The quantum model uses 4 selected features (V14, V4, V12, V8) on a 4-qubit circuit.
    """
    try:
        assert_no_sensitive_credentials(transaction.model_dump())
        if not math.isfinite(transaction.amount) or not math.isfinite(transaction.time_delta):
            raise HTTPException(status_code=422, detail="Amount and time_delta must be finite numbers.")
        data = get_model_data()
        model = data["model"]
        scaler = data["scaler"]

        # Build feature vector matching 30 features: V1-V28, Time, Amount
        feature_cols = CANONICAL_FEATURE_NAMES
        row_vals = []
        for col in feature_cols:
            if col == "Time":
                row_vals.append(float(transaction.time_delta))
            elif col == "Amount":
                row_vals.append(float(transaction.amount))
            else:
                row_vals.append(float(transaction.features.get(col, 0.0)))

        X_raw = np.array(row_vals).reshape(1, -1)

        # Classical prediction
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            X_scaled = scaler.transform(X_raw)

            if hasattr(model, "predict_proba"):
                prob_classical = float(model.predict_proba(X_scaled)[0, 1])
            else:
                import xgboost as xgb
                dmatrix = xgb.DMatrix(X_scaled)
                prob_classical = float(model.predict(dmatrix)[0])

        is_fraud_classical = prob_classical >= CLASSICAL_DECISION_THRESHOLD
        prediction_certainty = max(prob_classical, 1.0 - prob_classical)
        confidence_classical = prediction_certainty

        # Feature contributions for classical model
        importances = getattr(model, "feature_importances_", None)
        classical_features = []
        if importances is not None and len(importances) == len(feature_cols):
            sorted_idx = np.argsort(importances)[::-1]
            for idx in sorted_idx[:5]:
                col_name = feature_cols[idx]
                classical_features.append({
                    "feature": col_name,
                    "importance": float(importances[idx]),
                    "value": float(row_vals[idx]),
                })

        explanation_classical = {
            "model": "XGBoost (30 Features)",
            "threshold": CLASSICAL_DECISION_THRESHOLD,
            "decision": "Fraudulent" if is_fraud_classical else "Legitimate",
            "fraud_probability": round(prob_classical, 6),
            "probability": round(prob_classical, 6),
            "top_features": classical_features,
            "prediction_certainty": round(prediction_certainty, 4),
            "confidence": round(confidence_classical, 4),
            "training_samples": 227845,
        }

        # Quantum prediction (if requested)
        is_fraud_quantum = None
        prob_quantum = None
        confidence_quantum = None
        explanation_quantum = None
        model_agreement = None

        if use_quantum:
            is_fraud_quantum, prob_quantum, explanation_dict = predict_quantum(
                X_raw, scaler, model_type="qsvc", threshold=0.5
            )
            if "error" not in explanation_dict:
                confidence_quantum = max(prob_quantum, 1.0 - prob_quantum)
                explanation_quantum = {
                    **explanation_dict,
                    "confidence": confidence_quantum,
                    "training_samples": 150,
                }
                model_agreement = is_fraud_classical == is_fraud_quantum

        # Generate recommendation
        if model_agreement is False:
            recommendation = "⚠️ Model disagreement detected. Manual review recommended."
        elif is_fraud_classical:
            recommendation = "🚨 BLOCK: High fraud probability from classical model."
        else:
            recommendation = "✅ APPROVE: Transaction appears legitimate."

        return PredictionResponse(
            transaction_id=f"tx_{np.random.randint(100000, 999999)}",
            is_fraud=is_fraud_classical,
            fraud_probability=round(prob_classical, 4),
            decision_threshold=CLASSICAL_DECISION_THRESHOLD,
            prediction_certainty=round(prediction_certainty, 4),
            model={
                "name": "XGBoost",
                "version": "phase1",
                "features": len(feature_cols),
                "threshold": CLASSICAL_DECISION_THRESHOLD,
            },
            is_fraud_classical=is_fraud_classical,
            fraud_probability_classical=round(prob_classical, 4),
            confidence_classical=round(confidence_classical, 4),
            is_fraud_quantum=is_fraud_quantum,
            fraud_probability_quantum=round(prob_quantum, 4) if prob_quantum is not None else None,
            confidence_quantum=round(confidence_quantum, 4) if confidence_quantum is not None else None,
            explanation_classical=explanation_classical,
            explanation_quantum=explanation_quantum,
            model_agreement=model_agreement,
            recommendation=recommendation,
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Inference error: {str(e)}")


@router.post("/batch-predict", response_model=BatchPredictionResponse)
async def batch_predict(
    transactions: List[TransactionInput],
    use_quantum: bool = Query(False, description="Whether to also run quantum model"),
):
    """
    Predict fraud status for multiple transactions.

    Returns aggregated statistics and per-transaction predictions.
    """
    if not transactions:
        raise HTTPException(status_code=400, detail="Transaction list cannot be empty")

    results = []
    fraud_count = 0
    quantum_agreement_count = 0

    for tx in transactions:
        result = await predict(tx, use_quantum=use_quantum)
        results.append(result)

        if result.is_fraud_classical:
            fraud_count += 1
        if result.model_agreement is not None and result.model_agreement:
            quantum_agreement_count += 1

    summary = {
        "total_transactions": len(transactions),
        "flagged_fraud": fraud_count,
        "fraud_rate": round(fraud_count / len(transactions) * 100, 2) if transactions else 0,
        "avg_confidence": round(
            np.mean([r.confidence_classical for r in results]), 4
        ),
    }

    if use_quantum:
        summary["quantum_agreement_rate"] = round(
            quantum_agreement_count / len(transactions) * 100, 2
        ) if transactions else 0

    return BatchPredictionResponse(results=results, summary=summary)


@router.get("/model-info")
async def get_model_info():
    """Get information about available models and benchmark status."""
    quantum_info = get_quantum_model_info()

    return {
        "classical_model": {
            "type": "XGBoost (30 Features)",
            "version": "Phase 1 Production Baseline",
            "threshold": CLASSICAL_DECISION_THRESHOLD,
            "metrics": {
                "pr_auc": 0.8716,
                "roc_auc": 0.9692,
                "f1": 0.8723,
                "recall": 0.8367,
                "precision": 0.9111,
                "fpr": 0.00014,
            },
            "training_samples": 227845,
            "test_samples": 56962,
        },
        "quantum_models": quantum_info,
        "features_selected": {
            "classical": CANONICAL_FEATURE_NAMES,
            "quantum": ["V14", "V4", "V12", "V8"],
        },
        "note": "Classical model uses full 30-feature pipeline. Quantum models use 4-feature subset on 4-qubit circuits.",
    }


@router.get("/health")
async def health():
    """Health check for verification service."""
    data = get_model_data()
    quantum_info = get_quantum_model_info()

    return {
        "status": "healthy",
        "classical_model": "loaded" if data.get("model") is not None else "error",
        "quantum_models": "available" if quantum_info.get("available") else "not_loaded",
        "database": "ready",
    }


# ============================================================================
# Real-Time Pre-Authorization Fraud Prevention Workflow
# ============================================================================

class PreAuthRequest(BaseModel):
    model_config = ConfigDict(extra="allow")
    transaction_id: Optional[str] = Field(default=None, max_length=128)
    idempotency_key: Optional[str] = Field(default=None, max_length=128)
    amount: float = Field(default=100.0, gt=0.0, le=10_000_000.0, description="Transaction amount (> 0)")
    merchant: Optional[str] = Field(default="Online Merchant", max_length=200)
    category: Optional[str] = Field(default="Retail", max_length=120)
    card_id: Optional[str] = Field(default="card_default", max_length=64)
    time_delta: Optional[float] = 0.0
    is_international: bool = False
    is_online: bool = True
    is_atm: bool = False
    source: Optional[str] = Field(default="demo_simulation", max_length=60)
    features: Optional[Dict[str, float]] = Field(default_factory=dict)


class PreAuthResponse(BaseModel):
    transaction_id: str
    amount: float
    merchant: str
    category: str = "Retail"
    status: str  # approved, hold, pending_verification, declined_frozen, declined_policy
    authorization_outcome: str  # approved, hold, step_up, declined
    risk_level: str  # low, medium, high
    fraud_probability: float
    decision_threshold: float
    prediction_certainty: float
    card_frozen: bool
    auto_freeze_triggered: bool
    explanation: str
    top_contributing_features: List[Dict[str, Any]]
    security_event_id: Optional[str] = None
    duplicate: bool = False
    created_at: str

    class Config:
        from_attributes = True


@router.post("/pre-auth", response_model=PreAuthResponse)
async def evaluate_pre_auth(
    payload: PreAuthRequest,
    db: Session = Depends(get_db),
):
    """
    Real-time event evaluation (demonstration/authorized source).
    Note: Does not claim physical POS blocking without an issuer/processor integration.
    """
    assert_no_sensitive_credentials(payload.model_dump())
    if not math.isfinite(payload.amount) or not math.isfinite(payload.time_delta or 0.0):
        raise HTTPException(status_code=422, detail="Amount and time_delta must be finite numbers.")

    merchant_clean = sanitize_text(payload.merchant, 200, "Online Merchant")
    category_clean = sanitize_text(payload.category, 120, "Retail")
    card_id_clean = sanitize_text(payload.card_id, 64, "card_default")
    source_clean = sanitize_text(payload.source, 60, "demo_simulation")

    # Duplicate submission protection (idempotency_key or explicit transaction_id)
    idem_key = sanitize_text(payload.idempotency_key, 128) or None
    if idem_key:
        existing = db.query(Transaction).filter(Transaction.idempotency_key == idem_key).first()
        if existing:
            prob_val = float(existing.fraud_probability_classical or 0.0)
            return PreAuthResponse(
                transaction_id=existing.transaction_id,
                amount=existing.amount,
                merchant=existing.merchant or merchant_clean,
                category=existing.category or category_clean,
                status=existing.status.value,
                authorization_outcome="approved" if existing.status == TransactionStatus.APPROVED else ("hold" if existing.status == TransactionStatus.HOLD else ("step_up" if existing.status == TransactionStatus.PENDING_VERIFICATION else "declined")),
                risk_level=existing.risk_level or ("high" if prob_val >= CLASSICAL_DECISION_THRESHOLD else ("medium" if prob_val >= ANALYST_TRIAGE_CLEAR_THRESHOLD else "low")),
                fraud_probability=prob_val,
                decision_threshold=CLASSICAL_DECISION_THRESHOLD,
                prediction_certainty=float(max(prob_val, 1.0 - prob_val)),
                card_frozen=False,
                auto_freeze_triggered=False,
                explanation="Duplicate submission prevented: returning existing persisted transaction record.",
                top_contributing_features=(existing.explanation_classical or {}).get("top_shap", []),
                duplicate=True,
                created_at=existing.created_at.strftime("%Y-%m-%d %H:%M:%S") if existing.created_at else datetime.utcnow().strftime("%Y-%m-%d %H:%M:%S"),
            )

    tx_id = sanitize_text(payload.transaction_id, 128) or f"TXN-PRE-{int(datetime.utcnow().timestamp() * 1000)}-{uuid.uuid4().hex[:4]}"
    existing_tx = db.query(Transaction).filter(Transaction.transaction_id == tx_id).first()
    if existing_tx:
        prob_val = float(existing_tx.fraud_probability_classical or 0.0)
        return PreAuthResponse(
            transaction_id=existing_tx.transaction_id,
            amount=existing_tx.amount,
            merchant=existing_tx.merchant or merchant_clean,
            category=existing_tx.category or category_clean,
            status=existing_tx.status.value,
            authorization_outcome="approved" if existing_tx.status == TransactionStatus.APPROVED else ("hold" if existing_tx.status == TransactionStatus.HOLD else ("step_up" if existing_tx.status == TransactionStatus.PENDING_VERIFICATION else "declined")),
            risk_level=existing_tx.risk_level or ("high" if prob_val >= CLASSICAL_DECISION_THRESHOLD else ("medium" if prob_val >= ANALYST_TRIAGE_CLEAR_THRESHOLD else "low")),
            fraud_probability=prob_val,
            decision_threshold=CLASSICAL_DECISION_THRESHOLD,
            prediction_certainty=float(max(prob_val, 1.0 - prob_val)),
            card_frozen=False,
            auto_freeze_triggered=False,
            explanation="Duplicate transaction_id prevented: returning existing persisted record.",
            top_contributing_features=(existing_tx.explanation_classical or {}).get("top_shap", []),
            duplicate=True,
            created_at=existing_tx.created_at.strftime("%Y-%m-%d %H:%M:%S") if existing_tx.created_at else datetime.utcnow().strftime("%Y-%m-%d %H:%M:%S"),
        )

    card = get_or_create_card_control(db, card_id_clean)

    # 1. Card Control Gates (Frozen + Spending Limit + Channel Controls)
    policy_block_reason = None
    if card.is_frozen:
        policy_block_reason = f"Card is currently frozen ({card.frozen_reason or 'security hold'})."
    elif payload.amount > card.spending_limit:
        policy_block_reason = f"Amount ${payload.amount:.2f} exceeds configured card spending limit (${card.spending_limit:.2f})."
    elif payload.is_international and not card.international_allowed:
        policy_block_reason = "International transactions are disabled in Card Security controls."
    elif payload.is_online and not card.online_payments_allowed:
        policy_block_reason = "Online/card-not-present payments are disabled in Card Security controls."
    elif payload.is_atm and not card.atm_withdrawals_allowed:
        policy_block_reason = "ATM withdrawals are disabled in Card Security controls."

    if policy_block_reason:
        sec_evt = SecurityEvent(
            event_id=f"sec_{uuid.uuid4().hex[:12]}",
            event_type="policy_block",
            severity="warning",
            title=f"Blocked by Card Control: {merchant_clean}",
            description=policy_block_reason,
            transaction_id=tx_id,
            details={"merchant": merchant_clean, "amount": payload.amount, "card_id": card_id_clean},
        )
        db.add(sec_evt)
        create_notification_record(
            db,
            transaction_id=tx_id,
            severity="warning",
            title=f"Transaction Blocked: {merchant_clean}",
            message=policy_block_reason,
            risk_level="high",
            amount=float(payload.amount),
            dedupe_key=f"preauth:{tx_id}:policy_block",
        )
        blocked_tx = Transaction(
            transaction_id=tx_id,
            amount=float(payload.amount),
            time_delta=float(payload.time_delta or 0.0),
            features=payload.features or {},
            merchant=merchant_clean,
            category=category_clean,
            source=source_clean,
            idempotency_key=idem_key,
            is_fraud_classical=bool(card.is_frozen),
            fraud_probability_classical=1.0 if card.is_frozen else 0.0,
            explanation_classical={"shap_available": False, "top_shap": []},
            model_version_classical="policy_gate",
            status=TransactionStatus.REJECTED,
            reviewed=False,
            decision_locked=True,
            risk_level="high",
            prediction_timestamp=datetime.now(timezone.utc),
            created_at=datetime.utcnow(),
            updated_at=datetime.utcnow(),
        )
        db.add(blocked_tx)
        db.commit()
        return PreAuthResponse(
            transaction_id=tx_id,
            amount=payload.amount,
            merchant=merchant_clean,
            category=category_clean,
            status="declined_frozen" if card.is_frozen else "declined_policy",
            authorization_outcome="declined",
            risk_level="high",
            fraud_probability=1.0 if card.is_frozen else 0.0,
            decision_threshold=CLASSICAL_DECISION_THRESHOLD,
            prediction_certainty=1.0,
            card_frozen=card.is_frozen,
            auto_freeze_triggered=False,
            explanation=f"Authorization Blocked: {policy_block_reason}",
            top_contributing_features=[],
            security_event_id=sec_evt.event_id,
            created_at=datetime.utcnow().strftime("%Y-%m-%d %H:%M:%S"),
        )

    # 2. Model Inference (Canonical XGBoost + Scaler, unchanged 0.70 threshold)
    data = get_model_data()
    model = data["model"]
    scaler = data["scaler"]

    feature_cols = CANONICAL_FEATURE_NAMES
    features_dict = payload.features or {}
    # Keep strictly canonical numeric features in stored features JSON
    clean_features: Dict[str, float] = {}
    row_vals = []
    for col in feature_cols:
        if col == "Time":
            val = float(payload.time_delta or 0.0)
        elif col == "Amount":
            val = float(payload.amount)
        else:
            val = float(features_dict.get(col, 0.0))
        if not math.isfinite(val):
            raise HTTPException(status_code=422, detail=f"Feature {col} must be finite.")
        clean_features[col] = val
        row_vals.append(val)

    X_raw = np.array(row_vals).reshape(1, -1)
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        X_scaled = scaler.transform(X_raw)
        prob_classical = float(model.predict_proba(X_scaled)[0, 1])

    prediction_certainty = float(max(prob_classical, 1.0 - prob_classical))

    # Compute individual per-transaction SHAP values (TreeExplainer cached)
    top_features: List[Dict[str, Any]] = []
    shap_records: List[Dict[str, Any]] = []
    shap_available = False
    try:
        if data.get("explainer") is None:
            data["explainer"] = shap.TreeExplainer(model)
        shap_vals = data["explainer"].shap_values(X_scaled)
        if isinstance(shap_vals, list):
            shap_vals = shap_vals[1]
        shap_row = np.asarray(shap_vals[0], dtype=float)
        base_val = float(
            data["explainer"].expected_value[1]
            if isinstance(data["explainer"].expected_value, (list, np.ndarray))
            else data["explainer"].expected_value
        )
        sorted_idx = np.argsort(np.abs(shap_row))[::-1]
        for idx in sorted_idx[:10]:
            entry = {
                "feature": feature_cols[idx],
                "shap_value": round(float(shap_row[idx]), 5),
                "importance": round(float(abs(shap_row[idx])), 5),
                "value": round(float(row_vals[idx]), 4),
                "base_value": round(base_val, 5),
            }
            shap_records.append(entry)
            if len(top_features) < 5:
                top_features.append(entry)
        shap_available = True
    except Exception:
        shap_available = False

    # 3. Decision & Application-Level Risk Escalation Policy
    policy = db.query(RiskPolicyConfig).filter(RiskPolicyConfig.policy_id == "default_policy").first()
    escalation_amount = policy.high_value_escalation_amount if policy else 2500.0

    auto_freeze_triggered = False
    security_event_id = None
    now_utc = datetime.now(timezone.utc)

    if prob_classical >= CLASSICAL_DECISION_THRESHOLD:
        status = "hold"
        authorization_outcome = "hold"
        risk_level = "high"
        tx_status_enum = TransactionStatus.HOLD

        if card.auto_freeze_on_fraud:
            card.is_frozen = True
            card.frozen_reason = f"Autonomous freeze: High-risk transaction of ${payload.amount:.2f} at {merchant_clean} (Fraud score: {prob_classical:.1%})"
            card.updated_at = datetime.utcnow()
            auto_freeze_triggered = True

            freeze_evt = SecurityEvent(
                event_id=f"sec_{uuid.uuid4().hex[:12]}",
                event_type="auto_card_freeze",
                severity="critical",
                title="Autonomous Card Freeze Triggered",
                description=card.frozen_reason,
                transaction_id=tx_id,
                details={"fraud_score": prob_classical, "merchant": merchant_clean, "amount": payload.amount},
            )
            db.add(freeze_evt)
            security_event_id = freeze_evt.event_id

        hold_evt = SecurityEvent(
            event_id=f"sec_{uuid.uuid4().hex[:12]}",
            event_type="pre_auth_hold",
            severity="critical",
            title=f"Pre-Auth Hold: ${payload.amount:.2f} at {merchant_clean}",
            description=f"Transaction held for review due to high risk score ({prob_classical:.1%}).",
            transaction_id=tx_id,
            details={"fraud_score": prob_classical, "merchant": merchant_clean, "amount": payload.amount},
        )
        db.add(hold_evt)
        if not security_event_id:
            security_event_id = hold_evt.event_id

        explanation = f"HIGH RISK (Score: {prob_classical:.1%}). Transaction placed on HOLD for analyst/cardholder review."
        if auto_freeze_triggered:
            explanation += " Autonomous card freeze was activated."

        create_notification_record(
            db,
            transaction_id=tx_id,
            severity="critical",
            title=f"High-Risk Transaction Held: {merchant_clean}",
            message=explanation,
            risk_level="high",
            amount=float(payload.amount),
            dedupe_key=f"preauth:{tx_id}:hold",
        )

    elif prob_classical >= ANALYST_TRIAGE_CLEAR_THRESHOLD or payload.amount >= escalation_amount:
        status = "pending_verification"
        authorization_outcome = "step_up"
        risk_level = "medium"
        tx_status_enum = TransactionStatus.PENDING_VERIFICATION

        reason_detail = (
            f"Risk score ({prob_classical:.1%})"
            if prob_classical >= ANALYST_TRIAGE_CLEAR_THRESHOLD
            else f"High-value policy escalation (${payload.amount:.2f} >= ${escalation_amount:.2f})"
        )
        stepup_evt = SecurityEvent(
            event_id=f"sec_{uuid.uuid4().hex[:12]}",
            event_type="step_up_challenge",
            severity="warning",
            title=f"Step-Up Verification: {merchant_clean}",
            description=f"Transaction of ${payload.amount:.2f} at {merchant_clean} flagged for verification ({reason_detail}).",
            transaction_id=tx_id,
            details={"fraud_score": prob_classical, "merchant": merchant_clean, "amount": payload.amount},
        )
        db.add(stepup_evt)
        security_event_id = stepup_evt.event_id
        explanation = f"MEDIUM RISK ({reason_detail}). Secondary verification required."

        create_notification_record(
            db,
            transaction_id=tx_id,
            severity="warning",
            title=f"Verification Required: {merchant_clean}",
            message=explanation,
            risk_level="medium",
            amount=float(payload.amount),
            dedupe_key=f"preauth:{tx_id}:step_up",
        )

    else:
        status = "approved"
        authorization_outcome = "approved"
        risk_level = "low"
        tx_status_enum = TransactionStatus.APPROVED
        explanation = f"LOW RISK (Score: {prob_classical:.1%}). Transaction approved under policy."

    # 4. Persist Transaction + SHAP atomically
    tx_record = Transaction(
        transaction_id=tx_id,
        amount=float(payload.amount),
        time_delta=float(payload.time_delta or 0.0),
        features=clean_features,
        merchant=merchant_clean,
        category=category_clean,
        source=source_clean,
        idempotency_key=idem_key,
        is_fraud_classical=prob_classical >= CLASSICAL_DECISION_THRESHOLD,
        fraud_probability_classical=prob_classical,
        explanation_classical={
            "shap_available": shap_available,
            "top_shap": shap_records,
        },
        model_version_classical="xgb_v1",
        status=tx_status_enum,
        reviewed=False,
        decision_locked=False,
        risk_level=risk_level,
        prediction_timestamp=now_utc,
        created_at=datetime.utcnow(),
        updated_at=datetime.utcnow(),
    )
    db.add(tx_record)
    db.commit()

    return PreAuthResponse(
        transaction_id=tx_id,
        amount=payload.amount,
        merchant=merchant_clean,
        category=category_clean,
        status=status,
        authorization_outcome=authorization_outcome,
        risk_level=risk_level,
        fraud_probability=prob_classical,
        decision_threshold=CLASSICAL_DECISION_THRESHOLD,
        prediction_certainty=prediction_certainty,
        card_frozen=card.is_frozen,
        auto_freeze_triggered=auto_freeze_triggered,
        explanation=explanation,
        top_contributing_features=top_features,
        security_event_id=security_event_id,
        duplicate=False,
        created_at=datetime.utcnow().strftime("%Y-%m-%d %H:%M:%S"),
    )
