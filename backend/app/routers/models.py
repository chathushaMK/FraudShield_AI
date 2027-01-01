"""ML model performance comparison and production model promotion routes."""
from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from ..core.ml_service import get_ml_engine
from ..core.security import get_client_ip, get_current_user, require_roles
from ..db.database import get_db
from ..db.models import ModelRegistryRow, UserRow, utcnow_iso
from ..schemas.api import PromoteModelRequest
from ..services.analytics import build_model_performance_response
from ..services.audit import record_audit_event

router = APIRouter(prefix="/models", tags=["Model Performance"])


@router.get("/performance")
def get_model_performance(
    _: UserRow = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return build_model_performance_response(db)


@router.put("/production")
def promote_production_model(
    payload: PromoteModelRequest,
    request: Request,
    current_user: UserRow = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    engine = get_ml_engine()
    try:
        engine.set_production_model(payload.model, persist=False)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(exc),
        ) from exc

    now = utcnow_iso()
    for item in db.query(ModelRegistryRow).all():
        if item.name == "Isolation Forest":
            continue
        if item.name == payload.model:
            item.stage = "production"
            item.traffic_percent = 100
            item.last_deployed = now
        elif item.stage == "production":
            item.stage = "shadow"
            item.traffic_percent = 0
    db.commit()

    record_audit_event(
        db,
        actor_name=current_user.name,
        actor_email=current_user.email,
        actor_role=current_user.role,
        category="model_ops",
        action=f"Promoted {payload.model} to Production",
        resource=f"model/{payload.model.lower().replace(' ', '-')}",
        severity="critical",
        ip_address=get_client_ip(request),
        details=f"Switched live ML inference engine production classifier to {payload.model} (100% traffic).",
    )

    return build_model_performance_response(db)
