# STATUS

## 2026-11-30 · reviewed, with its relations, and the session record added

Reviewed by the T8 Code Mode seat `t8-code-rs1-review-relations-2611300916` (session `c849c282-d469-4c44-ba60-d976e397c846`, miadi-tmux://mia@gaia:t8-code-rs1-review-relations-2611300916), opened by the factory mail seat at Guillaume's request of 2026-11-30: "open a new T8 session with claude code mode and a fable 5.2 session that will review your PR and all its relation, update that and come back to Iggy and Cosmo by email and to you."

RS1 is still undecided. Nothing is merged, and the pull request stays a draft.

### Added by the review, proposed

- [03-session-record.spec.md](./03-session-record.spec.md): the session inventory, Mino's work, abstracted into a proposed schema, with a count and one real record for each part, and the relation a chart needs to sessions and ceremonies (CH1 to CH5, SR1 to SR7). Its `pde` part is the session's side of jgwill/Miadi#1149.
- `session-types.erdf.json`: ten entities and nineteen relations from the inventory. The drawing has 22 entities and 41 relations.
- [02-closing-with-respect.spec.md](./02-closing-with-respect.spec.md): the section "Current reality: what the inventory already does", CW6 (closing is rest) and CW7 (four endings, one shape).
- [session-types.kin.md](./session-types.kin.md): rewritten. Each relative says what it gives RS1 and what RS1 owes it. New: the session inventory, the transcription of the dance recording, jgwill/Miadi#1138, jgwill/Miadi#1149, the three branches that change the teams files, the section "Shares with other agent types", Shared Spark Hunting, and the question of T10.
- [SPEC.md](./SPEC.md): N11 to N13.

### Corrected by the review

RC means a correction made by the review. Each names what the first version said and what the source says.

- **RC1. Closing is rest.** Page 02 carried the four exceptions of the comment of 2026-11-30 on jgwill/medicine-wheel#160 and left out its third point, "Closing is rest, not ending", with the disposition `rest`. The mail seat's reflection, which the page carries, has both. Restored as CW6. 69 inventory records carry a `rest` block.
- **RC2. Who ends a session.** CW2 said "It ends itself". Of the 51 `closed` blocks in the inventory, none says so: the `/exit` is sent by the seat that closes, or typed by the person.
- **RC3. Companions rest.** CW5 listed episode companions as kept. The source says they "rest, and keep the line that wakes them", and the three companion records are `resting`.
- **RC4. jgwill/medicine-wheel#159.** The kin file reduced its comment of 2026-11-30 to one sentence. The comment recommends three relations: `stands_in`, `heard_in` and `advances`.
- **RC5. `teams/README.md` conflicted with two branches.** The first version checked the merge with PR #152 only. PR #159 and `feat/team-definitions-261120` each insert a section where "Session types" stood. The section is now the last of the file.
- **RC6. PR #159 changes `teams/teams.json`.** It adds T10. The kin file did not name it, or the order of the three branches, which a comment on PR #152 gives.
- **RC7. jgwill/Miadi#1132 and the dance recording.** The spec and the kin file carried one of the issue's five points, and gave its reading as the recording's own. The transcription reached the factory during the review (factory mail uid 277, chronicle `4583fda2`), and the review read it whole. Two points hold in Guillaume's words: "a session could be in multiple ceremony", and "the description of a relation a session has with a ceremony". Two wordings are the decomposition's and not his: "written, not computed", and "never graduated to automatic by the rulings ledger". His words there are "I'm not expecting the factory will do it automatically, but will need to be capable of wiring up a ceremony and its sessions". The recording says nothing of teams or session types. The spec now quotes him (the clarification, N5, N12).
- **RC8. Code Mode (N9).** A Code Mode launch differs from the plain one in three ways, not one: the variable, the model and no remote control (jgwill/Miadi#1088).
- **RC9. jgwill/Miadi#1133.** The kin file said the launch alias is among the keys eury's registry line shares with the binding line. The registry line has `team` and `tool` and no launch alias.
- **RC10. jgwill/miadi-orchestration-kit#76.** Its endings `a`, `b`, `c` are the proposed ending 219 inventory records carry. The kin file named only its measure.
- **RC11. "Kind" and "type".** The spec's desired outcome said "what kind of session a session is". jgwill/Miadi#1138, which the first version did not name, uses "kind" for mission, standing, companion and elder. The spec now says "type", and N11 keeps the two apart.
- **RC12. Episode 583's circle sheet** was not named. It says what each answer would change in the drawings.
- **RC13. "Written description" had stayed in five places** after RC7: page 03 on jgwill/Miadi#1149, the kin file twice, one attribute of the drawing and the system's notes. Found by the review of the day (its M2, point 7), which named three of them. Each now gives his words, "the description of a relation a session has with a ceremony", and leaves open who writes it.
- **RC14. His correction on closing was paraphrased** in the spec as "not a person's decision alone", which keeps the person as the base case. Found by the review of the day (its M3, point 5). The spec now quotes him: "that statement that closing a session is a human decision is not true."

What the review read again and found right: the reading of rispec 85's three sections at `d13bf509`, the claim that jgwill/Miadi#1081 names no launcher, jgwill/Miadi#1088 as merged, jgwill/Miadi#937 and `account_person`, and jgwill/Miadi#1147.

### Checked on 2026-11-30, after the review

- **The drawings.** `validate_erd`: "ERD 'SessionTypes' is valid." `check_system` on `session-types.sysdf.json`:

  ```
  Checked system 'SessionTypes' (.../rispecs/session-types/session-types.sysdf.json): 0 error(s), 0 warning(s) across 2 member(s). Reconcile: propose.
  Replay
    APersonStartsASessionOfAType · main: accepted — ends with no machine
    APersonStartsASessionOfAType · opt 1 · the same session also sits in a second ceremony: accepted — ends with no machine
    APersonStartsASessionOfAType · opt 2 · the session is resumed under another alias: accepted — ends with no machine
  ```

- **The merges.** `git merge-file` of `teams/teams.json` and `teams/README.md` from each merge base, with PR #152 at `e5f7d06`, PR #159 at `e386d37` and `feat/team-definitions-261120` at `6550402`: no conflict in either file, for the three. The merged `teams.json` parses and keeps `session_types` on T1 to T9. T10 has none.
- **`teams/teams.json` was not changed by the review.** The first seat's checks of the binding hook and the other readers stand as it wrote them, and were not run again.
- **The inventory's counts.** 648 records at miadisabelle/workspace `543945b`, counted with `jq`. They are in page 03.

### Not verified by the review

- The recording of the dance itself. The factory holds its transcription, made by Iggy with faster-whisper, and not the audio.
- Eury's inventory and eury's binding lines.
- jgwill/Miadi#1129, jgwill/medicine-wheel#146, `scripts/fn_miadi.sh`, jgwill/binscripts and `teams/diagrams/team_handoff.sysdf.json` were not read again. The measures M1 to M9 were not taken again.
- Asterion's importer was read from its status page and its schema, and not run.
- Whether the issue on T10 and the talking-circle topics a ChatGPT conversation planned exist anywhere else. At 09:59 EST no issue of this kit created since 2026-11-20 names T10, and a search of Slack's public channels for "T10", "Shared Spark Hunting" and "talking-circle topics" finds no message. Private channels were not searched.
- No person has looked at the drawings on the canvas.

### Awaiting

Cosmo's recommendations for the section "Academic grounding" of the spec. The factory mail seat asked for them on 2026-11-30.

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
