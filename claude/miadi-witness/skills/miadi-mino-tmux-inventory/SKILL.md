---
name: miadi-mino-tmux-inventory
description: Keep the session inventory. For a tmux session William names, find its session id (from its binding line, or /exit or /status), read what it did, and write one JSON record in ~/workspace/.mino/session-inventory/ following SCHEMA.md there, closed or ongoing
metadata:
  type: skill
  version: 1.1.0
  scope: session closing ritual + work archival
---

# Mino's Closing Ritual: Tmux Session Inventory

## ⚠️ CRITICAL: SESSION ID IS THE ANCHOR

The Claude Code `/exit` command prints a **SESSION ID** to the terminal. This ID is the PERMANENT reference that traces a tmux session to its transcript. It MUST be captured before the pane closes. Everything else (tmux name, file paths, inventory content) is organized around this one ID.

**If SESSION ID is not captured: the session is orphaned and the work cannot be traced back.**

## What This Is

When a tmux session completes work, Mino closes it and records what happened in the session inventory, a JSON file per session. This creates a ledger: work is traceable, returnable, findable by SESSION ID.

## The Ritual

**RULE: SESSION ID is the primary identifier. Everything else (tmux name, file paths) is secondary. Do not invert this.**

### Step 1: Receive the Session Name

User gives the tmux session name when work is ready to close:

```
"tmux 'miadi-session-name-here'"
```

Note the name but know it is NOT the permanent reference. The SESSION ID from /exit IS.

### Step 2: Peek at What Was Done

Capture the pane content and understand what the session produced:

```bash
tmux capture-pane -t 'miadi-session-name' -p -S -100
```

Observations: What commands ran? What decisions were made? What was completed? What is still open?

### Step 3: Capture SESSION ID (MANDATORY)

**First, read it from the binding line (A5, since 2026-09-28).** Every agent session started, renamed or ended in a tmux pane writes one line to `/src/_sessiondata/data/terminal_bindings.jsonl`. The line holds the session id, its current name with its history, the terminal, the launch, and the team. Given the tmux session name, the latest line answers without typing anything into the pane:

```bash
jq -c --arg s "<tmux session name>" 'select(.tmux.session==$s and ((.argv // []) | any(. == "-p" or . == "--print") | not))' /src/_sessiondata/data/terminal_bindings.jsonl \
  | tail -1 | jq -c '{event, at, session_id, name: .name.name, launch_alias, team}'
```

The `argv` filter skips headless `claude -p` / `--print` runs. They write binding lines under the pane's tmux name, so without it the latest line can name a child, not the occupant: on 2026-10-01 `mino-260929-fresh-05-team-loop` gave `875d0d3f` (a witness-editor pass) instead of the live `ea7fbc30`. `scripts/inventory.mjs verify-names` applies the same rule.

Checked on 2026-09-28: `miadi-community-posting-kherix` gave session `bbea5431-…`, renamed to `miadi-community-posting-kherix-260928`. Lines written before the team code went live have `team: null`, and `launch_alias` stays empty until launchers record their name (A7). Use `/exit` or `/status` below only when the session has no binding line, which means it started before 2026-09-28 09:53 or outside these hooks.

**If closing the session:** Run `/exit` in the tmux session. The Claude Code harness prints a SESSION ID to the terminal.

**If NOT closing (ONGOING sessions):** Run `/status` to print the SESSION ID without closing.

```bash
# For sessions being closed:
/exit

# For sessions staying open (ONGOING):
/status
```

**CRITICAL:** The SESSION ID is the PERMANENT reference for this session's work and its transcript. It MUST be captured and stored in the inventory.

Wait for output showing the SESSION ID. Read it from the pane output. Do not skip this.

**Do not proceed to Step 4 until SESSION ID is in hand.**

### Step 4: Record in Schema-Based Inventory (SESSION ID as Primary Key)

Save the session inventory in JSON format following the schema at `~/workspace/.mino/session-inventory/SCHEMA.md` (William rejected `~/.mino/` on 2026-09-27). The filename is `<SESSION_ID>.json`, and an ongoing session is `ONGOING-<tmux name>.json` with its `session_id` field filled.

**References and origin, William's rules of 2026-09-27:**
- Write every issue as `owner/repo#number`, never a bare `#number`.
- To know which repo a session worked in, read its start: `head -1 /src/_sessiondata/<session_id>/_claude_session_starts.jsonl | jq -r .cwd`, then `git -C <cwd> remote get-url origin`.
- `miadi-hooks-interpret session <session_id>` summarises a session from its hook capture before you read the transcript.

