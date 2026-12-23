from typing import TypeVar

from sqlalchemy.orm import Session

from app.errors import ApiError
from app.models import Base, User

Row = TypeVar("Row", bound=Base)


def get_owned(db: Session, model: type[Row], row_id: int, user: User) -> Row:
    row = db.get(model, row_id)
    if row is None or row.user_id != user.id:
        raise ApiError(404, "NOT_FOUND", "Not found.")
    return row
