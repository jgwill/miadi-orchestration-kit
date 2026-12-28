# Status

As of 2026-12-28. **A draft. Three films exist. The scripts of the third became the command of the skill `film-of-the-day`, which drew one of its scenes again, joined it and checked it. Nothing here starts by itself.**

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
| the film of a week, 1 minute 53 seconds, joined by the command | its length, its loudness and its texts hold, its frames were read, and its page played in Chrome at a phone's size. No person had watched it when this was written |
| the first page, as a card serves it | plays in Chrome and in WebKit on a computer. Not opened on a real iPhone |

## Built on 2026-12-28

The skill `film-of-the-day`, its command `/film-of-the-day`, and `claude/miadi-film/scripts/film-of-the-day/film.mjs`, which takes a film from one folder to the finished file. Its tests are beside it.

## Not built

The companion's act at the end of a day, the page where each scene opens what it shows, and which of the day's changes is live.
