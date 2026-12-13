#!/usr/bin/env python3
"""Codex wire-format adapter and durable rollout archive (stdlib only)."""
import base64
import binascii
import contextlib
import fcntl
import hashlib
import json
import os
from pathlib import Path
import re
import sqlite3
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent
CODEX_HOME = Path(os.environ.get("CODEX_HOME", str(Path.home() / ".codex")))
SAFE_ID = re.compile(r"^[A-Za-z0-9_-]+$")
PROPOSED_PLAN = re.compile(r"<proposed_plan>\s*(.*?)\s*</proposed_plan>", re.S)


def dumps(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))


def sanitize(data):
    return subprocess.run(["bash", str(HERE.parent / "secret_capture_sanitizer.sh"),
                           "--stream"], input=data, stdout=subprocess.PIPE, check=True).stdout


def atomic(path, data):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=path.parent, prefix="." + path.name)
    try:
        with os.fdopen(fd, "wb") as out:
            out.write(data)
        os.replace(tmp, path)
    finally:
        with contextlib.suppress(FileNotFoundError):
            os.unlink(tmp)


def thread_row(sid):
    # This optional lookup tolerates schema upgrades and never writes Codex's DB.
    for db in sorted(CODEX_HOME.glob("state_*.sqlite"), reverse=True):
        try:
            with contextlib.closing(sqlite3.connect(db.as_uri() + "?mode=ro", uri=True, timeout=.2)) as conn:
                conn.row_factory = sqlite3.Row
                row = conn.execute("select * from threads where id = ?", (sid,)).fetchone()
                if row:
                    return dict(row)
        except sqlite3.Error:
            continue
    return {}


def normalize(data):
    sid = data.get("session_id", "")
    if not isinstance(sid, str) or not SAFE_ID.fullmatch(sid):
        return None
    data.setdefault("prompt_id", data.get("turn_id"))
    ti = data.get("tool_input")
    if isinstance(ti, str):
        ti = {"command": ti}
    if not isinstance(ti, dict):
        ti = {}
    if "cmd" in ti and "command" not in ti:
        ti["command"] = ti["cmd"]
    if isinstance(ti.get("command"), list):
        import shlex
        ti["command"] = shlex.join(ti["command"])
    ti.setdefault("command", ti.get("patch", ""))
    data["tool_input"] = ti
    name = data.get("tool_name", "")
    if name in ("exec_command", "shell", "shell_command"):
        data["tool_name"] = "Bash"
    response = data.get("tool_response")
    text = response if isinstance(response, str) else ""
    if isinstance(response, dict):
        text = "\n".join(str(response[k]) for k in ("stdout", "stderr", "output") if k in response)
        if isinstance(response.get("content"), list):
            text += "\n" + "\n".join(c.get("text", "") for c in response["content"] if isinstance(c, dict))
        if "stdout" not in response and text:
            response = {**response, "stdout": text}
    elif response is not None:
        response = {"stdout": text}
    if response is not None:
        data["tool_response"] = response
    status = response.get("exit_code", response.get("exitCode")) if isinstance(response, dict) else None
    match = re.search(r"(?:Process exited with code|Process exit code:|exit code[: ]+)\s*(-?\d+)", text)
    if status is None and match:
        status = int(match[1])
    failed = (status is not None and str(status) not in ("0", "success"))
    failed |= bool(isinstance(response, dict) and response.get("isError"))
    data["codex_tool_exit_code"] = status
    data["codex_tool_failed"] = failed
    return data