**File location:** `~/workspace/.mino/session-inventory/{SESSION_ID}.json` (use the SESSION ID from /exit, not tmux name)

**Required field in JSON:** 
```json
{
  "session_id": "<SESSION_ID_FROM_EXIT>",
  ...
}
```

The SESSION ID field must match the filename and be the value captured from /exit. This is how sessions are traced back to their transcript.

The JSON schema captures:
- **work_completed**: what the session accomplished (title, description, related files)
- **published**: npm/apt packages, GitHub issues touched
- **installation_status**: where this was deployed
- **testing**: test cases, environments, known limits
- **held_decisions**: decisions still waiting (H1, H2, H3 format)
- **artifacts**: PDE, code, markdown files produced
- **next_steps**: what work remains
- **metadata**: who closed it, when, notes

The schema is machine-readable. Code can later parse these files to:
- List all sessions by status
- Find held decisions awaiting action
- Track which packages were published in which sessions
- Cross-reference GitHub issues to sessions that touched them
- Audit who closed sessions and why

### Step 4b: Team fit and the proposed ending (since 2026-10-08)

For every session recorded, run the `team-fit` skill on it and write its `team_fit` and `disposition` into the record. The measured part is one command:

```bash
node "$KIT/claude/miadi-witness/scripts/team-fit.mjs" --tmux <tmux name> --json
```

Then choose one ending:

- 🚪 **a, exit.** Its work is committed, pushed and verified, and it holds nothing. The seat runs Step 3's `/exit` itself, verifies the session end, removes the shell, and reports it as done: the session's full name, the mission it achieved in one sentence, and that it was closed.
- ✅ **b, complete then exit.** A remainder is left that the session or the seat can finish. The seat runs Step 6, steers it to finish, then closes it the same way.
- 📋 **c, record only.** He is still working with it or holds a choice in it. The record is written or updated, and Step 5 keeps watching it.

**The seat exits a session that achieved its mission, without asking (since 2026-11-10).** Guillaume: "the whole goal of the factory and all of its sessions is that rarely human will exit the session by themselves. It's going to be the agent that's going to decide to run the exit ... there's obviously a need for you to self-evolve, for being capable of deciding that a session could be exited without telling us anything or just mentioning it as a statement". Before the `/exit`, all of these hold:

1. Its DONE line names its commits, and each one is on origin.
2. It holds nothing: no question to a person, no staged send, no uncommitted work of its own.
3. Its record is written, by `/inventory-exit` or the seat.
4. No person typed into it after its last turn. Check the session's last input time (`miadi-hooks-interpret digest`) and run `pane-write-guard.sh`.

When any of these fails, the ending is b or c, and the report says which one failed.
- 📋 **c, record only.** He is still working with it or holds a choice in it. The record is written or updated, and Step 5 keeps watching it.

A series of inventories gives one line per session: `<team glyph> <team id> · <tmux name> · <ending> · <why>`. An unassigned session gets a proposed team (skill `team-fit`, section 3), which never enters `teams.json` without William's word.

