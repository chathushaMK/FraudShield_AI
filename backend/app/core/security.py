"""
Authentication, Argon2id password hashing, RFC 7519 HS256 JWT tokens, and RBAC dependencies.
"""
from __future__ import annotations

import base64
from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import json
from typing import Any, Callable
import uuid

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerifyMismatchError
from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from ..db.database import get_db
from ..db.models import UserRow
from .config import settings

_password_hasher = PasswordHasher()
_bearer_scheme = HTTPBearer(auto_error=False)

# In-memory revoked token JTI store (move to Redis/DB blacklist in multi-instance prod)
_REVOKED_JTIS: set[str] = set()


def hash_password(plain_password: str) -> str:
    """Hash a plaintext password using Argon2id."""
    return _password_hasher.hash(plain_password)


def verify_password(plain_password: str, password_hash: str) -> bool:
    """Verify a plaintext password against an Argon2id hash."""
    try:
        return bool(_password_hasher.verify(password_hash, plain_password))
    except (VerifyMismatchError, InvalidHashError):
        return False


def _b64url_encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _b64url_decode(encoded: str) -> bytes:
    padding = "=" * (-len(encoded) % 4)
    return base64.urlsafe_b64decode(encoded + padding)


def create_access_token(
    subject: str,
    email: str,
    role: str,
    expires_minutes: int | None = None,
) -> tuple[str, dict[str, Any]]:
    """Create a standards-compliant HS256 JWT access token."""
    now = datetime.now(timezone.utc)
    ttl = expires_minutes or settings.jwt_access_token_expire_minutes
    exp = now + timedelta(minutes=ttl)

    header = {"alg": "HS256", "typ": "JWT"}
    payload = {
        "sub": subject,
        "email": email,
        "role": role,
        "jti": uuid.uuid4().hex,
        "iat": int(now.timestamp()),
        "exp": int(exp.timestamp()),
    }

    header_b64 = _b64url_encode(
        json.dumps(header, separators=(",", ":"), sort_keys=True).encode("utf-8")
    )
    payload_b64 = _b64url_encode(
        json.dumps(payload, separators=(",", ":"), sort_keys=True).encode("utf-8")
    )
    signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
    signature = hmac.new(
        settings.jwt_secret_key.encode("utf-8"),
        signing_input,
        hashlib.sha256,
    ).digest()
    token = f"{header_b64}.{payload_b64}.{_b64url_encode(signature)}"
    return token, payload


def decode_access_token(token: str) -> dict[str, Any]:
    """Validate signature, expiration, and revocation status of an HS256 JWT."""
    parts = token.split(".")
    if len(parts) != 3:
        raise ValueError("Malformed token.")

    header_b64, payload_b64, sig_b64 = parts
    signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
    expected_sig = hmac.new(
        settings.jwt_secret_key.encode("utf-8"),
        signing_input,
        hashlib.sha256,
    ).digest()

    try:
        actual_sig = _b64url_decode(sig_b64)
        header = json.loads(_b64url_decode(header_b64).decode("utf-8"))
        payload = json.loads(_b64url_decode(payload_b64).decode("utf-8"))
    except Exception as exc:
        raise ValueError("Unable to decode token.") from exc

    if header.get("alg") != "HS256":
        raise ValueError("Unsupported JWT algorithm.")
    if not hmac.compare_digest(expected_sig, actual_sig):
        raise ValueError("Invalid token signature.")

    exp = payload.get("exp")
    if not isinstance(exp, (int, float)) or datetime.now(timezone.utc).timestamp() >= exp:
        raise ValueError("Token has expired.")

    jti = payload.get("jti")
    if jti and jti in _REVOKED_JTIS:
        raise ValueError("Token has been revoked.")

    return payload


def revoke_token(token: str) -> None:
    """Revoke a token's JTI on logout."""
    try:
        payload = decode_access_token(token)
        jti = payload.get("jti")
        if jti:
            _REVOKED_JTIS.add(str(jti))
    except ValueError:
        pass


def get_client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "127.0.0.1"


def make_initials(name: str) -> str:
    parts = [part for part in name.strip().split() if part]
    initials = "".join(part[0].upper() for part in parts[:2])
    return initials or "U"


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),
    db: Session = Depends(get_db),
) -> UserRow:
    """Resolve and validate the authenticated user from Authorization: Bearer <jwt>."""
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required. Provide a valid Bearer token.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    try:
        payload = decode_access_token(credentials.credentials)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=str(exc),
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc

    user_id = payload.get("sub")
    user = db.get(UserRow, user_id) if user_id else None
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User account not found.",
        )
    if user.status != "active":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Account is '{user.status}'. Contact a platform administrator.",
        )
    return user


def require_roles(*allowed_roles: str) -> Callable[..., UserRow]:
    """FastAPI dependency enforcing RBAC roles on a route."""

    def _dependency(current_user: UserRow = Depends(get_current_user)) -> UserRow:
        if current_user.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=(
                    f"Insufficient permissions. Required role: "
                    f"{' or '.join(allowed_roles)}."
                ),
            )
        return current_user

    return _dependency
