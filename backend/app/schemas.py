from datetime import date
from typing import Literal

from pydantic import BaseModel, Field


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


class TestLoginBody(BaseModel):
    student: Literal["a", "b"]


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
