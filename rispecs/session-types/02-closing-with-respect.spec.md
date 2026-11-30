# Closing a session with respect: who decides that a session is complete

Part of [SPEC.md](./SPEC.md). **Proposed, for the circle of Episode 583 (miadi-chronicle://583).** This page is apart from RS1: the circle can take RS1 without it.

It carries a reflection written by the factory mail seat (session `c06e9b53`) on 2026-11-30, at Guillaume's correction: `closing-with-respect.md`, in the chronicle's staging folder `_staging_for_new_episodes/mail-presence-261120/missions/rs1-session-types-261130/`. The T8 seat added three things: the ground in rispec 85, how this draft's drawing holds it, and one precision on the exceptions (CW5).

## The correction

Guillaume, 2026-11-30, in the mail seat's conversation, verbatim:

> I don't agree that closing a session is a human decision. Provide reflections on this, which should address the source, and you should include inside of the specification. This is a bias of dropping some potential implication of an agent inside of a workflow where there is a decision model that is made to help the agent decide that a session as entering its completion phase. So that statement that closing a session is a human decision is not true. We're designing a process where the cycle of finishing a session and exiting a session is done with respect.

## The source, read whole

jgwill/medicine-wheel#160 was opened on 2026-10-12 by a Mino seat (`mino-261012a-fork1-mw-sessions`). Its title is "Closing a session is a person's decision, and the session's record stays". It rests on two things.

1. **One occasion.** On 2026-10-12, at the facilitator's word, six agent sessions were closed one at a time (Episode 554, miadi-chronicle://554). Each closing had five steps: the agent ends itself (`/exit`), the end is checked on its binding line, the empty terminal is removed, the person's decision goes into the session's record, and the record stays.
2. **One measurement.** Seven reader agents proposed an ending for each of 58 sessions, and a coordinating agent had predicted those endings. Predictions and proposals agreed at Cohen's kappa 0.03, no better than chance.

From these it asks for a rule: "closings are taken per session on the person's word, never in bulk". It also asks for two fields that can disagree: "proposed" (an agent) and "decided" (a person).

A comment of 2026-11-30 on the same issue records a second form: a person gives a standing rule, and a seat applies it to many sessions. The rule was that a session not active in the last 7 days is inventoried and exited, and kept ready to be brought back, with four exceptions. A further comment of the same day carries Guillaume's correction.

## What the source shows, and what it does not

These four readings are the mail seat's.

- **The measurement compares agents with agents.** The kappa of 0.03 is between a coordinator's predictions and readers' proposals, made with no decision model, no stated criteria and no rulings to calibrate against. It shows that two uncalibrated readings disagree. It does not show that an agent cannot decide that a session is complete. It shows why a decision needs a model, criteria and a record of rulings. That is the practice the factory has built since then: Episode 564 (miadi-chronicle://564), the advance gate, the issue decision model (jgwill/etc-claude-code#27).
- **One occasion became a rule.** On 2026-10-12 the facilitator chose to decide six closings himself. Nothing in the record makes that choice the only form a closing can take. The issue's own comment records a second form within seven weeks.
- **Step 1 is already the agent's act.** In the source's five steps, the agent ends itself. What it calls "the person's decision" is step 4, a record of who decided.
- **Two different things were fused.** Respect concerns how a session ends: with the session, its state captured, its record kept, its return possible, one session at a time, never in silence. Who decides concerns which actor judges that the session's work is complete. The source made respect depend on a person deciding. Respect can hold whoever decides, and it is what has to hold.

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
- It ends itself.
- Its end is checked on its binding line.
- Its record stays and names how to bring it back.
- It is done one session at a time, or by a stated rule whose application to each session is recorded.
- It is never done in silence, and never to a session mid-turn.

### CW3. A person's place.

A person sets the policy and the standing rules, and rules on decisions after the fact. The rulings calibrate the model. A person can always stop or reverse a closing. A person decides alone only where the factory's held words apply: names, deletions, money, acts that reach people outside. An exit that keeps the record and can be brought back is none of these.

### CW4. A participation follows the same rule.

In Episode 583's machine a participation goes from Returned to Closed. Its closing can be decided by a model, by a seat applying a standing rule, or by a person, and the record says which. This answers the open case "who closes a participation" of the wheel upgrade spec v2 as a proposal.

### CW5. Exceptions a completion model recognises.

The comment of 2026-11-30 on jgwill/medicine-wheel#160 names four: drafts, which are not sessions yet, standing seats that hold a function and not a mission, companions of an episode, and elders, up to five of the oldest sessions kept on purpose. The mail seat's reflection adds a fifth: a session a person is steering at the moment.

## Its ground: the decision instance

Rispec 85, the Decision Model Definition Format (DMDF), is at version 0.3 in jgwill/smcraft#33, at `d13bf509` on branch `rispec/85-dmdf-decision-model`. What 0.3 adds is specified and not implemented. Three of its sections are the ground of this page.

- **"The decision instance".** The document is the decision type. Each decision actually made is an instance: the ledger lines that name one run, never edited. An instance is pinned to its model's `name`, `version` and `sha256`, and it holds its inputs, scorer, answers, route, ruling, outcome and reviews. A session's completion decision is one such instance.
- **"Reviewing a decision".** When a decision is questioned, the person and the session that made it look at the same drawing: the diagram of the pinned version, with the path the decision took drawn on it. Reviewers annotate and do not rewrite. A review's outcome is a new line, `upheld`, `superseded` or `reversed`, and reviews are counted to calibrate.
- **"Authority before scoring".** Some categories are the person's to decide whatever the number. Episode 564 (miadi-chronicle://564) has six: `deletes`, `credential`, `names_new`, `money`, `foreign_repo` and `outside_audience`. No calibration takes one out of the person's hands. Closing a session is not one of the six.

jgwill/Miadi#1147, opened on 2026-11-30, asks that `@miadi/llmops` trace decision instances in the Engineering domain, so an engineer goes from a session to the decisions it made, each pinned to its model's version. A completion decision is one of those.

## How this draft's drawing holds it

`Participation` in [`session-types.erdf.json`](./session-types.erdf.json) gains two attributes, proposed:

| attribute | what it holds |
|---|---|
| `closed_by_kind` | `model`, `standing_rule` or `person` |
| `closed_by` | for a model, the decision instance with the agent that acted on its answer. For a standing rule, the seat that applied it and the person who gave it. For a person, that person |

Nothing in this draft says that a person closes a participation or a session.

## The next line of work

A DMDF document for the completion decision is the next line of work. It is not written here. jgwill/Miadi#1147 names it as its last step, once the circle settles where it lives.

## What this changes outside this draft

- jgwill/medicine-wheel#160: its title and its last action step state the premise this page corrects. A comment of 2026-11-30 there carries the correction.
- `/etc/claude-code/CLAUDE.md`, the Sunwise Law: aligned on 2026-11-30 (jgwill/etc-claude-code@fa25361). It now says that who decides a closure can be the owner, a seat applying the owner's standing rule, or an agent acting on a decision model, with the decision and its actor recorded.
