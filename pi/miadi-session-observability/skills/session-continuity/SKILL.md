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

## After a reboot

tide brings a Pi pane back from this package's binding line, agent `pi` in
`<sessiondata>/data/terminal_bindings.jsonl`, or from a command line that names its session
(`pi --session <id>`). The rule is `RESUME_RULES["pi"]` in tide's `launchers.py`.

1. Before a reboot, `tide agents list` names the pane `pi` with its session id. A pane
   missing from it will not come back.
2. After tmux restores the panes, `tide agents restore` types `pi <flags> --session <id>` in
   each pane whose Pi was running. The provider, model, thinking, tools, extensions, skills
   and session folder are kept. The prompt, `--print`, `--continue`, `--name` and `--api-key`
   are dropped: a later `/name` survives, and the key, redacted in the line, is never typed.
3. An exited or lost session is not started: its command waits as a note on the pane, and
   `tide agents resume` in that pane brings it back when the person chooses.

`tide agents restore --dry-run --force` prints the plan and writes nothing. Never test a
restore against the shared tmux server.
