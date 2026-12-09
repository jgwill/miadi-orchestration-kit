# 04 · Export: the parts in build order

| part | repository | what is built | the gate that proves it |
|---|---|---|---|
| 1 | jgwill/miadi-orchestration-kit | `scripts/companion-participation.mjs` and the SessionStart hook: the companion seat writes its participation | `node --test claude/mia-episode-companion/scripts/companion-participation.test.mjs` (7 tests); a live participation read back from `GET /api/ceremony/<id>/participations`. **Built 2026-12-08.** |
| 2 | jgwill/miadi-orchestration-kit | `mia-listen reply` and `heard` write exchange lines (D3); `mia-listen exchange import` for replies already given; `status` prints ceremony and participation; the wake names its ceremony; SKILL.md "The talking circle" follows D6 | a hermetic test: a fixture episode with two ceremonies; a reply lands in the participation's file with the reply's id; import is idempotent. **Built 2026-12-09:** `scripts/companion-exchange.mjs`, `companion-exchange.test.mjs` (4 tests) and 3 tests in `mia-listen.test.mjs` |
| 3 | jgwill/miadi-orchestration-kit (phone-capture) | `/api/thread?ceremony=`; a take recorded with `ceremony=` writes the `ceremony` block and wakes that ceremony's seat | `npm test` in `phone-capture/`, with a thread read from `companion/*.jsonl` |
| 4 | jgwill/Miadi | the Talk dock and the ceremony page read per ceremony; `GET /api/ceremony/<id>/exchange`; the circle's memory reads it; `@miadi/episode-capture` writes the `ceremony` block on ilex; `tide companion open --ceremony` | the room shows Episode 587's root ceremony with its participation and exchange |
| 5 | jgwill/medicine-wheel | W1 `participation_id` on turns and diary entries; W2 through the participation events of jgwill/medicine-wheel#200 | a turn posted by the companion names its participation |

A harness other than Claude Code (Pi, Codex) builds part 1 by calling the same door with the same body at its own session start, with the agent's own token.
