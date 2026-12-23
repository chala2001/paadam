from datetime import datetime, timedelta, timezone

import jwt
import pytest
from fastapi.testclient import TestClient

from app.dates import today_colombo
from app.db import get_db
from app.main import create_app
from app.models import AllowedEmail
from tests.conftest import STRONG_SECRET, make_settings

HEADERS = {"X-Requested-With": "paadam"}


def make_client(db, **values) -> TestClient:
    app = create_app(make_settings(session_secret=STRONG_SECRET, **values))
    app.dependency_overrides[get_db] = lambda: db
    return TestClient(app)


@pytest.fixture
def api(db):
    return make_client(db)


def login(api, student="a"):
    return api.post("/api/auth/test-login", json={"student": student}, headers=HEADERS)


def test_config_local_and_production(db):
    local = make_client(db, env="local").get("/api/config").json()
    assert local["test_login"] is True
    production = make_client(db, env="production").get("/api/config").json()
    assert production["test_login"] is False
    assert production["contact_text"]


def test_test_login_not_found_in_production(db):
    response = login(make_client(db, env="production"))
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "NOT_FOUND"


def test_test_login_sets_cookie_and_me_works(api):
    response = login(api)
    assert response.status_code == 200
    header = response.headers["set-cookie"].lower()
    assert "httponly" in header and "samesite=lax" in header and "path=/" in header
    assert "secure" not in header
    me = api.get("/api/me").json()
    assert me["name"] == "Test student A"
    assert me["email"] == "test.student.a@gmail.com"
    assert me["access_ends_on"] is None
    assert me["setup_done"] is False


def test_students_a_and_b_are_separate(db):
    a = make_client(db)
    b = make_client(db)
    id_a = login(a, "a").json()["id"]
    id_b = login(b, "b").json()["id"]
    assert id_a != id_b
    assert a.get("/api/me").json()["name"] == "Test student A"
    assert b.get("/api/me").json()["name"] == "Test student B"
    assert login(a, "a").json()["id"] == id_a


def test_missing_header_is_rejected(api):
    response = api.post("/api/auth/test-login", json={"student": "a"})
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "BAD_REQUEST_HEADER"
    assert api.post("/api/auth/logout").status_code == 403


def test_no_cookie_is_401(api):
    response = api.get("/api/me")
    assert response.status_code == 401
    assert response.json() == {"error": {"code": "NOT_LOGGED_IN", "message": "Please log in."}}


def test_tampered_cookie_is_401(api):
    login(api)
    token = api.cookies["session"]
    api.cookies.set("session", token[:-3] + ("abc" if not token.endswith("abc") else "xyz"))
    assert api.get("/api/me").status_code == 401


def test_wrong_secret_cookie_is_401(api):
    login(api)
    token = jwt.encode({"sub": "1", "exp": datetime.now(timezone.utc) + timedelta(days=1)}, "y" * 48, algorithm="HS256")
    api.cookies.set("session", token)
    assert api.get("/api/me").status_code == 401


def test_expired_token_is_401(api):
    user_id = login(api).json()["id"]
    token = jwt.encode(
        {"sub": str(user_id), "exp": datetime.now(timezone.utc) - timedelta(seconds=10)},
        STRONG_SECRET,
        algorithm="HS256",
    )
    api.cookies.set("session", token)
    assert api.get("/api/me").status_code == 401


def test_block_after_login_is_403(api, db):
    login(api)
    db.query(AllowedEmail).update({"blocked": True})
    db.commit()
    response = api.get("/api/me")
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "NOT_ACTIVE"
    assert login(api).status_code == 403


def test_expired_access_is_403(api, db):
    login(api)
    db.query(AllowedEmail).update({"expires_on": today_colombo() - timedelta(days=1)})
    db.commit()
    response = api.get("/api/me")
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "NOT_ACTIVE"


def test_access_ending_today_still_works(api, db):
    login(api)
    db.query(AllowedEmail).update({"expires_on": today_colombo()})
    db.commit()
    me = api.get("/api/me")
    assert me.status_code == 200
    assert me.json()["access_ends_on"] == today_colombo().isoformat()


def test_logout_clears_cookie(api):
    login(api)
    response = api.post("/api/auth/logout", headers=HEADERS)
    assert response.status_code == 204
    assert 'session=""' in response.headers["set-cookie"] or "max-age=0" in response.headers["set-cookie"].lower()
    assert api.get("/api/me").status_code == 401


def test_body_over_limit_is_413(api):
    response = api.post("/api/auth/test-login", content=b"x" * (100 * 1024 + 1), headers=HEADERS)
    assert response.status_code == 413
    assert response.json()["error"]["code"] == "TOO_LARGE"


def test_error_shapes(api):
    invalid = api.post("/api/auth/test-login", json={"student": "z"}, headers=HEADERS)
    assert invalid.status_code == 422
    assert set(invalid.json()["error"]) == {"code", "message"}
    assert invalid.json()["error"]["code"] == "INVALID"
    missing = api.get("/api/nothing")
    assert missing.status_code == 404
    assert missing.json()["error"]["code"] == "NOT_FOUND"
