# companion-in-circle · status

**2026-12-24.** The talking circle in the phone page, held by jgwill/Miadi#1197. A conversation held in a ceremony has one touch to its ceremony and one to its circle, and says who is seated and the intention in full to a person Miadi knows. The words of the turns stay on Miadi. Described in `phone-capture/README.md`, "The talking circle a conversation is held in". Not built: speaking a circle turn from the phone page.

**2026-12-23.** The drawings of a ceremony, plugin 0.6.62. Specified in jgwill/Miadi `rispecs/ceremony-drawings/`, held by jgwill/Miadi#1197. The seat of a conversation hears and answers the marks on its ceremony's drawings, and the episode's seat those of the episode and of its root ceremony (`scripts/companion-drawings.mjs`). `reply --mark` refuses a mark that another seat answers, and names that seat.

**2026-12-22.** Parts 3 and 4 built, plugin 0.6.51, phone-capture 0.5.0, ironsilk 0.9.140 (`miadi-tide` 0.1.92), `@miadi/tide` 0.6.21, `@miadi/companion-ui` 0.5.0. The factory's side is jgwill/Miadi#1197.

- Built, part 3: `GET /api/thread?episode=&ceremony=` answers with one ceremony's items. A take sent with `ceremony=`, whole or in parts, keeps `ceremony: {id, participation_id?}` in its `capture.json` and wakes that ceremony's seat. A ceremony with no conversation open refuses the take before anything is stored. Without `ceremony` every request is served as before.
- Built, part 4: `tide companion open --ceremony`. With none named, the episode's root ceremony, the latest one its circle door opened. An episode with no root ceremony is refused and nothing is opened. The opener stands on the ceremony page, the circle page, the Chronicle room and Tide. The ceremony page reads the exchange through `GET /api/ceremony/<id>/exchange`.
- A seat with no node on the medicine wheel (Orpheus on 2026-12-22) opens in the ceremony and takes no participation. The door says so and the seat is never written there as another agent.
- Built, plugin 0.6.52: `mia-listen exchange retract <id> --reason "<why>"` writes the `retract` line, only for a line of the seat's own participation file. The readers already left such a line out.
- Not built: the phone page and the ilex recorder send no `ceremony` yet, part 5 (`participation_id` on turns and diary entries, in jgwill/medicine-wheel).

**2026-12-09.** Part 2 built on branch `feat/54-companion-exchange-in-ceremony`, plugin 0.6.26.

- Built: `scripts/companion-exchange.mjs`. `mia-listen heard`, the listener's wake and `reply` (plain, `--steps`, `--mark`) write `take`, `reply`, `walk` and `mark` lines in `ceremonies/<id>/companion/p<n>.jsonl`, once per id. The seat finds its participation by its Claude session id in the ceremony (D1), through Miadi the first time, and remembers it in `<state dir>/<episode>.participation.json` (the SessionStart hook writes it too). Seats that are not the companion write nothing and say nothing.
- Built: `mia-listen exchange import` writes the lines for replies already given (phone-capture's `replies/<episode>.jsonl`) and for the takes the seat heard. Only the replies the participation's session posted are written; the others are named and left out.
- Built: `status` prints the ceremony, its circle, the participation and the exchange file; each wake names them, says whether its ceremony note is the seat's ceremony, and its commit line carries the exchange file. SKILL.md "The talking circle" follows D6.
- Not built: `retract` lines (no command writes one yet), parts 3 to 5.

**2026-12-08.** Part 1 built on branch `feat/54-companion-in-circle-261208`.

- Built: `claude/mia-episode-companion/scripts/companion-participation.mjs` (`join`, `show`), its SessionStart hook, 7 hermetic tests.
- Live: Episode 587's companion seat (`episode-587-mia-companion`, Claude session `84d6f01c-591e-4763-b061-ba578f8bb2b3`) takes part in its root ceremony `3ebb6644-60a7-482f-9a24-a75b3831ccb3` as `companion`: participation `3ebb6644-60a7-482f-9a24-a75b3831ccb3/p1`, written 2026-12-08 21:20Z with Mia's own token, read back. A second `join` answered `present`.
- The running seat receives the hook's context line at its next start or resume, from the plugin version that carries it (0.6.25).
