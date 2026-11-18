"""Stack database setup (app/admin.py), run as an admin login that isn't a superuser, like RDS's."""

import os
import subprocess
import sys

import psycopg
import pytest
from sqlalchemy.engine import make_url

from app.admin import create_database, drop_database, main
from tests.conftest import BACKEND_DIR

SERVER = make_url(os.environ["DATABASE_URL"])
ADMIN = "vci_pytest_admin"
ADMIN_PASSWORD = "admin-test-only"
STACK_ONE = "vci_pytest_one"
STACK_TWO = "vci_pytest_two"


def _connect(user: str, password: str, dbname: str = "postgres", **kwargs) -> psycopg.Connection:
    return psycopg.connect(
        host=SERVER.host,
        port=SERVER.port,
        user=user,
        password=password,
        dbname=dbname,
        connect_timeout=5,
        **kwargs,
    )


def _superuser() -> psycopg.Connection:
    return _connect(SERVER.username, SERVER.password, autocommit=True)


def _clean_up(conn: psycopg.Connection) -> None:
    for name in (STACK_ONE, STACK_TWO):
        conn.execute(f'DROP DATABASE IF EXISTS "{name}" WITH (FORCE)')
        conn.execute(f'DROP ROLE IF EXISTS "{name}"')
    conn.execute(f'DROP ROLE IF EXISTS "{ADMIN}"')


@pytest.fixture
def admin():
    """A connection as an admin with CREATEROLE and CREATEDB but no superuser rights."""
    with _superuser() as su:
        _clean_up(su)
        su.execute(f"CREATE ROLE {ADMIN} LOGIN CREATEROLE CREATEDB PASSWORD '{ADMIN_PASSWORD}'")
    conn = _connect(ADMIN, ADMIN_PASSWORD, autocommit=True)
    yield conn
    conn.close()
    with _superuser() as su:
        _clean_up(su)


def test_create_database_gives_the_stack_its_own_database(admin):
    create_database(admin, STACK_ONE, "first-password")

    with _connect(STACK_ONE, "first-password", STACK_ONE) as conn:
        user, database = conn.execute("SELECT current_user, current_database()").fetchone()
        conn.execute("CREATE TABLE can_create (id int)")
    assert (user, database) == (STACK_ONE, STACK_ONE)


def test_create_database_is_safe_to_rerun_and_updates_the_password(admin):
    create_database(admin, STACK_ONE, "first-password")
    create_database(admin, STACK_ONE, "second-password")

    _connect(STACK_ONE, "second-password", STACK_ONE).close()
    with pytest.raises(psycopg.OperationalError, match="password authentication failed"):
        _connect(STACK_ONE, "first-password", STACK_ONE)


def test_one_stack_cannot_connect_to_another_stacks_database(admin):
    create_database(admin, STACK_ONE, "one-password")
    create_database(admin, STACK_TWO, "two-password")

    with pytest.raises(psycopg.OperationalError, match="permission denied"):
        _connect(STACK_TWO, "two-password", STACK_ONE)


def test_password_is_stored_hashed(admin):
    create_database(admin, STACK_ONE, "first-password")

    with _superuser() as su:
        (stored,) = su.execute(
            "SELECT rolpassword FROM pg_authid WHERE rolname = %s", (STACK_ONE,)
        ).fetchone()
    assert stored.startswith("SCRAM-SHA-256$")


def test_migrations_run_as_the_stack_login_using_postgres_variables(admin):
    """Mirrors how the API container connects in AWS: an empty URL plus PG* variables."""
    create_database(admin, STACK_ONE, "one-password")
    env = {
        **os.environ,
        "DATABASE_URL": "postgresql+psycopg://",
        "PGHOST": SERVER.host,
        "PGPORT": str(SERVER.port),
        "PGDATABASE": STACK_ONE,
        "PGUSER": STACK_ONE,
        "PGPASSWORD": "one-password",
    }

    result = subprocess.run(
        [sys.executable, "-m", "alembic", "upgrade", "head"],
        cwd=BACKEND_DIR,
        env=env,
        capture_output=True,
        text=True,
        timeout=120,
    )

    assert result.returncode == 0, result.stderr
    with _connect(STACK_ONE, "one-password", STACK_ONE) as conn:
        assert conn.execute("SELECT to_regclass('public.classifications')").fetchone()[0]


def test_drop_database_removes_the_database_and_login_and_is_safe_to_rerun(admin):
    create_database(admin, STACK_ONE, "one-password")
    open_connection = _connect(STACK_ONE, "one-password", STACK_ONE)

    drop_database(admin, STACK_ONE)
    drop_database(admin, STACK_ONE)

    open_connection.close()
    assert not admin.execute("SELECT 1 FROM pg_database WHERE datname = %s", (STACK_ONE,)).fetchone()
    assert not admin.execute("SELECT 1 FROM pg_roles WHERE rolname = %s", (STACK_ONE,)).fetchone()


@pytest.mark.parametrize("name", ["vci_dev", "vci_curation_test", "vci_prod"])
def test_drop_database_refuses_protected_stacks(admin, name):
    with pytest.raises(ValueError, match="protected"):
        drop_database(admin, name)


@pytest.mark.parametrize("name", ["postgres", "vci_", "vci_Dev", 'vci_x"; DROP ROLE x; --'])
def test_names_must_be_stack_database_names(admin, name):
    with pytest.raises(ValueError, match="not a stack database name"):
        create_database(admin, name, "password")


def test_command_line_reads_the_stack_and_admin_login_from_the_environment(admin, monkeypatch):
    for key, value in {
        "PGHOST": SERVER.host,
        "PGPORT": str(SERVER.port),
        "PGUSER": ADMIN,
        "PGPASSWORD": ADMIN_PASSWORD,
        "PGDATABASE": "postgres",
        "STACK_DB_NAME": STACK_ONE,
        "STACK_DB_PASSWORD": "one-password",
    }.items():
        monkeypatch.setenv(key, value)

    assert main(["create-database"]) == 0
    _connect(STACK_ONE, "one-password", STACK_ONE).close()

    assert main(["drop-database"]) == 0
    assert not admin.execute("SELECT 1 FROM pg_roles WHERE rolname = %s", (STACK_ONE,)).fetchone()
