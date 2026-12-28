# `miadi-companion`: one common part, and each companion is itself

> Proposed on 2026-12-28 from Guillaume's intention of that day. Nothing here is built, and nothing moves before Guillaume has seen the drawing, `one-common-part.html`. Issue jgwill/miadi-orchestration-kit#394.

## 1. What will exist

A plugin of this kit, `miadi-companion`, holds what every companion shares: the page on the phone, the listening, the records, the decision models, the hooks of a seat, the editor of replies, letters to agents, agreements and sharing, on the go, and a short film of what got done. A companion's own plugin holds who it is and what it knows, and stands on that one.

## 2. What is true today

Measured on 2026-12-28 at `b1855cb`.

| part | where | files |
|---|---|---|
| listener, wake, records | `claude/mia-episode-companion/scripts` | 41 |
| phone page and its service | `claude/mia-episode-companion/phone-capture` | 59 |
| decision models | `claude/mia-episode-companion/decisions` | 15 |
| hooks of a seat | `claude/mia-episode-companion/hooks` | 7 |
| editor, letter reader | `claude/mia-episode-companion/agents` | 2 |
| film of the day | `claude/miadi-film/scripts/film-of-the-day` | 14 |

Orpheus reaches the scripts, the agents, the decisions and three hooks through links into Mia's folder. What differs between two companions is one entry each in `scripts/companions.mjs`.

## 3. What goes where

| in `miadi-companion` | with the companion | elsewhere |
|---|---|---|
| `scripts`, `phone-capture`, `decisions`, `hooks`, `agents` | Mia: her skill, her mail (`mia-correspondence`), the end of a phase (`mia-phase-schedule`), her commands | the editing room and the timelines stay in `miadi-film` |
| the skill `letter-to-an-agent` | Orpheus: its skill, `music/`, its command, the part of `shared-creation` that only it has | conversations, recordings and replies stay in the episodes |
| the skill and the scripts of `film-of-the-day` | a next companion: who it is, what it knows, one entry in `companions.mjs` | |

## 4. How a companion stands on it

- Its `plugin.json` says `"dependencies": ["miadi-companion"]`. Each launcher gives both folders with `--plugin-dir`.
- The shared agents and skills are then named `miadi-companion:<name>`. Claude Code documents no alias for an agent that changes plugin, so the skills that call `mia-episode-companion:developmental-editor` change in the same step.
- The hooks of a seat are the common plugin's. They run once in each seat and ask `companions.mjs` whom they run for.

*Tried on 2026-12-28 with Claude Code 2.1.358 and small test plugins:* the shared agent and skill were there for both companions, the shared `SessionStart` hook ran once in each and read whom it ran for, and a companion without the common plugin did not load, with the reason `dependency-unsatisfied`. *Not tried:* the hooks at the end of a turn and inside one, an installed copy, and an account other than mia.

## 5. The steps

| | what | done when |
|---|---|---|
| A1 | The common part gets its own folder, with links left at the old places | both companions answer from it, and the whole suite passes |
| A2 | The hooks run from it, one copy | a seat of each companion restarts and still hears its person |
| A3 | The short film joins it | Orpheus has made one |
| A4 | jgwill/Miadi, tide, the launchers and `teams/launches.json` name the new place | nothing uses the old links, and they are removed |

The work of jgwill/miadi-orchestration-kit#390 changes `phone-capture`, so it goes in before A1.

## 6. What does not change for a person

The page and its address, the voices, the conversations, and who can read them. The service of the phone page restarts when nobody is recording, as today.

## 7. Open

- **Q1.** Is there a film companion with a name and a voice of its own? Films are drawn in the common part, for every companion. A film companion can be the next one above it, once a person wants to talk with it about a film. Guillaume answers.
