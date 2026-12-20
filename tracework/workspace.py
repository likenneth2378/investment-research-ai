"""Project boundaries. No API key, raw upload, UI widget or Python pickle in storage."""

import os
import sqlite3
import time
from contextlib import contextmanager
from pathlib import Path
from typing import Literal
from uuid import uuid4

from pydantic import Field

from .ai import Batch
from .claims import RULES, Claim, extract, findings
from .parse import MAX_CHARS, Document, Record, identity, parse
from .search import Check

SCHEMA = 1
MAX_BYTES = 30 * 1024 * 1024


class Stale(Exception):
    """Deleted, expired, or updated by another tab."""


class Review(Record):
    status: Literal["open", "reviewed", "follow_up"] = "open"
    note: str = Field(default="", max_length=4000)


class Project(Record):
    schema_version: Literal[1] = SCHEMA
    rules: str = RULES
    name: str = Field(min_length=1, max_length=100)
    mode: Literal["quick", "standard", "deep"] = "standard"
    docs: list[Document] = Field(default_factory=list, max_length=50)
    claims: list[Claim] = Field(default_factory=list, max_length=20000)
    pairs: list[tuple[str, str, str]] = Field(default_factory=list)
    reviews: dict[str, Review] = Field(default_factory=dict)
    checks: dict[str, Check] = Field(default_factory=dict)
    history: dict[str, list[Check]] = Field(default_factory=dict)
    read_config: tuple[str, str, str, str] | None = None
    imported: dict[str, Check] = Field(default_factory=dict)
    batches: dict[str, Batch] = Field(default_factory=dict)
    errors: list[str] = Field(default_factory=list)
    sample: bool = False

    def remember(self, cid, result):
        previous = self.checks.get(cid)
        if previous and previous.state == "done":
            old = self.history.setdefault(cid, [])
            old.insert(0, previous)
            del old[5:]
        self.checks[cid] = result

    def reindex(self):
        self.pairs = findings(self.claims) if self.mode != "quick" else []

    def add(self, name, data, progress=None):
        key = identity(name, data)
        if any(d.key == key for d in self.docs):
            return "cached"
        if len(self.docs) >= 50:
            raise ValueError("50 files")
        doc = parse(name, data, progress)
        self.add_document(doc)
        return "added"

    def add_document(self, doc):
        if any(d.key == doc.key for d in self.docs):
            raise ValueError("duplicate key")
        if sum(len(u.text) for d in [*self.docs, doc] for u in d.units) > MAX_CHARS:
            raise ValueError("project too large")
        claims = extract(doc)
        if len(self.claims) + len(claims) > 20000:
            raise ValueError("claim limit")
        if not claims and "No candidates / 未识别到陈述" not in doc.notices:
            doc.notices.append("No candidates / 未识别到陈述")
        self.docs.append(doc)
        self.claims.extend(claims)
        self.reindex()

    def remove(self, key):
        self.docs = [d for d in self.docs if d.key != key]
        self.claims = [c for c in self.claims if c.doc != key]
        active = {c.id for c in self.claims}
        for mapping in (self.reviews, self.checks, self.imported, self.history):
            for k in set(mapping) - active:
                del mapping[k]
        self.batches = {k: v for k, v in self.batches.items() if set(v.ids) <= active}
        self.reindex()

    def dump(self):
        data = self.model_dump_json().encode()
        if len(data) > MAX_BYTES:
            raise ValueError("30 MiB project limit")
        return data


def restore(data):
    if len(data) > MAX_BYTES:
        raise ValueError("import size")
    src = Project.model_validate_json(data)
    if src.rules != RULES:
        raise ValueError("rules version")
    p = Project(name=src.name, mode=src.mode, sample=src.sample, errors=src.errors)
    for doc in src.docs:
        p.add_document(doc)
    ids = {c.id for c in p.claims}
    if not (set(src.reviews) | set(src.checks) | set(src.imported)) <= ids:
        raise ValueError("unknown claim")
    p.reviews = src.reviews
    # Untrusted exports cannot seed verified search results, model responses or source anchors.
    p.imported = {**src.imported, **src.checks}
    # Also preserve earlier runs as snapshots. They are never live lookup results.
    p.history = {cid: runs[:5] for cid, runs in src.history.items() if cid in ids}
    return p


def new_id():
    return uuid4().hex


class Store:
    """Short SQLite transactions and compare-and-swap, also used in-memory for guests."""

    def __init__(self, owner, path=None, keep_days=30):
        if not owner:
            raise ValueError("no identity")
        self.owner = owner
        self.path = path
        self.memory = None
        if path is None:
            self.memory = sqlite3.connect(":memory:", check_same_thread=False)
        else:
            path = Path(path)
            path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
            path.touch(mode=0o600, exist_ok=True)
        with self.db() as db:
            db.execute("""CREATE TABLE IF NOT EXISTS projects (
                owner TEXT, id TEXT, rev INTEGER, updated REAL, name TEXT, body BLOB,
                PRIMARY KEY(owner,id))""")
            if self.path and keep_days:
                db.execute(
                    "DELETE FROM projects WHERE updated < ?",
                    (time.time() - keep_days * 86400,),
                )

    @contextmanager
    def db(self):
        conn = self.memory or sqlite3.connect(self.path, timeout=5)
        try:
            with conn:
                conn.execute("PRAGMA secure_delete=ON")
                yield conn
        finally:
            if self.memory is None:
                conn.close()

    def listing(self):
        with self.db() as db:
            return db.execute(
                "SELECT id,name,rev,updated FROM projects WHERE owner=? ORDER BY updated DESC",
                (self.owner,),
            ).fetchall()

    def get(self, pid):
        with self.db() as db:
            row = db.execute(
                "SELECT body,rev FROM projects WHERE owner=? AND id=?",
                (self.owner, pid),
            ).fetchone()
        if not row:
            raise Stale()
        p = Project.model_validate_json(row[0])
        if p.rules != RULES:
            raise ValueError("rules version")
        return p, row[1]

    def create(self, p):
        pid = new_id()
        with self.db() as db:
            db.execute(
                "INSERT INTO projects VALUES(?,?,?,?,?,?)",
                (self.owner, pid, 1, time.time(), p.name, p.dump()),
            )
        return pid

    def put(self, pid, rev, p):
        with self.db() as db:
            result = db.execute(
                "UPDATE projects SET body=?,name=?,updated=?,rev=rev+1 WHERE owner=? AND id=? AND rev=?",
                (p.dump(), p.name, time.time(), self.owner, pid, rev),
            )
            if not result.rowcount:
                raise Stale()
        return rev + 1

    def delete(self, pid, rev):
        with self.db() as db:
            if not db.execute(
                "DELETE FROM projects WHERE owner=? AND id=? AND rev=?",
                (self.owner, pid, rev),
            ).rowcount:
                raise Stale()


def location():
    return (
        Path(os.environ.get("TRACE_DIR", Path.home() / ".trace")) / "projects.sqlite3"
    )
