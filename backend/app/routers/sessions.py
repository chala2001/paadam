from datetime import timedelta

from fastapi import APIRouter, Depends, Response
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app import dates
from app.auth import current_user
from app.db import get_db
from app.errors import ApiError
from app.models import StudySession, Subject, User
from app.ownership import get_owned
from app.schemas import SessionCreate, SessionOut

router = APIRouter()

MAX_DAYS_BACK = 7


def session_out(row: StudySession) -> SessionOut:
    return SessionOut(id=row.id, subject_id=row.subject_id, day=row.day, minutes=row.minutes)


@router.post("/sessions", status_code=201)
def create_session(
    body: SessionCreate, response: Response, user: User = Depends(current_user), db: Session = Depends(get_db)
) -> SessionOut:
    today = dates.today_colombo()
    day = body.day or today
    if day > today or day < today - timedelta(days=MAX_DAYS_BACK):
        raise ApiError(422, "INVALID", "Day must be today or up to 7 days before.")
    get_owned(db, Subject, body.subject_id, user)
    inserted = db.scalar(
        insert(StudySession)
        .values(user_id=user.id, subject_id=body.subject_id, client_id=body.client_id, day=day, minutes=body.minutes)
        .on_conflict_do_nothing(index_elements=["user_id", "client_id"])
        .returning(StudySession.id)
    )
    db.commit()
    row = db.scalar(
        select(StudySession).where(StudySession.user_id == user.id, StudySession.client_id == body.client_id)
    )
    if inserted is None:
        response.status_code = 200
    return session_out(row)
