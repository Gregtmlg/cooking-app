"""add profiles photo_token

Revision ID: 5c2b7e0d9a41
Revises: 33e78ce81c59
Create Date: 2026-12-10 23:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '5c2b7e0d9a41'
down_revision: Union[str, Sequence[str], None] = '33e78ce81c59'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Photo de profil (T4d J3) : une colonne NULLABLE, purement additive.

    NULL = pas de photo. Les profils existants reçoivent NULL : aucune donnée à remplir.
    Seul le jeton est en base ; les fichiers vivent dans /srv/data/cooking/media/profiles/.
    """
    with op.batch_alter_table('profiles', schema=None) as batch_op:
        batch_op.add_column(sa.Column('photo_token', sa.String(length=32), nullable=True))


def downgrade() -> None:
    """Retire la colonne. Les fichiers restent sur le disque (orphelins, sans danger)."""
    with op.batch_alter_table('profiles', schema=None) as batch_op:
        batch_op.drop_column('photo_token')
