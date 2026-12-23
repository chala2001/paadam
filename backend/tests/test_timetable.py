import pytest

from tests.test_auth import api, login, make_client  # noqa: F401
from tests.test_subjects import HEADERS, add_subject


def slot_body(subject=None, **values):
    body = {"weekday": 0, "start_time": "15:00", "end_time": "16:00", "kind": "self_study"}
    if subject is not None:
        body["subject_id"] = subject["id"]
    body.update(values)
    return body


def add_slot(api, subject=None, **values):
    response = api.post("/api/timetable", json=slot_body(subject, **values), headers=HEADERS)
    assert response.status_code == 201, response.text
    return response.json()


def patch(api, slot, **body):
    return api.patch(f"/api/timetable/{slot['id']}", json=body, headers=HEADERS)


def test_login_and_header_required(api):
    assert api.get("/api/timetable").status_code == 401
    assert api.post("/api/timetable", json={}, headers=HEADERS).status_code == 401
    assert api.patch("/api/timetable/1", json={}, headers=HEADERS).status_code == 401
    assert api.delete("/api/timetable/1", headers=HEADERS).status_code == 401
    login(api)
    assert api.post("/api/timetable", json=slot_body()).status_code == 403
    assert api.delete("/api/timetable/1").status_code == 403


def test_empty_timetable(api):
    login(api)
    assert api.get("/api/timetable").json() == {"slots": [], "unslotted": [], "gap": None}


def test_create_each_kind(api):
    login(api)
    subject = add_subject(api)
    study = add_slot(api, subject, note="  chapter 2  ")
    assert study == {
        "id": study["id"],
        "subject_id": subject["id"],
        "subject_name": "Science",
        "weekday": 0,
        "start_time": "15:00",
        "end_time": "16:00",
        "kind": "self_study",
        "title": "",
        "note": "chapter 2",
    }
    tuition = add_slot(api, subject, kind="tuition", start_time="16:00", end_time="17:00", title="ignored")
    assert tuition["kind"] == "tuition"
    assert tuition["title"] == ""
    paper = add_slot(api, subject, kind="past_paper", weekday=1)
    assert paper["kind"] == "past_paper"
    rest = add_slot(api, kind="break", title="  Dinner ", start_time="18:00", end_time="18:30")
    assert rest["subject_id"] is None
    assert rest["subject_name"] is None
    assert rest["title"] == "Dinner"


@pytest.mark.parametrize(
    "values",
    [
        {"weekday": 7},
        {"weekday": -1},
        {"start_time": "15:03"},
        {"start_time": "3pm"},
        {"start_time": "24:00"},
        {"end_time": "16:7"},
        {"kind": "nap"},
        {"note": "x" * 121},
        {"title": "x" * 61, "kind": "break", "subject_id": None},
    ],
)
def test_field_validation(api, values):
    login(api)
    subject = add_subject(api)
    response = api.post("/api/timetable", json=slot_body(subject, **values), headers=HEADERS)
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "INVALID"


def test_end_not_after_start(api):
    login(api)
    subject = add_subject(api)
    for start, end in (("16:00", "16:00"), ("16:00", "15:00")):
        response = api.post("/api/timetable", json=slot_body(subject, start_time=start, end_time=end), headers=HEADERS)
        assert response.status_code == 422
        assert response.json()["error"] == {
            "code": "INVALID",
            "message": "Slots cannot cross midnight. End must be after start.",
        }


def test_kind_subject_rules(api):
    login(api)
    subject = add_subject(api)
    cases = [
        slot_body(kind="break"),
        slot_body(kind="break", title="   "),
        slot_body(subject, kind="break", title="Dinner"),
        slot_body(),
        slot_body(kind="tuition"),
    ]
    for body in cases:
        response = api.post("/api/timetable", json=body, headers=HEADERS)
        assert response.status_code == 422, body
        assert response.json()["error"]["code"] == "INVALID"
    assert api.get("/api/timetable").json()["slots"] == []


