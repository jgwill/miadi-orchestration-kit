# film-companion-toolchain

> The tools that turn a film companion's manifest into a story a person can open in Twine and a page a reader can open beside the film. The compiler and the story engine are named in one lock file with their digests. An agent on a machine without a screen builds and checks a companion with them, and a machine receives them only when the person who answers for it agrees.

**Issue**: jgwill/miadi-orchestration-kit#257. What a companion is, what its manifest means and what a reader sees are specified in jgwill/Miadi, `rispecs/film-companion/` (jgwill/Miadi#1309).
**Status**: specified on 2026-12-22, not built ([`STATUS.md`](./STATUS.md)).
**Framework**: RISE 2.5.1 [S3].
**Interface**: commands and files. It designs no screen of its own, so it has no HTML mockup. The reader's screen is designed and exported in `rise://jgwill/Miadi/rispecs/film-companion/09-film-companion-mockup.html`.

| read | file | holds |
|---|---|---|
| 1 | [`SPEC.md`](./SPEC.md) | desired outcome, current reality, six rules, scenarios, slices, held decisions |
| 2 | [`03-upstream-and-install.spec.md`](./03-upstream-and-install.spec.md) | the lock file, each upstream tool, the optional editor, install and rollback |
| 3 | [`04-format-and-compiler.spec.md`](./04-format-and-compiler.spec.md) | from manifest to story, the three renderers compared, how the choice is made |
| 4 | [`07-agent-skills-and-doctor.spec.md`](./07-agent-skills-and-doctor.spec.md) | the commands, the skill for Claude Code and Codex, the doctor |
| 5 | [`08-distribution-and-handoff.spec.md`](./08-distribution-and-handoff.spec.md) | the package, the hosts, the receipt, what is handed to jgwill/Miadi |
| 6 | [`companion-receipt.schema.json`](./companion-receipt.schema.json), [`companion-audience.schema.json`](./companion-audience.schema.json), [`examples/`](./examples/receipt.json) | the exact shape of the receipt and of the audience answer, and one complete example of each, for the example manifest of the other family |
| 7 | [`05-export.md`](./05-export.md) | what is built, in what order, where each piece lands |

How it was reached: [`01-reverse-engineer.md`](./01-reverse-engineer.md), [`02-intent.md`](./02-intent.md). Relatives: [`film-companion-toolchain.kin.md`](./film-companion-toolchain.kin.md). Sources, confidence and the numbered observations: [`06-source-ledger.md`](./06-source-ledger.md).

Drawings, bound by [`film-companion-toolchain.sysdf.json`](./film-companion-toolchain.sysdf.json): data [`film-companion-toolchain.erdf.json`](./film-companion-toolchain.erdf.json), machines [`companion-build.smdf.json`](./companion-build.smdf.json) and [`host-install.smdf.json`](./host-install.smdf.json), decision [`companion-renderer.dmdf.json`](./companion-renderer.dmdf.json), scenarios [`a-fresh-host-builds-a-companion.sqdf.json`](./a-fresh-host-builds-a-companion.sqdf.json) and [`an-author-edits-the-story-in-twine.sqdf.json`](./an-author-edits-the-story-in-twine.sqdf.json).
