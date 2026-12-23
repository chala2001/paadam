from datetime import date, timedelta

import pytest

from app.models import Unit
from app.services.revision import mark_revised, set_status
from tests.test_auth import api, login, make_client  # noqa: F401
from tests.test_subjects import HEADERS, add_subject

TODAY = date(2026, 12, 23)


@pytest.fixture(autouse=True)
def fixed_today(monkeypatch):
    monkeypatch.setattr("app.routers.units.today_colombo", lambda: TODAY)


def add_unit(api, subject, name="Cells"):
    response = api.post(f"/api/subjects/{subject['id']}/units", json={"name": name}, headers=HEADERS)
    assert response.status_code == 201
    return response.json()


def patch(api, unit, **body):
    return api.patch(f"/api/units/{unit['id']}", json=body, headers=HEADERS)


def revised(api, unit):
    return api.post(f"/api/units/{unit['id']}/revised", headers=HEADERS)


def make_unit(status="todo", step=0, next_on=None):
    return Unit(status=status, revise_step=step, next_revise_on=next_on)


def test_login_required(api):
    assert api.post("/api/subjects/1/units", json={"name": "x"}, headers=HEADERS).status_code == 401
    assert api.patch("/api/units/1", json={}, headers=HEADERS).status_code == 401
    assert api.delete("/api/units/1", headers=HEADERS).status_code == 401
    assert api.post("/api/units/1/revised", headers=HEADERS).status_code == 401


def test_create_positions_and_defaults(api):
    login(api)
    subject = add_subject(api)
    first = api.post(f"/api/subjects/{subject['id']}/units", json={"name": "  Cells  "}, headers=HEADERS)
    assert first.json() == {
        "id": first.json()["id"],
        "subject_id": subject["id"],
        "name": "Cells",
        "status": "todo",
        "revise_step": 0,
        "next_revise_on": None,
        "position": 0,
    }
    assert add_unit(api, subject, "Energy")["position"] == 1


def test_create_validation(api):
    login(api)
    subject = add_subject(api)
    url = f"/api/subjects/{subject['id']}/units"
    assert api.post(url, json={"name": "   "}, headers=HEADERS).status_code == 422
    assert api.post(url, json={"name": "x" * 121}, headers=HEADERS).status_code == 422


def test_rename_position_and_null_ignored(api):
    login(api)
    unit = add_unit(api, add_subject(api))
    renamed = patch(api, unit, name="  Tissues ", position=5, status=None)
    assert renamed.status_code == 200
    assert renamed.json()["name"] == "Tissues"
    assert renamed.json()["position"] == 5
    assert renamed.json()["status"] == "todo"
    assert patch(api, unit, name=None).json()["name"] == "Tissues"
    assert patch(api, unit, name="  ").status_code == 422
    assert patch(api, unit, position=1001).status_code == 422
    assert patch(api, unit, status="bogus").status_code == 422


def test_delete(api, db):
    login(api)
    unit = add_unit(api, add_subject(api))
    assert api.delete(f"/api/units/{unit['id']}", headers=HEADERS).status_code == 204
    assert db.query(Unit).count() == 0
    assert api.delete(f"/api/units/{unit['id']}", headers=HEADERS).status_code == 404


def test_set_revise_then_revise_through_steps(api):
    login(api)
    unit = add_unit(api, add_subject(api))
    body = patch(api, unit, status="revise").json()
    assert (body["status"], body["revise_step"], body["next_revise_on"]) == ("revise", 1, str(TODAY + timedelta(days=1)))
    body = revised(api, unit).json()
    assert (body["status"], body["revise_step"], body["next_revise_on"]) == ("revise", 2, str(TODAY + timedelta(days=7)))
    body = revised(api, unit).json()
    assert (body["status"], body["revise_step"], body["next_revise_on"]) == ("revise", 3, str(TODAY + timedelta(days=30)))
    body = revised(api, unit).json()
    assert (body["status"], body["revise_step"], body["next_revise_on"]) == ("done", 0, None)
    assert revised(api, unit).status_code == 409