def test_overlap_message_and_touching(api):
    login(api)
    subject = add_subject(api)
    add_slot(api, subject, start_time="15:00", end_time="16:00")
    response = api.post(
        "/api/timetable", json=slot_body(subject, start_time="15:30", end_time="16:30"), headers=HEADERS
    )
    assert response.status_code == 409
    assert response.json()["error"] == {
        "code": "SLOT_OVERLAP",
        "message": "This time overlaps with Science, 3:00 pm to 4:00 pm.",
    }
    add_slot(api, subject, start_time="16:00", end_time="17:00")
    add_slot(api, subject, start_time="14:00", end_time="15:00")
    add_slot(api, subject, weekday=1, start_time="15:00", end_time="16:00")
    add_slot(api, kind="break", title="Tea", start_time="07:30", end_time="08:00")
    response = api.post(
        "/api/timetable", json=slot_body(kind="break", title="Run", start_time="07:00", end_time="07:45"), headers=HEADERS
    )
    assert response.status_code == 409
    assert response.json()["error"]["message"] == "This time overlaps with Tea, 7:30 am to 8:00 am."
    midnight = api.post(
        "/api/timetable", json=slot_body(subject, start_time="00:00", end_time="01:00"), headers=HEADERS
    )
    assert midnight.status_code == 201
    noon = add_slot(api, kind="break", title="Lunch", start_time="12:00", end_time="12:30")
    clash = api.post(
        "/api/timetable", json=slot_body(kind="break", title="x", start_time="12:10", end_time="12:20"), headers=HEADERS
    )
    assert "Lunch, 12:00 pm to 12:30 pm" in clash.json()["error"]["message"]
    assert noon["id"]


def test_patch_overlap_ignores_itself(api):
    login(api)
    subject = add_subject(api)
    first = add_slot(api, subject, start_time="15:00", end_time="16:00")
    second = add_slot(api, subject, start_time="16:00", end_time="17:00")
    moved = patch(api, first, start_time="15:30", end_time="16:00", note="shorter")
    assert moved.status_code == 200
    assert moved.json()["start_time"] == "15:30"
    assert moved.json()["note"] == "shorter"
    clash = patch(api, second, start_time="15:45")
    assert clash.status_code == 409
    assert clash.json()["error"]["message"] == "This time overlaps with Science, 3:30 pm to 4:00 pm."
    assert patch(api, second, weekday=2).json()["weekday"] == 2
    bad = patch(api, first, end_time="15:00")
    assert bad.status_code == 422


def test_patch_kind_change(api):
    login(api)
    subject = add_subject(api)
    slot = add_slot(api, subject)
    to_break = patch(api, slot, kind="break", title="Rest")
    assert to_break.status_code == 200
    assert to_break.json()["subject_id"] is None
    assert to_break.json()["subject_name"] is None
    assert to_break.json()["title"] == "Rest"
    assert patch(api, slot, kind="tuition").status_code == 422
    back = patch(api, slot, kind="tuition", subject_id=subject["id"])
    assert back.status_code == 200
    assert back.json()["title"] == ""
    assert back.json()["subject_name"] == "Science"
    no_title = patch(api, slot, kind="break")
    assert no_title.status_code == 422
    assert patch(api, slot, kind="break", title="Rest", subject_id=subject["id"]).status_code == 422
    assert patch(api, slot, subject_id=None, kind="self_study").status_code == 422


def test_get_ordering(api):
    login(api)
    subject = add_subject(api)
    ids = [
        add_slot(api, subject, weekday=2, start_time="10:00", end_time="11:00")["id"],
        add_slot(api, subject, weekday=0, start_time="17:00", end_time="18:00")["id"],
        add_slot(api, subject, weekday=0, start_time="09:00", end_time="10:00")["id"],
        add_slot(api, kind="break", title="Tea", weekday=1, start_time="08:00", end_time="08:30")["id"],
    ]
    data = api.get("/api/timetable").json()
    assert [s["id"] for s in data["slots"]] == [ids[2], ids[1], ids[3], ids[0]]
    assert data["unslotted"] == []
    assert data["gap"] is None


def test_delete(api):
    login(api)
    subject = add_subject(api)
    slot = add_slot(api, subject)
    assert api.delete(f"/api/timetable/{slot['id']}", headers=HEADERS).status_code == 204
    assert api.get("/api/timetable").json()["slots"] == []
    assert api.delete(f"/api/timetable/{slot['id']}", headers=HEADERS).status_code == 404
    add_slot(api, subject)


def test_other_student_is_404(db):
    a, b = make_client(db), make_client(db)
    login(a, "a")
    login(b, "b")
    subject_a = add_subject(a)
    subject_b = add_subject(b)
    slot_a = add_slot(a, subject_a)
    response = b.post("/api/timetable", json=slot_body(subject_a), headers=HEADERS)
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "NOT_FOUND"
    assert b.post("/api/timetable", json=slot_body(subject={"id": 99999}), headers=HEADERS).status_code == 404
    assert patch(b, slot_a, note="x").status_code == 404
    assert b.delete(f"/api/timetable/{slot_a['id']}", headers=HEADERS).status_code == 404
    own = add_slot(b, subject_b)
    assert patch(b, own, subject_id=subject_a["id"]).status_code == 404
    assert b.get("/api/timetable").json()["slots"] == [own]
    assert len(a.get("/api/timetable").json()["slots"]) == 1
    add_slot(b, subject_b, start_time="15:00", end_time="16:00", weekday=3)


