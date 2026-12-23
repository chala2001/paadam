from fastapi import APIRouter, Depends, Response
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.auth import current_user
from app.dates import today_colombo
from app.db import get_db
from app.errors import ApiError
from app.models import Subject, Unit, User
from app.ownership import get_owned
from app.schemas import UnitCreate, UnitOut, UnitUpdate
from app.services.revision import is_revising, mark_revised, set_status

router = APIRouter()


@router.post("/subjects/{subject_id}/units", status_code=201)
def create_unit(
    subject_id: int, body: UnitCreate, user: User = Depends(current_user), db: Session = Depends(get_db)
) -> UnitOut:
    subject = get_owned(db, Subject, subject_id, user)
    last = db.scalar(select(func.max(Unit.position)).where(Unit.user_id == user.id, Unit.subject_id == subject.id))
    unit = Unit(
        user_id=user.id,
        subject_id=subject.id,
        name=body.name,
        status="todo",
        revise_step=0,
        position=0 if last is None else last + 1,
    )
    db.add(unit)
    db.commit()
    return UnitOut.model_validate(unit)


@router.patch("/units/{unit_id}")
def update_unit(
    unit_id: int, body: UnitUpdate, user: User = Depends(current_user), db: Session = Depends(get_db)
) -> UnitOut:
    unit = get_owned(db, Unit, unit_id, user)
    changes = body.model_dump(exclude_none=True)
    if "name" in changes:
        unit.name = changes["name"]
    if "position" in changes:
        unit.position = changes["position"]
    if "status" in changes:
        set_status(unit, changes["status"], today_colombo())
    db.commit()
    return UnitOut.model_validate(unit)


@router.delete("/units/{unit_id}", status_code=204)
def delete_unit(unit_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)) -> Response:
    unit = get_owned(db, Unit, unit_id, user)
    db.delete(unit)
    db.commit()
    return Response(status_code=204)


@router.post("/units/{unit_id}/revised")
def revise_unit(unit_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)) -> UnitOut:
    unit = get_owned(db, Unit, unit_id, user)
    if not is_revising(unit):
        raise ApiError(409, "NOT_REVISING", "This unit is not being revised.")
    mark_revised(unit, today_colombo())
    db.commit()
    return UnitOut.model_validate(unit)
