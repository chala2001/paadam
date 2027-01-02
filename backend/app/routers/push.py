import hmac

from fastapi import APIRouter, Depends, Header, Response
from sqlalchemy import delete, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app import dates
from app.auth import current_user, get_settings
from app.config import Settings
from app.db import get_db
from app.errors import ApiError
from app.models import PushSubscription, User
from app.ratelimit import check_rate_limit
from app.schemas import PushSubscriptionBody, PushUnsubscribeBody
from app.services.push import DEFAULT_TTL, run_reminders, send_to_user

router = APIRouter()

MAX_DEVICES = 5
TEST_LIMIT = 5


@router.post("/push/subscriptions", status_code=204)
def subscribe(body: PushSubscriptionBody, user: User = Depends(current_user), db: Session = Depends(get_db)) -> Response:
    db.refresh(user, with_for_update=True)
    values = {"user_id": user.id, "p256dh": body.keys.p256dh, "auth": body.keys.auth}
    db.execute(
        insert(PushSubscription)
        .values(endpoint=body.endpoint, **values)
        .on_conflict_do_update(index_elements=["endpoint"], set_={**values, "created_at": func.now()})
    )
    extra = db.scalars(
        select(PushSubscription.id)
        .where(PushSubscription.user_id == user.id)
        .order_by(PushSubscription.created_at.desc(), PushSubscription.id.desc())
        .offset(MAX_DEVICES)
    ).all()
    if extra:
        db.execute(delete(PushSubscription).where(PushSubscription.user_id == user.id, PushSubscription.id.in_(extra)))
    db.commit()
    return Response(status_code=204)


@router.post("/push/unsubscribe", status_code=204)
def unsubscribe(body: PushUnsubscribeBody, user: User = Depends(current_user), db: Session = Depends(get_db)) -> Response:
    db.execute(
        delete(PushSubscription).where(PushSubscription.user_id == user.id, PushSubscription.endpoint == body.endpoint)
    )
    db.commit()
    return Response(status_code=204)


@router.post("/push/test")
def send_test(
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> dict:
    check_rate_limit(f"push-test:{user.id}", limit=TEST_LIMIT)
    if not settings.push_enabled:
        raise ApiError(503, "PUSH_OFF", "Reminders are not set up yet.")
    if db.scalar(select(PushSubscription.id).where(PushSubscription.user_id == user.id).limit(1)) is None:
        raise ApiError(409, "NO_DEVICE", "Turn on reminders on this device first.")
    sent = send_to_user(db, settings, user.id, "Paadam", "Reminders are on.", "/", "test-0", DEFAULT_TTL)
    return {"sent": sent}


@router.post("/push/run")
def run(
    x_cron_secret: str = Header(default=""),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> dict:
    if not settings.cron_secret:
        raise ApiError(404, "NOT_FOUND", "Not found.")
    if not hmac.compare_digest(x_cron_secret.encode(), settings.cron_secret.encode()):
        raise ApiError(403, "FORBIDDEN", "Not allowed.")
    return {"sent": run_reminders(db, settings, dates.now_colombo())}
