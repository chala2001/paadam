import uuid
from datetime import date, datetime, time

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
    Identity,
    Index,
    MetaData,
    SmallInteger,
    String,
    Text,
    Time,
    UniqueConstraint,
    Uuid,
    func,
    text,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

NAMING_CONVENTION = {
    "ix": "ix_%(table_name)s_%(column_0_N_name)s",
    "uq": "uq_%(table_name)s_%(column_0_N_name)s",
    "ck": "ck_%(table_name)s_%(constraint_name)s",
    "fk": "fk_%(table_name)s_%(column_0_N_name)s_%(referred_table_name)s",
    "pk": "pk_%(table_name)s",
}


class Base(DeclarativeBase):
    metadata = MetaData(naming_convention=NAMING_CONVENTION)


def identity_pk() -> Mapped[int]:
    return mapped_column(BigInteger, Identity(always=True), primary_key=True)


def user_fk() -> Mapped[int]:
    return mapped_column(BigInteger, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)


def subject_fk(user_id_table: str) -> ForeignKeyConstraint:
    return ForeignKeyConstraint(
        ["subject_id", "user_id"],
        ["subjects.id", "subjects.user_id"],
        ondelete="CASCADE",
        name=f"fk_{user_id_table}_subject_id_user_id_subjects",
    )


class AllowedEmail(Base):
    __tablename__ = "allowed_emails"
    __table_args__ = (CheckConstraint("email = lower(email)", name="email_lowercase"),)

    id: Mapped[int] = identity_pk()
    email: Mapped[str] = mapped_column(Text, unique=True)
    paid_on: Mapped[date] = mapped_column(Date, server_default=func.current_date())
    expires_on: Mapped[date | None] = mapped_column(Date)
    blocked: Mapped[bool] = mapped_column(Boolean, server_default=text("false"))
    note: Mapped[str] = mapped_column(Text, server_default="")


