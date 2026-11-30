# STATUS

## 2026-11-30 · a draft for the circle, RS1 undecided

This folder is a draft for the circle of Episode 583 (miadi-chronicle://583) to decide against. Nobody has decided RS1. Nothing is merged, and nothing is applied to the episode's drawings. If the circle resolves RS1 otherwise, this branch is what gets revised.

Asked by Iggy for Guillaume (factory mail uid 268, 2026-11-30 08:17 EST) and briefed by the factory mail seat. Written by the T8 Code Mode seat `t8-code-rs1-session-types-2611300830` (session `91dd6d41-cd2f-4113-92fb-e8c48aa5f611`) on branch `draft/rs1-session-types-261130`, from `origin/main` `e634ba5`.

### Exists today

- The binding line records `team`, `launch_alias` and `argv` for every session start.
- Twelve launch aliases in `scripts/fn_miadi.sh` of jgwill/Miadi start an agent with plugins or MCP configs.
- [01-current-reality.md](./01-current-reality.md) holds the measures M1 to M9.

### Drafted on this branch, proposed

- [SPEC.md](./SPEC.md): what RS1 means (K1 to K6), what it does not settle (N1 to N10), and the shape of `session_types`.
- The drawings: `session-types.erdf.json` (12 entities, 22 relations), `a-person-starts-a-session-of-a-type.sqdf.json` (7 messages, 2 optional parts), listed by `session-types.sysdf.json`.
- `teams/teams.json`: `session_types` on each of the nine teams, 30 types, and `session_types_about`. Five aliases and the launchers are unplaced (U1 to U6 of the spec).
- `teams/README.md`: a section that says what a session type is, as this draft says it.
- [02-closing-with-respect.spec.md](./02-closing-with-respect.spec.md): Guillaume's correction of 2026-11-30 on who decides that a session is complete, apart from RS1.

### Checked on 2026-11-30

- **The drawings.** `check_system` on `session-types.sysdf.json`: 0 errors, 0 warnings across 2 members. Three scenario paths accepted: main, the second ceremony, and the resume under another alias. The system has no machine, so no path is replayed through one.
- **The binding hook keeps working.** `_tb_team_json` of the Claude and Codex hooks was called on 143 cases each (every session name, folder and name pattern of the file, a folder below each, no match, and a declared team), once with `teams.json` at `e634ba5` and once with the proposed file: 286 cases, 0 differences. `claude_write_terminal_binding` wrote the same line with both files.
- **The other readers.** `tests/team-resolution.sh` for Claude and for Codex: "all team checks pass". `node --test` on `team-fit.test.mjs`, `witness-listen.test.mjs` and `service/threads.test.mjs`: 33 of 33 pass. Hermes `test_observability.py`: 37 tests, OK. `mct list` and `mct list --json` (`@miadi/chronicle-tui` 0.28.0): the same answer with both files.
- **The merge with PR #152** (branch `feat/teams-criteria-261113` at `e5f7d06`). A three-way merge of `teams/teams.json` and `teams/README.md` from their merge base `dbb1927`: no conflict in either file. The merged `teams.json` has `criteria` and `session_types` on all nine teams, its rule keys are unchanged, and the hooks give 286 cases, 0 differences on it.

### Not decided

RS1, and N1 to N10 of the spec. Each choice this folder makes is marked "proposed".

### Not started

- A5 and A7 of jgwill/Miadi#1124. The binding hook's behaviour and the binding line's keys are unchanged.
- No program reads `session_types`.
- `scripts/fn_miadi.sh` and jgwill/Miadi are unchanged.
- No DMDF document for the completion decision. It is the next line of work (jgwill/Miadi#1147).
- Episode 583's `episode.yaml` has no `rispecs:` entry for this folder. The episode's files are not this branch's to change.
- No capability row names this specification.

### Not verified

- Eury's binding lines. The measure is gaia's.
- The app's reader, `lib/factory-teams.ts` in jgwill/Miadi, was read and not run.
- The Pi hook was read and not run. Its filter is the same as the two that were run.
- Where `mino_start` is defined.
- No person has looked at the drawings on the canvas.

### Awaiting

Cosmo's recommendations for the section "Academic grounding" of the spec, asked for by the factory once the pull request stands.
