---
name: session-fork
description: Resume or fork a captured Pi session using its native session file and recorded workspace.
---

Run `python3 ../../scripts/session-report.py SESSION_ID` from this skill directory.
Confirm the cwd, Pi session ID and native `binding.transcript_path` with the person’s
request. Choose an independent terminal for a new seat and switch to the intended cwd.

- Resume the same conversation with `pi --session "/path/to/native-session.jsonl"`.
- Branch with `pi --fork "/path/to/native-session.jsonl" --name "branch name"`.
  Give the new seat its assignment after launch so restoring it cannot repeat that prompt.

Verify the new session ID and binding. On Pi versions exposing the parent in the session
header, the new capture's session-start journal entry includes `parent_session_file`.
Return the result, evidence and remaining decision to the requesting seat. If the
native file is unavailable, reconstruct a handoff from the sanitized archive.
