from datetime import timedelta

from app.dates import today_colombo
from app.models import Mark
from tests.test_auth import api, login, make_client  # noqa: F401
from tests.test_subjects import HEADERS, add_subject


def add_mark(api, subject, **values):
    body = {"subject_id": subject["id"], "exam_name": "Term 1", "taken_on": "2026-01-10", "mark": 60, **values}
    response = api.post("/api/marks", json=body, headers=HEADERS)
    assert response.status_code == 201
    return response.json()


def patch(api, row, **body):
    return api.patch(f"/api/marks/{row['id']}", json=body, headers=HEADERS)


def test_login_and_header_required(api):
    assert api.post("/api/marks", json={}, headers=HEADERS).status_code == 401
    assert api.patch("/api/marks/1", json={}, headers=HEADERS).status_code == 401
    assert api.delete("/api/marks/1", headers=HEADERS).status_code == 401
    login(api)
    assert api.post("/api/marks", json={}).status_code == 403
    assert api.patch("/api/marks/1", json={}).status_code == 403
    assert api.delete("/api/marks/1").status_code == 403


def test_create(api):
    login(api)
    subject = add_subject(api)
    row = add_mark(api, subject, exam_name="  Mid term  ", mark=0)
    assert row["subject_id"] == subject["id"]
    assert row["exam_name"] == "Mid term"
    assert row["taken_on"] == "2026-01-10"
    assert row["mark"] == 0
    assert add_mark(api, subject, mark=100, taken_on=today_colombo().isoformat())["mark"] == 100


def test_create_validation(api):
    login(api)
    subject = add_subject(api)
    tomorrow = (today_colombo() + timedelta(days=1)).isoformat()
    for values in ({"mark": -1}, {"mark": 101}, {"exam_name": ""}, {"exam_name": "   "}, {"exam_name": "x" * 61}):
        body = {"subject_id": subject["id"], "exam_name": "T", "taken_on": "2026-01-10", "mark": 50, **values}
        assert api.post("/api/marks", json=body, headers=HEADERS).status_code == 422
    body = {"subject_id": subject["id"], "exam_name": "T", "taken_on": tomorrow, "mark": 50}
    response = api.post("/api/marks", json=body, headers=HEADERS)
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "INVALID"
    assert response.json()["error"]["message"] == "The date cannot be in the future."
    assert add_mark(api, subject, exam_name="x" * 60)["exam_name"] == "x" * 60


def test_patch_fields(api):
    login(api)
    subject = add_subject(api)
    row = add_mark(api, subject)
    assert patch(api, row, exam_name=" Final ").json()["exam_name"] == "Final"
    assert patch(api, row, taken_on="2026-02-03").json()["taken_on"] == "2026-02-03"
    result = patch(api, row, mark=88).json()
    assert result == {**row, "exam_name": "Final", "taken_on": "2026-02-03", "mark": 88}


def test_patch_move_to_other_own_subject(api):
    login(api)
    first = add_subject(api, name="Maths")
    second = add_subject(api, name="Art")
    row = add_mark(api, first)
    assert patch(api, row, subject_id=second["id"]).json()["subject_id"] == second["id"]


def test_patch_validation(api):
    login(api)
    row = add_mark(api, add_subject(api))
    tomorrow = (today_colombo() + timedelta(days=1)).isoformat()
    for body in (
        {"subject_id": None},
        {"exam_name": None},
        {"taken_on": None},
        {"mark": None},
        {"mark": -1},
        {"mark": 101},
        {"exam_name": ""},
        {"exam_name": "x" * 61},
        {"taken_on": tomorrow},
    ):
        assert patch(api, row, **body).status_code == 422
    response = patch(api, row, taken_on=tomorrow)
    assert response.json()["error"]["message"] == "The date cannot be in the future."


def test_delete(api, db):
    login(api)
    row = add_mark(api, add_subject(api))
    assert api.delete(f"/api/marks/{row['id']}", headers=HEADERS).status_code == 204
    assert db.query(Mark).count() == 0
    assert api.delete(f"/api/marks/{row['id']}", headers=HEADERS).status_code == 404


def test_deleting_subject_removes_marks(api, db):
    login(api)
    gone = add_subject(api, name="Maths")
    kept = add_subject(api, name="Art")
    add_mark(api, gone)
    add_mark(api, gone, exam_name="Term 2")
    add_mark(api, kept)
    assert api.delete(f"/api/subjects/{gone['id']}", headers=HEADERS).status_code == 204
    db.expire_all()
    assert [m.subject_id for m in db.query(Mark).all()] == [kept["id"]]


def test_students_are_isolated(db):
    a, b = make_client(db), make_client(db)
    login(a, "a")
    login(b, "b")
    foreign_subject = add_subject(a)
    row = add_mark(a, foreign_subject)
    own = add_mark(b, add_subject(b))
    body = {"subject_id": foreign_subject["id"], "exam_name": "T", "taken_on": "2026-01-10", "mark": 50}
    responses = [
        patch(b, row, mark=1),
        b.delete(f"/api/marks/{row['id']}", headers=HEADERS),
        b.post("/api/marks", json=body, headers=HEADERS),
        patch(b, own, subject_id=foreign_subject["id"]),
        a.post("/api/marks", json={**body, "subject_id": 999999}, headers=HEADERS),
    ]
    for response in responses:
        assert response.status_code == 404
        assert response.json()["error"]["code"] == "NOT_FOUND"
    assert db.query(Mark).count() == 2
    assert db.get(Mark, row["id"]).mark == 60
