#!/usr/bin/env python3
"""Read one session's local capture indexes to prepare a continuation or exit handoff."""
import argparse
from collections import deque
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import re
import tempfile

PACKAGE = Path(__file__).resolve().parents[1]
HARNESS = "codex" if (PACKAGE / ".codex-plugin").is_dir() else "pi"


def root():
    keys = ["MIADI_SESSION_DIR", "MIADI_SESSIONDATA_ROOT", "SESSION_DATA_ROOT"]
    if HARNESS == "codex":
        keys.insert(0, "CODEX_SESSIONDATA_ROOT")
    for key in keys:
        if os.environ.get(key):
            return Path(os.environ[key])
    if HARNESS == "pi":
        return Path("/src/_sessiondata") if Path("/src").is_dir() else Path.home() / "_sessiondata"
    if Path("/src/_sessiondata").is_dir():
        return Path("/src/_sessiondata")
    data = Path(os.environ.get("CODEX_HOME", Path.home() / ".codex")) / "miadi-session-observability"
    return Path(os.environ.get("PLUGIN_DATA", data)) / "_sessiondata"


def recent(path, fields, limit=5):
    rows = deque(maxlen=limit)
    count = skipped = 0
    if path.is_file():
        with path.open("rb") as stream:
            for line in stream:
                if not line.endswith(b"\n"):
                    break
                try:
                    record = json.loads(line)
                    if not isinstance(record, dict):
                        raise ValueError()
                except (ValueError, UnicodeError):
                    skipped += 1
                    continue
                rows.append({key: record[key] for key in fields if key in record})
                count += 1
    return {"count": count, "recent": list(rows), **({"invalid_lines": skipped} if skipped else {})}


def child_messages(path):
    """Read the sanitized response items once, without counting their event_msg echoes."""
    with path.open("rb") as stream:
        for line in stream:
            if not line.endswith(b"\n"):
                break
            try:
                item = json.loads(line)
            except (ValueError, UnicodeError):
                continue
            if not isinstance(item, dict) or item.get("type") != "response_item":
                continue
            msg = item.get("payload")
            if not isinstance(msg, dict) or msg.get("type") != "message" or msg.get("role") not in ("assistant", "user"):
                continue
            blocks = msg.get("content")
            if not isinstance(blocks, list):
                continue
            text = "\n".join(b["text"] for b in blocks if isinstance(b, dict) and
                             b.get("type") in ("input_text", "output_text", "text") and isinstance(b.get("text"), str))
            if text:
                yield {"at": item.get("timestamp"), "role": msg["role"], "text": text}


def main():
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("session_id")
    args.add_argument("--root", type=Path, default=root())
    args.add_argument("--save", action="store_true", help="atomically refresh _session_inventory.json in this capture")
    if HARNESS == "codex":
        args.add_argument("--child", help="read the user and assistant messages of one indexed child")
    opts = args.parse_args()
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]*", opts.session_id):
        args.error("invalid session ID")
    directory = opts.root / opts.session_id
    if not (directory / f"_{HARNESS}_hooks_all.jsonl").is_file():
        args.error(f"no {HARNESS} capture for {opts.session_id} in {opts.root}")
    child = getattr(opts, "child", None)
    if child:
        if opts.save or not re.fullmatch(r"[A-Za-z0-9_-]+", child):
            args.error("use --child with one native child ID and without --save")
        transcript = directory / "agents" / (child + ".transcript.jsonl")
        if not transcript.is_file():
            args.error(f"no archived transcript for child {child}")
        for message in child_messages(transcript):
            print(json.dumps(message, ensure_ascii=False))
        return
    binding = recent(directory / "_terminal_binding.jsonl",
                     ["agent", "cwd", "event", "name", "team", "episode", "mission", "account_person", "tmux", "transcript_path", "parent_session_file"], 1)
    report = {"session_id": opts.session_id, "harness": HARNESS, "capture_dir": str(directory),
              "observed_at": datetime.now(timezone.utc).isoformat(), "binding": next(iter(binding["recent"]), None)}
    if HARNESS == "pi":
        prompts = recent(directory / "_pi_input.jsonl", ["payload"], 1)
        reply = recent(directory / "_responses_progressive.jsonl", ["payload"], 1)
        # Older captures predate the progressive stream. The canonical journal covers them.
        if not reply["count"] and (directory / "_pi_observability.jsonl").exists():
            with (directory / "_pi_observability.jsonl").open("rb") as stream:
                for line in stream:
                    if line.endswith(b"\n"):
                        try:
                            row = json.loads(line)
                        except (ValueError, UnicodeError):
                            continue
                        if isinstance(row, dict) and row.get("type") == "assistant_message":
                            reply["recent"] = [{"payload": row["payload"]}]
        prompt = next((r["payload"].get("text") for r in prompts["recent"]), None)
        answer = next((r["payload"].get("text") for r in reply["recent"]), None)
    else:
        prompts = recent(directory / "_codex_user_inputs.jsonl", ["prompt"], 1)
        reply = recent(directory / "_codex_AssistantResponse.jsonl", ["last_assistant_message"], 1)
        prompt = next((r.get("prompt") for r in prompts["recent"]), None)
        answer = next((r.get("last_assistant_message") for r in reply["recent"]), None)
    report.update(prompts=prompts["count"], last_prompt=(prompt or "")[:1000], last_reply=(answer or "")[:2000])
    for index, fields in [
        ("files_written", ["prompt_id", "tool_use_id", "tool_call_id", "path", "copy", "snapshot", "note"]),
        ("publications", ["prompt_id", "tool_use_id", "kind", "url", "sha"]),
        ("images", ["prompt_id", "message_uuid", "position", "path", "note"]),
        ("secret_exposures", ["prompt_id", "tool_use_id", "action", "held", "shaped"]),
    ]:
        report[index] = recent(directory / f"_{HARNESS}_{index}.jsonl", fields)
    if HARNESS == "codex":
        report["child_transcripts"] = sorted(str(p.relative_to(directory)) for p in (directory / "agents").glob("*.transcript.jsonl"))
    body = json.dumps(report, ensure_ascii=False, indent=2)
    if opts.save:
        with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=directory, delete=False) as out:
            try:
                out.write(body + "\n")
                out.close()
                os.replace(out.name, directory / "_session_inventory.json")
            finally:
                Path(out.name).unlink(missing_ok=True)
    else:
        print(body)


if __name__ == "__main__":
    main()
