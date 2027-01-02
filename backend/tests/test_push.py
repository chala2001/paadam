import json
from datetime import date, datetime, timedelta, timezone
from types import SimpleNamespace
from uuid import uuid4

import pytest
from pydantic import ValidationError
from pywebpush import WebPushException
from sqlalchemy import func, select

from app.models import (
    AllowedEmail,
    PushSent,
    PushSubscription,
    SlotCheck,
    StudySession,
    Subject,
    Task,
    Unit,
    User,
)
from tests.conftest import make_settings
from tests.test_auth import login, make_client
from tests.test_subjects import HEADERS
from tests.test_today import MONDAY, add_slot, clock  # noqa: F401

CRON_SECRET = "c" * 40
PUSH = {"vapid_public_key": "public-key", "vapid_private_key": "private-key", "vapid_subject": "mailto:a@example.com"}


@pytest.fixture
def pushed(monkeypatch):
    calls = []
    failures = {}

    def fake(subscription_info, data, **options):
        endpoint = subscription_info["endpoint"]
        if endpoint in failures:
            raise failures[endpoint]
        calls.append(SimpleNamespace(endpoint=endpoint, payload=json.loads(data), **options))

    monkeypatch.setattr("app.services.push.webpush", fake)
    return SimpleNamespace(calls=calls, failures=failures)


def client(db, **values):
    return make_client(db, **{**PUSH, "cron_secret": CRON_SECRET, **values})


def endpoint(name):
    return f"https://push.example.com/{name}"


def subscribe(api, name="one", p256dh="key"):
    body = {"endpoint": endpoint(name), "keys": {"p256dh": p256dh, "auth": "auth"}}
    return api.post("/api/push/subscriptions", json=body, headers=HEADERS)


def unsubscribe(api, name="one"):
    return api.post("/api/push/unsubscribe", json={"endpoint": endpoint(name)}, headers=HEADERS)


def run(api, secret=CRON_SECRET):
    return api.post("/api/push/run", headers={**HEADERS, "X-Cron-Secret": secret})


def student(db, letter="a", device=True, **values):
    api = client(db, **values)
    user_id = login(api, letter).json()["id"]
    db.get(User, user_id).setup_done = True
    db.commit()
    if device:
        assert subscribe(api, f"device-{letter}").status_code == 204
    return api, user_id


def subject_for(db, user_id, name="Maths"):
    subject = Subject(user_id=user_id, name=name)
    db.add(subject)
    db.commit()
    return subject.id


def subscriptions(db):
    db.expire_all()
    return db.scalars(select(PushSubscription).order_by(PushSubscription.id)).all()


def test_subscribe_upserts_by_endpoint(db):
    a, a_id = student(db, device=False)
    b, b_id = student(db, "b", device=False)
    assert subscribe(a).status_code == 204
    assert subscribe(a, p256dh="new").status_code == 204
    assert [(s.user_id, s.p256dh) for s in subscriptions(db)] == [(a_id, "new")]
    assert subscribe(b).status_code == 204
    assert [s.user_id for s in subscriptions(db)] == [b_id]


def test_device_cap_drops_the_oldest(db):
    a, _ = student(db, device=False)
    b, b_id = student(db, "b")
    for n in range(6):
        assert subscribe(a, f"a{n}").status_code == 204
    rows = subscriptions(db)
    assert [s.endpoint for s in rows if s.user_id != b_id] == [endpoint(f"a{n}") for n in range(1, 6)]
    assert [s.endpoint for s in rows if s.user_id == b_id] == [endpoint("device-b")]


