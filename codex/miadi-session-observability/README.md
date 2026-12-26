# Miadi Session Observability for Codex

Capture a Codex session and the work it produces in the same
`<root>/<session_id>/` tree used by the Claude plugin and the session observers.
This plugin writes local capture data. It does not open session issues or publish
anything itself. The original port is tracked in [#98](https://github.com/jgwill/miadi-orchestration-kit/issues/98) and cross-harness parity in [#99](https://github.com/jgwill/miadi-orchestration-kit/issues/99).

## Install

Requires Codex with plugin hooks (verified with CLI 0.163.0), Bash, Python 3,
`jq`, Perl, and GNU file utilities. `flock`, `setsid` and `timeout` provide the
same locking, detachment and scan bounds as the Claude implementation.

From the kit checkout, register its marketplace if it is not already registered:

```sh
codex plugin marketplace add /path/to/miadi-orchestration-kit
codex plugin add miadi-session-observability@miadi-orchestration-kit
```

For an existing Git marketplace, commit/publish the kit changes and update that
marketplace before installing, or point its local configuration at this checkout
during development. Installing from a one-off source override does not change
the marketplace source used by subsequent Codex processes.

Review the plugin's hooks through `/hooks`, then start a fresh session. Installing
alone does not trust hooks. Confirm that each enabled hook has source `plugin`,
this plugin's id and trust status `trusted`. Leave unrelated hooks enabled.

For tmux annotation with Codex's shared app-server (0.164+), expose the native
thread ID in its terminal title:

```sh
python3 codex/miadi-session-observability/scripts/configure-terminal.py
```

This preserves other title items and backs up `config.toml`. New TUI sessions
load it automatically. In an already-running TUI, use `/title`, select
`thread-id`, and save. The native title changes with the selected thread.
Codex 0.164 abbreviates this UUID; capture expands it only when its native
read-only state database identifies one full thread ID uniquely. Then
capture binds it to that TUI's PID and pane. The shared daemon is never recorded
as the terminal owner. Missing or ambiguous titles remain unbound until an
exact identity appears; a later prompt or Stop records it. Tide's packaged
review loop uses that exact native thread ID, and Pi's capture binding, instead
of choosing the newest session in their shared working directory.

The package uses `.codex-plugin/plugin.json` and default `hooks/hooks.json`
discovery, matching the kit's Miette plugin. Codex 0.163.0 read the skills but
returned zero hooks with the newer portable manifest's OpenAI hook extension;
the compatibility layout exposes all 12. Do not replace this layout without a
runtime discovery check.

## Capture contract and parity

The root resolves in this order: `CODEX_SESSIONDATA_ROOT`, `MIADI_SESSION_DIR`,
`MIADI_SESSIONDATA_ROOT`, `SESSION_DATA_ROOT`, `/src/_sessiondata` when present,
then `${PLUGIN_DATA}/_sessiondata`. Direct script runs without `PLUGIN_DATA`
fall back to `${CODEX_HOME:-$HOME/.codex}/miadi-session-observability/_sessiondata`.

| Claude capability | Codex implementation |
| --- | --- |
| SessionStart, UserPromptSubmit, PreToolUse, PermissionRequest, PostToolUse, PreCompact, SubagentStart, SubagentStop, Stop, SessionEnd | Native Codex hooks, one dispatcher per event |
| PostToolUseFailure | Derived from PostToolUse's exit code or MCP `isError`; Codex has no separate failure event |
| Notification | Unavailable in Codex 0.163.0; no fictitious hook registered |
| Additional lifecycle visibility | Native PostCompact and Interrupt |
| Prompt and response ledgers | Legacy `_codex_*` event, last-event, user-input, assistant-response and all-event streams retained |
| Corrective feedback and accepted redirection | Explicitly labelled best-effort prompt classification; never an approval decision |
| Full and progressive transcripts | Incrementally sanitized rollout to `_transcript_final.jsonl`; legacy `_codex_transcript_latest.jsonl`, `_codex_responses_progressive.jsonl` and `_responses_progressive.jsonl` retained |
| Child transcripts and crash recovery | SubagentStop copies `agent_transcript_path`; SessionStart sweeps active/archived Codex rollouts for sessions already captured, including child metadata links |
| Terminal, team, episode and mission | Shared `_terminal_binding.jsonl` and `data/terminal_bindings.jsonl`; nearest Codex ancestor, optional read-only thread name lookup, same team/episode/mission precedence |
| Files written | Bash/MCP scan between tool marks; direct Write/Edit files; explicit apply_patch add/update/move targets, including outside cwd; versions in `written/` |
| Proposals and plans | Sanitized per-call patches in `proposed/`; Write's basename copy retained; `update_plan`/ExitPlanMode inputs in `plans/` |
| Plan Mode plans (0.1.4) | Codex keeps a proposed plan as its own rollout item (`item_completed`, type `Plan`) and leaves it out of Stop's `last_assistant_message`. Each archive writes it to `plans/session_<id>_<yyMMddHHmm>.md`, the Claude plugin's name, indexed once in `_codex_plans.jsonl`; a `<proposed_plan>` block stands in when a turn has no Plan item. At Stop, `_codex_AssistantResponse.jsonl` carries the reply with its plan (`proposed_plan`, `stop_last_assistant_message`); `_codex_Stop.jsonl` keeps the event as sent |
| TODO checklist (0.1.10) | Codex's `update_plan` is its TODO list: each call carries the whole list, steps with their status, and an optional explanation. Codex runs it without tool hooks, so each archive reads the rollout: a `function_call` named `update_plan`, or in code mode (Codex 0.175) `tools.update_plan({...})` inside an `exec` call's JavaScript, read as data when the argument is a literal. Each call is one line of `_codex_todos.jsonl` (`list` `plan`, or `plan@<agent_id>` for a child transcript, `op` `replace`, `items`, `explanation`, `turn_id`, `via`); an argument that is code is listed as `op` `unparsed` with an excerpt. The line lands at Stop, not live. `miadi-hooks-interpret todos <session>` folds the lines. `codex exec` offers the tool only with `-c 'tools.update_plan={enabled=true}'` |
| Decisions (0.1.12) | Each decision model the session ran is one `session.decision` line of `_decisions.jsonl`: the run's id and ledger, the model's name, version and sha256, and the outcomes. The runner names the session in its ledger line (`ran_in`, from `CODEX_THREAD_ID`), and `hooks/session_decisions.sh`, the Claude plugin's text unchanged, copies the reference, detached. `claude/miadi-session-observability/scripts/session-decisions.mjs` reads it from either side (jgwill/miadi-orchestration-kit#183) |
| Work in progress (0.1.4) | The Claude marker `<state>/miadi/working/<id>.json` from UserPromptSubmit to Stop, Interrupt or SessionEnd, with `harness: codex` and `agent_pid`, read by `tide agents restore`. A Codex turn ends when it proposes a plan, so a marker never stands for a waiting plan |
| Sessions replying in the same repository (0.1.4) | At each prompt, `hookSpecificOutput.additionalContext` names the other live sessions with a reply in progress in the repository, Claude or Codex, with their prompt and last files. Liveness is the marker's `agent_pid`; Claude 0.1.46 reads it too |
| Bash guards (0.1.4) | `session_lookup_guard.sh`, `tmux_server_guard.sh`, `secret_print_guard.sh`/`.py`, the Claude plugin's text and tests unchanged; each refusal exits 2 with its reason, measured to stop the command in Codex 0.167.0 and 0.169.0-alpha.11.1 |
| Credential exposure | PostToolUse records held names and shaped findings in `_codex_secret_exposures.jsonl`. The first finding produces a hook notice. `python3 scripts/miadi-scrub-secrets.py --root PATH` counts held values in selected native or captured JSONL. Add `--apply` for in-place, equal-length masking |
| Prompt attachments | Each inline user image in a rollout is indexed in `_codex_images.jsonl` by turn, message and position. PNG, JPEG, GIF and WebP bodies up to 16 MiB are stored under `images/<message-id>/`. External URLs and invalid or oversized bodies get an omission receipt. The plugin reads the inline bytes and never opens a path from the message |
| Exit inventory | SessionEnd saves the local binding, prompt, reply, child paths and recent evidence in `_session_inventory.json`. Run `python3 scripts/session-report.py SESSION_ID` for current results, including older captures. Add `--save` after a detached writer completes to refresh the snapshot. Factory-wide Witness assessment is a separate integration |
| Steering inbox | The separate `codex/miadi-steering` package |
| Publications | Inherited shell GitHub/npm/commit/push parser plus returned URLs from explicit GitHub connector writes; read calls are excluded |
| Artifact publication/comment parser | Carried for compatible Artifact/ArtifactComments payloads; this does not provide a Claude Artifact service in Codex |
| Session fork | Native `codex fork SESSION_ID` and `codex resume SESSION_ID`, guided by the packaged skill |
| `/btw` | Claude-specific index omitted; no equivalent Codex source contract verified |

Native events keep the original tool input/output. Workers use a normalized copy:
`turn_id` supplies `prompt_id`, native patches use `tool_input.command`, and string
shell output supplies an exit status. Failure classification depends on the
result exposing a status; it does not guess from ordinary error words. The
rollout format and optional Codex SQLite schema are not stable APIs.

Archives use atomic replacement, exclusive locks, complete-line offsets and a
prefix fingerprint to recover from truncation, replacement and damaged copies.
SessionEnd and Interrupt schedule sanitized detached jobs within Codex's three
second limit. Start sweeps recover captures after abrupt termination. Detached
work can finish after the hook returns; verify the files before consuming them.

Files-written retains the Claude limits: text copies up to 512 KiB, 40 copies and
200 index lines per call, five seconds per directory scan, and bounded scans
after a root times out. Binary/larger files are listed. Credential filenames are
listed without a copy or hash. Tokens and URL passwords are sanitized in every
capture stream. A scan proves a change occurred during a call; another writer
in the same tree can be its author. Hosted tools and tools bypassing Codex's
local function path have no tool hooks. Background processes can outlive their
PostToolUse scan window.

Since 0.1.5 the clone guard treats a mapped folder as the working directory only when it is
a git checkout, as the Claude plugin does from 0.1.48. The workspace clone guard accepts Codex patch paths as well as the inherited
Write/Edit/Bash forms. It reads `STC_WORKSPACES_CONFIG` or
`$MIADI_SRC/config/stc-workspaces.json`; absent configuration leaves capture
enabled. The scoped Git-add validator is bundled and has no host-specific path.

## Back up and clear legacy wiring

Perform this only for the user who requested the cutover. Keep legacy capture
enabled until plugin discovery, trust and capture are verified. Both active at
once would write each event twice.

```sh
python3 codex/miadi-session-observability/scripts/legacy-cutover.py backup
# After install, review and runtime verification, use the returned directory:
python3 codex/miadi-session-observability/scripts/legacy-cutover.py clear --backup /path/to/backup
```

The backup includes `hooks.json`, `config.toml`, referenced `codex_hooks` scripts,
their sanitizer/validator dependencies and an existing user `hooks/` directory.
It is private and has a SHA-256 manifest. Clear verifies every backup checksum
and that `hooks.json` has not changed, then removes only legacy
`codex_hooks/*_hook.sh` registrations, preserving unrelated handlers and metadata.
Shared scripts in `/src/scripts` or `/opt/binscripts` stay available to other
users. Inspect inline TOML/project/system hooks separately if present.

To roll back, disable this plugin, restore the saved `hooks.json`, and start a
fresh session. The original `config.toml` is a reference for restoring settings;
do not overwrite unrelated changes made since the backup.

## Verify and maintain

```sh
bash codex/miadi-session-observability/tests/run.sh
```

The suite covers native events, failures, patches, credential exclusions, rollout
recovery, children, connector publications, selective backup/clear, and inherited
team, episode, mission, files-written, publication, Artifact-comment and workspace
rules. A real runtime smoke test must additionally confirm plugin discovery and
trust, then capture a fresh session's start, prompt, tool calls, stop and end
exactly once with a nonempty durable rollout. `tests/runtime-smoke.py` drives
the installed Codex against a local deterministic Responses fixture, without an
external model call.

The shared capture helpers and tests were ported from
`claude/miadi-session-observability` 0.1.18 at kit commit `aa033fa`, with
`claude`/`CLAUDE` helper and capture prefixes changed to `codex`/`CODEX`.
`native.py`, `dispatch.sh`, patch capture and migration tooling are Codex-native.
The shared sanitizer and Git validator were copied unchanged; the workspace
guard adds native patch targets. Compare future Claude changes before porting;
never blindly substitute harness-specific transcript or process assumptions.
The plan capture, the work-in-progress marker, the neighbour notice and the three Bash
guards were added in 0.1.4 from `claude/miadi-session-observability` 0.1.46 (jgwill/miadi-orchestration-kit#98).
`tests/runtime-smoke.py` also proves the neighbour notice reaches the model.
Changes to this package reach installed users through a version bump and
reinstallation, followed by a fresh session and hook review when definitions
change.

Version 0.1.7 was exercised with Codex CLI 0.172.0 against a local Responses fixture, including an attached image. After installing an updated version, review the changed plugin in `/hooks` and verify a fresh turn on that account.

Version 0.1.8 adds the after-a-reboot practice to the `session-continuity` skill: what tide's codex rule types back in a pane (jgwill/miadi-orchestration-kit#210). No hook changed.

Version 0.1.12 adds `_decisions.jsonl` (jgwill/miadi-orchestration-kit#183), tested by `tests/session-decisions.sh`.

Version 0.1.13 masks Perplexity (`pplx-`) and about 40 other vendors' keys, and masks a key at the start of a line or in quotes inside JSON text (jgwill/miadi-orchestration-kit#344).
