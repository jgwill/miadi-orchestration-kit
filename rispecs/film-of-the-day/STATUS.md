# Status

As of 2026-12-24. **A draft. One film was made by hand. Nothing here runs by itself.**

## By phase

| phase | state | file |
|---|---|---|
| R Reverse-engineer | done, from one film | [`01-reverse-engineer.md`](./01-reverse-engineer.md) |
| I Intent | done | [`02-intent.md`](./02-intent.md), [`film-of-the-day.kin.md`](./film-of-the-day.kin.md) |
| S Specify | a draft until Guillaume has watched the film. Five held decisions (H1 to H5), three open questions (Q1 to Q3) | [`SPEC.md`](./SPEC.md), four drawings and their system |
| E Export | written | [`03-export.md`](./03-export.md), the rows of `rispecs/README.md` and `.miadi/capabilities.jsonl` |
| Return | not run. It waits for ten rulings | |

## Tried

| what | result |
|---|---|
| `film-today` 0.1.0 on twelve past days | it never answered `film`, so the model was changed |
| `film-today` 0.2.0 on six cases, and their replay through 0.2.1 | film twice, page once, sent back once, nothing twice |
| the system check | no error and no warning. The evening and its three alternatives replay to their end |
| the first page, as a card serves it | plays in Chrome and in WebKit on a computer. Not opened on a real iPhone |

## Not built

The record of a day as a command, the skill, the general scripts, the companion's act at the end of a day, and the storing of a film of the day.
