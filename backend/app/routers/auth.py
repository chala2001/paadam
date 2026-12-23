from fastapi import APIRouter, Depends, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth import clear_session_cookie, build_me, get_settings, is_active, set_session_cookie
from app.config import Settings
from app.db import get_db
from app.errors import ApiError
from app.models import AllowedEmail, User
from app.schemas import Me, TestLoginBody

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


@router.post("/auth/logout", status_code=204)
def logout(response: Response, settings: Settings = Depends(get_settings)) -> None:
    clear_session_cookie(response, settings)
