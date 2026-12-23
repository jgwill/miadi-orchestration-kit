# 09 Specify: each act has a door

An act that agents repeat on the factory is done through one tool or one command that a session finds by itself. This file says the rule, draws where the door comes from, and names the file of each part. jgwill/Miadi#1267. Asked by Guillaume in take 261223064151 of Episode 587 (miadi-chronicle://587).

**The table of acts and doors is the skill [`factory-acts`](../../skills/factory-acts/SKILL.md)**, because that is where a session reads it. Its data is [`scripts/factory-acts/acts.json`](../../scripts/factory-acts/acts.json). The measure behind it is [`raw-requests-261223.md`](./raw-requests-261223.md).

## Desired outcome

1. A session that has an act to do finds its door from the skill's description or the table, with nobody telling it.
2. A door that changes who can read or do something says what it will change, and under whose name, before it changes it.
3. When a door or a file of the drawings disappears, a check fails.

## The rule

- **One act, one door.** The door is a tool of a server the plugin declares, a command of a package, or a folder on the disk. A second way to do the same act is named beside the first, never as another door.
- **The door lives with its family.** An episode, a person, a circle and a screenwalk are in `@miadi/inquiry-weave`. The wheel's records are in `@medicine-wheel/mcp`. A session is in `tide`.
- **It acts as whoever the seat is.** The tool sends the seat's own token (`MIADI_SEAT_TOKEN`, else the account's `MIADI_ACCOUNT_TOKEN`), and its answer names the person that token answers for. An agent that speaks says its name, and is refused when the token answers for another. The writer token is not used to seat, speak or publish.
- **It shows before it changes.** A change of who can read or do something takes two calls. The first writes nothing and answers with what will change and a code. The second carries the code, which stands for exactly what was shown.
- **A removal has no door on purpose.** Removing a record from the wheel is decided by a person (jgwill/miadi-orchestration-kit#237).
- **A skill names the door, not the request.** When a door is built, the skills that teach the raw request are changed in the same release. On 2026-12-23 five were. Two still show requests, `witness-a-circle-session` and `mia-ava-podcast`, because they seat or speak for a second person with that person's token, and one session has one token.

## The drawings

| drawing | shows |
|---|---|
| [`agents-and-doors.erdf.json`](./agents-and-doors.erdf.json) | the host, the account, what is installed, how a session starts, and the door of each act |
| [`new-machine-to-first-act.sqdf.json`](./new-machine-to-first-act.sqdf.json) | from a new machine to a session that does its first act |
| [`how-a-session-starts.sqdf.json`](./how-a-session-starts.sqdf.json) | the six ways a session starts, specified in [10](./10-specify-how-a-session-starts.md) |
| [`episode-and-its-records.erdf.json`](./episode-and-its-records.erdf.json) | an episode: its folder, manifest, chapters, what it holds, who reads it, and its proof on the wheel |
| [`episode-from-mint-to-audience.sqdf.json`](./episode-from-mint-to-audience.sqdf.json) | an episode created, landed, given what it holds, and opened to everyone |
| [`server-and-client-agents.sysdf.json`](./server-and-client-agents.sysdf.json) | the system that lists them |

Open one in the stateloom designer with the skill `system-open` of the plugin `miadi-stateloom`.

Parts drawn or specified elsewhere are linked and not drawn again:

| part | where |
|---|---|
| who sees which part of an episode, and how a person asks to take part | jgwill/Miadi#1369, `rispecs/episode-audience/`. The drawing here stops at the line `audience:` |
| an episode's number, a chapter or an episode, a new making of the same work | jgwill/Miadi `rispecs/episode-addressing/` |
| a skill's birth, its scope and its sharing (Langfuse, the factory's commons) | jgwill/Miadi `rispecs/factory-skill-management/factory-skill-management.erdf.json` (draft) |
| how an agent's session comes back after a reboot, by harness | [`../agent-kind-restore-parity/`](../agent-kind-restore-parity/) and jgwill/Miadi `rispecs/tide-runtime/agent-kind-parity/` |
| how the cockpit and tide steer a session | jgwill/Miadi `rispecs/tide-runtime/16-steering-clients-and-cockpit.spec.md` |
| how a client agent reaches sessions | jgwill/Miadi `rispecs/iggy-agent-session-access/` |
| tools called from a Code Mode script | jgwill/Miadi `rispecs/code-mode-tool-use/` |
| the 105-tool server of the app | jgwill/Miadi `rispecs/mcp-server/`, another server than the ones a kit session starts |

