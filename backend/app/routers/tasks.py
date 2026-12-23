from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Response
from sqlalchemy.orm import Session

from app.auth import current_user
from app.dates import today_colombo
from app.db import get_db
from app.errors import ApiError
from app.models import Subject, Task, User
from app.ownership import get_owned
from app.schemas import TaskCreate, TaskOut, TaskUpdate

router = APIRouter()


def task_out(db: Session, task: Task) -> TaskOut:
    subject = db.get(Subject, task.subject_id) if task.subject_id is not None else None
    return TaskOut(
        id=task.id,
        subject_id=task.subject_id,
        subject_name=subject.name if subject else None,
        title=task.title,
        minutes=task.minutes,
        due_on=task.due_on,
        done=task.done_at is not None,
    )


@router.post("/tasks", status_code=201)
def create_task(body: TaskCreate, user: User = Depends(current_user), db: Session = Depends(get_db)) -> TaskOut:
    if body.subject_id is not None:
        get_owned(db, Subject, body.subject_id, user)
    task = Task(
        user_id=user.id,
        subject_id=body.subject_id,
        title=body.title,
        minutes=body.minutes,
        due_on=body.due_on or today_colombo(),
    )
    db.add(task)
    db.commit()
    return task_out(db, task)


@router.patch("/tasks/{task_id}")
def update_task(
    task_id: int, body: TaskUpdate, user: User = Depends(current_user), db: Session = Depends(get_db)
) -> TaskOut:
    task = get_owned(db, Task, task_id, user)
    sent = body.model_fields_set
    if "title" in sent:
        if body.title is None:
            raise ApiError(422, "INVALID", "Title cannot be empty.")
        task.title = body.title
    if "due_on" in sent:
        if body.due_on is None:
            raise ApiError(422, "INVALID", "Due date cannot be empty.")
        task.due_on = body.due_on
    if "subject_id" in sent:
        if body.subject_id is not None:
            get_owned(db, Subject, body.subject_id, user)
        task.subject_id = body.subject_id
    if "minutes" in sent:
        task.minutes = body.minutes
    if "done" in sent and body.done is not None:
        if body.done and task.done_at is None:
            task.done_at = datetime.now(timezone.utc)
        elif not body.done:
            task.done_at = None
    db.commit()
    return task_out(db, task)


@router.delete("/tasks/{task_id}", status_code=204)
def delete_task(task_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)) -> Response:
    task = get_owned(db, Task, task_id, user)
    db.delete(task)
    db.commit()
    return Response(status_code=204)
