# 03 · Export

Each part is taken up on its own, by the owner of the surface it changes. Nothing here asks Gerico1007/assembly-teams to change.

| part | who takes it up | where it lands | built when |
|---|---|---|---|
| 1, 2 (U5) | the kit's maintainers, with each team's agent lead | `teams/teams.json` gains `agent`, `runners` and per-runner limits; agent templates in the kit | a team with `agent` starts that agent through mct with no `--launch`, and `mct list` prints the same for teams without it |
| 1, 4 (U1, U2) | jgwill/Miadi, `packages/chronicle-tui` | `TeamDefinition`, `mct new --runner` | `mct new A1 x --dry-run --json` against assembly-teams' table plans `claude --agent jamai`, and `--runner codex` plans a thread and a tmux session named `A1X-x` |
| 3 (U3, C1) | jgwill/Miadi for mct's line, T1 for the join | mct writes the registry line; T1's inventory reads it beside the binding line | a seat started by mct has one registry line whose session id matches its first binding line |
| 5 (C2) | T2 · Event path | a stated event kind: work ended, with its schema and its three delivery outcomes | a sender's exit status alone tells sent, kept or refused |
| 6 (C3) | T3 · Witness | the receiver's rules beside the inventory agent proposal in `teams/README.md` | a seat without Remote Control is reported, not skipped |
| 7 (C7) | the kit's maintainers, and whoever holds Jev on a host | the manifest's refusals, and the rule that a seat never holds the Jev token | a manifest naming a credential is refused, with the reason |
| 8 (C6, U4) | T8 · Software development, and jgwill/Miadi | T8's section takes the shape. chronicle-tui keeps assembly-teams' table as a test fixture | renaming a flag `asgo` passes to `mct new` fails chronicle-tui's tests |
| 9 (C5, U6) | T7 · Operator desk, and the kit's maintainers | one paragraph in `teams/README.md` on `MIADI_TEAMS_FILE` for another factory | the desk answers "how do I start a seat on another factory's team" from that paragraph |
| 10 (C8) | every team that publishes a repository | its own README and tests | the repository holds an example config and no personal value |
| C4 | T6 · Production | a Deep Diver source: `docs/handoffs/261129-assembly-teams-state.md` in assembly-teams and the two videos listed in jgwill/Miadi#1133 | a notebook explains a second factory's launchers from its own handoff |
| held (U7) | the team that takes up team mode | the kit, beside `swarm-conductor` and `dispatch-discipline` | not before a team names it |

## What is held, and by whom

- Merging `1-ashe-manifest-foundation` (on GitHub since 2026-12-08) and Gerico1007/assembly-teams#2: Gerico1007. Until then parts 4 (Hermes) and 7 cite a branch, not `main`.
- The mct issues for U1 to U4 are opened in jgwill/Miadi after this packet merges, and listed in jgwill/miadi-orchestration-kit#213.

## Where it is recorded

- jgwill/miadi-orchestration-kit#213, and the PR from `Gerico1007/miadi-orchestration-kit:feat/assembly-teams-contributions-261208`.
- A row in `rispecs/README.md`.
- No chronicle episode prompted this packet. An episode that takes it up lists `rise://jgwill/miadi-orchestration-kit/rispecs/assembly-teams-contributions/assembly-teams-contributions.spec.md` under `rispecs:` in its `episode.yaml`.
