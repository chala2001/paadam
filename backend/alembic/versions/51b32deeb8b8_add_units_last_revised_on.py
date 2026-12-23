"""add units last_revised_on

Revision ID: 51b32deeb8b8
Revises: 61a8b1cdb5d0
Create Date: 2026-12-23 17:09:22.350595
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '51b32deeb8b8'
down_revision: Union[str, None] = '61a8b1cdb5d0'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('units', sa.Column('last_revised_on', sa.Date(), nullable=True))


def downgrade() -> None:
    op.drop_column('units', 'last_revised_on')
