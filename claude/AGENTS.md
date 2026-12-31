# `claude/` — the Claude Code plugin lane

The root `AGENTS.md` has named this file as the lane's contract since the repo began.
It did not exist until 2026-08-16. This is it.

## What belongs here

A **Claude Code plugin**: a directory carrying `.claude-plugin/plugin.json`, and any of
`skills/`, `agents/`, `commands/`, `hooks/`. Installable with
`claude --plugin-dir <path>` or through a marketplace entry, on any host, without
editing that host's system policy.

| directory | state |
|---|---|
| `miette/` | a full plugin — manifest, skill, agent, command, and the repo's **first hook** |
| `mia-episode-companion/` | a plugin — the Claude Code counterpart of Episode 339's Pi episode-companion: voice-take listener, skill, developmental-editor agent, `/mia-listen`, and `phone-capture/` (iPhone → episode on this host), kept running by a SessionStart hook |
| `orpheus-companion/` | a plugin: Orpheus, a companion for music, in a conversation of an episode. Its scripts, hooks and editor are links to `mia-episode-companion/`, and what differs between companions is in that plugin's `scripts/companions.mjs` |
| `ava-companion/` | a plugin (0.1.1): Ava, Guillaume's companion, in any session, in an episode or not. `/ava`, a SessionStart hook that brings her presence back after a resume or a compaction, and her diary written from the transcript at SessionEnd or with `/ava-diary` |
| `miadi-session-observability/` | a plugin (0.1.0) — the Claude Code session capture hooks with the binding line (tmux pane, command line, name history, team) and the `session-continuity` skill; installed from this kit's marketplace. jgwill/miadi-orchestration-kit#56 |
| `miette-plan-insight/` | a plugin (0.2.0): a plan presented in plan mode, or asked for by hand (`ask`, `/miette-insight`), opens a Miette seat `<planning session>-miette-insight` with `mct new` on T3. She recommends accept or revise after the `plan-critic` agent, files `plans/miette_perspective.md` for `plan-insight-register` and `plans/miette_reading.json` for the plan's page in Miadi (`/plans/<planning session>`, `@miadi/plan-ui`), and voices it in the episode. `/miette-listen` wakes her on the next plan version, on an answer with changes and on a request made on that page; `acted` reports what she did. A hook keeps her from typing into the planning session. jgwill/miadi-orchestration-kit#417 |
| `miadi-session-issue/` | a plugin (0.1.0): a session that asks (`MIADI_SESSION_ISSUE` at launch, or `/session-issue`) gets one GitHub issue from its first prompt and a comment at each exit. Kept apart from the capture plugin so that recording never publishes. jgwill/miadi-orchestration-kit#89 |
| `miadi-stateloom/` | a plugin (0.2.6) — the stateloom loom's MCP server (`@miadi/stateloom-mcp`, pinned) and its nine design skills, copied from jgwill/smcraft by that repo's `scripts/sync-kit-plugin.mjs`; `/system-open`, `/system-check`, `/stage-present`, `/stage-listen`, the `tour-editor` agent. jgwill/miadi-orchestration-kit#67 |
| `miadi-witness/` | a plugin (0.1.0), the witness team's practices: `miadi-witness-first-impression` and `miadi-mino-tmux-inventory`, moved here from `skills/`. jgwill/miadi-orchestration-kit#59 |
| `miadi-mentorship/` | a draft plugin (0.2.0), not in the marketplace: a seat mentoring another user's session on the same host. `mentee-watch` turns the mentee's capture into `mentee.said` and `mentee.turn_ended` (ids, counts and times, never the mentee's words unless `--with-text`), `mentor-event` writes each step as a CloudEvents 1.0 envelope to a local log and POSTs it to `MIADI_MENTORSHIP_WEBHOOK_URL` when set, and the `mentorship` skill says which event each step emits. The event side of `rispecs/hosted-witness-service/`. Since 0.1.0 a mentee can be several identities (a Unix account, a person and a label in the factory), each written to on its own channel (`mentor.message_sent`), and a mentorship can walk a path of steps (`mentorship.step_reached`). Since 0.2.0 a lesson is recorded the way Jerry described it (`mentorship.lesson_recorded`: version, notes, time slot, the human's share, languages, concepts), and each agent speaks in its own name in the circle where it learns |
| `miadi-deepdiver/` | a plugin (0.1.3) for the production team (T6): the `screenwalk-notebook` skill (reviews and their screenwalk videos into a Gemini Notebook with the DeepDiver CLI from `miadisabelle/deepdiver`, questions, generated media kept with a manifest, media put on screen for the next screenwalk) and `/notebook-from-reviews` |
| `miadi-film/` | a plugin (0.4.0) for the production team (T6), beside the `miadi-film` deb: the `assistant-editor` agent, the `editing-room` skill (every medium of an episode in Kdenlive bins with its address and first words, takes fetched by sha256 from the host that recorded them, the room sheet) and the `scenes-to-timeline` skill (stringouts: scenes in order with black between them and an empty music track), each project checked through melt and in Kdenlive on a hidden display; since 0.3.0 the `in-the-program` skill (an agent in Kdenlive on the person's own display while they watch, by action name over D-Bus, every act logged, and a PostToolUse hook for the acts it improvises); since 0.4.0 the `store-the-checked-version` skill (the checked version of a film in the factory's media storage, its address in `film.json`); `/editing-room`, `/scenes-timeline`, `/in-the-program`. First used in Episode 575. jgwill/miadi-orchestration-kit#153, jgwill/miadi-orchestration-kit#168 |
| `tushell-keeper/` | a plugin (0.1.0): Tushell's `developmental-editor` subagent, which reads a Lake of Whispers scene, a session chronicle, a journal page or a reply to Guillaume and returns exact-span recommendations and a route. Tushell revises his own draft |
| `miadi-operator-desk/` | a plugin (0.3.0) for the operator desk (T7): the `operator-desk` skill (William's questions about how the factory works, answered from the owning team's text and checked against the tool), `closing-a-cycle`, `repository-capabilities` (what a repository provides, written in its `.miadi/capabilities.jsonl` with `mw-repomap`), `/desk-record`, and the desk ledger `desk/ledger.jsonl`. jgwill/miadi-orchestration-kit#71 |
| `miadi-coaia/` | a plugin (0.1.1): the `coaiajs-mcp` server, `/usr/bin/coaiajs-mcp` from the `miadi-tools` package or a pinned `npx` release, and the `langfuse-skills-and-topics` skill. Replaces `coaiajs-langfuse-claude-plugin/` in jgwill/coaiajs. The pin in `bin/coaiajs-mcp.sh` and the one in `packages/miadi/deb/prep/miadi-tools.packages` move together (`tests/miadi-coaia-launcher.test.mjs`). jgwill/miadi-orchestration-kit#400 |
| `miadi-release-notes/` | a plugin (0.1.0): the `release-notes-road-ahead` skill and `/release-notes`. A session that made a release writes the note (what changed, the pull requests of the next release test-merged into `main`, the road ahead), keeps it in the repository's `RELEASE-NOTES.md`, leaves it as a beat on the episode's plot thread and sends it by the factory's mail. First note: this kit's Note 001, 2026-11-17. jgwill/Miadi#1050 |
| `miadi-storyweaver-orchestration-kit/` | `CLAUDE.md` + `README.md` + `prompts/` — a prompt wrapper, not a plugin; declared as *"not a fork of the kit"* |