def test_subscribe_needs_login_header_and_valid_body(db):
    api = client(db)
    assert subscribe(api).status_code == 401
    login(api)
    assert api.post("/api/push/subscriptions", json={}).status_code == 403
    keys = {"p256dh": "k", "auth": "a"}
    bad_endpoints = (
        "http://push.example.com/x",
        "https://push.example.com/" + "x" * 1000,
        "https://localhost/x",
        "https://127.0.0.1/x",
        "https://[::1]/x",
        "https://db.internal/x",
        "https://127.0.0.1\\@push.example.com/x",
        "https://push.example.com@10.0.0.1/x",
        "https://push.example.com:8443/x",
    )
    for bad in bad_endpoints:
        response = api.post("/api/push/subscriptions", json={"endpoint": bad, "keys": keys}, headers=HEADERS)
        assert response.status_code == 422


def test_unsubscribe_only_deletes_my_own_row(db):
    a, _ = student(db)
    b, _ = student(db, "b")
    assert unsubscribe(a, "device-b").status_code == 204
    assert len(subscriptions(db)) == 2
    assert unsubscribe(a, "device-a").status_code == 204
    assert [s.endpoint for s in subscriptions(db)] == [endpoint("device-b")]
    assert unsubscribe(a, "missing").status_code == 204


def test_send_test_statuses(db, pushed):
    off = make_client(db)
    login(off)
    response = off.post("/api/push/test", headers=HEADERS)
    assert response.status_code == 503 and response.json()["error"]["code"] == "PUSH_OFF"

    api = client(db)
    login(api)
    response = api.post("/api/push/test", headers=HEADERS)
    assert response.status_code == 409 and response.json()["error"]["code"] == "NO_DEVICE"

    subscribe(api, "one")
    subscribe(api, "two")
    student(db, "b")
    response = api.post("/api/push/test", headers=HEADERS)
    assert response.json() == {"sent": 2}
    assert [c.endpoint for c in pushed.calls] == [endpoint("one"), endpoint("two")]
    call = pushed.calls[0]
    assert call.payload == {"title": "Paadam", "body": "Reminders are on.", "url": "/", "tag": "test-0"}
    assert call.vapid_claims == {"sub": PUSH["vapid_subject"]} and call.ttl == 3600


def test_send_test_is_rate_limited(db, pushed):
    api, _ = student(db)
    codes = [api.post("/api/push/test", headers=HEADERS).status_code for _ in range(6)]
    assert codes == [200] * 5 + [429]


def test_run_needs_the_cron_secret(db):
    assert run(make_client(db)).status_code == 404
    api = client(db)
    assert run(api, "wrong").status_code == 403
    assert api.post("/api/push/run", headers=HEADERS).status_code == 403
    assert run(api).json() == {"sent": 0}


def test_short_cron_secret_is_rejected_in_production():
    values = {"env": "production", "session_secret": "x" * 48}
    with pytest.raises(ValidationError):
        make_settings(cron_secret="short", **values)
    assert make_settings(**values).cron_secret == ""


@pytest.mark.parametrize(
    "hour, minute, sends",
    [(15, 49, False), (15, 50, True), (15, 55, True), (16, 0, True), (16, 1, False)],
)
def test_slot_window(db, clock, pushed, hour, minute, sends):
    api, user_id = student(db)
    slot = add_slot(db, user_id, subject_for(db, user_id), start="16:00", end="17:00")
    clock(hour=hour, minute=minute)
    assert run(api).json() == {"sent": int(sends)}
    if sends:
        call = pushed.calls[0]
        assert call.payload == {"title": "Maths", "body": "Starts at 4:00 pm", "url": "/", "tag": f"slot-{slot.id}"}
        assert call.ttl == 900


def test_slot_skips_checked_other_days_and_off_setting(db, clock, pushed):
    api, user_id = student(db)
    sid = subject_for(db, user_id)
    checked = add_slot(db, user_id, sid, start="16:00", end="17:00")
    add_slot(db, user_id, sid, weekday=1, start="16:00", end="17:00")
    db.add(SlotCheck(user_id=user_id, slot_id=checked.id, day=MONDAY))
    db.commit()
    clock(hour=15, minute=55)
    assert run(api).json() == {"sent": 0}
    add_slot(db, user_id, None, start="15:58", end="16:00", kind="break", title="Tea")
    api.patch("/api/me", json={"push_slots": False}, headers=HEADERS)
    assert run(api).json() == {"sent": 0}
    api.patch("/api/me", json={"push_slots": True}, headers=HEADERS)
    assert run(api).json() == {"sent": 1}
    assert pushed.calls[0].payload["title"] == "Tea"


