from fastapi import APIRouter, Depends, Response
from sqlalchemy import case, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth import current_user
from app.dates import today_colombo, week_start
from app.db import get_db
from app.errors import ApiError
from app.models import Mark, Note, StudySession, Subject, Unit, User
from app.ownership import get_owned
from app.presets import STUDY_TIPS
from app.schemas import NoteOut, SubjectCreate, SubjectDetail, SubjectSummary, SubjectUpdate, UnitOut

router = APIRouter()


def summarize(subject: Subject, units_total: int, units_done: int) -> SubjectSummary:
    return SubjectSummary(
        id=subject.id,
        name=subject.name,
        tips_key=subject.tips_key,
        target_grade=subject.target_grade,
        target_mark=subject.target_mark,
        position=subject.position,
        units_total=units_total,
        units_done=units_done,
    )


def unit_counts(db: Session, user: User, subject_id: int | None = None) -> dict[int, tuple[int, int]]:
    query = (
        select(
            Unit.subject_id,
            func.count(),
            func.coalesce(func.sum(case((Unit.status == "done", 1), else_=0)), 0),
        )
        .where(Unit.user_id == user.id)
        .group_by(Unit.subject_id)
    )
    if subject_id is not None:
        query = query.where(Unit.subject_id == subject_id)
    return {row[0]: (row[1], int(row[2])) for row in db.execute(query)}


def summary_of(db: Session, subject: Subject, user: User) -> SubjectSummary:
    total, done = unit_counts(db, user, subject.id).get(subject.id, (0, 0))
    return summarize(subject, total, done)


def check_name_free(db: Session, user: User, name: str, ignore_id: int | None = None) -> None:
    query = select(Subject.id).where(Subject.user_id == user.id, func.lower(Subject.name) == name.lower())
    if ignore_id is not None:
        query = query.where(Subject.id != ignore_id)
    if db.scalar(query.limit(1)) is not None:
        raise ApiError(409, "DUPLICATE_NAME", "You already have a subject with this name.")


def commit_unique(db: Session) -> None:
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise ApiError(409, "DUPLICATE_NAME", "You already have a subject with this name.")


def known_tips_key(key: str) -> str:
    return key if key in STUDY_TIPS else "general"


@router.get("/subjects")
def list_subjects(user: User = Depends(current_user), db: Session = Depends(get_db)) -> list[SubjectSummary]:
    subjects = db.scalars(
        select(Subject).where(Subject.user_id == user.id).order_by(Subject.position, Subject.id)
    ).all()
    counts = unit_counts(db, user)
    return [summarize(subject, *counts.get(subject.id, (0, 0))) for subject in subjects]


@router.post("/subjects", status_code=201)
def create_subject(
    body: SubjectCreate, user: User = Depends(current_user), db: Session = Depends(get_db)
) -> SubjectSummary:
    check_name_free(db, user, body.name)
    last = db.scalar(select(func.max(Subject.position)).where(Subject.user_id == user.id))
    subject = Subject(
        user_id=user.id,
        name=body.name,
        tips_key=known_tips_key(body.tips_key),
        target_grade=body.target_grade,
        target_mark=body.target_mark,
        position=0 if last is None else last + 1,
    )
    db.add(subject)
    commit_unique(db)
    return summarize(subject, 0, 0)


@router.get("/subjects/{subject_id}")
def get_subject(subject_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)) -> SubjectDetail:
    subject = get_owned(db, Subject, subject_id, user)
    units = db.scalars(
        select(Unit).where(Unit.user_id == user.id, Unit.subject_id == subject.id).order_by(Unit.position, Unit.id)
    ).all()
    notes = db.scalars(
        select(Note)
        .where(Note.user_id == user.id, Note.subject_id == subject.id)
        .order_by(Note.updated_at.desc(), Note.id.desc())
    ).all()
    last_mark = db.scalar(
        select(Mark.mark)
        .where(Mark.user_id == user.id, Mark.subject_id == subject.id)
        .order_by(Mark.taken_on.desc(), Mark.id.desc())
        .limit(1)
    )
    today = today_colombo()
    week_minutes = db.scalar(
        select(func.coalesce(func.sum(StudySession.minutes), 0)).where(
            StudySession.user_id == user.id,
            StudySession.subject_id == subject.id,
            StudySession.day >= week_start(today),
            StudySession.day <= today,
        )
    )
    return SubjectDetail(
        subject=summarize(subject, len(units), sum(1 for unit in units if unit.status == "done")),
        units=[UnitOut.model_validate(unit) for unit in units],
        notes=[NoteOut.model_validate(note) for note in notes],
        tips=STUDY_TIPS.get(subject.tips_key, STUDY_TIPS["general"]),
        last_mark=last_mark,
        week_minutes=int(week_minutes),
    )


@router.patch("/subjects/{subject_id}")
def update_subject(
    subject_id: int, body: SubjectUpdate, user: User = Depends(current_user), db: Session = Depends(get_db)
) -> SubjectSummary:
    subject = get_owned(db, Subject, subject_id, user)
    changes = body.model_dump(exclude_none=True)
    if "name" in changes:
        check_name_free(db, user, changes["name"], subject.id)
    if "tips_key" in changes:
        changes["tips_key"] = known_tips_key(changes["tips_key"])
    for field, value in changes.items():
        setattr(subject, field, value)
    commit_unique(db)
    return summary_of(db, subject, user)


@router.delete("/subjects/{subject_id}", status_code=204)
def delete_subject(subject_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)) -> Response:
    subject = get_owned(db, Subject, subject_id, user)
    db.delete(subject)
    db.commit()
    return Response(status_code=204)
