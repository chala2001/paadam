import uuid
from datetime import date, datetime, time, timedelta, timezone

import pytest

from app.dates import COLOMBO
from app.models import PhoneLog, SlotCheck, StudySession, Task, TimetableSlot, Unit, User
from app.services.today import pick_now
from tests.test_auth import api, login, make_client  # noqa: F401
from tests.test_subjects import HEADERS, add_subject

MONDAY = date(2026, 12, 21)


@pytest.fixture
def clock(monkeypatch):
    state = {"now": datetime(2026, 12, 21, 12, 0, tzinfo=COLOMBO)}
    monkeypatch.setattr("app.dates.now_colombo", lambda: state["now"])

    def set_now(day=MONDAY, hour=12, minute=0):
        state["now"] = datetime(day.year, day.month, day.day, hour, minute, tzinfo=COLOMBO)

    return set_now


def add_slot(db, user_id, subject_id, weekday=0, start="15:00", end="16:00", kind="self_study", **values):
    if kind == "break":
        subject_id = None
        values.setdefault("title", "Break")
    slot = TimetableSlot(
        user_id=user_id,
        subject_id=subject_id,
        weekday=weekday,
        start_time=time.fromisoformat(start),
        end_time=time.fromisoformat(end),
        kind=kind,
        **values,
    )
    db.add(slot)
    db.commit()
    return slot


def get_today(api):
    response = api.get("/api/today")
    assert response.status_code == 200, response.text
    return response.json()


def setup(api):
    user_id = login(api).json()["id"]
    return user_id, add_subject(api)


def test_login_required(api):
    assert api.get("/api/today").status_code == 401
    assert api.put("/api/today/slots/1", json={"done": True}, headers=HEADERS).status_code == 401
    login(api)
    assert api.put("/api/today/slots/1", json={"done": True}).status_code == 403


def test_now_empty(api, clock):
    login(api)
    body = get_today(api)
    assert body["now"] == {"state": "empty", "slot": None, "next_study": None}
    assert body["slots"] == [] and body["do_next"] == []
    assert body["date"] == "2026-12-21" and body["weekday"] == 0
    assert body["name"] == "Test student A"


def test_now_before_first_slot_is_next(api, db, clock):
    uid, subject = setup(api)
    add_slot(db, uid, subject["id"], start="15:00", end="16:00")
    add_slot(db, uid, subject["id"], start="17:00", end="18:00")
    clock(hour=9)
    now = get_today(api)["now"]
    assert now["state"] == "next" and now["slot"]["start_time"] == "15:00"
    assert now["slot"]["subject_name"] == "Science"


def test_now_during_slot_is_running(api, db, clock):
    uid, subject = setup(api)
    add_slot(db, uid, subject["id"], start="15:00", end="16:00")
    clock(hour=15)
    assert get_today(api)["now"]["state"] == "running"
    clock(hour=15, minute=59)
    assert get_today(api)["now"]["state"] == "running"
    clock(hour=16)
    assert get_today(api)["now"]["state"] == "rest"


def test_now_during_break_has_next_study(api, db, clock):
    uid, subject = setup(api)
    add_slot(db, uid, subject["id"], start="15:00", end="16:00")
    add_slot(db, uid, None, start="16:00", end="16:30", kind="break")
    add_slot(db, uid, subject["id"], start="16:30", end="17:30", kind="past_paper")
    clock(hour=16, minute=10)
    now = get_today(api)["now"]
    assert now["state"] == "running" and now["slot"]["kind"] == "break"
    assert now["next_study"]["start_time"] == "16:30"


def test_now_during_last_break_has_no_next_study(api, db, clock):
    uid, subject = setup(api)
    add_slot(db, uid, subject["id"], start="15:00", end="16:00")
    add_slot(db, uid, None, start="16:00", end="16:30", kind="break")
    clock(hour=16, minute=10)
    now = get_today(api)["now"]
    assert now["state"] == "running" and now["next_study"] is None


def test_now_between_slots_is_next(api, db, clock):
    uid, subject = setup(api)
    add_slot(db, uid, subject["id"], start="15:00", end="16:00")
    add_slot(db, uid, subject["id"], start="17:00", end="18:00")
    clock(hour=16, minute=30)
    now = get_today(api)["now"]
    assert now["state"] == "next" and now["slot"]["start_time"] == "17:00"