def test_running_twice_sends_once(db, clock, pushed):
    api, user_id = student(db)
    add_slot(db, user_id, subject_for(db, user_id), start="16:00", end="17:00")
    clock(hour=15, minute=50)
    assert run(api).json() == {"sent": 1}
    clock(hour=15, minute=55)
    assert run(api).json() == {"sent": 0}
    assert len(pushed.calls) == 1


def add_due(db, user_id, tasks, units):
    sid = subject_for(db, user_id)
    for n in range(tasks):
        db.add(Task(user_id=user_id, title=f"Task {n}", due_on=MONDAY - timedelta(days=n)))
    for n in range(units):
        db.add(Unit(user_id=user_id, subject_id=sid, name=f"Unit {n}", status="revise", next_revise_on=MONDAY))
    db.commit()


@pytest.mark.parametrize(
    "hour, minute, sends", [(6, 59, False), (7, 0, True), (9, 59, True), (10, 0, False)]
)
def test_morning_window(db, clock, pushed, hour, minute, sends):
    api, user_id = student(db)
    add_due(db, user_id, 2, 3)
    clock(hour=hour, minute=minute)
    assert run(api).json() == {"sent": int(sends)}
    assert run(api).json() == {"sent": 0}
    if sends:
        assert pushed.calls[0].payload["body"] == "2 tasks and 3 units to revise today."


@pytest.mark.parametrize(
    "tasks, units, body",
    [
        (1, 1, "1 task and 1 unit to revise today."),
        (1, 0, "1 task to do today."),
        (0, 2, "2 units to revise today."),
        (0, 0, None),
    ],
)
def test_morning_wording(db, clock, pushed, tasks, units, body):
    api, user_id = student(db)
    add_due(db, user_id, tasks, units)
    db.add(Task(user_id=user_id, title="Later", due_on=MONDAY + timedelta(days=1)))
    db.commit()
    clock(hour=8)
    assert run(api).json() == {"sent": int(body is not None)}
    assert [c.payload["body"] for c in pushed.calls] == ([body] if body else [])


@pytest.mark.parametrize(
    "hour, minute, sends", [(19, 59, False), (20, 0, True), (21, 59, True), (22, 0, False)]
)
def test_evening_window(db, clock, pushed, hour, minute, sends):
    api, _ = student(db)
    clock(hour=hour, minute=minute)
    assert run(api).json() == {"sent": int(sends)}
    assert run(api).json() == {"sent": 0}
    if sends:
        assert pushed.calls[0].payload["body"] == "Nothing logged today. A short session still counts."


@pytest.mark.parametrize("logged", ["slot", "session", "task"])
def test_evening_skips_when_something_is_logged(db, clock, pushed, logged):
    api, user_id = student(db)
    sid = subject_for(db, user_id)
    if logged == "slot":
        slot = add_slot(db, user_id, sid)
        db.add(SlotCheck(user_id=user_id, slot_id=slot.id, day=MONDAY))
    elif logged == "session":
        db.add(StudySession(user_id=user_id, subject_id=sid, client_id=uuid4(), day=MONDAY, minutes=5))
    else:
        done_at = datetime(2026, 12, 21, 6, 0, tzinfo=timezone.utc)
        db.add(Task(user_id=user_id, title="Done", due_on=MONDAY, done_at=done_at))
    db.commit()
    clock(hour=20)
    assert run(api).json() == {"sent": 0}


