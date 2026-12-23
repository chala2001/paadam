from datetime import timedelta

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app import dates
from app.auth import current_user
from app.db import get_db
from app.models import Mark, PhoneLog, StudySession, Subject, User
from app.schemas import Hours, HoursSubject, MarkOut, PhoneWeek, ProgressOut, StudyMore, SubjectMarks
from app.services.progress import Candidate, pick_study_more

router = APIRouter()


@router.get("/progress")
def get_progress(user: User = Depends(current_user), db: Session = Depends(get_db)) -> ProgressOut:
    today = dates.today_colombo()
    monday = dates.week_start(today)
    last_monday = monday - timedelta(days=7)

    subjects = db.scalars(
        select(Subject).where(Subject.user_id == user.id).order_by(Subject.position, Subject.id)
    ).all()
    marks = db.scalars(
        select(Mark).where(Mark.user_id == user.id).order_by(Mark.taken_on, Mark.id)
    ).all()
    minutes = {
        subject_id: total
        for subject_id, total in db.execute(
            select(StudySession.subject_id, func.sum(StudySession.minutes))
            .where(StudySession.user_id == user.id, StudySession.day >= monday, StudySession.day <= today)
            .group_by(StudySession.subject_id)
        )
    }

    def phone_sum(start, end) -> int:
        return int(
            db.scalar(
                select(func.coalesce(func.sum(PhoneLog.minutes), 0)).where(
                    PhoneLog.user_id == user.id, PhoneLog.day >= start, PhoneLog.day <= end
                )
            )
        )

    by_subject: dict[int, list[Mark]] = {s.id: [] for s in subjects}
    for mark in marks:
        by_subject[mark.subject_id].append(mark)

    week = {s.id: int(minutes.get(s.id, 0)) for s in subjects}
    candidates = [
        Candidate(s.id, s.position, by_subject[s.id][-1].mark, week[s.id]) for s in subjects if by_subject[s.id]
    ]
    picked = pick_study_more(candidates)
    names = {s.id: s.name for s in subjects}
    ranked = sorted(subjects, key=lambda s: -week[s.id])

    return ProgressOut(
        subjects=[
            SubjectMarks(
                id=s.id,
                name=s.name,
                target_grade=s.target_grade,
                target_mark=s.target_mark,
                marks=[MarkOut.model_validate(m, from_attributes=True) for m in by_subject[s.id]],
            )
            for s in subjects
        ],
        hours=Hours(
            total_minutes=sum(week.values()),
            goal_minutes=user.daily_study_minutes * 7,
            subjects=[HoursSubject(id=s.id, name=s.name, minutes=week[s.id]) for s in ranked],
        ),
        phone=PhoneWeek(
            this_week=phone_sum(monday, today),
            last_week=phone_sum(last_monday, today - timedelta(days=7)),
        ),
        study_more=StudyMore(
            subject_id=picked.subject_id,
            name=names[picked.subject_id],
            latest_mark=picked.latest_mark,
            week_minutes=picked.week_minutes,
        )
        if picked
        else None,
    )
