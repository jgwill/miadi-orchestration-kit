# The Miadi Companion: one companion, opened on a work

> Specified on 2026-12-28 from Guillaume's words of that day. Drawing: [`the-miadi-companion.html`](./the-miadi-companion.html). Issue: jgwill/miadi-orchestration-kit#394.
> Step B1 has a command, specified in [`directions.spec.md`](./directions.spec.md). Steps B2 to B6 are not built.

## 1. What will exist

A person opens the Miadi Companion on a work, at any stage: a film, its book, its music, or something that is being built. It helps them create, review, revise and talk about that work. It has a name and a voice of its own, and it brings in Mia, Orpheus or another companion when that helps.

The pages a person has with Mia and with Orpheus stay as they are.

## 2. What is true today

- A person talks with Mia on one page and with Orpheus on another. They watch a film on its page, and read its book on a fourth.
- What they asked for a film is kept in none of the four. To know what was asked and what was done, they have to remember.
- A film has a record, `film/<name>/film.json` (schema `miadi.film.v1`), with its versions and the files made for them.
- "Miadi Companion" is already the name of this kit's Twine format ([`../film-companion-toolchain/`](../film-companion-toolchain/)). One name serves both: the format is how the companion is present inside a book.

## 3. The steps

| | what | done when |
|---|---|---|
| **B1** | The record of a work: what it is made of, its versions, and each direction with where it stands | "what was asked for this film, and what was done?" is answered from it |
| **B2** | A direction given from the film or from the book, spoken or written at a moment, then shown as text and as a drawing. The person's touch agrees to it. How a moment and a page are named, and how a person speaks from there: [`../story-graph/SPEC.md`](../story-graph/SPEC.md) | a person has given one from their phone and seen what it became |
| **B3** | The companion opens on a work, with its own view of the work and its own voice, which the person chooses by ear. What all the companions share moves to its own place (section 4) | a person opens it from the film, and it knows what is still open there |
| **B4** | Another companion joins | Orpheus answers about a film's music in that conversation, under its own name |
| **B5** | What else changes when one part changes | a longer scene names the captions, the bars of music and the pages of the book that have to follow |
| **B6** | Iggy, and the memory | Iggy reads a direction and answers it, and a person asks what was said about a work in the ceremonies they may read |

B1 changes nothing that a person uses today, so it comes first. Its command writes and reads the directions of a film. A direction about the book is kept in the film's record, as the part `book`. The versions of the book are not in that record yet.

## 4. Inside B3: the common part

A plugin of this kit, `miadi-companion`, holds what every companion shares. A companion's own plugin holds who it is and what it knows, and stands on that one.

Measured on 2026-12-28 at `b1855cb`:

| part | where it is today | files | where it goes |
|---|---|---|---|
| listener, wake, records | `claude/mia-episode-companion/scripts` | 41 | `miadi-companion` |
| phone page and its service | `claude/mia-episode-companion/phone-capture` | 59 | `miadi-companion` |
| decision models | `claude/mia-episode-companion/decisions` | 15 | `miadi-companion` |
| hooks of a seat | `claude/mia-episode-companion/hooks` | 7 | `miadi-companion` |
| editor, letter reader | `claude/mia-episode-companion/agents` | 2 | `miadi-companion`, with the skill `letter-to-an-agent` |
| film of the day | `claude/miadi-film/scripts/film-of-the-day` | 14 | `miadi-companion`, with its skill. The editing room and the timelines stay in `miadi-film` |

Mia keeps her skill, her mail, the end of a phase and her commands. Orpheus keeps its skill, `music/`, its command and its part of `shared-creation`. Orpheus reaches the shared folders today through links into Mia's, and what differs between two companions is one entry each in `scripts/companions.mjs`.

A companion's `plugin.json` says `"dependencies": ["miadi-companion"]`, and each launcher gives both folders with `--plugin-dir`. The shared agents and skills are then named `miadi-companion:<name>`. Claude Code documents no alias for an agent that changes plugin, so the skills that call `mia-episode-companion:developmental-editor` change in the same step.

*Tried on 2026-12-28 with Claude Code 2.1.358 and small test plugins:* the shared agent and skill were there for both companions, the shared `SessionStart` hook ran once in each and read whom it ran for, and a companion without the common plugin did not load, with the reason `dependency-unsatisfied`. *Not tried:* the hooks at the end of a turn and inside one, an installed copy, and an account other than mia.

| | the move, in four parts | done when |
|---|---|---|
| A1 | The common part gets its own folder, with links left at the old places | both companions answer from it, and the whole suite passes |
| A2 | The hooks run from it, one copy that asks `companions.mjs` whom it runs for | a seat of each companion restarts and still hears its person |
| A3 | The short film joins it | Orpheus has made one |
| A4 | jgwill/Miadi, tide, the launchers and `teams/launches.json` name the new place | nothing uses the old links, and they are removed |

The work of jgwill/miadi-orchestration-kit#390 changes `phone-capture`, so it goes in before A1.

## 5. What does not change for a person

The pages with Mia and with Orpheus, their address, their voices, the conversations, and who can read them. The service of the phone page restarts when nobody is recording, as today.

## 6. Answered

- **Q1.** Is there a film companion with a name and a voice of its own? Yes, and it is not for films alone: the Miadi Companion is the one with a name and a voice of its own.
