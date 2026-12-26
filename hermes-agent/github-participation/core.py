"""Verified-comment participation; only the engine can authorize an effect."""

import hashlib
import json
import re
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Callable, Iterable

from markdown_it import MarkdownIt

from .ledger import ledger

REPO = r"[A-Za-z0-9][A-Za-z0-9-]{0,38}/[A-Za-z0-9_.-]{1,100}"
LOGIN = r"[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?"
MAX_REPLY = 12000
MARKDOWN = MarkdownIt("commonmark").disable("text_join")


class BoundaryError(RuntimeError):
    """An operator-facing error whose message contains no remote content or secrets."""


def instant(value):
    if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z", value):
        raise ValueError("expected a UTC timestamp")
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


@dataclass(frozen=True)
class Pointer:
    repo: str
    issue: int
    comment: int

    @classmethod
    def parse(cls, url):
        match = re.fullmatch(rf"https://github\.com/({REPO})/issues/([1-9][0-9]{{0,17}})#issuecomment-([1-9][0-9]{{0,17}})", url)
        if not match or match[1].split("/")[1] in {".", ".."}:
            raise BoundaryError("Expected a canonical GitHub issue comment URL")
        return cls(match[1], int(match[2]), int(match[3]))

    @property
    def url(self):
        return f"https://github.com/{self.repo}/issues/{self.issue}#issuecomment-{self.comment}"


@dataclass(frozen=True)
class Policy:
    enabled: bool
    agent: int
    login: str
    floor: datetime
    repositories: dict
    grants: dict
    repository_floors: dict | None = None


@dataclass(frozen=True)
class Comment:
    repo_id: int
    repo: str
    issue: int
    id: int
    actor: int
    actor_type: str
    state: str
    pull_request: bool
    created: str
    updated: str
    body: str
    title: str = ""
    issue_body: str = ""
    issue_id: int = 0

    @property
    def order(self):
        return instant(self.created), self.id

    @property
    def version(self):
        facts = (self.repo_id, self.issue_id, self.issue, self.id, self.actor, self.created,
                 self.updated, self.body, self.title, self.issue_body)
        return hashlib.sha256(json.dumps(facts, ensure_ascii=True).encode()).hexdigest()


@dataclass(frozen=True)
class Turn:
    session: str
    body: str


@dataclass(frozen=True)
class Reply:
    id: int
    actor: int
    body: str


def directly_mentions(body, login):
    # Parse blocks before inline text: a nested quotation or code block is never an invitation.
    mention = re.compile(rf"(?<![\w@./-])@{re.escape(login)}(?![\w@/-]|\.[\w])", re.I | re.ASCII)
    quote = 0
    # Retain escape/entity tokens separately from literal mention text.
    for block in MARKDOWN.parse(body):
        quote += (block.type == "blockquote_open") - (block.type == "blockquote_close")
        if quote or block.type != "inline" or any(t.type == "html_inline" for t in block.children):
            continue
        link = 0
        for token in block.children:
            link += (token.type == "link_open") - (token.type == "link_close")
            if not link and token.type == "text" and mention.search(token.content):
                return True
    return False


