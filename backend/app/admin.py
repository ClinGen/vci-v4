"""Creates and drops a stack's database and login on the shared Postgres server.

Runs as a one-off task in AWS, signed in as the server's admin login:

    python -m app.admin create-database
    python -m app.admin drop-database

The admin connection comes from the standard Postgres variables (PGHOST, PGPORT, PGUSER,
PGPASSWORD, PGDATABASE, PGSSLMODE, PGSSLROOTCERT). The stack comes from:

    STACK_DB_NAME       the stack's database, which is also its login name
    STACK_DB_PASSWORD   the stack's password (create-database only), from the stack's secret
"""

import argparse
import os
import re
import sys

import psycopg
from psycopg import sql

# Long-lived stacks. Dropping one takes a code change reviewed in a pull request.
PROTECTED_DATABASES = frozenset({"vci_dev", "vci_curation_test", "vci_prod"})

_NAME = re.compile(r"^vci_[a-z0-9_]{1,59}$")


def _check_name(name: str) -> None:
    if not _NAME.match(name):
        raise ValueError(f"{name!r} is not a stack database name (vci_ followed by a-z, 0-9, _)")


def create_database(conn: psycopg.Connection, name: str, password: str) -> None:
    """Creates the stack's login and database, or brings them up to date. Safe to rerun."""
    _check_name(name)
    ident = sql.Identifier(name)

    # Send the password already hashed, so the server's statement log (which records
    # CREATE/ALTER ROLE) never holds it in plain text.
    verifier = conn.pgconn.encrypt_password(password.encode(), name.encode(), b"scram-sha-256")
    password_sql = sql.Literal(verifier.decode())

    role_exists = conn.execute("SELECT 1 FROM pg_roles WHERE rolname = %s", (name,)).fetchone()
    if role_exists:
        conn.execute(sql.SQL("ALTER ROLE {} WITH LOGIN PASSWORD {}").format(ident, password_sql))
    else:
        conn.execute(sql.SQL("CREATE ROLE {} WITH LOGIN PASSWORD {}").format(ident, password_sql))

    # The admin login isn't a superuser on RDS. It needs to be a member of the stack's
    # login to create a database owned by it, and later to drop it.
    conn.execute(
        sql.SQL("GRANT {} TO CURRENT_USER WITH INHERIT TRUE, SET TRUE").format(ident)
    )

    db_exists = conn.execute("SELECT 1 FROM pg_database WHERE datname = %s", (name,)).fetchone()
    if not db_exists:
        conn.execute(sql.SQL("CREATE DATABASE {} OWNER {}").format(ident, ident))

    # Only the stack's own login (and the admin) may connect. Postgres lets every login
    # connect to every database unless this is revoked.
    conn.execute(sql.SQL("REVOKE ALL ON DATABASE {} FROM PUBLIC").format(ident))


def drop_database(conn: psycopg.Connection, name: str) -> None:
    """Deletes the stack's database and login. Refuses protected stacks. Safe to rerun."""
    _check_name(name)
    if name in PROTECTED_DATABASES:
        raise ValueError(f"{name} belongs to a protected stack and can't be dropped")
    ident = sql.Identifier(name)

    db_exists = conn.execute("SELECT 1 FROM pg_database WHERE datname = %s", (name,)).fetchone()
    if db_exists:
        # Stop the stack's API from reconnecting, then close the connections it has.
        conn.execute(sql.SQL("ALTER DATABASE {} WITH ALLOW_CONNECTIONS false").format(ident))
        conn.execute(sql.SQL("DROP DATABASE {} WITH (FORCE)").format(ident))
    conn.execute(sql.SQL("DROP ROLE IF EXISTS {}").format(ident))


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m app.admin", description=__doc__.split("\n")[0])
    parser.add_argument("command", choices=["create-database", "drop-database"])
    args = parser.parse_args(argv)

    name = os.environ["STACK_DB_NAME"]
    # An empty connection string makes libpq read the PG* variables.
    with psycopg.connect("", autocommit=True) as conn:
        if args.command == "create-database":
            create_database(conn, name, os.environ["STACK_DB_PASSWORD"])
            print(f"Database and login {name} are ready.")
        else:
            drop_database(conn, name)
            print(f"Database and login {name} are dropped.")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (ValueError, KeyError, psycopg.Error) as error:
        print(f"Error: {error}", file=sys.stderr)
        sys.exit(1)
