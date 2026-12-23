import uuid
from datetime import date, timedelta

from app.dates import today_colombo, week_start
from app.models import Mark, Note, StudySession, Subject, Unit
from app.presets import STUDY_TIPS
from tests.test_auth import api, login, make_client  # noqa: F401

HEADERS = {"X-Requested-With": "paadam"}


def add_subject(api, **values):
    response = api.post("/api/subjects", json={"name": "Science", "tips_key": "science", **values}, headers=HEADERS)
    assert response.status_code == 201
    return response.json()


def add_units(db, subject, user_id, statuses):
    for index, status in enumerate(statuses):
        db.add(Unit(user_id=user_id, subject_id=subject["id"], name=f"Unit {index}", status=status, position=index))
    db.commit()


def add_session(db, subject, user_id, day, minutes):
    db.add(StudySession(user_id=user_id, subject_id=subject["id"], client_id=uuid.uuid4(), day=day, minutes=minutes))
    db.commit()


def test_login_required(api):
    assert api.get("/api/subjects").status_code == 401
    assert api.get("/api/subjects/1").status_code == 401
    assert api.post("/api/subjects", json={"name": "x"}, headers=HEADERS).status_code == 401
    assert api.patch("/api/subjects/1", json={}, headers=HEADERS).status_code == 401
    assert api.delete("/api/subjects/1", headers=HEADERS).status_code == 401


def test_create_defaults_and_positions(api):
    login(api)
    first = api.post("/api/subjects", json={"name": "  Maths  "}, headers=HEADERS)
    assert first.status_code == 201
    assert first.json() == {
        "id": first.json()["id"],
        "name": "Maths",
        "tips_key": "general",
        "target_grade": "A",
        "target_mark": 75,
        "position": 0,
        "units_total": 0,
        "units_done": 0,
    }
    second = api.post("/api/subjects", json={"name": "Art", "tips_key": "nope", "target_grade": "B", "target_mark": 60}, headers=HEADERS)
    assert second.json()["position"] == 1
    assert second.json()["tips_key"] == "general"
    assert second.json()["target_grade"] == "B"


def test_list_with_counts(api, db):
    user_id = login(api).json()["id"]
    science = add_subject(api)
    art = add_subject(api, name="Art")
    add_subject(api, name="Empty")
    add_units(db, science, user_id, ["done", "todo", "done", "revise"])
    add_units(db, art, user_id, ["learning"])
    data = api.get("/api/subjects").json()
    assert [(s["name"], s["units_total"], s["units_done"]) for s in data] == [
        ("Science", 4, 2),
        ("Art", 1, 0),
        ("Empty", 0, 0),
    ]


def test_duplicate_name_ignores_case(api):
    login(api)
    add_subject(api)
    for name in ("science", " SCIENCE "):
        response = api.post("/api/subjects", json={"name": name}, headers=HEADERS)
        assert response.status_code == 409
        assert response.json()["error"]["code"] == "DUPLICATE_NAME"
    assert len(api.get("/api/subjects").json()) == 1


def test_same_name_for_other_student_is_fine(db):
    a, b = make_client(db), make_client(db)
    login(a, "a")
    login(b, "b")
    add_subject(a)
    add_subject(b)


def test_invalid_inputs(api):
    login(api)
    bad = [
        {"name": ""},
        {"name": "   "},
        {"name": "x" * 61},
        {"name": "Ok", "target_grade": ""},
        {"name": "Ok", "target_grade": "x" * 11},
        {"name": "Ok", "target_mark": -1},
        {"name": "Ok", "target_mark": 101},
        {},
    ]
    for payload in bad:
        response = api.post("/api/subjects", json=payload, headers=HEADERS)
        assert response.status_code == 422, payload
        assert response.json()["error"]["code"] == "INVALID"
    subject = add_subject(api)
    for payload in ({"name": ""}, {"target_mark": 101}, {"position": -1}, {"target_grade": "x" * 11}):
        assert api.patch(f"/api/subjects/{subject['id']}", json=payload, headers=HEADERS).status_code == 422


def test_patch(api, db):
    user_id = login(api).json()["id"]
    subject = add_subject(api)
    add_subject(api, name="Art")
    add_units(db, subject, user_id, ["done", "todo"])
    response = api.patch(
        f"/api/subjects/{subject['id']}",
        json={"name": " Biology ", "tips_key": "unknown", "target_grade": "B", "target_mark": 50, "position": 5},
        headers=HEADERS,
    )
    assert response.status_code == 200
    assert response.json() == {
        **subject,
        "name": "Biology",
        "tips_key": "general",
        "target_grade": "B",
        "target_mark": 50,
        "position": 5,
        "units_total": 2,
        "units_done": 1,
    }
    same = api.patch(f"/api/subjects/{subject['id']}", json={"name": "BIOLOGY"}, headers=HEADERS)
    assert same.status_code == 200
    clash = api.patch(f"/api/subjects/{subject['id']}", json={"name": "art"}, headers=HEADERS)
    assert clash.status_code == 409
    assert clash.json()["error"]["code"] == "DUPLICATE_NAME"