def named(api, name):
    return add_subject(api, name=name)


def test_unslotted_order_and_slotted_excluded(api):
    login(api)
    first, second, third = named(api, "A"), named(api, "B"), named(api, "C")
    add_slot(api, second, kind="tuition")
    data = api.get("/api/timetable").json()
    assert data["unslotted"] == [{"id": first["id"], "name": "A"}, {"id": third["id"], "name": "C"}]
    assert data["gap"]["subject_id"] == first["id"]
    assert data["gap"]["subject_name"] == "A"


def test_empty_timetable_gap_is_monday_afternoon(api):
    login(api)
    subject = named(api, "A")
    assert api.get("/api/timetable").json()["gap"] == {
        "subject_id": subject["id"],
        "subject_name": "A",
        "weekday": 0,
        "start_time": "16:00",
        "end_time": "16:30",
    }


def gap_of(api):
    return api.get("/api/timetable").json()["gap"]


def test_gap_picks_lightest_day(api):
    login(api)
    named(api, "Free")
    busy = named(api, "Busy")
    for weekday in (0, 1, 2, 4, 5, 6):
        add_slot(api, busy, weekday=weekday, start_time="10:00", end_time="11:00", kind="tuition")
    add_slot(api, busy, weekday=3, start_time="10:00", end_time="10:30")
    gap = gap_of(api)
    assert gap["weekday"] == 3
    assert (gap["start_time"], gap["end_time"]) == ("10:30", "11:00")


def test_gap_tie_goes_to_lowest_weekday(api):
    login(api)
    named(api, "Free")
    busy = named(api, "Busy")
    add_slot(api, busy, weekday=2, start_time="10:00", end_time="11:00")
    add_slot(api, busy, weekday=1, start_time="10:00", end_time="11:00")
    for weekday in (0, 3, 4, 5, 6):
        add_slot(api, busy, weekday=weekday, start_time="10:00", end_time="12:00")
    gap = gap_of(api)
    assert gap["weekday"] == 1


def test_gap_starts_after_last_slot_including_break(api):
    login(api)
    named(api, "Free")
    busy = named(api, "Busy")
    add_slot(api, busy, weekday=0, start_time="10:00", end_time="12:00")
    add_slot(api, kind="break", title="Dinner", weekday=0, start_time="12:00", end_time="18:00")
    for weekday in range(1, 7):
        add_slot(api, busy, weekday=weekday, start_time="08:00", end_time="14:00")
    gap = gap_of(api)
    assert gap["weekday"] == 0
    assert (gap["start_time"], gap["end_time"]) == ("18:00", "18:30")


def test_gap_skips_day_ending_after_2325(api):
    login(api)
    named(api, "Free")
    busy = named(api, "Busy")
    add_slot(api, busy, weekday=0, start_time="23:00", end_time="23:30")
    add_slot(api, busy, weekday=1, start_time="22:00", end_time="23:25")
    for weekday in range(2, 7):
        add_slot(api, busy, weekday=weekday, start_time="08:00", end_time="14:00")
    gap = gap_of(api)
    assert gap["weekday"] == 1
    assert (gap["start_time"], gap["end_time"]) == ("23:25", "23:55")


def test_gap_null_when_no_day_qualifies(api):
    login(api)
    named(api, "Free")
    busy = named(api, "Busy")
    for weekday in range(7):
        add_slot(api, busy, weekday=weekday, start_time="22:00", end_time="23:30")
    data = api.get("/api/timetable").json()
    assert data["gap"] is None
    assert len(data["unslotted"]) == 1


def test_gap_null_when_all_slotted(api):
    login(api)
    add_slot(api, named(api, "A"))
    data = api.get("/api/timetable").json()
    assert data["unslotted"] == []
    assert data["gap"] is None


def test_unslotted_ignores_other_student(db):
    a, b = make_client(db), make_client(db)
    login(a, "a")
    login(b, "b")
    named(a, "Mine")
    assert b.get("/api/timetable").json()["unslotted"] == []
    assert b.get("/api/timetable").json()["gap"] is None
    add_slot(b, named(b, "Theirs"))
    assert [s["name"] for s in a.get("/api/timetable").json()["unslotted"]] == ["Mine"]
