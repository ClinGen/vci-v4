import threading

from alembic import command
from sqlalchemy import text

from app.db.session import engine

MIGRATION_LOCK_KEY = 4_040_001  # Same number as alembic/env.py


def test_migrations_wait_for_the_migration_lock(alembic_cfg):
    """Two API containers starting together must not run migrations at the same time."""
    errors = []

    def upgrade():
        try:
            command.upgrade(alembic_cfg, "head")
        except Exception as error:  # noqa: BLE001  reported by the assert below
            errors.append(error)

    with engine.connect() as holder:
        holder.execute(text("SELECT pg_advisory_lock(:key)"), {"key": MIGRATION_LOCK_KEY})
        migration = threading.Thread(target=upgrade)
        migration.start()
        migration.join(timeout=2)
        waited = migration.is_alive()
        holder.execute(text("SELECT pg_advisory_unlock(:key)"), {"key": MIGRATION_LOCK_KEY})
        holder.commit()

    migration.join(timeout=30)
    assert waited, "Migrations didn't wait for the lock held by another process"
    assert not migration.is_alive() and not errors, errors


def test_migrations_downgrade_and_upgrade_cleanly(alembic_cfg):
    command.downgrade(alembic_cfg, "base")
    command.upgrade(alembic_cfg, "head")


def test_models_match_migrations(alembic_cfg):
    """Fails when a model changed but nobody generated a migration for it."""
    command.check(alembic_cfg)
