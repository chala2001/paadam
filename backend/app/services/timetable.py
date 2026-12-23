from datetime import time

DEFAULT_START = 16 * 60
GAP_MINUTES = 30
LATEST_END = 23 * 60 + 55


def minutes_of(value: time) -> int:
    return value.hour * 60 + value.minute


def pick_gap(slots: list[tuple[int, str, time, time]]) -> tuple[int, int, int] | None:
    best = None
    for weekday in range(7):
        day = [slot for slot in slots if slot[0] == weekday]
        load = sum(minutes_of(end) - minutes_of(start) for _, kind, start, end in day if kind != "break")
        start = max((minutes_of(end) for _, _, _, end in day), default=DEFAULT_START)
        end = start + GAP_MINUTES
        if end > LATEST_END:
            continue
        if best is None or load < best[0]:
            best = (load, weekday, start)
    if best is None:
        return None
    return best[1], best[2], best[2] + GAP_MINUTES


def hhmm(minutes: int) -> str:
    return f"{minutes // 60:02d}:{minutes % 60:02d}"
