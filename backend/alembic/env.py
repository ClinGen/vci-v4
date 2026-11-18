from logging.config import fileConfig

from alembic import context
from sqlalchemy import engine_from_config, pool, text

import app.db.models  # noqa: F401  registers every model on Base.metadata
from app.config import settings
from app.db.base import Base

# Any fixed number works; it only has to be the same for every process running migrations.
MIGRATION_LOCK_KEY = 4_040_001

config = context.config
# configparser treats % as interpolation, so escape it in passwords.
config.set_main_option("sqlalchemy.url", settings.database_url.replace("%", "%%"))

if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata


def run_migrations_offline() -> None:
    context.configure(
        url=config.get_main_option("sqlalchemy.url"),
        target_metadata=target_metadata,
        literal_binds=True,
        compare_type=True,
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    connectable = engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )
    with connectable.connect() as connection:
        context.configure(connection=connection, target_metadata=target_metadata, compare_type=True)
        with context.begin_transaction():
            # When several API containers start at once, each runs migrations first. This lock
            # makes them take turns; it's released when the migration transaction ends.
            connection.execute(
                text("SELECT pg_advisory_xact_lock(:key)"), {"key": MIGRATION_LOCK_KEY}
            )
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
