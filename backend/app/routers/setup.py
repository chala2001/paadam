from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.auth import build_me, current_user
from app.db import get_db
from app.errors import ApiError
from app.models import AllowedEmail, Subject, User
from app.presets import STUDY_TIPS
from app.schemas import Me, SetupBody

router = APIRouter()


def clean_names(body: SetupBody) -> list[str]:
    names = [subject.name.strip() for subject in body.subjects]
    for name in names:
        if not 1 <= len(name) <= 60:
            raise ApiError(422, "INVALID", "Each subject name must be 1 to 60 characters.")
    if len({name.casefold() for name in names}) != len(names):
        raise ApiError(422, "INVALID", "Each subject name can be used only once.")
    return names


@router.post("/setup")
def setup(body: SetupBody, user: User = Depends(current_user), db: Session = Depends(get_db)) -> Me:
    db.refresh(user, with_for_update=True)
    if user.setup_done:
        raise ApiError(409, "SETUP_DONE", "Setup is already finished.")
    names = clean_names(body)
    user.grade = body.grade
    user.exam_date = body.exam_date
    user.my_words = body.my_words.strip()
    user.setup_done = True
    for position, (name, item) in enumerate(zip(names, body.subjects)):
        tips_key = item.tips_key if item.tips_key in STUDY_TIPS else "general"
        db.add(Subject(user_id=user.id, name=name, tips_key=tips_key, position=position))
    db.commit()
    return build_me(user, db.get(AllowedEmail, user.allowed_email_id))
