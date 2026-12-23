from datetime import date, timedelta

from app.models import Mark, PhoneLog
from app.services.progress import Candidate, pick_study_more
from tests.test_auth import api, login, make_client  # noqa: F401
from tests.test_subjects import add_session, add_subject
from tests.test_today import clock  # noqa: F401

MONDAY = date(2026, 12, 21)
WEDNESDAY = MONDAY + timedelta(days=2)


def get_progress(api):
    response = api.get("/api/progress")
    assert response.status_code == 200, response.text
    return response.json()


def add_mark(db, user_id, subject, mark, taken_on="2026-12-01", exam_name="Test"):
    row = Mark(user_id=user_id, subject_id=subject["id"], exam_name=exam_name, taken_on=date.fromisoformat(taken_on), mark=mark)
    db.add(row)
    db.commit()
    return row


def add_phone(db, user_id, day, minutes, app="Video"):
    db.add(PhoneLog(user_id=user_id, day=day, app=app, minutes=minutes))
    db.commit()


def test_login_required(api):
    assert api.get("/api/progress").status_code == 401


def test_no_subjects(api, clock):
    login(api)
    assert get_progress(api) == {
        "subjects": [],
        "hours": {"total_minutes": 0, "goal_minutes": 1260, "subjects": []},
        "phone": {"this_week": 0, "last_week": 0},
        "study_more": None,
    }


def test_subjects_without_marks(api, clock):
    login(api)
    first = add_subject(api, name="Maths")
    second = add_subject(api, name="Art")
    body = get_progress(api)
    assert [s["id"] for s in body["subjects"]] == [first["id"], second["id"]]
    assert all(s["marks"] == [] for s in body["subjects"])
    assert body["subjects"][0]["target_mark"] == 75 and body["subjects"][0]["target_grade"] == "A"
    assert body["study_more"] is None


def test_marks_ordered_by_date_then_id(api, db, clock):
    user_id = login(api).json()["id"]
    subject = add_subject(api)
    late = add_mark(db, user_id, subject, 50, "2026-12-10", "Late")
    same_a = add_mark(db, user_id, subject, 60, "2026-12-05", "A")
    same_b = add_mark(db, user_id, subject, 70, "2026-12-05", "B")
    early = add_mark(db, user_id, subject, 40, "2026-11-01", "Early")
    marks = get_progress(api)["subjects"][0]["marks"]
    assert [m["id"] for m in marks] == [early.id, same_a.id, same_b.id, late.id]
    assert marks[0] == {"id": early.id, "subject_id": subject["id"], "exam_name": "Early", "taken_on": "2026-11-01", "mark": 40}


def test_hours_order_and_exclusions(api, db, clock):
    clock(WEDNESDAY)
    user_id = login(api).json()["id"]
    zero = add_subject(api, name="Zero")
    low = add_subject(api, name="Low")
    tie_a = add_subject(api, name="TieA")
    tie_b = add_subject(api, name="TieB")
    high = add_subject(api, name="High")
    add_session(db, low, user_id, MONDAY, 30)
    add_session(db, tie_a, user_id, WEDNESDAY, 60)
    add_session(db, tie_b, user_id, MONDAY, 40)
    add_session(db, tie_b, user_id, WEDNESDAY, 20)
    add_session(db, high, user_id, WEDNESDAY, 100)
    add_session(db, high, user_id, MONDAY - timedelta(days=1), 500)
    add_session(db, zero, user_id, MONDAY - timedelta(days=3), 90)
    hours = get_progress(api)["hours"]
    assert [(s["name"], s["minutes"]) for s in hours["subjects"]] == [
        ("High", 100),
        ("TieA", 60),
        ("TieB", 60),
        ("Low", 30),
        ("Zero", 0),
    ]
    assert hours["total_minutes"] == 250
    assert hours["goal_minutes"] == 180 * 7