def test_now_after_last_slot_shows_tomorrow(api, db, clock):
    uid, subject = setup(api)
    add_slot(db, uid, subject["id"], start="15:00", end="16:00")
    add_slot(db, uid, None, weekday=1, start="07:00", end="07:30", kind="break")
    add_slot(db, uid, subject["id"], weekday=1, start="08:00", end="09:00", kind="tuition")
    clock(hour=20)
    now = get_today(api)["now"]
    assert now["state"] == "tomorrow" and now["slot"]["start_time"] == "08:00"


def test_now_rest_when_nothing_tomorrow(api, db, clock):
    uid, subject = setup(api)
    add_slot(db, uid, subject["id"], start="15:00", end="16:00")
    add_slot(db, uid, subject["id"], weekday=3)
    clock(hour=20)
    assert get_today(api)["now"] == {"state": "rest", "slot": None, "next_study": None}


def test_rest_when_slots_only_on_other_days(api, db, clock):
    uid, subject = setup(api)
    add_slot(db, uid, subject["id"], weekday=4)
    assert get_today(api)["now"]["state"] == "rest"


def test_tomorrow_wraps_sunday_to_monday(api, db, clock):
    uid, subject = setup(api)
    add_slot(db, uid, subject["id"], weekday=0, start="08:00", end="09:00")
    clock(day=date(2026, 12, 27), hour=10)
    now = get_today(api)["now"]
    assert now["state"] == "tomorrow" and now["slot"]["start_time"] == "08:00"


def test_near_midnight_uses_colombo_weekday(api, db, clock, monkeypatch):
    uid, subject = setup(api)
    add_slot(db, uid, subject["id"], weekday=1, start="01:00", end="02:00")
    add_slot(db, uid, subject["id"], weekday=0, start="22:00", end="23:00")
    utc = datetime(2026, 12, 21, 19, 0, tzinfo=timezone.utc)
    monkeypatch.setattr("app.dates.now_colombo", lambda: utc.astimezone(COLOMBO))
    body = get_today(api)
    assert utc.date() == date(2026, 12, 21)
    assert body["date"] == "2026-12-22" and body["weekday"] == 1
    assert [s["start_time"] for s in body["slots"]] == ["01:00"]
    assert body["now"]["state"] == "next" and body["now"]["slot"]["start_time"] == "01:00"


def test_pick_now_pure():
    class S:
        def __init__(self, kind, start, end):
            self.kind, self.start_time, self.end_time = kind, time.fromisoformat(start), time.fromisoformat(end)

    slot = S("self_study", "10:00", "11:00")
    assert pick_now([slot], [], True, time(10, 0))[:2] == ("running", slot)
    assert pick_now([slot], [], True, time(9, 59))[:2] == ("next", slot)
    assert pick_now([slot], [], True, time(11, 0))[0] == "rest"
    assert pick_now([], [], False, time(11, 0))[0] == "empty"


def test_days_left(api, db, clock):
    login(api)
    user = db.query(User).one()
    assert get_today(api)["days_left"] is None
    user.exam_date = date(2026, 12, 31)
    db.commit()
    assert get_today(api)["days_left"] == 10
    user.exam_date = MONDAY
    db.commit()
    assert get_today(api)["days_left"] == 0
    user.exam_date = MONDAY - timedelta(days=1)
    db.commit()
    assert get_today(api)["days_left"] is None


def test_header_fields(api, db, clock):
    login(api)
    user = db.query(User).one()
    user.grade, user.my_words = 11, "Keep going"
    user.daily_study_minutes, user.daily_phone_minutes = 200, 45
    db.commit()
    body = get_today(api)
    assert (body["grade"], body["my_words"], body["study_goal"], body["phone_limit"]) == (11, "Keep going", 200, 45)


