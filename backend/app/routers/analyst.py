"""Analyst investigation workspace routes: cases and investigation notes."""
from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from ..core.security import get_client_ip, require_roles
from ..db.database import get_db
from ..db.models import (
    CaseNoteRow,
    InvestigationCaseRow,
    TransactionRow,
    UserRow,
    utcnow_iso,
)
from ..schemas.api import (
    AddCaseNoteRequest,
    CreateCaseRequest,
    InvestigationCaseOut,
    UpdateCaseStatusRequest,
)
from ..services.analytics import serialize_case
from ..services.audit import record_audit_event

router = APIRouter(prefix="/analyst", tags=["Analyst Investigation Workspace"])


@router.get("/cases", response_model=list[InvestigationCaseOut])
def list_cases(
    _: UserRow = Depends(require_roles("analyst", "admin")),
    db: Session = Depends(get_db),
) -> list[InvestigationCaseOut]:
    rows = (
        db.query(InvestigationCaseRow)
        .order_by(InvestigationCaseRow.updated_at.desc())
        .all()
    )
    return [InvestigationCaseOut(**serialize_case(c)) for c in rows]


@router.post("/cases", response_model=InvestigationCaseOut, status_code=status.HTTP_201_CREATED)
def create_case(
    payload: CreateCaseRequest,
    request: Request,
    current_user: UserRow = Depends(require_roles("analyst", "admin")),
    db: Session = Depends(get_db),
) -> InvestigationCaseOut:
    txn = (
        db.query(TransactionRow)
        .filter(TransactionRow.id.ilike(payload.transaction_id.strip()))
        .first()
    )
    if txn is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Transaction '{payload.transaction_id}' was not found.",
        )

    now = utcnow_iso()
    case_id = f"CASE-{uuid.uuid4().hex[:6].upper()}"
    case = InvestigationCaseRow(
        id=case_id,
        title=payload.title.strip(),
        transaction_id=txn.id,
        merchant=txn.merchant,
        amount=txn.amount,
        risk_score=txn.risk_score,
        priority=payload.priority,
        status="open",
        assignee=payload.assignee.strip(),
        created_at=now,
        updated_at=now,
        summary=payload.summary.strip(),
    )
    db.add(case)

    if txn.status in ("legitimate", "suspicious"):
        txn.status = "under_review"

    db.commit()
    db.refresh(case)

    record_audit_event(
        db,
        actor_name=current_user.name,
        actor_email=current_user.email,
        actor_role=current_user.role,
        category="investigation",
        action=f"Opened investigation case {case.id}",
        resource=f"case/{case.id}",
        severity="warning" if case.priority in ("critical", "high") else "info",
        ip_address=get_client_ip(request),
        details=f"Linked case {case.id} to transaction {txn.id} (assignee: {case.assignee}).",
    )

    return InvestigationCaseOut(**serialize_case(case))


@router.patch("/cases/{case_id}", response_model=InvestigationCaseOut)
def update_case_status(
    case_id: str,
    payload: UpdateCaseStatusRequest,
    request: Request,
    current_user: UserRow = Depends(require_roles("analyst", "admin")),
    db: Session = Depends(get_db),
) -> InvestigationCaseOut:
    case = db.get(InvestigationCaseRow, case_id)
    if case is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Case '{case_id}' was not found.",
        )

    previous_status = case.status
    case.status = payload.status
    case.updated_at = utcnow_iso()

    # Sync linked transaction disposition when case is resolved
    linked_txn = db.get(TransactionRow, case.transaction_id)
    if linked_txn is not None:
        if payload.status == "resolved_fraud":
            linked_txn.status = "fraudulent"
        elif payload.status == "resolved_legitimate":
            linked_txn.status = "legitimate"
        elif payload.status in ("in_progress", "escalated"):
            linked_txn.status = "under_review"

    db.commit()
    db.refresh(case)

    record_audit_event(
        db,
        actor_name=current_user.name,
        actor_email=current_user.email,
        actor_role=current_user.role,
        category="investigation",
        action=f"Updated case {case.id} status to {payload.status}",
        resource=f"case/{case.id}",
        severity="warning" if payload.status in ("escalated", "resolved_fraud") else "info",
        ip_address=get_client_ip(request),
        details=f"Case status changed from '{previous_status}' to '{payload.status}'.",
    )

    return InvestigationCaseOut(**serialize_case(case))


@router.post("/cases/{case_id}/notes", response_model=InvestigationCaseOut)
def add_case_note(
    case_id: str,
    payload: AddCaseNoteRequest,
    request: Request,
    current_user: UserRow = Depends(require_roles("analyst", "admin")),
    db: Session = Depends(get_db),
) -> InvestigationCaseOut:
    case = db.get(InvestigationCaseRow, case_id)
    if case is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Case '{case_id}' was not found.",
        )

    now = utcnow_iso()
    note = CaseNoteRow(
        id=f"NOTE-{uuid.uuid4().hex[:8].upper()}",
        case_id=case.id,
        author=payload.author.strip() or current_user.name,
        created_at=now,
        content=payload.content.strip(),
    )
    db.add(note)
    case.updated_at = now
    db.commit()
    db.refresh(case)

    record_audit_event(
        db,
        actor_name=current_user.name,
        actor_email=current_user.email,
        actor_role=current_user.role,
        category="investigation",
        action=f"Added investigation note to {case.id}",
        resource=f"case/{case.id}",
        severity="info",
        ip_address=get_client_ip(request),
        details=f"Note recorded by {note.author}.",
    )

    return InvestigationCaseOut(**serialize_case(case))
