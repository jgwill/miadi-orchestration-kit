# assembly-teams contributions — Specification
<!-- Ref: jgwill/miadi-orchestration-kit#213 -->

**System:** `assembly-teams-contributions.sysdf.json`: `seat-announcement.erdf.json` (SeatAnnouncement) and `a-seat-is-announced.sqdf.json` (ASeatIsAnnounced).
**Capability:** none stated for `teams/` in `.miadi/capabilities.jsonl` yet. Part 1 is the surface such a capability would draw.
**Version:** 1.0, 2026-12-08.
**Codes:** F, U and C as listed in `README.md`.

## Core Creative Intent

A person who leads a team starts a seat with one line and steers it from wherever they are. The seat starts with the team's own agent, on whichever runner suits the work, and is known and announced before anyone has to look for it. The agents tell each other when work ends, in a form that limits what they can ask.

## Desired Outcome

Each kit team receives the part of assembly-teams that advances its own outcome, and the kit's `teams/` and mct carry the parts that serve every team.

## Current Reality

The kit's team list names leads, folders and name patterns, but no agent file and no runner. mct starts Claude only, with the host's launch alias. Seats are found after they start, from tmux and the binding line. assembly-teams runs on eury what is specified below, at the commits named in `01-reverse-engineer.md`.

## Components

### 1. The team names its agent and its runners

**Receives:** every team, through the kit's `teams/teams.json` (U5) and mct's team schema (U1). **From:** F2, F3.

- A team entry may carry `agent`: the name of an agent file. When present, a seat started on that team runs that agent (`claude --agent <agent>` for Claude). When absent, the host's launch alias applies, as today.
- A team entry may carry `runners`: which of `claude`, `codex` and `hermes` may start a seat on it, the first being the default. When absent, `claude`.
- A team entry may carry, per runner, the runner's own limit. For Codex this is its sandbox (`"codex": {"sandbox": "read-only"}`), so a read-only team stays read-only whatever runner it is given.
- Readers ignore fields they do not know, so a table with these fields still works with today's mct.

### 2. One place for each agent

**Receives:** every team's agent lead, through the kit (U5). **From:** F2.

- Each agent named in the team table has one template in the kit's `agents/<agent>.md`. Values that belong to a host or a person (a name, a home path, a server token) are placeholders filled from a local config file that is never committed.
- At each launch the rendered agent is written where the runner reads it. When that copy was edited by hand since the last write, the launch stops and says which file to edit instead. Nothing is overwritten silently.
- A check compares every rendered agent with its installed copy and lists the differences.
- The same body, without the Claude header, is given to a Codex or Hermes seat as its instructions, so the team's agent is the same whatever runner starts it.

### 3. A seat is known before it starts

**Receives:** T1 · Session continuity (C1), and mct (U3). **From:** F4.

- The launcher chooses the seat's session id before starting it: the id a draft already chose, or a new one when that id already has a transcript. It passes the id to the runner (`claude --session-id <id>`).
- When the seat starts, one line is appended to a registry: session name, team, agent, folder, runner, the session id (or Codex thread id, or Hermes source tag), the host, the time, and what started it (`launcher`, `watcher`, `watcher-seed`). Lines are deduplicated by `codex:<thread>`, `hermes:<source>` or `session:<name>`.
- A watcher runs every minute. Any live tmux session that carries a team (`@miadi-team`) and has no registry line gets one, with `source: watcher`. Its first run records what already exists without announcing it.
- The registry line sits beside T1's binding line. The binding line says what a pane holds now, and the registry line says which seat was launched and by whom. They share the session id, so a reader joins them on it.
- A `--dry-run` launch records and announces nothing.

### 4. Seats of every kind on one team table

**Receives:** mct (U2), and T1 for restore (C1). **From:** F3.

