"""Admin governance routes: users CRUD, model registry, system config, and audit logs."""
from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy.orm import Session

from ..core.ml_service import get_ml_engine
from ..core.security import (
    get_client_ip,
    get_current_user,
    hash_password,
    require_roles,
)
from ..db.database import get_db
from ..db.models import (
    AuditLogRow,
    ModelRegistryRow,
    SystemConfigRow,
    TrainingExperimentRow,
    UserRow,
    utcnow_iso,
)
from ..schemas.api import (
    AuditLogCreateRequest,
    AuditLogOut,
    CreateUserRequest,
    ManagedUserOut,
    ModelRegistryItemOut,
    RetrainModelRequest,
    RetrainModelResponse,
    SystemConfigPayload,
    UpdateModelStageRequest,
    UpdateUserRequest,
)
from ..services.analytics import (
    serialize_audit_log,
    serialize_managed_user,
    serialize_registry_item,
    serialize_system_config,
)
from ..services.audit import record_audit_event

router = APIRouter(prefix="/admin", tags=["Admin Governance"])


@router.get("/users", response_model=list[ManagedUserOut])
def list_users(
    _: UserRow = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> list[ManagedUserOut]:
    rows = db.query(UserRow).order_by(UserRow.created_at.desc()).all()
    return [ManagedUserOut(**serialize_managed_user(u)) for u in rows]


@router.post("/users", response_model=ManagedUserOut, status_code=status.HTTP_201_CREATED)
def create_user(
    payload: CreateUserRequest,
    request: Request,
    current_user: UserRow = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> ManagedUserOut:
    email = payload.email.strip().lower()
    if db.query(UserRow).filter(UserRow.email == email).first() is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"A user with email '{email}' already exists.",
        )

    now = utcnow_iso()
    default_pw = payload.password or ("Admin123!" if payload.role == "admin" else "Analyst123!")
    new_user = UserRow(
        id=f"USR-{uuid.uuid4().hex[:6].upper()}",
        name=payload.name.strip(),
        email=email,
        password_hash=hash_password(default_pw),
        role=payload.role,
        title=payload.title.strip(),
        department=payload.department.strip(),
        status="active",
        mfa_enabled=payload.mfa_enabled,
        last_active=now,
        created_at=now,
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    record_audit_event(
        db,
        actor_name=current_user.name,
        actor_email=current_user.email,
        actor_role=current_user.role,
        category="user_management",
        action=f"Provisioned {new_user.role} account",
        resource=f"user/{new_user.id}",
        severity="info",
        ip_address=get_client_ip(request),
        details=f"Created user {new_user.name} ({new_user.email}) with role '{new_user.role}'.",
    )

    return ManagedUserOut(**serialize_managed_user(new_user))


@router.patch("/users/{user_id}", response_model=ManagedUserOut)
def update_user(
    user_id: str,
    payload: UpdateUserRequest,
    request: Request,
    current_user: UserRow = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> ManagedUserOut:
    user = db.get(UserRow, user_id)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"User '{user_id}' was not found.",
        )

    if user.id == current_user.id and payload.status and payload.status != "active":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot suspend your own active admin account.",
        )

    changes: list[str] = []
    if payload.role is not None and payload.role != user.role:
        changes.append(f"role={payload.role}")
        user.role = payload.role
    if payload.status is not None and payload.status != user.status:
        changes.append(f"status={payload.status}")
        user.status = payload.status
    if payload.mfa_enabled is not None and payload.mfa_enabled != user.mfa_enabled:
        changes.append(f"mfa_enabled={payload.mfa_enabled}")
        user.mfa_enabled = payload.mfa_enabled
    if payload.title is not None:
        changes.append(f"title={payload.title.strip()}")
        user.title = payload.title.strip()
    if payload.department is not None:
        changes.append(f"department={payload.department.strip()}")
        user.department = payload.department.strip()

    db.commit()
    db.refresh(user)

    record_audit_event(
        db,
        actor_name=current_user.name,
        actor_email=current_user.email,
        actor_role=current_user.role,
        category="user_management",
        action=f"Updated user {user.email}",
        resource=f"user/{user.id}",
        severity="warning" if payload.role or payload.status else "info",
        ip_address=get_client_ip(request),
        details=f"Applied updates: {', '.join(changes) if changes else 'no field changes'}.",
    )

    return ManagedUserOut(**serialize_managed_user(user))


@router.delete("/users/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_user(
    user_id: str,
    request: Request,
    current_user: UserRow = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> Response:
    user = db.get(UserRow, user_id)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"User '{user_id}' was not found.",
        )
    if user.id == current_user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot delete your own currently authenticated account.",
        )

    email = user.email
    db.delete(user)
    db.commit()

    record_audit_event(
        db,
        actor_name=current_user.name,
        actor_email=current_user.email,
        actor_role=current_user.role,
        category="user_management",
        action=f"Deleted user account {email}",
        resource=f"user/{user_id}",
        severity="critical",
        ip_address=get_client_ip(request),
        details=f"Removed user {email} ({user_id}) from platform directory.",
    )
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/models", response_model=list[ModelRegistryItemOut])
def get_model_registry(
    _: UserRow = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> list[ModelRegistryItemOut]:
    rows = db.query(ModelRegistryRow).order_by(ModelRegistryRow.id.asc()).all()
    return [ModelRegistryItemOut(**serialize_registry_item(r)) for r in rows]


@router.patch("/models/{model_id}", response_model=list[ModelRegistryItemOut])
def update_model_stage(
    model_id: str,
    payload: UpdateModelStageRequest,
    request: Request,
    current_user: UserRow = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> list[ModelRegistryItemOut]:
    target = db.get(ModelRegistryRow, model_id)
    if target is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Model registry item '{model_id}' was not found.",
        )

    now = utcnow_iso()
    if payload.stage == "production" and target.name != "Isolation Forest":
        engine = get_ml_engine()
        engine.set_production_model(target.name, persist=False)
        for item in db.query(ModelRegistryRow).all():
            if item.name == "Isolation Forest":
                continue
            if item.id == target.id:
                item.stage = "production"
                item.traffic_percent = 100
                item.last_deployed = now
            elif item.stage == "production":
                item.stage = "shadow"
                item.traffic_percent = 0
    else:
        target.stage = payload.stage
        target.traffic_percent = 100 if payload.stage == "production" else 0
        if payload.stage == "production":
            target.last_deployed = now

    db.commit()

    record_audit_event(
        db,
        actor_name=current_user.name,
        actor_email=current_user.email,
        actor_role=current_user.role,
        category="model_ops",
        action=f"Set {target.name} stage to {payload.stage}",
        resource=f"model/{target.id}",
        severity="critical" if payload.stage == "production" else "info",
        ip_address=get_client_ip(request),
        details=f"Updated registry entry {target.name} ({target.version}) to stage '{payload.stage}'.",
    )

    rows = db.query(ModelRegistryRow).order_by(ModelRegistryRow.id.asc()).all()
    return [ModelRegistryItemOut(**serialize_registry_item(r)) for r in rows]


@router.post("/models/retrain", response_model=RetrainModelResponse)
def trigger_model_retrain(
    payload: RetrainModelRequest,
    request: Request,
    current_user: UserRow = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> RetrainModelResponse:
    job_id = f"JOB-{uuid.uuid4().hex[:8].upper()}"
    started_at = utcnow_iso()

    db.add(
        TrainingExperimentRow(
            id=f"EXP-{uuid.uuid4().hex[:6].upper()}",
            model=payload.model,
            started_at=started_at,
            duration_min=0.0,
            dataset_version="creditcard-2026.12",
            sampling="queued-retrain",
            f1=None,
            roc_auc=None,
            pr_auc=None,
            status="candidate",
            notes=f"Retraining job {job_id} queued by {current_user.email}.",
        )
    )
    db.commit()

    record_audit_event(
        db,
        actor_name=current_user.name,
        actor_email=current_user.email,
        actor_role=current_user.role,
        category="model_ops",
        action=f"Queued retraining job for {payload.model}",
        resource=f"job/{job_id}",
        severity="info",
        ip_address=get_client_ip(request),
        details=f"Initiated background retraining pipeline {job_id} for {payload.model}.",
    )

    return RetrainModelResponse(job_id=job_id, started_at=started_at)


@router.get("/system-config", response_model=SystemConfigPayload)
def get_system_config(
    _: UserRow = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> SystemConfigPayload:
    row = db.get(SystemConfigRow, 1)
    if row is None:
        row = SystemConfigRow(id=1)
        db.add(row)
        db.commit()
        db.refresh(row)
    return SystemConfigPayload(**serialize_system_config(row))


@router.put("/system-config", response_model=SystemConfigPayload)
def update_system_config(
    payload: SystemConfigPayload,
    request: Request,
    current_user: UserRow = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> SystemConfigPayload:
    row = db.get(SystemConfigRow, 1)
    if row is None:
        row = SystemConfigRow(id=1)
        db.add(row)

    row.api_base_url = payload.api_base_url
    row.api_rate_limit_per_min = payload.api_rate_limit_per_min
    row.webhook_url = payload.webhook_url
    row.webhook_enabled = payload.webhook_enabled
    row.strict_rbac_enforcement = payload.strict_rbac_enforcement
    row.session_timeout_min = payload.session_timeout_min
    row.audit_retention_days = payload.audit_retention_days
    row.auto_block_enabled = payload.auto_block_enabled
    row.realtime_scoring_enabled = payload.realtime_scoring_enabled
    row.maintenance_mode = payload.maintenance_mode
    row.default_transaction_disposition = payload.default_transaction_disposition
    db.commit()
    db.refresh(row)

    record_audit_event(
        db,
        actor_name=current_user.name,
        actor_email=current_user.email,
        actor_role=current_user.role,
        category="configuration",
        action="Updated system configuration",
        resource="config/system",
        severity="warning" if payload.maintenance_mode else "info",
        ip_address=get_client_ip(request),
        details=(
            f"Saved platform config (rateLimit={row.api_rate_limit_per_min}/min, "
            f"autoBlock={row.auto_block_enabled}, maintenance={row.maintenance_mode})."
        ),
    )

    return SystemConfigPayload(**serialize_system_config(row))


@router.get("/audit-logs", response_model=list[AuditLogOut])
def list_audit_logs(
    _: UserRow = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> list[AuditLogOut]:
    rows = (
        db.query(AuditLogRow)
        .order_by(AuditLogRow.timestamp.desc())
        .limit(250)
        .all()
    )
    return [AuditLogOut(**serialize_audit_log(r)) for r in rows]


@router.post("/audit-logs", response_model=AuditLogOut, status_code=status.HTTP_201_CREATED)
def create_audit_log(
    payload: AuditLogCreateRequest,
    request: Request,
    _: UserRow = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AuditLogOut:
    entry = record_audit_event(
        db,
        actor_name=payload.actor_name,
        actor_email=payload.actor_email,
        actor_role=payload.actor_role,
        category=payload.category,
        action=payload.action,
        resource=payload.resource,
        severity=payload.severity,
        ip_address=get_client_ip(request),
        details=payload.details,
    )
    return AuditLogOut(**serialize_audit_log(entry))
