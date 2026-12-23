from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Response
from sqlalchemy.orm import Session

from app.auth import current_user
from app.db import get_db
from app.models import Note, Subject, User
from app.ownership import get_owned
from app.schemas import NoteCreate, NoteOut, NoteUpdate

router = APIRouter()


@router.post("/subjects/{subject_id}/notes", status_code=201)
def create_note(
    subject_id: int, body: NoteCreate, user: User = Depends(current_user), db: Session = Depends(get_db)
) -> NoteOut:
    subject = get_owned(db, Subject, subject_id, user)
    note = Note(
        user_id=user.id,
        subject_id=subject.id,
        kind=body.kind,
        title=body.title,
        body=body.body,
        updated_at=datetime.now(timezone.utc),
    )
    db.add(note)
    db.commit()
    return NoteOut.model_validate(note)


@router.patch("/notes/{note_id}")
def update_note(
    note_id: int, body: NoteUpdate, user: User = Depends(current_user), db: Session = Depends(get_db)
) -> NoteOut:
    note = get_owned(db, Note, note_id, user)
    for field, value in body.model_dump(exclude_none=True).items():
        setattr(note, field, value)
    note.updated_at = datetime.now(timezone.utc)
    db.commit()
    return NoteOut.model_validate(note)


@router.delete("/notes/{note_id}", status_code=204)
def delete_note(note_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)) -> Response:
    note = get_owned(db, Note, note_id, user)
    db.delete(note)
    db.commit()
    return Response(status_code=204)
