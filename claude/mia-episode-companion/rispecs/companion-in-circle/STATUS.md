# companion-in-circle · status

**2026-12-09.** Part 2 built on branch `feat/54-companion-exchange-in-ceremony`, plugin 0.6.26.

- Built: `scripts/companion-exchange.mjs`. `mia-listen heard`, the listener's wake and `reply` (plain, `--steps`, `--mark`) write `take`, `reply`, `walk` and `mark` lines in `ceremonies/<id>/companion/p<n>.jsonl`, once per id. The seat finds its participation by its Claude session id in the ceremony (D1), through Miadi the first time, and remembers it in `<state dir>/<episode>.participation.json` (the SessionStart hook writes it too). Seats that are not the companion write nothing and say nothing.
- Built: `mia-listen exchange import` writes the lines for replies already given (phone-capture's `replies/<episode>.jsonl`) and for the takes the seat heard. Only the replies the participation's session posted are written; the others are named and left out.
- Built: `status` prints the ceremony, its circle, the participation and the exchange file; each wake names them, says whether its ceremony note is the seat's ceremony, and its commit line carries the exchange file. SKILL.md "The talking circle" follows D6.
- Not built: `retract` lines (no command writes one yet), parts 3 to 5.

**2026-12-08.** Part 1 built on branch `feat/54-companion-in-circle-261208`.

- Built: `claude/mia-episode-companion/scripts/companion-participation.mjs` (`join`, `show`), its SessionStart hook, 7 hermetic tests.
- Live: Episode 587's companion seat (`episode-587-mia-companion`, Claude session `84d6f01c-591e-4763-b061-ba578f8bb2b3`) takes part in its root ceremony `3ebb6644-60a7-482f-9a24-a75b3831ccb3` as `companion`: participation `3ebb6644-60a7-482f-9a24-a75b3831ccb3/p1`, written 2026-12-08 21:20Z with Mia's own token, read back. A second `join` answered `present`.
- The running seat receives the hook's context line at its next start or resume, from the plugin version that carries it (0.6.25).
