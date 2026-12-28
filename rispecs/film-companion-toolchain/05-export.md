# 05 Export: how this is taken up

> The pieces, their order, where each lands, and what is checked before it is relied on. Slices are those of [`SPEC.md`](./SPEC.md).

## Who takes it up

| who | starts from | leaves with |
|---|---|---|
| an agent who builds the first slice | [`03`](./03-upstream-and-install.spec.md), [`07`](./07-agent-skills-and-doctor.spec.md) | the lock with its digests, and a doctor that changes nothing |
| whoever writes the checks | C1 to C13 in `rise://jgwill/Miadi/rispecs/film-companion/03-manifest-and-graph.spec.md`, the schema and the complete example of that folder, the fixtures in [`04`](./04-format-and-compiler.spec.md), the shapes of the receipt and of the audience answer in [`08`](./08-distribution-and-handoff.spec.md) | one function and one refused fixture per check |
| whoever writes the renderers | [`04`](./04-format-and-compiler.spec.md), and the mockup of the other family | Miadi Companion, the two others as small as they can be, and a filled table |
| a person who writes in Twine | [Adding Miadi Companion to Twine](./03-upstream-and-install.spec.md#adding-miadi-companion-to-twine), the starter, the grammar page | the format in their list, once |
| the person who keeps the renderer | the table, and [`companion-renderer.dmdf.json`](./companion-renderer.dmdf.json) | a decision with its reasons |
| the owner of a host | the plan of `companion install --plan` | a host with a way back |

## Where each piece lands

| piece | place in jgwill/miadi-orchestration-kit |
|---|---|
| **the story format `Miadi Companion`** (H6): source of our inserts and our look, its name and its version | `packages/miadi-twine/format/` |
| its `format.js` | built from that source and the engine's file, at the digest of the lock. Never edited by hand. It goes in the package |
| its grammar page | `packages/miadi-twine/format/GRAMMAR.md` |
| its starter, a story ready to open in Twine | built from `fixtures/companion/example/` when the package is made, and placed in `/usr/share/miadi-twine/starter/` |
| lock, commands, checks, the two other renderers, fixtures, tests | `packages/miadi-twine/` (working name, H6) |
| the skill | `skills/miadi-film-companion/` |
| its link for Claude Code | `claude/miadi-chronicle-episode-kit/skills/miadi-film-companion` |
| its link for Codex | `~/.agents/skills/miadi-film-companion`, on each host |
| the package | `packages/miadi/deb/miadi-twine/` |

The first four rows are the story format, at the places proposed in the study that asked for them [S25]. They exist since 2026-12-26 and ship with the package, as the brief of 2026-12-25 asks. H7 still says which renderer draws a companion beside its film.

The pull request that builds this is a draft until L5 is done, as jgwill/miadi-orchestration-kit#257 asks. A slice can be its own pull request.

## Order

L1, then L2, then L3. L4 and L5 can run side by side after L3. L6 is last. The other family's first step is done: v4 of the Episode 583 film was watched and validated by Guillaume on 2026-12-15 (corrected 2026-12-22). Nothing about that film's version holds L4. L2 starts from the two examples in these folders, which already pass by their schemas.

## Checked before it is relied on

| | check | before |
|---|---|---|
| **V6** | Answered on 2026-12-26: the `tweego` of the v2.1.1 release, taken from its archive in a container, has the digest of the lock, which was measured on the binary of gaia | L1 ends |
| **V7** | A binary built from the pinned commit gives the same pages as the release on the fixtures | the choice of file for the package |
| **V8** | Answered on 2026-12-24: `format.js` of Chapbook 2.3.1, as Twine 2.12.1 carries it, has the git blob of the lock, and its SHA-256 is written there [S31] | L1 ends |
| **V9** | What `hu` has today, read by the doctor. The survey this family cites is of 2026-12-17 | a plan is shown to its owner |
| **V10** | The generated Twee opens in Twine 2.12.1, a person changes a passage, and read-back finds that change and no other | ME7 is written |
| **V11** | In a clean container of each harness, an agent asked for "a companion for this film" finds the skill, and an agent asked for an episode's book does not | L5 ends |
| **V12** | An agent's sign-in may list films and read the audience of an episode through its door, on the host where `discover` and `check` run | either is relied on |
| **V16** | The first half was answered on 2026-12-26 in the three browsers. Read-back is not written. Chapbook 2.3.1 shows every character of the encoding table and runs none, and read-back gives the same words | L3 ends |
| **V17** | Answered on 2026-12-26 with Twine 2.12.0, the version of gaia, and not with 2.12.1: all of it held ([`STATUS.md`](./STATUS.md)). In Twine 2.12.1 a person adds Miadi Companion by a file address, opens the generated story and the starter, sees that name, plays them and publishes one. Their other formats and stories are as before | ME7 is written for this format |
| **V18** | Answered on 2026-12-26, all three: [`STATUS.md`](./STATUS.md). In Chromium, Firefox and WebKit, in the frame with the policy of I4, the first passage already shows our inserts, and Chapbook shows no error | L3 ends |
| **V14** | Which account places files in `/var/lib/miadi-twine` and `/etc/miadi` on that host, and whether the agent has it or the owner runs that step. On gaia `/etc/miadi` belongs to root [S8] | L6 begins |

V11, V12 and V14 depend on how a harness, a door and a host treat a given agent. V13 and V15 are the other family's. Their answers go in [`06-source-ledger.md`](./06-source-ledger.md) with their date and the account used.

## Where it is remembered

- The row of `rispecs/README.md`, and two capabilities in `.miadi/capabilities.jsonl`: `skill/miadi-film-companion` and `decision/companion-renderer`, both at stage specified.
- Episode 596 (miadi-chronicle://596) receives the two families in `rispecs:` once each is pushed, pinned to its commit. The entry of this one is `rise://jgwill/miadi-orchestration-kit/rispecs/film-companion-toolchain/SPEC.md`.
- No HTML mockup is exported from here. This part designs commands and files, and the screen they serve is exported by the other family.

## The Return

Run when L3 has filled the table, and again at L5. It reads the history since this specification's commit, brings the parts up to date, runs `check_system` on [`film-companion-toolchain.sysdf.json`](./film-companion-toolchain.sysdf.json) and `validate_decision_model` on the decision, and writes what is built in [`STATUS.md`](./STATUS.md).
