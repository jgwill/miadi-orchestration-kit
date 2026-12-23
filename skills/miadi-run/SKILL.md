---
name: miadi-run
description: >
  Start a terminal mission from one pinned version of a `miadiRun-…` prompt, with its
  research trace and its episode. Verbs: create, resolve, prepare, launch, given, start,
  prompt, observe. Prepare never executes, and launch needs the person's explicit word.
  Triggers on "miadiRun", "miadi-run", "prepare the mission", "launch the mission",
  "start a session from that prompt", a `miadiRun-…` name, or a trace id given as the
  source of a mission.
metadata:
  type: skill
  version: 0.13.0
  issue: jgwill/miadi-orchestration-kit#84
---

# miadi-run

Earned 2026-10-11. Trace `miadi-tracing:ceremony/trace/d87a4c119eb24fb4a718c29e130bd642`
(session `miadi-reciprocal-mission-261011`) defines the mission prompt name and two acts.
**Prepare** gets the terminal ready and attaches the prompt to its episode, with nothing
running. **Launch** is an explicit act that sends one prompt version. Revising a prompt never
launches an agent. This skill and `miadi-run.mjs` beside it carry that out. The script uses
existing doors only: the tracing provider, the episode door and `tide companion open`.

```bash
R="node $MIADI_ORCHESTRATION_KIT_ROOT/skills/miadi-run/miadi-run.mjs"
$R create  <prompt-name> --text-file F [--domain ceremony|creative|eng] [--trace <trace-id>] [--session S]
$R resolve <prompt-name | trace-id> [--domain ceremony|creative|eng]
$R prepare --prompt <name> --version <N> --trace <trace-id> --episode <ref> [--seat mia] [--add-dir DIR]... [--dry-run]
$R launch  <mission> --authorized-by <who>
$R given   <mission> --session <claude-session-id | 8-char prefix | tmux-session> --authorized-by <who> [--at <iso>]
$R start   <prompt-name> --text-file F --episode <ref> --team <id> --session <tmux name> --authorized-by <who> [--cwd DIR] [--domain eng] [--dry-run]
$R prompt  <mission>
$R observe <mission> --kind research|return --summary "<text>" [--detail-file F]
$R observe --trace <trace-id> --kind research --summary "<text>"
$R show    <mission>
$R backfill <mission>
$R drafts  [--dry-run] [--quiet]
$R drafts  --set-aside
```

A mission is `<prompt-name>.v<N>`. Its record is `$MIADI_RUN_HOME/<mission>/mission.json`
(default `~/.miadi/missions/`), beside `brief.md`, the read-only brief tide asks the seat to read
first. The brief holds no prompt text. It names the pinned version and the `prompt` command that
reads it from the provider, tells the seat to begin the mission without waiting for a take, and
gives the `return` command. A seat therefore starts from the prompt in the provider, never from a
copy on disk (Guillaume, 2026-10-13). The first launch, that day, opened a seat that read a copy and
then only listened.

## The eight verbs

0. **create** is for a person who gives the prompt name and its text together, for example
   `/miadi-run miadiRun-2610121041-pde-into-miadi-chronicle <the text>` (Guillaume,
   2026-10-13). Write the text after the name, exactly as given, to a file in your scratchpad,
   and pass it as `--text-file`. Create adds one version in the domain that already holds the
   name, else in `--domain` (default `ceremony`), and sets no label. It refuses a name outside
   the `miadiRun-` convention and a text equal to the latest version. It then records the version
   as `research` on the trace given with `--trace`, or opens a new trace (named after the prompt,
   session `--session`, default the prompt name) whose root observation is that version. It
   prints the `prepare` command to run next. Langfuse may take a minute to make a new trace
   readable; prepare refuses until it is.
1. **resolve** reads metadata only. For a prompt it returns the domain, versions and labels. For a
   trace it returns the domain, name, session and observation count. Use it to pick the version
   the person means.
2. **prepare** takes `--version` as a number, never a label. It reads that version's text and
   records its sha256, then makes three requests:
   - It asks the episode door to hold the prompt (`is-prompted-by`) and the trace (`is-traced-in`).
   - It asks `tide companion open --format json` for the seat's plan, without `--run`. That plan
     names the tmux session.
   - It adds a `preparation` observation to the trace.

   The same version prepares once. A revised prompt is a new version in the provider and a new
   mission here. Send `--dry-run` first. It asks the episode door with `dryRun: true`, prints the
   observation it would send and leaves no record.
