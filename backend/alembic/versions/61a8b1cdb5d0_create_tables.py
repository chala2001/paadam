"""create tables

Revision ID: 61a8b1cdb5d0
Revises: 
Create Date: 2026-12-23 15:10:37.490284
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '61a8b1cdb5d0'
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table('allowed_emails',
    sa.Column('id', sa.BigInteger(), sa.Identity(always=True), nullable=False),
    sa.Column('email', sa.Text(), nullable=False),
    sa.Column('paid_on', sa.Date(), server_default=sa.text('CURRENT_DATE'), nullable=False),
    sa.Column('expires_on', sa.Date(), nullable=True),
    sa.Column('blocked', sa.Boolean(), server_default=sa.text('false'), nullable=False),
    sa.Column('note', sa.Text(), server_default='', nullable=False),
    sa.CheckConstraint('email = lower(email)', name=op.f('ck_allowed_emails_email_lowercase')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_allowed_emails')),
    sa.UniqueConstraint('email', name=op.f('uq_allowed_emails_email'))
    )
    op.create_table('users',
    sa.Column('id', sa.BigInteger(), sa.Identity(always=True), nullable=False),
    sa.Column('allowed_email_id', sa.BigInteger(), nullable=False),
    sa.Column('google_sub', sa.Text(), nullable=False),
    sa.Column('email', sa.Text(), nullable=False),
    sa.Column('name', sa.Text(), nullable=False),
    sa.Column('grade', sa.SmallInteger(), nullable=True),
    sa.Column('exam_date', sa.Date(), nullable=True),
    sa.Column('my_words', sa.String(length=160), server_default='', nullable=False),
    sa.Column('daily_study_minutes', sa.SmallInteger(), server_default='180', nullable=False),
    sa.Column('daily_phone_minutes', sa.SmallInteger(), server_default='60', nullable=False),
    sa.Column('setup_done', sa.Boolean(), server_default=sa.text('false'), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.CheckConstraint('daily_phone_minutes BETWEEN 0 AND 900', name=op.f('ck_users_daily_phone_minutes_range')),
    sa.CheckConstraint('daily_study_minutes BETWEEN 15 AND 900', name=op.f('ck_users_daily_study_minutes_range')),
    sa.CheckConstraint('grade BETWEEN 10 AND 13', name=op.f('ck_users_grade_range')),
    sa.ForeignKeyConstraint(['allowed_email_id'], ['allowed_emails.id'], name=op.f('fk_users_allowed_email_id_allowed_emails')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_users')),
    sa.UniqueConstraint('allowed_email_id', name=op.f('uq_users_allowed_email_id')),
    sa.UniqueConstraint('google_sub', name=op.f('uq_users_google_sub'))
    )
    op.create_table('phone_logs',
    sa.Column('user_id', sa.BigInteger(), nullable=False),
    sa.Column('day', sa.Date(), nullable=False),
    sa.Column('app', sa.String(length=30), nullable=False),
    sa.Column('minutes', sa.SmallInteger(), nullable=False),
    sa.CheckConstraint('minutes BETWEEN 0 AND 1440', name=op.f('ck_phone_logs_minutes_range')),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], name=op.f('fk_phone_logs_user_id_users'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('user_id', 'day', 'app', name=op.f('pk_phone_logs'))
    )
    op.create_table('subjects',
    sa.Column('id', sa.BigInteger(), sa.Identity(always=True), nullable=False),
    sa.Column('user_id', sa.BigInteger(), nullable=False),
    sa.Column('name', sa.String(length=60), nullable=False),
    sa.Column('tips_key', sa.Text(), server_default='general', nullable=False),
    sa.Column('target_grade', sa.String(length=10), server_default='A', nullable=False),
    sa.Column('target_mark', sa.SmallInteger(), server_default='75', nullable=False),
    sa.Column('position', sa.SmallInteger(), server_default='0', nullable=False),
    sa.CheckConstraint('target_mark BETWEEN 0 AND 100', name=op.f('ck_subjects_target_mark_range')),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], name=op.f('fk_subjects_user_id_users'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_subjects')),
    sa.UniqueConstraint('id', 'user_id', name=op.f('uq_subjects_id_user_id')),
    sa.UniqueConstraint('user_id', 'name', name=op.f('uq_subjects_user_id_name'))
    )
    op.create_table('marks',
    sa.Column('id', sa.BigInteger(), sa.Identity(always=True), nullable=False),
    sa.Column('user_id', sa.BigInteger(), nullable=False),
    sa.Column('subject_id', sa.BigInteger(), nullable=False),
    sa.Column('exam_name', sa.String(length=60), nullable=False),
    sa.Column('taken_on', sa.Date(), nullable=False),
    sa.Column('mark', sa.SmallInteger(), nullable=False),
    sa.CheckConstraint('mark BETWEEN 0 AND 100', name=op.f('ck_marks_mark_range')),
    sa.ForeignKeyConstraint(['subject_id', 'user_id'], ['subjects.id', 'subjects.user_id'], name='fk_marks_subject_id_user_id_subjects', ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_marks'))
    )
    op.create_index('ix_marks_user_id_subject_id_taken_on', 'marks', ['user_id', 'subject_id', 'taken_on'], unique=False)
    op.create_table('notes',
    sa.Column('id', sa.BigInteger(), sa.Identity(always=True), nullable=False),
    sa.Column('user_id', sa.BigInteger(), nullable=False),
    sa.Column('subject_id', sa.BigInteger(), nullable=False),
    sa.Column('kind', sa.Text(), server_default='note', nullable=False),
    sa.Column('title', sa.String(length=100), nullable=False),
    sa.Column('body', sa.String(length=5000), server_default='', nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.CheckConstraint("kind IN ('note', 'mistake', 'plan')", name=op.f('ck_notes_kind_values')),
    sa.ForeignKeyConstraint(['subject_id', 'user_id'], ['subjects.id', 'subjects.user_id'], name='fk_notes_subject_id_user_id_subjects', ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_notes'))
    )
    op.create_index('ix_notes_user_id_subject_id', 'notes', ['user_id', 'subject_id'], unique=False)
    op.create_table('study_sessions',
    sa.Column('id', sa.BigInteger(), sa.Identity(always=True), nullable=False),
    sa.Column('user_id', sa.BigInteger(), nullable=False),
    sa.Column('subject_id', sa.BigInteger(), nullable=False),
    sa.Column('client_id', sa.Uuid(), nullable=False),
    sa.Column('day', sa.Date(), nullable=False),
    sa.Column('minutes', sa.SmallInteger(), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.CheckConstraint('minutes BETWEEN 1 AND 600', name=op.f('ck_study_sessions_minutes_range')),
    sa.ForeignKeyConstraint(['subject_id', 'user_id'], ['subjects.id', 'subjects.user_id'], name='fk_study_sessions_subject_id_user_id_subjects', ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_study_sessions')),
    sa.UniqueConstraint('user_id', 'client_id', name=op.f('uq_study_sessions_user_id_client_id'))
    )
    op.create_index('ix_study_sessions_user_id_day', 'study_sessions', ['user_id', 'day'], unique=False)
    op.create_table('tasks',
    sa.Column('id', sa.BigInteger(), sa.Identity(always=True), nullable=False),
    sa.Column('user_id', sa.BigInteger(), nullable=False),
    sa.Column('subject_id', sa.BigInteger(), nullable=True),
    sa.Column('title', sa.String(length=120), nullable=False),
    sa.Column('minutes', sa.SmallInteger(), nullable=True),
    sa.Column('due_on', sa.Date(), nullable=False),
    sa.Column('done_at', sa.DateTime(timezone=True), nullable=True),
    sa.CheckConstraint('minutes BETWEEN 1 AND 600', name=op.f('ck_tasks_minutes_range')),
    sa.ForeignKeyConstraint(['subject_id', 'user_id'], ['subjects.id', 'subjects.user_id'], name='fk_tasks_subject_id_user_id_subjects', ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], name=op.f('fk_tasks_user_id_users'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_tasks'))
    )
    op.create_index('ix_tasks_user_id_due_on', 'tasks', ['user_id', 'due_on'], unique=False)
    op.create_table('timetable_slots',
    sa.Column('id', sa.BigInteger(), sa.Identity(always=True), nullable=False),
    sa.Column('user_id', sa.BigInteger(), nullable=False),
    sa.Column('subject_id', sa.BigInteger(), nullable=True),
    sa.Column('weekday', sa.SmallInteger(), nullable=False),
    sa.Column('start_time', sa.Time(), nullable=False),
    sa.Column('end_time', sa.Time(), nullable=False),
    sa.Column('kind', sa.Text(), nullable=False),
    sa.Column('title', sa.String(length=60), server_default='', nullable=False),
    sa.Column('note', sa.String(length=120), server_default='', nullable=False),
    sa.CheckConstraint("(kind = 'break') = (subject_id IS NULL)", name=op.f('ck_timetable_slots_break_has_no_subject')),
    sa.CheckConstraint("kind IN ('self_study', 'tuition', 'past_paper', 'break')", name=op.f('ck_timetable_slots_kind_values')),
    sa.CheckConstraint('end_time > start_time', name=op.f('ck_timetable_slots_end_after_start')),
    sa.CheckConstraint('weekday BETWEEN 0 AND 6', name=op.f('ck_timetable_slots_weekday_range')),
    sa.ForeignKeyConstraint(['subject_id', 'user_id'], ['subjects.id', 'subjects.user_id'], name='fk_timetable_slots_subject_id_user_id_subjects', ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], name=op.f('fk_timetable_slots_user_id_users'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_timetable_slots'))
    )
    op.create_index('ix_timetable_slots_user_id_weekday', 'timetable_slots', ['user_id', 'weekday'], unique=False)
    op.create_table('units',
    sa.Column('id', sa.BigInteger(), sa.Identity(always=True), nullable=False),
    sa.Column('user_id', sa.BigInteger(), nullable=False),
    sa.Column('subject_id', sa.BigInteger(), nullable=False),
    sa.Column('name', sa.String(length=120), nullable=False),
    sa.Column('status', sa.Text(), server_default='todo', nullable=False),
    sa.Column('revise_step', sa.SmallInteger(), server_default='0', nullable=False),
    sa.Column('next_revise_on', sa.Date(), nullable=True),
    sa.Column('position', sa.SmallInteger(), server_default='0', nullable=False),
    sa.CheckConstraint("status IN ('todo', 'learning', 'revise', 'done')", name=op.f('ck_units_status_values')),
    sa.CheckConstraint('revise_step BETWEEN 0 AND 3', name=op.f('ck_units_revise_step_range')),
    sa.ForeignKeyConstraint(['subject_id', 'user_id'], ['subjects.id', 'subjects.user_id'], name='fk_units_subject_id_user_id_subjects', ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_units'))
    )
    op.create_index('ix_units_user_id_next_revise_on', 'units', ['user_id', 'next_revise_on'], unique=False)
    op.create_index('ix_units_user_id_subject_id', 'units', ['user_id', 'subject_id'], unique=False)
    op.create_table('slot_checks',
    sa.Column('user_id', sa.BigInteger(), nullable=False),
    sa.Column('slot_id', sa.BigInteger(), nullable=False),
    sa.Column('day', sa.Date(), nullable=False),
    sa.ForeignKeyConstraint(['slot_id'], ['timetable_slots.id'], name=op.f('fk_slot_checks_slot_id_timetable_slots'), ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], name=op.f('fk_slot_checks_user_id_users'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('slot_id', 'day', name=op.f('pk_slot_checks'))
    )


def downgrade() -> None:
    op.drop_table('slot_checks')
    op.drop_index('ix_units_user_id_subject_id', table_name='units')
    op.drop_index('ix_units_user_id_next_revise_on', table_name='units')
    op.drop_table('units')
    op.drop_index('ix_timetable_slots_user_id_weekday', table_name='timetable_slots')
    op.drop_table('timetable_slots')
    op.drop_index('ix_tasks_user_id_due_on', table_name='tasks')
    op.drop_table('tasks')
    op.drop_index('ix_study_sessions_user_id_day', table_name='study_sessions')
    op.drop_table('study_sessions')
    op.drop_index('ix_notes_user_id_subject_id', table_name='notes')
    op.drop_table('notes')
    op.drop_index('ix_marks_user_id_subject_id_taken_on', table_name='marks')
    op.drop_table('marks')
    op.drop_table('subjects')
    op.drop_table('phone_logs')
    op.drop_table('users')
    op.drop_table('allowed_emails')
