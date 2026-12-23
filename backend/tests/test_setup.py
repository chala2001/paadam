from app.models import Subject
from tests.test_auth import api, login, make_client

HEADERS = {"X-Requested-With": "paadam"}


def body(**changes):
    data = {
        "grade": 11,
        "exam_date": "2027-12-01",
        "my_words": "Keep going",
        "subjects": [
            {"name": "Sinhala", "tips_key": "language"},
            {"name": " Science ", "tips_key": "science"},
            {"name": "Art", "tips_key": "general"},
        ],
    }
    data.update(changes)
    return data


def subjects_of(db, user_id):
    rows = db.query(Subject).filter(Subject.user_id == user_id).order_by(Subject.position).all()
    return [(row.name, row.tips_key, row.position) for row in rows]


def test_presets_grade_11(api):
    login(api)
    data = api.get("/api/presets?grade=11").json()
    assert data["level"] == "ol"
    assert len(data["core"]) == 6 and len(data["options"]) == 13
    assert data["core"][0] == {"name": "Buddhism", "tips_key": "memory"}


def test_presets_grade_13(api):
    login(api)
    data = api.get("/api/presets?grade=13").json()
    assert data["level"] == "al"
    assert len(data["groups"]) == 5
    assert data["groups"][0]["subjects"][0] == {"name": "Combined Maths", "tips_key": "maths"}
    assert data["groups"][-1] == {"name": "Arts", "subjects": []}
    assert [s["name"] for s in data["common"]] == ["General English", "Common General Test"]


def test_presets_bad_grade(api):
    login(api)
    for grade in ("9", "14", "x"):
        response = api.get(f"/api/presets?grade={grade}")
        assert response.status_code == 422
        assert response.json()["error"]["code"] == "INVALID"


def test_presets_need_login(api):
    assert api.get("/api/presets?grade=11").status_code == 401


def test_setup_needs_login(api):
    assert api.post("/api/setup", json=body(), headers=HEADERS).status_code == 401


def test_setup_saves_everything(api, db):
    user_id = login(api).json()["id"]
    response = api.post("/api/setup", json=body(), headers=HEADERS)
    assert response.status_code == 200
    me = response.json()
    assert me["setup_done"] is True
    assert me["grade"] == 11
    assert me["exam_date"] == "2027-12-01"
    assert me["my_words"] == "Keep going"
    assert api.get("/api/me").json()["setup_done"] is True
    assert subjects_of(db, user_id) == [("Sinhala", "language", 0), ("Science", "science", 1), ("Art", "general", 2)]


def test_setup_without_exam_date(api):
    login(api)
    me = api.post("/api/setup", json=body(exam_date=None), headers=HEADERS).json()
    assert me["exam_date"] is None


def test_duplicate_names_rejected(api, db):
    user_id = login(api).json()["id"]
    subjects = [{"name": "Science", "tips_key": "science"}, {"name": " science", "tips_key": "science"}]
    response = api.post("/api/setup", json=body(subjects=subjects), headers=HEADERS)
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "INVALID"
    assert subjects_of(db, user_id) == []
    assert api.get("/api/me").json()["setup_done"] is False


def test_bad_names_rejected(api):
    login(api)
    for name in ("   ", "x" * 61):
        response = api.post("/api/setup", json=body(subjects=[{"name": name, "tips_key": "general"}]), headers=HEADERS)
        assert response.status_code == 422


def test_zero_subjects_rejected(api):
    login(api)
    assert api.post("/api/setup", json=body(subjects=[]), headers=HEADERS).status_code == 422


def test_too_many_subjects_rejected(api):
    login(api)
    subjects = [{"name": f"S{i}", "tips_key": "general"} for i in range(21)]
    assert api.post("/api/setup", json=body(subjects=subjects), headers=HEADERS).status_code == 422


def test_long_my_words_rejected(api):
    login(api)
    assert api.post("/api/setup", json=body(my_words="x" * 161), headers=HEADERS).status_code == 422


def test_bad_grade_rejected(api):
    login(api)
    assert api.post("/api/setup", json=body(grade=9), headers=HEADERS).status_code == 422


def test_second_setup_is_409(api, db):
    user_id = login(api).json()["id"]
    assert api.post("/api/setup", json=body(), headers=HEADERS).status_code == 200
    response = api.post("/api/setup", json=body(), headers=HEADERS)
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "SETUP_DONE"
    assert len(subjects_of(db, user_id)) == 3


def test_unknown_tips_key_becomes_general(api, db):
    user_id = login(api).json()["id"]
    api.post("/api/setup", json=body(subjects=[{"name": "Odd", "tips_key": "nope"}]), headers=HEADERS)
    assert subjects_of(db, user_id) == [("Odd", "general", 0)]


def test_setup_does_not_touch_other_student(db):
    a, b = make_client(db), make_client(db)
    id_a = login(a, "a").json()["id"]
    id_b = login(b, "b").json()["id"]
    assert a.post("/api/setup", json=body(user_id=id_b), headers=HEADERS).status_code == 200
    assert len(subjects_of(db, id_a)) == 3
    assert subjects_of(db, id_b) == []
    assert b.get("/api/me").json()["setup_done"] is False
