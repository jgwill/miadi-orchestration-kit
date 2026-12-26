"""Private, installation-scoped receipt storage and single-process ownership."""

import fcntl
import os
import sqlite3
import stat
from contextlib import closing, contextmanager

SCHEMA = """
CREATE TABLE IF NOT EXISTS threads (
    key TEXT PRIMARY KEY, session TEXT NOT NULL UNIQUE,
    last_created TEXT NOT NULL, last_source INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS events (
    thread TEXT NOT NULL, source INTEGER NOT NULL, state TEXT NOT NULL,
    version TEXT NOT NULL, marker TEXT NOT NULL, reason TEXT NOT NULL,
    body TEXT, reply INTEGER, PRIMARY KEY (thread, source)
);
PRAGMA user_version = 1;
"""


def ensure_private(directory):
    directory.mkdir(mode=0o700, parents=True, exist_ok=True)
    info = directory.lstat()
    if not stat.S_ISDIR(info.st_mode) or info.st_uid != os.getuid() or info.st_mode & 0o077:
        raise PermissionError("The participation state directory must be owned and private")


@contextmanager
def ledger(directory, *, write):
    database = directory / "participation.sqlite3"
    if not write:
        if database.exists():
            # The writer lock is only needed for work that changes ledger state.
            with closing(sqlite3.connect(database.as_uri() + "?mode=ro", uri=True)) as db:
                yield db
        else:
            with closing(sqlite3.connect(":memory:")) as db:
                db.executescript(SCHEMA)
                yield db
        return
    ensure_private(directory)
    fd = os.open(directory / "observer.lock", os.O_RDWR | os.O_CREAT | os.O_NOFOLLOW, 0o600)
    with os.fdopen(fd, "rb") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        with closing(sqlite3.connect(database)) as db:
            db.execute("PRAGMA synchronous=FULL")
            version, = db.execute("PRAGMA user_version").fetchone()
            if version not in (0, 1):
                raise ValueError("Unsupported participation ledger schema")
            if version == 0:
                database.chmod(0o600)
                db.executescript(SCHEMA)
            yield db