@dataclass
class Engine:
    directory: Path
    load_policy: Callable[[], Policy]
    fetch: Callable[[Pointer, Policy], Comment]
    run: Callable[[Comment, str | None], Turn]
    check_writer: Callable[[Comment, Policy], None]
    post: Callable[[Comment, str], int]
    read_reply: Callable[[Comment, int], Reply]
    replies: Callable[[Comment], Iterable[Reply]]
    redact: Callable[[str], str]
    paused: Callable[[], bool]

    def _policy(self, pointer):
        policy = self.load_policy()
        if not policy.enabled or self.paused() or pointer.repo.lower() not in policy.repositories:
            return None
        return policy

    def _eligible(self, pointer, source, policy):
        repo = pointer.repo.lower()
        floor = max(policy.floor, (policy.repository_floors or {}).get(repo, policy.floor))
        return (source.repo.lower() == repo and source.repo_id == policy.repositories[repo]
                and source.issue == pointer.issue and source.id == pointer.comment
                and source.actor_type == "User" and source.actor != policy.agent
                and repo in policy.grants.get(source.actor, ()) and source.state == "open"
                and not source.pull_request and source.order[0] >= floor)

    def _admit(self, pointer, source, policy, thread):
        if not self._eligible(pointer, source, policy):
            return None
        if thread and thread[0] is not None and source.order <= (instant(thread[1]), thread[2]):
            return None
        if directly_mentions(source.body, policy.login):
            return "mention"
        return "conversation" if thread and thread[0] is not None else None

    def handle(self, pointer, *, apply=False):
        policy = self._policy(pointer)
        if not policy:
            return {"status": "denied"}
        with ledger(self.directory, write=apply) as db:
            return self._handle(db, pointer, apply)

    def _handle(self, db, pointer, apply):
        policy = self._policy(pointer)
        if not policy:
            return {"status": "denied"}
        source = self.fetch(pointer, policy)
        if (source.repo_id, source.repo.lower(), source.issue, source.id) != (
                policy.repositories[pointer.repo.lower()], pointer.repo.lower(), pointer.issue, pointer.comment):
            return {"status": "denied"}
        key = f"{policy.agent}:{source.repo_id}:{source.issue}"
        prior = db.execute("SELECT state, reply FROM events WHERE thread = ? AND source = ?",
                           (key, source.id)).fetchone()
        if prior:
            state, reply = prior
            return self._result(pointer, {"generating": "generation_unknown", "publishing": "publication_unknown"}.get(state, state), reply)
        thread = db.execute("SELECT session, last_created, last_source FROM threads WHERE key = ?", (key,)).fetchone()
        reason = self._admit(pointer, source, policy, thread)
        if not reason:
            return {"status": "denied"}
        if db.execute("SELECT 1 FROM events WHERE thread = ? AND state != 'complete' LIMIT 1", (key,)).fetchone():
            return {"status": "held"}
        self.check_writer(source, policy)
        if not apply:
            return {"status": "eligible", "reason": reason}
        # Refresh admission just before generation: verification of the writer can block on network I/O.
        fresh = self._policy(pointer)
        if not fresh or fresh != policy:
            return {"status": "denied"}
        session = thread[0] if thread else None
        marker = f"<!-- github-participation:{policy.agent}:{source.repo_id}:{source.issue}:{source.id} -->"
        with db:
            db.execute("INSERT INTO events(thread, source, state, version, marker, reason) VALUES (?, ?, 'generating', ?, ?, ?)",
                       (key, source.id, source.version, marker, reason))
        try:
            turn = self.run(source, session)
            if not valid_turn(turn, session):
                raise BoundaryError("Invalid or mismatched Hermes terminal result")
            redacted = self.redact(turn.body).strip()
            if not redacted or len(redacted.encode()) > MAX_REPLY or "<!-- github-participation:" in redacted:
                raise BoundaryError("Unsafe or oversized Hermes response")
        except BoundaryError:
            return {"status": "generation_unknown"}
        submitted = f"{redacted}\n\n{marker}"
        with db:
            db.execute("INSERT INTO threads VALUES (?, ?, ?, ?) ON CONFLICT(key) DO UPDATE SET "
                       "last_created=excluded.last_created, last_source=excluded.last_source",
                       (key, turn.session, source.created, source.id))
            db.execute("UPDATE events SET state='ready', body=? WHERE thread=? AND source=?",
                       (submitted, key, source.id))
        return self._publish(db, pointer, source, policy, key, marker, submitted)

    def _publish(self, db, pointer, source, policy, key, marker, submitted):
        try:
            fresh = self._policy(pointer)
            if not fresh or (fresh.agent, fresh.login) != (policy.agent, policy.login):
                return self._cancel(db, key, source.id)
            existing = self._matching(source, marker, submitted, policy.agent)
            current = self.fetch(pointer, fresh)
            if not self._eligible(pointer, current, fresh) or current.version != source.version:
                return self._cancel(db, key, source.id)
            self.check_writer(current, fresh)
            if self._policy(pointer) != fresh:
                return self._cancel(db, key, source.id)
        except BoundaryError:
            return {"status": "held"}
        with db:
            db.execute("UPDATE events SET state='publishing' WHERE thread=? AND source=?", (key, source.id))
        try:
            reply_id = existing.id if existing else self.post(current, submitted)
            return self._finish(db, pointer, current, key, reply_id, submitted, policy.agent)
        except BoundaryError:
            return {"status": "publication_unknown"}

    def _cancel(self, db, key, source):
        with db:
            db.execute("UPDATE events SET state='cancelled' WHERE thread=? AND source=?", (key, source))
        return {"status": "cancelled"}

    def _matching(self, source, marker, body, agent):
        matches = [reply for reply in self.replies(source) if marker in reply.body.splitlines()]
        if not matches:
            return None
        if len(matches) != 1 or (matches[0].actor, matches[0].body) != (agent, body):
            raise BoundaryError("Conflicting publication marker")
        return matches[0]

    def _finish(self, db, pointer, source, key, reply_id, body, agent):
        result = self.read_reply(source, reply_id)
        if result != Reply(reply_id, agent, body) or type(reply_id) is not int or reply_id <= 0:
            raise BoundaryError("Reply readback did not match")
        with db:
            db.execute("UPDATE events SET state='complete', reply=? WHERE thread=? AND source=?",
                       (reply_id, key, source.id))
        return self._result(pointer, "complete", reply_id)

    def reconcile(self, pointer):
        # Reconciliation verifies an existing effect; it never creates a GitHub comment.
        policy = self._policy(pointer)
        if not policy:
            return {"status": "denied"}
        source = self.fetch(pointer, policy)
        if (source.repo_id, source.repo.lower(), source.issue, source.id) != (
                policy.repositories[pointer.repo.lower()], pointer.repo.lower(), pointer.issue, pointer.comment):
            return {"status": "denied"}
        key = f"{policy.agent}:{source.repo_id}:{source.issue}"
        with ledger(self.directory, write=True) as db:
            row = db.execute("SELECT state, marker, body, reply FROM events WHERE thread=? AND source=?",
                             (key, source.id)).fetchone()
            if not row or row[0] not in {"publishing", "complete"}:
                return {"status": "held"}
            if row[0] == "complete":
                return self._result(pointer, "complete", row[3])
            try:
                reply = self._matching(source, row[1], row[2], policy.agent)
                if reply:
                    return self._finish(db, pointer, source, key, reply.id, row[2], policy.agent)
            except BoundaryError:
                pass
            return {"status": "publication_unknown"}

    @staticmethod
    def _result(pointer, status, reply=None):
        result = {"status": status}
        if reply:
            result["reply"] = Pointer(pointer.repo, pointer.issue, reply).url
        return result


def valid_turn(turn, session):
    return (isinstance(turn.session, str) and re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_-]{0,127}", turn.session)
            and turn.session.lower() != "latest" and (not session or turn.session == session)
            and isinstance(turn.body, str) and turn.body.strip() and len(turn.body.encode()) <= MAX_REPLY)