class User(Base):
    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint("grade BETWEEN 10 AND 13", name="grade_range"),
        CheckConstraint("daily_study_minutes BETWEEN 15 AND 900", name="daily_study_minutes_range"),
        CheckConstraint("daily_phone_minutes BETWEEN 0 AND 900", name="daily_phone_minutes_range"),
    )

    id: Mapped[int] = identity_pk()
    allowed_email_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("allowed_emails.id"), unique=True)
    google_sub: Mapped[str] = mapped_column(Text, unique=True)
    email: Mapped[str] = mapped_column(Text)
    name: Mapped[str] = mapped_column(Text)
    grade: Mapped[int | None] = mapped_column(SmallInteger)
    exam_date: Mapped[date | None] = mapped_column(Date)
    my_words: Mapped[str] = mapped_column(String(160), server_default="")
    daily_study_minutes: Mapped[int] = mapped_column(SmallInteger, server_default="180")
    daily_phone_minutes: Mapped[int] = mapped_column(SmallInteger, server_default="60")
    setup_done: Mapped[bool] = mapped_column(Boolean, server_default=text("false"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    push_slots: Mapped[bool] = mapped_column(Boolean, server_default=text("true"))
    push_morning: Mapped[bool] = mapped_column(Boolean, server_default=text("true"))
    push_evening: Mapped[bool] = mapped_column(Boolean, server_default=text("true"))
    push_phone: Mapped[bool] = mapped_column(Boolean, server_default=text("true"))


class Subject(Base):
    __tablename__ = "subjects"
    __table_args__ = (
        CheckConstraint("target_mark BETWEEN 0 AND 100", name="target_mark_range"),
        UniqueConstraint("user_id", "name"),
        UniqueConstraint("id", "user_id"),
    )

    id: Mapped[int] = identity_pk()
    user_id: Mapped[int] = user_fk()
    name: Mapped[str] = mapped_column(String(60))
    tips_key: Mapped[str] = mapped_column(Text, server_default="general")
    target_grade: Mapped[str] = mapped_column(String(10), server_default="A")
    target_mark: Mapped[int] = mapped_column(SmallInteger, server_default="75")
    position: Mapped[int] = mapped_column(SmallInteger, server_default="0")


class Unit(Base):
    __tablename__ = "units"
    __table_args__ = (
        CheckConstraint("status IN ('todo', 'learning', 'revise', 'done')", name="status_values"),
        CheckConstraint("revise_step BETWEEN 0 AND 3", name="revise_step_range"),
        subject_fk("units"),
        Index("ix_units_user_id_subject_id", "user_id", "subject_id"),
        Index("ix_units_user_id_next_revise_on", "user_id", "next_revise_on"),
    )

    id: Mapped[int] = identity_pk()
    user_id: Mapped[int] = mapped_column(BigInteger)
    subject_id: Mapped[int] = mapped_column(BigInteger)
    name: Mapped[str] = mapped_column(String(120))
    status: Mapped[str] = mapped_column(Text, server_default="todo")
    revise_step: Mapped[int] = mapped_column(SmallInteger, server_default="0")
    next_revise_on: Mapped[date | None] = mapped_column(Date)
    last_revised_on: Mapped[date | None] = mapped_column(Date)
    position: Mapped[int] = mapped_column(SmallInteger, server_default="0")


class TimetableSlot(Base):
    __tablename__ = "timetable_slots"
    __table_args__ = (
        CheckConstraint("weekday BETWEEN 0 AND 6", name="weekday_range"),
        CheckConstraint("kind IN ('self_study', 'tuition', 'past_paper', 'break')", name="kind_values"),
        CheckConstraint("end_time > start_time", name="end_after_start"),
        CheckConstraint("(kind = 'break') = (subject_id IS NULL)", name="break_has_no_subject"),
        subject_fk("timetable_slots"),
        Index("ix_timetable_slots_user_id_weekday", "user_id", "weekday"),
    )

    id: Mapped[int] = identity_pk()
    user_id: Mapped[int] = user_fk()
    subject_id: Mapped[int | None] = mapped_column(BigInteger)
    weekday: Mapped[int] = mapped_column(SmallInteger)
    start_time: Mapped[time] = mapped_column(Time)
    end_time: Mapped[time] = mapped_column(Time)
    kind: Mapped[str] = mapped_column(Text)
    title: Mapped[str] = mapped_column(String(60), server_default="")
    note: Mapped[str] = mapped_column(String(120), server_default="")


class Task(Base):
    __tablename__ = "tasks"
    __table_args__ = (
        CheckConstraint("minutes BETWEEN 1 AND 600", name="minutes_range"),
        subject_fk("tasks"),
        Index("ix_tasks_user_id_due_on", "user_id", "due_on"),
    )

    id: Mapped[int] = identity_pk()
    user_id: Mapped[int] = user_fk()
    subject_id: Mapped[int | None] = mapped_column(BigInteger)
    title: Mapped[str] = mapped_column(String(120))
    minutes: Mapped[int | None] = mapped_column(SmallInteger)
    due_on: Mapped[date] = mapped_column(Date)
    done_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class SlotCheck(Base):
    __tablename__ = "slot_checks"

    user_id: Mapped[int] = user_fk()
    slot_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("timetable_slots.id", ondelete="CASCADE"), primary_key=True
    )
    day: Mapped[date] = mapped_column(Date, primary_key=True)


class StudySession(Base):
    __tablename__ = "study_sessions"
    __table_args__ = (
        CheckConstraint("minutes BETWEEN 1 AND 600", name="minutes_range"),
        UniqueConstraint("user_id", "client_id"),
        subject_fk("study_sessions"),
        Index("ix_study_sessions_user_id_day", "user_id", "day"),
    )

    id: Mapped[int] = identity_pk()
    user_id: Mapped[int] = mapped_column(BigInteger)
    subject_id: Mapped[int] = mapped_column(BigInteger)
    client_id: Mapped[uuid.UUID] = mapped_column(Uuid)
    day: Mapped[date] = mapped_column(Date)
    minutes: Mapped[int] = mapped_column(SmallInteger)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class PhoneLog(Base):
    __tablename__ = "phone_logs"
    __table_args__ = (CheckConstraint("minutes BETWEEN 0 AND 1440", name="minutes_range"),)

    user_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    day: Mapped[date] = mapped_column(Date, primary_key=True)
    app: Mapped[str] = mapped_column(String(30), primary_key=True)
    minutes: Mapped[int] = mapped_column(SmallInteger)


class Note(Base):
    __tablename__ = "notes"
    __table_args__ = (
        CheckConstraint("kind IN ('note', 'mistake', 'plan')", name="kind_values"),
        subject_fk("notes"),
        Index("ix_notes_user_id_subject_id", "user_id", "subject_id"),
    )

    id: Mapped[int] = identity_pk()
    user_id: Mapped[int] = mapped_column(BigInteger)
    subject_id: Mapped[int] = mapped_column(BigInteger)
    kind: Mapped[str] = mapped_column(Text, server_default="note")
    title: Mapped[str] = mapped_column(String(100))
    body: Mapped[str] = mapped_column(String(5000), server_default="")
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Mark(Base):
    __tablename__ = "marks"
    __table_args__ = (
        CheckConstraint("mark BETWEEN 0 AND 100", name="mark_range"),
        subject_fk("marks"),
        Index("ix_marks_user_id_subject_id_taken_on", "user_id", "subject_id", "taken_on"),
    )

    id: Mapped[int] = identity_pk()
    user_id: Mapped[int] = mapped_column(BigInteger)
    subject_id: Mapped[int] = mapped_column(BigInteger)
    exam_name: Mapped[str] = mapped_column(String(60))
    taken_on: Mapped[date] = mapped_column(Date)
    mark: Mapped[int] = mapped_column(SmallInteger)


class PushSubscription(Base):
    __tablename__ = "push_subscriptions"
    __table_args__ = (Index("ix_push_subscriptions_user_id", "user_id"),)

    id: Mapped[int] = identity_pk()
    user_id: Mapped[int] = user_fk()
    endpoint: Mapped[str] = mapped_column(Text, unique=True)
    p256dh: Mapped[str] = mapped_column(Text)
    auth: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class PushSent(Base):
    __tablename__ = "push_sent"

    user_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    kind: Mapped[str] = mapped_column(Text, primary_key=True)
    ref: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=False)
    day: Mapped[date] = mapped_column(Date, primary_key=True)
