# Pi session observability — T1 → T8

Local Pi package, version **0.1.4**, tracked by [#99](https://github.com/jgwill/miadi-orchestration-kit/issues/99).
Canonical successor to `/opt/binscripts/hooks/pi_hooks/event_capture.ts`. Tested with Pi **1.5.0** and Node **24** on Linux. Capture uses Bash, Perl and jq. Guards and inventory use Python 3. Workspace scans use GNU find, head and timeout. Terminal identity uses tmux when available.
No runtime npm dependencies, network calls, background processes, or timers inside the extension. No publishing or issue-creation hooks.

## Install / cut over one account

```sh
KIT=/workspace/repos/jgwill/miadi-orchestration-kit
node "$KIT/pi/miadi-session-observability/scripts/migrate-settings.mjs"          # dry run
node "$KIT/pi/miadi-session-observability/scripts/migrate-settings.mjs" --apply  # account owner's consent
# Restart Pi if legacy capture came from CLI -e; otherwise /reload ONLY when idle.
```

The migration adds this local package to `packages`, removes legacy `pi_hooks/event_capture.ts` entries from `extensions`, and preserves unrelated settings/packages. It makes a private timestamped settings backup and refuses a concurrent edit. `--agent-dir <dir>` or `PI_CODING_AGENT_DIR` selects an alternate account configuration. No other accounts are changed.

Alternatively `pi install "$KIT/pi/miadi-session-observability"`, **then remove the old extension path in the same cutover**. Both loaded means duplicate legacy capture. For an isolated one-invocation check: `pi --no-extensions -e "$KIT/pi/miadi-session-observability"`; this also disables other configured/built-in extensions for that invocation, not for ordinary operation.

The migration changes settings only. Check aliases/functions/wrappers for legacy `-e /opt/binscripts/hooks/pi_hooks/event_capture.ts` arguments too (for example, binscripts' `mpi`). Remove that capture argument while preserving unrelated extensions; prefer an account-local launcher override during a one-account cutover. A CLI extension remains configured across `/reload`, so restart those Pi processes from the cleaned launcher instead. [Eury cutover](cutover-eury-2026-10-22.md) records a verified example.

Tide and `miadi-chronicle` annotate the same reply through `/api/tide/annotate/*`.
With `miadi-tide` 0.1.11+, resolution uses this extension's current PID/pane
binding and native `transcript_path`. Multiple Pi sessions in one folder stay
distinct. Missing, ended, or stale bindings are refused rather than replaced
with another session. Capture and annotation must use the same session-data root.

A reload replaces the extension runtime, not the Pi process environment. New environment variables need a new process. The old binaries are not deleted; rollback restores the settings backup and starts/reloads Pi. Use the same session-data root.

### Context capture diagnostic (0.1.1)

`[miadi-pi-observability] context_with_system: capture failed` means an observation
was skipped; it does not stop Pi. A real conversation reproduced the failure at
the sanitizer's five-second deadline after earlier context snapshots had worked.
Startup/shutdown smoke checks alone did not exercise this path.

The sanitizer now partitions JSON containers into 64 KiB groups and runs at most
four sanitizing helpers concurrently per operation. Strings, including multiline
private keys, stay whole; an indivisible large string can exceed the group size.
Every helper keeps its original five-second deadline and output limit. Redaction
still precedes storage bounds, numeric metadata is preserved, and no partial or
raw fallback is persisted if any group fails. Diagnostics report a safe reason
such as `helper_timeout` instead of guessing that permissions caused it.

For a local-path installation, an idle `/reload` or a fresh Pi process loads the
fix. If the process was launched with the legacy capture `-e`, clean that launcher
and restart when ready; `/reload` retains explicit CLI extensions. A running
agent is not restarted automatically.

## Files and contract

Root: `MIADI_SESSION_DIR` → `MIADI_SESSIONDATA_ROOT` → `SESSION_DATA_ROOT` → `/src/_sessiondata` when `/src` exists → `~/_sessiondata`. Empty variables fall through. The session ID is Pi's native session ID, never the tmux name.

```text
<root>/<session-id>/
  _pi_hooks_all.jsonl               # legacy envelope: source,event,timestamp,session_id,cwd,payload
  _pi_<native-event>.jsonl          # per-event stream
  last_pi_<native-event>.json       # atomic last event
  _pi_observability.jsonl           # T8 ObsEvent-compatible journal (schema miadi/pi-observability@1)
  _terminal_binding.jsonl           # terminal, pid, argv, name, team, episode
  _transcript_final.jsonl           # sanitized incremental native Pi transcript, not Claude JSONL
  .pi-transcript-offset.json        # source offsets / rewrite fingerprint
  _pi_snapshots/<kind>-<sha>.json    # content-addressed prompt, context, direct-write snapshots
  _pi_files_written.jsonl           # file receipts with native tool and prompt IDs
  written/                          # sanitized file copies, previous versions with .~N~ suffix
  _pi_publications.jsonl            # shell publication evidence, including verified commits
  _pi_images.jsonl                  # prompt attachment receipts and optional paths
  _pi_secret_exposures.jsonl        # credential findings from tool output
  _decisions.jsonl                  # one session.decision line per decision model run (0.1.6)
  _responses_progressive.jsonl      # assistant-message envelopes, including reported usage
  _session_inventory.json           # local handoff snapshot at shutdown
  .pi-forward-<endpoint-hash>.json   # dashboard acknowledgement cursor
```

`_decisions.jsonl` has the same name and fields in the Claude and Codex captures. The runner of a decision names the session in its own ledger line (`ran_in`, from `PI_SESSION_ID`), and `hooks/session_decisions.sh`, one text in the three plugins, copies the reference: the run's id and ledger, the model's name, version and sha256, and the outcomes, never what was judged (jgwill/miadi-orchestration-kit#183).

Bindings also append to `<root>/data/terminal_bindings.jsonl`. Reload start/end do **not** write false terminal lifecycle lines. Pi session renames do; a resumed process writes a real start. `agent_start` observes a missing binding. Team/episode resolution stays with the shared writer, not another TS implementation. T8 can join the journal's `miadi.{team,episode,tmux,launch_alias}` to those lines. Correlation is mirrored in `payload.miadi` so the reference dashboard's opaque payload storage preserves it. `miadi.run_id` separates runs whose native turn indices restart; `miadi.prompt_id` references the most recently observed input event.

Canonical events: `session_start/shutdown`, `agent_start/end`, `turn_start/end`, `user_message`, `assistant_message`, `tool_call/result`, `model_change`, `error`, `compaction`, `branch_nav`, and `custom` (`context_snapshot`, `session_name`, `agent_settled`). Native lifecycle events remain separately available. `before_agent_start` supplies **one** canonical `agent_start`; the native `agent_start` is not counted a second time.

- Every canonical event has a stable random `event_id` and per-session `seq`. Resume/reload recovers the next sequence from disk; incomplete journal tails are repaired. One capture writer per session is enforced by a pid lock; dead-pid locks recover at next start. Concurrent writers are refused visibly, never merged.
- Tool IDs join calls/results, including parent IDs when Pi supplies them. Failed tools, model messages and compactions produce explicit `error` events. Provider-private reasoning and extension errors not exposed by Pi are not invented.
- Only `assistant_message.usage` is summed for tokens/costs. `turn_end` repeats usage for turn inspection, not billing. `cost_reported:false` distinguishes missing cost from a reported zero; costs are Pi/model-reported estimates, not subscription invoices. Timing uses monotonic hook observations, includes instrumentation overhead, and is not provider-side timing. First-delta timing is measured without per-delta I/O; noisy generation windows below 50 ms have no TPS estimate.
- Prompt snapshots are observed at `before_agent_start`, context snapshots at `context_with_system`. Later extensions can still modify them: neither claims to be final serialized provider bytes. Snapshot references hash the **sanitized, bounded stored JSON**. `system_prompt_sha256` hashes the sanitized system-prompt string. Available skill metadata is not proof a skill body was read; this extension does not reread every skill from disk.
- Transcript archive runs at start, agent end and shutdown, appends only complete added lines, and detects truncation/rewrites/interrupted copies. A killed process has its existing transcript archived when **that session resumes**; there is no all-account startup sweep. A crash before the first disk-persisted native session entry cannot be recovered.

## Bounds and privacy

Package-owned capture directories are `0700`, files `0600`; shared binding helpers create new files under a private umask but leave pre-existing shared binding-file permissions unchanged. The bundled shared sanitizer runs **before persistence**; failure skips capture and emits a generic stderr diagnostic, never falls back to raw content or interrupts tools. It redacts recognized credential shapes, not all possible confidential prose; prefixes remain. Observe only trusted local sessions and treat captures as private. No `.env` autoloading, provider-header collection, or remote forwarding.

Binary image/audio bodies are omitted from the journal, snapshots and forwarder. Prompt attachments get a private local receipt. With `MIADI_PI_CAPTURE_PROMPT_IMAGES=1`, the plugin also saves inline PNG, JPEG, GIF and WebP attachments up to 16 MiB each under `images/<prompt-id>/`. The receipt records the hash and path, or the reason bytes were omitted. Legacy strings default to 64 KiB, normalized strings/snapshots to 128 KiB; containers to 256 entries and depth 16; records/snapshot documents to 1 MiB (oversize documents get an explicit omission receipt). Transcript lines over 1 MiB get an omission line. Agent-end raw capture stores a count rather than recopying the whole run; turn-end raw capture omits repeated boundary context/tool results. These are deliberate bounded differences from binscripts. Snapshot `bounded:true` always discloses that policy; this is not an unlimited forensic archive.

Successful native `write` and `edit` calls retain their existing content-addressed snapshots. Bash and named MCP tools also scan the current workspace between tool marks, including on failure. A scan has a three-second limit, lists up to 200 changed files and attempts up to 40 copies. Text copies up to 256 KiB are kept under `written/` with previous versions. Credential paths, binary files and oversized files get omission receipts. A scan can see another process's writes in the same workspace. Writes outside the scanned workspace need a native direct-write event for attribution.

Native tool arguments, results and transcripts receive pattern-based sanitization. Treat captures as private, including when a tool edits a credential file.

The publication parser recognizes GitHub, git, inquiry-weave and npm write evidence from shell output. File and publication receipts keep the calling prompt's ID if another input arrives before the tool finishes. The separate tool guard extension applies the shared tmux, session lookup, credential print, scoped git and workspace clone rules to Pi tools. Refusals appear as tool results in the journal.

An active run keeps a private marker in `${XDG_STATE_HOME:-~/.local/state}/miadi/working`. Other live sessions working in the same repository are named to Pi when a run begins. Normal completion, abort and shutdown clear the marker. Terminal bindings keep the account, name history and the mission identified by the environment or a miadi-run starter prompt.

Tool results containing a held credential or a recognized credential shape get a local exposure receipt. The first finding raises a UI or stderr notice. To count held values in a specific native session file or capture folder, run `python3 scripts/miadi-scrub-secrets.py --root PATH`. Adding `--apply` masks matches in JSONL files in place. The operator selects the files and whether to apply the change.

### Continuation and exit

From the package directory run `python3 scripts/session-report.py SESSION_ID` for the latest binding, prompt, reply and indexed evidence. Add `--root DIR` for an alternate capture root or `--save` to refresh the private exit inventory. The packaged `session-continuity` and `session-fork` skills cover handoff, native resume and a named fork. A fork's native parent file is recorded when Pi supplies it.

Pi's tree navigation, compaction, live steering, usage and dashboard forwarder retain their native contracts. Third-party subagent extensions and Claude's Artifact service and side-question panel have no common Pi capture contract. Factory-wide exit assessment and publication belong to the Witness inventory consumer.

There is no automatic deletion. Retention is an explicit remaining policy in [#83](https://github.com/jgwill/miadi-orchestration-kit/issues/83); repeated bounded context snapshots can still accumulate. No upload occurs without a separately started forwarder.

## Local dashboard / replay

T8 owns the dashboard; this package owns its durable input. Run the existing reference server **only**, not its demo stack or recipes which clear ports:

```sh
export OBS_HOST=127.0.0.1 OBS_PORT=43190
export OBS_AUTH_TOKEN="$(openssl rand -hex 24)"        # keep private; same token for forwarder
export OBS_DB_PATH="$HOME/.local/share/miadi/pi-observability/obs.db"
cd /workspace/repos/miadisabelle/pi-agent-observability
bun run apps/observability/server.ts
```

In another terminal (with the same token, or `OBS_TOKEN_FILE` pointing to a private file):

```sh
node "$KIT/pi/miadi-session-observability/scripts/forward.mjs" --session <pi-session-id> --watch
```

Select sessions explicitly; repeat `--session` for more. `--root` selects another capture root, `--url` another loopback server. Without `--watch`, drain pending events and exit. Durable cursor advances only after acknowledgement. Restart/network outage retries the same event IDs; rejected IDs are verified against the server so sequence conflicts are not silently dropped. Delete the endpoint cursor to replay into a rebuilt database. Agent capture is unaffected by forwarder failure.

Open `http://127.0.0.1:43190/?token=<private-token>#view=single&sid=<pi-session-id>`. Remote browser: `ssh -L 43190:127.0.0.1:43190 mia@gaia`. Never bind the reference server to a public interface; its static routes/CORS and development authentication are not a production security boundary. See [HANDOFF-T8.md](HANDOFF-T8.md) for this session's service and transition.

## Validation and ownership

```sh
npm test --prefix pi/miadi-session-observability
bash pi/miadi-session-observability/hooks/secret_capture_sanitizer.sh --self-test
python3 pi/miadi-session-observability/tests/rpc-smoke.py  # installed Pi, no model/API calls
python3 pi/miadi-session-observability/tests/context-smoke.py  # real context hook, local deterministic provider only
# Optional, against a running loopback reference dashboard; adds a labelled synthetic fixture row:
OBS_TOKEN_FILE=<private-token-file> node pi/miadi-session-observability/tests/dashboard-smoke.mjs
```

`hooks/secret_capture_sanitizer.sh` is a copy of the Claude plugin's, the same as the Codex package's, including its locked binding-ledger writer. The publication parser, neighbour notices, exposure detector, report and scrub utility ship inside both packages for standalone installation. The Pi binding writer originated in the shared non-Claude writer and adds native mission and rename evidence. Keep the other capture packages of this kit aligned when changing shared rules (the kit's `AGENTS.md`). The binscripts sanitizer is not used. Do not replace it with Claude's agent-specific writer.

## Steering

`extensions/steering-inbox.ts` is the session's steering inbox (jgwill/Miadi#942). A person's correction reaches the running agent through Pi's own steering queue, `pi.sendUserMessage(text, { deliverAs: "steer" })`: after the current assistant turn has run its tool calls, before the next model request. An idle session starts a run by itself. Nothing is typed, and no running tool is touched. `lib/steering_inbox.mjs` is the file every provider's adapter carries, copied by `scripts/sync-steering-inbox.sh`. The contract is `miadi.steering/1`, in `@miadi/connector`'s `STEERING.md`. A session started before this package loaded answers `unsupported`.
