"""Profile-bound operator CLI; the only composition point with Hermes APIs."""

import json
import logging
import sqlite3
from pathlib import Path
from urllib.parse import urlsplit

from agent.estop import check_paused
from agent.secret_scope import get_secret
from plugins.plugin_storage import plugin_data_dir

from . import NAME
from .config import load
from .core import BoundaryError, Engine, Pointer
from .github import GitHub, transport
from .ledger import ledger
from .worker import HermesRunner


def _paused():
    return check_paused(NAME, logging.getLogger(__name__))


def _base_url(value):
    if not value:
        return None
    parts = urlsplit(value)
    if (not parts.hostname or parts.username is not None or parts.query or parts.fragment
            or (parts.scheme != "https" and (parts.scheme != "http" or parts.hostname not in {"127.0.0.1", "localhost", "::1"}))):
        raise BoundaryError("Worker model endpoint must use HTTPS or loopback HTTP, with no URL credentials")
    return value


def _command(ctx, args):
    configured = ctx.get_config("policy_file")
    if not configured:
        if args.operation == "status":
            return {"status": "unconfigured"}
        raise BoundaryError("Configure the private policy_file before participation")
    path = Path(configured).expanduser()
    if not path.is_absolute():
        raise BoundaryError("policy_file must be an absolute path")
    directory = plugin_data_dir(NAME) / "private"
    if args.operation == "status":
        policy = load(path)
        with ledger(directory, write=False) as db:
            counts = dict(db.execute("SELECT state, count(*) FROM events GROUP BY state"))
        for durable, reported in (("generating", "generation_unknown"), ("publishing", "publication_unknown")):
            if durable in counts:
                counts[reported] = counts.pop(durable)
        return {"status": "paused" if _paused() else "ready" if policy.enabled else "disabled",
                "repositories": len(policy.repositories), "participants": len(policy.grants), "receipts": counts}
    pointer = Pointer.parse(args.url)
    github = GitHub(transport(lambda: get_secret("GITHUB_PARTICIPATION_READER_TOKEN")),
                    transport(lambda: get_secret("GITHUB_PARTICIPATION_WRITER_TOKEN")))
    def redact(text):
        return ctx.redact_text(text, force=True)
    provider, model = ctx.get_config("worker_provider"), ctx.get_config("worker_model")
    apply = getattr(args, "apply", False)
    if apply and (not isinstance(provider, str) or not provider or not isinstance(model, str) or not model):
        raise BoundaryError("Configure worker_provider and worker_model before applying a turn")
    runner = HermesRunner(directory / "worker", provider or "", model or "", redact,
                          _base_url(ctx.get_config("worker_base_url")))
    engine = Engine(directory, lambda: load(path), github.fetch, runner.run, github.check_writer,
                    github.post, github.read_reply, github.replies, redact, _paused)
    if args.operation == "reconcile":
        return engine.reconcile(pointer)
    return engine.handle(pointer, apply=apply)


def dispatch(ctx, args):
    try:
        result = _command(ctx, args)
    except BoundaryError as exc:
        result = {"status": "error", "reason": str(exc)}
    except BlockingIOError:
        result = {"status": "held", "reason": "Another participation operation owns the ledger"}
    except (OSError, ValueError, TypeError, sqlite3.Error):
        result = {"status": "error", "reason": "Local configuration or receipt store is unavailable"}
    print(json.dumps(result, sort_keys=True))
    if result["status"] in {"error", "held", "generation_unknown", "publication_unknown"}:
        raise SystemExit(2)
