import time
from collections import deque

from fastapi import Request

from app.errors import ApiError

_attempts: dict[str, deque] = {}


def client_key(request: Request) -> str:
    cloudflare = request.headers.get("cf-connecting-ip", "").strip()
    if cloudflare:
        return cloudflare
    forwarded = request.headers.get("x-forwarded-for", "").split(",")[0].strip()
    if forwarded:
        return forwarded
    return request.client.host if request.client else "unknown"


def check_rate_limit(key: str, limit: int = 20, window: float = 60.0) -> None:
    now = time.monotonic()
    if len(_attempts) > 10000:
        for old_key in [k for k, v in _attempts.items() if not v or now - v[-1] >= window]:
            del _attempts[old_key]
    hits = _attempts.setdefault(key, deque())
    while hits and now - hits[0] >= window:
        hits.popleft()
    if len(hits) >= limit:
        raise ApiError(429, "TOO_MANY", "Too many tries. Wait a minute.")
    hits.append(now)


def reset_rate_limit() -> None:
    _attempts.clear()
