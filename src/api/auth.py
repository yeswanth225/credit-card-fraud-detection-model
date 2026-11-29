"""Authentication, RBAC, TOTP MFA, OAuth provider status, and tokenized security endpoints."""
import os
import uuid
from datetime import datetime, timedelta, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..database.connection import get_db
from ..database.models import (
    LinkedAccountToken,
    PushDeviceToken,
    RiskPolicyConfig,
    User,
    UserSession,
)
from .security_utils import (
    assert_no_sensitive_credentials,
    build_otpauth_uri,
    create_access_token,
    decode_access_token,
    generate_totp_secret,
    hash_password,
    sanitize_text,
    verify_password,
    verify_totp_code,
)

router = APIRouter()


def seed_default_users(db: Session) -> None:
    """Seed default analyst and cardholder accounts if users table is empty."""
    if db.query(User).count() > 0:
        return

    analyst_password = os.getenv("DEMO_ANALYST_PASSWORD", "FraudShield#Analyst2026")
    cardholder_password = os.getenv("DEMO_CARDHOLDER_PASSWORD", "FraudShield#Card2026")

    users = [
        User(
            user_id="usr_analyst_01",
            email="alex.vance@fraudshield.internal",
            full_name="Alex Vance",
            role="analyst",
            password_hash=hash_password(analyst_password),
            mfa_enabled=False,
        ),
        User(
            user_id="usr_cardholder_01",
            email="eleanor.vance@fraudshield.me",
            full_name="Eleanor Vance",
            role="cardholder",
            password_hash=hash_password(cardholder_password),
            mfa_enabled=False,
        ),
    ]
    db.add_all(users)
    db.commit()


# ---------------------------------------------------------------------------
# Request / Response Schemas
# ---------------------------------------------------------------------------

class LoginRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=255)
    password: str = Field(..., min_length=1, max_length=255)
    totp_code: Optional[str] = Field(default=None, max_length=12)


class AuthUserInfo(BaseModel):
    user_id: str
    email: str
    full_name: str
    role: str
    mfa_enabled: bool


class LoginResponse(BaseModel):
    status: str  # "authenticated" or "mfa_required"
    access_token: Optional[str] = None
    token_type: str = "bearer"
    expires_in: Optional[int] = None
    user: AuthUserInfo
    mfa_required: bool = False


class MfaVerifyRequest(BaseModel):
    code: str = Field(..., min_length=6, max_length=12)


class LinkedAccountRequest(BaseModel):
    provider: str = Field(..., min_length=2, max_length=50)
    tokenized_ref: str = Field(..., min_length=6, max_length=255)
    institution_name: str = Field(..., min_length=2, max_length=150)
    account_mask: str = Field(..., min_length=4, max_length=4, pattern=r"^\d{4}$")


class PushDeviceRequest(BaseModel):
    device_label: str = Field(..., min_length=2, max_length=120)
    platform: str = Field(default="web", pattern=r"^(web|ios|android)$")
    fcm_token: str = Field(..., min_length=12, max_length=512)


class RiskPolicyUpdateRequest(BaseModel):
    high_value_escalation_amount: float = Field(..., ge=50.0, le=1_000_000.0)
    offline_verification_required_above: float = Field(..., ge=10.0, le=500_000.0)
    require_step_up_on_new_device: bool = True


# ---------------------------------------------------------------------------
# Auth Dependencies (RBAC)
# ---------------------------------------------------------------------------

def get_current_user(
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
) -> User:
    """Validate Bearer JWT token and verify active non-revoked session."""
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Authentication required. Provide a valid Bearer token.")

    token = authorization.split(" ", 1)[1].strip()
    claims = decode_access_token(token)
    session_id = claims.get("sid")
    user_id = claims.get("sub")

    if not session_id or not user_id:
        raise HTTPException(status_code=401, detail="Malformed session claims.")

    session = (
        db.query(UserSession)
        .filter(UserSession.session_id == session_id, UserSession.user_id == user_id)
        .first()
    )
    if not session or session.revoked:
        raise HTTPException(status_code=401, detail="Session has been revoked or does not exist.")

    now_naive = datetime.now(timezone.utc).replace(tzinfo=None)
    exp = session.expires_at.replace(tzinfo=None) if session.expires_at.tzinfo else session.expires_at
    if exp < now_naive:
        raise HTTPException(status_code=401, detail="Session has expired. Please sign in again.")

    user = db.query(User).filter(User.user_id == user_id, User.is_active == True).first()  # noqa: E712
    if not user:
        raise HTTPException(status_code=401, detail="User account is inactive or not found.")
    return user


