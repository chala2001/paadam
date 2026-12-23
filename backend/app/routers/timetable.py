from datetime import time

from fastapi import APIRouter, Depends, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth import current_user
from app.db import get_db
from app.errors import ApiError
from app.models import Subject, TimetableSlot, User
from app.ownership import get_owned
from app.schemas import GapOut, SlotCreate, SlotOut, SlotUpdate, TimetableOut, UnslottedSubject
from app.services.timetable import hhmm, pick_gap

router = APIRouter()


def parse_time(value: str) -> time:
    return time(int(value[:2]), int(value[3:]))


def invalid(message: str) -> ApiError:
    return ApiError(422, "INVALID", message)


def clock(value: time) -> str:
    hour = value.hour % 12 or 12
    return f"{hour}:{value.minute:02d} {'am' if value.hour < 12 else 'pm'}"


def slot_out(slot: TimetableSlot, subject_name: str | None) -> SlotOut:
    return SlotOut(
        id=slot.id,
        subject_id=slot.subject_id,
        subject_name=subject_name,
        weekday=slot.weekday,
        start_time=slot.start_time.strftime("%H:%M"),
        end_time=slot.end_time.strftime("%H:%M"),
        kind=slot.kind,
        title=slot.title,
        note=slot.note,
    )


def check_and_save(
    db: Session,
    user: User,
    slot: TimetableSlot,
    *,
    weekday: int,
    start: time,
    end: time,
    kind: str,
    subject_id: int | None,
    title: str,
    note: str,
) -> SlotOut:
    if end <= start:
        raise invalid("Slots cannot cross midnight. End must be after start.")
    subject = None
    if kind == "break":
        if subject_id is not None:
            raise invalid("A break cannot have a subject.")
        if not title:
            raise invalid("A break needs a title.")
    else:
        if subject_id is None:
            raise invalid("Choose a subject.")
        title = ""
        subject = get_owned(db, Subject, subject_id, user)
    db.refresh(user, with_for_update=True)
    clash = db.execute(
        select(TimetableSlot, Subject.name)
        .outerjoin(
            Subject,
            (Subject.id == TimetableSlot.subject_id) & (Subject.user_id == TimetableSlot.user_id),
        )
        .where(
            TimetableSlot.user_id == user.id,
            TimetableSlot.weekday == weekday,
            TimetableSlot.start_time < end,
            TimetableSlot.end_time > start,
            TimetableSlot.id != (slot.id or 0),
        )
        .order_by(TimetableSlot.start_time, TimetableSlot.id)
        .limit(1)
    ).first()
    if clash is not None:
        other, name = clash
        label = other.title if other.kind == "break" else name
        raise ApiError(
            409,
            "SLOT_OVERLAP",
            f"This time overlaps with {label}, {clock(other.start_time)} to {clock(other.end_time)}.",
        )
    slot.user_id = user.id
    slot.weekday = weekday
    slot.start_time = start
    slot.end_time = end
    slot.kind = kind
    slot.subject_id = subject_id
    slot.title = title
    slot.note = note
    db.add(slot)
    db.commit()
    return slot_out(slot, subject.name if subject else None)


@router.get("/timetable")
def get_timetable(user: User = Depends(current_user), db: Session = Depends(get_db)) -> TimetableOut:
    rows = db.execute(
        select(TimetableSlot, Subject.name)
        .outerjoin(
            Subject,
            (Subject.id == TimetableSlot.subject_id) & (Subject.user_id == TimetableSlot.user_id),
        )
        .where(TimetableSlot.user_id == user.id)
        .order_by(TimetableSlot.weekday, TimetableSlot.start_time, TimetableSlot.id)
    ).all()
    slotted = select(TimetableSlot.subject_id).where(
        TimetableSlot.user_id == user.id, TimetableSlot.subject_id.is_not(None)
    )
    subjects = db.scalars(
        select(Subject)
        .where(Subject.user_id == user.id, Subject.id.not_in(slotted))
        .order_by(Subject.position, Subject.id)
    ).all()
    gap = None
    if subjects:
        found = pick_gap([(slot.weekday, slot.kind, slot.start_time, slot.end_time) for slot, _ in rows])
        if found:
            weekday, start, end = found
            gap = GapOut(
                subject_id=subjects[0].id,
                subject_name=subjects[0].name,
                weekday=weekday,
                start_time=hhmm(start),
                end_time=hhmm(end),
            )
    return TimetableOut(
        slots=[slot_out(slot, name) for slot, name in rows],
        unslotted=[UnslottedSubject(id=s.id, name=s.name) for s in subjects],
        gap=gap,
    )


@router.post("/timetable", status_code=201)
def create_slot(body: SlotCreate, user: User = Depends(current_user), db: Session = Depends(get_db)) -> SlotOut:
    return check_and_save(
        db,
        user,
        TimetableSlot(),
        weekday=body.weekday,
        start=parse_time(body.start_time),
        end=parse_time(body.end_time),
        kind=body.kind,
        subject_id=body.subject_id,
        title=body.title,
        note=body.note,
    )


@router.patch("/timetable/{slot_id}")
def update_slot(
    slot_id: int, body: SlotUpdate, user: User = Depends(current_user), db: Session = Depends(get_db)
) -> SlotOut:
    slot = get_owned(db, TimetableSlot, slot_id, user)
    sent = body.model_fields_set
    kind = body.kind or slot.kind
    subject_id = body.subject_id if "subject_id" in sent else slot.subject_id
    if kind == "break" and body.kind == "break" and "subject_id" not in sent:
        subject_id = None
    return check_and_save(
        db,
        user,
        slot,
        weekday=slot.weekday if body.weekday is None else body.weekday,
        start=slot.start_time if body.start_time is None else parse_time(body.start_time),
        end=slot.end_time if body.end_time is None else parse_time(body.end_time),
        kind=kind,
        subject_id=subject_id,
        title=slot.title if body.title is None else body.title,
        note=slot.note if body.note is None else body.note,
    )


@router.delete("/timetable/{slot_id}", status_code=204)
def delete_slot(slot_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)) -> Response:
    slot = get_owned(db, TimetableSlot, slot_id, user)
    db.delete(slot)
    db.commit()
    return Response(status_code=204)