def test_gone_subscription_is_deleted(db, clock, pushed):
    api, _ = student(db)
    subscribe(api, "gone")
    subscribe(api, "missing")
    subscribe(api, "broken")
    subscribe(api, "odd")
    for name, status in (("gone", 410), ("missing", 404), ("broken", 500)):
        pushed.failures[endpoint(name)] = WebPushException("no", response=SimpleNamespace(status_code=status))
    pushed.failures[endpoint("odd")] = ValueError("bad key")
    clock(hour=20)
    assert run(api).json() == {"sent": 1}
    assert [s.endpoint for s in subscriptions(db)] == [endpoint(n) for n in ("device-a", "broken", "odd")]


@pytest.mark.parametrize("change", [{"blocked": True}, {"expires_on": date(2026, 12, 20)}])
def test_inactive_students_get_nothing(db, clock, pushed, change):
    api, _ = student(db)
    db.query(AllowedEmail).update(change)
    db.commit()
    clock(hour=20)
    assert run(api).json() == {"sent": 0} and pushed.calls == []


def test_setup_not_done_gets_nothing(db, clock, pushed):
    api, user_id = student(db)
    db.get(User, user_id).setup_done = False
    db.commit()
    clock(hour=20)
    assert run(api).json() == {"sent": 0}


def test_old_sent_rows_are_deleted(db, clock):
    api, user_id = student(db)
    for age in (14, 15):
        db.add(PushSent(user_id=user_id, kind="morning", ref=0, day=MONDAY - timedelta(days=age)))
    db.commit()
    run(api)
    assert db.scalars(select(PushSent.day)).all() == [MONDAY - timedelta(days=14)]


def put_phone(api, minutes, app="TikTok", day=MONDAY):
    response = api.put("/api/phone", json={"day": str(day), "app": app, "minutes": minutes}, headers=HEADERS)
    assert response.status_code == 200
    return response.json()


def test_phone_push_fires_once_when_crossing(db, clock, pushed):
    api, _ = student(db)
    assert put_phone(api, 60)["total"] == 60
    assert pushed.calls == []
    assert put_phone(api, 5, "YouTube")["total"] == 65
    assert pushed.calls[0].payload == {
        "title": "Phone limit passed",
        "body": "You are 5 min over today's limit.",
        "url": "/focus",
        "tag": "phone-0",
    }
    put_phone(api, 20, "YouTube")
    put_phone(api, 0, "TikTok")
    put_phone(api, 90, "TikTok")
    assert len(pushed.calls) == 1


def test_phone_push_ignores_past_days_and_off_setting(db, clock, pushed):
    api, _ = student(db)
    put_phone(api, 100, day=MONDAY - timedelta(days=1))
    api.patch("/api/me", json={"push_phone": False}, headers=HEADERS)
    put_phone(api, 100)
    assert pushed.calls == []
    assert db.scalar(select(func.count()).select_from(PushSent)) == 0


def test_phone_save_survives_a_send_failure(db, clock, pushed, monkeypatch):
    api, _ = student(db)

    def boom(*args):
        raise RuntimeError("down")

    monkeypatch.setattr("app.services.push.send_to_user", boom)
    assert put_phone(api, 100)["total"] == 100


def test_config_push_key(db):
    assert client(db).get("/api/config").json()["push_key"] == "public-key"
    assert client(db, vapid_subject="").get("/api/config").json()["push_key"] == ""


def test_me_push_fields(db):
    a, _ = student(db, device=False)
    b, _ = student(db, "b", device=False)
    names = ("push_slots", "push_morning", "push_evening", "push_phone")
    assert all(a.get("/api/me").json()[n] is True for n in names)
    body = a.patch("/api/me", json={"push_evening": False}, headers=HEADERS).json()
    assert [body[n] for n in names] == [True, True, False, True]
    assert a.patch("/api/me", json={"push_slots": None}, headers=HEADERS).status_code == 422
    assert all(b.get("/api/me").json()[n] is True for n in names)
