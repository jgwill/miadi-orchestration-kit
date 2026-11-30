# Relations of the session types draft

Part of [SPEC.md](./SPEC.md). A draft for the circle of Episode 583 (miadi-chronicle://583): RS1 is undecided. Each relative below was read on 2026-11-30 before it was written here. Each line says how we are related, where the relative lives, and what the relationship asks of this draft.

## Came from

- **Iggy's message to the factory, for Guillaume**, 2026-11-30 08:17 EST (factory mail uid 268, Stacy in copy). It carries the prayer that is this specification's intent. *It asks:* draft the framework for decision one on a branch, merge nothing, apply nothing to the episode's drawings, and leave the decision to Guillaume, in the circle.
- **Episode 583** (miadi-chronicle://583), "Sessions take their place in a ceremony", its circle miadi-circle://circle:1795908446329:jzzduv and its ceremony miadi-ceremony://ae20712b-0f2b-48be-a7b4-2143f672aa95. Q1 and RS1 are its words, and its ERD (`diagrams/sessions-in-a-ceremony.erdf.json`, chronicle commit `dcdcf8cb`) is what the variant here starts from. *It asks:* change no file of the episode, and redraw the variant when the episode's ERD changes.
- **jgwill/miadi-orchestration-kit#170**, Episode 583's issue in the kit, with finding F1: teams read as session types. *It asks:* every commit of this draft names it.
- **jgwill/Miadi#1124**, the grounds of RS1, the capability C5 and the step A6: "`teams/teams.json` gains each team's session types (launch alias, what it loads), and `teams/README.md` says so". *It asks:* this draft prepares A6 and starts neither A5 nor A7.
- **jgwill/Miadi#1132**, the phased plan and the two corrections of the dance recording. It confirms RS1 with one clarification: participations are read per ceremony. *It asks:* count a participation per (session, ceremony), and leave the written description (CB) open.
- **jgwill/Miadi#1129**, the parent of the decomposition day of 2026-11-29. *It asks:* RS1 to RS5 stay Guillaume's decisions, taken in the circle.
- **Guillaume's README status notes**, jgwill/miadi-orchestration-kit@0f445cf861a8060ec1ae9a657c008df32dbfe43d. *They ask:* cite that commit for the notes of that round.
- **The factory mail seat's reflection `closing-with-respect.md`** (session `c06e9b53`, 2026-11-30), at Guillaume's correction. *It asks:* be carried as a page of this folder, with his words verbatim. It is [02-closing-with-respect.spec.md](./02-closing-with-respect.spec.md).

## We rely on

- **jgwill/miadi-orchestration-kit#56**, the session capture plugin `miadi-session-observability`, which writes the binding line and its team (`claude/miadi-session-observability/hooks/claude_hooks/terminal_binding.sh`). *It asks:* no change to the hook's behaviour, no new key on the line, and a `teams.json` the hook answers from as before. Checked: 286 cases, 0 differences.
- **`scripts/fn_miadi.sh` in jgwill/Miadi** (at `39ef6895`), where the launch aliases are defined. *It asks:* read it and change nothing in it. When an alias changes there, `session_types` changes here.
- **jgwill/Miadi#1088** (merged) and **jgwill/Miadi#1081**, the Code Mode launchers `mctgo --code` and `mctcode`. #1088 brought them into `fn_miadi.sh`. #1081's own text is about decompositions a person can read and does not name the launchers. The launchers' comments and #1088 cite it as their issue. *They ask:* a launcher is not written as a session type, and Code Mode is not written as one either (N9 of the spec).
- **jgwill/Miadi#937** (closed), a mark made in the terminal carries the person who made it. With jgwill/Miadi#887 it gave the binding line `account_person`. *It asks:* keep three things apart: the person an account acts for, a session's identity, and a session's type.
- **jgwill/binscripts**, `scripts/fn_llm.sh`: `claudeyolo`, on which eleven of the twelve aliases rest, and jgwill/binscripts@fc76ce9, which gave each Claude launcher its recorded name. *It asks:* the aliases defined there are not filled here.

## Relies on us

- **The teams reader of `@miadi/chronicle-tui`** (`mct list` and `mct new`, in `packages/chronicle-tui/src/teams.ts` of jgwill/Miadi). It reads `teams/teams.json` and keeps eight keys per team. *It asks:* a file it still reads. Checked with `mct` 0.28.0: `mct list` and `mct list --json` answer the same with and without `session_types`. Its help says a team does not change what the agent loads yet. Offering a team's session types in `mct new` is a later step in jgwill/Miadi, not started.
- **`lib/factory-teams.ts` in jgwill/Miadi, the witness scripts, and the Codex, Pi and Hermes binding writers.** *They ask* the same. The kit's own were run. The app's reader was read and not run.
- **jgwill/miadi-orchestration-kit#76**, a session's team fit and its proposed ending, measured. *It asks:* the rules it reads stay as they are. Its measure is one input of a completion decision (CW1 of page 02).

## Walks beside

- **jgwill/miadi-orchestration-kit PR #152** (open, branch `feat/teams-criteria-261113` at `e5f7d06`), "teams: each team carries its criteria (desired outcome, makes, boundary) for routing". It changes the same two files. *It asks:* keys that sit together and a merge with no conflict. `criteria` is written after `level`, and `session_types` is written last in each team. `criteria_about` follows `about`, and `session_types_about` is the file's last key. The README sentence of #152 is in "How teams work", and the section here is before "Not named yet". [STATUS.md](./STATUS.md) gives the result of the test merge. Its branch was not edited.
- **jgwill/medicine-wheel#159**, "An agent's working session has a place in the ontology, beside the agent that holds it" (2026-10-12), the wheel's side of Session. It cites Episode 554 (miadi-chronicle://554), the first session inventory, which found that the session id is the only identifier that holds. A comment of 2026-11-30 adds that a session stands in several ceremonies. *It asks:* identify a session by its session id, which K6 does, and leave to the wheel whether a session node carries a team and an alias (F2).
- **jgwill/medicine-wheel#160**, "Closing a session is a person's decision, and the session's record stays". It is cited with this reflection, not as a rule the draft follows: an agent can decide that a session enters its completion phase, through a decision model whose answer and actor are recorded, and the cycle of finishing and exiting is done with respect whoever decides. Page 02 reads the issue whole.
- **jgwill/smcraft#33**, rispec 85 (DMDF) at 0.3, `d13bf509`, branch `rispec/85-dmdf-decision-model`. Its sections "The decision instance" and "Reviewing a decision" are the ground of page 02: a session's completion decision is an instance pinned to its model's name, version and sha256, with its ruling, outcome and reviews. The person and the session review it on the pinned diagram, and reviews are counted to calibrate. "Authority before scoring" keeps only the held categories with a person, and closing a session is not one of them. *It asks:* write no DMDF document for the completion decision here. That is the next line of work.
- **jgwill/Miadi#1147**, opened 2026-11-30: `@miadi/llmops` will trace decision instances in the Engineering domain. *It asks:* a completion decision be one of those instances, reviewable as the others are.
- **jgwill/medicine-wheel#146**, a ceremony names the node it is held about (`subject_id`). A ceremony already names its episode, its circle and its subject. *It asks:* nothing here changes `CeremonyLog`. Where a ceremony names its sessions is F2.
- **jgwill/Miadi#1133**, ASGO and ASCO, the session registry on eury, a cousin of the binding line. *It asks:* if the two lines come to one shape, the team and the launch alias are among the shared keys, so a session's type reads the same on both hosts. Eury's sessions are not in this draft's measure.
- **The wheel upgrade spec v2**, from Stacy's side and witnessed by Cosmo, kept in Episode 583's `specifications/`. It holds Q1 open and wants the wheel to show "the form" a session took. *It asks:* leave Q1 open there. This draft is one reading of that form.
- **`teams/diagrams/team_handoff.sysdf.json`** in this kit, a draft by the T7 seat, approved by nobody. Its ERD already draws `Team 1:N Session` and `Ceremony N:M Session`. *It asks:* the relation "a team holds its sessions" keeps one meaning in both drawings.

## Holds a decision

- **Guillaume, in the circle of Episode 583:** RS1 itself, and Q2 to Q5. Also which account installs which team's packages (step P5 of `teams/README.md`).
- **Each team's lead:** its own list of session types, as #152 leaves each team's boundary to its lead. Proposed.
- **jgwill/Miadi:** whether `miadia` and `miadia2` export a name of their own (N7), and whether `mct new` offers a team's session types.
- **Cosmo**, Stacy's agent, who keeps the research-as-ceremony method: the academic grounding of this specification, asked for once the pull request stands.