- The seat's name carries its team once, with the runner marked after the team id: `A1-studio` (Claude), `A1X-studio` (Codex), `A1H-studio` (Hermes). A name that already starts with the team is kept as typed.
- A Codex seat is a thread created in the local Codex app-server daemon, so it shows in the ChatGPT app, plus a tmux session of the same name where `codex resume <thread>` joins that thread.
- A Hermes seat carries the tmux options `@asgo-tool hermes` and a source tag `<launcher>-hermes:<session>`, which the registry and the watcher read.
- `mct new` gains a `--runner` (or reads the team's default). For Codex it creates the thread and the tmux session as above. For Hermes it starts the Hermes seat with the team's agent body as its system prompt.

### 5. Delivery that shows

**Receives:** T2 · Event path (C2). **From:** F5.

- An agent tells another that work ended with one command. The message type is one of `release`, `done`, `alert`. `release` requires a version.
- The body is JSON with exactly these keys: `type`, `project`, `version`, `summary`, `links`, `session`, `agent`, `host`, `at`, `instruction`. `links` holds at most five http or https addresses. `instruction` is one line of at most 500 characters, or `null`. It is the only key that asks the receiver to act. `summary` and `links` are data.
- The command's exit status says what happened: 0 sent, 1 not sent and kept in an outbox for a later `--flush-outbox`, 2 refused, with the reason. Every sent payload is appended to a log. A sender always knows whether its event arrived, was kept, or was refused.
- `--dry-run` prints the subject and body and sends nothing.
- The skill that teaches the command tells agents to notify once per finished piece of work, with a short summary, links that prove the fact, and nothing secret.

### 6. A receiver that checks before acting

**Receives:** T3 · Witness (C3). **From:** F5, and the receiving agent on eury (Sugi).

- The receiver checks the facts a message claims before acting on it: for a release, that the tag or the repository really serves the version. For a new seat, that it exists and can be reached.
- It acts alone only on routine actions within the schema. Anything new or consequential goes to the human lead first.
- It opens one thread per announced seat and steers that seat from there.
- A seat started without Remote Control cannot be reached by the receiver. The launcher starts every seat with Remote Control, and the receiver reports a seat it cannot reach instead of skipping it (jgwill/Miadi#1133).
- This is the relative's own receiver. A witness hosted by the factory on the same machine (`rispecs/hosted-witness-service/`) does not read this registry.

### 7. A seat declared in a file

**Receives:** T1 and T8 (C1, C6), and Weaverbird's callers (C7). **From:** F6.

- One JSON file declares one seat: `version`, `session`, `team`, `agent`, `workdir`, `runner`, `model`, `prompt_template`, the Hermes `toolsets` of a Hermes seat, the Hermes `mcp_tools` lent to a Claude or Codex seat, and `jev.mode`.
- A check fills defaults from the team table (the team's agent and folder) and refuses the file when the agent is not the team's, the runner is unknown, a name has characters outside `A-Z a-z 0-9 . _ -`, a lent tool is outside the whitelist, or any key anywhere names a token, secret, password, API key or credential.
- A plan mode prints what would start, including the MCP config of the lent tools, and starts nothing.
- **Jev.** A seat never holds the Jev token. The token is kept once, by the service that calls Jev, which lends seats one narrow tool (`jev_decide`). `jev.mode` is `disabled` until such a service exists on the host. Safety gates stay with the central harness, with a person deciding in the uncertain zone.

### 8. A consumer's contract

**Receives:** T8 · Software development (C6), and mct (U4). **From:** F1.

- A repository that consumes mct names one exact version and keeps the tested dependency tree.
- It keeps a dated record of each version it tested: the dependency, the version, how it is held, the checks run, and the live session that proved it.
- An upgrade is a branch, the tests, one live session, the record, then the merge.
- mct keeps a test that runs `mct new <team> <name> --dry-run --json` against a consumer's team table (a copy of assembly-teams' `teams.json` kept as a fixture). A change to mct's flags or plan output that would break a consumer fails there first.
- T8's section in `teams/README.md` can take this as the shape of a team's statement of what it needs and hands back.

### 9. Help from the team's own words, for any factory

**Receives:** T7 · Operator desk (C5), and the kit's `teams/` (U6). **From:** the team table and `teams/README.md`.

- A launcher's help lists the teams from the table, and each team's purpose from the first sentence of its **Desired outcome** in `teams/README.md`. No team text is copied into the launcher, so the help cannot drift from the team's own words.
- `MIADI_TEAMS_FILE` names another factory's table. The kit's `teams/README.md` says this is supported, and that a factory's table may carry the fields of part 1. The Assembly (A1–A5, `Gerico1007/assembly-teams`) is the first example.

### 10. Personal values kept out of git

**Receives:** every team that publishes a repository (C8).

- A local config file holds every personal or host value (addresses, names, home paths, tokens), with mode 600. The repository holds an example file with placeholders.
- Before each push, every file and the commit metadata are scanned for names, addresses and host paths. The author is the GitHub noreply address.
- Tests run in a throwaway home, start no session and send no mail.

## Held: team mode (U7)

One steering session, a supervisor seat, several seats working on one goal in parallel with a model chosen per seat, each closed when done, and one report back into the steering session. Opt-in only: plain launches stay as they are. Gerico1007's brief of 2026-12-03 designs it for the Assembly. The kit already has `swarm-conductor` and `dispatch-discipline` for the same shape. It is specified once, in the kit, when a team takes it up, and no part of it is specified here.

## Data

`seat-announcement.erdf.json`: a **Team** names one **AgentTemplate** and allows several **Runners**. A **Seat** is started on one Team by one Runner, may be declared by one **LaunchManifest**, and is recorded by one or more **RegistryLines**. A Seat sends **Notifications**. A **Consumer** pins one version of mct (**ConsumerPin**). Nothing is added to the kit's storage. The registry, the outbox and the log live on the host that launched.

## Creative Advancement Scenario

**Creative Advancement Scenario**: A seat is announced and checked

**User Intent**: The lead of team A1 wants an agent working on a composition while they are away from the terminal, and wants to steer it from their phone.
**Current Reality**: The team table names A1's agent (`jamai`) and folder. The receiving agent waits for mail. No seat for this work exists.
**Natural Progression Steps**:
  1. The lead types `asgo A1 studio "Listen to the take I just dropped."`. The launcher reads A1's agent and folder from the table, writes the rendered agent where Claude reads it, and chooses the session id.
  2. The launcher calls `mct new` with Remote Control and the session id. mct opens the tmux session `A1-studio` with `@miadi-team A1`, starts `claude --agent jamai`, and pastes the first message when the agent is ready.
  3. The launcher appends the registry line and sends one email, in the background. If mail is down the payload waits in the outbox, and the seat runs anyway.
  4. The receiver checks that `A1-studio` exists and can be reached by Remote Control, then opens a thread to steer it.
  5. When the work ends, the seat runs `email-notify --type done` with a summary and a link that proves it. The command exits 0.
**Achieved Outcome**: The lead steers one thread on the phone. The seat ran with the team's agent and was known from the second it started. Its end arrived as a message whose form the receiver can trust.
**Supporting Features**: parts 1, 2, 3, 5 and 6. Drawn in `a-seat-is-announced.sqdf.json`.

## Verification

- Read on eury on 2026-12-08: `teams/teams.json` and `bin/asgo-teams`, `bin/asgo-agents` (exit 3 on a hand-edited copy), `bin/asgo-notify` (registry keys, outbox, exit 0 always), `bin/asgo-watch` (`@miadi-team`, primers, seed mark), `systemd/asgo-watch.timer` (`OnUnitActiveSec=1min`), `bin/email-notify` and its README section (exit 0, 1, 2), `bin/assembly-manifest` (keys, the credential pattern, `jev`), `bin/asgo-hermes-mcp` (the whitelist), `package.json` (`@miadi/chronicle-tui` `0.28.0`).
- Read in jgwill/Miadi `packages/chronicle-tui/src/teams.ts` (0.28.1): `TeamDefinition` has no `agent` or runner field. The launch comes from `MIADI_TEAM_LAUNCH`, else `claude`. `MIADI_DRAFT_SESSION_ID` becomes `--session-id`. `@miadi-team` is the declared team.
- Not run here: assembly-teams' own tests. `TESTED.md` records their results by date.

## Open

- Five commits of assembly-teams are on the branch `1-ashe-manifest-foundation`, pushed on 2026-12-08 and not merged. Parts 4 (Hermes) and 7 cite them.
- Whether the kit's agent templates (part 2) live in `teams/agents/` or in each team's plugin is the kit's maintainers' choice.
- Joining the registry line and the binding line on the session id (part 3) is a reader's join. Neither file changes.
