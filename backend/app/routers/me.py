from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.auth import build_me, current_user
from app.db import get_db
from app.models import AllowedEmail, User
from app.schemas import Me

router = APIRouter()


@router.get("/me")
def get_me(user: User = Depends(current_user), db: Session = Depends(get_db)) -> Me:
    return build_me(user, db.get(AllowedEmail, user.allowed_email_id))