def test_delete_cascades(api, db):
    user_id = login(api).json()["id"]
    subject = add_subject(api)
    other = add_subject(api, name="Art")
    add_units(db, subject, user_id, ["todo"])
    add_units(db, other, user_id, ["todo"])
    db.add(Note(user_id=user_id, subject_id=subject["id"], title="n"))
    db.add(Mark(user_id=user_id, subject_id=subject["id"], exam_name="t", taken_on=today_colombo(), mark=50))
    db.commit()
    add_session(db, subject, user_id, today_colombo(), 30)
    assert api.delete(f"/api/subjects/{subject['id']}", headers=HEADERS).status_code == 204
    db.expire_all()
    assert db.query(Subject).filter_by(id=subject["id"]).count() == 0
    for model in (Unit, Note, Mark, StudySession):
        assert db.query(model).filter_by(subject_id=subject["id"]).count() == 0
    assert db.query(Unit).filter_by(subject_id=other["id"]).count() == 1
    assert api.get(f"/api/subjects/{subject['id']}").status_code == 404


def test_detail_tips_and_lists(api, db):
    user_id = login(api).json()["id"]
    science = add_subject(api)
    add_units(db, science, user_id, ["todo", "done"])
    db.add(Note(user_id=user_id, subject_id=science["id"], title="Old", updated_at=today_colombo() - timedelta(days=3)))
    db.add(Note(user_id=user_id, subject_id=science["id"], title="New"))
    db.commit()
    data = api.get(f"/api/subjects/{science['id']}").json()
    assert data["subject"]["units_total"] == 2 and data["subject"]["units_done"] == 1
    assert [u["name"] for u in data["units"]] == ["Unit 0", "Unit 1"]
    assert [n["title"] for n in data["notes"]] == ["New", "Old"]
    assert data["notes"][0]["kind"] == "note"
    assert data["tips"] == STUDY_TIPS["science"]
    assert data["last_mark"] is None
    assert data["week_minutes"] == 0


def test_detail_tips_fall_back_to_general(api, db):
    login(api)
    subject = add_subject(api, tips_key="general")
    row = db.get(Subject, subject["id"])
    row.tips_key = "gone"
    db.commit()
    assert api.get(f"/api/subjects/{subject['id']}").json()["tips"] == STUDY_TIPS["general"]


def test_last_mark_is_latest_taken_on(api, db):
    user_id = login(api).json()["id"]
    subject = add_subject(api)
    today = today_colombo()
    for name, days, mark in (("late", 0, 80), ("early", 10, 40), ("mid", 5, 60)):
        db.add(Mark(user_id=user_id, subject_id=subject["id"], exam_name=name, taken_on=today - timedelta(days=days), mark=mark))
    db.commit()
    assert api.get(f"/api/subjects/{subject['id']}").json()["last_mark"] == 80


def test_week_minutes_counts_only_this_week(api, db):
    user_id = login(api).json()["id"]
    subject = add_subject(api)
    other = add_subject(api, name="Art")
    monday = week_start(today_colombo())
    add_session(db, subject, user_id, monday, 20)
    add_session(db, subject, user_id, today_colombo(), 30)
    add_session(db, subject, user_id, monday - timedelta(days=1), 100)
    add_session(db, other, user_id, today_colombo(), 500)
    assert api.get(f"/api/subjects/{subject['id']}").json()["week_minutes"] == 50


def test_week_start_is_monday():
    assert week_start(date(2026, 12, 23)) == date(2026, 12, 21)
    assert week_start(date(2026, 12, 21)) == date(2026, 12, 21)
    assert week_start(date(2026, 12, 27)) == date(2026, 12, 21)


def test_students_are_isolated(db):
    a, b = make_client(db), make_client(db)
    login(a, "a")
    login(b, "b")
    secret = add_subject(a)
    add_subject(b, name="Mine")
    for response in (
        b.get(f"/api/subjects/{secret['id']}"),
        b.patch(f"/api/subjects/{secret['id']}", json={"name": "Hacked"}, headers=HEADERS),
        b.delete(f"/api/subjects/{secret['id']}", headers=HEADERS),
    ):
        assert response.status_code == 404
        assert response.json()["error"]["code"] == "NOT_FOUND"
    assert [s["name"] for s in b.get("/api/subjects").json()] == ["Mine"]
    assert a.get(f"/api/subjects/{secret['id']}").json()["subject"]["name"] == "Science"
