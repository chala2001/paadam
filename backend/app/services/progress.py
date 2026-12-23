from dataclasses import dataclass


@dataclass(frozen=True)
class Candidate:
    subject_id: int
    position: int
    latest_mark: int
    week_minutes: int


def pick_study_more(candidates: list[Candidate]) -> Candidate | None:
    if not candidates:
        return None
    return min(candidates, key=lambda c: (c.latest_mark, c.week_minutes, c.position, c.subject_id))
