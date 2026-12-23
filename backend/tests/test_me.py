from datetime import date, time
from uuid import uuid4

import pytest
from sqlalchemy import func, select

from app.models import (
    AllowedEmail,
    Mark,
    Note,
    PhoneLog,
    SlotCheck,
    StudySession,
    Subject,
    Task,
    TimetableSlot,
    Unit,
    User,
)
from tests.test_auth import api, login, make_client  # noqa: F401
from tests.test_subjects import HEADERS

STUDY_TABLES = [Subject, Unit, Note, TimetableSlot, SlotCheck, Task, StudySession, PhoneLog, Mark]


def patch(api, **body):
    return api.patch("/api/me", json=body, headers=HEADERS)


def delete(api, body=None, headers=HEADERS):
    return api.request("DELETE", "/api/me", json=body, headers=headers)


def fill_study_data(db, user_id):
    subject = Subject(user_id=user_id, name="Maths")
    db.add(subject)
    db.flush()
    sid = subject.id
    db.add_all(
        [
            Unit(user_id=user_id, subject_id=sid, name="Algebra"),
            Note(user_id=user_id, subject_id=sid, title="Note"),
            Task(user_id=user_id, subject_id=sid, title="Task", due_on=date(2030, 1, 1)),
            StudySession(
                user_id=user_id,
                subject_id=sid,
                client_id=uuid4(),
                day=date(2030, 1, 1),
                minutes=30,
            ),
            Mark(user_id=user_id, subject_id=sid, exam_name="Term", taken_on=date(2030, 1, 1), mark=70),
            PhoneLog(user_id=user_id, day=date(2030, 1, 1), app="Video", minutes=20),
        ]
    )
    slot = TimetableSlot(
        user_id=user_id,
        subject_id=sid,
        weekday=0,
        start_time=time(8, 0),
        end_time=time(9, 0),
        kind="self_study",
    )
    db.add(slot)
    db.flush()
    db.add(SlotCheck(user_id=user_id, slot_id=slot.id, day=date(2030, 1, 1)))
    db.commit()


def count(db, model, user_id):
    return db.scalar(select(func.count()).select_from(model).where(model.user_id == user_id))


def test_login_and_header_required(api):
    assert api.patch("/api/me", json={}, headers=HEADERS).status_code == 401
    assert delete(api, {"confirm": "DELETE"}).status_code == 401
    login(api)
    assert api.patch("/api/me", json={"grade": 11}).status_code == 403
    assert delete(api, {"confirm": "DELETE"}, headers={}).status_code == 403
    assert api.get("/api/me").status_code == 200


def test_patch_each_field(api):
    login(api)
    assert patch(api, grade=12).json()["grade"] == 12
    assert patch(api, exam_date="2031-11-02").json()["exam_date"] == "2031-11-02"
    assert patch(api, my_words="  Work hard  ").json()["my_words"] == "Work hard"
    assert patch(api, daily_study_minutes=240).json()["daily_study_minutes"] == 240
    result = patch(api, daily_phone_minutes=0).json()
    assert result["daily_phone_minutes"] == 0
    assert result["grade"] == 12 and result["my_words"] == "Work hard" and result["daily_study_minutes"] == 240
    assert api.get("/api/me").json() == result


def test_patch_empty_body_changes_nothing(api):
    login(api)
    before = api.get("/api/me").json()
    response = patch(api)
    assert response.status_code == 200 and response.json() == before


def test_exam_date_null_clears(api):
    login(api)
    patch(api, exam_date="2031-11-02")
    result = patch(api, exam_date=None)
    assert result.status_code == 200
    assert result.json()["exam_date"] is None


@pytest.mark.parametrize("field", ["grade", "my_words", "daily_study_minutes", "daily_phone_minutes"])
def test_null_is_invalid_except_exam_date(api, field):
    login(api)
    response = patch(api, **{field: None})
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "INVALID"


@pytest.mark.parametrize(
    "body",
    [
        {"grade": 9},
        {"grade": 14},
        {"daily_study_minutes": 14},
        {"daily_study_minutes": 901},
        {"daily_phone_minutes": -1},
        {"daily_phone_minutes": 901},
        {"exam_date": "not-a-date"},
    ],
)
def test_out_of_range_values(api, body):
    login(api)
    before = api.get("/api/me").json()
    assert patch(api, **body).status_code == 422
    assert api.get("/api/me").json() == before


def test_range_edges(api):
    login(api)
    for body in ({"grade": 10}, {"grade": 13}, {"daily_study_minutes": 15}, {"daily_study_minutes": 900}, {"daily_phone_minutes": 900}):
        assert patch(api, **body).status_code == 200


def test_my_words_length_and_trim(api):
    login(api)
    assert patch(api, my_words="x" * 161).status_code == 422
    assert patch(api, my_words="x" * 160).json()["my_words"] == "x" * 160
    assert patch(api, my_words=" " + "y" * 160 + " ").json()["my_words"] == "y" * 160
    assert patch(api, my_words="   ").json()["my_words"] == ""


def test_delete_wrong_confirm_changes_nothing(api, db):
    user_id = login(api).json()["id"]
    fill_study_data(db, user_id)
    for body in ({"confirm": "delete"}, {"confirm": "DELETE "}, {"confirm": ""}, {}, None):
        response = delete(api, body)
        assert response.status_code == 422
        assert response.json()["error"]["code"] == "INVALID"
    assert delete(api, {"confirm": "no"}).json()["error"]["message"] == "Type DELETE to confirm."
    assert db.get(User, user_id) is not None
    assert all(count(db, model, user_id) == 1 for model in STUDY_TABLES)
    assert api.get("/api/me").status_code == 200


def test_delete_removes_everything_for_user_only(db):
    a = make_client(db)
    b = make_client(db)
    a_id = login(a, "a").json()["id"]
    b_id = login(b, "b").json()["id"]
    fill_study_data(db, a_id)
    fill_study_data(db, b_id)
    assert all(count(db, model, a_id) == 1 for model in STUDY_TABLES)

    response = delete(a, {"confirm": "DELETE"})
    assert response.status_code == 204
    assert response.content == b""
    cookie = response.headers["set-cookie"].lower()
    assert "session=" in cookie and "max-age=0" in cookie

    db.expire_all()
    assert db.get(User, a_id) is None
    for model in STUDY_TABLES:
        assert count(db, model, a_id) == 0, model.__name__
        assert count(db, model, b_id) == 1, model.__name__
    assert db.scalar(select(AllowedEmail).where(AllowedEmail.email == "test.student.a@gmail.com")) is not None
    assert db.get(User, b_id) is not None
    assert a.get("/api/me").status_code == 401
    assert b.get("/api/me").status_code == 200


def test_same_email_can_start_again(api, db):
    first = login(api).json()
    patch(api, grade=12, my_words="Hello")
    api.patch("/api/me", json={"daily_study_minutes": 300}, headers=HEADERS)
    assert delete(api, {"confirm": "DELETE"}).status_code == 204
    assert api.get("/api/me").status_code == 401

    again = login(api)
    assert again.status_code == 200
    fresh = again.json()
    assert fresh["email"] == first["email"]
    assert fresh["setup_done"] is False
    assert fresh["grade"] is None
    assert fresh["my_words"] == ""
    assert fresh["daily_study_minutes"] == 180
    assert api.get("/api/me").status_code == 200
    assert db.scalar(select(func.count()).select_from(AllowedEmail)) == 1
