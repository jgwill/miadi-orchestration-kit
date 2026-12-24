# A letter to an agent

**Data:** `letter.erdf.json`. **Decision:** `../../decisions/letter-leaves.dmdf.json` (codename Weaverbird). **Built in:** `scripts/letter.mjs`, `agents/letter-reader.md`, `skills/letter-to-an-agent/`. **Issue:** jgwill/miadi-orchestration-kit#293. **Asked by** Guillaume on 2026-12-24 (Episode 587, miadi-chronicle://587, take 261224095915). **Version:** 1.0, 2026-12-24.

## Desired outcome

An agent, or a person, who was not in the conversation receives a letter and can say what is asked, by whom, what is optional, what to send back, and what nobody has settled yet. What the letter lacks is seen before it leaves, with its cause.

## Current reality, on 2026-12-24

- Mia's answer to the person is read once by the `developmental-editor`, then checked by `reply-check`. Both know a reader who shares the context.
- A message to someone else had one described turn, `skills/mia-correspondence`, with the same editor.
- A complex mail left that day for two readers. It asked for files before the permission to share them, and did not say who gives that permission.

What the reader lacked was found by the reader. With the structure, the writer finds it while making the letter.

## The parts

1. **The structure**, a JSON file. The drawing says what it is made of: parties, intentions, goals and smaller goals, things and their properties, sources, claims, asks, choices with their options, dates, terms, and what is missing.
2. **The text**, which a person reads without opening the structure. It holds the id of every ask, choice, option, claim, date and missing thing.
3. **The check by code** reads its rules from the drawing: required fields, values allowed, ids that resolve. It adds what a drawing cannot say, and compares the text with the structure.
4. **One reading** by the agent `letter-reader`, with twelve criteria. It returns directions on ids and spans, never replacement prose.
5. **The decision** `letter-leaves`: send, revise or hold, and which cause explains what is missing.
6. **The answer**, read by id: which asks and choices it names, and which it leaves.

## Rules

- R1. Each ask, choice, option, claim, date and missing thing has an id. An answer names it, so a missing answer is seen.
- R2. Each ask says who asks. When it is not the writer, it names the place where they said it.
- R3. A source names a place. The letter never carries the words a person said in a conversation, and the check compares it with the transcription, on the host.
- R4. What is missing has a cause. `form`: it is known, and the letter left it out, placed it late or said it unclearly. `subject`: nobody has settled it, and the letter names who can.
- R5. A form that lacks the same thing in two letters is repaired here: the drawing, the criteria or the skill.
- R6. The structure informs and commands nothing. The one who receives it keeps their own judgment.
- R7. No part of the structure names a means of delivery. The means, the date and the message's id are kept beside the letter.
- R8. `send` says that the letter is complete. To someone outside, it leaves on the yes of the person it speaks for, and no run of the model stands for that yes.
- R9. A permission says who will see what is given, how long it stays, and whether it can be taken back.

## Decisions

### D1. The drawing serves the check by code, and is not given to the reader

Guillaume asked whether the subagent should read the entity relationship diagram, and was not sure of it. Trial of 2026-12-24, on copies of the example with defects put in on purpose, read by the agent on Sonnet 5.6:

| | without the drawing | with it, in short form | with it, whole |
|---|---|---|---|
| defects of sense, 2 letters, 4 readings each | 41 of 48 | 42 of 48 | 42 of 48 |
| parts left out, 1 letter, 5 readings | 20 of 30 | 18 of 30 | not tried |

The structure in front of the reader already shows its own shape. What the drawing adds, completeness, is found by code each time and at no cost.

### D2. The JSON is for the receiving agent's work, not for its understanding

Twelve fresh readers (Sonnet 5.6), three for each form, received one form of the same letter and nothing else. The engine read which of 30 facts each answer states:

| form | words | facts stated, mean |
|---|---|---|
| the mail as sent | 519 | 22.0 |
| the mail rewritten with care, with no structure | 703 | 22.3 |
| the letter's text | 977 | 27.3 |
| the text and its JSON | 977 and 1,396 | 25.0 |

- The text made from a structure does better than the mail, and rewriting alone does not explain it.
- The JSON adds nothing to what is understood. Two of the three who had it saw that the text and the structure disagreed on who can open the files, which nobody else could see. It also lets the receiver answer by id with a program.
- The text is nearly twice as long as the mail.
- Limits: one letter, one model, three readers for each form. The key was written by the session that designed the structure, before it, and split into single facts after the answers were in. The engine misread a few facts, in both directions.
- What all six readers of the structured forms still lacked became R9.

### D3. A doubt that only the engine holds does not keep a letter

`letter-leaves` asks four questions. None of three wordings of the one on unexplained words told a real letter from two copies of it with explanations removed. So a doubt of the engine asks for one more revision, and after the last one allowed the letter can leave, with the doubt told to the person. What the code or the reader names is always repaired first. The bars are starting lines, and the person's rulings move them.

### D4. The letter does not travel in `@miadi/companion-message`

That envelope (0.3.0, jgwill/Miadi) carries what a person sends to a companion, and requires a recorded take. A letter between agents has none.

## What applies from earlier work on choices and passages

- **Episode 577** (miadi-chronicle://577) offers an author three variations for each of five subjects, in a Twine book. Each variation says what it is, the choice it asks, where it lands, whether that was read or is pending, and what is missing. `Option` keeps this: `statement`, `leads_to`, `needs`, `state`, `missing`. The rule that nothing is offered as existing when it does not is the `state` of a claim and of an option.
- **Episode 44** (miadi-chronicle://44), chapter 3, says of a decomposition that nothing records whether anyone accepted the acts it proposes. A request is complete once the other takes it up. The ids and `letter.mjs answers` record that part.
- **Twine passages** (skill `miadi-chronicle-to-twine`) hold a story whose reader moves through links. A letter is read once, whole, and its choices are answered by writing back. A choice whose option opens a further choice would need passages, and no letter has had one yet.

## Not built

- A means of delivery other than mail and a file handed over.
- The receiving side: an agent that reads the JSON and prepares its answer by id.
- A reading of the drawing itself for a letter whose parts the drawing does not have. Such a letter changes the drawing first.