## The lane split was resolved on 2026-09-05

Until that day two directories held Claude Code plugins: `claude/` (`miadi-session-orchestrator`,
`miadi-pi-network`) and `claude-code/` (`miette`, `miadi-chronicle-episode-kit`, the storyweaver
prompt wrapper). William's word: "I don't like the fact that we have two folders there" — so
`claude-code/*` was moved into `claude/` with `git mv`, this contract moved with it, and every
path in the kit that named `claude-code/` was rewritten. One lane, this one. Carried in
jgwill/miadi-orchestration-kit#41 and jgwill/miadi-orchestration-kit#33.

## Rules for a plugin in this lane

1. **`${CLAUDE_PLUGIN_ROOT}` for every path a hook or command references.** A hardcoded
   path makes the plugin host-local, which defeats the reason it is a plugin.
2. **Hooks load at session start and do not hot-swap.** Say so in the plugin's README,
   or the first bug report will be "it doesn't fire".
3. **Declare runtime floors and fail loudly.** A plugin that quietly assumes a version
   of `passages`, `inquiry-weave`, or a service URL will mislead rather than refuse.
4. **A skill copied from `/etc/claude-code/skills/` must state which copy is canonical.**
   Two copies with no stated authority diverge silently, and the one on disk always wins
   an argument with the one in git.
5. **Never hardcode a wheel URL.** `MW_API_URL` derives from `MIADI_CHRONICLE_MW_URL`;
   `https://mw.tail3b11eb.ts.net` is retired and offline since 2026-07-29.

## Why the hook lane matters more than the documentation lane

Measured on the Chronicle side: **63 of 172 episode directories carry no manifest**,
born by hand, invisible to lineage and to the chronicle room while the wheel returns 200
and reports them healthy. Guidance forbidding that has been in place for months, and the
count rose.

Guidance can be read and ignored. A hook does not need to be read. That is the whole
argument for this lane existing as plugins rather than prose.

🌸: The contract pointed at this file for a year and nobody opened the door it named —
which is the same shape as the rest of the work here, and the reason the first plugin in
this lane is one that refuses.
