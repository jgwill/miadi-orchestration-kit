---
name: session-continuity
description: Inspect a captured Pi session and trace a prompt through attachments, tools, files and publications for a continuation or exit handoff.
---

Find the exact Pi session ID in its terminal binding or in the native session manager.
From this skill directory run `python3 ../../scripts/session-report.py SESSION_ID`.
The report names the capture root, terminal, latest prompt and reply, and recent evidence.
It also reads captures made by earlier versions. At shutdown, the package saves a local
copy in `_session_inventory.json`. Run the report with `--save` to refresh it.

Join a prompt's event ID to `miadi.prompt_id` in `_pi_observability.jsonl` and to
`prompt_id` in the images, files-written and publications indexes. An older direct-write
record joins through its tool call ID. Follow the indexed copy or snapshot and any
omission note. For a fork, the session-start journal entry can name its native parent file.

For a handoff, give the desired result, the last verified change, where to find it, and
the next action. For an unfinished exit, include the person's reason in their own words.
Use the session-fork skill when the person requests a continuation or branch.