def test_other_student_sessions_excluded(db, clock):
    clock(WEDNESDAY)
    a, b = make_client(db), make_client(db)
    a_id = login(a, "a").json()["id"]
    b_id = login(b, "b").json()["id"]
    a_subject = add_subject(a)
    b_subject = add_subject(b)
    add_session(db, a_subject, a_id, WEDNESDAY, 25)
    add_session(db, b_subject, b_id, WEDNESDAY, 400)
    add_mark(db, b_id, b_subject, 10)
    add_phone(db, b_id, WEDNESDAY, 300)
    add_phone(db, a_id, WEDNESDAY, 15)
    body_a = get_progress(a)
    assert body_a["hours"]["total_minutes"] == 25
    assert [s["id"] for s in body_a["subjects"]] == [a_subject["id"]]
    assert body_a["phone"]["this_week"] == 15
    assert body_a["study_more"] is None
    body_b = get_progress(b)
    assert body_b["hours"]["total_minutes"] == 400
    assert body_b["phone"]["this_week"] == 300
    assert body_b["study_more"]["latest_mark"] == 10


def test_goal_uses_daily_minutes(api, db, clock):
    from app.models import User

    user_id = login(api).json()["id"]
    db.get(User, user_id).daily_study_minutes = 120
    db.commit()
    assert get_progress(api)["hours"]["goal_minutes"] == 840


def test_phone_same_number_of_days(api, db, clock):
    clock(WEDNESDAY)
    user_id = login(api).json()["id"]
    last_monday = MONDAY - timedelta(days=7)
    add_phone(db, user_id, MONDAY, 60)
    add_phone(db, user_id, MONDAY, 10, "Chat")
    add_phone(db, user_id, WEDNESDAY, 30)
    add_phone(db, user_id, MONDAY - timedelta(days=1), 500)
    add_phone(db, user_id, last_monday, 20)
    add_phone(db, user_id, last_monday + timedelta(days=2), 40)
    add_phone(db, user_id, last_monday + timedelta(days=3), 900)
    add_phone(db, user_id, last_monday - timedelta(days=1), 700)
    assert get_progress(api)["phone"] == {"this_week": 100, "last_week": 60}


def test_phone_on_monday(api, db, clock):
    clock(MONDAY)
    user_id = login(api).json()["id"]
    add_phone(db, user_id, MONDAY, 5)
    add_phone(db, user_id, MONDAY - timedelta(days=7), 8)
    add_phone(db, user_id, MONDAY - timedelta(days=6), 9)
    assert get_progress(api)["phone"] == {"this_week": 5, "last_week": 8}


def test_study_more_lowest_latest_mark(api, db, clock):
    clock(WEDNESDAY)
    user_id = login(api).json()["id"]
    maths = add_subject(api, name="Maths")
    art = add_subject(api, name="Art")
    add_subject(api, name="Empty")
    add_mark(db, user_id, maths, 20, "2026-10-01")
    add_mark(db, user_id, maths, 80, "2026-11-01")
    add_mark(db, user_id, art, 55, "2026-11-01")
    add_session(db, art, user_id, WEDNESDAY, 45)
    assert get_progress(api)["study_more"] == {
        "subject_id": art["id"],
        "name": "Art",
        "latest_mark": 55,
        "week_minutes": 45,
    }


def test_study_more_latest_by_id_on_same_date(api, db, clock):
    user_id = login(api).json()["id"]
    maths = add_subject(api, name="Maths")
    art = add_subject(api, name="Art")
    add_mark(db, user_id, maths, 30, "2026-11-01")
    add_mark(db, user_id, maths, 90, "2026-11-01")
    add_mark(db, user_id, art, 60, "2026-11-01")
    assert get_progress(api)["study_more"]["subject_id"] == art["id"]


def test_study_more_tie_fewer_minutes_then_position(api, db, clock):
    clock(WEDNESDAY)
    user_id = login(api).json()["id"]
    maths = add_subject(api, name="Maths")
    art = add_subject(api, name="Art")
    add_mark(db, user_id, maths, 50)
    add_mark(db, user_id, art, 50)
    assert get_progress(api)["study_more"]["subject_id"] == maths["id"]
    add_session(db, maths, user_id, WEDNESDAY, 30)
    body = get_progress(api)["study_more"]
    assert body["subject_id"] == art["id"] and body["week_minutes"] == 0


def test_pick_study_more_unit():
    assert pick_study_more([]) is None
    rows = [Candidate(3, 2, 40, 10), Candidate(2, 1, 40, 10), Candidate(1, 1, 40, 10), Candidate(4, 0, 41, 0)]
    assert pick_study_more(rows).subject_id == 1
