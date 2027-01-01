"""Dashboard, anomaly monitoring, reporting, and notification routes."""
from __future__ import annotations

from typing import Any, Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from ..core.security import get_current_user
from ..db.database import get_db
from ..db.models import NotificationRow, UserRow
from ..schemas.api import NotificationOut
from ..services.analytics import (
    build_anomaly_response,
    build_dashboard_summary,
    build_report_response,
    serialize_notification,
)

router = APIRouter(tags=["Analytics & Monitoring"])


@router.get("/dashboard/summary")
def get_dashboard_summary(
    _: UserRow = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return build_dashboard_summary(db)


@router.get("/anomalies")
def get_anomalies(
    _: UserRow = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return build_anomaly_response(db)


@router.get("/reports")
def get_reports(
    from_date: Optional[str] = Query(default=None, alias="from"),
    to_date: Optional[str] = Query(default=None, alias="to"),
    _: UserRow = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return build_report_response(db, from_date=from_date, to_date=to_date)


@router.get("/notifications", response_model=list[NotificationOut])
def get_notifications(
    _: UserRow = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[NotificationOut]:
    rows = (
        db.query(NotificationRow)
        .order_by(NotificationRow.created_at.desc())
        .limit(50)
        .all()
    )
    return [NotificationOut(**serialize_notification(r)) for r in rows]
