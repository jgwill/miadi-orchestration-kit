# film-of-the-day

> At the end of a day, a companion makes a short private film of what changed for a person, or says why there is none.

**Issue**: jgwill/miadi-orchestration-kit#314.
**Status**: draft of 2026-12-24. One film was made by hand and no person had watched it when this was written ([`STATUS.md`](./STATUS.md)).
**Framework**: RISE 2.5.1 [S1].
**Interface**: a film, and one HTML page that holds it. The first page is `film-of-the-day/261224/heard.html` in Episode 587 (miadi-chronicle://587). It is private to that episode, so this folder names it and does not carry it.

| read | file | holds |
|---|---|---|
| 1 | [`SPEC.md`](./SPEC.md) | what a companion does at the end of a day, what it reads, what makes a day worth a film, who does what |
| 2 | [`film-today.dmdf.json`](./film-today.dmdf.json) | the decision "is there a film today", with its table |
| 3 | [`one-film.smdf.json`](./one-film.smdf.json), [`a-day-ends-with-a-film.sqdf.json`](./a-day-ends-with-a-film.sqdf.json) | one evening as states, and as a scenario that replays through them |
| 4 | [`film-of-the-day.erdf.json`](./film-of-the-day.erdf.json) | the day, its changes, the story, the scenes, the film, the page, the ruling |
| 5 | [`03-export.md`](./03-export.md) | what is built, in what order, and where each piece lands |

How it was reached: [`01-reverse-engineer.md`](./01-reverse-engineer.md), [`02-intent.md`](./02-intent.md). Relatives: [`film-of-the-day.kin.md`](./film-of-the-day.kin.md). Sources and observations: [`06-source-ledger.md`](./06-source-ledger.md).
