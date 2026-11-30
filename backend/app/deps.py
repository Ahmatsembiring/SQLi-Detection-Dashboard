from __future__ import annotations

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from .db import get_db
from .models import User
from .request_context import current_actor
from .security import decode_token, token_denylist

_bearer = HTTPBearer(auto_error=False)


def _decode_and_check(token: str) -> dict:
    try:
        payload = decode_token(token)
        int(payload["sub"])
    except (jwt.PyJWTError, KeyError, ValueError):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid or expired token")
    if token_denylist.is_revoked(payload.get("jti")):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Token has been revoked")
    return payload


def _resolve_user(token: str, db: Session) -> User:
    payload = _decode_and_check(token)
    user_id = int(payload["sub"])

    # Tag the actor *before* querying, so even this lookup is attributed to the user.
    actor = current_actor.get()
    if actor is not None:
        actor.user_id, actor.session_id = user_id, payload.get("sid")

    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "User not found")
    if user.status != "active":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Account suspended")
    token_ver = payload.get("tv")
    if token_ver is not None and int(token_ver) != user.token_version:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Session invalidated; please log in again")
    return user


def get_current_token_payload(
    creds: HTTPAuthorizationCredentials | None = Depends(_bearer),
) -> dict:
    if creds is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Not authenticated")
    return _decode_and_check(creds.credentials)


def get_current_user(
    creds: HTTPAuthorizationCredentials | None = Depends(_bearer), db: Session = Depends(get_db)
) -> User:
    if creds is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Not authenticated")
    return _resolve_user(creds.credentials, db)


def get_optional_user(
    creds: HTTPAuthorizationCredentials | None = Depends(_bearer), db: Session = Depends(get_db)
) -> User | None:
    """Public endpoints (product search) still attribute queries to a logged-in user if a token is sent."""
    if creds is None:
        return None
    try:
        return _resolve_user(creds.credentials, db)
    except HTTPException:
        return None


def require_admin(user: User = Depends(get_current_user)) -> User:
    if user.role != "admin":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Admin only")
    return user
