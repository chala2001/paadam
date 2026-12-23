from datetime import time

import pytest
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from app.models import AllowedEmail, Subject, TimetableSlot, Unit, User


def make_user(db, n: int) -> User:
    allowed = AllowedEmail(email=f"student{n}@example.com")
    db.add(allowed)
    db.flush()
    user = User(allowed_email_id=allowed.id, google_sub=f"sub{n}", email=allowed.email, name=f"Student {n}")
    db.add(user)
    db.flush()
    return user


def make_subject(db, user: User) -> Subject:
    subject = Subject(user_id=user.id, name="Mathematics")
    db.add(subject)
    db.flush()
    return subject


def test_unit_must_share_user_with_its_subject(db):
    owner, other = make_user(db, 1), make_user(db, 2)
    subject = make_subject(db, owner)
    db.add(Unit(user_id=other.id, subject_id=subject.id, name="Algebra"))
    with pytest.raises(IntegrityError):
        db.flush()


def test_slot_end_time_must_be_after_start_time(db):
    user = make_user(db, 1)
    subject = make_subject(db, user)
    db.add(
        TimetableSlot(
            user_id=user.id,
            subject_id=subject.id,
            weekday=0,
            start_time=time(10, 0),
            end_time=time(9, 0),
            kind="self_study",
        )
    )
    with pytest.raises(IntegrityError):
        db.flush()


def test_deleting_user_removes_subjects_and_units(db):
    user = make_user(db, 1)
    subject = make_subject(db, user)
    db.add(Unit(user_id=user.id, subject_id=subject.id, name="Algebra"))
    db.flush()
    db.delete(user)
    db.flush()
    assert db.scalar(select(func.count()).select_from(Subject)) == 0
    assert db.scalar(select(func.count()).select_from(Unit)) == 0
