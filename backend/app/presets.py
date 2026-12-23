import json
from pathlib import Path

DATA_DIR = Path(__file__).parent / "data"

SUBJECT_PRESETS = json.loads((DATA_DIR / "subject_presets.json").read_text(encoding="utf-8"))
STUDY_TIPS = json.loads((DATA_DIR / "study_tips.json").read_text(encoding="utf-8"))
