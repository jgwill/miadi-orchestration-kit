# Relations of the session types draft

Part of [SPEC.md](./SPEC.md). A draft for the circle of Episode 583 (miadi-chronicle://583): RS1 is undecided.

Each relative below says where it lives, what it gives RS1, and what RS1 owes it. "RS1" here means this draft of it, with its pages.

**Reviewed on 2026-11-30** by the T8 review seat `t8-code-rs1-review-relations-2611300916`, at Guillaume's request: "review your PR and all its relation, update that". Each relative marked *read* was read again from its source that day, not from the first version of this file. Where the first version was wrong or left something out, the entry says "Corrected". The corrections are listed with their codes in [STATUS.md](./STATUS.md). A relative marked *not read again* stands as the first seat wrote it.

## Came from

- **Iggy's message to the factory, for Guillaume**, 2026-11-30 08:17 EST (factory mail uid 268, Stacy in copy). *Read.*
  - **Gives RS1:** its intent, the prayer, and three asks: draft the framework for decision one on a branch, merge nothing, return the pull request by email on that thread.
  - **RS1 owes it:** a draft the circle decides against, and nothing applied to the episode's drawings. Her appendix carries the dance recording's bearing as she read it. It is treated as her reading (see jgwill/Miadi#1132 below).
- **Guillaume's request of 2026-11-30, about 09:00 EST**, to the factory mail seat. Its words are Part 1 of `.pde/2611281824--a458bd77-2d01-450e-8d11-abe637d430a4/2611300913--1952aebc-c099-4c5e-bc07-28eee13ee3e0/input-prompt.md` in this kit. *Read whole.*
  - **Gives RS1:** the session inventory as a proposed schema, charts that need a relation to sessions and ceremonies, and the remark that the Orpheus companion and the interlocutrice share capabilities.
  - **RS1 owes it:** [03-session-record.spec.md](./03-session-record.spec.md), the section "Shares with other agent types" below, and this review.
- **Episode 583** (miadi-chronicle://583), "Sessions take their place in a ceremony", its circle miadi-circle://circle:1795908446329:jzzduv and its ceremony miadi-ceremony://ae20712b-0f2b-48be-a7b4-2143f672aa95. *Read: `script.md`, its ERD and its machine, `circle-sheet-261130.md`, `specifications/`.*
  - **Gives RS1:** Q1 and RS1 in its words, the ERD the variant starts from (`diagrams/sessions-in-a-ceremony.erdf.json`, chronicle commit `dcdcf8cb`) and the machine `SessionParticipation`.
  - **RS1 owes it:** change no file of the episode, and redraw the variant when the episode's ERD changes.
  - **Corrected.** The first version did not name the episode's **circle sheet** (`circle-sheet-261130.md`, chronicle `90a82859`, written by the factory mail seat one hour before this draft). It says, question by question, what each answer would change in the drawings. For Q1: "Neither correction touches it. No drawing changes". For Q3 and Q4 it names changes to elements this draft copied unchanged: `RoutingDecision 1:1 Participation` ("opens") would become "proposes" with a `placed_by` on `Participation`, and the description of correction CB would be a record of its own. N12 of the spec now says so.
- **jgwill/miadi-orchestration-kit#170**, Episode 583's issue in the kit. *Read.*
  - **Gives RS1:** finding F1, "Teams read as session types", and the issue every commit names.
  - **RS1 owes it:** each commit names it. Its open step asks that seats of T1, T2, T3 and T8 "read the drawings and answer the open questions in the circle". This draft is a T8 seat's reading, kept on a branch. It is not a turn in the circle, and no turn was written.
- **jgwill/Miadi#1124**, the grounds of RS1, the capabilities C1 to C10 and the steps A5 to A11. *Read.*
  - **Gives RS1:** RS1's text and its ground, C5 ("a team's session types say what a session loads", in part today), and step A6.
  - **RS1 owes it:** prepare A6, and start neither A5 nor A7. One difference of name: #1124 says `SessionType` "gains `team_id` and `launch`". The drawing here writes two attributes, `alias` and `launch_alias`, because the word a person types and the name the line records differ for `miadia` and `miadia2` (M4). Its scenario SC5, a handoff between two session types, is not drawn here.
- **jgwill/Miadi#1132**, "Episode 583 — phased plan, and two corrections to RS1–RS5 from the dance recording". *Read.*
  - **Gives RS1:** "RS1 confirmed — participations read per-ceremony."
  - **RS1 owes it:** count a participation per (session, ceremony), which K5 does, and leave open what he calls "the description of a relation a session has with a ceremony", with who writes it.
  - **Corrected, twice.**
    1. The first version carried one of its five points. The other four bear on elements this draft copied from Episode 583. "RS3 changes at its boundary — placing a session in a ceremony is deliberate, never graduated to automatic by the rulings ledger; routing may propose, it does not place." "RS4 changes twice": per (session, ceremony), and a description that is "written, not computed". And the plan's Phase 5 gains "the diagram's second direction — from a session on screen to its ceremony". See N12 of the spec.
    2. Its provenance. The issue was opened from the account `jgwill` on 2026-11-30 at 00:20 UTC and carries "the dance recording's decomposition", a reading of the recording. The first version gave that reading as the recording's own. The transcription reached the factory at 09:36 EST, during the review, and the review read it whole (next entry).
- **The transcription of Guillaume's dance recording of 2026-11-29**, `_staging_for_new_episodes/decomposition-day-261129/capture/transcription-verbatim-261129.md` in the chronicle (commit `4583fda2`). Iggy made it with faster-whisper and sent it on factory mail uid 277. The recording itself is not in the factory. *Read whole.*
  - **Gives RS1,** in his words, between 18:57 and 21:27 of the recording:
    - "a session could be in multiple ceremony". This is correction CA, and it holds.
    - "there's the description of a relation a session has with a ceremony", and "associate sessions with ceremony with the description of our relation that it's going to have with the ceremony". A description exists. "Written, not computed" is not in the recording.
    - "we're going to need to work carefully in choosing which ceremony a session is with", and "I'm not expecting the factory will do it automatically, but will need to be capable of wiring up a ceremony and its sessions". Choosing with care is his. "Never graduated to automatic by the rulings ledger" is not in the recording.
    - "if you're observing a session on the screen, you're capable of viewing the relation she has with the actual ceremony". This is the second direction, and it holds.
    - Nothing about teams, aliases or session types. "RS1 confirmed" means the recording does not touch RS1.
  - **RS1 owes it:** quote his words where the draft rests on them, and name a reading as a reading. The spec's clarification, N5 and N12 now do.
- **jgwill/Miadi#1129**, the parent of the decomposition day of 2026-11-29. *Not read again.* It asks that RS1 to RS5 stay Guillaume's decisions, taken in the circle.
- **Guillaume's README status notes**, jgwill/miadi-orchestration-kit@0f445cf861a8060ec1ae9a657c008df32dbfe43d. jgwill/miadi-orchestration-kit#170 asks that this commit be cited for the notes of that round.
- **The factory mail seat's reflection `closing-with-respect.md`** (session `c06e9b53`, 2026-11-30), at Guillaume's correction. *Read whole.*
  - **Gives RS1:** [02-closing-with-respect.spec.md](./02-closing-with-respect.spec.md), apart from RS1.
  - **RS1 owes it:** his words verbatim, and the reflection whole.
  - **Corrected.** Its item 5 says "Closing is rest, not ending" and names the disposition `rest`. The first version of page 02 carried the four exceptions of that item and dropped the rest. CW6 restores it.
- **The session inventory**, Mino's work as the T3 witness seat: miadisabelle/workspace `.mino/session-inventory/`, schema 1.0.0, 648 records at `543945b`, with its issue miadisabelle/workspace#73 and this kit's PR #173 (miadi-witness 0.7.51, "a session is inventoried before it exits, to respect what it gave, and kept ready to be resumed"). *Read: the schema whole, the records by count, the two writers in this kit, sections 13c and 16 of `MINO.md`.*
  - **Gives RS1:** the record a session leaves, and the current reality of closing with respect. It shows what K4 gives on real records: 150 of 648 read one type, and 89 read two or three that only `argv` tells apart.
  - **RS1 owes it:** change nothing under `.mino/`. The readings IR1 to IR7 of page 03 are for Mino. A chart id is named with its store and is not handed to another seat as an instruction (section 16 of `MINO.md`).

## We rely on

- **jgwill/miadi-orchestration-kit#56**, the session capture plugin `miadi-session-observability`, which writes the binding line and its team. *Read, with its four comments.*
  - **Gives RS1:** the line K3 and K4 read, and the rule that places a session in a team: "Every session belongs to one team", read from a declared team first (`MIADI_TEAM`, or the tmux option `@miadi-team`), then session names, folders and name patterns, else `unassigned`.
  - **RS1 owes it:** no change to the hook's behaviour, no new key on the line, and a `teams.json` the hook answers from as before. Checked by the first seat: 286 cases, 0 differences. The review changed nothing in `teams.json`.
- **`scripts/fn_miadi.sh` in jgwill/Miadi** (at `39ef6895`), where the launch aliases are defined. *Not read again.* It asks to be read and not changed. When an alias changes there, `session_types` changes here.
- **jgwill/Miadi#1088** (merged 2026-11-25) and **jgwill/Miadi#1081**. *Read.*
  - **Gives RS1:** the Code Mode launchers. #1088's table says `mctgo --code` and `--fable`, `mctcode`, `mctdraft --code` and `mctcodedraft` make "a Code Mode seat in one word, on `$MIADI_CODE_MODE_MODEL` (claude-fable-5-2)". #1081's text is about decompositions a person can read. It names no launcher, which the review checked.
  - **RS1 owes it:** a launcher is not written as a session type, and Code Mode is not written as one either (N9).
  - **Corrected.** N9 said a Code Mode launch passes one variable and starts the same alias. #1088's own check shows three differences: the variable, `--model claude-fable-5-2`, and no `--remote-control`. N9 now names the three.
  - #1088 also brought `rispecs/shared-spark-hunting/` into jgwill/Miadi (see "Shares with other agent types").
- **jgwill/Miadi#937** (closed 2026-11-06), a mark made in the terminal carries the person who made it. *Read.*
  - **Gives RS1:** the rule that "a human and an agent sharing one Unix account stay two people", and with jgwill/Miadi#887 the key `account_person` on the binding line.
  - **RS1 owes it:** keep three things apart: the person an account acts for, a session's identity, and a session's type.
- **jgwill/binscripts**, `scripts/fn_llm.sh`. *Not read again.* `claudeyolo`, on which eleven of the twelve aliases rest, and jgwill/binscripts@fc76ce9, which gave each Claude launcher its recorded name. The aliases defined there are not filled here.

## Relies on us

- **The teams reader of `@miadi/chronicle-tui`** (`mct list` and `mct new`, `packages/chronicle-tui/src/teams.ts` of jgwill/Miadi). *Not run again.* It reads `teams/teams.json` and keeps eight keys per team. It asks for a file it still reads. Checked by the first seat with `mct` 0.28.0.
- **`lib/factory-teams.ts` in jgwill/Miadi, the witness scripts, and the Codex, Pi and Hermes binding writers.** *Not run again.* They ask the same.
- **jgwill/miadi-orchestration-kit#76**, a session's team fit and its proposed ending. *Read, with its four comments.*
  - **Gives RS1:** `team_fit` and `disposition` in a session's record: 198 and 219 of the 648 records carry them. Its endings are `a` exit, `b` complete then exit, `c` record only. Its triage asks that `team_fit` be "a list, one entry per strand of work".
  - **RS1 owes it:** the rules it reads stay as they are. A session's team on the binding line is one. The fit of its work can name several teams. RS1 reads the first, and types a session by it.
  - **Corrected.** The first version said only that its measure is one input of a completion decision. Its `a`, `b`, `c` are also the proposed ending the records carry, and one of the three vocabularies CW7 lists.

## Walks beside

- **Three branches that change `teams/teams.json` and `teams/README.md`**, in the order a comment of 2026-11-28 on PR #152 gives: "This branch is the first of three. jgwill/miadi-orchestration-kit#159 comes next, then `feat/team-definitions-261120`". *Each read and test-merged on 2026-11-30.*

  | branch | at | what it adds | `teams.json` merged with this draft | `README.md` merged with this draft |
  |---|---|---|---|---|
  | jgwill/miadi-orchestration-kit PR #152, `feat/teams-criteria-261113` | `e5f7d06` | `criteria` on each team, `criteria_about` | no conflict | no conflict |
  | jgwill/miadi-orchestration-kit PR #159, `iris-codex/157-episode120-expressive-score` | `e386d37` | a tenth team, T10 | no conflict | no conflict, after the correction below |
  | `feat/team-definitions-261120`, no pull request | `6550402` | `criteria` with `purpose` and `relations`, T10, and `production_team` | no conflict | no conflict, after the correction below |

  - **Gives RS1:** the keys `session_types` sits beside. `production_team` is "people, not a session team: no session or agent belongs to it", so it offers no session type and is not in `teams[]`. K1 speaks of the teams of `teams[]`.
  - **RS1 owes them:** keys that sit together and a merge with no conflict. Their branches were not edited.
  - **Corrected.** The first version named only #152. With the other two, `teams/README.md` conflicted: each inserts a section before "Not named yet", where this draft had put "Session types". The review moved "Session types" to the end of the file. The three merges of both files now give no conflict (`git merge-file` from each merge base). After a merge with either T10 branch, T10 has no `session_types`.
  - **PR #159 does change `teams/teams.json`.** It adds one team: T10, "Embodied Performance & Capture", with the session `episode-120-mia-companion`, the name pattern `^t10-`, no agent lead and a `pilot_coordinator`. GitHub reports the pull request as not mergeable into `main` on 2026-11-30. This draft adds no T10: it is a pilot proposal.
- **jgwill/medicine-wheel#159**, "An agent's working session has a place in the ontology, beside the agent that holds it". *Read whole, with its two comments.*
  - **Gives RS1:** the finding of Episode 554 (miadi-chronicle://554) that the session id is the only identifier that holds: "One terminal name, `stcbot`, held nine sessions over time." Its triage proposes a kind `agent-session` with relations `held-by`, `forked-from` and `served`, puts `binding.team` on the node, and keeps `binding.tmux` in the capture.
  - **RS1 owes it:** identify a session by its session id, which K6 does. The triage names the team for the node and says nothing of a launch alias. Whether the node carries the alias, the type, or neither is a question RS1 adds for that issue. It was not asked there.
  - **Corrected.** The first version reduced its comment of 2026-11-30 to "a session stands in several ceremonies". The comment recommends three relations: `stands_in` to a ceremony, "with that strength and `how_found`", `heard_in` to "a circle that holds no ceremony yet", and `advances` to an action step, whose store has to be named. They are the wheel's side of P2 and P3 of page 03.
- **jgwill/medicine-wheel#160**, "Closing a session is a person's decision, and the session's record stays". *Read whole, with its three comments.*
  - **Gives page 02:** the five steps, the measure of kappa 0.03, the standing rule with its four exceptions, "Closing is rest, not ending", and the correction.
  - **Page 02 owes it:** nothing of RS1. Its triage R4 writes the corrected premise into a proposed write path: a closing's "`decided_by` must be a `human` node". `closed_by_kind` and `Ending.decided_by_kind` are what this draft proposes in its place.
  - **Corrected.** The first version did not carry "Closing is rest" or the recommended disposition `rest` (comment of 2026-11-30 03:30 UTC). CW6 does.
- **jgwill/smcraft#33**, rispec 85 (DMDF). *Read: the pull request with its two comments, and the sections "The decision instance", "Reviewing a decision" and "Authority before scoring" at `d13bf509`, which is the branch's head on 2026-11-30.*
  - **Gives page 02:** the instance pinned to its model's `name`, `version` and `sha256`, the review on the pinned diagram, and the six categories that stay a person's. What 0.3 adds is "specified and not implemented". Its comment of 2026-11-28 says Q3 is agreed: "a decision model joins a system as a member kind".
  - **Page 02 owes it:** write no DMDF document for the completion decision here. The first version's reading of the three sections holds. Since Q3 is agreed, a completion model can join `session-types.sysdf.json` as a member when it is written. Proposed.
- **jgwill/Miadi#1147**, opened 2026-11-30: `@miadi/llmops` will trace decision instances in the Engineering domain. *Read.*
  - **Gives page 02:** the place where a completion decision becomes reviewable, and its last step: "A first decision model for a session's completion phase, written as a DMDF document, once the RS1 draft and the circle settle where it lives."
  - **Page 02 owes it:** say where that model would live. Proposed above: a member of this folder's system.
- **jgwill/Miadi#1138**, opened 2026-11-30 by the Mino seat: "The factory knows which sessions stand in each ceremony, and names drafts, standing seats, companions and elders as kinds of session". *Read. The first version did not name it.*
  - **Gives RS1:** a second word beside "type". It asks for a session kind, `mission | standing | companion | elder`, "carried by tide's agent list or the binding line", a read door answering from `ceremonial_relations`, and `how_found: binding` once A5 lands.
  - **RS1 owes it:** keep kind and type apart. A kind says how a session is kept. A type says what it was started with. N11 of the spec says so, and SR6 of page 03 proposes two fields.
- **jgwill/Miadi#1149**, opened 2026-11-30 by the factory mail seat: "A decomposition knows its ceremonies and sessions: the /pde ceremony page relates PDE, session and ceremony". *Read, with its comment.*
  - **Gives page 03:** the other side of the record's `pde` block. It measures that no decomposition names a ceremony, a circle, the session that asked for it or a session that acts on it, and that the inventory relates a session to a decomposition "from the session's own record [...], never from the PDE or the ceremony". It proposes `ceremonies[]` on the decomposition, each with a description of the relation and with who writes it left open, then `asked_by` and `acted_on_by[]`. Its example is the decomposition this review acts on.
  - **Page 03 owes it:** P7 and SR7. 34 of the 648 records carry `pde`, one decomposition each, with no relation and no ceremony. Proposed: a list whose entries say `asked`, `made` or `acted-on`, the session's side of what #1149 writes on the decomposition. `DecompositionLink` draws it.
- **jgwill/medicine-wheel#146**, a ceremony names the node it is held about (`subject_id`). *Not read again.* Nothing here changes `CeremonyLog`.
- **jgwill/Miadi#1133**, ASGO and ASCO, the session registry on eury. *Read, with its comment.*
  - **Gives RS1:** a cousin of the binding line. Episode 583's circle sheet lists the registry line's keys: session, team, agent, cwd, host, started_at, launched_by, remote_name, source, tool and thread_id.
  - **RS1 owes it:** eury's sessions are not in this draft's measure.
  - **Corrected.** The first version said the team and the launch alias are among the keys the two lines would share. The registry line has `team` and `tool` and no launch alias. So a session's type cannot be read on eury's registry line today.
- **The wheel upgrade spec v2**, from Stacy's side and witnessed by Cosmo, kept in Episode 583's `specifications/`. *Read.*
  - **Gives RS1:** the wish that "the wheel shows the session under the form it took", with Q1 held open, and the open case "who closes a participation".
  - **RS1 owes it:** leave Q1 open there. This draft is one reading of that form, and CW4 is one proposed answer to that case.
- **`teams/diagrams/team_handoff.sysdf.json`** in this kit, a draft by the T7 seat, approved by nobody. *Not read again.* The relation "a team holds its sessions" keeps one meaning in both drawings.
- **`app/stc-monitor/` and `config/stc-workspaces.json` in jgwill/Miadi**, and **miadisabelle/asterion**. *Read in `/a/src/Miadi-18` at `39ef6895` and in asterion at `f75262c`. Changed by nobody here.*
  - **Give page 03:** where charts are found and rendered today. No key of either names a session or a ceremony.
  - **Page 03 owes them:** proposals only (CH1 to CH5), and no edit. `stc-workspaces.json` holds someone else's uncommitted edit, which was not read.

## Shares with other agent types

Guillaume, 2026-11-30, on the Orpheus companion and the interlocutrice: "Basically, it feels like these are shared capabilities." SH means something session types share with them. This section keeps to what RS1 touches and redesigns neither.

Read for it:

- **The Orpheus episode companion**: this kit's branch `claude/orpheus-companion-specs-g7tg4b` at `e31bacb6`, `rispecs/orpheus-episode-companion/` (`SPEC.md`, `03-context-sets.md`, the kin file, and the lines of `04-live-movement-interpretation.spec.md` that name a session). The same branch in jgwill/eury at `88350ff3`, `rispecs/lan-capture-companion/` (`SPEC.md` and `03-context-sets.md`). jgwill/Miadi#1136, open, the movement conductor's live interpretation. No pull request exists for the kit's branch.
- **The interlocutrice**: jgwill/Miadi branch `rispec/interlocutrice-agentique-261121` at `861940a3`, `rispecs/interlocutrice-agentique/` (`SPEC.md`, `08-relatives.spec.md`, section 1.4 of `04-interface.spec.md`, and the lines of `05-records.spec.md` that name a seat or a session). Its issue is jgwill/Miadi#1090.
- **The introduction a ChatGPT conversation wrote** for its screenwalk on the Orpheus branch, pasted by Guillaume on 2026-11-30 and kept in the chronicle's staging folder as `chimera-orpheus-screenwalk-intro-261130.md`. It is that conversation's reading and is not verified here.

What is shared:

- **SH1. A seat is a session, and the agent type outlives it.** The interlocutrice's `Seat` is "where she can be reached: one session, listening or not", and "she stays across sessions". The Orpheus spec speaks of "the same seat" drafting the synopsis and the film cue. The inventory calls such a session a standing seat and records its `successor`. RS1 says the same from its side: the alias is never the session's identity (K6), and neither is the session the agent's.
- **SH2. A companion seat is a session type, and today it sits in no team.**
  - The companion plugin `mia-episode-companion` is loaded by three aliases of its own, two of them unplaced (U1, U4), and by `miadia` and `miadia2` for every team. 34 of the 36 sessions started with `claudeyolochroniclehonchomiacompanion` are in no team (M5).
  - In the inventory, 20 records are named `episode-<n>-mia-companion`, and 18 of them are in no team. Under K4 they have no type.
  - The Orpheus spec holds as its Q1 whether the companion grows inside `claude/mia-episode-companion/` or as its own plugin. Under RS1 either answer is an entry of a type's `loads.plugins`.
  - **Recommended, decided by nobody:** the team that holds the episode's work offers the companion type, and the launch declares that team, which is the first rule the binding hook reads. PR #159 already does it for one companion, with a `sessions` rule that places `episode-120-mia-companion` in T10.
- **SH3. What a session is started with is two things.** The Orpheus spec gives "three context sets", each "enough to start a session on this work": lists of files to read, by where the session enters. RS1's `loads` is tooling: plugins, MCP configs, skills, hooks. A context set is reading. It belongs with the mission a session receives (`missions[]` in its record), not with its type.
- **SH4. A session speaks in a ceremony under an identity that is not its type.** The interlocutrice: "Every write she makes carries the credential her identity gives her [...], never a person's." The Orpheus spec holds as its Q4 "which persona speaks the reply on a music take". `Participation.speaks_as` is where both land. The type says what the session loaded. It does not say who speaks.
- **SH5. Hearing that a session finished.** The interlocutrice subscribes to `assistant.stop` and `session.end`, and her watch's `ended` "never closes the session". Her scenario "A mission completes" rests on the connector's `propose_session_completion`. Page 02 keeps apart the acceptance of a mission's result, which stays the person's, and the session's rest or close.
- **SH6. Coming back after a restart.** The interlocutrice's spec says of her seat: "What brings her seat back after a restart is not built for her: on 2026-11-24 a companion seat's listener was found stopped after a restart, twice." The inventory already writes the answer for a companion: `companion.resume` is "session-door <session id> --open, then /mia-episode-companion:mia-listen". A session type could name what is run after a resume. Proposed, and not drawn.

### The word "session" has four meanings near RS1

| meaning | where | does RS1 hold it |
|---|---|---|
| an agent's working session, with a session id | the binding line, the inventory, Episode 583 | yes. It is RS1's `Session` |
| a tmux session | everywhere a name is typed. On a phone, eury's `ensure-eury-episodes.sh` runs three services "in one tmux session", with no agent | no. It is a name a session carried, or a place with no session in it |
| a `LanSession`: "One session, many phones", the phones present on the land | jgwill/eury `rispecs/lan-capture-companion/` | no. It groups devices and takes. No launch alias starts it |
| a sitting of two people who create together | Shared Spark Hunting, as the pasted introduction says it | as a ceremony, not as a session (below) |

### Shared Spark Hunting, Episode 257 (miadi-chronicle://257)

Read: `rispecs/shared-spark-hunting/` in jgwill/Miadi at `39ef6895` (the spec and its ERD), and Episode 257's `episode.yaml` and `threads.yaml`.

Its unit is a round: "A round is a ceremony of the pair's talking circle. Both players sit in that circle before it opens." An `Agent` there is "a seat that serves one player", and "an agent's turn is spoken in the agent's own name and says which player it serves".

Does RS1's participation per (session, ceremony) hold them? **Yes for the agents' sessions, with two things it cannot say.**

- **It holds:** each agent's session takes part in the round's ceremony through one participation. Two agents in one round are two participations of one ceremony. An agent that serves its player through three rounds has three participations and one type. The two players sit in the circle as persons and need no participation.
- **It cannot say whom the session serves.** `Participation.speaks_as` names the identity the session speaks with. The game asks for a second fact, the player it serves. No attribute holds it.
- **It cannot type a session of the other house.** A player's agent that runs in another factory's account is in no team of this kit's `teams.json`. It has a participation and no session type. K4 already allows that: the type may be null.

### T10, if the circle adopts it: a question

jgwill/miadi-orchestration-kit#159 names "T10 · Embodied Performance & Capture" as a pilot, in `rispecs/episode-120-expressive-score-pilot/03-team-and-circle-boundaries.spec.md`: "Own profiles, calibration, alignment, monitoring, physical placement, custody, fallback and field-kit practice." The kit's `teams/teams.json` has nine teams. This draft adds no tenth.

**The question for the circle:** what session types would a T10 offer?

**A recommended answer, decided by nobody**, from what #159 and the eury spec say:

1. **A companion type**, since its one named session is `episode-120-mia-companion`: T10 with the alias that loads `mia-episode-companion`.
2. **`T10:miadia2`**, for a session started as `t10-…` with the default team launch, as every other team has.
3. **No type for a phone.** On the land a phone runs services in a tmux session with no agent, and a `LanSession` groups phones and takes. Most of what T10 keeps is done by people and devices, outside any session.

So a T10 would be the first team whose main work no session type describes. That is a fact about T10 for the circle to weigh, and it does not weaken RS1.

The ChatGPT conversation plans its own kit issue on T10 "informed by pull request 159", and talking-circle topics for Slack. This review opened neither. On 2026-11-30 at 09:59 EST, no issue of this kit created since 2026-11-20 names T10, and a search of Slack's public channels for "T10", "Shared Spark Hunting" and "talking-circle topics" finds no message. There is nothing to relate yet.

## Holds a decision

- **Guillaume, in the circle of Episode 583:** RS1 itself, and Q2 to Q5. Also which account installs which team's packages (step P5 of `teams/README.md`), and whether T10 becomes a team.
- **Each team's lead:** its own list of session types, as #152 leaves each team's boundary to its lead. Proposed.
- **jgwill/Miadi:** whether `miadia` and `miadia2` export a name of their own (N7), and whether `mct new` offers a team's session types.
- **Mino, the T3 witness seat:** the inventory's schema and its records. Page 03 proposes and changes nothing there.
- **The keeper of `config/stc-workspaces.json` in jgwill/Miadi:** whether a workspace names its chart folders (CH5).
- **Cosmo**, Stacy's agent, who keeps the research-as-ceremony method: the academic grounding of this specification. The factory mail seat asked for it on 2026-11-30.