## What is implemented

One row for each box of the drawings. `node scripts/factory-acts/check.mjs` fails when a box has no row, a row has no box, or a file is gone. With `--live` it also starts the plugin's servers and fails when a tool of the table is not offered.

| box | files | what is there |
|---|---|---|
| `Host` | `packages/miadi/deb/miadi-config/usr/bin/miadi-config`, `packages/miadi/deb/miadi-config/etc/miadi/miadi.env` | the host's values, `check` and `onboard` |
| `Account` | `jgwill/Miadi:scripts/ops/miadi-local-account`, `jgwill/Miadi:lib/account-door.ts` | the Unix user made and bound to a person of the factory |
| `Package` | `packages/miadi/deb/miadi/DEBIAN/control`, `packages/miadi/deb/miadi-kit/usr/bin/miadi-kit` | the umbrella package, and the command that updates an account's plugins |
| `Plugin` | `claude/miadi-chronicle-episode-kit/.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json` | the server agent's plugin, and the list of all plugins |
| `Skill` | `skills/factory-acts/SKILL.md`, `skills/chronicle-episode/SKILL.md`, `scripts/install-chronicle-skill.sh` | the table of acts, the episode's skill, and its link for other harnesses |
| `ToolServer` | `claude/miadi-chronicle-episode-kit/.mcp.json`, `jgwill/Miadi:packages/inquiry-weave/src/mcp-server.ts` | the three servers and their pinned versions, and the code of the first |
| `LaunchAlias` | `teams/launches.json`, `jgwill/Miadi:scripts/fn_miadi.sh`, `jgwill/Miadi:scripts/fn_miadi-launches.test.sh` | what each alias is for, the aliases, and the test that the two agree |
| `Session` | `claude/miadi-session-observability/hooks/claude_hooks/terminal_binding.sh`, `jgwill/Miadi:packages/hooks-interpreter/src/index.ts` | the line that says which session runs where, and the reader of what it did |
| `Act` | `scripts/factory-acts/acts.json`, `scripts/factory-acts/measure.mjs` | the list of acts, and the measure of the raw requests |
| `Person` | `jgwill/Miadi:app/api/identity/me/route.ts` | who a token answers for |
| `Factory` | `jgwill/Miadi:lib/identity.ts`, `jgwill/Miadi:lib/api-access.ts` | who may do what, checked on every request |
| `Agent` | `jgwill/Miadi:lib/session-reach.ts`, `rispecs/server-and-client-agents/03-specify-agent-kinds.md` | the kind of an agent, server or client |
| `Cockpit` | `jgwill/Miadi:app/api/tide/teams/sessions/route.ts`, `jgwill/Miadi:app/api/tide/companion/route.ts`, `jgwill/Miadi:app/api/tide/agents/open/route.ts` | a session started, a companion opened and a session resumed from the site |
| `MissionRun` | `skills/miadi-run/miadi-run.mjs` | `start`: the prompt, its trace, then `mct new` |
| `CompanionOpen` | `jgwill/Miadi:runtime/tide-runtime/tide_runtime/companion.py` | `tide companion open` |
| `SessionReturn` | `jgwill/Miadi:runtime/tide-runtime/tide_runtime/agent_open.py`, `jgwill/Miadi:runtime/tide-runtime/tide_runtime/agent_restore.py`, `jgwill/Miadi:runtime/tide-runtime/tide_runtime/agent_return.py` | `tide agents open`, `resume`, `restore`, `return` |
| `TeamSession` | `jgwill/Miadi:packages/chronicle-tui/src/teams.ts` | `mct new`, its plan and its fingerprint |
| `Launcher` | `jgwill/Miadi:scripts/fn_miadi.sh`, `teams/launches.json` | the aliases, and what each is for |
| `Episode` | `jgwill/Miadi:packages/inquiry-weave/src/episode.ts`, `jgwill/Miadi:packages/passages/js/lib/mkepisode.js` | the folder's name read and written, and the terminal's command |
| `Manifest` | `jgwill/Miadi:packages/inquiry-weave/src/mint.ts` | `episode.yaml` written at the creation |
| `Audience` | `jgwill/Miadi:packages/inquiry-weave/src/audience.ts` | who reads an episode, said and set |
| `Chapter` | `jgwill/Miadi:packages/inquiry-weave/src/chapter.ts`, `jgwill/Miadi:packages/passages/js/lib/mkchapter.js` | a chapter opened in an episode |
| `HeldRecord` | `jgwill/Miadi:packages/inquiry-weave/src/review.ts`, `jgwill/Miadi:packages/inquiry-weave/src/rispec.ts`, `jgwill/Miadi:packages/inquiry-weave/src/tracing.ts` | three of the kinds. The others are files beside them |
| `LineageEdge` | `jgwill/Miadi:packages/inquiry-weave/src/lineage.ts`, `jgwill/Miadi:packages/inquiry-weave/src/lineage-edge.ts` | the relation in the manifest, then on the wheel |
| `Capture` | `jgwill/Miadi:packages/inquiry-weave/src/captures.ts` | the takes and screenwalks of a folder, read |
| `LandingCommit` | `jgwill/Miadi:packages/inquiry-weave/src/git-landing.ts` | the commit of the episode's own files, and the push |
| `WheelNode` | `jgwill/Miadi:packages/inquiry-weave/src/episode-node.ts` | the card on the wheel |
| `RegistrationReceipt` | `jgwill/Miadi:packages/inquiry-weave/src/mint.ts`, `jgwill/Miadi:packages/inquiry-weave/src/closing.ts` | the receipt written, and the five stages checked |
| `RootCircle` | `jgwill/Miadi:lib/episode-main-circle.ts` | the circle and its ceremony, opened with the episode |
| `Door` | `scripts/factory-acts/check.mjs`, `skills/factory-acts/SKILL.md`, `jgwill/Miadi:packages/inquiry-weave/src/factory-acts.ts` | the check of each door, the table, and the doors of a person, a circle and a screenwalk |
| `Chronicle` | `jgwill/Miadi:packages/inquiry-weave/src/env.ts` | where the episodes' folder is on this host |
| `Wheel` | `jgwill/Miadi:lib/episode-wheel.ts` | what the wheel holds of an episode |