def require_analyst(current_user: User = Depends(get_current_user)) -> User:
    """Restrict access to authenticated analysts or admins."""
    if current_user.role not in {"analyst", "admin"}:
        raise HTTPException(
            status_code=403,
            detail="Analyst or administrator role required to perform transaction decisions or investigation exports.",
        )
    return current_user


# ---------------------------------------------------------------------------
# Authentication, MFA & OAuth Endpoints
# ---------------------------------------------------------------------------

@router.get("/providers")
async def get_auth_providers():
    """Report genuinely configured OAuth/OIDC and MFA capabilities (never fake unconfigured providers)."""
    google_configured = bool(os.getenv("OAUTH_GOOGLE_CLIENT_ID") and os.getenv("OAUTH_GOOGLE_CLIENT_SECRET"))
    github_configured = bool(os.getenv("OAUTH_GITHUB_CLIENT_ID") and os.getenv("OAUTH_GITHUB_CLIENT_SECRET"))
    return {
        "password_auth": True,
        "totp_mfa": True,
        "oauth_providers": {
            "google": {
                "configured": google_configured,
                "required_env": ["OAUTH_GOOGLE_CLIENT_ID", "OAUTH_GOOGLE_CLIENT_SECRET"],
            },
            "github": {
                "configured": github_configured,
                "required_env": ["OAUTH_GITHUB_CLIENT_ID", "OAUTH_GITHUB_CLIENT_SECRET"],
            },
        },
        "hardware_secure_enclave": {
            "supported_in_browser": False,
            "note": "Web browsers cannot directly access iOS/Android Hardware Secure Enclave. Native mobile SDK integration is required for hardware key attestation.",
        },
    }


@router.post("/oauth/{provider}/authorize")
async def oauth_authorize(provider: str):
    """Initiate OAuth 2.0 flow only when provider credentials are configured."""
    provider_clean = sanitize_text(provider, max_length=32).lower()
    if provider_clean == "google" and os.getenv("OAUTH_GOOGLE_CLIENT_ID"):
        return {
            "provider": "google",
            "configured": True,
            "authorization_url": (
                "https://accounts.google.com/o/oauth2/v2/auth"
                f"?client_id={os.getenv('OAUTH_GOOGLE_CLIENT_ID')}&response_type=code&scope=openid%20email%20profile"
            ),
        }
    if provider_clean == "github" and os.getenv("OAUTH_GITHUB_CLIENT_ID"):
        return {
            "provider": "github",
            "configured": True,
            "authorization_url": (
                "https://github.com/login/oauth/authorize"
                f"?client_id={os.getenv('OAUTH_GITHUB_CLIENT_ID')}&scope=read:user%20user:email"
            ),
        }
    raise HTTPException(
        status_code=501,
        detail=(
            f"OAuth provider '{provider_clean}' is not configured. "
            "Set the provider client ID and secret environment variables on the backend."
        ),
    )


@router.post("/login", response_model=LoginResponse)
async def login(payload: LoginRequest, db: Session = Depends(get_db)):
    """Authenticate user with email + password and enforce TOTP MFA when enabled."""
    assert_no_sensitive_credentials(payload.model_dump())
    seed_default_users(db)

    email = sanitize_text(payload.email, max_length=255).lower()
    user = db.query(User).filter(User.email == email, User.is_active == True).first()  # noqa: E712
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    if user.mfa_enabled and user.mfa_secret:
        if not payload.totp_code:
            return LoginResponse(
                status="mfa_required",
                mfa_required=True,
                user=AuthUserInfo(
                    user_id=user.user_id,
                    email=user.email,
                    full_name=user.full_name,
                    role=user.role,
                    mfa_enabled=user.mfa_enabled,
                ),
            )
        if not verify_totp_code(user.mfa_secret, payload.totp_code):
            raise HTTPException(status_code=401, detail="Invalid MFA authenticator code.")

    session_id = f"sess_{uuid.uuid4().hex}"
    expires_seconds = 3600 * 8
    expires_at = datetime.now(timezone.utc) + timedelta(seconds=expires_seconds)
    db.add(
        UserSession(
            session_id=session_id,
            user_id=user.user_id,
            role=user.role,
            mfa_verified=bool(user.mfa_enabled),
            expires_at=expires_at,
            revoked=False,
        )
    )
    db.commit()

    token = create_access_token(
        {"sub": user.user_id, "email": user.email, "role": user.role, "sid": session_id},
        expires_in_seconds=expires_seconds,
    )

    return LoginResponse(
        status="authenticated",
        access_token=token,
        expires_in=expires_seconds,
        mfa_required=False,
        user=AuthUserInfo(
            user_id=user.user_id,
            email=user.email,
            full_name=user.full_name,
            role=user.role,
            mfa_enabled=user.mfa_enabled,
        ),
    )