def test_revised_sets_last_revised_on(api, db):
    login(api)
    subject = add_subject(api)
    unit = add_unit(api, subject)
    other = add_unit(api, subject, name="Genetics")
    patch(api, unit, status="revise")
    assert revised(api, unit).status_code == 200
    db.expire_all()
    assert db.get(Unit, unit["id"]).last_revised_on == TODAY
    assert db.get(Unit, other["id"]).last_revised_on is None


@pytest.mark.parametrize("status", ["todo", "learning", "done"])
def test_other_status_resets_revision(api, status):
    login(api)
    unit = add_unit(api, add_subject(api))
    patch(api, unit, status="revise")
    body = patch(api, unit, status=status).json()
    assert (body["status"], body["revise_step"], body["next_revise_on"]) == (status, 0, None)


def test_same_status_unchanged(api):
    login(api)
    unit = add_unit(api, add_subject(api))
    patch(api, unit, status="revise")
    revised(api, unit)
    body = patch(api, unit, status="revise").json()
    assert (body["revise_step"], body["next_revise_on"]) == (2, str(TODAY + timedelta(days=7)))


@pytest.mark.parametrize("status", ["todo", "learning", "done"])
def test_revised_not_revising(api, status):
    login(api)
    unit = add_unit(api, add_subject(api))
    patch(api, unit, status=status)
    response = revised(api, unit)
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "NOT_REVISING"


def test_subject_units_done_updates(api):
    login(api)
    subject = add_subject(api)
    unit = add_unit(api, subject)
    add_unit(api, subject, "Other")
    assert api.get(f"/api/subjects/{subject['id']}").json()["subject"]["units_done"] == 0
    patch(api, unit, status="done")
    detail = api.get(f"/api/subjects/{subject['id']}").json()
    assert detail["subject"]["units_done"] == 1
    assert detail["subject"]["units_total"] == 2


def test_students_are_isolated(db):
    a, b = make_client(db), make_client(db)
    login(a, "a")
    login(b, "b")
    subject = add_subject(a)
    unit = add_unit(a, subject)
    responses = [
        b.post(f"/api/subjects/{subject['id']}/units", json={"name": "x"}, headers=HEADERS),
        patch(b, unit, name="Hacked"),
        b.delete(f"/api/units/{unit['id']}", headers=HEADERS),
        revised(b, unit),
    ]
    for response in responses:
        assert response.status_code == 404
        assert response.json()["error"]["code"] == "NOT_FOUND"
    assert db.query(Unit).count() == 1
    assert db.query(Unit).one().name == "Cells"


def test_set_status_to_revise():
    unit = make_unit("learning")
    set_status(unit, "revise", TODAY)
    assert (unit.status, unit.revise_step, unit.next_revise_on) == ("revise", 1, date(2026, 12, 24))


def test_set_status_from_revise_resets():
    unit = make_unit("revise", 2, TODAY)
    set_status(unit, "learning", TODAY)
    assert (unit.status, unit.revise_step, unit.next_revise_on) == ("learning", 0, None)


def test_set_status_same_is_noop():
    unit = make_unit("revise", 2, date(2027, 1, 1))
    set_status(unit, "revise", TODAY)
    assert (unit.revise_step, unit.next_revise_on) == (2, date(2027, 1, 1))


def test_mark_revised_steps():
    unit = make_unit("revise", 1, TODAY)
    mark_revised(unit, TODAY)
    assert (unit.revise_step, unit.next_revise_on) == (2, date(2026, 12, 30))
    mark_revised(unit, TODAY)
    assert (unit.revise_step, unit.next_revise_on) == (3, date(2027, 1, 22))
    mark_revised(unit, TODAY)
    assert (unit.status, unit.revise_step, unit.next_revise_on) == ("done", 0, None)
