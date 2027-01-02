import re
from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator


class Me(BaseModel):
    id: int
    name: str
    email: str
    grade: int | None
    exam_date: date | None
    my_words: str
    daily_study_minutes: int
    daily_phone_minutes: int
    setup_done: bool
    access_ends_on: date | None
    push_slots: bool
    push_morning: bool
    push_evening: bool
    push_phone: bool


class MeUpdate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    grade: int | None = Field(default=None, ge=10, le=13)
    exam_date: date | None = None
    my_words: str | None = Field(default=None, max_length=160)
    daily_study_minutes: int | None = Field(default=None, ge=15, le=900)
    daily_phone_minutes: int | None = Field(default=None, ge=0, le=900)
    push_slots: bool | None = None
    push_morning: bool | None = None
    push_evening: bool | None = None
    push_phone: bool | None = None


# The server posts to this address, so IP addresses and local names are refused
PUSH_ENDPOINT = re.compile(r"https://(?P<host>(?:[a-z0-9-]+\.)+[a-z][a-z0-9-]*)(?::443)?/[!-~]*", re.IGNORECASE)
PRIVATE_SUFFIXES = (".local", ".localhost", ".internal", ".lan", ".home.arpa")


class PushKeys(BaseModel):
    p256dh: str = Field(min_length=1, max_length=200)
    auth: str = Field(min_length=1, max_length=100)


class PushSubscriptionBody(BaseModel):
    endpoint: str = Field(max_length=1000)
    keys: PushKeys

    @field_validator("endpoint")
    @classmethod
    def public_https(cls, value: str) -> str:
        match = PUSH_ENDPOINT.fullmatch(value)
        if not match or match["host"].lower().endswith(PRIVATE_SUFFIXES):
            raise ValueError("Not a push service address")
        return value


class PushUnsubscribeBody(BaseModel):
    endpoint: str = Field(min_length=1, max_length=1000)


class DeleteMeBody(BaseModel):
    confirm: str


class TestLoginBody(BaseModel):
    student: Literal["a", "b"]


class GoogleLoginBody(BaseModel):
    credential: str = Field(min_length=1, max_length=4096)


class PresetSubject(BaseModel):
    name: str
    tips_key: str


class PresetGroup(BaseModel):
    name: str
    subjects: list[PresetSubject]


class OlPresets(BaseModel):
    level: Literal["ol"]
    core: list[PresetSubject]
    options: list[PresetSubject]


class AlPresets(BaseModel):
    level: Literal["al"]
    groups: list[PresetGroup]
    common: list[PresetSubject]


class SetupSubject(BaseModel):
    name: str
    tips_key: str = "general"


class SetupBody(BaseModel):
    grade: int = Field(ge=10, le=13)
    exam_date: date | None = None
    my_words: str = Field(default="", max_length=160)
    subjects: list[SetupSubject] = Field(min_length=1, max_length=20)


class SubjectSummary(BaseModel):
    id: int
    name: str
    tips_key: str
    target_grade: str
    target_mark: int
    position: int
    units_total: int
    units_done: int


class UnitOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    subject_id: int
    name: str
    status: Literal["todo", "learning", "revise", "done"]
    revise_step: int
    next_revise_on: date | None
    position: int


class NoteOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    subject_id: int
    kind: Literal["note", "mistake", "plan"]
    title: str
    body: str
    updated_at: datetime


class SubjectDetail(BaseModel):
    subject: SubjectSummary
    units: list[UnitOut]
    notes: list[NoteOut]
    tips: list[str]
    last_mark: int | None
    week_minutes: int


class SubjectCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    name: str = Field(min_length=1, max_length=60)
    tips_key: str = "general"
    target_grade: str = Field(default="A", min_length=1, max_length=10)
    target_mark: int = Field(default=75, ge=0, le=100)


class SubjectUpdate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    name: str | None = Field(default=None, min_length=1, max_length=60)
    tips_key: str | None = None
    target_grade: str | None = Field(default=None, min_length=1, max_length=10)
    target_mark: int | None = Field(default=None, ge=0, le=100)
    position: int | None = Field(default=None, ge=0, le=1000)


class UnitCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    name: str = Field(min_length=1, max_length=120)


class UnitUpdate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    name: str | None = Field(default=None, min_length=1, max_length=120)
    status: Literal["todo", "learning", "revise", "done"] | None = None
    position: int | None = Field(default=None, ge=0, le=1000)


class NoteCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    kind: Literal["note", "mistake", "plan"] = "note"
    title: str = Field(min_length=1, max_length=100)
    body: str = Field(default="", max_length=5000)


class NoteUpdate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    kind: Literal["note", "mistake", "plan"] | None = None
    title: str | None = Field(default=None, min_length=1, max_length=100)
    body: str | None = Field(default=None, max_length=5000)


