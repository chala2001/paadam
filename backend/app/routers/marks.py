from datetime import date

from fastapi import APIRouter, Depends, Response
from sqlalchemy.orm import Session

from app import dates
from app.auth import current_user
from app.db import get_db
from app.errors import ApiError
from app.models import Mark, Subject, User
from app.ownership import get_owned
from app.schemas import MarkCreate, MarkOut, MarkUpdate

router = APIRouter()


def mark_out(row: Mark) -> MarkOut:
    return MarkOut(id=row.id, subject_id=row.subject_id, exam_name=row.exam_name, taken_on=row.taken_on, mark=row.mark)


def check_not_future(taken_on: date) -> None:
    if taken_on > dates.today_colombo():
        raise ApiError(422, "INVALID", "The date cannot be in the future.")


@router.post("/marks", status_code=201)
def create_mark(body: MarkCreate, user: User = Depends(current_user), db: Session = Depends(get_db)) -> MarkOut:
    check_not_future(body.taken_on)
    get_owned(db, Subject, body.subject_id, user)
    row = Mark(
        user_id=user.id, subject_id=body.subject_id, exam_name=body.exam_name, taken_on=body.taken_on, mark=body.mark
    )
    db.add(row)
    db.commit()
    return mark_out(row)


@router.patch("/marks/{mark_id}")
def update_mark(
    mark_id: int, body: MarkUpdate, user: User = Depends(current_user), db: Session = Depends(get_db)
) -> MarkOut:
    row = get_owned(db, Mark, mark_id, user)
    sent = body.model_fields_set
    if any(getattr(body, field) is None for field in sent):
        raise ApiError(422, "INVALID", "Fields cannot be empty.")
    if "taken_on" in sent:
        check_not_future(body.taken_on)
    if "subject_id" in sent:
        get_owned(db, Subject, body.subject_id, user)
        row.subject_id = body.subject_id
    if "exam_name" in sent:
        row.exam_name = body.exam_name
    if "taken_on" in sent:
        row.taken_on = body.taken_on
    if "mark" in sent:
        row.mark = body.mark
    db.commit()
    return mark_out(row)


@router.delete("/marks/{mark_id}", status_code=204)
def delete_mark(mark_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)) -> Response:
    db.delete(get_owned(db, Mark, mark_id, user))
    db.commit()
    return Response(status_code=204)