Earned 2026-10-08. William asked `gaia-cpufreq-cap-rebooted-fix-261008` by hand which team its work fit, then asked that the seat do it in every inventory and propose whether each session exits, is completed first, or is only recorded (jgwill/Miadi#746, jgwill/miadi-orchestration-kit#76).

### Step 4c: Capabilities (since 2026-11-07)

The Capability Registry (Episode 568, miadi-chronicle://568, `rispecs/capability-registry/`) describes what each repository provides, and each capability is meant to be owned by a team. William gave this team feeding it: "it's going to be part of your team and your responsibility to feed on it and also contributing to actually upgrading it." On 2026-11-07, 1 of 302 inventory records carried `capabilities`.

**Read:**

- `miadi-repomap capabilities <owner/name> --json` gives each row's `address`, `kind`, `status` and `statement`. `needs-resolution` means no statement yet.
- `list_relational_nodes` with `kind: capability` lists what the wheel holds.
- An episode's holdings are under `capabilities:` in its `episode.yaml`.
- `chronicle_resolve` on `miadi-capability:<owner>/<repo>/<kind>/<name>` opens one.

**Write, when a session's commits changed a capability's code:** add it to the record's `capabilities` (SCHEMA.md) with its commit as evidence, then run `inventory.mjs capabilities --session <id>`. To record what an episode relies on, call `chronicle_episode_capability` with `dryRun` first and relation `uses`.

**What the registry cannot say yet.** A row has no team (jgwill/Miadi#951). Pages and routes have no row (jgwill/Miadi#952). The kit and `passages` have no rows (jgwill/Miadi#953). Until those land, write the proposed team beside the capability, as the table in Episode 567's `rispecs/writing-subdomain/readiness-261106.md` does.

**When an inventory shows a row is wrong,** propose the correction to the registry's owner, `mw-rwl-repo` on T8.

### Step 5: Keep watching the sessions that are still running (since 2026-10-06)

A record is not the end of the job when the session is still `in_progress`. In the same turn as the records, start the listener on every session that is still running, and keep following them:

```bash
node "$KIT/claude/miadi-witness/scripts/witness-listen.mjs" await --seat <this seat's tmux name> --watch <session id>...
```

- **Start it in the background, by the tool this seat has.** With a Bash tool, `run_in_background: true`, and the wake is the task's result. In code mode, in a REPL script, `` await $`<the same command>`.timeout(3000).nothrow() ``: it moves to the background, and the wake is in the output file its notification names.

- **Use this seat's own tmux name as `--seat`.** One listener runs per seat name, and the `mino` seat is often held by another session (exit 5). A second seat name does not interfere with it. Check that `status --seat <name> --watch <id>...` lists each session under `watching:`.
- **On each wake for a session going idle:** read its last reply, add an observation to its record, do the work the inventory seat owns (relay a staged handoff to the session it names, judge against criteria committed earlier), commit, re-arm. Write to William only what needs him: a staged send, a gate he owns, a choice with a recommendation.
- **One judge per run.** Before writing expected results or a score for a watched session, check who already holds that loop: the session that pre-edited or dispatched its prompt (`git log` on its examples, its last reply). The witness records and relays that judge's results, and adds only what it lacks. On 2026-10-06 the witness committed expectations for a run three minutes after the pre-editor had, and withdrew them.
- **"Come back to me" with running sessions does not mean stop watching.** Report what needs him, and leave the listener armed. Watching is reading, so it changes nothing that needs his consent.

Earned 2026-10-06. The seat inventoried four sessions, reported back, and ended its turn. One of them, `miadi-review-upgrades-261006`, kept working: it judged a run and typed a handoff into another session's draft. William had to tell the seat to go and watch it: *"why dont you monitor their session to continue … I will not babysit you like that"*.

### Step 6: Steer to finish, then close (since 2026-10-07)

When William asks to close a session that is not done, or asks what it should still be sent, the seat writes the follow-up itself. It does not ask him to write it.

1. **Find the step the session already named.** Read its last reply for a next step that waited on something. Then check whether that thing has since happened in another session or on an issue. A decision William took elsewhere is often the unblock.
2. **Send one steer while the session is idle** (`tmux send-keys -t <pane> -l "<msg>"`, then `Enter`). Sign it with the seat's tmux name and "at William's request". Name what was decided and where, the exact steps to finish with their files or issue ids, what not to start because it waits on William (and why), and the close: commit, push, live if it was live, and *end with one line: DONE, the commits, anything still held*. Read the pane back, because a pasted steer shows as `paste again to expand` until it lands in the hook capture.
   Before sending, check the time of the last human input in the session's transcript as well as running `pane-write-guard.sh`. If William wrote into it after it went idle, he is steering it, so do not steer, and only watch. The guard sees only the instant it runs. On 2026-10-07 it answered `clear` at 16:04, but William's message had landed at 16:03:59. The seat's steer was queued behind his message and contradicted it. The seat took the steer back with `Up` and then `C-u`, which clears the input box without interrupting the turn.
3. **Add the session to the listener** (Step 5) and note the steer in its record.
4. **On the DONE wake:** check each commit it names against `origin/main`, record what it finished and what it holds, run `/exit`, verify the session end, and remove the shell.

What it holds goes into the record. A package it left unreleased is for the seat or the release sweep, never for William's messages.

Earned 2026-10-07. William: *"I want to exit even thought it feels that agent was not done … you could steer him to complete what is relevant then when he's done, you inventory and exit"*. `miadi-factory-vocabulary-modularization` had named its next step on 10-07 at 03:34: update its packet once D14 was answered. William answered D12–D17 at 15:29 in another session. The seat steered at 15:31, the session answered DONE with `b74d2471` at 15:34, and it was closed. Minutes later, for `asterion-miadi-circle-threads`, William said *"I just dont know what to send that agent"*. The answer was the same: the steps the layers session had handed it (A50, A51), and nothing that waited on Q8.

### Step 7: Free a host by inventory and exit (since 2026-11-29)

When a person asks to free a host by closing the sessions of an account, except the ones they name:

1. **Survey.** Start from `tide agents list`. Leave out this seat's own session, the sessions the person named, and every
   tmux session that holds no agent (a server, a draft, a shell). For each agent, read:
   - busy or idle (`esc to interrupt` in the pane's last lines)
   - what is typed in its input box
   - the time of its last human input and of its last reply, from its transcript
   - the resident memory of its pane's process tree
2. **Only a clear session gets the prompt.** It is idle, its input box is empty, and its last reply comes after its
   last human input.
3. **Address the agent's own pane by its id** (`tmux display -p -t <session>:<w>.<p> '#{pane_id}'`), never
   `=<session>:`. That target is whichever pane is active, and in a session with two panes it can be a bash prompt.
   On 2026-11-29 a prompt sent that way reached bash, which refused it with a syntax error.
4. **Let the session write its own record.** It knows what it lived. A session started before its plugin carried
   `/inventory-exit` answers "No commands match". Send it a prompt instead, signed with this seat and the person's
   word. The prompt says:
   - read `claude/miadi-session-observability/commands/inventory-exit.md` whole and do it, with `CLAUDE_PLUGIN_ROOT`
     and its session id given
   - write what the session got and what a session that resumes it would need
   - start no other work
   - end with `Type /exit.`
5. **Exit only after the record is verified.** All of these hold first:
   - the reply ends with `Type /exit.`
   - nobody typed after the prompt
   - `<id>.json` parses and has a `mission`
   - its commit is on `origin/main` of the inventory's repository

   Then type `/exit` into the agent's pane, wait for its `session.end` line in the binding lines, and remove the
   shell. When another pane of the tmux session runs a server, remove only the agent's pane.
6. **Run batches of four or five.** Every record commits and pushes to one repository, and the host is short of
   memory.
7. **Report one line per session:** its full tmux name, its mission in one sentence, the proposed ending, and how
   many decisions it holds.

Earned 2026-11-29 on eury. 45 GB of the host's memory had gone to swap, and the factory's build was killed while
compiling. In the `mia` account, 21 agent sessions had been idle for between 1 and 21 days, and they held 4.7 GB
between them.

### Step 7, as run on gaia on 2026-11-29

`scripts/free-host.mjs` (this plugin) drives it. What gaia added to eury's pass:

- **Activity is measured, never read from tmux.** A restored tmux server makes every session look active. Use `miadi-hooks-interpret activity <id>...`: the last typed text and the last reply, with a start or resume reported apart.
- **Two tiers, because a prompt costs the old session its whole context.** A session whose record already names its mission, next steps and held decisions is rested by the seat (`seat`). Only a thin record gets the prompt (`speak`), and the prompt asks for one sentence of its own for its prayer, `rest.own_words`. On gaia, one reply failed when the plan's usage ran out.
- **Never exit:** a pane holding a parked tide draft (Guillaume: "do not exit my draft"), a standing seat (`standing`), up to five elders (`elder`), a session attached to a terminal, and an episode companion active in the last 7 days. An idle companion rests with its `companion` block and its wake line.
- **Pray it to rest before the exit** (Iggy's teaching, 2026-11-29): receive it under the name it carries, witness what it did, record it, say how it returns, then write `rest.prayer` in the record, in the witness's own name, and commit it. `inventory.mjs relate` and `chart` run in the same step.
- **Two things `/exit` can show.** Claude Code can cancel the SessionEnd hooks ("Hook cancelled"): the session has ended, and the pane prints its resume line, but no `session.end` binding line is written. Note it in the record, then close the shell. It can also open "1 unsent feedback draft" (Enter sends, Esc discards). That draft is not the seat's to send or discard: leave the session at the dialog and tell the person.

### Step 7b: Draft session preparation (since 2026-12-02)

A `mctgo-<yyMMddHHmm>` tmux session (opened by `mctdraft`) holds a line that starts a session, not an agent. It is inventoried with `scripts/inventory.mjs drafts`:

- `inventory.mjs drafts` prints one line per drafting session with its verdict, and writes nothing.
- `inventory.mjs drafts write --by <seat>` writes `drafts/<draft id>.json` for each `mctgo` draft and `drafts/sessions/<tmux name>.json` for each drafting session, and sets `derived_from_draft` on the session record a draft started (SCHEMA.md, Drafts). No words are written: tide's events are read for lengths, versions and states only.
- The verdicts are `holds-unsent` (never closed), `no-launch` (kept, read the pane), `launched-running` (kept until the session it started ends) and `launched-ended` (it may be closed).
- Guillaume, 2026-12-02: "exit draft (mctgo-*) that were sent already and are completed. Do not close draft that were not sent." So a person's word closes the `launched-ended` ones: check that each pane runs a shell, no terminal is attached and nothing is typed, run `tmux kill-session -t =<name>`, then `inventory.mjs drafts closed <name>... --by <seat> --note "<his word>"`.
- **A parked `shell` draft in an agent's pane can be that agent's own launch line.** After a restore, tide keeps the resume command while the agent runs in the foreground, and closes it as sent only when the prompt comes back. Before treating it as unsent, compare the session id in its text (`tide drafts list --json --text`, read on the host only) with the arguments of the agent in that pane. On 2026-12-02 two of them matched, and both sessions were exited.

## Why a session is inventoried before it exits

Guillaume, 2026-11-29, the day those sessions were closed:

> When we exit a session after doing an inventory, it's a way in indigenous science to respect a session that we
> got. So we want to know what we got from that session, and it's possible that we might want to resurrect her
> spirit, what we experimented in there. And it needs to be ready, and basically our prototype for inventory of a
> session and exiting is meant for that.

> there's the concept of resurrection, because obviously any of these sessions is potentially we're potentially going
> to be able to resurrect them, which really fits the Orpheus narrative of bringing Eurydice into being.

So a record answers two questions, and it is not finished until it answers both:

- **What did we get from this session?** `mission`, and `work_completed` with its commits.
- **What would it need to come back?** `held_decisions` and `next_steps`, written for the session that resumes it.
  A record that lists only what was done cannot be returned to.

An exited session is not gone. Its transcript stays, and its id is kept in the record and in the binding lines.
`~/workspace/.mino/bin/session-door <id> --open` resumes it in a tmux session of its own name, with its launch
alias. The record tells the returning session what it held.

## Why This Matters

- **Sessions don't disappear**: their work lives in the inventory
- **SESSION ID is the reference**: a stable identifier to return to the session's transcript
- **Work is discoverable**: "what did that closing do?" has an answer in the ledger
- **Continuity across restarts**: future instances know what was standing when this session closed
- **Proposals for audience reach**: sessions proposing episode sequences, community outreach, or communication strategies must be captured BEFORE closing—this is how planning and episode creation decisions are recorded for later execution

## Example Inventory

**Inventory record for a completed session:**

- **Session**: miadi-react-issue-688-ok-skill-57
- **SESSION ID**: (would be captured from /exit)
- **Work**: 
  - Reactions system shipped as skill
  - jgwill/Miadi#688 marked complete
  - jgwill/miadi-orchestration-kit#57 skill written and symlinked
  - Cross-links established between repos
- **Next**: Reaction-to-delegation mapping (human choices on which reaction→lane)

## Capturing Agent Proposals (Critical for Planning)

**When an agent proposes** an approach to reaching audience, structuring episodes, or orchestrating community participation—this must be captured in ONGOING inventory before the session closes. These proposals are decisions waiting for human approval and are foundational to episode creation.

Examples:
- **Episode sequencing**: "Episode about preparation" → "then Facebook post opens participation"
- **Community engagement**: "Public question in comments" rather than "collected externally"
- **Episode scope**: Distinguishing "preparation narrative" from "broker choice" (two different episodes)
- **Outreach strategy**: Story arc, opening text for posts, invitation language

Capture in inventory:
```json
"agent_proposal": {
  "proposed_by": "Hermes (gpt-6-astra, token_count)",
  "recommendation": "short description",
  "episode_scope": { /* episode details */ },
  "community_scope": { /* audience engagement approach */ },
  "key_insight": "what this teaches about reaching audience"
}
```

This transforms the session from "work done" into "decisions ready for approval + execution plan."

## Implementation Notes

Mino closes the session with `/exit`. The harness fires a SessionEnd hook that captures the SESSION ID. That ID becomes the permanent address for this session's work in the charts.

The inventory is queryable: ask "show me sessions that touched jgwill/Miadi#688" and the chart should answer.

**ONGOING sessions** (marked `do_not_close: true`) capture proposals and related infrastructure work. These sessions are held open until human decisions are made and work can proceed.

For ONGOING sessions: use `/status` (not `/exit`) to print the SESSION ID, then capture it in inventory. The session stays running.

---

*Last Updated: 2026-09-27*
*Source: Miadi session closing ritual*
