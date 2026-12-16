"""Apply the jurisdiction migration to an existing staging database, once."""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MIGRATION = ROOT / "data" / "migrations" / "001-jurisdiction.sql"


def columns(connection, table):
    return {row[1] for row in connection.execute(f"PRAGMA table_info({table})")}


def needs_migration(connection):
    present = columns(connection, "source_release")
    if not present:
        raise ValueError("no source_release table: this is not a staging database")
    return "jurisdiction" not in present


def migrate(connection):
    """Return True when the migration ran, False when it was already applied."""
    if not needs_migration(connection):
        return False
    connection.executescript(MIGRATION.read_text(encoding="utf-8"))
    if needs_migration(connection):
        raise RuntimeError("migration did not add the jurisdiction column")
    if connection.execute("PRAGMA foreign_key_check").fetchone():
        raise RuntimeError("migration left a broken foreign key")
    return True
