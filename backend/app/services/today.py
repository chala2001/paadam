from datetime import time
from typing import Protocol


class Timed(Protocol):
    kind: str
    start_time: time
    end_time: time


def is_study(slot: Timed) -> bool:
    return slot.kind != "break"


def pick_now[S: Timed](
    today_slots: list[S], tomorrow_slots: list[S], has_any_slot: bool, now: time
) -> tuple[str, S | None, S | None]:
    today_slots = sorted(today_slots, key=lambda s: s.start_time)
    for slot in today_slots:
        if slot.start_time <= now < slot.end_time:
            next_study = None
            if not is_study(slot):
                next_study = next((s for s in today_slots if is_study(s) and s.start_time >= slot.end_time), None)
            return "running", slot, next_study
    upcoming = next((s for s in today_slots if is_study(s) and s.start_time > now), None)
    if upcoming:
        return "next", upcoming, None
    first = next((s for s in sorted(tomorrow_slots, key=lambda s: s.start_time) if is_study(s)), None)
    if first:
        return "tomorrow", first, None
    if has_any_slot:
        return "rest", None, None
    return "empty", None, None
