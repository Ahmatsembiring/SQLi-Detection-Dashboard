from __future__ import annotations

import secrets
import time
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError

from .config import get_settings

_hasher = PasswordHasher()
# Verifying against a dummy hash for unknown emails keeps login timing uniform (no user enumeration).
_DUMMY_HASH = _hasher.hash(secrets.token_hex(16))


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password: str, password_hash: str | None) -> bool:
    try:
        return _hasher.verify(password_hash or _DUMMY_HASH, password) and password_hash is not None
    except (VerificationError, InvalidHashError):
        return False


def validate_password_strength(password: str) -> str:
    """OWASP ASVS 2.1: require length >= 8 with uppercase, lowercase, and a digit."""
    if len(password) < 8:
        raise ValueError("Password must be at least 8 characters long")
    if not any(c.islower() for c in password):
        raise ValueError("Password must contain at least one lowercase letter")
    if not any(c.isupper() for c in password):
        raise ValueError("Password must contain at least one uppercase letter")
    if not any(c.isdigit() for c in password):
        raise ValueError("Password must contain at least one number")
    return password


def create_access_token(user_id: int, role: str, token_version: int = 1) -> tuple[str, str]:
    s = get_settings()
    now = datetime.now(timezone.utc)
    session_id = secrets.token_hex(8)
    payload = {
        "sub": str(user_id),
        "role": role,
        "tv": int(token_version),
        "sid": session_id,
        "jti": secrets.token_hex(12),
        "iss": s.jwt_issuer,
        "iat": now,
        "exp": now + timedelta(minutes=s.jwt_expire_minutes),
    }
    return jwt.encode(payload, s.jwt_secret, algorithm=s.jwt_algorithm), session_id


def decode_token(token: str) -> dict:
    s = get_settings()
    return jwt.decode(token, s.jwt_secret, algorithms=[s.jwt_algorithm], issuer=s.jwt_issuer)


def verify_google_id_token(credential: str, client_id: str) -> dict:
    """Verify a Google Identity Services ID token (signature, aud, iss, exp, email_verified)."""
    from google.auth.transport import requests as google_requests
    from google.oauth2 import id_token

    info = id_token.verify_oauth2_token(credential, google_requests.Request(), client_id)
    if info.get("iss") not in ("accounts.google.com", "https://accounts.google.com"):
        raise ValueError("Invalid Google token issuer")
    if not info.get("email") or not info.get("email_verified"):
        raise ValueError("Google account email is not verified")
    return info


class SlidingWindowRateLimiter:
    """OWASP A07: lightweight per-IP sliding-window rate limiter with bounded memory."""

    def __init__(self, max_keys: int = 10000) -> None:
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._max_keys = max_keys

    def _prune_stale(self, now: float, window_seconds: int) -> None:
        cutoff = now - window_seconds
        stale = [k for k, q in self._hits.items() if not q or q[-1] <= cutoff]
        for k in stale:
            self._hits.pop(k, None)

    def check(self, key: str, max_requests: int, window_seconds: int) -> tuple[bool, int]:
        if max_requests <= 0:
            return True, 0
        now = time.monotonic()
        if len(self._hits) > self._max_keys:
            self._prune_stale(now, window_seconds)
        cutoff = now - window_seconds
        bucket = self._hits[key]
        while bucket and bucket[0] <= cutoff:
            bucket.popleft()
        if len(bucket) >= max_requests:
            retry_after = max(1, int(window_seconds - (now - bucket[0])) + 1)
            return False, retry_after
        bucket.append(now)
        return True, 0

    def reset(self) -> None:
        self._hits.clear()


class TokenDenylist:
    """OWASP A07: revokes individual JWT IDs (jti) on explicit logout until they expire."""

    def __init__(self) -> None:
        self._revoked: dict[str, float] = {}

    def _prune(self, now: float) -> None:
        expired = [jti for jti, exp in self._revoked.items() if exp <= now]
        for jti in expired:
            self._revoked.pop(jti, None)

    def revoke(self, jti: str | None, exp_timestamp: float | int | None) -> None:
        if not jti:
            return
        now = time.time()
        if len(self._revoked) > 5000:
            self._prune(now)
        exp = float(exp_timestamp) if exp_timestamp is not None else now + 7200.0
        if exp > now:
            self._revoked[jti] = exp

    def is_revoked(self, jti: str | None) -> bool:
        if not jti:
            return False
        exp = self._revoked.get(jti)
        if exp is None:
            return False
        if exp <= time.time():
            self._revoked.pop(jti, None)
            return False
        return True

    def reset(self) -> None:
        self._revoked.clear()


class WsTicketStore:
    """OWASP A07: short-lived, single-use tickets for WebSocket auth so JWTs stay out of URLs."""

    def __init__(self, ttl_seconds: int = 30) -> None:
        self.ttl_seconds = ttl_seconds
        self._tickets: dict[str, tuple[int, float]] = {}

    def _prune(self, now: float) -> None:
        expired = [t for t, (_, exp) in self._tickets.items() if exp <= now]
        for t in expired:
            self._tickets.pop(t, None)

    def issue(self, user_id: int) -> tuple[str, int]:
        now = time.monotonic()
        if len(self._tickets) > 2000:
            self._prune(now)
        ticket = secrets.token_urlsafe(24)
        self._tickets[ticket] = (user_id, now + self.ttl_seconds)
        return ticket, self.ttl_seconds

    def consume(self, ticket: str | None) -> int | None:
        if not ticket:
            return None
        entry = self._tickets.pop(ticket, None)
        if entry is None:
            return None
        user_id, expires_at = entry
        if time.monotonic() > expires_at:
            return None
        return user_id

    def reset(self) -> None:
        self._tickets.clear()


auth_rate_limiter = SlidingWindowRateLimiter()
token_denylist = TokenDenylist()
ws_ticket_store = WsTicketStore()
