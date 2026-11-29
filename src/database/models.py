"""Core database models."""
from sqlalchemy import Column, Integer, Float, String, Boolean, JSON, DateTime, Enum, Text
from sqlalchemy.sql import func
from .connection import Base
import enum


class TransactionStatus(str, enum.Enum):
    """Status of a transaction review."""

    PENDING = "pending"  # Pending review
    APPROVED = "approved"  # Analyst approved as legitimate
    REJECTED = "rejected"  # Analyst rejected as fraud
    QUANTUM_PENDING = "quantum_pending"  # Quantum model pending
    HOLD = "hold"  # Suspicious pre-authorization hold
    PENDING_VERIFICATION = "pending_verification"  # Step-up verification required


class Transaction(Base):
    """Transaction record."""

    __tablename__ = "transactions"

    id = Column(Integer, primary_key=True, index=True)
    transaction_id = Column(String, unique=True, index=True, nullable=False)
    amount = Column(Float, nullable=False)
    time_delta = Column(Float, nullable=False)

    # Client-reported features (PCA-transformed V2 - effectively the original features)
    features = Column(JSON, nullable=False)

    # Bidirectional predictions
    is_fraud_classical = Column(Boolean, nullable=True)
    fraud_probability_classical = Column(Float, nullable=True)

    is_fraud_quantum = Column(Boolean, nullable=True)
    fraud_probability_quantum = Column(Float, nullable=True)

    # Explanation data
    explanation_classical = Column(JSON, nullable=True)
    explanation_quantum = Column(JSON, nullable=True)

    # Status and review
    status = Column(
        Enum(TransactionStatus, name="transaction_status"),
        default=TransactionStatus.PENDING,
        nullable=False,
    )
    reviewed = Column(Boolean, default=False)
    analyst_notes = Column(String, nullable=True)
    reviewed_at = Column(DateTime(timezone=True), nullable=True)

    # Model metadata
    model_version_classical = Column(String, default="xgb_v1")
    model_version_quantum = Column(String, nullable=True)

    # Timestamps
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), onupdate=func.now(), nullable=False)

    # Extended metadata, decision integrity & investigation fields
    merchant = Column(String(200), nullable=True)
    category = Column(String(120), nullable=True)
    source = Column(String(60), default="api", nullable=True)
    idempotency_key = Column(String(128), unique=True, index=True, nullable=True)
    reviewed_by = Column(String(120), nullable=True)
    decision_locked = Column(Boolean, default=False, nullable=False)
    risk_level = Column(String(20), nullable=True)
    prediction_timestamp = Column(DateTime(timezone=True), nullable=True)
    ground_truth_label = Column(Boolean, nullable=True)


class Experiment(Base):
    """Experiment/log entry for tracking model training and experiments."""

    __tablename__ = "experiments"

    id = Column(Integer, primary_key=True, index=True)
    experiment_id = Column(String, unique=True, index=True, nullable=False)
    experiment_type = Column(String, nullable=False)  # "retrain_classical", "retrain_quantum", etc.
    model_type = Column(String, nullable=False)
    model_version = Column(String, nullable=False)

    # Metrics
    auc_pr = Column(Float, nullable=True)
    precision = Column(Float, nullable=True)
    recall = Column(Float, nullable=True)
    f1 = Column(Float, nullable=True)
    training_time_seconds = Column(Float, nullable=True)
    inference_latency_ms = Column(Float, nullable=True)

    # Drift information
    drift_detected = Column(Boolean, default=False)
    drift_awareness_window = Column(Float, nullable=True)

    # Timestamps
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), onupdate=func.now(), nullable=False)

    # Extended metadata, decision integrity & investigation fields
    merchant = Column(String(200), nullable=True)
    category = Column(String(120), nullable=True)
    source = Column(String(60), default="api", nullable=True)
    idempotency_key = Column(String(128), unique=True, index=True, nullable=True)
    reviewed_by = Column(String(120), nullable=True)
    decision_locked = Column(Boolean, default=False, nullable=False)
    risk_level = Column(String(20), nullable=True)
    prediction_timestamp = Column(DateTime(timezone=True), nullable=True)
    ground_truth_label = Column(Boolean, nullable=True)


class DriftEvent(Base):
    """Drift event log for monitoring."""

    __tablename__ = "drift_events"

    id = Column(Integer, primary_key=True, index=True)
    event_id = Column(String, unique=True, index=True, nullable=False)
    detected_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    drift_type = Column(String(100), nullable=True)
    adwin_window_size = Column(Float, nullable=True)
    adwin_confidence = Column(Float, nullable=True)
    affected_features = Column(JSON, nullable=True)
    potential_corrective_action = Column(Text, nullable=True)
    is_handled = Column(Boolean, default=False)
    handled_at = Column(DateTime(timezone=True), nullable=True)