## Measured on the way

- **F16. Setting up an account does not give it the chronicle plugin.** `miadi-config onboard` offers `miadi-session-observability` only. A session has the server plugin when it is started with an alias of `scripts/fn_miadi.sh`, which passes `--plugin-dir`. A session started with `claude` alone has none of the tools of this table. 96 of the 163 sessions measured started without it.
- **F17. An account's token may answer for a person.** On gaia the account `jgi` answers for Guillaume, so what an agent changes from there is recorded under Guillaume's name. The doors say the name before the change.
- **F21. Two fresh sessions found the doors.** On 2026-12-23 each was started with the server plugin and one ordinary question that named no tool: who is seated in a circle and what was said there last, and which follow-ups of a screenwalk are open. Both loaded `factory-acts` in their first two steps, then `chronicle_circle` or `chronicle_screenwalk`. Neither sent a request to the app by hand. Both also loaded the factory connector, which this account has too, so the skill now says which one is for whom.
- **F22. The second session found the tool wrong.** It compared what `chronicle_screenwalk` said of a review's readers with the review service (jgwill/Miadi#1374). `@miadi/inquiry-weave` 0.22.5 carries the correction.
- **What the episode's drawing leaves out:** which part of an open episode a visitor sees, how a person asks to take part, and the review and screenwalk records themselves. The first two are jgwill/Miadi#1369, the others are linked above by their package.

## Creative Advancement Scenario

A person asks an agent on gaia to seat Iggy in a circle. The agent reads the skill's table, loads `chronicle_circle`, and asks to seat Iggy. The tool answers with the circle's name, Iggy's name, what Iggy will be able to read, the person the account acts for, and a code. Nothing is written. The agent sends the code, and Iggy is seated. The person reads what changed and under whose name.