@router.get("/me", response_model=AuthUserInfo)
async def get_me(current_user: User = Depends(get_current_user)):
    """Return currently authenticated user profile."""
    return AuthUserInfo(
        user_id=current_user.user_id,
        email=current_user.email,
        full_name=current_user.full_name,
        role=current_user.role,
        mfa_enabled=current_user.mfa_enabled,
    )


@router.post("/logout")
async def logout(
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    """Revoke active server-side session token."""
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1].strip()
        try:
            claims = decode_access_token(token)
            sid = claims.get("sid")
            if sid:
                session = db.query(UserSession).filter(UserSession.session_id == sid).first()
                if session:
                    session.revoked = True
                    db.commit()
        except HTTPException:
            pass
    return {"status": "logged_out"}


@router.post("/mfa/setup")
async def setup_mfa(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Generate a real RFC 6238 TOTP secret and otpauth URI for authenticator enrollment."""
    secret = generate_totp_secret()
    current_user.mfa_secret = secret
    db.commit()
    return {
        "mfa_enabled": current_user.mfa_enabled,
        "secret": secret,
        "otpauth_uri": build_otpauth_uri(current_user.email, secret),
    }


@router.post("/mfa/enable")
async def enable_mfa(
    payload: MfaVerifyRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Verify a 6-digit authenticator code and activate TOTP MFA on the account."""
    if not current_user.mfa_secret:
        raise HTTPException(status_code=400, detail="Run MFA setup first to generate a TOTP secret.")
    if not verify_totp_code(current_user.mfa_secret, payload.code):
        raise HTTPException(status_code=400, detail="Invalid 6-digit authenticator code.")
    current_user.mfa_enabled = True
    db.commit()
    return {"status": "mfa_enabled", "mfa_enabled": True}


@router.post("/mfa/disable")
async def disable_mfa(
    payload: MfaVerifyRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Disable TOTP MFA after verifying current authenticator code."""
    if not current_user.mfa_enabled or not current_user.mfa_secret:
        return {"status": "mfa_disabled", "mfa_enabled": False}
    if not verify_totp_code(current_user.mfa_secret, payload.code):
        raise HTTPException(status_code=400, detail="Invalid 6-digit authenticator code.")
    current_user.mfa_enabled = False
    current_user.mfa_secret = None
    db.commit()
    return {"status": "mfa_disabled", "mfa_enabled": False}


# ---------------------------------------------------------------------------
# Tokenized Bank Linking, Push Device Registration & Risk Policy Endpoints
# ---------------------------------------------------------------------------

@router.get("/security/linked-accounts")
async def list_linked_accounts(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List tokenized bank/provider references (never raw account credentials)."""
    rows = (
        db.query(LinkedAccountToken)
        .filter(LinkedAccountToken.user_id == current_user.user_id)
        .order_by(LinkedAccountToken.created_at.desc())
        .all()
    )
    provider_configured = bool(os.getenv("PLAID_CLIENT_ID") or os.getenv("STRIPE_SECRET_KEY"))
    return {
        "provider_configured": provider_configured,
        "accounts": [
            {
                "id": r.id,
                "provider": r.provider,
                "tokenized_ref": r.tokenized_ref,
                "institution_name": r.institution_name,
                "account_mask": r.account_mask,
                "status": r.status,
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
            for r in rows
        ],
    }


@router.post("/security/linked-accounts")
async def register_linked_account_token(
    payload: LinkedAccountRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Store an authorized tokenized bank reference; rejects raw credentials."""
    assert_no_sensitive_credentials(payload.model_dump())
    provider_configured = bool(os.getenv("PLAID_CLIENT_ID") or os.getenv("STRIPE_SECRET_KEY"))
    record = LinkedAccountToken(
        user_id=current_user.user_id,
        provider=sanitize_text(payload.provider, max_length=50),
        tokenized_ref=sanitize_text(payload.tokenized_ref, max_length=255),
        institution_name=sanitize_text(payload.institution_name, max_length=150),
        account_mask=payload.account_mask,
        status="active_provider_linked" if provider_configured else "tokenized_awaiting_provider",
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return {
        "id": record.id,
        "provider": record.provider,
        "tokenized_ref": record.tokenized_ref,
        "institution_name": record.institution_name,
        "account_mask": record.account_mask,
        "status": record.status,
        "provider_configured": provider_configured,
    }


@router.get("/security/push-devices")
async def list_push_devices(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List registered push notification device tokens for the authenticated user."""
    devices = (
        db.query(PushDeviceToken)
        .filter(PushDeviceToken.user_id == current_user.user_id, PushDeviceToken.is_active == True)  # noqa: E712
        .order_by(PushDeviceToken.created_at.desc())
        .all()
    )
    fcm_configured = bool(os.getenv("FIREBASE_CREDENTIALS_JSON") or os.getenv("FCM_SERVER_KEY"))
    return {
        "fcm_configured": fcm_configured,
        "devices": [
            {
                "id": d.id,
                "device_label": d.device_label,
                "platform": d.platform,
                "token_preview": f"{d.fcm_token[:8]}...{d.fcm_token[-4:]}" if len(d.fcm_token) > 12 else "***",
                "created_at": d.created_at.isoformat() if d.created_at else None,
            }
            for d in devices
        ],
    }


@router.post("/security/push-devices")
async def register_push_device(
    payload: PushDeviceRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Register an FCM device token securely on the backend."""
    existing = db.query(PushDeviceToken).filter(PushDeviceToken.fcm_token == payload.fcm_token).first()
    if existing:
        existing.user_id = current_user.user_id
        existing.device_label = sanitize_text(payload.device_label, max_length=120)
        existing.platform = payload.platform
        existing.is_active = True
        db.commit()
        return {"status": "updated", "fcm_configured": bool(os.getenv("FIREBASE_CREDENTIALS_JSON"))}

    device = PushDeviceToken(
        user_id=current_user.user_id,
        device_label=sanitize_text(payload.device_label, max_length=120),
        platform=payload.platform,
        fcm_token=sanitize_text(payload.fcm_token, max_length=512),
        is_active=True,
    )
    db.add(device)
    db.commit()
    return {"status": "registered", "fcm_configured": bool(os.getenv("FIREBASE_CREDENTIALS_JSON"))}


@router.get("/security/risk-policy")
async def get_risk_policy(db: Session = Depends(get_db)):
    """Return application-level risk escalation policy (distinct from ML 0.70 threshold)."""
    policy = db.query(RiskPolicyConfig).filter(RiskPolicyConfig.policy_id == "default_policy").first()
    if not policy:
        policy = RiskPolicyConfig(policy_id="default_policy")
        db.add(policy)
        db.commit()
        db.refresh(policy)
    return {
        "policy_id": policy.policy_id,
        "high_value_escalation_amount": policy.high_value_escalation_amount,
        "offline_verification_required_above": policy.offline_verification_required_above,
        "require_step_up_on_new_device": policy.require_step_up_on_new_device,
        "ml_decision_threshold_locked": 0.70,
        "offline_authorization_note": (
            "Web applications cannot intercept offline POS terminal authorizations; "
            "these policy thresholds govern online/server-side verification workflows."
        ),
    }


@router.post("/security/risk-policy")
async def update_risk_policy(
    payload: RiskPolicyUpdateRequest,
    current_user: User = Depends(require_analyst),
    db: Session = Depends(get_db),
):
    """Update configurable application-level risk policies (analyst-only)."""
    policy = db.query(RiskPolicyConfig).filter(RiskPolicyConfig.policy_id == "default_policy").first()
    if not policy:
        policy = RiskPolicyConfig(policy_id="default_policy")
        db.add(policy)
    policy.high_value_escalation_amount = payload.high_value_escalation_amount
    policy.offline_verification_required_above = payload.offline_verification_required_above
    policy.require_step_up_on_new_device = payload.require_step_up_on_new_device
    policy.updated_by = current_user.email
    db.commit()
    db.refresh(policy)
    return {
        "status": "updated",
        "high_value_escalation_amount": policy.high_value_escalation_amount,
        "offline_verification_required_above": policy.offline_verification_required_above,
        "require_step_up_on_new_device": policy.require_step_up_on_new_device,
        "ml_decision_threshold_locked": 0.70,
    }
