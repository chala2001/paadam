from typing import Annotated

from fastapi import APIRouter, Depends, Query

from app.auth import current_user
from app.presets import SUBJECT_PRESETS
from app.schemas import AlPresets, OlPresets, PresetSubject

router = APIRouter()


def to_subjects(items: list[dict]) -> list[PresetSubject]:
    return [PresetSubject(name=item["name"], tips_key=item["tips_key"]) for item in items]


@router.get("/presets", dependencies=[Depends(current_user)])
def get_presets(grade: Annotated[int, Query(ge=10, le=13)]) -> OlPresets | AlPresets:
    if grade <= 11:
        return OlPresets(level="ol", core=to_subjects(SUBJECT_PRESETS["ol"]), options=to_subjects(SUBJECT_PRESETS["ol_options"]))
    groups = [{"name": g["name"], "subjects": to_subjects(g["subjects"])} for g in SUBJECT_PRESETS["al_groups"]]
    return AlPresets(level="al", groups=groups, common=to_subjects(SUBJECT_PRESETS["al_common"]))
