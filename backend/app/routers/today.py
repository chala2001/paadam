from datetime import datetime, time, timedelta

from fastapi import APIRouter, Depends
from sqlalchemy import delete, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app import dates
from app.auth import current_user
from app.db import get_db
from app.errors import ApiError
from app.models import PhoneLog, SlotCheck, StudySession, Subject, Task, TimetableSlot, Unit, User
from app.ownership import get_owned
from app.schemas import DoItemOut, NowOut, SlotCheckBody, TodayOut, TodaySlot
from app.services.today import pick_now

router = APIRouter()

DO_NEXT_KINDS = ("self_study", "past_paper")
MAX_DUE_UNITS = 3


def hhmm(value: time) -> str:
    return value.strftime("%H:%M")


def slot_minutes(slot: TimetableSlot) -> int:
    return (slot.end_time.hour * 60 + slot.end_time.minute) - (slot.start_time.hour * 60 + slot.start_time.minute)


def today_slot(slot: TimetableSlot, names: dict[int, str], checked: set[int]) -> TodaySlot:
    return TodaySlot(
        id=slot.id,
        subject_id=slot.subject_id,
        subject_name=names.get(slot.subject_id) if slot.subject_id is not None else None,
        kind=slot.kind,
        title=slot.title,
        note=slot.note,
        start_time=hhmm(slot.start_time),
        end_time=hhmm(slot.end_time),
        done=slot.id in checked,
    )


def labelled(name: str | None, text: str) -> str:
    return f"{name}: {text}" if name and text else (name or text)


@router.get("/today")
def get_today(user: User = Depends(current_user), db: Session = Depends(get_db)) -> TodayOut:
    now = dates.now_colombo()
    today = now.date()
    weekday = today.weekday()
    tomorrow_weekday = (weekday + 1) % 7

    names = {s.id: s.name for s in db.scalars(select(Subject).where(Subject.user_id == user.id))}
    rows = db.scalars(
        select(TimetableSlot)
        .where(TimetableSlot.user_id == user.id, TimetableSlot.weekday.in_((weekday, tomorrow_weekday)))
        .order_by(TimetableSlot.start_time, TimetableSlot.id)
    ).all()
    slots = [s for s in rows if s.weekday == weekday]
    tomorrow_slots = [s for s in rows if s.weekday == tomorrow_weekday]
    has_any = bool(rows) or db.scalar(select(TimetableSlot.id).where(TimetableSlot.user_id == user.id).limit(1)) is not None
    checked = set(
        db.scalars(select(SlotCheck.slot_id).where(SlotCheck.user_id == user.id, SlotCheck.day == today))
    )

    clock = now.time()
    state, now_slot, next_study = pick_now(slots, tomorrow_slots, has_any, clock)
    now_panel = NowOut(
        state=state,
        slot=today_slot(now_slot, names, checked) if now_slot else None,
        next_study=today_slot(next_study, names, checked) if next_study else None,
    )

    items: list[DoItemOut] = []
    for slot in slots:
        if slot.kind not in DO_NEXT_KINDS:
            continue
        running = slot.start_time <= clock < slot.end_time
        items.append(
            DoItemOut(
                type="slot",
                id=slot.id,
                title=labelled(names.get(slot.subject_id), slot.note),
                subtitle_kind="slot_now" if running else "slot_at",
                minutes=slot_minutes(slot),
                done=slot.id in checked,
                subject_id=slot.subject_id,
                start_time=hhmm(slot.start_time),
                end_time=hhmm(slot.end_time),
                due_on=None,
                note=slot.note,
            )
        )

    due_units = db.scalars(
        select(Unit)
        .where(Unit.user_id == user.id, Unit.status == "revise", Unit.next_revise_on <= today)
        .order_by(Unit.next_revise_on, Unit.id)
        .limit(MAX_DUE_UNITS)
    ).all()
    revised_units = db.scalars(
        select(Unit).where(Unit.user_id == user.id, Unit.last_revised_on == today).order_by(Unit.id)
    ).all()
    for done, units in ((False, due_units), (True, revised_units)):
        for unit in units:
            items.append(
                DoItemOut(
                    type="unit",
                    id=unit.id,
                    title=labelled(names.get(unit.subject_id), unit.name),
                    subtitle_kind="revise",
                    minutes=None,
                    done=done,
                    subject_id=unit.subject_id,
                    start_time=None,
                    end_time=None,
                    due_on=unit.next_revise_on,
                    note="",
                )
            )

    day_start = datetime.combine(today, time.min, dates.COLOMBO)
    open_tasks = db.scalars(
        select(Task)
        .where(Task.user_id == user.id, Task.due_on <= today, Task.done_at.is_(None))
        .order_by(Task.due_on, Task.id)
    ).all()
    done_tasks = db.scalars(
        select(Task)
        .where(Task.user_id == user.id, Task.done_at >= day_start, Task.done_at < day_start + timedelta(days=1))
        .order_by(Task.done_at, Task.id)
    ).all()
    for done, tasks in ((False, open_tasks), (True, done_tasks)):
        for task in tasks:
            items.append(
                DoItemOut(
                    type="task",
                    id=task.id,
                    title=labelled(names.get(task.subject_id) if task.subject_id is not None else None, task.title),
                    subtitle_kind="task",
                    minutes=task.minutes,
                    done=done,
                    subject_id=task.subject_id,
                    start_time=None,
                    end_time=None,
                    due_on=task.due_on,
                    note="",
                )
            )

    study = db.scalar(
        select(func.coalesce(func.sum(StudySession.minutes), 0)).where(
            StudySession.user_id == user.id, StudySession.day == today
        )
    )
    phone = db.scalar(
        select(func.coalesce(func.sum(PhoneLog.minutes), 0)).where(PhoneLog.user_id == user.id, PhoneLog.day == today)
    )
    days_left = None
    if user.exam_date is not None and user.exam_date >= today:
        days_left = (user.exam_date - today).days

    return TodayOut(
        name=user.name,
        date=today,
        weekday=weekday,
        grade=user.grade,
        days_left=days_left,
        my_words=user.my_words,
        now=now_panel,
        do_next=items,
        study_minutes=int(study),
        study_goal=user.daily_study_minutes,
        phone_minutes=int(phone),
        phone_limit=user.daily_phone_minutes,
        slots=[today_slot(s, names, checked) for s in slots],
    )


@router.put("/today/slots/{slot_id}")
def check_slot(
    slot_id: int, body: SlotCheckBody, user: User = Depends(current_user), db: Session = Depends(get_db)
) -> TodaySlot:
    slot = get_owned(db, TimetableSlot, slot_id, user)
    today = dates.today_colombo()
    if slot.weekday != today.weekday():
        raise ApiError(409, "NOT_TODAY", "This slot is not on today's timetable.")
    if body.done:
        db.execute(
            insert(SlotCheck).values(slot_id=slot.id, day=today, user_id=user.id).on_conflict_do_nothing()
        )
    else:
        db.execute(delete(SlotCheck).where(SlotCheck.slot_id == slot.id, SlotCheck.day == today))
    db.commit()
    subject = db.get(Subject, slot.subject_id) if slot.subject_id is not None else None
    names = {subject.id: subject.name} if subject else {}
    return today_slot(slot, names, {slot.id} if body.done else set())
