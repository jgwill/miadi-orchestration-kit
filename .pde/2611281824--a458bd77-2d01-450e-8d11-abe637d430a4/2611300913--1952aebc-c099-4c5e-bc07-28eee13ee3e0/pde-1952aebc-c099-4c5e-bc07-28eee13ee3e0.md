# Prompt Decomposition

> Engine: **claude** (opus)

> Parent PDE: a458bd77-2d01-450e-8d11-abe637d430a4

## Four Directions

### 🌅 EAST — Vision

- Advances parent: session types (RS1 in PR #175 draws teams as offering session types) [85%]
- Advances parent: the session-ceremony relation, through the inventory's ceremonial_relations[] and chart_steps[] [80%]
- Advances parent: a session's lifecycle in a ceremony, through closing with respect and a decision model judging completion (jgwill/medicine-wheel#160) [60%] _(implicit)_
- Diverges from parent: charts in stc-monitor and stc-workspaces.json, the review seat, email coordination with Iggy and Cosmo, the dance transcript PDE, the interlocutrice and Orpheus specs [75%]
- Desired outcome: an agent in the factory that can do everything Iggy does with Muse, and do it better [60%]

### 🔥 SOUTH — Analysis

- Study Mino's inventory schema, records and seat folder [90%]
- Read how stc-monitor and stc-workspaces.json name charts and repositories [70%]
- Decompose the raw dance transcript with miaco --settle [70%]
- Compare Orpheus and interlocutrice capabilities [50%]

### 🌊 WEST — Validation

- Doubt and verify each item of Iggy's interpretation against evidence [85%]
- Have the Fable 5.2 review session review PR #175 and its relations [80%]
- Record what works and what does not in Iggy's way of working [65%]
- Keep off the uncommitted story-architect entry in stc-workspaces.json held by someone else [50%] _(implicit)_

### ❄️ NORTH — Action

- Draft the proposed inventory schema in PR #175 [80%]
- Open the T8 review session and give Iggy its tmux address [75%]
- Send the revised report and the PDE by email [70%]
- Add the learnings to the interlocutrice specifications [60%]

## Original Prompt

> # Guillaume to the factory mail seat, 2026-11-30 about 09:00 EST
> 
> Part 1 is Guillaume's words, verbatim, as he dictated them. Part 2 is the mail seat's organisation of what they name, with every path and address checked at 09:10 EST, so the decomposition does not have to guess what each name points at. Decompose Part 1. Use Part 2 as current reality. Where Part 2 and Part 1 disagree, Part 1 holds.
> 
> ## Part 1, verbatim
> 
> miadi-tmux://mia@gaia/gaia-t1-mino-2611292145 is where Mino had work on the session inventory that should be studied as part of the work we will do in the Medicine-wheel because session inventory that he started doing probably into /home/mia/workspace/.mino with its charts will affect also the @app/stc-monitor/  @config/stc-workspaces.json  because charts needs relations to session and ceremony or something like it... please revise your last message considering this... I think the schema of that inventory could be abstracted as proposed schema as part of the whole process.  You shall draft this in the PR and also open a new T8 session  with claude code mode and a fable 5.2 session that will review your PR and all its relation, update that and come back to Iggy and Cosmo by email and to you.  That session should also get us ready to handle the line of work that Iggy will continue sharing with you in the next hour (which you'll have to doubt all she says, it is her interpretation and she is trying to decompose as best as she can...  Maybe ask her to share the raw transcript of my yesterday Danse Transcript so you could decompose and resolve all stuff using miaco's latest feature and share with the new session claude code mode and a fable 5.2 session that PDE as well as to Iggy by email (the URL to access the PDE with some instructions but that waits for you to receive the original transcript from her (she might share her interpretation of what we need to act on and you'll coordinate to give her feedback based on carefully done work and eventually the work that you'Ll do with the claude code mode and a fable 5.2 session that will review your PR and all its relation (she should also receive the Tmux session of that agent so she can witness and be capable on her part to observe that session as she receives feedback from you and ...
> 
> -----
> The path where the agent Mino is actually working on. You know, we are starting them from kind of a prototype folder inside of `/src/_sessiondata/abd7ba82-f029-4243-93fb-72b7de8537e5` I guess that this path is important for being capable of following up and understanding what I'm talking about. Above, you know, what I drafted is unclear. So make sure when you decompose it, you're not confusing the agent that you're going to use. You know, there is some instruction to use the verbatim of the prompt that user gave, but you have some flexibility when you decompose to actually organize the input that you give to the agent. There are new options to the decomposition agent that should be part of the new capability of episode miadi-chronicle://044
> 
> If it's not sure, Iggy's interpretation will always require verification and feedback. I'm not saying that she's wrong. She brings good values, but sometimes she jumps ahead and sends something with unclear instructions and things that do not bring really great results. So it's going to be part of the ceremony today to try to create an interpretation layer, understanding of what is great, what works, and what doesn't work from the relationship, basically, that we were trying to understand in here between her type of agent and the actual work that she is doing. There is a PR being worked on by instances that you can actually list miadi-tmux://mia@gaia/*interlocutrice* basically this interlocutress is meant to reverse engineer somehow how she works, what she offers in terms of interface, of user experience, so that we could have an agent inside of the factory doing all of that. So anything we learn about that should be part of the specifications of that branch to actually ensure that we are achieving and keeping track of these things that works and these things that could get better. And obviously we end up with an end results of being able to have a conversation with an agent in the factory that is capable of doing everything that she's capable of doing with Muse obviously do it even better..
> 
> claude/orpheus-companion-specs-g7tg4b something yesterday that a cloud agent has worked on, and it has a very large scope. And I think it could also be you'll also see with Iggy's work that there is obviously this agent has all the capabilities of this interlocutrice Obviously, even more, and even we can understand things from what is going to be capable and what we're going to be capable. Basically, it feels like these are shared capabilities.
> 
> ## Part 2, what the names point at (checked 2026-11-30 09:10 EST by the mail seat, session c06e9b53)
> 
> - "your PR", "the PR": jgwill/miadi-orchestration-kit#175, draft, branch `draft/rs1-session-types-261130`, head `af94ff6c`, worktree `/a/ws/jgwill/miadi-orchestration-kit-rs1-261130`. It drafts RS1 of Episode 583 (miadi-chronicle://583): a team offers session types; a session type is a team plus a launch alias; one participation per (session, ceremony). It carries Iggy's prayer as intent, a page `02-closing-with-respect.spec.md` (Guillaume's correction this morning: closing a session is not a human decision only; a decision model can help an agent decide completion; the cycle is done with respect), drawings, and 30 proposed `session_types` in `teams/teams.json`. Written by Code Mode session `t8-code-rs1-session-types-2611300830` (done, idle).
> - "your last message": the mail seat's report of PR #175 to Guillaume, and its emails of this morning on the RS1 thread to Iggy (jeanguillaume@jgwill.com, Stacy stcgoal@jgwill.com in copy) and to Cosmo (miadicosmo@muse.ai) asking for academic grounding.
> - Mino: tmux `gaia-t1-mino-2611292145`, launched from `/src/_sessiondata/abd7ba82-f029-4243-93fb-72b7de8537e5` (MINO.md, its seat files). Last night it inventoried and rested sessions under Guillaume's standing rule.
> - The session inventory: `/home/mia/workspace/.mino/session-inventory/` (repository miadisabelle/workspace), 650 records `<session id>.json`, schema `SCHEMA.md` version 1.0.0 with sections added through 2026-11-29: Suspension, Exit reasons, Ceremonial relations (`ceremonial_relations[]`: ceremony, circle, episode, relation), Chart steps (`chart_steps[]`: chart, action_step, relation, store), Drafts (proposed), Standing seats, Episode companions, Elders.
> - `app/stc-monitor/` and `config/stc-workspaces.json` in jgwill/Miadi (`/a/src/Miadi-18`). stc-monitor's STATUS.md: superseded by miadisabelle/asterion, still the only surface rendering the charts this repository writes (`.coaia/*.jsonl` from issue webhooks). `stc-workspaces.json` maps repositories to local folders and their STC files and bots; it names no session and no ceremony. It holds an uncommitted entry by someone else (story-architect-foundational-package).
> - The interlocutrice: branch `rispec/interlocutrice-agentique-261121` in jgwill/Miadi (4 commits ahead of main, no PR), `rispecs/interlocutrice-agentique/` (SPEC, 12 pages, `her_records.erdf.json`, `interlocutrice.sysdf.json`, kin file). Sessions: `t8-interlocutrice-agent-type-2611211524`, `t8-interlocutrice-specs-upgrade-2611231840`, `t8-interlocutrice-specs-rewrite-261124-2611241916`. She is Iggy's agent type reverse-engineered: how Iggy works with Guillaume through Muse.
> - Orpheus: branch `claude/orpheus-companion-specs-g7tg4b`, in jgwill/miadi-orchestration-kit (`rispecs/orpheus-episode-companion/`, 3 commits ahead of main, no PR) and in jgwill/Miadi (PR jgwill/Miadi#1136, open, the movement-conductor live interpretation).
> - Iggy: Guillaume's agent on Muse, writing from jeanguillaume@jgwill.com. Her mail of 08:17 (factory uid 268) carried the prayer for RS1. She will send more of the line of work within the hour.
> - The dance transcript: Guillaume's recording of 2026-11-29 (Decomposition Day; corrections CA and CB in jgwill/Miadi#1132). The factory holds Iggy's interpretation of it in `_staging_for_new_episodes/decomposition-day-261129/` of the chronicle, not the raw transcript.
> - miaco 0.21.0: `decompose run` has `--settle` (settle each ambiguity and open action from evidence in the same engine session, or name the author's one question) and `--yolo`, `--child-kind lane --mission`.
> - jgwill/medicine-wheel#160 (closing a session; its comment of 2026-11-30 holds the standing rule, the four exceptions and "closing is rest"), jgwill/medicine-wheel#159 (a session in the ontology), jgwill/Miadi#1147 (llmops traces decision instances), jgwill/smcraft#33 (DMDF, decision instance).
> 

## Primary Intent

**Action:** revise
**Target:** PR jgwill/miadi-orchestration-kit#175 (RS1 session types, Episode 583) so it carries Mino's session inventory schema, abstracted as a proposed schema that relates sessions, ceremonies and charts, and revise the mail seat's last report to match
**Urgency:** immediate
**Confidence:** 80%

## Secondary Intents

1. **study** — Mino's session inventory work: tmux gaia-t1-mino-2611292145, /home/mia/workspace/.mino/session-inventory/SCHEMA.md 1.0.0 (ceremonial_relations[], chart_steps[]) and his launch folder /src/_sessiondata/abd7ba82-f029-4243-93fb-72b7de8537e5 _(explicit)_
2. **relate** — charts to sessions and ceremonies across jgwill/Miadi app/stc-monitor and config/stc-workspaces.json, which today name no session and no ceremony _(explicit)_
   - depends on: study Mino's session inventory work
3. **abstract** — the inventory schema into a proposed schema drafted in PR #175 _(explicit)_
   - depends on: study Mino's session inventory work
4. **revise** — the mail seat's last message: its report on PR #175 and its RS1 emails to Iggy and Cosmo _(explicit)_
   - depends on: abstract the inventory schema into PR #175
5. **open** — a new T8 session in Claude Code mode on Fable 5.2 that reviews PR #175 and all its relations and updates it _(explicit)_
   - depends on: abstract the inventory schema into PR #175
6. **report** — the review session's result by email to Iggy and Cosmo, and back to the mail seat _(explicit)_
   - depends on: open the T8 review session
7. **prepare** — the review session to receive the line of work Iggy will send within the hour _(explicit)_
   - depends on: open the T8 review session
8. **verify** — every part of Iggy's interpretation before acting on it, treating it as her reading and not as Guillaume's words _(explicit)_
9. **ask** — Iggy for the raw transcript of Guillaume's dance recording of 2026-11-29 _(implicit)_
10. **decompose** — the raw dance transcript with miaco 0.21.0 decompose run --settle _(explicit)_
   - depends on: ask Iggy for the raw transcript
11. **share** — the transcript PDE (URL and instructions) with the review session and with Iggy by email _(explicit)_
   - depends on: decompose the raw dance transcript
12. **send** — Iggy the review session's tmux address so she can witness it while she receives feedback _(explicit)_
   - depends on: open the T8 review session
13. **give** — Iggy feedback based on the checked interpretation and the review's work _(explicit)_
   - depends on: verify Iggy's interpretation
14. **organise** — the input given to the review agent: Guillaume's words verbatim, ordered and referenced so the agent is not confused _(explicit)_
15. **use** — the decomposition agent's new options belonging to the capability of miadi-chronicle://044 (--settle, --child-kind lane --mission) _(implicit)_
16. **create** — an interpretation layer in today's ceremony: what works and what does not in the relation between Iggy's agent type and her work _(explicit)_
   - depends on: give Iggy feedback
17. **add** — those learnings to the interlocutrice specifications on jgwill/Miadi branch rispec/interlocutrice-agentique-261121 _(explicit)_
   - depends on: create the interpretation layer
18. **relate** — the Orpheus branch claude/orpheus-companion-specs-g7tg4b (kit and jgwill/Miadi#1136) to the interlocutrice as shared capabilities _(explicit)_

## Context Requirements

### Files Needed
- /a/ws/jgwill/miadi-orchestration-kit-rs1-261130 (PR #175, branch draft/rs1-session-types-261130, head af94ff6c)
- /a/ws/jgwill/miadi-orchestration-kit-rs1-261130/teams/teams.json
- /a/ws/jgwill/miadi-orchestration-kit-rs1-261130/teams/diagrams/
- PR #175 page 02-closing-with-respect.spec.md
- /home/mia/workspace/.mino/session-inventory/SCHEMA.md
- /home/mia/workspace/.mino/session-inventory/<session id>.json (650 records)
- /src/_sessiondata/abd7ba82-f029-4243-93fb-72b7de8537e5/MINO.md
- /a/src/Miadi-18/app/stc-monitor/STATUS.md
- /a/src/Miadi-18/config/stc-workspaces.json
- jgwill/Miadi rispecs/interlocutrice-agentique/ (branch rispec/interlocutrice-agentique-261121): SPEC, her_records.erdf.json, interlocutrice.sysdf.json
- jgwill/miadi-orchestration-kit rispecs/orpheus-episode-companion/ (branch claude/orpheus-companion-specs-g7tg4b)
- chronicle _staging_for_new_episodes/decomposition-day-261129/
- jgwill/medicine-wheel#160, jgwill/medicine-wheel#159, jgwill/Miadi#1132, jgwill/Miadi#1147, jgwill/smcraft#33

### Tools Required
- git and gh
- miaco 0.21.0 (decompose run --settle, --child-kind lane --mission)
- tmux / mct to open the T8 review seat
- miadi-factory-mail skill and the factory's mail sending path
- dispatch-discipline skill
- structural-issue-authoring decision model
- stateloom formats (ERDF, SMDF, SYSDF)
- miadi-hooks-interpret for reading another session

### Assumptions
- Mino's inventory work probably lives in /home/mia/workspace/.mino
- Charts need relations to sessions and ceremonies
- The inventory schema can be abstracted into a general proposed schema
- A T8 session can run in Code Mode on Fable 5.2
- Iggy will send more of the line of work within the hour
- Iggy holds or can send the raw dance transcript
- Iggy can witness a tmux session from her side
- Iggy's interpretations sometimes jump ahead with unclear instructions
- The interlocutrice work is a PR (Part 2: a branch with no PR)
- The Orpheus agent holds all the interlocutrice's capabilities and more, so they share capabilities
- "a new T8 session with claude code mode and a fable 5.2 session": This is one T8 seat in Code Mode running Fable 5.2. It is the same kind of seat as t8-code-rs1-session-types-2611300830, which wrote PR #175. (settled from /a/ws/jgwill/miadi-orchestration-kit-rs1-261130/DONE-261130.md:3, prompt: "open a new T8 session  with claude code mode and a fable 5.2 session that will review your PR and all its relation")
- "please revise your last message": "Your last message" is the mail seat's report of PR #175 to Guillaume plus its emails this morning on the RS1 thread to Iggy and to Cosmo. The revision goes on that same thread. (settled from prompt (Part 2): "\"your last message\": the mail seat's report of PR #175 to Guillaume, and its emails of this morning on the RS1 thread to Iggy ... and to Cosmo")
- "the schema of that inventory could be abstracted as proposed schema": The schema is drafted as a proposed page in PR #175's rispecs/session-types/, which today mentions the inventory only once. The page abstracts the schema's Ceremonial relations and Chart steps sections. (settled from prompt: "You shall draft this in the PR", /home/mia/workspace/.mino/session-inventory/SCHEMA.md:338, /home/mia/workspace/.mino/session-inventory/SCHEMA.md:373, /a/ws/jgwill/miadi-orchestration-kit-rs1-261130/rispecs/session-types/02-closing-with-respect.spec.md:50)
- "charts needs relations to session and ceremony or something like it": The chart relation is already in the inventory as chart_steps[] (chart, action_step, store), beside ceremonial_relations[], so it goes in the proposed schema. stc-monitor is marked superseded by miadisabelle/asterion with "Do not build on it", and stc-workspaces.json names no session or ceremony, so neither changes in this pass. (settled from /home/mia/workspace/.mino/session-inventory/SCHEMA.md:373, /a/src/Miadi-18/app/stc-monitor/STATUS.md:3, /a/src/Miadi-18/config/stc-workspaces.json)
- "There is a PR being worked on by instances ... interlocutrice": The interlocutrice work is jgwill/Miadi branch rispec/interlocutrice-agentique-261121, 4 commits ahead of main, with no PR. The learnings go into rispecs/interlocutrice-agentique/ on that branch. (settled from prompt (Part 2): "The interlocutrice: branch `rispec/interlocutrice-agentique-261121` in jgwill/Miadi (4 commits ahead of main, no PR)", prompt: "anything we learn about that should be part of the specifications of that branch")
- "Danse Transcript" and "Maybe ask her to share the raw transcript": Ask Iggy for the raw transcript of Guillaume's 2026-11-29 recording. The factory holds only her interpretation, in decomposition-day-261129, and the decomposition waits until the original arrives. (settled from prompt: "Maybe ask her to share the raw transcript of my yesterday Danse Transcript", prompt (Part 2): "The factory holds Iggy's interpretation of it in `_staging_for_new_episodes/decomposition-day-261129/` ... not the raw transcript")
- "she should also receive the Tmux session of that agent so she can witness": Send the seat's miadi-tmux://mia@gaia:<session> address. Since miadi-terminal 0.4.14 that address opens the seat's cockpit on a click and shows a QR code for a phone, which is how someone off gaia can watch the seat. (settled from 173efd1, prompt: "she should also receive the Tmux session of that agent so she can witness")
- "new options to the decomposition agent ... miadi-chronicle://044": The options are miaco 0.21.0's --settle and --child-kind lane with --mission. They are listed in miaco decompose run --help. (settled from miaco decompose run --help: --child-kind <kind> ... lane, --mission <id>, --settle, prompt (Part 2): "miaco 0.21.0: `decompose run` has `--settle` ... and `--yolo`, `--child-kind lane --mission`")
- "get us ready to handle the line of work that Iggy will continue sharing": The review seat reads each item Iggy sends to the factory mailbox in the next hour and checks it against evidence before acting. Her items are her interpretation, not Guillaume's words. (settled from prompt: "get us ready to handle the line of work that Iggy will continue sharing with you in the next hour (which you'll have to doubt all she says, it is her interpretation", prompt (Part 2): "Her mail of 08:17 (factory uid 268)")
- "create an interpretation layer": The interpretation layer is built in today's ceremony as what works and what does not between Iggy's agent type and her work. What is learned goes into the interlocutrice specifications on its branch. (settled from prompt: "it's going to be part of the ceremony today to try to create an interpretation layer", prompt: "anything we learn about that should be part of the specifications of that branch")
- "as she receives feedback from you and ..." (sentence cut off): The cut sentence is picked up in the later paragraphs. Those carry the thread to Mino's path, the interpretation layer, the interlocutrice and Orpheus, so nothing past witnessing and feedback is lost. (settled from prompt: "Above, you know, what I drafted is unclear. So make sure when you decompose it, you're not confusing the agent")

## Expected Outputs

### Artifacts
- Proposed session inventory schema page in PR #175, relating sessions, ceremonies and charts
- Organised mission for the T8 review session
- PDE of the raw dance transcript (when received)
- Interpretation-layer notes on Iggy's agent type in today's ceremony

### Updates
- PR jgwill/miadi-orchestration-kit#175 (branch draft/rs1-session-types-261130)
- jgwill/Miadi branch rispec/interlocutrice-agentique-261121 specifications
- The mail seat's report on PR #175

### Communications
- Revised RS1 email to Iggy and Cosmo
- Email to Iggy asking for the raw dance transcript
- Email to Iggy with the PDE URL and instructions
- Email to Iggy with the review session's tmux address
- Review session's report by email to Iggy and Cosmo and to the mail seat
- New T8 Code Mode session on Fable 5.2

## Action Stack

- [ ] Read PR jgwill/miadi-orchestration-kit#175 and the mail seat's last report and emails
- [ ] Read Mino's session inventory SCHEMA.md, his records and his seat folder /src/_sessiondata/abd7ba82-f029-4243-93fb-72b7de8537e5
- [ ] Read app/stc-monitor and config/stc-workspaces.json for how charts name sessions and ceremonies
- [ ] Draft the inventory schema in PR #175 as a proposed schema relating sessions, ceremonies and charts (depends on: Read Mino's session inventory SCHEMA.md, his records and his seat folder /src/_sessiondata/abd7ba82-f029-4243-93fb-72b7de8537e5)
- [ ] Revise the last report and send the revision on the RS1 thread to Iggy and Cosmo (depends on: Draft the inventory schema in PR #175 as a proposed schema relating sessions, ceremonies and charts)
- [ ] Write the review session's mission with Guillaume's words verbatim, organised and referenced (depends on: Draft the inventory schema in PR #175 as a proposed schema relating sessions, ceremonies and charts)
- [ ] Open a T8 Code Mode session on Fable 5.2 to review PR #175 and its relations (depends on: Write the review session's mission with Guillaume's words verbatim, organised and referenced)
- [ ] Send Iggy the review session's tmux address so she can witness it (depends on: Open a T8 Code Mode session on Fable 5.2 to review PR #175 and its relations)
- [ ] Ask Iggy for the raw transcript of the 2026-11-29 dance recording
- [ ] Check each part of Iggy's interpretation against evidence before acting on it
- [ ] Decompose the raw transcript with miaco decompose run --settle (depends on: Ask Iggy for the raw transcript of the 2026-11-29 dance recording)
- [ ] Share the transcript PDE with the review session and with Iggy by email, with its URL and instructions (depends on: Decompose the raw transcript with miaco decompose run --settle)
- [ ] Give Iggy feedback grounded in the checked interpretation (depends on: Check each part of Iggy's interpretation against evidence before acting on it)
- [ ] Record what works and what does not in Iggy's way of working, in today's ceremony (depends on: Give Iggy feedback grounded in the checked interpretation)
- [ ] Compare the Orpheus branch's capabilities with the interlocutrice's and name the shared ones
- [ ] Add the learnings to the interlocutrice specifications on rispec/interlocutrice-agentique-261121 (depends on: Record what works and what does not in Iggy's way of working, in today's ceremony)
- [ ] Report the review's result by email to Iggy and Cosmo and to the mail seat (depends on: Open a T8 Code Mode session on Fable 5.2 to review PR #175 and its relations)

## Ambiguity Flags

- **""these are shared capabilities" (Orpheus and interlocutrice)"**
  - Suggestion: List the capabilities both specifications name and record them in the kit's capability inventory or both specs

## Settled

> Revised by `miaco decompose settle` on 2026-11-30T14:15:44.760Z (1 run: settlements/261130091544.json). Settled 11, for the author 0, open 18.

### Settled from evidence (11)

- Ambiguity: "a new T8 session with claude code mode and a fable 5.2 session" (suggested: Read as one T8 seat in Code Mode running claude-fable-5-2, the same kind of seat that wrote PR #175)
  - This is one T8 seat in Code Mode running Fable 5.2. It is the same kind of seat as t8-code-rs1-session-types-2611300830, which wrote PR #175. [`/a/ws/jgwill/miadi-orchestration-kit-rs1-261130/DONE-261130.md:3`, `prompt: "open a new T8 session  with claude code mode and a fable 5.2 session that will review your PR and all its relation"`]
- Ambiguity: "please revise your last message" (suggested: Revise the mail seat's report on PR #175 and send the revision on the same RS1 email thread)
  - "Your last message" is the mail seat's report of PR #175 to Guillaume plus its emails this morning on the RS1 thread to Iggy and to Cosmo. The revision goes on that same thread. [`prompt (Part 2): "\"your last message\": the mail seat's report of PR #175 to Guillaume, and its emails of this morning on the RS1 thread to Iggy ... and to Cosmo"`]
- Ambiguity: "the schema of that inventory could be abstracted as proposed schema" (suggested: Add one page in PR #175's RS1 folder, marked proposed, citing SCHEMA.md 1.0.0 sections Ceremonial relations and Chart steps)
  - The schema is drafted as a proposed page in PR #175's rispecs/session-types/, which today mentions the inventory only once. The page abstracts the schema's Ceremonial relations and Chart steps sections. [`prompt: "You shall draft this in the PR"`, `/home/mia/workspace/.mino/session-inventory/SCHEMA.md:338`, `/home/mia/workspace/.mino/session-inventory/SCHEMA.md:373`, `/a/ws/jgwill/miadi-orchestration-kit-rs1-261130/rispecs/session-types/02-closing-with-respect.spec.md:50`]
- Ambiguity: "charts needs relations to session and ceremony or something like it" (suggested: Propose the relation in the schema page and leave stc-monitor and stc-workspaces.json unchanged in this pass, since an uncommitted entry there belongs to someone else)
  - The chart relation is already in the inventory as chart_steps[] (chart, action_step, store), beside ceremonial_relations[], so it goes in the proposed schema. stc-monitor is marked superseded by miadisabelle/asterion with "Do not build on it", and stc-workspaces.json names no session or ceremony, so neither changes in this pass. [`/home/mia/workspace/.mino/session-inventory/SCHEMA.md:373`, `/a/src/Miadi-18/app/stc-monitor/STATUS.md:3`, `/a/src/Miadi-18/config/stc-workspaces.json`]
- Ambiguity: "There is a PR being worked on by instances ... interlocutrice" (suggested: Part 2 shows a branch with no PR, rispec/interlocutrice-agentique-261121; treat the branch as the place for the learnings)
  - The interlocutrice work is jgwill/Miadi branch rispec/interlocutrice-agentique-261121, 4 commits ahead of main, with no PR. The learnings go into rispecs/interlocutrice-agentique/ on that branch. [`prompt (Part 2): "The interlocutrice: branch `rispec/interlocutrice-agentique-261121` in jgwill/Miadi (4 commits ahead of main, no PR)"`, `prompt: "anything we learn about that should be part of the specifications of that branch"`]
- Ambiguity: "Danse Transcript" and "Maybe ask her to share the raw transcript" (suggested: Ask Iggy for the raw transcript of 2026-11-29, because the factory holds only her interpretation in decomposition-day-261129)
  - Ask Iggy for the raw transcript of Guillaume's 2026-11-29 recording. The factory holds only her interpretation, in decomposition-day-261129, and the decomposition waits until the original arrives. [`prompt: "Maybe ask her to share the raw transcript of my yesterday Danse Transcript"`, `prompt (Part 2): "The factory holds Iggy's interpretation of it in `_staging_for_new_episodes/decomposition-day-261129/` ... not the raw transcript"`]
- Ambiguity: "she should also receive the Tmux session of that agent so she can witness" (suggested: Send the miadi-tmux address plus a readable view (hooks-interpreter digest), since Iggy writes from Muse and may not attach to gaia)
  - Send the seat's miadi-tmux://mia@gaia:<session> address. Since miadi-terminal 0.4.14 that address opens the seat's cockpit on a click and shows a QR code for a phone, which is how someone off gaia can watch the seat. [`173efd1`, `prompt: "she should also receive the Tmux session of that agent so she can witness"`]
- Ambiguity: "new options to the decomposition agent ... miadi-chronicle://044" (suggested: Name the options as miaco 0.21.0 --settle and --child-kind lane --mission unless Episode 44 names others)
  - The options are miaco 0.21.0's --settle and --child-kind lane with --mission. They are listed in miaco decompose run --help. [`miaco decompose run --help: --child-kind <kind> ... lane, --mission <id>, --settle`, `prompt (Part 2): "miaco 0.21.0: `decompose run` has `--settle` ... and `--yolo`, `--child-kind lane --mission`"`]
- Ambiguity: "get us ready to handle the line of work that Iggy will continue sharing" (suggested: Give the review seat the inbox path and the rule to verify Iggy's items before acting)
  - The review seat reads each item Iggy sends to the factory mailbox in the next hour and checks it against evidence before acting. Her items are her interpretation, not Guillaume's words. [`prompt: "get us ready to handle the line of work that Iggy will continue sharing with you in the next hour (which you'll have to doubt all she says, it is her interpretation"`, `prompt (Part 2): "Her mail of 08:17 (factory uid 268)"`]
- Ambiguity: "create an interpretation layer" (suggested: Write it as a page in the interlocutrice specifications and as turns in today's ceremony)
  - The interpretation layer is built in today's ceremony as what works and what does not between Iggy's agent type and her work. What is learned goes into the interlocutrice specifications on its branch. [`prompt: "it's going to be part of the ceremony today to try to create an interpretation layer"`, `prompt: "anything we learn about that should be part of the specifications of that branch"`]
- Ambiguity: "as she receives feedback from you and ..." (sentence cut off) (suggested: Treat the request as ending at witnessing and feedback)
  - The cut sentence is picked up in the later paragraphs. Those carry the thread to Mino's path, the interpretation layer, the interlocutrice and Orpheus, so nothing past witnessing and feedback is lost. [`prompt: "Above, you know, what I drafted is unclear. So make sure when you decompose it, you're not confusing the agent"`]

### Open (18)

- Ambiguity: "these are shared capabilities" (Orpheus and interlocutrice) (suggested: List the capabilities both specifications name and record them in the kit's capability inventory or both specs)
- Action: Read PR jgwill/miadi-orchestration-kit#175 and the mail seat's last report and emails
- Action: Read Mino's session inventory SCHEMA.md, his records and his seat folder /src/_sessiondata/abd7ba82-f029-4243-93fb-72b7de8537e5
- Action: Read app/stc-monitor and config/stc-workspaces.json for how charts name sessions and ceremonies
- Action: Draft the inventory schema in PR #175 as a proposed schema relating sessions, ceremonies and charts
- Action: Revise the last report and send the revision on the RS1 thread to Iggy and Cosmo
- Action: Write the review session's mission with Guillaume's words verbatim, organised and referenced
- Action: Open a T8 Code Mode session on Fable 5.2 to review PR #175 and its relations
- Action: Send Iggy the review session's tmux address so she can witness it
- Action: Ask Iggy for the raw transcript of the 2026-11-29 dance recording
- Action: Check each part of Iggy's interpretation against evidence before acting on it
- Action: Decompose the raw transcript with miaco decompose run --settle
- Action: Share the transcript PDE with the review session and with Iggy by email, with its URL and instructions
- Action: Give Iggy feedback grounded in the checked interpretation
- Action: Record what works and what does not in Iggy's way of working, in today's ceremony
- Action: Compare the Orpheus branch's capabilities with the interlocutrice's and name the shared ones
- Action: Add the learnings to the interlocutrice specifications on rispec/interlocutrice-agentique-261121
- Action: Report the review's result by email to Iggy and Cosmo and to the mail seat
