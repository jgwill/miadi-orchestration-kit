# 03 Export: how this is taken up

## Where each piece lands

| piece | where | state |
|---|---|---|
| the record of a day, from its repositories | `claude/miadi-film/scripts/day.mjs` | a trial script was used on December 24. It is not in the plugin |
| the decision | [`film-today.dmdf.json`](./film-today.dmdf.json), run with `smcx decide`, ledger `~/.miadi/decisions/film-today.jsonl` | valid, tried, no ruling |
| the timetable, the drawing, the joining, the captions and the page | `claude/miadi-film/`, from the scripts of the first film, with the story and the pictures given from outside | the scripts serve one film today |
| the skill | `skills/film-of-the-day/SKILL.md`, linked by the plugin | not written |
| the act at the end of a day | `claude/mia-episode-companion/`, beside the phase that ends the companion's evening | not written |

## Order

| | slice | what a person sees when it is there |
|---|---|---|
| L1 | the record of a day, by code, and the decision run each evening. No film is made | each evening, one line: there would have been a film, or not, and why. They answer yes or no |
| L2 | the scripts made general, in `miadi-film`, tried on a second day | a second film, when they ask for one |
| L3 | the companion proposes a film and makes it once the person says yes | one sentence, then a card |
| L4 | the version that was checked is stored, and has its address | the film opens on any of their devices |
| L5 | the companion makes a film without asking, if H1 says so | a card in the morning |

L1 comes first because it costs one request an evening and gives the rulings that the bars wait for.

## Checked before it is relied on

- The model: `validate_decision_model`, then a replay of the recorded runs through each new version.
- The drawings: `check_system` on [`film-of-the-day.sysdf.json`](./film-of-the-day.sysdf.json), with its scenario and three alternatives replayed.
- The page: opened the way a card serves it, at 400 and 1280 wide, and on a real phone.
- The film: its length, the voice over the music, and every scene from the finished file.

## The Return

When ten evenings have a ruling, the person's words are read beside the answers. The bars, the three conditions of a day worth a film, and the list of what never enters are written again from them.