def test_do_next_slots_only_self_study_and_past_paper(api, db, clock):
    uid, subject = setup(api)
    add_slot(db, uid, subject["id"], start="18:00", end="19:00", kind="past_paper")
    add_slot(db, uid, subject["id"], start="15:00", end="16:30", note="Chapter 2")
    add_slot(db, uid, subject["id"], start="16:30", end="17:00", kind="tuition")
    add_slot(db, uid, None, start="17:00", end="17:30", kind="break")
    add_slot(db, uid, subject["id"], weekday=1)
    clock(hour=15, minute=30)
    items = get_today(api)["do_next"]
    assert [(i["type"], i["title"], i["minutes"], i["subtitle_kind"]) for i in items] == [
        ("slot", "Science: Chapter 2", 90, "slot_now"),
        ("slot", "Science", 60, "slot_at"),
    ]
    assert items[0]["start_time"] == "15:00" and items[0]["end_time"] == "16:30"
    assert items[0]["done"] is False and items[0]["note"] == "Chapter 2"


def test_do_next_units(api, db, clock):
    uid, subject = setup(api)
    sid = subject["id"]
    for index, offset in enumerate((-1, -5, -3, -2, 0)):
        db.add(
            Unit(
                user_id=uid,
                subject_id=sid,
                name=f"U{index}",
                status="revise",
                revise_step=1,
                next_revise_on=MONDAY + timedelta(days=offset),
            )
        )
    db.add(Unit(user_id=uid, subject_id=sid, name="Future", status="revise", next_revise_on=MONDAY + timedelta(days=1)))
    db.add(Unit(user_id=uid, subject_id=sid, name="Todo", status="todo"))
    db.add(Unit(user_id=uid, subject_id=sid, name="Revised", status="revise", next_revise_on=MONDAY + timedelta(days=7), last_revised_on=MONDAY))
    db.add(Unit(user_id=uid, subject_id=sid, name="Old", status="done", last_revised_on=MONDAY - timedelta(days=1)))
    db.commit()
    units = [i for i in get_today(api)["do_next"] if i["type"] == "unit"]
    assert [(u["title"], u["done"]) for u in units] == [
        ("Science: U1", False),
        ("Science: U2", False),
        ("Science: U3", False),
        ("Science: Revised", True),
    ]
    assert units[0]["due_on"] == "2026-12-16"
    assert units[0]["minutes"] is None and units[0]["subtitle_kind"] == "revise"


def test_do_next_tasks_and_full_order(api, db, clock):
    uid, subject = setup(api)
    add_slot(db, uid, subject["id"], start="15:00", end="16:00")
    db.add(Unit(user_id=uid, subject_id=subject["id"], name="Cells", status="revise", next_revise_on=MONDAY))
    db.add_all(
        [
            Task(user_id=uid, subject_id=subject["id"], title="Later", due_on=MONDAY),
            Task(user_id=uid, title="Early", due_on=MONDAY - timedelta(days=2), minutes=20),
            Task(user_id=uid, title="Future", due_on=MONDAY + timedelta(days=1)),
            Task(user_id=uid, title="Done today", due_on=MONDAY, done_at=datetime(2026, 12, 21, 1, 0, tzinfo=COLOMBO)),
            Task(user_id=uid, title="Done yesterday", due_on=MONDAY, done_at=datetime(2026, 12, 20, 23, 59, tzinfo=COLOMBO)),
            Task(user_id=uid, title="Done tomorrow", due_on=MONDAY, done_at=datetime(2026, 12, 22, 0, 0, tzinfo=COLOMBO)),
        ]
    )
    db.commit()
    items = get_today(api)["do_next"]
    assert [(i["type"], i["title"], i["done"]) for i in items] == [
        ("slot", "Science", False),
        ("unit", "Science: Cells", False),
        ("task", "Early", False),
        ("task", "Science: Later", False),
        ("task", "Done today", True),
    ]
    assert items[2]["minutes"] == 20 and items[2]["due_on"] == "2026-12-19"
    assert items[2]["subtitle_kind"] == "task"


def test_done_today_uses_colombo_date_not_utc(api, db, clock):
    uid, _ = setup(api)
    db.add(Task(user_id=uid, title="Early", due_on=MONDAY, done_at=datetime(2026, 12, 20, 19, 0, tzinfo=timezone.utc)))
    db.commit()
    items = get_today(api)["do_next"]
    assert [(i["title"], i["done"]) for i in items] == [("Early", True)]


