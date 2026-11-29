"""Security utilities: credential rejection, input sanitization, password hashing, JWT & TOTP MFA."""
import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import struct
import time
from typing import Any, Dict, Optional

from fastapi import HTTPException

# Per-process fallback secret for local dev only; set SECRET_KEY in production.
_DEV_FALLBACK_SECRET = secrets.token_urlsafe(32)


def get_signing_secret() -> str:
    return os.getenv("SECRET_KEY") or os.getenv("JWT_SECRET") or _DEV_FALLBACK_SECRET


SENSITIVE_FIELD_NAMES = {
    "card_number",
    "cardnumber",
    "pan",
    "full_pan",
    "cvv",
    "cvc",
    "cvv2",
    "pin",
    "atm_pin",
    "bank_password",
    "banking_password",
    "account_number",
    "routing_number",
}

# Match contiguous or space/dash-separated 13-19 digit PANs
_PAN_PATTERN = re.compile(r"(?<!\d)(?:\d[ -]?){13,19}(?!\d)")


def assert_no_sensitive_credentials(data: Any, path: str = "payload") -> None:
    """Reject any raw card PANs, CVVs, PINs, or banking passwords before logging or persistence."""
    if isinstance(data, dict):
        for key, value in data.items():
            key_lower = str(key).strip().lower()
            if key_lower in SENSITIVE_FIELD_NAMES:
                raise HTTPException(
                    status_code=422,
                    detail=(
                        f"Sensitive credential field '{key}' is prohibited. "
                        "Use tokenized identifiers only; never transmit raw PAN, CVV, PIN, or banking passwords."
                    ),
                )
            assert_no_sensitive_credentials(value, f"{path}.{key}")
    elif isinstance(data, list):
        for idx, item in enumerate(data):
            assert_no_sensitive_credentials(item, f"{path}[{idx}]")
    elif isinstance(data, str):
        digits_only = re.sub(r"[ -]", "", data)
        if 13 <= len(digits_only) <= 19 and digits_only.isdigit() and _PAN_PATTERN.search(data):
            raise HTTPException(
                status_code=422,
                detail="Raw credit card numbers (PAN) are prohibited. Supply a tokenized card reference instead.",
            )


def sanitize_text(value: Optional[str], max_length: int = 200, default: str = "") -> str:
    """Strip control characters, collapse whitespace, and enforce maximum length."""
    if value is None:
        return default
    cleaned = re.sub(r"[\x00-\x1f\x7f]", "", str(value)).strip()
    cleaned = re.sub(r"\s+", " ", cleaned)
    return cleaned[:max_length] if cleaned else default


def hash_password(password: str, salt: Optional[str] = None) -> str:
    """Hash password with PBKDF2-HMAC-SHA256 (120,000 iterations)."""
    salt_val = salt or secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt_val.encode("utf-8"), 120_000)
    return f"pbkdf2_sha256$120000${salt_val}${dk.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    """Constant-time verification of PBKDF2-HMAC-SHA256 password hash."""
    try:
        scheme, iter_str, salt_val, expected_hex = stored_hash.split("$", 3)
        if scheme != "pbkdf2_sha256":
            return False
        dk = hashlib.pbkdf2_hmac(
            "sha256",
            password.encode("utf-8"),
            salt_val.encode("utf-8"),
            int(iter_str),
        )
        return hmac.compare_digest(dk.hex(), expected_hex)
    except Exception:
        return False


def _b64url_encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _b64url_decode(encoded: str) -> bytes:
    padding = "=" * (-len(encoded) % 4)
    return base64.urlsafe_b64decode(encoded + padding)


def create_access_token(payload: Dict[str, Any], expires_in_seconds: int = 3600 * 8) -> str:
    """Create an HMAC-SHA256 signed JWT token."""
    header = {"alg": "HS256", "typ": "JWT"}
    now = int(time.time())
    claims = {**payload, "iat": now, "exp": now + expires_in_seconds}
    segments = [
        _b64url_encode(json.dumps(header, separators=(",", ":")).encode("utf-8")),
        _b64url_encode(json.dumps(claims, separators=(",", ":")).encode("utf-8")),
    ]
    signing_input = ".".join(segments).encode("ascii")
    sig = hmac.new(get_signing_secret().encode("utf-8"), signing_input, hashlib.sha256).digest()
    return f"{segments[0]}.{segments[1]}.{_b64url_encode(sig)}"


def decode_access_token(token: str) -> Dict[str, Any]:
    """Verify HMAC-SHA256 signature and expiration of JWT token."""
    try:
        parts = token.split(".")
        if len(parts) != 3:
            raise ValueError("Invalid token structure")
        signing_input = f"{parts[0]}.{parts[1]}".encode("ascii")
        expected_sig = hmac.new(
            get_signing_secret().encode("utf-8"), signing_input, hashlib.sha256
        ).digest()
        actual_sig = _b64url_decode(parts[2])
        if not hmac.compare_digest(expected_sig, actual_sig):
            raise ValueError("Invalid token signature")
        claims = json.loads(_b64url_decode(parts[1]).decode("utf-8"))
        if int(claims.get("exp", 0)) < int(time.time()):
            raise ValueError("Token expired")
        return claims
    except Exception as exc:
        raise HTTPException(status_code=401, detail=f"Invalid or expired session token: {exc}")


# ---------------------------------------------------------------------------
# RFC 6238 TOTP Multi-Factor Authentication (Authenticator App Compatible)
# ---------------------------------------------------------------------------

def generate_totp_secret() -> str:
    """Generate a 160-bit Base32 TOTP secret compatible with standard authenticators."""
    return base64.b32encode(secrets.token_bytes(20)).decode("ascii").rstrip("=")


def build_otpauth_uri(email: str, secret: str, issuer: str = "FraudShield") -> str:
    """Build standard otpauth:// URI for authenticator app enrollment."""
    return f"otpauth://totp/{issuer}:{email}?secret={secret}&issuer={issuer}&algorithm=SHA1&digits=6&period=30"


def compute_totp_code(secret: str, for_time: Optional[int] = None, step_seconds: int = 30) -> str:
    """Compute 6-digit RFC 6238 TOTP code for a Base32 secret."""
    padded = secret.upper() + "=" * (-len(secret) % 8)
    key = base64.b32decode(padded, casefold=True)
    counter = int((for_time if for_time is not None else time.time()) // step_seconds)
    msg = struct.pack(">Q", counter)
    digest = hmac.new(key, msg, hashlib.sha1).digest()
    offset = digest[-1] & 0x0F
    code_int = (struct.unpack(">I", digest[offset : offset + 4])[0] & 0x7FFFFFFF) % 1_000_000
    return f"{code_int:06d}"


def verify_totp_code(secret: str, code: str, window: int = 1) -> bool:
    """Verify a 6-digit TOTP code allowing +-1 time step clock skew."""
    cleaned = re.sub(r"\s+", "", code or "")
    if not cleaned.isdigit() or len(cleaned) != 6:
        return False
    now = int(time.time())
    for delta in range(-window, window + 1):
        expected = compute_totp_code(secret, for_time=now + delta * 30)
        if hmac.compare_digest(expected, cleaned):
            return True
    return False
