import pytest

from app.models import Note
from tests.test_auth import api, login, make_client  # noqa: F401
from tests.test_subjects import HEADERS, add_subject


def add_note(api, subject, **values):
    response = api.post(f"/api/subjects/{subject['id']}/notes", json={"title": "Cells", **values}, headers=HEADERS)
    assert response.status_code == 201
    return response.json()


def patch(api, note, **body):
    return api.patch(f"/api/notes/{note['id']}", json=body, headers=HEADERS)


def test_login_required(api):
    assert api.post("/api/subjects/1/notes", json={"title": "x"}, headers=HEADERS).status_code == 401
    assert api.patch("/api/notes/1", json={}, headers=HEADERS).status_code == 401
    assert api.delete("/api/notes/1", headers=HEADERS).status_code == 401


def test_create_with_defaults(api):
    login(api)
    subject = add_subject(api)
    note = add_note(api, subject)
    assert note["kind"] == "note"
    assert note["body"] == ""
    assert note["subject_id"] == subject["id"]
    assert note["updated_at"]


@pytest.mark.parametrize("kind", ["note", "mistake", "plan"])
def test_create_each_kind(api, kind):
    login(api)
    assert add_note(api, add_subject(api), kind=kind)["kind"] == kind


def test_create_trims_title(api):
    login(api)
    assert add_note(api, add_subject(api), title="  Osmosis  ")["title"] == "Osmosis"


def test_create_validation(api):
    login(api)
    url = f"/api/subjects/{add_subject(api)['id']}/notes"
    for body in (
        {"title": "x", "body": "a" * 5001},
        {"title": "   "},
        {"title": "x" * 101},
        {"title": "x", "kind": "other"},
    ):
        assert api.post(url, json=body, headers=HEADERS).status_code == 422
    assert api.post(url, json={"title": "x", "body": "a" * 5000}, headers=HEADERS).status_code == 201


def test_patch_updates_fields_and_timestamp(api):
    login(api)
    note = add_note(api, add_subject(api), body="old")
    response = patch(api, note, kind="mistake", title=" New ", body="fresh")
    assert response.status_code == 200
    data = response.json()
    assert (data["kind"], data["title"], data["body"]) == ("mistake", "New", "fresh")
    assert data["updated_at"] > note["updated_at"]


def test_patch_ignores_null_and_rejects_invalid(api):
    login(api)
    note = add_note(api, add_subject(api), body="keep")
    assert patch(api, note, title=None, body=None, kind=None).json()["title"] == "Cells"
    assert patch(api, note, kind="other").status_code == 422
    assert patch(api, note, title="  ").status_code == 422
    assert patch(api, note, body="a" * 5001).status_code == 422


def test_delete(api, db):
    login(api)
    note = add_note(api, add_subject(api))
    assert api.delete(f"/api/notes/{note['id']}", headers=HEADERS).status_code == 204
    assert db.query(Note).count() == 0
    assert api.delete(f"/api/notes/{note['id']}", headers=HEADERS).status_code == 404


def test_subject_detail_lists_newest_updated_first(api):
    login(api)
    subject = add_subject(api)
    first = add_note(api, subject, title="First")
    add_note(api, subject, title="Second")
    patch(api, first, body="touched")
    detail = api.get(f"/api/subjects/{subject['id']}", headers=HEADERS).json()
    assert [n["title"] for n in detail["notes"]] == ["First", "Second"]


def test_students_are_isolated(db):
    a, b = make_client(db), make_client(db)
    login(a, "a")
    login(b, "b")
    subject = add_subject(a)
    note = add_note(a, subject)
    responses = [
        b.post(f"/api/subjects/{subject['id']}/notes", json={"title": "x"}, headers=HEADERS),
        patch(b, note, title="Hacked"),
        b.delete(f"/api/notes/{note['id']}", headers=HEADERS),
    ]
    for response in responses:
        assert response.status_code == 404
        assert response.json()["error"]["code"] == "NOT_FOUND"
    assert db.query(Note).count() == 1
