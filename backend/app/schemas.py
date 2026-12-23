from datetime import date
from typing import Literal

from pydantic import BaseModel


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
