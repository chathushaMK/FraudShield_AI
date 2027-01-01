"""Authentication routes: login, logout, and current user inspection."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from ..core.security import (
    create_access_token,
    get_client_ip,
    get_current_user,
    revoke_token,
    verify_password,
)
from ..db.database import get_db
from ..db.models import UserRow, utcnow_iso
from ..schemas.api import AuthUserOut, LoginRequest, LoginResponse
from ..services.analytics import serialize_auth_user
from ..services.audit import record_audit_event

router = APIRouter(prefix="/auth", tags=["Authentication"])
_bearer_optional = HTTPBearer(auto_error=False)


@router.post("/login", response_model=LoginResponse)
def login(
    payload: LoginRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> LoginResponse:
    email = payload.email.strip().lower()
    client_ip = get_client_ip(request)
    user = db.query(UserRow).filter(UserRow.email == email).first()

    if user is None or not verify_password(payload.password, user.password_hash):
        record_audit_event(
            db,
            actor_name="Unknown",
            actor_email=email or "empty",
            actor_role="system",
            category="auth",
            action="Failed login attempt",
            resource="auth/login",
            severity="warning",
            ip_address=client_ip,
            details=f"Invalid credentials submitted for {email or 'blank email'}.",
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    if user.status != "active":
        record_audit_event(
            db,
            actor_name=user.name,
            actor_email=user.email,
            actor_role=user.role,
            category="auth",
            action="Blocked login for inactive account",
            resource=f"user/{user.id}",
            severity="warning",
            ip_address=client_ip,
            details=f"Sign-in denied because account status is '{user.status}'.",
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Account is '{user.status}'. Contact an administrator.",
        )

    user.last_active = utcnow_iso()
    db.commit()

    access_token, _ = create_access_token(
        subject=user.id,
        email=user.email,
        role=user.role,
    )

    record_audit_event(
        db,
        actor_name=user.name,
        actor_email=user.email,
        actor_role=user.role,
        category="auth",
        action=f"Signed in to {'Admin Console' if user.role == 'admin' else 'Analyst Workspace'}",
        resource=f"session/{user.role}",
        severity="info",
        ip_address=client_ip,
        details="JWT bearer token issued via FastAPI auth service.",
    )

    return LoginResponse(
        access_token=access_token,
        token_type="bearer",
        user=AuthUserOut(**serialize_auth_user(user)),
    )


@router.post("/logout")
def logout(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_optional),
    current_user: UserRow = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    if credentials is not None:
        revoke_token(credentials.credentials)

    record_audit_event(
        db,
        actor_name=current_user.name,
        actor_email=current_user.email,
        actor_role=current_user.role,
        category="auth",
        action="Signed out",
        resource=f"session/{current_user.role}",
        severity="info",
        ip_address=get_client_ip(request),
        details="Access token revoked on logout.",
    )
    return {"status": "logged_out"}


@router.get("/me", response_model=AuthUserOut)
def get_me(current_user: UserRow = Depends(get_current_user)) -> AuthUserOut:
    return AuthUserOut(**serialize_auth_user(current_user))
