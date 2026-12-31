# `claude/miadi-session-observability/` — the session capture plugin

Version 0.1.0, built on 2026-09-28 by T1 session continuity (A9 on the Session Observability
Plugin page, https://claude.ai/artifact/8mGQMnj4niSUdVayYSDYk8). Tracked in
jgwill/miadi-orchestration-kit#56. The README says how to install it and how teams resolve.

## What is here

- `hooks/hooks.json`: the 12 capture events and their commands, with every path through
  `${CLAUDE_PLUGIN_ROOT}`.
- `hooks/claude_hooks/`: the capture scripts, with `terminal_binding.sh` (the binding line,
  its name history, the team and the episode).
- `hooks/secret_capture_sanitizer.sh`: the canonical sanitizer, copied to the Codex, pi and
  session-issue plugins (the kit's `AGENTS.md`). `hooks/git_command_validator.sh`: a bundled copy.
- `skills/session-continuity/`: T1's practice.
- `scripts/miadi-fork.mjs` and `skills/session-fork/`: branch a session from its binding line
  (`ask`, `open`, `list`), with `scripts/miadi-fork.test.mjs`, 8 checks (jgwill/miadi-orchestration-kit#61).
- `tests/team-resolution.sh`: the team rules, 13 checks.
- `scripts/restore-teams.sh` and `tests/restore-teams.sh`: the team a restart took comes back, at a start
  and for the sessions already running (0.1.72, jgwill/Miadi#1124), 22 checks. Both use `_tb_held_team` and
  `_tb_team_again` of `terminal_binding.sh`. The codex copy of that script and `/opt/binscripts` do not
  have this rule yet.
- `tests/episode-resolution.sh`: the episode rules, 13 checks.
- `tests/transcript-archive.sh`: the transcript archive rules, 25 checks.
- `hooks/claude_hooks/files_written.sh` and `tests/files-written.sh`: the files-written capture
  (0.1.11) and the memory index (0.1.25), 53 checks.
- `hooks/claude_hooks/publications.sh` and `tests/publications.sh`: the publication index
  (0.1.12), 43 checks.
- `hooks/claude_hooks/artifact_comments.sh` and `tests/artifact-comments.sh`: the Artifact
  comment threads (0.1.16), 43 checks.
- `tests/btw.sh`: the `/btw` index (0.1.17), 38 checks.
- `hooks/claude_hooks/steering_ledger.sh` and `tests/steering-ledger.sh`: one line per prompt in
  `<root>/data/steering.jsonl`, never its words, which tide reads to bring back first the sessions a
  person steered last (0.1.61, jgwill/miadi-orchestration-kit#180, jgwill/Miadi#1183), 16 checks; `MIADI_STEERING_LEDGER=off` turns it off.
- `hooks/claude_hooks/work_in_progress.sh` and `tests/work-in-progress.sh`: the marker of a session
  working on a prompt, which tide reads after a power-off (0.1.27, jgwill/gaia#97), 11 checks.
- `hooks/claude_hooks/session_inventory.sh`, `commands/inventory-exit.md` and
  `tests/session-end-inventory.sh`: the session's inventory record, written by miadi-witness
  `inventory.mjs` in SessionEnd's detached half (0.1.41) and with its meaning by the session's
  own agent at `/inventory-exit` (0.1.42), then the decision of miadi-witness
  `inventory-at-exit.mjs` on how the record gets its meaning (0.1.43), run without the ended
  session's pane and command line, so the reader it starts never signs that pane (0.1.66),
  18 checks.
- `hooks/session_decisions.sh`, `scripts/session-decisions.mjs`, `tests/session-decisions.sh` and
  `scripts/session-decisions.test.mjs`: one `session.decision` line in `_decisions.jsonl` for each
  decision model the session ran, and its reader from both sides (0.1.69,
  jgwill/miadi-orchestration-kit#183). The hook is one text in the claude, codex and pi capture
  plugins, and the test compares the three. The test runs a real `smcx decide` in a session, finds
  the line, replays the run and finds the same sha256. It needs `@miadi/stateloom-cli` 0.1.11 or later.
- `commands/inventory-exit-reason.md`: the same record for a session exited before its work is
  done, with the person's reason in an `exit` block and `status: "aborted"` (0.1.49). Its
  fields are in the inventory folder's `SCHEMA.md`, "Exit reasons".
- `hooks/claude_hooks/user_images.py` and `tests/user-images.sh`: the images a person attached
  to a prompt, kept under `images/<message_uuid>/` with `_claude_images.jsonl` (0.1.50, layout 2
  since 0.1.52), 33 checks. `@miadi/hooks-interpreter` 0.13.1 joins each to its prompt.
  Called by `claude_user_images_capture` in `lib.sh` from every archive pass, and detached from
  UserPromptSubmit through `transcript_archive.sh images`.
- `tests/binding-agent.sh`: the binding line names the agent process of its own session, 4
  checks.
- `tests/binding-mission.sh`: the binding line names the miadi-run mission that started a
  session, 19 checks.
- `hooks/claude_hooks/session_ceremony.sh`, `scripts/session-participation.mjs` and
  `tests/session-ceremony.test.mjs`: a session's place in a ceremony (0.1.70, jgwill/Miadi#1124),
  11 checks that run the real hooks against a stub of Miadi's doors. `tests/session-comes-back.test.mjs`
  holds what a resume brings back and a door that does not answer (0.1.72), 15 checks, in a tmux server of
  its own (`tests/fixtures/ceremony-world.mjs`). `left_at` and the `at` of the `session.end` line are one
  instant, `_TB_END_AT`: a start reads from it that the session's own end suspended a place. Its own SessionStart entry in
  `hooks.json`, because it prints what the session reads and the capture scripts print nothing. The
  first prompt, a prompt after a door that did not answer, and SessionEnd call it detached. The rules of who may join and who may change a
  participation are Miadi's (`lib/session-participations.ts` in jgwill/Miadi), never copied here.
- `hooks/secret_print_guard.sh`, `hooks/secret_print_guard.py` and `tests/secret-print-guard.sh`:
  refuses a call that would print a credential, by running its own filters over fake values
  (0.1.32). Since 0.1.68 it also reads the script a shell runs with `-c` or `eval` runs, and
  refuses a command whose text carries a held credential's value
  (jgwill/miadi-orchestration-kit#263), 100 checks. A separate PreToolUse entry in `hooks.json`.
- `hooks/secret_exposure_alert.sh` and `tests/secret-exposure-alert.sh`: reports a credential
  that got past the guard (0.1.29), 43 checks.
- `hooks/tmux_server_guard.sh` and `tests/tmux-server-guard.sh`: a Bash command that ends the
  shared tmux server is refused (0.1.36), 48 checks. It reads command text only.
- `scripts/miadi-scrub-secrets.py` and `tests/scrub-secrets.sh`: masks credential values in
  transcripts and the capture, in place and at the same length (0.1.33).
- `hooks/steering_inbox.sh`, `hooks/steering_inbox.mjs` and `tests/steering-inbox.test.mjs`: the
  session's steering inbox (0.1.34, and the turn-end watcher 0.1.35, jgwill/Miadi#930), 24 checks. `@miadi/connector` drops a person's
  correction in `<factory>/steering/<session_id>/pending/`, and these hooks present it to the model
  at its next continuation in the same turn. Since 0.1.67 every account has a root (`~/.miadi/steering`
  where it does not own the factory folder), a session that started before its adapter registers at its
  next prompt, and `tide message` drops a colleague's message there, read as an agent's and never as a
  person's word (jgwill/Miadi#942). Since 0.1.76 a quiet envelope (tide's news that asks nothing) is left
  at the end of a turn, where it would start another, for the next step or prompt. Its own entries in `hooks.json`, so the capture scripts
  stay unchanged. The contract is at the top of the `.mjs`.
- `hooks/workspace_clone_guard.sh` and `tests/workspace-clone-guard.sh`: the workspace clone
  guard (0.1.13), 21 checks. A separate PreToolUse entry in `hooks.json`.

## This is the canonical copy

This plugin is the only Claude Code capture. The hand-wired hooks it replaced are deprecated
(the kit's `AGENTS.md`): a change to Claude capture is made here and nowhere else.

`/opt/binscripts/hooks/terminal_binding.sh` writes the same binding line for the other agents
(hermes and pi since jgwill/binscripts@c99dd89) with the same tmux and team rules. A change to
those rules here goes there too.

## What the port must keep

- **The capture layout.** `<root>/<session_id>/` under `CLAUDE_SESSIONDATA_ROOT` (`lib.sh`
  resolves `MIADI_SESSION_DIR`, `MIADI_SESSIONDATA_ROOT`, `SESSION_DATA_ROOT`, then
  `/src/_sessiondata`). `_sessiondata/scripts/token_counter.py` (jgwill/src), the Miadi
  `/token-usage` page, plan-insight and the session observers all read that layout.
- **The copies the token counter depends on.** `_responses_progressive.jsonl` (Stop),
  `_transcript_final.jsonl` and `agents/<id>.transcript.jsonl`. Claude Code deletes its own
  transcripts, subagent transcripts and tool-results after `cleanupPeriodDays` (default 30),
  and these copies are what remains. Earned in
  jgwill/binscripts@2064dd07858668206702214d0a8949d36c48befc.
- **The transcript archive** (`lib.sh`, `transcript_archive.sh`, since 0.1.3). Stop,
  SubagentStop and SessionEnd bring the session's copies up to date: the whole transcript to
  `_transcript_final.jsonl`, each subagent to `agents/<id>.transcript.jsonl` with
  `agents/<id>.meta.json`, and `tool-results/` and `session-memory/` at the same path. Each
  call sanitizes only the lines added since the last one (`.<copy>.offset` beside the copy),
  because sanitizing a 33 MB transcript whole takes 18 s. Stop and SubagentStop run it
  detached. A copy whose size changed since the last call was rewritten by an older hook still
  loaded in a running session, and is copied again rather than appended to (0.1.4).
  SessionStart sweeps every session of that user with a folder under the root, which
  catches sessions killed before SessionEnd and sessions the legacy hooks captured before the
  plugin (on gaia, 112 of 293 live sessions had no full copy on 2026-09-30).
  `tests/transcript-archive.sh` holds the rules, 25 checks.
- **The files-written capture** (`lib.sh`, `files_written.sh`, since 0.1.11). Write and Edit
  had `proposed/` since the first hooks. A file written any other way (a Bash heredoc, `cp`,
  `mv`, a script, an MCP server) was captured nowhere: on 2026-10-11 a session wrote its PDE
  `input-prompt.md` with a heredoc and moved it into `.pde/`, and the session folder held no
  trace of it. PreToolUse marks the start of a Bash or MCP call, PostToolUse and
  PostToolUseFailure mark its end and queue a detached copy of each file whose inode changed
  between the marks to `written/<absolute path>`, with a line in `_claude_files_written.jsonl`.
  The hook adds one `jq` call and returns at once. `tests/files-written.sh` holds the rules,
  53 checks. jgwill/miadi-orchestration-kit#82 holds the Phase 2 proposals.
- **The memory index** (`lib.sh`, `claude_memory_note`, since 0.1.25). A copied file under
  `<config>/projects/<key>/memory/` ending in `.md` also gets a line in `_claude_memory.jsonl`
  with the fields of its frontmatter. Claude's memory folder is readable by its own user only,
  so this line and the copy are how another agent learns what Claude memorized.
  jgwill/miadi-orchestration-kit#111.
- **The publication index** (`lib.sh`, `publications.sh`, since 0.1.12). Artifact pages, GitHub
  issues, comments, pull requests and releases, commits checked in their tree, pushes and npm
  releases, one line each in `_claude_publications.jsonl` with the `tool_use_id` and
  `prompt_id`. `@miadi/hooks-interpreter` 0.5.0 reads it with the files-written index and the
  session's `_terminal_binding.jsonl` (jgwill/Miadi). `tests/publications.sh`, 43 checks.
- **The Artifact comment threads** (`lib.sh`, `artifact_comments.sh`, since 0.1.16). Guillaume
  opens a thread per comment on a page and follows each one up. The threads reached the session
  only as raw `ArtifactComments` calls in `_claude_PostToolUse.jsonl` and as prompts in
  `_claude_user_inputs.jsonl`. Now a comment sent to Claude, an auto-reply notice, and the
  tool's read, reply and resolve add lines to `_claude_artifact_comments.jsonl` by artifact url
  and thread id: each comment once, a thread's state when it changes. A read hands the hook
  every thread with full text even when the model sees a capped list. A comment nobody reads
  or sends to Claude never reaches the session. `tests/artifact-comments.sh`, 43 checks.
- **The `/btw` index** (`lib.sh`, `claude_btw_capture`, since 0.1.17). No hook fires for `/btw`.
  On 2026-10-21 Guillaume forked a `/btw` in `episode-120-mia-companion` and talked to the fork
  twice: the question was in `~/.claude/history.jsonl` only, the rest only as raw lines of the
  transcript copies, and the fork was labelled `unknown`. Each archive pass now reads the
  session's `/btw` lines from `history.jsonl` (the sweep reads it once), each `/btw` fork's
  transcript (a fork whose second line is the person's question) and the main transcript's
  task-notifications for those forks, and appends to `_claude_btw.jsonl` the events it does not
  hold yet. `.btw.stamp` skips a pass when no source changed. The answer to a `/btw` never forked
  is kept nowhere by Claude Code. `tests/btw.sh`, 38 checks. jgwill/miadi-orchestration-kit#95.
- **Credential files are listed, never copied** (0.1.12). `written/` copies every text file a
  call wrote, and the sanitizer redacts token shapes, not a password on a line of its own. A
  file whose name says it holds credentials (`.env*` but not `.env.example`, keys,
  `.netrc`, `.pgpass`, `.npmrc`, cloud credentials, Terraform state) gets an index line with
  the note `not copied: its name says it may hold credentials` and no hash. The sanitizer
  redacts the password in `scheme://user:password@host` and in PHP `define('…PASSWORD…', …)`
  since 0.1.12, in every capture. `*.env` stays on the list although it also holds harmless
  files (`.hch/issue_N.env`): a missing copy costs less than a copied `prod.env`. Found
  by the first review of 0.1.12 (a `vercel env pull` would have copied a Neon URL with its
  password).
- **The binding line names its own session's agent** (0.1.12). `_tb_agent_pid` takes the
  nearest ancestor registered in `~/.claude/sessions/<pid>.json` for the hook's session id. A
  `claude -p` started inside another session is not registered there, and until 0.1.12 its
  binding line took the parent session's pid, name and command line (seen on 2026-10-11 with
  session `a8d71f4d`). `tests/binding-agent.sh`, 4 checks.
- **The binding line names the mission that started a session** (0.1.12). A seat that
  `skills/miadi-run` launched is told `Read <brief> whole first` by tide, the second prompt
  after `/mia-listen`. The first prompt naming a `…/<id>/prompt.md` with a
  `miadi-run/mission@1` mission.json beside it appends a `session.mission` line whose `mission`
  block holds the pinned prompt reference, version, sha256, trace and episode
  (`source: "prompt"`). `MIADI_RUN_MISSION` and `MIADI_RUN_HOME` in the agent's environment put
  the same block on every line (`source: "env"`). tide does not pass that variable into the
  pane today. It needs `tmux new-session -e` in tide-runtime, a change left to Guillaume.
  Settled with the miadi-run seat on 2026-10-11. `tests/binding-mission.sh`, 19 checks.
- **Nothing on stdout.** Claude Code injects the stdout of SessionStart and UserPromptSubmit
  hooks into the conversation. The binding writer prints nothing.
- **SessionEnd returns at once.** Claude Code cancels SessionEnd hooks after 1.5 s and prints
  "Hook cancelled" on exit. `session_end_hook.sh` reads the agent's pid and command line, then
  runs everything else in a detached copy of itself. Work added to SessionEnd goes after the
  `--detached` line. Earned in 0.1.1.

- **The workspace clone guard** (0.1.13). On 2026-09-27 a session committed and pushed
  miadisabelle/home from `/workspace/repos/miadisabelle/home`, while the repo is worked on in
  `/home/mia` (`/src/Miadi/config/stc-workspaces.json`). The next pull in `/home/mia` stopped
  on a rebase conflict on 2026-10-12. The guard refuses Write, Edit, MultiEdit, NotebookEdit,
  a Bash redirect, and `git commit` or `git push`, when the target lies in
  `<autoClonePath>/<owner>/<repo>/` and the config maps that repo to another localPath that
  exists on the host. Reads, `git fetch` and `git pull` stay open. The config is
  `$MIADI_SRC/config/stc-workspaces.json` (or `STC_WORKSPACES_CONFIG`). A host without
  `MIADI_SRC`, or without the file, has no guard and keeps the full capture (0.1.14).
  To work in a clone on purpose, the config's localPath changes first. jgwill/workspace#60.

## Not here: the session issue

The ilex prototype's two hooks, which open a GitHub issue at a session's first prompt and
comment on it at each exit (jgwill/binscripts branch `hooks/portable-session-dir`), are not in
this plugin, and will not be: this plugin records and never publishes. They are their own
plugin, `claude/miadi-session-issue`, opted into per session, specified in
`rispecs/chronicle-github-sessions-observability/`. It reads this plugin's files from the same
session folder (same root chain) and writes only its markers, its texts, `trace.log` lines and
`by: "hook"` lines in `_claude_publications.jsonl`. It carries a copy of
`hooks/secret_capture_sanitizer.sh`: when the sanitizer here changes, copy it there too.
jgwill/miadi-orchestration-kit#89.

## Where it is installed

- gaia, mia: installed on 2026-09-28 from this kit's marketplace, with the `hooks` block removed
  from `~/.claude/settings.json` (backup: `~/.claude/settings.json.bak.260928-before-a9-cutover`).
  Checked: a new session wrote each event once, with its pane and team.
- eury, mia: installed on 2026-09-30 from the GitHub marketplace (`jgwill/miadi-orchestration-kit`),
  with the 14 `claude_hooks` commands removed from `~/.claude/settings.json` (backup:
  `~/.claude/settings.json.bak.260930-before-session-observability`). They pointed at
  `/src/scripts/claude_hooks`, a copy last changed on 2026-07-16. The plugin writes the same 30
  capture files plus `agents/<id>.transcript.jsonl` and the binding line. The herdr
  `SessionStart` hook stays in `settings.json`.
- gaia, jgi: installed on 2026-09-30 from the GitHub marketplace, with the 14 `claude_hooks`
  commands removed from `~/.claude/settings.json` (backup:
  `~/.claude/settings.json.bak.260930-before-session-observability`). The herdr `SessionStart`
  hook stays. Checked: the resumed session and a headless session with a subagent wrote each
  event once, with Stop, SessionEnd, `_transcript_final.jsonl`, `agents/<id>.transcript.jsonl`
  and a start and end binding line (pane `%3`). The session that made the edit stopped
  capturing at the edit: Claude Code reloaded `settings.json` at once, and the plugin's hooks
  load only at the next start. Its last tool calls, its Stop and its SessionEnd were not written.
- gaia, ava: installed on 2026-10-06 from the GitHub marketplace (0.1.5), with the 14
  `claude_hooks` commands removed from `~/.claude/settings.json` (backup:
  `~/.claude/settings.json.bak.261006-before-session-observability`).
  Checked: a headless session wrote each event once, with
  `_transcript_final.jsonl` and a start and end binding line.
- ilex (Termux, Pixel 2), u0_a194: installed on 2026-10-14 from the GitHub marketplace
  (0.1.14) by Guillaume. `settings.json` had no `hooks` block, so nothing was removed. The root
  is `MIADI_SESSION_DIR=/data/data/com.termux/files/srv/miadi/sessions`, from the shell
  environment (binscripts `etc/bash_env_common`), not from `settings.json` `env`. Checked: the
  session running at the install wrote each event once under that root, with its binding line
  (pane `%16`).

An installed plugin is a copy in `~/.claude/plugins/cache/`. A change here reaches an installed
host only after the version in `.claude-plugin/plugin.json` and in the kit's
`.claude-plugin/marketplace.json` goes up, followed by
`claude plugin marketplace update miadi-orchestration-kit` and
`claude plugin update miadi-session-observability@miadi-orchestration-kit` on that host. Sessions
pick it up when they start.

## Cutover rule

When a host enables this plugin, remove the `hooks` block from that host's `settings.json`.
With both wired, every event fires twice. Cut over one user at a time, and only on that user's
word: their `settings.json` is theirs.
