from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth import clear_session_cookie, build_me, get_settings, is_active, set_session_cookie
from app.config import Settings
from app.db import get_db
from app.emails import clean_email
from app.errors import ApiError
from app.google import verify_google_token
from app.models import AllowedEmail, User
from app.ratelimit import check_rate_limit, client_key
from app.schemas import GoogleLoginBody, Me, TestLoginBody

router = APIRouter()


@router.post("/auth/test-login")
def test_login(
    body: TestLoginBody,
    response: Response,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> Me:
    if settings.env != "local":
        raise ApiError(404, "NOT_FOUND", "Not found.")
    email = f"test.student.{body.student}@gmail.com"
    allowed = db.scalar(select(AllowedEmail).where(AllowedEmail.email == email))
    if allowed is None:
        allowed = AllowedEmail(email=email, note="Test student")
        db.add(allowed)
        db.flush()
    if not is_active(allowed):
        raise ApiError(403, "NOT_ACTIVE", "Your access is not active. Please contact us.")
    user = db.scalar(select(User).where(User.allowed_email_id == allowed.id))
    if user is None:
        user = User(
            allowed_email_id=allowed.id,
            google_sub=f"test-student-{body.student}",
            email=email,
            name=f"Test student {body.student.upper()}",
        )
        db.add(user)
    db.commit()
    db.refresh(user)
    set_session_cookie(response, user.id, settings)
    return build_me(user, allowed)


@router.post("/auth/google")
def google_login(
    body: GoogleLoginBody,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> Me:
    check_rate_limit(client_key(request))
    if not settings.google_client_id:
        raise ApiError(503, "NOT_SET_UP", "Google login is not set up yet.")
    claims = verify_google_token(body.credential, settings.google_client_id)
    sub = claims.get("sub")
    raw_email = claims.get("email")
    if not sub or not isinstance(raw_email, str) or claims.get("email_verified") is not True:
        raise ApiError(401, "BAD_TOKEN", "Google login failed. Please try again.")
    email = clean_email(raw_email)
    not_active = ApiError(403, "NOT_ACTIVE", "Your access is not active. Please contact us.")
    user = db.scalar(select(User).where(User.google_sub == sub))
    if user is not None:
        allowed = db.get(AllowedEmail, user.allowed_email_id)
    else:
        allowed = db.scalar(select(AllowedEmail).where(AllowedEmail.email == email))
        if allowed is not None and db.scalar(select(User.id).where(User.allowed_email_id == allowed.id)) is not None:
            raise not_active
    if allowed is None or not is_active(allowed):
        raise not_active
    name = str(claims.get("name") or "").strip() or email.split("@")[0]
    if user is None:
        user = User(allowed_email_id=allowed.id, google_sub=sub, email=email, name=name)
        db.add(user)
    elif user.name != name:
        user.name = name
    db.commit()
    db.refresh(user)
    set_session_cookie(response, user.id, settings)
    return build_me(user, allowed)


@router.post("/auth/logout", status_code=204)
def logout(response: Response, settings: Settings = Depends(get_settings)) -> None:
    clear_session_cookie(response, settings)
