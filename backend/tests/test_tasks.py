from app.dates import today_colombo
from app.models import Task
from tests.test_auth import api, login, make_client  # noqa: F401
from tests.test_subjects import HEADERS, add_subject


def add_task(api, **values):
    response = api.post("/api/tasks", json={"title": "Read chapter", **values}, headers=HEADERS)
    assert response.status_code == 201
    return response.json()


def patch(api, task, **body):
    return api.patch(f"/api/tasks/{task['id']}", json=body, headers=HEADERS)


def test_login_and_header_required(api):
    assert api.post("/api/tasks", json={"title": "x"}, headers=HEADERS).status_code == 401
    assert api.patch("/api/tasks/1", json={}, headers=HEADERS).status_code == 401
    assert api.delete("/api/tasks/1", headers=HEADERS).status_code == 401
    login(api)
    assert api.post("/api/tasks", json={"title": "x"}).status_code == 403
    assert api.patch("/api/tasks/1", json={}).status_code == 403
    assert api.delete("/api/tasks/1").status_code == 403


def test_create_with_defaults(api):
    login(api)
    task = add_task(api, title="  Read  ")
    assert task["title"] == "Read"
    assert task["due_on"] == today_colombo().isoformat()
    assert task["subject_id"] is None and task["subject_name"] is None
    assert task["minutes"] is None
    assert task["done"] is False


def test_create_with_subject_and_minutes(api):
    login(api)
    subject = add_subject(api)
    task = add_task(api, subject_id=subject["id"], minutes=30, due_on="2030-01-02")
    assert task["subject_id"] == subject["id"]
    assert task["subject_name"] == subject["name"]
    assert task["minutes"] == 30
    assert task["due_on"] == "2030-01-02"


def test_create_validation(api):
    login(api)
    for body in ({"title": ""}, {"title": "   "}, {"title": "x" * 121}, {"title": "x", "minutes": 0}, {"title": "x", "minutes": 601}):
        assert api.post("/api/tasks", json=body, headers=HEADERS).status_code == 422
    assert api.post("/api/tasks", json={"title": "x", "minutes": 600}, headers=HEADERS).status_code == 201


def test_patch_fields(api):
    login(api)
    subject = add_subject(api)
    task = add_task(api)
    result = patch(api, task, title=" New ", subject_id=subject["id"], minutes=45, due_on="2031-05-06").json()
    assert result["title"] == "New"
    assert result["subject_name"] == subject["name"]
    assert result["minutes"] == 45
    assert result["due_on"] == "2031-05-06"
    kept = patch(api, task, title="Again").json()
    assert kept["subject_id"] == subject["id"] and kept["minutes"] == 45


def test_patch_validation(api):
    login(api)
    task = add_task(api)
    for body in ({"title": None}, {"title": ""}, {"due_on": None}, {"minutes": 0}, {"minutes": 601}):
        assert patch(api, task, **body).status_code == 422


def test_patch_null_clears_subject_and_minutes(api):
    login(api)
    task = add_task(api, subject_id=add_subject(api)["id"], minutes=20)
    result = patch(api, task, subject_id=None, minutes=None).json()
    assert result["subject_id"] is None
    assert result["subject_name"] is None
    assert result["minutes"] is None


def test_done_toggle_keeps_first_done_at(api, db):
    login(api)
    task = add_task(api)
    assert patch(api, task, done=True).json()["done"] is True
    first = db.query(Task).one().done_at
    assert first is not None
    assert patch(api, task, done=True).json()["done"] is True
    db.expire_all()
    assert db.query(Task).one().done_at == first
    assert patch(api, task, done=False).json()["done"] is False
    db.expire_all()
    assert db.query(Task).one().done_at is None


def test_delete(api, db):
    login(api)
    task = add_task(api)
    assert api.delete(f"/api/tasks/{task['id']}", headers=HEADERS).status_code == 204
    assert db.query(Task).count() == 0
    assert api.delete(f"/api/tasks/{task['id']}", headers=HEADERS).status_code == 404


def test_students_are_isolated(db):
    a, b = make_client(db), make_client(db)
    login(a, "a")
    login(b, "b")
    task = add_task(a)
    foreign = add_subject(a)
    own = add_task(b)
    responses = [
        patch(b, task, title="Hacked"),
        b.delete(f"/api/tasks/{task['id']}", headers=HEADERS),
        b.post("/api/tasks", json={"title": "x", "subject_id": foreign["id"]}, headers=HEADERS),
        patch(b, own, subject_id=foreign["id"]),
        a.post("/api/tasks", json={"title": "x", "subject_id": 999999}, headers=HEADERS),
    ]
    for response in responses:
        assert response.status_code == 404
        assert response.json()["error"]["code"] == "NOT_FOUND"
    assert db.query(Task).count() == 2
