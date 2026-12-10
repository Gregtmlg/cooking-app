"""add recipes image_token

Revision ID: 33e78ce81c59
Revises: 913f054e527d
Create Date: 2026-12-10 20:30:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '33e78ce81c59'
down_revision: Union[str, Sequence[str], None] = '913f054e527d'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Image de couverture des recettes (T4d J2) : une colonne NULLABLE, purement additive.

    NULL = pas d'image. Les recettes existantes reçoivent NULL : aucune donnée à remplir.
    Seul le jeton est en base ; les fichiers vivent dans /srv/data/cooking/media/recipes/.
    """
    with op.batch_alter_table('recipes', schema=None) as batch_op:
        batch_op.add_column(sa.Column('image_token', sa.String(length=32), nullable=True))


def downgrade() -> None:
    """Retire la colonne. Les fichiers restent sur le disque (orphelins, sans danger)."""
    with op.batch_alter_table('recipes', schema=None) as batch_op:
        batch_op.drop_column('image_token')
