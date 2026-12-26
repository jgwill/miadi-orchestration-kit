"""Strict local bootstrap policy. The text list replaces all repository scope."""

import json
import os
import re
import stat
from pathlib import Path

from .core import BoundaryError, LOGIN, REPO, Policy, instant


def private_text(path):
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, encoding="utf-8") as stream:
        info = os.fstat(stream.fileno())
        if not stat.S_ISREG(info.st_mode) or info.st_uid != os.getuid() or info.st_mode & 0o077:
            raise ValueError("private regular file required")
        text = stream.read(128_001)
        if len(text) > 128_000:
            raise ValueError("file exceeds size limit")
        return text


def unique_object(items):
    result = dict(items)
    if len(result) != len(items):
        raise ValueError("duplicate policy key")
    return result


def _repo(name):
    if not isinstance(name, str) or not re.fullmatch(REPO, name) or name.split("/")[1] in {".", ".."}:
        raise ValueError("invalid repository label")
    return name.lower()


def positive_id(value):
    if type(value) is not int or not 0 < value < 10**18:
        raise ValueError("invalid numeric GitHub ID")
    return value


def load(path: Path):
    try:
        doc = json.loads(private_text(path), object_pairs_hook=unique_object)
        if set(doc) != {"enabled", "agent_id", "agent_login", "activated_at", "repositories", "participants"}:
            raise ValueError("unexpected or missing policy fields")
        enabled, login = doc["enabled"], doc["agent_login"]
        if type(enabled) is not bool or not re.fullmatch(LOGIN, login):
            raise ValueError("invalid identity or enablement")
        metadata = {}
        for name, entry in doc["repositories"].items():
            repo = _repo(name)
            if repo in metadata or set(entry) != {"id", "activated_at"}:
                raise ValueError("invalid repository metadata")
            metadata[repo] = (positive_id(entry["id"]), instant(entry["activated_at"]))
        if len({entry[0] for entry in metadata.values()}) != len(metadata):
            raise ValueError("repository ID bound to multiple labels")
        active = {}
        for line in private_text(path.with_name("repositories.txt")).splitlines():
            line = line.strip()
            if line and not line.startswith("#"):
                repo = _repo(line)
                active[repo] = metadata[repo][0]
        grants = {}
        for actor, scopes in doc["participants"].items():
            if not re.fullmatch(r"[1-9][0-9]{0,17}", actor) or not isinstance(scopes, list):
                raise ValueError("invalid numeric participant or scope list")
            grants[int(actor)] = frozenset(_repo(repo) for repo in scopes)
            if not grants[int(actor)] <= metadata.keys():
                raise ValueError("participant scope is missing repository metadata")
        return Policy(enabled, positive_id(doc["agent_id"]), login.lower(), instant(doc["activated_at"]),
                      active, grants, {repo: metadata[repo][1] for repo in active})
    except (OSError, ValueError, TypeError, KeyError, AttributeError) as exc:
        raise BoundaryError("Invalid or unreadable private policy/repositories.txt; participation denied") from exc
