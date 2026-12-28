# The film of the day: what changed for a person, in two minutes, or no film

> System: [`film-of-the-day.sysdf.json`](./film-of-the-day.sysdf.json) · Capability: `miadi-capability://jgwill/miadi-orchestration-kit/skill/film-of-the-day`, stage specified
> Drawings: data [`film-of-the-day.erdf.json`](./film-of-the-day.erdf.json) · machine [`one-film.smdf.json`](./one-film.smdf.json) · decision [`film-today.dmdf.json`](./film-today.dmdf.json) · scenario [`a-day-ends-with-a-film.sqdf.json`](./a-day-ends-with-a-film.sqdf.json)
> HTML mockup: the first page, `film-of-the-day/261224/heard.html` in Episode 587 (miadi-chronicle://587), private to that episode
> Kin: [`film-of-the-day.kin.md`](./film-of-the-day.kin.md) · Export: [`03-export.md`](./03-export.md) · Status: [`STATUS.md`](./STATUS.md) · Issue: jgwill/miadi-orchestration-kit#314
> RISE 2.5.1 [S1]. **Draft of 2026-12-24, written before any person had watched the first film.** Nothing here starts by itself.

At the end of a day a companion reads what was made, looks for the one question that holds it, and decides whether there is a film. When there is one, it makes 60 to 120 seconds and a page beside it, keeps both private, and tells the person once. When there is none, it knows why.

`[S…]` and `[OB…]` point into [`06-source-ledger.md`](./06-source-ledger.md).

## Desired outcome

A person comes back in the evening or the next morning, touches one card, and sees and hears in two minutes what changed for them that day. From the page they open any of it. They say what the film was worth, and the next evening's decision has learned from it.

## Current reality (2026-12-28)

- Three films exist in Episode 587 (miadi-chronicle://587), each asked by a person. The first and its page were made by hand [OB1] to [OB9]. The scripts of the third, of a week, became the command of the skill `film-of-the-day`.
- The decision model is valid. It was tried on twelve past days, corrected, and tried again [OB10] [OB11]. No person has ruled on an answer.
- A command lists what was merged. No companion starts a film.

## What a companion does at the end of a day

The states are in [`one-film.smdf.json`](./one-film.smdf.json).

| | step | what is true after it |
|---|---|---|
| 1 | **Read the day.** Code lists what was merged since the last film, or in the last 24 hours, and which of it is live. | Under three changes, the evening ends here and no engine is asked. |
| 2 | **Propose a story.** The companion writes one question in a person's words, then five to eight lines. Each line is one thing that changed for a person, with its reference. When it finds no question it writes `none`. | The story exists before anything is made. |
| 3 | **Decide.** `film-today` reads the record and the story. | One of six answers, below. |
| 4 | **Say the words.** One voice for each scene, one sentence for each thing, each sentence checked against the change it names. | The length of the film is known. |
| 5 | **Write the music** on the length of the voices. A scene is a whole number of bars. | One timetable exists. Everything after it reads that timetable and nothing else. |
| 6 | **Choose the pictures.** A real page with invented names, or a drawing made from the records. Someone looks at each. | Nothing private is in a picture, and nothing unbuilt is shown as built. |
| 7 | **Draw and join**, scene by scene. | A correction costs one scene. |
| 8 | **Check**: the length, the voice over the music, every scene from the finished file, the page on a phone as a card serves it, a second reader for the page. | Nobody has been told yet. |
| 9 | **Tell the person once**: that there is a film, how long it is, where to touch. | It waits for them. They are not reminded. |
| 10 | **Write what they said** beside the decision. | The next evening can be calibrated. |

A film is not begun when the companion's account has little left of its usage window. At the end of the evening that made the first film, that window was at 83 percent, with other sessions in it [OB12]. A person who writes to their companion comes before a film.

## What it reads

| it reads | for what |
|---|---|
| the merged pull requests of the repositories the episode names: number, title, first lines, hour | what was made |
| the progress files of the day's missions | what is live and since when, and what is left open |
| the pictures those missions took in their trials | what can be shown |
| the stories of the last seven films | what was told already |

It does not open a recording, its words, a companion's conversation, a ceremony or a circle, for the story or for the decision. The one thing it takes from a conversation is what the person said about today's film: yes, not today, or nothing.

## What makes a day worth a film, and what makes it not

A day is worth a film when three things hold together:

- a person can open, see, hear or do at least three things that they could not before,
- one question, in words that person would use, holds most of them,
- they can be shown without anything private.

| on a day when | the answer | what the person finds |
|---|---|---|
| the three hold, and the last films did not tell it | `film` | a film and its page |
| a person gains several things that no one question holds | `page_alone` | the same doors on a page, without a film |
| the story says more than the record | `story_again` | nothing yet: the companion writes it again |
| the day holds a loss, a conflict, a leak, or lost work someone still waits for | `ask_first` | one question, and no film until it is answered |
| this day has its film | `already_made` | the film that exists |
| otherwise: a quiet day, repairs inside the machine, versions, texts for agents, a day already told, or a person who said not today | `nothing` | nothing. The reason is kept, and said when asked |

A person who asks for a film gets one when the story holds and can be shown. When it does not hold they get the page.

**The number of changes says nothing by itself.** December 24 had 29 changes in the record and December 22 had 18. The model gave a film to both once each had a story. Read without a story, neither had one [OB10] [OB11].

## The decision

[`film-today.dmdf.json`](./film-today.dmdf.json), version 0.2.1. Six questions go to the engine in one request, a table of twelve rules decides, and a person rules after watching.

| question | reads | asks |
|---|---|---|
| `person_sees` | the record | are there three things a person can now open, see, hear or do? |
| `story_holds` | the story | does it name one question a person would ask, and do its lines answer it? |
| `story_true` | the story, the record | does each line say what a change says, and nothing more? |
| `can_be_shown` | the story | can most lines be shown without private words or a real person? |
| `already_told` | the story, the last films | was most of it told? |
| `out_of_place` | the record | does the day hold something a film should not sit beside? |

The first version asked whether one question holds the whole record. On twelve days it never answered `film`, and it gave 0.19 to the day whose film had just been made. A record holds every change and a story holds a few, so the model now reads the story the companion proposes [OB10].

The bars (0.7 for yes, 0.3 for no, 0.5 to ask first) are starting lines. On December 14 a story held at 0.76 and the day got nothing, because `person_sees` was 0.69 [OB11]. Whether that is right is a person's ruling. Twenty rulings are needed before a bar moves.

When the engine does not answer, no film is made, and the companion says that the question was not answered.

## Who does what

| who | does | does not |
|---|---|---|
| **the companion** (`mia-episode-companion`) | reads the day, writes the story and the words, runs the decision, tells the person, writes the ruling down | draw or store |
| **the film plugin** (`miadi-film`) | holds the film's folder and record, the timetable, the drawing, the joining, the check and the page | decide that there is a film |
| **Orpheus** (`orpheus-companion`) | gives its music tool: it renders the score and hears it back. The first film used the tool, not a conversation | write in a person's session with Orpheus, or lend a piece made with a person |
| **the voice** (`miadi-voice`) | says the sentences with the companion's voice, and records each | write them |
| **the media storage** | keeps the version that was checked, private, at one address for a person signed in [S6] | keep a version nobody checked |
| **the person** | watches, says what it was worth, asks for a change, sends it to someone if they wish | approve each step |

## What never enters a film

- A word, a sound or a picture from a recording, a companion's conversation, a ceremony or a circle.
- A real person's face, voice or likeness. A name appears where the work is that person's, and otherwise the film says "a person".
- An email address, a host's address, a token, or a code to scan that opens something real.
- Something unbuilt shown as built. What is open is said as open, in a scene of its own.
- A picture or a video that was paid for and generated.

## The page beside it

One HTML file that loads nothing. It plays the film, by the same drawing and the same sound, and stays readable without playing. Each scene has a part: what it changes for a person, something to touch, where to open the thing, and the change it came from. A picture of a screen says that it is a picture. While the film plays on a phone it stays above the text.

It takes four rules from the Film Companion [S7] and does not build its format: the film is the authority on time, what was said then is kept apart from what is true now, nothing moves before the reader touches it, and one film is named by its digest.

## Creative Advancement Scenarios

### A full day

- **User Intent**: a person wants to know what changed for them while they were elsewhere.
- **Current Reality**: 29 changes were merged. The companion's story holds seven of them under one question.
- **Natural Progression Steps**: the day is read, the story is written, `film-today` answers `film`, the words are said, the music is written on them, the scenes are drawn, the film is checked, and a card is in the conversation.
- **Achieved Outcome**: the person watches 1 minute 55 seconds, opens two of the things, and says it was worth it.
- **Supporting Features**: one timetable, the page, the ruling.

### A day of repairs

- **User Intent**: the same person comes back after a day spent on tests and versions.
- **Current Reality**: eight changes were merged. The companion found no question a person would ask, and wrote `none`.
- **Natural Progression Steps**: `film-today` answers `nothing`. The reason is kept.
- **Achieved Outcome**: the person finds no film and no message about it. When they ask, they read one sentence: the day's work was inside the machine.
- **Supporting Features**: the ledger of the decision.

### An evening when something was lost

- **User Intent**: a person is waiting for a recording that did not arrive.
- **Current Reality**: the day also holds several good things to show.
- **Natural Progression Steps**: `film-today` answers `ask_first`. The companion speaks first of what was lost, then asks whether they would like a film.
- **Achieved Outcome**: they answer not today, and nothing is made. The day can be told in the next film.
- **Supporting Features**: the record starts where the last film ended.

## Held decisions

| | what is held | what I propose |
|---|---|---|
| H1 | whether a companion makes a film by itself, or proposes it in one sentence and waits | propose first, until ten films were ruled worth it |
| H2 | when it arrives: in the evening, or in the morning | the morning. The drawing takes half an hour, and the evening's account is often used |
| H3 | where the folder is: `film/<yymmdd>-<name>/` as every film of an episode [S3], or `film-of-the-day/<yymmdd>/` as the first one | the first, once that workspace is in service |
| H4 | the language, when a person's day is in two | the language they speak with their companion that day |
| H5 | which episode holds a day that touched several | the one whose companion makes it |

## Open questions on music

They are kept as questions. This text settles none of them.

- Q1. How is Orpheus set up when the kit is installed on a host, and how in the factory?
- Q2. What do the music packages lack for a film's score? The first film needed a score fitted to measured voices, and that was written by hand.
- Q3. Does Orpheus take part under its own name in a film's music, or does the film only use its tool?

## Acceptance

- AC1. The same hours give the same record, twice.
- AC2. A story with a line the record does not hold is sent back, and no voice is said from it.
- AC3. Each scene of a film leads to a change that is live, or is said to be open.
- AC4. A search of the film's folder finds no address, no token and no word of a recording, and someone looked at every picture.
- AC5. The page plays the film from a card, on a real phone.
- AC6. A correction to one scene draws one scene.
- AC7. Each film, and each evening without one, has a line in the ledger. Each ruling names the line it answers.