IMAGE_TYPES = {"image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "image/webp": "webp"}
MAX_IMAGE_BYTES = 16 * 1024 * 1024


def prompt_images(chunk, output, offset, index_size):
    """Use the user message's inline bytes. Paths and URLs mentioned in a rollout are never opened."""
    index = output / "_codex_images.jsonl"
    rows = []
    for line in chunk.splitlines(keepends=True) if b'"input_image"' in chunk else ():
        start = offset
        offset += len(line)
        if b'"input_image"' not in line:
            continue
        try:
            record = json.loads(line)
        except ValueError:
            continue
        if not isinstance(record, dict) or record.get("type") != "response_item":
            continue
        msg = record.get("payload")
        if not isinstance(msg, dict) or msg.get("role") != "user" or msg.get("type") != "message":
            continue
        meta = msg.get("internal_chat_message_metadata_passthrough") or {}
        content = msg.get("content")
        if not isinstance(content, list) or not isinstance(meta, dict):
            continue
        message_id = msg.get("id")
        if not isinstance(message_id, str) or not SAFE_ID.fullmatch(message_id) or len(message_id) > 160:
            message_id = f"message-{start}"
        texts = [c["text"] for c in content if isinstance(c, dict) and c.get("type") == "input_text"
                 and isinstance(c.get("text"), str) and not c["text"].startswith(("<image ", "</image>"))]
        kinds = meta.get("content_item_kinds") or []
        images = [block for i, block in enumerate(content)
                  if isinstance(block, dict) and block.get("type") == "input_image"
                  and (i >= len(kinds) or kinds[i] == "user.image")]
        for position, block in enumerate(images, start=1):
            row = {"session_id": output.name, "message_uuid": message_id, "prompt_id": meta.get("turn_id"),
                   "prompt_text": " ".join(texts)[:240], "layout": 2, "index": position, "count": len(images), "position": position, "read_from": "rollout"}
            url = block.get("image_url")
            header, _, encoded = url.partition(",") if isinstance(url, str) else ("", "", "")
            media = header.removeprefix("data:").removesuffix(";base64")
            if header != f"data:{media};base64" or media not in IMAGE_TYPES:
                row["note"] = "unsupported or external image"
            elif len(encoded) > 4 * ((MAX_IMAGE_BYTES + 2) // 3):
                row["note"] = "image exceeds 16 MiB"
            else:
                try:
                    data = base64.b64decode(encoded, validate=True)
                except (ValueError, binascii.Error):
                    data = b""
                if data and len(data) <= MAX_IMAGE_BYTES:
                    path = Path("images") / message_id / f"{position:02d}-image.{IMAGE_TYPES[media]}"
                    atomic(output / path, data)
                    row.update(path=str(path), media_type=media, kept_from="rollout", bytes=len(data), sha256=hashlib.sha256(data).hexdigest())
                else:
                    row["note"] = "empty or invalid image data"
            rows.append(dumps(row))
    if rows or index.exists() and index.stat().st_size != index_size:
        # A replay after a crash drops the uncommitted suffix before appending it again.
        existing = index.read_bytes()[:index_size] if index_size else b""
        addition = sanitize(("\n".join(rows) + "\n").encode()) if rows else b""
        atomic(index, existing + addition)
    return index.stat().st_size if index.exists() else 0


def archive_jsonl(src, dest, capture_images=False):
    """Append sanitized complete lines; recopy on truncation/replacement/copy damage."""
    src, dest = Path(src), Path(dest)
    if not src.is_file() or src.resolve() == dest.resolve():
        return
    dest.parent.mkdir(parents=True, exist_ok=True)
    state = dest.with_name("." + dest.name + ".offset.json")
    stat = src.stat()
    offset = 0
    old = {}
    with contextlib.suppress(OSError, ValueError):
        old = json.loads(state.read_text())
    if (not dest.is_symlink() and dest.is_file() and old.get("inode") == stat.st_ino
            and old.get("device") == stat.st_dev and old.get("size") == dest.stat().st_size
            and 0 <= old.get("offset", -1) <= stat.st_size):
        offset = old["offset"]
    if capture_images:
        index = dest.parent / "_codex_images.jsonl"
        if "images_size" not in old or (index.stat().st_size if index.exists() else 0) < old["images_size"]:
            offset = 0
    with src.open("rb") as source:
        if offset and old.get("head_sha"):
            head = source.read(min(offset, 4096))
            if hashlib.sha256(head).hexdigest() != old["head_sha"]:
                offset = 0
        if offset and old.get("tail_sha"):
            source.seek(max(0, offset - 4096))
            if hashlib.sha256(source.read(min(offset, 4096))).hexdigest() != old["tail_sha"]:
                offset = 0
        if offset:
            source.seek(offset - 1)
            if source.read(1) != b"\n":
                offset = 0
        source.seek(offset)
        chunk = source.read()
    chunk = chunk[:chunk.rfind(b"\n") + 1]
    if not chunk and (offset or not old or old.get("offset") == 0):
        return
    derived = {}
    if capture_images:
        derived["images_size"] = prompt_images(chunk, dest.parent, offset, old["images_size"] if offset else 0)
    clean = sanitize(chunk)
    if offset:
        with dest.open("ab") as out:
            out.write(clean)
    else:
        atomic(dest, clean)
    with src.open("rb") as source:
        end = offset + len(chunk)
        head_sha = hashlib.sha256(source.read(min(end, 4096))).hexdigest()
        source.seek(max(0, end - 4096))
        tail_sha = hashlib.sha256(source.read(min(end, 4096))).hexdigest()
    atomic(state, dumps({"offset": offset + len(chunk), "size": dest.stat().st_size, "head_sha": head_sha,
                         "inode": stat.st_ino, "device": stat.st_dev, "tail_sha": tail_sha, **derived}).encode())


def archive(transcript, output, agent_id=None):
    output = Path(output)
    output.mkdir(parents=True, exist_ok=True)
    with (output / ".archive.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        dest = output / "_transcript_final.jsonl"
        if agent_id:
            if not SAFE_ID.fullmatch(agent_id):
                return
            dest = output / "agents" / (agent_id + ".transcript.jsonl")
        archive_jsonl(transcript, dest, capture_images=not agent_id)
        if not dest.is_file():
            return
        todos(dest, output, agent_id)
        if agent_id:
            return
        # SessionStart sweeps every retained rollout. Rebuild the derived files only
        # when the sanitized archive changed or a previous rebuild was interrupted.
        marker = output / ".codex-derived.json"
        info = dest.stat()
        generation = [info.st_ino, info.st_size, info.st_mtime_ns]
        outputs = ["_codex_transcript_latest.jsonl", "_responses_progressive.jsonl", "_codex_responses_progressive.jsonl"]
        with contextlib.suppress(OSError, ValueError):
            state = json.loads(marker.read_text())
            if state == [generation, [(output / name).stat().st_size for name in outputs]]:
                return
        # Preserve both legacy names without another full sanitization pass.
        atomic(output / "_codex_transcript_latest.jsonl", dest.read_bytes())
        progressive = bytearray()
        with dest.open("rb") as lines:
            for line in lines:
                try:
                    record = json.loads(line)
                except ValueError:
                    continue
                payload = record.get("payload", {})
                if ((record.get("type") == "event_msg" and payload.get("type") == "agent_message")
                        or (record.get("type") == "response_item" and payload.get("type") == "message"
                            and payload.get("role") == "assistant")):
                    progressive.extend(line)
        for name in ("_responses_progressive.jsonl", "_codex_responses_progressive.jsonl"):
            atomic(output / name, progressive)
        plans(dest, output)
        atomic(marker, dumps([generation, [(output / name).stat().st_size for name in outputs]]).encode())



def turn_plan(transcript, turn):
    """The plan one turn proposed, read from the live rollout at Stop: its Plan item, else the
    <proposed_plan> block of its assistant message. Unsanitized; the caller sanitizes."""
    found = block = ""
    with contextlib.suppress(OSError), Path(transcript).open("rb") as lines:
        for line in lines:
            if b"Plan" not in line and b"proposed_plan" not in line:
                continue
            try:
                record = json.loads(line)
            except ValueError:
                continue
            payload = record.get("payload")
            if not isinstance(payload, dict):
                continue
            item = payload.get("item") or {}
            if payload.get("type") == "item_completed" and payload.get("turn_id") == turn \
                    and isinstance(item, dict) and item.get("type") == "Plan":
                found = item.get("text") or found
            elif payload.get("type") == "message" and payload.get("role") == "assistant" and \
                    (payload.get("internal_chat_message_metadata_passthrough") or {}).get("turn_id") == turn:
                text = "".join(c.get("text", "") for c in payload.get("content") or [] if isinstance(c, dict))
                match = PROPOSED_PLAN.search(text)
                block = match[1] if match else block
    return found or block


def plans(transcript, output):
    """Keep each Plan Mode plan as plans/session_<id>_<yyMMddHHmm>.md, the Claude plugin's name.

    Codex holds a proposed plan as its own rollout item (event_msg item_completed, item type
    Plan) and leaves it out of the Stop hook's last_assistant_message. An assistant message
    carrying a <proposed_plan> block stands in when a turn has no Plan item. The transcript
    read here is the sanitized archive, so nothing unsanitized reaches plans/.
    """
    found = {}
    sid = output.name
    with Path(transcript).open("rb") as lines:
        for line in lines:
            try:
                record = json.loads(line)
            except ValueError:
                continue
            payload = record.get("payload") or {}
            if not isinstance(payload, dict):
                continue
            item = payload.get("item") or {}
            if record.get("type") == "event_msg" and payload.get("type") == "item_completed" \
                    and isinstance(item, dict) and item.get("type") == "Plan" and item.get("text"):
                turn = payload.get("turn_id") or ""
                found[turn] = {"plan_id": item.get("id") or turn + "-plan", "turn_id": turn,
                               "text": item["text"], "at": record.get("timestamp"), "source": "codex Plan item"}
            elif record.get("type") == "response_item" and payload.get("type") == "message" \
                    and payload.get("role") == "assistant":
                text = "".join(c.get("text", "") for c in payload.get("content") or [] if isinstance(c, dict))
                match = PROPOSED_PLAN.search(text)
                meta = payload.get("internal_chat_message_metadata_passthrough") or {}
                turn = meta.get("turn_id") or payload.get("id") or ""
                if match and turn not in found:
                    found[turn] = {"plan_id": turn + "-plan", "turn_id": turn, "text": match[1],
                                   "at": record.get("timestamp"), "source": "codex <proposed_plan> block"}
    if not found:
        return
    index = output / "_codex_plans.jsonl"
    with (output / ".plans.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        kept = set()
        with contextlib.suppress(OSError):
            for line in index.read_text().splitlines():
                with contextlib.suppress(ValueError):
                    kept.add(json.loads(line).get("plan_id"))
        for plan in found.values():
            if plan["plan_id"] in kept or not SAFE_ID.fullmatch(plan["plan_id"]):
                continue
            import datetime
            try:
                when = datetime.datetime.fromisoformat(plan["at"].replace("Z", "+00:00")).astimezone()
            except (AttributeError, ValueError):
                when = datetime.datetime.now().astimezone()
            stem = "session_%s_%s" % (sid, when.strftime("%y%m%d%H%M"))
            path, n = output / "plans" / (stem + ".md"), 2
            while path.exists():
                path, n = output / "plans" / ("%s-%d.md" % (stem, n)), n + 1
            head = "---\nsession_id: %s\nturn_id: %s\nplan_id: %s\ntimestamp: %s\nharness: codex\nsource: %s\n---\n\n" % (
                sid, plan["turn_id"], plan["plan_id"], when.isoformat(timespec="seconds"), plan["source"])
            atomic(path, (head + plan["text"].rstrip("\n") + "\n").encode())
            entry = {"session_id": sid, "turn_id": plan["turn_id"], "plan_id": plan["plan_id"],
                     "path": str(path.relative_to(output)), "chars": len(plan["text"]),
                     "source": plan["source"], "planned_at": when.isoformat(timespec="seconds")}
            with index.open("ab") as out:
                out.write((dumps(entry) + "\n").encode())


UPDATE_PLAN_CALL = re.compile(r"\bupdate_plan\s*\(\s*")


def _js_literal(src, i):
    """The balanced {...} or [...] that starts at src[i], strings skipped; None when unbalanced."""
    if i >= len(src) or src[i] not in "{[":
        return None
    depth, j, quote = 0, i, None
    while j < len(src):
        c = src[j]
        if quote:
            if c == "\\":
                j += 2
                continue
            if c == quote:
                quote = None
        elif c in "\"'`":
            quote = c
        elif c in "{[":
            depth += 1
        elif c in "}]":
            depth -= 1
            if depth == 0:
                return src[i:j + 1]
        j += 1
    return None


def _js_to_json(lit):
    """A JavaScript object literal of constants as data. ValueError when it names a variable or
    interpolates a template, which only running the script would resolve."""
    out, j, n = [], 0, len(lit)
    while j < n:
        c = lit[j]
        if c in "\"'":
            k, buf = j + 1, []
            while k < n and lit[k] != c:
                if lit[k] == "\\" and k + 1 < n:
                    buf.append("'" if lit[k + 1] == "'" else lit[k:k + 2])
                    k += 2
                    continue
                buf.append('\\"' if lit[k] == '"' else lit[k])
                k += 1
            out.append('"' + "".join(buf) + '"')
            j = k + 1
        elif c == "`":
            k = lit.find("`", j + 1)
            if k < 0 or "${" in lit[j + 1:k]:
                raise ValueError("template literal")
            out.append(json.dumps(lit[j + 1:k]))
            j = k + 1
        elif c.isalpha() or c in "_$":
            k = j
            while k < n and (lit[k].isalnum() or lit[k] in "_$"):
                k += 1
            word, m = lit[j:k], k
            while m < n and lit[m].isspace():
                m += 1
            if m < n and lit[m] == ":":
                out.append(json.dumps(word))
            elif word in ("true", "false", "null"):
                out.append(word)
            else:
                raise ValueError("names %s" % word)
            j = k
        else:
            out.append(c)
            j += 1
    return json.loads(re.sub(r",\s*([}\]])", r"\1", "".join(out)))


def _plan_entry(args):
    steps = args.get("plan") if isinstance(args, dict) else None
    if not isinstance(steps, list):
        return None
    items = [{"text": s.get("step") or s.get("text") or "", "status": s.get("status") or "pending"}
             for s in steps if isinstance(s, dict)]
    entry = {"op": "replace", "items": items}
    if isinstance(args.get("explanation"), str) and args["explanation"]:
        entry["explanation"] = args["explanation"]
    return entry


def todos(transcript, output, agent_id=None):
    """Index each update_plan call of a rollout in _codex_todos.jsonl, one line per call.

    update_plan is Codex's TODO checklist: every call carries the whole list, steps with their
    status, and an optional explanation. Codex runs it without tool hooks, so the rollout is its
    only trace: a function_call named update_plan, or in code mode a `tools.update_plan({...})`
    inside an exec call's JavaScript, read here as data when its argument is a literal. A call
    whose argument only running the script would give is listed as op "unparsed" with an excerpt.
    The transcript read here is the sanitized archive. @miadi/hooks-interpreter folds the lines.
    """
    output = Path(output)
    transcript = Path(transcript)
    state = output / (".todos.%s.state" % (agent_id or "main"))
    info = transcript.stat()
    generation = dumps([info.st_ino, info.st_size, info.st_mtime_ns])
    with contextlib.suppress(OSError):
        if state.read_text() == generation:
            return
    found, turn, sid = [], "", output.name
    with transcript.open("rb") as lines:
        for line in lines:
            if b"turn_id" in line or b"update_plan" in line:
                try:
                    record = json.loads(line)
                except ValueError:
                    continue
            else:
                continue
            payload = record.get("payload")
            if not isinstance(payload, dict):
                continue
            turn = payload.get("turn_id") or turn
            if b"update_plan" not in line or record.get("type") != "response_item":
                continue
            call = payload.get("call_id") or payload.get("id") or ""
            base = {"session_id": sid, "at": record.get("timestamp"), "harness": "codex", "tool": "update_plan",
                    "turn_id": turn or None, "list": "plan@" + agent_id if agent_id else "plan",
                    "agent_id": agent_id, "source": "rollout"}
            if payload.get("type") == "function_call" and payload.get("name") == "update_plan":
                try:
                    entry = _plan_entry(json.loads(payload.get("arguments") or "{}"))
                except ValueError:
                    entry = None
                found.append(dict(base, tool_use_id=call, via="function_call",
                                  **(entry or {"op": "unparsed", "call_excerpt": str(payload.get("arguments"))[:400]})))
            elif payload.get("type") == "custom_tool_call" and isinstance(payload.get("input"), str):
                src = payload["input"]
                for k, match in enumerate(UPDATE_PLAN_CALL.finditer(src)):
                    lit = _js_literal(src, match.end())
                    try:
                        entry = _plan_entry(_js_to_json(lit)) if lit else None
                    except ValueError:
                        entry = None
                    found.append(dict(base, tool_use_id=call if k == 0 else "%s-%d" % (call, k + 1),
                                      via=payload.get("name") or "custom_tool_call",
                                      **(entry or {"op": "unparsed", "call_excerpt": src[match.start():match.start() + 400]})))
    index = output / "_codex_todos.jsonl"
    with (output / ".todos.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        kept = set()
        with contextlib.suppress(OSError):
            for line in index.read_text().splitlines():
                with contextlib.suppress(ValueError):
                    kept.add(json.loads(line).get("tool_use_id"))
        fresh = [e for e in found if e["tool_use_id"] and e["tool_use_id"] not in kept]
        if fresh:
            with index.open("ab") as out:
                for entry in fresh:
                    out.write((dumps({k: v for k, v in entry.items() if v is not None}) + "\n").encode())
    atomic(state, generation.encode())


def sweep(root):
    root = Path(root)
    children = []
    for directory in (CODEX_HOME / "sessions", CODEX_HOME / "archived_sessions"):
        if not directory.is_dir():
            continue
        for path in directory.rglob("rollout-*.jsonl"):
            try:
                with path.open() as lines:
                    meta = json.loads(next(lines)).get("payload", {})
                sid = meta.get("id", "")
                if not SAFE_ID.fullmatch(sid):
                    continue
                if (root / sid).is_dir():
                    archive(path, root / sid)
                source = meta.get("source", {})
                spawn = source.get("subagent", {}).get("thread_spawn", {}) if isinstance(source, dict) else {}
                parent = spawn.get("parent_thread_id", meta.get("parent_thread_id", ""))
                if isinstance(parent, str) and SAFE_ID.fullmatch(parent) and (root / parent).is_dir():
                    children.append((path, root / parent, sid, meta))
            except (OSError, ValueError, StopIteration, AttributeError):
                continue
    for path, parent, sid, meta in children:
        archive(path, parent, sid)
        atomic(parent / "agents" / (sid + ".meta.json"), sanitize(dumps(meta).encode()) + b"\n")


def publications(data, output):
    """Record URLs returned by explicit GitHub connector writes; ignore read tools."""
    name = data.get("tool_name", "")
    if data.get("codex_tool_failed") or not re.search(
            r"github_(?:create_(?:issue|pull_request|release)|add_(?:issue_comment|comment_to_issue)|"
            r"update_(?:issue|pull_request|issue_comment)|submit_review|merge_pull_request)$", name):
        return
    found = set()

    def visit(value):
        if isinstance(value, dict):
            for key, child in value.items():
                if key in ("url", "html_url") and isinstance(child, str) and re.fullmatch(
                        r"https://github.com/[\w.-]+/[\w.-]+/(?:issues/\d+|pull/\d+|releases/tag/[^\s]+)(?:#[\w-]+)?", child):
                    found.add(child)
                elif key == "text" and isinstance(child, str):
                    with contextlib.suppress(ValueError):
                        visit(json.loads(child))
                else:
                    visit(child)
        elif isinstance(value, list):
            for child in value:
                visit(child)

    visit(data.get("tool_response"))
    output = Path(output)
    with (output / ".publications.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        for url in sorted(found):
            kind = "pr" if "/pull/" in url else "release" if "/releases/" in url else "issue"
            if "#" in url:
                kind += "-comment"
            entry = {key: data.get(key) for key in ("session_id", "tool_use_id", "tool_name", "prompt_id", "agent_id")}
            entry.update(kind=kind, url=url, source="tool_response", action=name)
            with (output / "_codex_publications.jsonl").open("ab") as index:
                index.write(sanitize(dumps(entry).encode()) + b"\n")


def main():
    mode, *args = sys.argv[1:]
    if mode == "name":
        row = thread_row(args[0])
        name = row.get("name") or row.get("agent_nickname") or row.get("title") or os.environ.get("MIADI_SESSION_NAME")
        print(dumps({"name": name, "source": "codex-thread", "since": None, "former": []} if name else None))
    elif mode == "normalize":
        try:
            data = json.load(sys.stdin)
            normalized = normalize(data) if isinstance(data, dict) else None
        except (ValueError, TypeError):
            normalized = None
        if normalized:
            print(dumps(normalized))
    elif mode == "archive":
        archive(*args)
    elif mode == "sweep":
        sweep(*args)
    elif mode == "todos":
        todos(*args)
    elif mode == "turn-plan":
        sys.stdout.write(turn_plan(*args))
    elif mode == "publications":
        publications(json.load(sys.stdin), args[0])
    elif mode == "patch-paths":
        data = json.load(sys.stdin)
        patch = data.get("tool_input", {}).get("command", "")
        cwd = data.get("cwd") or os.getcwd()
        for line in patch.splitlines():
            match = re.match(r"\*\*\* (?:Add File|Update File|Move to): (.+)$", line)
            if match:
                print(str(Path(cwd, match[1]).resolve()))


if __name__ == "__main__":
    main()
