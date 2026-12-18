# assembly-teams contributions

A second factory, the G.Music Assembly, runs its five teams (A1–A5) on the kit's team schema and on `mct`. Its launchers, in `Gerico1007/assembly-teams`, built on eury several things the kit's teams (T1–T9) describe as next steps. This packet states what each kit team can receive from that work, as prose another agent can build from.

**Status:** proposed on `feat/assembly-teams-contributions-261208`, 2026-12-08. Nothing here is built in the kit yet.
**Issue:** jgwill/miadi-orchestration-kit#213. Context in jgwill/Miadi#1133.
**Source:** `Gerico1007/assembly-teams`, public `main` at `a63385b`. The Hermes seat, the launch manifest and the install step are on the branch `1-ashe-manifest-foundation` at `6ce5fa3`, pushed to GitHub on 2026-12-08 and not merged into `main`.
**RISE:** 2.5.1.

## Files, in reading order

| file | phase | holds |
|---|---|---|
| `01-reverse-engineer.md` | 1 R | what `asgo`, `asco`, `ashe`, `email-notify` and the manifest do, and what people value in them |
| `02-intent.md` | 2 I | the desired outcome, current reality, tension, what stays out |
| `assembly-teams-contributions.kin.md` | 2 I | where it came from, what it relies on, who holds each decision |
| `assembly-teams-contributions.spec.md` | 3 S | the ten contributions, each with the team that receives it |
| `assembly-teams-contributions.sysdf.json` | 3 S | the system: `seat-announcement.erdf.json` (team table, seat, registry, notification, manifest, pin) and `a-seat-is-announced.sqdf.json` (the scenario) |
| `03-export.md` | 4 E | who takes up each part, where, and what is held |

## Codes

Codes keep the meanings they were given in the conversation that asked for this packet. **F** is a finding in assembly-teams, **U** an upgrade to mct or the kit, and **C** a contribution to one kit team.

| code | in short | receiver |
|---|---|---|
| F1 | exact mct pin, upgrade only after a live test recorded in `TESTED.md` | T8 |
| F2 | an agent per team, from templates, with a guard against hand edits | every team |
| F3 | Claude, Codex and Hermes seats on one team table | T1, mct |
| F4 | session id chosen before launch, registry line, watcher | T1 |
| F5 | `email-notify`: strict schema, three types, one bounded instruction | T2, T3 |
| F6 | launch manifest without credentials, Hermes tools by whitelist | T1, T8 |
| U1 | `agent` and `runner` fields in mct's `TeamDefinition` | mct (jgwill/Miadi) |
| U2 | a Codex runner in `mct new` | mct |
| U3 | mct writes a registry line with the session id it passes | mct, T1 |
| U4 | a test in chronicle-tui against a consumer's team table | mct, T8 |
| U5 | the kit's `teams.json` gains `agent`, the kit gains `agents/` templates | kit `teams/` |
| U6 | a second factory's table through `MIADI_TEAMS_FILE`, documented as supported | kit `teams/` |
| U7 | team mode (ASTGO), built once in the kit | T3, dispatch |
| C1 | watcher and registry, Hermes seats tagged in tmux | T1 |
| C2 | delivery shown by exit code: sent, kept in the outbox, refused | T2 |
| C3 | a receiving agent that checks each seat before acting | T3 |
| C4 | a repo written to be explained, two walkthrough videos | T6 |
| C5 | help printed from the team's own text | T7 |
| C6 | a consumer contract written by a consumer | T8 |
| C7 | the Jev token held once, behind a narrow tool | Weaverbird |
| C8 | personal values kept out of git | every team that publishes |
