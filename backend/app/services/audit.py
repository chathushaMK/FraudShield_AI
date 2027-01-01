"""Audit logging helper service."""
from __future__ import annotations

import uuid

from sqlalchemy.orm import Session

from ..db.models import AuditLogRow, utcnow_iso


def record_audit_event(
    db: Session,
    *,
    actor_name: str,
    actor_email: str,
    actor_role: str,
    category: str,
    action: str,
    resource: str,
    severity: str,
    details: str,
    ip_address: str = "127.0.0.1",
) -> AuditLogRow:
    """Persist a new audit log entry and return it."""
    entry = AuditLogRow(
        id=f"AUD-{uuid.uuid4().hex[:8].upper()}",
        timestamp=utcnow_iso(),
        actor_name=actor_name,
        actor_email=actor_email,
        actor_role=actor_role,
        category=category,
        action=action,
        resource=resource,
        severity=severity,
        ip_address=ip_address,
        details=details,
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)
    return entry