3. **launch** needs `--authorized-by <who>`, the person's explicit word. Before it runs, it
   compares the provider's version with the recorded sha256 and refuses on any difference. It then
   runs `tide companion open --run`, which primes the seat and asks it to read `brief.md` first,
   and adds an `execution` observation with the seat's tmux session and
   tide session row. A mission launches once.

   tide types the brief's path only when its plan state is `create`, `archive-then-create` or
   `re-arm: launch in the existing shell`. When a seat is already listening, or is re-armed or
   resumed, the mission prompt never reaches it. So launch asks tide for the plan again and
   refuses in any other state (exit 7). Prepare records `delivers_brief` and warns (exit 8).
   Close the seat, or archive it on the person's word, then launch.

   tide runs only in controller mode from a terminal. When it refuses, the mission stays
   prepared and the script prints the command for the person to run themselves
   (`! node …/miadi-run.mjs launch …` or their own terminal).
3b. **given** records a mission that was handed by hand to a seat that already runs. That is
   usually a tmux session named after the prompt, where the person, or a coordinator acting on the
   person's word, sends the mission. This is how both missions of miadi-chronicle:558 ran on
   2026-10-15, and until this verb existed their records stayed `prepared` and their prompt pages
   listed nothing. It needs `--session`, which takes the seat's Claude session id, an 8-character
   prefix of it, or its tmux session, looked up in the binding line. It also needs `--authorized-by`
   (exit 3 without it), and the provider's version must still match the pinned sha256 (exit 5).
   `--at` records when the mission was given, if that was earlier. Nothing is typed and nothing is
   started. The record gets `launch.via: "given"` and the seat's `claude_session_id`, and an
   `execution` generation links that seat to the prompt version. A mission is given or launched
   once.

3c. **start** (0.12.0) opens a new seat on a new prompt version in one command. Guillaume,
   2026-11-10: "you would have the command you need to actually start a session this way with the
   actual prompting and the way we intended to use here". Until then it took three commands a seat
   had to remember: create, prepare, then `mctgo --mission`. Start refuses before writing anything
   when the tmux session `--session` exists (exit 4), when `--authorized-by` is missing (exit 3),
   or when the name breaks the `miadiRun-` convention (exit 2). It then runs:
   - **create** in `--domain` (default `eng`), whose new trace takes the tmux name as its session.
   - **prepare** with the version and trace create returned, on `--episode`. It retries while the
     provider cannot read the new trace yet, every `MIADI_RUN_START_POLL_MS` (5000), for at most
     `MIADI_RUN_START_WAIT_S` (180). Past that it stops (exit 4) and prints the prepare and mct
     commands to run once the trace is readable.
   - **`mct new <team> <session> --remote -d --mission <prompt>.v<N> --authorized-by <who>
     [--cwd DIR]`**, the command `mctgo` wraps (jgwill/Miadi `scripts/fn_miadi.sh`, @miadi/chronicle-tui).
     mct declares the team, starts the agent with `MIADI_RUN_MISSION`, pastes "Read <brief> whole
     first" once the agent is ready, and records `given` itself. `MIADI_MCT` overrides the binary.
     When mct refuses, the mission stays prepared and start prints the mct line (exit 6).

   It prints the mission id, the prompt, the trace, the tmux name and `open`: the line
   `~/workspace/.mino/bin/session-door <session id> --open` once the seat's binding line, written
   since this start, names its session (it waits `MIADI_RUN_START_BIND_WAIT_S`, 30), otherwise the
   tmux name. `--dry-run` writes nothing. It prints the create, prepare and mct lines it would run,
   and runs `mct new … --dry-run` without `--mission`, because mct refuses a mission that is not
   prepared yet.

   **show** lists `seats`: the session a launch or a hand-off recorded, every session whose
   binding line has a `session.mission` line for this mission (capture plugin 0.1.12 and later),
   and every session that signed one of the mission's events (`source: "signed"`). A `return`
   carries the same ids as `seat_sessions`. From the trace you can then open the session that did
   the work.
4. **prompt** `<mission>` prints the pinned version, read from the provider, and refuses (exit 5)
   when the provider no longer holds the text that was prepared. It is the seat's first read.