def test_study_and_phone_minutes_today_only(api, db, clock):
    uid, subject = setup(api)
    for day, minutes in ((MONDAY, 25), (MONDAY, 35), (MONDAY - timedelta(days=1), 100)):
        db.add(StudySession(user_id=uid, subject_id=subject["id"], client_id=uuid.uuid4(), day=day, minutes=minutes))
    db.add_all(
        [
            PhoneLog(user_id=uid, day=MONDAY, app="TikTok", minutes=10),
            PhoneLog(user_id=uid, day=MONDAY, app="YouTube", minutes=20),
            PhoneLog(user_id=uid, day=MONDAY - timedelta(days=1), app="TikTok", minutes=99),
        ]
    )
    db.commit()
    body = get_today(api)
    assert body["study_minutes"] == 60 and body["phone_minutes"] == 30
    assert body["study_goal"] == 180 and body["phone_limit"] == 60


def test_no_data_gives_zero_minutes(api, clock):
    login(api)
    body = get_today(api)
    assert body["study_minutes"] == 0 and body["phone_minutes"] == 0


def put(api, slot, done):
    return api.put(f"/api/today/slots/{slot.id}", json={"done": done}, headers=HEADERS)


def test_put_tick_untick_idempotent(api, db, clock):
    uid, subject = setup(api)
    slot = add_slot(db, uid, subject["id"])
    other = add_slot(db, uid, subject["id"], start="17:00", end="18:00")
    for _ in range(2):
        response = put(api, slot, True)
        assert response.status_code == 200
        assert response.json()["done"] is True and response.json()["subject_name"] == "Science"
    assert db.query(SlotCheck).count() == 1
    row = db.query(SlotCheck).one()
    assert (row.slot_id, row.day, row.user_id) == (slot.id, MONDAY, uid)
    body = get_today(api)
    assert [s["done"] for s in body["slots"]] == [True, False]
    assert body["do_next"][0]["done"] is True
    put(api, other, True)
    for _ in range(2):
        assert put(api, slot, False).json()["done"] is False
    assert [r.slot_id for r in db.query(SlotCheck).all()] == [other.id]


def test_put_old_check_does_not_count_today(api, db, clock):
    uid, subject = setup(api)
    slot = add_slot(db, uid, subject["id"])
    db.add(SlotCheck(user_id=uid, slot_id=slot.id, day=MONDAY - timedelta(days=7)))
    db.commit()
    assert get_today(api)["slots"][0]["done"] is False
    put(api, slot, False)
    assert db.query(SlotCheck).count() == 1


def test_put_other_weekday_is_409(api, db, clock):
    uid, subject = setup(api)
    slot = add_slot(db, uid, subject["id"], weekday=2)
    response = put(api, slot, True)
    assert response.status_code == 409
    assert response.json()["error"] == {"code": "NOT_TODAY", "message": "This slot is not on today's timetable."}
    assert db.query(SlotCheck).count() == 0


def test_put_unknown_slot_is_404(api, clock):
    login(api)
    assert api.put("/api/today/slots/999", json={"done": True}, headers=HEADERS).status_code == 404


def test_other_students_data_is_private(db, clock):
    a, b = make_client(db), make_client(db)
    id_a = login(a, "a").json()["id"]
    id_b = login(b, "b").json()["id"]
    subject_a = add_subject(a)
    subject_b = add_subject(b)
    slot_a = add_slot(db, id_a, subject_a["id"], note="mine")
    slot_b = add_slot(db, id_b, subject_b["id"], note="theirs")
    db.add(Task(user_id=id_b, title="B task", due_on=MONDAY))
    db.add(Unit(user_id=id_b, subject_id=subject_b["id"], name="B unit", status="revise", next_revise_on=MONDAY))
    db.add(StudySession(user_id=id_b, subject_id=subject_b["id"], client_id=uuid.uuid4(), day=MONDAY, minutes=50))
    db.add(PhoneLog(user_id=id_b, day=MONDAY, app="TikTok", minutes=40))
    db.commit()
    assert put(b, slot_b, True).status_code == 200
    body = get_today(a)
    assert [s["id"] for s in body["slots"]] == [slot_a.id]
    assert [i["title"] for i in body["do_next"]] == ["Science: mine"]
    assert body["study_minutes"] == 0 and body["phone_minutes"] == 0
    assert body["slots"][0]["done"] is False
    assert put(a, slot_b, True).status_code == 404
    assert put(a, slot_b, False).status_code == 404
    assert db.query(SlotCheck).count() == 1
