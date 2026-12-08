# Closing a session with respect: who decides that a session is complete

Part of [SPEC.md](./SPEC.md). **Proposed, for the circle of Episode 583 (miadi-chronicle://583).** This page is apart from RS1: the circle can take RS1 without it.

It carries a reflection written by the factory mail seat (session `c06e9b53`) on 2026-11-30, at Guillaume's correction: `closing-with-respect.md`, in the chronicle's staging folder `_staging_for_new_episodes/mail-presence-261120/missions/rs1-session-types-261130/`. The T8 seat added three things: the ground in rispec 85, how this draft's drawing holds it, and one precision on the exceptions (CW5).

The review of 2026-11-30 (seat `t8-code-rs1-review-relations-2611300916`) set the page against the session inventory, Mino's work, which is the current reality of closing with respect. It added the section "Current reality", CW6 and CW7. It corrected CW2 and CW5, and restored what the source and the reflection both say and the first version left out: closing is rest. The counts are those of [03-session-record.spec.md](./03-session-record.spec.md).

## The correction

Guillaume, 2026-11-30, in the mail seat's conversation, verbatim:

> I don't agree that closing a session is a human decision. Provide reflections on this, which should address the source, and you should include inside of the specification. This is a bias of dropping some potential implication of an agent inside of a workflow where there is a decision model that is made to help the agent decide that a session as entering its completion phase. So that statement that closing a session is a human decision is not true. We're designing a process where the cycle of finishing a session and exiting a session is done with respect.

## The source, read whole

jgwill/medicine-wheel#160 was opened on 2026-10-12 by a Mino seat (`mino-261012a-fork1-mw-sessions`). Its title is "Closing a session is a person's decision, and the session's record stays". It rests on two things.

1. **One occasion.** On 2026-10-12, at the facilitator's word, six agent sessions were closed one at a time (Episode 554, miadi-chronicle://554). Each closing had five steps: the agent ends itself (`/exit`), the end is checked on its binding line, the empty terminal is removed, the person's decision goes into the session's record, and the record stays.
2. **One measurement.** Seven reader agents proposed an ending for each of 58 sessions, and a coordinating agent had predicted those endings. Predictions and proposals agreed at Cohen's kappa 0.03, no better than chance.

From these it asks for a rule: "closings are taken per session on the person's word, never in bulk". It also asks for two fields that can disagree: "proposed" (an agent) and "decided" (a person).

A comment of 2026-11-30 on the same issue, by the seat `gaia-t1-mino-2611292145`, records a second form: a person gives a standing rule, and a seat applies it to many sessions. The rule was "a session not active in the last 7 days is inventoried and exited, and kept ready to be brought back", with four exceptions. The same comment says three more things:

- **"Active" needs a definition that survives a restart.** After a terminal server is restored, every session looks freshly active. The measure that held was the time of the last input a person typed and of the last reply the agent wrote. The two agreed on 133 of 134 sessions.
- **"The session writes its own record before it exits."** The seat verifies that the record parses, names the mission and is published, and that nobody typed after the request. Only then does it end the session, check the end, and remove the terminal.
- **"Closing is rest, not ending."** The person put it this way: inventory before exit "is a way in indigenous science to respect a session that we got". Every record answers two questions: what we got from the session, and what it would need to come back. The comment recommends that the disposition vocabulary gain `rest` (exited, resumable, with a wake condition) beside `close`, and that the record keep the rule it was applied under, with the person who gave it.

A further comment of the same day carries Guillaume's correction.

## What the source shows, and what it does not

These four readings are the mail seat's.

- **The measurement compares agents with agents.** The kappa of 0.03 is between a coordinator's predictions and readers' proposals, made with no decision model, no stated criteria and no rulings to calibrate against. It shows that two uncalibrated readings disagree. It does not show that an agent cannot decide that a session is complete. It shows why a decision needs a model, criteria and a record of rulings. That is the practice the factory has built since then: Episode 564 (miadi-chronicle://564), the advance gate, the issue decision model (jgwill/etc-claude-code#27).
- **One occasion became a rule.** On 2026-10-12 the facilitator chose to decide six closings himself. Nothing in the record makes that choice the only form a closing can take. The issue's own comment records a second form within seven weeks.
- **Step 1 is already the agent's act.** In the source's five steps, the agent ends itself. What it calls "the person's decision" is step 4, a record of who decided. A precision from the review: in the records, the `/exit` is the act of the seat that closes, or of the person, and not of the session that ends. The act is an agent's, and it is another agent's.
- **Two different things were fused.** Respect concerns how a session ends: with the session, its state captured, its record kept, its return possible, one session at a time, never in silence. Who decides concerns which actor judges that the session's work is complete. The source made respect depend on a person deciding. Respect can hold whoever decides, and it is what has to hold.

## Current reality: what the inventory already does

The session inventory (miadisabelle/workspace, `.mino/session-inventory/`, schema 1.0.0, 648 records at `543945b`) is where closing with respect is practised today. Each row is a section of its `SCHEMA.md`, or a block its records carry.

| in the inventory | what it holds | records |
|---|---|---|
| "Suspension" (2026-10-25) | A session that waits: what it holds, what wakes it, its first step, its resume line. "The follow-up prompt is composed when the session is suspended, not when it comes back." | 10 |
| "Exit reasons" (2026-11-19) | A session the person exits before its work is done: `status: "aborted"` and the person's reason, verbatim. Its uncommitted files are listed with a held decision and "are never committed or reverted by the command". | 1 |
| `rest`, no section | A session exited and kept ready to return: who rested it, the line that brings it back, and a prayer that says what it was asked, what it gave and what it holds. Written by `free-host.mjs` (miadi-witness 0.7.53). | 69 |
| `closed`, no section | A session whose work was done: when, and how the `/exit` was sent and its end verified. | 51 |
| "Standing seats" (2026-11-29) | A session that holds a function. "An inventory that frees a host never exits a standing seat." | 2 |
| "Episode companions" (2026-11-29) | A companion seat of one episode. "A companion idle more than 7 days rests: it writes its record, exits, and keeps the `resume` line." | 3, all resting |
| "Elders" (2026-11-29) | "Up to five of the oldest idle sessions on a host are kept on purpose." | 5 |
| "Drafts" (proposed 2026-11-29) | What comes before a session. A freeing pass "never exits a tmux session that holds a draft" and never closes it. | 0, not written yet |

What the records say about who decides and who acts:

- **Who decided.** 219 records carry `disposition`, a proposed ending and a decided one. 67 are decided: by a person in 48, by a seat naming a person's standing word in 8, by a seat in 11. Those 8 name requirement R16, "a session that reached completion closes without asking him again", or Guillaume's standing word of 2026-11-10. So the second form was in the records before the comment that names it. No disposition names a decision model.
- **Who sends the `/exit`.** Of the 51 `closed` blocks, 43 say the seat sent it, 6 name a command of the seat's script, one was sent over ssh to another host, and one was typed by William. `/inventory-exit` ends by handing the `/exit` back to the person. No record shows a session that ended itself.
- **What the seat checks first.** `free-host.mjs` skips a session whose pane is busy or whose input box holds text. It leaves out sessions active in the last 7 days, drafts, standing seats, elders and sessions a terminal is attached to. It commits and pushes the `rest` block before it sends `/exit`, then reads the session's end on the binding line.
- **Rest is not completion.** Of the 69 rested records, 42 say `in_progress`, 21 say `held` and 6 say `complete`. The standing rule read idleness. It did not read whether the work was done.

## What this specification says instead

CW means a clause of closing with respect. Each one is proposed.

### CW1. A session enters its completion phase by a decision, and the decision can be an agent's.

A decision model reads the session's state and answers whether the session is entering completion:

- Its mission's work is returned and its DONE is written.
- No question is left open with a person or another seat.
- Its participations are returned in their ceremonies.
- Its team fit and proposed ending are measured (jgwill/miadi-orchestration-kit#76).

The agent acts on the answer. The model's answer, its confidence and the actor that acted are recorded. "Decided" names who decided: an agent through a model, a seat applying a person's standing rule, or a person.

### CW2. The cycle of finishing and exiting is done with respect, whoever decides.

- The session is told, and it writes what it holds (its inventory record) before it ends.
- It is ended by an `/exit` in its own terminal, typed by the person or sent by the seat that applies the decision. Corrected by the review: this line said "It ends itself", and no record shows that.
- The `/exit` is sent only when the session is not mid-turn, its input box is empty and its record is committed and pushed.
- Its end is checked on its binding line.
- Its record stays and names how to bring it back.
- It is done one session at a time, or by a stated rule whose application to each session is recorded.
- It is never done in silence, and never to a session mid-turn.

### CW3. A person's place.

A person sets the policy and the standing rules, and rules on decisions after the fact. The rulings calibrate the model. A person can always stop or reverse a closing. A person decides alone only where the factory's held words apply: names, deletions, money, acts that reach people outside. An exit that keeps the record and can be brought back is none of these.

### CW4. A participation follows the same rule.

In Episode 583's machine a participation goes from Returned to Closed. Its closing can be decided by a model, by a seat applying a standing rule, or by a person, and the record says which. This answers the open case "who closes a participation" of the wheel upgrade spec v2 as a proposal.

### CW5. Exceptions a completion model recognises.

The comment of 2026-11-30 on jgwill/medicine-wheel#160 names four, and the inventory has a section for each:

- **Drafts** are not sessions yet and are never closed.
- **Standing seats** hold a function and not a mission, and stay.
- **Companions** of an episode are not kept from rest. They "rest, and keep the line that wakes them". Corrected by the review: this clause listed them as kept, and all three companion records are `resting`.
- **Elders**, up to five of the oldest sessions, are kept on purpose.

The mail seat's reflection adds a fifth: a session a person is steering at the moment. The practice adds two more: a session a terminal is attached to, which `free-host.mjs` leaves out, and a record marked `do_not_close` (8 records).

### CW6. Closing is rest.

Restored by the review from the comment of 2026-11-30 and from the mail seat's reflection, which both carry it.

- An ending that keeps the session's id, its record and the line that resumes it is a rest. The record says what was received from the session and what it would need to come back.
- A rest is not a completion. A session can rest while it holds a decision for a person: 21 of the 69 rested records do. So there are two decisions, and a model can help with each: that a session's work is complete (CW1), and that a session rests.
- The record keeps the rule a rest was applied under, with the person who gave it.
- Proposed: a status that says a session rests. Today a rested record keeps the status it had.

### CW7. Four endings, one shape.

The records hold four endings: an exit before the work is done, a suspension, a rest, and a close. Proposed: each is written with the same pair, who decided and through what, as `closed_by_kind` and `closed_by` do for a participation.

The words for an ending differ in three places today, and this page chooses none of them: `a` exit, `b` complete then exit, `c` record only, with `suspend` as a decided value (the inventory, jgwill/miadi-orchestration-kit#76). `close`, `finish-then-close`, `keep-open` (the triage of jgwill/medicine-wheel#160). `rest` beside `close` (the comment of 2026-11-30 there).

## Its ground: the decision instance

Rispec 85, the Decision Model Definition Format (DMDF), is at version 0.3 in jgwill/smcraft#33, at `d13bf509` on branch `rispec/85-dmdf-decision-model`. What 0.3 adds is specified and not implemented. Three of its sections are the ground of this page.

- **"The decision instance".** The document is the decision type. Each decision actually made is an instance: the ledger lines that name one run, never edited. An instance is pinned to its model's `name`, `version` and `sha256`, and it holds its inputs, scorer, answers, route, ruling, outcome and reviews. A session's completion decision is one such instance.
- **"Reviewing a decision".** When a decision is questioned, the person and the session that made it look at the same drawing: the diagram of the pinned version, with the path the decision took drawn on it. Reviewers annotate and do not rewrite. A review's outcome is a new line, `upheld`, `superseded` or `reversed`, and reviews are counted to calibrate.
- **"Authority before scoring".** Some categories are the person's to decide whatever the number. Episode 564 (miadi-chronicle://564) has six: `deletes`, `credential`, `names_new`, `money`, `foreign_repo` and `outside_audience`. No calibration takes one out of the person's hands. Closing a session is not one of the six.

A precision from the review, proposed: the exit is none of the six, and what a closing does beside the exit can be one. A closing that would remove a worktree or files not committed is a `deletes`. The inventory already holds that line: its exit command lists a session's uncommitted files with a held decision and never commits or reverts them. So a completion model reads the triggers before it scores, as rispec 85 asks of any table that reads one.

jgwill/Miadi#1147, opened on 2026-11-30, asks that `@miadi/llmops` trace decision instances in the Engineering domain, so an engineer goes from a session to the decisions it made, each pinned to its model's version. A completion decision is one of those.

## How this draft's drawing holds it

`Participation` in [`session-types.erdf.json`](./session-types.erdf.json) gains two attributes, proposed:

| attribute | what it holds |
|---|---|
| `closed_by_kind` | `model`, `standing_rule` or `person` |
| `closed_by` | for a model, the decision instance with the agent that acted on its answer. For a standing rule, the seat that applied it and the person who gave it. For a person, that person |

The review adds two entities for the session itself, proposed, from the inventory's blocks:

| entity | what it holds |
|---|---|
| `Ending` | one ending of a session: `kind` (exit, suspension, rest or close), `decided_by_kind`, `decided_by`, `rule`, `reason`, `holds`, `wake_when`, `returns_by`, `exit_sent_by`, `end_verified_at` |
| `Keeping` | why a freeing pass leaves a session or rests it with its wake line: `kind` (standing_seat, episode_companion or elder), who named it and in what words, its function, its episode, its state, what wakes it, its successor |

Nothing in this draft says that a person closes a participation or a session.

## The next line of work

A DMDF document for the completion decision is the next line of work. It is not written here. jgwill/Miadi#1147 names it as its last step, once the circle settles where it lives.

## What this changes outside this draft

- jgwill/medicine-wheel#160: its title and its last action step state the premise this page corrects. A comment of 2026-11-30 there carries the correction.
- `/etc/claude-code/CLAUDE.md`, the Sunwise Law: aligned on 2026-11-30 (jgwill/etc-claude-code@fa25361). It now says that who decides a closure can be the owner, a seat applying the owner's standing rule, or an agent acting on a decision model, with the decision and its actor recorded.

Found by the review, and changed by nobody here:

- **The connector's `propose_session_completion`** (jgwill/Miadi `packages/connector/src/tools.ts` at `39ef6895`) is described as "needs_approval (decision recorded, nothing closed)". The interlocutrice's scenario "A mission completes" rests on it: "The mission ends on his word". That approval is the acceptance of a mission's result by the person it was made for. It is not the session's exit. Proposed: the two stay apart. Accepting a result stays with the person, and the session's rest or close follows CW1 to CW7.
- **jgwill/Miadi#1138**, opened by the Mino seat on 2026-11-30, asks for a session kind (`mission | standing | companion | elder`) read by the host-freeing pass. It is the factory side of CW5.
- **The inventory's `SCHEMA.md`** has no section for `rest` or `closed`. That is a reading for Mino (IR1 and IR2 of page 03).