5. **observe** adds `research` (discussion of the prompt, with or without a mission) or
   `return` (findings, commits, new questions, after a launch). Only prepare writes
   `preparation`, and only launch and given write `execution`.

   `execution` (the pinned version given to a seat) and `return` (what the seat made of it) are
   written as generations linked to that prompt version (`--prompt-name`, `--prompt-version`), so
   the prompt's page in Langfuse lists every mission it started. `research` and `preparation`
   stay events. This needs coaia 0.5.3 or later (jgwill/coaiajs#14), and coaia 0.8.1 or later
   on a fresh install (jgwill/coaiajs#15). An older coaia refuses the options, and the
   observation is reported as not written (exit 8).

   From 0.6.0 (jgwill/Miadi#868), each event and observation is signed with the session that
   wrote it, from `CLAUDE_CODE_SESSION_ID`. The signature appears as `prepared_by`,
   `launch.recorded_by`, each observation's `by`, and `by` in the observation's metadata on the
   trace. A research or return observation also keeps its `--summary` in `mission.json`, so a
   reader of the record sees what came back without reading the trace. **backfill** `<mission>`
   reads those summaries back from the trace for a record made before 0.6.0, in time order. It
   writes nothing to the trace.
6. **drafts** (0.7.0, Episode 548 D3 and D4) carries a session being prepared to the provider.
   It reads the lines tide wrote to `<MIADI_HOME>/drafts/events.jsonl` since its last run
   (position in `$MIADI_RUN_HOME/drafts-follow.json`). Each `tide.draft.versioned` of a mctgo
   draft that names its session becomes one version of
   `miadiRun-<yyMMddHHmm>-<session>-presession` in `eng`, through `create`, under one trace per
   draft. `tide.draft.started` adds an `execution` generation linked to the last version, carrying
   the session id, and holds the prompt and the trace on an episode the draft's labels name. A
   line the provider cannot take stops the run there for the next run.
   From 0.8.0 (Guillaume's marks, 2026-10-31): the first version that names an episode
   (`miadi-chronicle://<n>`, or `miadi-ceremony://<id>` through the episode it was held for) is
   held there as `is-followed-up-by`; `started` also writes a `session.episode` line (source
   `draft`) to the binding line, so the room's Sessions card lists the session; a draft that ends
   without a session (cleared, abandoned, expired, withdrawn) leaves its ending on its trace; once
   tide gives a draft `session_id`, the prompt name ends with it and the trace takes it as its
   session. The episode door's writer token is read from the env file when the environment lacks it.
   From 0.9.0 a version's words are redacted with the credential rules tide applies to pane
   captures (`$MIADI_SRC/packages/tide-contract/schema/secret-redaction.json`, or
   `MIADI_SECRET_RULES`) before `create`; the version's commit message names what was redacted, and
   without the rules nothing is sent (Episode 548, pre-session-draft-audience.md, F5 and H1a).
   From 0.10.0 a session that began from a draft is written as a mission,
   `$MIADI_RUN_HOME/<prompt>.v<N>/mission.json` with `launch.via: "draft"`, the person who
   pressed Enter as `authorized_by` and the agent's session id, so `/missions` lists it (H5).
   From 0.11.0 `tide.draft.readied`, `unreadied` and `due` (ironsilk 0.9.61) are kept on the
   prompt's trace as research events: when the person flagged the text, and whether tide pressed
   Enter or held, and why (Episode 548, pre-session-draft-ready.md). On gaia the user timer
   `miadi-run-drafts.timer` runs it every 2 minutes (`--quiet`, log
   `~/.miadi/missions/drafts-follow.log`).

   From 0.13.0 one record never holds the ones behind it (2026-12-23: the queue had stood on one
   record since 2026-12-03).
   - **Why a trace stops answering.** Langfuse answers for a bounded time, 30 days on its free plan
     (its pricing page, "data access"). The rows are kept and are not answered: the read is HTTP 200
     with no row. Prompt versions have no such bound. A record that hangs under an older trace
     could not find the root to append under.
   - **The root is kept.** The state keeps each trace's root observation from the moment it is opened
     (`rootObservationId` in coaia's answer) or first read, so a draft that lives longer than that
     still lands under its trace.
   - **Set aside.** A record that can never land goes to `set_aside` in `drafts-follow.json` with its
     reason, and the run goes on. That is a trace without a kept root that answers nothing a day after
     it was opened, a version the provider refuses for what it is (HTTP 400, 413, 422), and a version
     it stores differently from what was sent. The run that sets a record aside names it on stderr
     (exit 8). `drafts --set-aside` lists them all and writes nothing. The words stay in tide's log.
   - **Stopped.** A provider that does not answer, that refuses the keys or that cannot read a new
     trace yet still stops the run at that record, and the next run starts from it.
   - **Once.** The position is saved after each record. One run carries the queue at a time, and a
     second one answers `busy` and writes nothing. When the episode door stops a record halfway, the
     next run writes only what is left of it.

## What is never touched

- Earlier observations and the trace's name. Each observation is appended through
  `coaia fuse traces add-observation --parent-id <root>` under the trace's earliest root
  observation, without `--trace-name`. A parentless observation becomes another root, and
  Langfuse renames the trace after it. That was measured on 2026-10-11 on a scratch trace in the
  eng project. A trace with no root observation is refused before anything is written.
  A trace is read as its observation rows from Langfuse's Observations API v2 (0.12.1): the
  trace read `GET /api/public/traces/{id}` stops answering on 2026-11-16. A root that the legacy
  ingestion wrote before v4 is not served as a row, so the parent its children name is the root.
- Earlier prompt versions. Only `create` writes a prompt, and only as a new version with no
  label, so no earlier version and no label moves. The person may also revise the prompt in the
  provider, which makes a new version the same way.
- Keys. The domain's keys (`<DOMAIN>_LANGFUSE_*`, from the environment or one literal line of the
  first file that has it: `$MIADI_TRACING_ENV`, the user's `~/.config/miadi/tracing.env` (their home
  since 0.12.2, as `@miadi/llmops` 0.4.0 reads them, jgwill/Miadi#824), then `$MIADI_ENV_FILE`, default
  `$MIADI_SRC/.env`) travel only in request headers and in coaia's
  environment, under the three names coaia reads. `MIADI_API_TOKEN_WRITER` travels only in the
  episode door's header. No key appears in an observation, the mission record or the output.

When `MIADI_API_URL` is unset, the relations are recorded as `pending`. Hold them with the
`chronicle_episode_tracing` MCP tool, using the `reference` and `relation` shown.

## Exit codes

`2` usage or a refused flag. `3` launch, given or start without authorization. `4` unknown prompt, trace, session or
mission, a mission already prepared or launched, a return before a launch, a tmux session start
would reuse, or a trace the provider did not read within start's bound. `5` the pinned
version no longer matches. `6` tide could not plan, or mct new refused start's seat. `7` tide did not open the seat, or its plan
would not type the mission prompt. `8` the record was written, but an observation or an episode
relation was refused, tide's plan would not type the mission prompt, or drafts stopped at a record or
set one aside (stderr names which).
`9` the guard refused `--run` outside launch.

## Not yet

- **The episode room does not list missions.** The episode's sessions endpoint
  (`GET /api/chronicle/episodes/<ref>/sessions`, jgwill/Miadi#769) reads the binding line but not
  its `session.mission` lines. That change belongs in jgwill/Miadi.

- **A session-fork lane.** `miadi-fork open` (`claude/miadi-session-observability`) opens a
  branch with no starting prompt, so it cannot deliver a pinned version. It needs a `--brief`
  option in that plugin first. Until then the launchers are the companion seat (launch) and
  `mct new --mission` (start).

## Test

```bash
node --test $MIADI_ORCHESTRATION_KIT_ROOT/skills/miadi-run/*.test.mjs
```

The test runs the script as a process. Stub `tide`, `coaia`, `tmux`, `mct`, `claude` and
`miacompanionyolo` on PATH log every call, and a local server answers as Langfuse and as the
episode door. It proves these things:

- Prepare asks tide only for its plan and starts nothing.
- Every observation hangs under the root, never as a new root.
- Prepare refuses `--run`, `--launch` and `--authorized-by`.
- A version prepares once.
- Launch needs authorization and a matching sha256.
- The brief holds no prompt text, names the pinned version and starts the seat; `prompt` reads
  the provider and refuses a changed text.
- The four observation kinds stay distinct. Execution and return are generations linked to the
  pinned prompt version, and research and preparation are events.
- Create writes the text exactly as given, sets no label, refuses a repeated text, and opens a
  trace or appends under the given trace's root.
- Start refuses a name outside the convention, a missing `--authorized-by` or flag, and an
  existing tmux session before the provider is even asked. Its dry run writes nothing and runs
  only `mct new … --dry-run`. A real start creates the version, prepares it after the provider
  twice cannot read the new trace, runs mct with the mission, and names the seat's session from a
  binding line written since it began, or prints the tmux name. It stops at its bound with the
  next commands, and keeps the mission prepared when mct refuses.
- No key reaches a log, a record, a request body or the output.
