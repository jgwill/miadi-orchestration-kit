---
name: session-continuity
description: Inspect a captured Codex session, trace prompts to files and publications, prepare a continuation handoff, or read a parked tmux draft from Chronicle TUI or mctdraft by its miadi-tmux URI.
---

## Parked tmux drafts

When a `miadi-tmux://` link names a draft from Chronicle TUI or `mctdraft`, read its saved
Tide version on the named host as the Unix account in the URI:

```sh
miadi-hooks-interpret draft 'miadi-tmux://account@host/session' --json
```

This requires Hooks Interpreter 0.16.0 or later and a Tide with `drafts list --json --text`.
Use `draft` before launch. Use `join` or `digest` once an agent has started and has a captured
session ID. If Tide has yet to save a version, the draft becomes readable after observation.

## Captured sessions

Resolve the capture root from `CODEX_SESSIONDATA_ROOT`, `MIADI_SESSION_DIR`,
`MIADI_SESSIONDATA_ROOT`, `SESSION_DATA_ROOT`, then `/src/_sessiondata` if present,
otherwise the plugin's writable data directory plus `/_sessiondata`.

Read the session's `_terminal_binding.jsonl` for cwd, agent, terminal, team,
episode and mission. Inspect `_codex_user_inputs.jsonl` and the latest
`_codex_AssistantResponse.jsonl` before the complete transcript. Use
`_codex_files_written.jsonl` and `_codex_publications.jsonl` to connect each
`prompt_id` (Codex `turn_id`) and `tool_use_id` to its result.

Codex 0.164's managed app-server is shared: its PID is not a terminal identity.
Include the native `thread-id` item through `/title` (or the package's
`scripts/configure-terminal.py`). Capture joins that title's unique native ID
to the TUI and tmux pane. An unbound terminal stays unknown; do not infer it
from the daemon's ancestry or select the newest thread in a shared cwd.

`written/` holds sanitized text copies, with `.~N~` previous versions.
Credential files are listed without a copy or hash. A scan records files changed
during a call; shared workspaces can have other writers. Binary, oversized and
over-limit files are listed with a reason. Follow the index rather than assuming
every changed file has a copy.

`_transcript_final.jsonl` retains the full Codex rollout, including token usage;
`_responses_progressive.jsonl` retains assistant messages. Child transcripts live
in `agents/<id>.transcript.jsonl`. The Codex rollout format is not a stable API.
Distinguish observed evidence from an inference. No Notification or `/btw` hook
exists in this Codex version; do not promise their capture.

Write a compact handoff naming desired state, current evidence, relevant paths,
pending decisions and the next action. This plugin records locally. Publishing
an issue or sending a message requires the operator's instruction.

From this skill directory, `python3 ../../scripts/session-report.py SESSION_ID` gathers
the binding, last request and reply, recent files, publications, prompt images, exposure
receipts and child transcript paths. The session-end snapshot is `_session_inventory.json`.
Use `--save` to refresh it after detached capture workers finish. Images in
`_codex_images.jsonl` join to the native turn and message. The saved bytes came from the
rollout. For an unfinished exit, preserve the person's reason and the native resume ID.

Pass `--child CHILD_ID` to that report to read a child's archived input and replies in
order. A native `user` role can carry an assignment from its parent. Attribute a message
to a person only when its provenance supports that reading.

## After a reboot

tide brings a Codex pane back from this plugin's binding line, agent `codex` in
`<root>/data/terminal_bindings.jsonl`. The rule is `RESUME_RULES["codex"]` in tide's
`launchers.py` (miadisabelle/mightyeagle#46, spec `rispecs/tide-runtime/agent-kind-parity/`).

1. Before a reboot, `tide agents list` names the pane `codex` with its session id. A pane
   missing from it will not come back.
2. After tmux restores the panes, `tide agents restore` types `codex resume <flags> <id>` in
   each pane whose Codex was running. The model, profile, sandbox, approval, config and
   `--add-dir` flags are kept. The prompt, images, `--worktree`, `--cloud` and `--env` are
   dropped, so no old prompt is sent and no new worktree or Cloud thread starts.
3. An exited or lost session is not started: its command waits as a note on the pane, and
   `tide agents resume` in that pane brings it back when the person chooses.
4. `codex exec` and the other subcommands are never resumed. A line written at a resume or an
   end can hold no command line: tide then types `codex resume <id>` without the first
   launch's flags.
5. A tide release before that rule skips every Codex pane. Resume by hand with
   `codex resume <session id>` from the binding line.
6. The agents that were working come back first. The idle ones wait
   `MIADI_TIDE_IDLE_DELAY_SECONDS` (default 300, set in `/etc/miadi/miadi.env`), ironsilk 0.9.112.
7. tide keeps an unsent line at a shell prompt and in Claude Code's input box. It does not keep
   text typed in the Codex composer and not sent: a reboot loses it.

`tide agents restore --dry-run --force` prints the plan and writes nothing. Never test a
restore against the shared tmux server.
