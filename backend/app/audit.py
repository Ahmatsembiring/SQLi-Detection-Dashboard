"""Helper for recording OWASP A09 administrative security audit logs."""
from __future__ import annotations

from sqlalchemy.orm import Session

from .models import AuditLog
from .request_context import current_actor


def record_audit(
    db: Session,
    admin_id: int | None,
    action: str,
    target_type: str,
    target_id: str | int | None = None,
    detail: str | None = None,
) -> AuditLog:
    actor = current_actor.get()
    entry = AuditLog(
        admin_id=admin_id,
        action=action[:64],
        target_type=target_type[:40],
        target_id=str(target_id)[:64] if target_id is not None else None,
        detail=detail[:1000] if detail else None,
        ip=actor.ip if actor else None,
    )
    db.add(entry)
    return entry
