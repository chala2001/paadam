import json
import logging
from datetime import date, datetime, time, timedelta

import requests
from pywebpush import WebPushException, webpush
from sqlalchemy import Engine, delete, exists, func, or_, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app import dates
from app.config import Settings
from app.models import (
    AllowedEmail,
    PushSent,
    PushSubscription,
    SlotCheck,
    StudySession,
    Subject,
    Task,
    TimetableSlot,
    Unit,
    User,
)
from app.routers.timetable import clock

logger = logging.getLogger(__name__)

SLOT_TTL = 900
DEFAULT_TTL = 3600
SEND_TIMEOUT = 10
SLOT_LEAD = timedelta(minutes=10)
MORNING = (time(7, 0), time(10, 0))
EVENING = (time(20, 0), time(22, 0))
KEEP_SENT_DAYS = 14
KIND_LABELS = {"self_study": "Self study", "tuition": "Tuition", "past_paper": "Past paper", "break": "Break"}


class NoRedirects(requests.Session):
    def post(self, url, **kwargs):
        return super().post(url, **{**kwargs, "allow_redirects": False})


def send_to_user(
    db: Session, settings: Settings, user_id: int, title: str, body: str, url: str, tag: str, ttl: int
) -> int:
    if not settings.push_enabled:
        return 0
    subscriptions = db.execute(
        select(PushSubscription.id, PushSubscription.endpoint, PushSubscription.p256dh, PushSubscription.auth)
        .where(PushSubscription.user_id == user_id)
        .order_by(PushSubscription.id)
    ).all()
    db.commit()
    data = json.dumps({"title": title, "body": body, "url": url, "tag": tag})
    sent = 0
    gone = []
    for subscription in subscriptions:
        try:
            webpush(
                subscription_info={
                    "endpoint": subscription.endpoint,
                    "keys": {"p256dh": subscription.p256dh, "auth": subscription.auth},
                },
                data=data,
                vapid_private_key=settings.vapid_private_key,
                vapid_claims={"sub": settings.vapid_subject},
                ttl=ttl,
                timeout=SEND_TIMEOUT,
                requests_session=NoRedirects(),
            )
            sent += 1
        except WebPushException as error:
            status = getattr(error.response, "status_code", None)
            if status in (404, 410):
                gone.append(subscription.id)
            else:
                logger.warning("Push failed for subscription %s with status %s", subscription.id, status)
        except Exception as error:
            logger.warning("Push failed for subscription %s: %s", subscription.id, type(error).__name__)
    if gone:
        db.execute(
            delete(PushSubscription).where(PushSubscription.user_id == user_id, PushSubscription.id.in_(gone))
        )
        db.commit()
    return sent


def claim(db: Session, user_id: int, kind: str, ref: int, day: date) -> bool:
    inserted = db.execute(
        insert(PushSent)
        .values(user_id=user_id, kind=kind, ref=ref, day=day)
        .on_conflict_do_nothing()
        .returning(PushSent.user_id)
    ).first()
    db.commit()
    return inserted is not None


def plural(count: int, word: str) -> str:
    return f"{count} {word}{'' if count == 1 else 's'}"


def slot_reminders(db: Session, settings: Settings, user: User, now: datetime) -> int:
    today = now.date()
    rows = db.execute(
        select(TimetableSlot.id, TimetableSlot.start_time, TimetableSlot.title, TimetableSlot.kind, Subject.name)
        .outerjoin(
            Subject,
            (Subject.id == TimetableSlot.subject_id) & (Subject.user_id == TimetableSlot.user_id),
        )
        .where(
            TimetableSlot.user_id == user.id,
            TimetableSlot.weekday == today.weekday(),
            TimetableSlot.id.not_in(
                select(SlotCheck.slot_id).where(SlotCheck.user_id == user.id, SlotCheck.day == today)
            ),
        )
        .order_by(TimetableSlot.start_time, TimetableSlot.id)
    ).all()
    user_id = user.id
    sent = 0
    for slot_id, start_time, title, kind, subject_name in rows:
        until = datetime.combine(today, start_time, dates.COLOMBO) - now
        if not timedelta(0) <= until <= SLOT_LEAD or not claim(db, user_id, "slot", slot_id, today):
            continue
        sent += send_to_user(
            db,
            settings,
            user_id,
            subject_name or title or KIND_LABELS[kind],
            f"Starts at {clock(start_time)}",
            "/",
            f"slot-{slot_id}",
            SLOT_TTL,
        )
    return sent


