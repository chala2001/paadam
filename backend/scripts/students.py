import argparse
import sys
from datetime import date, timedelta

from sqlalchemy import select
from sqlalchemy.engine import make_url
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import settings
from app.dates import today_colombo
from app.db import get_engine
from app.emails import clean_email
from app.models import AllowedEmail, User

EMAIL_SUFFIX = "@gmail.com"


class StudentError(Exception):
    pass


def normalise_email(raw: str) -> str:
    email = clean_email(raw)
    if not email.endswith(EMAIL_SUFFIX) or len(email) == len(EMAIL_SUFFIX):
        raise StudentError(f"Only {EMAIL_SUFFIX} addresses are accepted: {email}")
    return email


def find_student(db: Session, raw_email: str) -> AllowedEmail:
    email = normalise_email(raw_email)
    student = db.scalar(select(AllowedEmail).where(AllowedEmail.email == email))
    if student is None:
        raise StudentError(f"No such student: {email}")
    return student


def add_student(db: Session, raw_email: str, days: int | None = None, note: str = "") -> AllowedEmail:
    email = normalise_email(raw_email)
    if db.scalar(select(AllowedEmail.id).where(AllowedEmail.email == email)) is not None:
        raise StudentError(f"Already exists: {email}")
    today = today_colombo()
    student = AllowedEmail(
        email=email,
        paid_on=today,
        expires_on=None if days is None else today + timedelta(days=days),
        note=note,
    )
    db.add(student)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise StudentError(f"Already exists: {email}")
    return student


def list_students(db: Session) -> list[tuple[AllowedEmail, bool]]:
    logged_in = select(User.id).where(User.allowed_email_id == AllowedEmail.id).exists()
    rows = db.execute(select(AllowedEmail, logged_in).order_by(AllowedEmail.id))
    return [(student, bool(has_user)) for student, has_user in rows]


def extend_student(db: Session, raw_email: str, days: int) -> date | None:
    student = find_student(db, raw_email)
    if student.expires_on is None:
        return None
    student.expires_on = max(student.expires_on, today_colombo()) + timedelta(days=days)
    db.commit()
    return student.expires_on


def set_blocked(db: Session, raw_email: str, blocked: bool) -> None:
    find_student(db, raw_email).blocked = blocked
    db.commit()


def block_student(db: Session, raw_email: str) -> None:
    set_blocked(db, raw_email, True)


def unblock_student(db: Session, raw_email: str) -> None:
    set_blocked(db, raw_email, False)


def format_table(rows: list[tuple[AllowedEmail, bool]]) -> str:
    header = ("email", "paid on", "ends", "blocked", "note", "logged in")
    body = [
        (
            student.email,
            str(student.paid_on),
            str(student.expires_on) if student.expires_on else "no end",
            "yes" if student.blocked else "no",
            student.note,
            "yes" if has_user else "no",
        )
        for student, has_user in rows
    ]
    widths = [max(len(row[i]) for row in [header, *body]) for i in range(len(header))]
    lines = ["  ".join(cell.ljust(width) for cell, width in zip(row, widths)).rstrip() for row in [header, *body]]
    return "\n".join(lines)


def confirm_write(skip: bool) -> bool:
    url = make_url(settings.database_url)
    print(f"Database host: {url.host}")
    print(f"Database name: {url.database}")
    if skip:
        return True
    return input("Continue? [y/N] ").strip().lower() == "y"


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="python -m scripts.students")
    commands = parser.add_subparsers(dest="command", required=True)

    add = commands.add_parser("add")
    add.add_argument("email")
    add.add_argument("--days", type=int)
    add.add_argument("--note", default="")

    commands.add_parser("list")

    extend = commands.add_parser("extend")
    extend.add_argument("email")
    extend.add_argument("--days", type=int, required=True)

    for name in ("block", "unblock"):
        commands.add_parser(name).add_argument("email")

    for name, sub in commands.choices.items():
        if name != "list":
            sub.add_argument("--yes", action="store_true", help="skip the confirmation prompt")
    return parser


def run(db: Session, args: argparse.Namespace) -> None:
    if args.command == "list":
        print(format_table(list_students(db)))
        return
    normalise_email(args.email)
    if not confirm_write(args.yes):
        print("Cancelled.")
        return
    if args.command == "add":
        student = add_student(db, args.email, args.days, args.note)
        ends = student.expires_on or "no end date"
        print(f"Added {student.email}, ends {ends}")
    elif args.command == "extend":
        ends = extend_student(db, args.email, args.days)
        if ends is None:
            print("This student has no end date, so nothing was changed.")
        else:
            print(f"New end date: {ends}")
    elif args.command == "block":
        block_student(db, args.email)
        print("Blocked.")
    else:
        unblock_student(db, args.email)
        print("Unblocked.")


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    try:
        with Session(get_engine()) as db:
            run(db, args)
    except StudentError as error:
        print(f"Error: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
