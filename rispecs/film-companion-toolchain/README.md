# film-companion-toolchain

> The tools that turn a film companion's manifest into a story a person can open in Twine and a page a reader can open beside the film. The compiler and the story engine are named in one lock file with their digests. An agent on a machine without a screen builds and checks a companion with them, and a machine receives them only when the person who answers for it agrees.

**The kit carries a Twine story format of its own: `Miadi Companion`** (H6). It is Chapbook's engine, unchanged, with our inserts and our look, in one file that a person adds to Twine once.

| what ships for the format | where |
|---|---|
| the source of our inserts and look, its name and version | `packages/miadi-twine/format/` |
| `format.js`, built from it at a recorded digest | in the package `miadi-twine` |
| the grammar page and a starter story | `packages/miadi-twine/format/GRAMMAR.md`, and `/usr/share/miadi-twine/starter/` once installed |

Built on 2026-12-26, with the command `companion` ([`packages/miadi-twine/README.md`](../../packages/miadi-twine/README.md)). The page that holds the film and the book side by side is not built, and the measures that choose its renderer are not taken (H7).

**Issue**: jgwill/miadi-orchestration-kit#257. What a companion is, what its manifest means and what a reader sees are specified in jgwill/Miadi, `rispecs/film-companion/` (jgwill/Miadi#1309).
**Status**: specified on 2026-12-22, the story format named on 2026-12-24 and built on 2026-12-26, slices L1 and most of L2 ([`STATUS.md`](./STATUS.md)).
**Framework**: RISE 2.5.1 [S3].
**Interface**: commands and files. It designs no screen of its own, so it has no HTML mockup. The reader's screen is designed and exported in `rise://jgwill/Miadi/rispecs/film-companion/09-film-companion-mockup.html`.

| read | file | holds |
|---|---|---|
| 1 | [`SPEC.md`](./SPEC.md) | desired outcome, current reality, six rules, scenarios, slices, held decisions |
| 2 | [`03-upstream-and-install.spec.md`](./03-upstream-and-install.spec.md) | the lock file, each upstream tool, how a person adds Miadi Companion to Twine, the optional editor, install and rollback |
| 3 | [`04-format-and-compiler.spec.md`](./04-format-and-compiler.spec.md) | from manifest to story, Miadi Companion and the two renderers it is compared with, how the choice is made |
| 4 | [`07-agent-skills-and-doctor.spec.md`](./07-agent-skills-and-doctor.spec.md) | the commands, the skill for Claude Code and Codex, the doctor |
| 5 | [`08-distribution-and-handoff.spec.md`](./08-distribution-and-handoff.spec.md) | the package, the hosts, the receipt, what is handed to jgwill/Miadi |
| 6 | [`companion-receipt.schema.json`](./companion-receipt.schema.json), [`companion-audience.schema.json`](./companion-audience.schema.json), [`examples/`](./examples/receipt.json) | the exact shape of the receipt and of the audience answer, and one complete example of each, for the example manifest of the other family |
| 7 | [`05-export.md`](./05-export.md) | what is built, in what order, where each piece lands, the story format first |

How it was reached: [`01-reverse-engineer.md`](./01-reverse-engineer.md), [`02-intent.md`](./02-intent.md). Relatives: [`film-companion-toolchain.kin.md`](./film-companion-toolchain.kin.md). Sources, confidence and the numbered observations: [`06-source-ledger.md`](./06-source-ledger.md).

Drawings, bound by [`film-companion-toolchain.sysdf.json`](./film-companion-toolchain.sysdf.json): data [`film-companion-toolchain.erdf.json`](./film-companion-toolchain.erdf.json), machines [`companion-build.smdf.json`](./companion-build.smdf.json) and [`host-install.smdf.json`](./host-install.smdf.json), decision [`companion-renderer.dmdf.json`](./companion-renderer.dmdf.json), scenarios [`a-fresh-host-builds-a-companion.sqdf.json`](./a-fresh-host-builds-a-companion.sqdf.json) and [`an-author-edits-the-story-in-twine.sqdf.json`](./an-author-edits-the-story-in-twine.sqdf.json).