def morning_reminder(db: Session, settings: Settings, user: User, now: datetime) -> int:
    today = now.date()
    tasks = db.scalar(
        select(func.count())
        .select_from(Task)
        .where(Task.user_id == user.id, Task.due_on <= today, Task.done_at.is_(None))
    )
    units = db.scalar(
        select(func.count())
        .select_from(Unit)
        .where(Unit.user_id == user.id, Unit.status == "revise", Unit.next_revise_on <= today)
    )
    user_id = user.id
    if not (tasks or units) or not claim(db, user_id, "morning", 0, today):
        return 0
    if tasks and units:
        body = f"{plural(tasks, 'task')} and {plural(units, 'unit')} to revise today."
    elif tasks:
        body = f"{plural(tasks, 'task')} to do today."
    else:
        body = f"{plural(units, 'unit')} to revise today."
    return send_to_user(db, settings, user_id, "Today's plan", body, "/", "morning-0", DEFAULT_TTL)


def evening_reminder(db: Session, settings: Settings, user: User, now: datetime) -> int:
    today = now.date()
    day_start = datetime.combine(today, time.min, dates.COLOMBO)
    user_id = user.id
    logged = db.scalar(
        select(
            or_(
                exists().where(SlotCheck.user_id == user_id, SlotCheck.day == today),
                exists().where(StudySession.user_id == user_id, StudySession.day == today),
                exists().where(
                    Task.user_id == user_id,
                    Task.done_at >= day_start,
                    Task.done_at < day_start + timedelta(days=1),
                ),
            )
        )
    )
    if logged or not claim(db, user_id, "evening", 0, today):
        return 0
    return send_to_user(
        db,
        settings,
        user_id,
        "Evening check-in",
        "Nothing logged today. A short session still counts.",
        "/",
        "evening-0",
        DEFAULT_TTL,
    )


def run_reminders(db: Session, settings: Settings, now: datetime) -> int:
    today = now.date()
    db.execute(delete(PushSent).where(PushSent.day < today - timedelta(days=KEEP_SENT_DAYS)))
    db.commit()
    if not settings.push_enabled:
        return 0
    user_ids = db.scalars(
        select(User.id)
        .join(AllowedEmail, AllowedEmail.id == User.allowed_email_id)
        .where(
            AllowedEmail.blocked.is_(False),
            or_(AllowedEmail.expires_on.is_(None), AllowedEmail.expires_on >= today),
            User.setup_done.is_(True),
            exists().where(PushSubscription.user_id == User.id),
        )
        .order_by(User.id)
    ).all()
    rules = (
        ("push_slots", lambda at: True, slot_reminders),
        ("push_morning", lambda at: MORNING[0] <= at < MORNING[1], morning_reminder),
        ("push_evening", lambda at: EVENING[0] <= at < EVENING[1], evening_reminder),
    )
    sent = 0
    for user_id in user_ids:
        for setting, due, remind in rules:
            try:
                user = db.get(User, user_id)
                if user is not None and getattr(user, setting) and due(now.time()):
                    sent += remind(db, settings, user, now)
            except Exception:
                db.rollback()
                logger.exception("Reminder %s failed for user %s", setting, user_id)
    return sent


def send_phone_limit(bind: Engine, settings: Settings, user_id: int, day: date, over: int) -> None:
    try:
        with Session(bind) as db:
            if claim(db, user_id, "phone", 0, day):
                send_to_user(
                    db,
                    settings,
                    user_id,
                    "Phone limit passed",
                    f"You are {over} min over today's limit.",
                    "/focus",
                    "phone-0",
                    DEFAULT_TTL,
                )
    except Exception:
        logger.exception("Phone limit push failed for user %s", user_id)
