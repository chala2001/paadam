from fastapi import APIRouter, Depends

from app.auth import get_settings
from app.config import Settings

router = APIRouter()


@router.get("/config")
def get_config(settings: Settings = Depends(get_settings)) -> dict:
    return {
        "contact_text": settings.contact_text,
        "test_login": settings.env == "local",
        "push_key": settings.vapid_public_key if settings.push_enabled else "",
    }
