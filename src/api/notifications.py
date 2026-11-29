"""Real-time notification persistence, deduplication, history, and analyst action endpoints."""
import uuid
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..database.connection import get_db
from ..database.models import (
    NotificationRecord,
    SecurityEvent,
    Transaction,
    TransactionStatus,
    User,
)
from .auth import get_current_user, require_analyst
from .security_utils import sanitize_text

router = APIRouter()


def create_notification_record(
    db: Session,
    *,
    transaction_id: Optional[str],
    severity: str,
    title: str,
    message: str,
    risk_level: str,
    amount: Optional[float] = None,
    dedupe_key: Optional[str] = None,
    auto_commit: bool = False,
) -> Optional[NotificationRecord]:
    """Create a persisted notification with optional deduplication key."""
    if dedupe_key:
        existing = (
            db.query(NotificationRecord)
            .filter(NotificationRecord.dedupe_key == dedupe_key)
            .first()
        )
        if existing:
            return existing

    record = NotificationRecord(
        notification_id=f"notif_{uuid.uuid4().hex[:12]}",
        transaction_id=transaction_id,
        severity=severity,
        title=sanitize_text(title, max_length=200),
        message=sanitize_text(message, max_length=1000),
        risk_level=risk_level,
        amount=amount,
        is_read=False,
        dedupe_key=dedupe_key,
    )
    db.add(record)
    if auto_commit:
        db.commit()
        db.refresh(record)
    return record


class NotificationActionRequest(BaseModel):
    action: str = Field(..., pattern=r"^(approve|decline)$")
    notes: Optional[str] = Field(default=None, max_length=500)


@router.get("")
async def list_notifications(
    unread_only: bool = Query(False),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    """Retrieve persisted fraud/security notifications and unread count."""
    query = db.query(NotificationRecord)
    if unread_only:
        query = query.filter(NotificationRecord.is_read == False)  # noqa: E712

    rows = query.order_by(NotificationRecord.created_at.desc()).limit(limit).all()
    unread_count = (
        db.query(NotificationRecord)
        .filter(NotificationRecord.is_read == False)  # noqa: E712
        .count()
    )

    return {
        "unread_count": unread_count,
        "notifications": [
            {
                "id": r.notification_id,
                "transaction_id": r.transaction_id,
                "severity": r.severity,
                "title": r.title,
                "message": r.message,
                "risk_level": r.risk_level,
                "amount": r.amount,
                "is_read": r.is_read,
                "acknowledged_by": r.acknowledged_by,
                "acknowledged_at": r.acknowledged_at.isoformat() if r.acknowledged_at else None,
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
            for r in rows
        ],
    }


@router.post("/{notification_id}/read")
async def mark_notification_read(
    notification_id: str,
    db: Session = Depends(get_db),
):
    """Mark a specific notification as read."""
    notif = (
        db.query(NotificationRecord)
        .filter(NotificationRecord.notification_id == notification_id)
        .first()
    )
    if not notif:
        raise HTTPException(status_code=404, detail="Notification not found")
    notif.is_read = True
    db.commit()
    return {"status": "ok", "notification_id": notification_id, "is_read": True}


@router.post("/read-all")
async def mark_all_notifications_read(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Mark all unread notifications as read."""
    db.query(NotificationRecord).filter(NotificationRecord.is_read == False).update({"is_read": True})  # noqa: E712
    db.commit()
    return {"status": "ok", "marked_by": current_user.email}


@router.post("/{notification_id}/action")
async def act_on_notification(
    notification_id: str,
    payload: NotificationActionRequest,
    current_user: User = Depends(require_analyst),
    db: Session = Depends(get_db),
):
    """Analyst Approve/Decline action from notification; enforces decision lock on backend transaction."""
    notif = (
        db.query(NotificationRecord)
        .filter(NotificationRecord.notification_id == notification_id)
        .first()
    )
    if not notif:
        raise HTTPException(status_code=404, detail="Notification not found")

    if not notif.transaction_id:
        raise HTTPException(status_code=400, detail="Notification is not linked to a transaction.")

    tx = db.query(Transaction).filter(Transaction.transaction_id == notif.transaction_id).first()
    if not tx:
        raise HTTPException(status_code=404, detail="Linked transaction not found in database.")

    if tx.decision_locked or tx.status in (TransactionStatus.APPROVED, TransactionStatus.REJECTED):
        raise HTTPException(
            status_code=409,
            detail=f"Transaction {tx.transaction_id} decision is already finalized and locked ({tx.status.value}).",
        )

    now = datetime.now(timezone.utc)
    if payload.action == "approve":
        tx.status = TransactionStatus.APPROVED
        tx.analyst_notes = sanitize_text(payload.notes, 500, f"Approved via notification by {current_user.email}")
    else:
        tx.status = TransactionStatus.REJECTED
        tx.analyst_notes = sanitize_text(payload.notes, 500, f"Declined via notification by {current_user.email}")

    tx.reviewed = True
    tx.reviewed_by = current_user.email
    tx.reviewed_at = now
    tx.decision_locked = True

    notif.is_read = True
    notif.acknowledged_by = current_user.email
    notif.acknowledged_at = now

    db.add(
        SecurityEvent(
            event_id=f"sec_{uuid.uuid4().hex[:12]}",
            event_type="notification_verdict",
            severity="info" if payload.action == "approve" else "warning",
            title=f"Notification Action: Transaction {payload.action.title()}d",
            description=f"{current_user.email} {payload.action}d {tx.transaction_id} from notification center.",
            transaction_id=tx.transaction_id,
            details={"actor": current_user.email, "action": payload.action},
        )
    )
    db.commit()

    return {
        "status": "success",
        "notification_id": notification_id,
        "transaction_id": tx.transaction_id,
        "new_status": tx.status.value,
        "decision_locked": True,
        "reviewed_by": current_user.email,
    }