SlotKind = Literal["self_study", "tuition", "past_paper", "break"]
TIME_PATTERN = r"^([01]\d|2[0-3]):[0-5][05]$"


class SlotCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    weekday: int = Field(ge=0, le=6)
    start_time: str = Field(pattern=TIME_PATTERN)
    end_time: str = Field(pattern=TIME_PATTERN)
    kind: SlotKind
    subject_id: int | None = None
    title: str = Field(default="", max_length=60)
    note: str = Field(default="", max_length=120)


class SlotUpdate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    weekday: int | None = Field(default=None, ge=0, le=6)
    start_time: str | None = Field(default=None, pattern=TIME_PATTERN)
    end_time: str | None = Field(default=None, pattern=TIME_PATTERN)
    kind: SlotKind | None = None
    subject_id: int | None = None
    title: str | None = Field(default=None, max_length=60)
    note: str | None = Field(default=None, max_length=120)


class SlotOut(BaseModel):
    id: int
    subject_id: int | None
    subject_name: str | None
    weekday: int
    start_time: str
    end_time: str
    kind: SlotKind
    title: str
    note: str


class UnslottedSubject(BaseModel):
    id: int
    name: str


class GapOut(BaseModel):
    subject_id: int
    subject_name: str
    weekday: int
    start_time: str
    end_time: str


class TimetableOut(BaseModel):
    slots: list[SlotOut]
    unslotted: list[UnslottedSubject]
    gap: GapOut | None


class TaskCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    title: str = Field(min_length=1, max_length=120)
    subject_id: int | None = None
    minutes: int | None = Field(default=None, ge=1, le=600)
    due_on: date | None = None


class TaskUpdate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    title: str | None = Field(default=None, min_length=1, max_length=120)
    subject_id: int | None = None
    minutes: int | None = Field(default=None, ge=1, le=600)
    due_on: date | None = None
    done: bool | None = None


class TaskOut(BaseModel):
    id: int
    subject_id: int | None
    subject_name: str | None
    title: str
    minutes: int | None
    due_on: date
    done: bool


class TodaySlot(BaseModel):
    id: int
    subject_id: int | None
    subject_name: str | None
    kind: SlotKind
    title: str
    note: str
    start_time: str
    end_time: str
    done: bool


class NowOut(BaseModel):
    state: Literal["running", "next", "tomorrow", "rest", "empty"]
    slot: TodaySlot | None
    next_study: TodaySlot | None


class DoItemOut(BaseModel):
    type: Literal["slot", "unit", "task"]
    id: int
    title: str
    subtitle_kind: Literal["slot_now", "slot_at", "revise", "task"]
    minutes: int | None
    done: bool
    subject_id: int | None
    start_time: str | None
    end_time: str | None
    due_on: date | None
    note: str


class TodayOut(BaseModel):
    name: str
    date: date
    weekday: int
    grade: int | None
    days_left: int | None
    my_words: str
    now: NowOut
    do_next: list[DoItemOut]
    study_minutes: int
    study_goal: int
    phone_minutes: int
    phone_limit: int
    slots: list[TodaySlot]


class SessionCreate(BaseModel):
    client_id: UUID
    subject_id: int
    minutes: int = Field(ge=1, le=600)
    day: date | None = None


class SessionOut(BaseModel):
    id: int
    subject_id: int
    day: date
    minutes: int


class PhoneApp(BaseModel):
    app: str
    minutes: int


class PhoneDay(BaseModel):
    day: date
    limit: int
    total: int
    apps: list[PhoneApp]


class PhoneSet(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    day: date
    app: str = Field(min_length=1, max_length=30)
    minutes: int = Field(ge=0, le=1440)


class MarkCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    subject_id: int
    exam_name: str = Field(min_length=1, max_length=60)
    taken_on: date
    mark: int = Field(ge=0, le=100)


class MarkUpdate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    subject_id: int | None = None
    exam_name: str | None = Field(default=None, min_length=1, max_length=60)
    taken_on: date | None = None
    mark: int | None = Field(default=None, ge=0, le=100)


class MarkOut(BaseModel):
    id: int
    subject_id: int
    exam_name: str
    taken_on: date
    mark: int


class SlotCheckBody(BaseModel):
    done: bool


class SubjectMarks(BaseModel):
    id: int
    name: str
    target_grade: str
    target_mark: int
    marks: list[MarkOut]


class HoursSubject(BaseModel):
    id: int
    name: str
    minutes: int


class Hours(BaseModel):
    total_minutes: int
    goal_minutes: int
    subjects: list[HoursSubject]


class PhoneWeek(BaseModel):
    this_week: int
    last_week: int


class StudyMore(BaseModel):
    subject_id: int
    name: str
    latest_mark: int
    week_minutes: int


class ProgressOut(BaseModel):
    subjects: list[SubjectMarks]
    hours: Hours
    phone: PhoneWeek
    study_more: StudyMore | None
