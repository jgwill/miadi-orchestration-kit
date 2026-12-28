# The film of the day — kin

> Speaks for [`SPEC.md`](./SPEC.md). Written 2026-12-24 with the folder's first text.

## Who I am, where I come from

The specification of a short private film that a companion makes at the end of a day, and of the days that have none. It comes from jgwill/miadi-orchestration-kit#314, and from one film made by hand in Episode 587 (miadi-chronicle://587), which Guillaume asked for.

## My relatives

| Relative | How we are related | Where it lives | What it asks of us |
|---|---|---|---|
| The first film of the day | came from | `film-of-the-day/261224/` in Episode 587 (miadi-chronicle://587) | It is private to its episode. We name it, and copy no picture, sentence or sound of it here |
| `miadi-film` | we rely on | `claude/miadi-film/`, jgwill/miadi-orchestration-kit#153 | A film is stored once it was checked, by its digest. We add no second way to store |
| A film's workspace | we rely on | jgwill/miadi-orchestration-kit#255 | One folder and one record for each film, `film.json`. When it is in service our folder follows it (H3) |
| `orpheus-companion` | we rely on | `claude/orpheus-companion/music/music.mjs`, jgwill/miadi-orchestration-kit#301 | We use its tool. A person's session with Orpheus, and a piece made with a person, stay out of a film |
| `mia-episode-companion` | we rely on | `claude/mia-episode-companion/` | A person who writes comes before a film. The card is hers to send, and a film adds no second message |
| The Film Companion | walks beside | `rise://jgwill/Miadi/rispecs/film-companion/SPEC.md`, jgwill/Miadi#1309, and [`../film-companion-toolchain/`](../film-companion-toolchain/) | Our page takes four of its rules and is not one. When its format is built, a film of the day can have one like any other film |
| The media storage | we rely on | jgwill/Miadi#1218 | Private always for a film of the day. A link for someone without an account is made by a person |
| The decision models | we rely on | `rise://jgwill/smcraft/rispecs/85-dmdf-decision-model.spec.md`, `skills/decision-models/` | One line for each run, and a ruling that names it. A bar moves on a person's rulings only |
| Miadi's visual signature | we rely on | jgwill/Miadi `skills/miadi-ui-signature/` | The page follows it, and a second reader looks at it before a person does |
| The RISE framework | came from | `rise://jgwill/llms-txt/llms-rise-framework.txt`, version 2.5.1 | The Return is run when ten evenings have a ruling |

## What others hold

| Held | By |
|---|---|
| Whether the first film was worth making, and H1 to H5 | Guillaume |
| The questions on music, Q1 to Q3 | whoever maintains `orpheus-companion`, with the people who make music with it |
| The shape of a film's workspace | jgwill/miadi-orchestration-kit#255 |

## Harmony

- **2026-12-24** Written from the making of one film, in the same evening and by the agent that made it. It is a draft until Guillaume has watched the film.
- **2026-12-28** The film of a week was asked for, and the way to make one became the skill `film-of-the-day` in `miadi-film`. The scripts of the first two films had to be rewritten by hand for the third, so they became one command that reads the film's folder.
