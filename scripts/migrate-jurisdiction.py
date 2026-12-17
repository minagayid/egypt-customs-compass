"""Apply the jurisdiction migration to an existing staging database.

    python3 scripts/migrate-jurisdiction.py path/to/customs-preview.sqlite

Idempotent: it looks for the jurisdiction column and does nothing when it is already
there. Existing rows are carried over as EG, the only jurisdiction the old contract
could describe, with a licence note that data/schema.sql requires.
"""
import sqlite3
import sys
from pathlib import Path

from tariff_loaders.migrate import migrate, needs_migration


def main(args=None):
    args = sys.argv[1:] if args is None else args
    if len(args) != 1:
        print(__doc__.strip())
        return 2
    path = Path(args[0])
    if not path.exists():
        print(f"no such database: {path}")
        return 2
    with sqlite3.connect(path) as connection:
        applied = migrate(connection)
    print(f"{path}: {'migrated to jurisdiction' if applied else 'already has jurisdiction'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
