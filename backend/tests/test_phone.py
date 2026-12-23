from datetime import timedelta

from app.models import PhoneLog
from tests.test_auth import api, login, make_client  # noqa: F401
from tests.test_subjects import HEADERS
from tests.test_today import MONDAY, clock  # noqa: F401

DEFAULTS = ["TikTok", "YouTube", "WhatsApp", "Games"]


def put(api, app, minutes, day=MONDAY):
    return api.put("/api/phone", json={"day": str(day), "app": app, "minutes": minutes}, headers=HEADERS)


def apps_of(body):
    return [(a["app"], a["minutes"]) for a in body["apps"]]


def test_empty_day_has_defaults(api, clock):
    login(api)
    response = api.get("/api/phone")
    assert response.status_code == 200
    body = response.json()
    assert body == {
        "day": "2026-12-21",
        "limit": 60,
        "total": 0,
        "apps": [{"app": n, "minutes": 0} for n in DEFAULTS],
    }


def test_put_sets_and_replaces_total(api, db, clock):
    login(api)
    body = put(api, "TikTok", 30).json()
    assert body["total"] == 30 and apps_of(body)[0] == ("TikTok", 30)
    body = put(api, "YouTube", 15).json()
    assert body["total"] == 45
    body = put(api, "TikTok", 5).json()
    assert body["total"] == 20 and apps_of(body)[:2] == [("TikTok", 5), ("YouTube", 15)]
    assert db.query(PhoneLog).count() == 2


def test_case_insensitive_updates_same_row(api, db, clock):
    login(api)
    put(api, "tiktok", 10)
    body = put(api, "TIKTOK", 25).json()
    assert db.query(PhoneLog).count() == 1
    assert db.query(PhoneLog).one().app == "TikTok"
    assert apps_of(body) == [("TikTok", 25), ("YouTube", 0), ("WhatsApp", 0), ("Games", 0)]
    put(api, "  Reddit ", 5)
    body = put(api, "reddit", 7).json()
    assert db.query(PhoneLog).filter(PhoneLog.app == "Reddit").one().minutes == 7
    assert apps_of(body)[-1] == ("Reddit", 7)


def test_old_lowercase_log_shows_as_default(api, db, clock):
    uid = login(api).json()["id"]
    db.add(PhoneLog(user_id=uid, day=MONDAY, app="tiktok", minutes=12))
    db.commit()
    body = api.get("/api/phone").json()
    assert apps_of(body) == [("TikTok", 12), ("YouTube", 0), ("WhatsApp", 0), ("Games", 0)]
    assert body["total"] == 12


def test_custom_app_window(api, db, clock):
    uid = login(api).json()["id"]
    db.add_all(
        [
            PhoneLog(user_id=uid, day=MONDAY - timedelta(days=10), app="Reddit", minutes=20),
            PhoneLog(user_id=uid, day=MONDAY - timedelta(days=31), app="Chess", minutes=20),
            PhoneLog(user_id=uid, day=MONDAY - timedelta(days=29), app="Edge", minutes=20),
        ]
    )
    db.commit()
    body = api.get("/api/phone").json()
    assert apps_of(body) == [(n, 0) for n in DEFAULTS] + [("Edge", 0), ("Reddit", 0)]
    assert body["total"] == 0


def test_custom_ordering_ignores_case(api, clock):
    login(api)
    for name in ("zebra", "Apple", "mango"):
        put(api, name, 1)
    body = api.get("/api/phone").json()
    assert [a["app"] for a in body["apps"]][4:] == ["Apple", "mango", "zebra"]


def test_invalid_minutes_and_app(api, clock):
    login(api)
    for app, minutes in (("TikTok", 1441), ("TikTok", -1), ("", 5), ("   ", 5), ("x" * 31, 5)):
        response = put(api, app, minutes)
        assert response.status_code == 422
        assert response.json()["error"]["code"] == "INVALID"
    assert put(api, "TikTok", 1440).status_code == 200
    assert put(api, "TikTok", 0).status_code == 200


def test_day_window(api, clock):
    login(api)
    assert put(api, "TikTok", 5, MONDAY - timedelta(days=7)).status_code == 200
    for bad in (MONDAY - timedelta(days=8), MONDAY + timedelta(days=1)):
        response = put(api, "TikTok", 5, bad)
        assert response.status_code == 422
        assert response.json()["error"]["code"] == "INVALID"


def test_get_other_day(api, clock):
    login(api)
    earlier = MONDAY - timedelta(days=3)
    put(api, "Chess", 40, earlier)
    put(api, "TikTok", 10)
    body = api.get(f"/api/phone?day={earlier}").json()
    assert body["day"] == str(earlier) and body["total"] == 40
    assert apps_of(body)[-1] == ("Chess", 40)
    today = api.get("/api/phone").json()
    assert today["total"] == 10 and apps_of(today)[-1] == ("Chess", 0)


def test_students_are_separate(db, clock):
    a, b = make_client(db), make_client(db)
    login(a, "a")
    login(b, "b")
    put(b, "Secret", 99)
    put(b, "TikTok", 50)
    body = a.get("/api/phone").json()
    assert apps_of(body) == [(n, 0) for n in DEFAULTS] and body["total"] == 0
    put(a, "TikTok", 5)
    assert b.get("/api/phone").json()["total"] == 149
    assert db.query(PhoneLog).count() == 3


def test_today_reflects_total(api, clock):
    login(api)
    put(api, "TikTok", 30)
    put(api, "Reddit", 12)
    assert api.get("/api/today").json()["phone_minutes"] == 42


def test_login_and_header_required(api, clock):
    assert api.get("/api/phone").status_code == 401
    assert put(api, "TikTok", 5).status_code == 401
    login(api)
    response = api.put("/api/phone", json={"day": str(MONDAY), "app": "TikTok", "minutes": 5})
    assert response.status_code == 403
