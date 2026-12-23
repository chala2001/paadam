from datetime import timedelta

import pytest

from app.dates import today_colombo
from app.models import AllowedEmail, User
from tests.test_auth import HEADERS, make_client

EMAIL = "kamal@gmail.com"


@pytest.fixture
def claims():
    return {"sub": "sub-1", "email": EMAIL, "email_verified": True, "name": "Kamal Perera"}


@pytest.fixture
def api(db, claims, monkeypatch):
    monkeypatch.setattr("app.routers.auth.verify_google_token", lambda credential, client_id: dict(claims))
    return make_client(db, google_client_id="client-id")


@pytest.fixture
def paid(db):
    row = AllowedEmail(email=EMAIL)
    db.add(row)
    db.commit()
    return row


def google(api, headers=HEADERS):
    return api.post("/api/auth/google", json={"credential": "token"}, headers=headers)


def code(response):
    return response.json()["error"]["code"]


def test_first_login_creates_user(api, db, paid):
    response = google(api)
    assert response.status_code == 200
    assert response.json()["setup_done"] is False
    assert response.json()["name"] == "Kamal Perera"
    assert "session=" in response.headers["set-cookie"]
    user = db.query(User).one()
    assert user.google_sub == "sub-1" and user.allowed_email_id == paid.id


def test_cookie_works_for_me(api, paid):
    google(api)
    assert api.get("/api/me").json()["email"] == EMAIL


def test_second_login_reuses_user_and_updates_name(api, db, paid, claims):
    first = google(api).json()["id"]
    claims["name"] = "Kamal P"
    second = google(api)
    assert second.json()["id"] == first
    assert second.json()["name"] == "Kamal P"
    assert db.query(User).count() == 1


def test_name_falls_back_to_email_part(api, paid, claims):
    del claims["name"]
    assert google(api).json()["name"] == "kamal"


def test_email_with_capitals_and_spaces(api, paid, claims):
    claims["email"] = " Kamal@GMail.com "
    assert google(api).status_code == 200


def test_unpaid_email_is_403(api):
    response = google(api)
    assert response.status_code == 403
    assert code(response) == "NOT_ACTIVE"


def test_blocked_is_403(api, db, paid):
    paid.blocked = True
    db.commit()
    assert code(google(api)) == "NOT_ACTIVE"


def test_ended_is_403(api, db, paid):
    paid.expires_on = today_colombo() - timedelta(days=1)
    db.commit()
    response = google(api)
    assert response.status_code == 403
    assert code(response) == "NOT_ACTIVE"


def test_existing_user_blocked_later_is_403(api, db, paid):
    google(api)
    paid.blocked = True
    db.commit()
    assert google(api).status_code == 403


def test_email_not_verified_is_401(api, paid, claims):
    claims["email_verified"] = False
    response = google(api)
    assert response.status_code == 401
    assert code(response) == "BAD_TOKEN"


def test_verify_failure_is_401(db, paid, monkeypatch):
    from google.auth.exceptions import GoogleAuthError

    def fail(*args, **kwargs):
        raise ValueError("bad")

    monkeypatch.setattr("google.oauth2.id_token.verify_oauth2_token", fail)
    response = google(make_client(db, google_client_id="client-id"))
    assert response.status_code == 401
    assert code(response) == "BAD_TOKEN"

    def fail_auth(*args, **kwargs):
        raise GoogleAuthError("bad")

    monkeypatch.setattr("google.oauth2.id_token.verify_oauth2_token", fail_auth)
    assert google(make_client(db, google_client_id="client-id")).status_code == 401


def test_different_sub_same_email_is_403(api, paid, claims):
    google(api)
    claims["sub"] = "sub-2"
    response = google(api)
    assert response.status_code == 403
    assert code(response) == "NOT_ACTIVE"


def test_client_id_empty_is_503(db, claims, monkeypatch):
    monkeypatch.setattr("app.routers.auth.verify_google_token", lambda credential, client_id: claims)
    response = google(make_client(db))
    assert response.status_code == 503
    assert code(response) == "NOT_SET_UP"


def test_rate_limit(api, paid):
    for _ in range(20):
        assert google(api).status_code == 200
    response = google(api)
    assert response.status_code == 429
    assert code(response) == "TOO_MANY"
    other = api.post(
        "/api/auth/google",
        json={"credential": "token"},
        headers={**HEADERS, "X-Forwarded-For": "9.9.9.9, 1.1.1.1"},
    )
    assert other.status_code == 200


def test_rate_limit_counts_failures(api, claims):
    for _ in range(20):
        assert google(api).status_code == 403
    assert google(api).status_code == 429


def test_missing_header_is_403(api, paid):
    response = api.post("/api/auth/google", json={"credential": "token"})
    assert response.status_code == 403
    assert code(response) == "BAD_REQUEST_HEADER"


def test_credential_length_is_checked(api):
    assert api.post("/api/auth/google", json={"credential": ""}, headers=HEADERS).status_code == 422
    assert api.post("/api/auth/google", json={"credential": "x" * 4097}, headers=HEADERS).status_code == 422
