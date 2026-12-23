from fastapi import APIRouter, Depends, Response
from sqlalchemy.orm import Session

from app.auth import build_me, clear_session_cookie, current_user, get_settings
from app.config import Settings
from app.db import get_db
from app.errors import ApiError
from app.models import AllowedEmail, User
from app.schemas import DeleteMeBody, Me, MeUpdate

router = APIRouter()


@router.get("/me")
def get_me(user: User = Depends(current_user), db: Session = Depends(get_db)) -> Me:
    return build_me(user, db.get(AllowedEmail, user.allowed_email_id))


@router.patch("/me")
def update_me(body: MeUpdate, user: User = Depends(current_user), db: Session = Depends(get_db)) -> Me:
    values = {name: getattr(body, name) for name in body.model_fields_set}
    if any(value is None for name, value in values.items() if name != "exam_date"):
        raise ApiError(422, "INVALID", "Some of the input is not valid.")
    for name, value in values.items():
        setattr(user, name, value)
    db.commit()
    db.refresh(user)
    return build_me(user, db.get(AllowedEmail, user.allowed_email_id))


@router.delete("/me", status_code=204)
def delete_me(
    body: DeleteMeBody,
    response: Response,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> None:
    if body.confirm != "DELETE":
        raise ApiError(422, "INVALID", "Type DELETE to confirm.")
    db.delete(user)
    db.commit()
    clear_session_cookie(response, settings)
