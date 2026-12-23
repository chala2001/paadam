import uuid
from datetime import date, timedelta

from app.models import StudySession
from tests.test_auth import api, login, make_client  # noqa: F401
from tests.test_subjects import HEADERS, add_subject
from tests.test_today import MONDAY, clock  # noqa: F401


def post(api, subject_id, client_id=None, minutes=25, **extra):
    body = {"client_id": str(client_id or uuid.uuid4()), "subject_id": subject_id, "minutes": minutes, **extra}
    return api.post("/api/sessions", json=body, headers=HEADERS)


def start(api):
    login(api)
    return add_subject(api)["id"]


def test_first_save_201_then_replay_200(api, db, clock):
    sid = start(api)
    cid = uuid.uuid4()
    first = post(api, sid, cid, 25)
    assert first.status_code == 201
    assert first.json() == {"id": first.json()["id"], "subject_id": sid, "day": "2026-12-21", "minutes": 25}
    second = post(api, sid, cid, 90, day="2026-12-20")
    assert second.status_code == 200
    assert second.json() == first.json()
    assert db.query(StudySession).count() == 1
    row = db.query(StudySession).one()
    assert (row.minutes, row.day) == (25, MONDAY)


def test_day_window(api, clock):
    sid = start(api)
    assert post(api, sid, day=str(MONDAY - timedelta(days=7))).status_code == 201
    for bad in (MONDAY - timedelta(days=8), MONDAY + timedelta(days=1)):
        response = post(api, sid, day=str(bad))
        assert response.status_code == 422
        assert response.json()["error"]["code"] == "INVALID"


def test_minutes_bounds(api, clock):
    sid = start(api)
    assert post(api, sid, minutes=0).status_code == 422
    assert post(api, sid, minutes=601).status_code == 422
    assert post(api, sid, minutes=1).status_code == 201
    assert post(api, sid, minutes=600).status_code == 201


def test_other_students_subject_is_404(db, clock):
    a, b = make_client(db), make_client(db)
    login(a, "a")
    login(b, "b")
    subject_b = add_subject(b)["id"]
    assert post(a, subject_b).status_code == 404
    assert db.query(StudySession).count() == 0


def test_same_client_id_for_two_students(db, clock):
    a, b = make_client(db), make_client(db)
    sa = start(a)
    login(b, "b")
    sb = add_subject(b)["id"]
    cid = uuid.uuid4()
    ra, rb = post(a, sa, cid, 20), post(b, sb, cid, 30)
    assert ra.status_code == 201 and rb.status_code == 201
    assert ra.json()["id"] != rb.json()["id"] and rb.json()["minutes"] == 30
    assert db.query(StudySession).count() == 2


def test_today_study_minutes_include_saved(api, clock):
    sid = start(api)
    post(api, sid, minutes=25)
    post(api, sid, minutes=35)
    post(api, sid, minutes=50, day=str(MONDAY - timedelta(days=1)))
    assert api.get("/api/today").json()["study_minutes"] == 60


def test_auth_and_header_required(api, clock):
    body = {"client_id": str(uuid.uuid4()), "subject_id": 1, "minutes": 5}
    assert api.post("/api/sessions", json=body, headers=HEADERS).status_code == 401
    login(api)
    assert api.post("/api/sessions", json=body).status_code == 403