class CardControl(Base):
    """Card freeze and security controls."""

    __tablename__ = "card_controls"

    id = Column(Integer, primary_key=True, index=True)
    card_id = Column(String, unique=True, index=True, default="card_default")
    card_last4 = Column(String, default="4242")
    card_holder = Column(String, default="ALEX R MORGAN")
    expiry = Column(String, default="09/28")
    is_frozen = Column(Boolean, default=False, nullable=False)
    frozen_reason = Column(String, nullable=True)
    auto_freeze_on_fraud = Column(Boolean, default=True, nullable=False)
    spending_limit = Column(Float, default=5000.0, nullable=False)
    international_allowed = Column(Boolean, default=False, nullable=False)
    online_payments_allowed = Column(Boolean, default=True, nullable=False)
    atm_withdrawals_allowed = Column(Boolean, default=True, nullable=False)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)


class SecurityEvent(Base):
    """Security and fraud prevention event audit log."""

    __tablename__ = "security_events"

    id = Column(Integer, primary_key=True, index=True)
    event_id = Column(String, unique=True, index=True, nullable=False)
    event_type = Column(String(50), nullable=False)  # pre_auth_hold, auto_card_freeze, card_frozen, card_unfrozen, step_up_challenge, verify_release
    severity = Column(String(20), default="info", nullable=False)  # info, warning, critical
    title = Column(String(200), nullable=False)
    description = Column(Text, nullable=False)
    transaction_id = Column(String, nullable=True)
    details = Column(JSON, nullable=True)
    timestamp = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class User(Base):
    """Application user with role-based access control and optional TOTP MFA."""

    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(String(64), unique=True, index=True, nullable=False)
    email = Column(String(255), unique=True, index=True, nullable=False)
    full_name = Column(String(150), nullable=False)
    role = Column(String(32), default="cardholder", nullable=False)  # analyst, cardholder, admin
    password_hash = Column(String(255), nullable=False)
    mfa_enabled = Column(Boolean, default=False, nullable=False)
    mfa_secret = Column(String(64), nullable=True)
    oauth_provider = Column(String(50), nullable=True)
    oauth_subject = Column(String(255), nullable=True)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class UserSession(Base):
    """Server-tracked authentication session for revocation and expiration."""

    __tablename__ = "user_sessions"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(String(64), unique=True, index=True, nullable=False)
    user_id = Column(String(64), index=True, nullable=False)
    role = Column(String(32), nullable=False)
    mfa_verified = Column(Boolean, default=False, nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    revoked = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class NotificationRecord(Base):
    """Persisted fraud & security notification history with deduplication."""

    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, index=True)
    notification_id = Column(String(64), unique=True, index=True, nullable=False)
    transaction_id = Column(String(128), index=True, nullable=True)
    severity = Column(String(20), default="warning", nullable=False)  # info, warning, critical
    title = Column(String(200), nullable=False)
    message = Column(Text, nullable=False)
    risk_level = Column(String(20), default="medium", nullable=False)
    amount = Column(Float, nullable=True)
    is_read = Column(Boolean, default=False, nullable=False)
    acknowledged_by = Column(String(120), nullable=True)
    acknowledged_at = Column(DateTime(timezone=True), nullable=True)
    dedupe_key = Column(String(128), unique=True, index=True, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class PushDeviceToken(Base):
    """Registered device tokens for future FCM push notification delivery."""

    __tablename__ = "push_device_tokens"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(String(64), index=True, nullable=False)
    device_label = Column(String(120), nullable=False)
    platform = Column(String(32), default="web", nullable=False)  # web, ios, android
    fcm_token = Column(String(512), unique=True, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class LinkedAccountToken(Base):
    """Tokenized external bank/payment provider references (never stores raw credentials)."""

    __tablename__ = "linked_account_tokens"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(String(64), index=True, nullable=False)
    provider = Column(String(50), nullable=False)  # e.g., plaid_sandbox, stripe_financial_connections
    tokenized_ref = Column(String(255), unique=True, nullable=False)
    institution_name = Column(String(150), nullable=False)
    account_mask = Column(String(8), nullable=False)
    status = Column(String(32), default="tokenized_pending_provider", nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class RiskPolicyConfig(Base):
    """Application-level configurable risk policies (distinct from ML 0.70 threshold)."""

    __tablename__ = "risk_policy_configs"

    id = Column(Integer, primary_key=True, index=True)
    policy_id = Column(String(64), unique=True, default="default_policy", nullable=False)
    high_value_escalation_amount = Column(Float, default=2500.0, nullable=False)
    offline_verification_required_above = Column(Float, default=1000.0, nullable=False)
    require_step_up_on_new_device = Column(Boolean, default=True, nullable=False)
    updated_by = Column(String(120), nullable=True)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)
