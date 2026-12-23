from datetime import date, timedelta

from app.models import Unit

REVISE_GAPS_DAYS = {1: 7, 2: 30}


def set_status(unit: Unit, new_status: str, today: date) -> None:
    if unit.status == new_status:
        return
    unit.status = new_status
    if new_status == "revise":
        unit.revise_step = 1
        unit.next_revise_on = today + timedelta(days=1)
    else:
        unit.revise_step = 0
        unit.next_revise_on = None


def is_revising(unit: Unit) -> bool:
    return unit.status == "revise" and unit.revise_step in (1, 2, 3)


def mark_revised(unit: Unit, today: date) -> None:
    unit.last_revised_on = today
    gap = REVISE_GAPS_DAYS.get(unit.revise_step)
    if gap is None:
        unit.status = "done"
        unit.revise_step = 0
        unit.next_revise_on = None
        return
    unit.revise_step += 1
    unit.next_revise_on = today + timedelta(days=gap)
