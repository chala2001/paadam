from datetime import timedelta

import pytest

from app.dates import today_colombo
from app.models import AllowedEmail
from scripts.students import (
    StudentError,
    add_student,
    block_student,
    extend_student,
    list_students,
    normalise_email,
    unblock_student,
)


def test_normalise_strips_spaces_and_lowercases():
    assert normalise_email("  Nethmi . S @Gmail.COM ") == "nethmi.s@gmail.com"


@pytest.mark.parametrize("raw", ["a@yahoo.com", "a@gmail.com.lk", "gmail.com", "@gmail.com"])
def test_non_gmail_rejected(raw):
    with pytest.raises(StudentError):
        normalise_email(raw)


def test_add_with_days(db):
    student = add_student(db, "A@gmail.com", days=30, note="paid")
    assert student.email == "a@gmail.com"
    assert student.paid_on == today_colombo()
    assert student.expires_on == today_colombo() + timedelta(days=30)
    assert student.note == "paid"


def test_add_without_days(db):
    assert add_student(db, "a@gmail.com").expires_on is None


def test_duplicate_add_fails(db):
    add_student(db, "a@gmail.com")
    with pytest.raises(StudentError):
        add_student(db, " A@gmail.com")


def test_extend_from_future_end_date(db):
    add_student(db, "a@gmail.com", days=10)
    expected = today_colombo() + timedelta(days=15)
    assert extend_student(db, "a@gmail.com", 5) == expected


def test_extend_from_past_end_date(db):
    student = add_student(db, "a@gmail.com", days=10)
    student.expires_on = today_colombo() - timedelta(days=20)
    db.commit()
    assert extend_student(db, "a@gmail.com", 5) == today_colombo() + timedelta(days=5)


def test_extend_without_end_date_keeps_none(db):
    add_student(db, "a@gmail.com")
    assert extend_student(db, "a@gmail.com", 5) is None
    assert db.query(AllowedEmail).one().expires_on is None


def test_extend_unknown_fails(db):
    with pytest.raises(StudentError):
        extend_student(db, "a@gmail.com", 5)


def test_block_and_unblock(db):
    add_student(db, "a@gmail.com")
    block_student(db, "a@gmail.com")
    assert db.query(AllowedEmail).one().blocked is True
    unblock_student(db, "a@gmail.com")
    assert db.query(AllowedEmail).one().blocked is False


def test_list_returns_rows(db):
    add_student(db, "a@gmail.com")
    add_student(db, "b@gmail.com", days=1)
    rows = list_students(db)
    assert [student.email for student, _ in rows] == ["a@gmail.com", "b@gmail.com"]
    assert [has_user for _, has_user in rows] == [False, False]
