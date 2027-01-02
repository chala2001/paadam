from datetime import datetime, timedelta, timezone

import jwt
from fastapi import Depends, Request, Response
from sqlalchemy.orm import Session

from app.config import Settings
from app.dates import today_colombo
from app.db import get_db
from app.errors import ApiError
from app.models import AllowedEmail, User
from app.schemas import Me

COOKIE_NAME = "session"
SESSION_DAYS = 30


def get_settings(request: Request) -> Settings:
    return request.app.state.settings


def set_session_cookie(response: Response, user_id: int, settings: Settings) -> None:
    expires = datetime.now(timezone.utc) + timedelta(days=SESSION_DAYS)
    token = jwt.encode({"sub": str(user_id), "exp": expires}, settings.session_secret, algorithm="HS256")
    response.set_cookie(
        COOKIE_NAME,
        token,
        max_age=SESSION_DAYS * 24 * 3600,
        httponly=True,
        samesite="lax",
        path="/",
        secure=settings.is_production,
    )


def clear_session_cookie(response: Response, settings: Settings) -> None:
    response.delete_cookie(COOKIE_NAME, path="/", httponly=True, samesite="lax", secure=settings.is_production)


def read_session_user_id(request: Request, settings: Settings) -> int:
    token = request.cookies.get(COOKIE_NAME)
    if not token or not settings.session_secret:
        raise ApiError(401, "NOT_LOGGED_IN", "Please log in.")
    try:
        payload = jwt.decode(token, settings.session_secret, algorithms=["HS256"], options={"require": ["exp", "sub"]})
        return int(payload["sub"])
    except (jwt.PyJWTError, ValueError):
        raise ApiError(401, "NOT_LOGGED_IN", "Please log in.")


def is_active(allowed: AllowedEmail) -> bool:
    if allowed.blocked:
        return False
    return allowed.expires_on is None or allowed.expires_on >= today_colombo()


def current_user(
    request: Request,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> User:
    user = db.get(User, read_session_user_id(request, settings))
    if user is None:
        raise ApiError(401, "NOT_LOGGED_IN", "Please log in.")
    allowed = db.get(AllowedEmail, user.allowed_email_id)
    if allowed is None or not is_active(allowed):
        raise ApiError(403, "NOT_ACTIVE", "Your access is not active. Please contact us.")
    return user


def build_me(user: User, allowed: AllowedEmail | None) -> Me:
    return Me(
        id=user.id,
        name=user.name,
        email=user.email,
        grade=user.grade,
        exam_date=user.exam_date,
        my_words=user.my_words,
        daily_study_minutes=user.daily_study_minutes,
        daily_phone_minutes=user.daily_phone_minutes,
        setup_done=user.setup_done,
        access_ends_on=allowed.expires_on if allowed else None,
        push_slots=user.push_slots,
        push_morning=user.push_morning,
        push_evening=user.push_evening,
        push_phone=user.push_phone,
    )
