# Film Companion toolchain: one lock, one source, the same companion from any host

> System: [`film-companion-toolchain.sysdf.json`](./film-companion-toolchain.sysdf.json) · Capability: `miadi-capability://jgwill/miadi-orchestration-kit/skill/miadi-film-companion`, stage specified
> Drawings: data [`film-companion-toolchain.erdf.json`](./film-companion-toolchain.erdf.json) · machines [`companion-build.smdf.json`](./companion-build.smdf.json), [`host-install.smdf.json`](./host-install.smdf.json) · decision [`companion-renderer.dmdf.json`](./companion-renderer.dmdf.json) · scenarios [`a-fresh-host-builds-a-companion.sqdf.json`](./a-fresh-host-builds-a-companion.sqdf.json), [`an-author-edits-the-story-in-twine.sqdf.json`](./an-author-edits-the-story-in-twine.sqdf.json)
> HTML mockup: none here. The interface of this part is commands and files. The reader's screen is `rise://jgwill/Miadi/rispecs/film-companion/09-film-companion-mockup.html`
> Parts: [`03`](./03-upstream-and-install.spec.md) upstream and install · [`04`](./04-format-and-compiler.spec.md) format and compiler · [`07`](./07-agent-skills-and-doctor.spec.md) commands, skills, doctor · [`08`](./08-distribution-and-handoff.spec.md) distribution and handoff
> Shapes and examples: [`companion-receipt.schema.json`](./companion-receipt.schema.json), [`companion-audience.schema.json`](./companion-audience.schema.json), [`examples/receipt.json`](./examples/receipt.json), [`examples/audience.json`](./examples/audience.json)
> Kin: [`film-companion-toolchain.kin.md`](./film-companion-toolchain.kin.md) · Status: [`STATUS.md`](./STATUS.md) · Issue: jgwill/miadi-orchestration-kit#257
> RISE 2.5.1 [S3]. Specified 2026-12-22 at `6395078`, the story format named 2026-12-24. Not built.

**The kit carries a Twine story format of its own, `Miadi Companion`** (H6). It is one file: Chapbook's engine inside, unchanged and pinned, with our inserts and our look. A person adds it to Twine once and sees that name. An agent builds with the same file. What ships for it is in [Where each piece lands](./05-export.md#where-each-piece-lands), and what it is in [`04`](./04-format-and-compiler.spec.md#miadi-companion-our-format-with-chapbooks-engine-inside). It is the first of three renderers to be measured, and it ships when it is the one kept (H7).

A film companion is written as one manifest. This toolchain checks it, writes it as a Twee story and an HTML page in one run, and proves with a receipt that both say what the manifest says. The tools it uses are named by digest in one lock file, so a companion built on one host can be built again on another. `[S…]` and `[OB…]` point into [`06-source-ledger.md`](./06-source-ledger.md) of this folder. A sentence marked HYPOTHESIS says what would settle it.

Codes continue those of the other family where both are read together: its rules are K1 to K5, its held decisions H1 to H4 and its acceptances AC1 to AC4. Here they are K6 to K11, H5 to H10 and AC5 to AC9.

## Desired outcome

An agent on a host that never had Twine asks what the host has, shows its owner a plan, and after their agreement builds the example companion and a real one. A person who added Miadi Companion to their Twine opens the same story there and changes its words. Two hosts with the same lock and manifest obtain the same files. Books, formats and hosts that existed before are as they were.

## Current reality (2026-12-22)

- gaia has `tweego` 2.1.1, with Chapbook 1.0.0 and without Chapbook 2.3.1 [S8]. The survey of `hu` of 2026-12-17 found neither compiler nor engine there [S1].
- Asked for Chapbook 2.3.1, that compiler refuses with exit code 1 and lists what it has [S9] [OB1].
- A trial story format of a few lines, placed in a separate folder named by `TWEEGO_PATH`, compiled in a scratch trial without touching the installed formats, and two runs gave the same bytes [S9] [OB4] [OB5].
- Two routes build an episode's book, and neither records the digest of the engine it embeds [S10] [S11] [OB11].
- No lock, no format of ours and no companion build exist in the folders searched (01, section C).
- Reported on 2026-12-24 and not verified here: Chapbook 2.3.1, repackaged under another name with one insert, walked a two-passage story in a simulated page [S26].

## The six rules every part keeps

| | rule | where it is worked out |
|---|---|---|
| **K6** | **The lock says which tools.** A build uses the compiler and the story format that `companion-toolchain.lock.json` names, with the engine inside it, with the digests it gives, or stops. Another copy found on the way is not used. The runtime and the probe that measures the film are recorded in the receipt. | 03, 08 |
| **K7** | **One source.** The manifest is written by people and agents. Twee, HTML and tracks are written by the build, in one run, and carry the manifest's digest. | 04 |
| **K8** | **A story is text until it is proven safe.** No command runs a script found in a manifest or in a story handed back. A built page is opened for tests in a browser without network. | 04, 07 |
| **K9** | **What exists stays.** No existing story, format, editor or book changes. Ours live in their own folders under their own names. | 03, 08 |
| **K10** | **A host changes by its owner's agreement,** to a plan they read, with the way back written in it. | 03, 08 |
| **K11** | **Nothing leaves by itself.** No command sends, publishes or uploads. An export is a file on the device. | 07 |

## Creative Advancement Scenarios

**Creative Advancement Scenario**: A fresh host builds a companion

**User Intent**: An agent on a new Factory host is asked to prepare a film's companion.
**Current Reality**: The host has no compiler and no engine. Another host has a compiler in one account's home, in no lock [S8].
**Natural Progression Steps**:
  1. The agent runs the doctor. It names what is missing and changes nothing.
  2. The host's owner reads the plan: each file, its digest, its place, what is left alone, how to go back. They agree.
  3. The account the owner named places the files, after each digest is compared (V14). The doctor passes.
  4. The agent builds the example companion and compares its digests with those in the repository.
**Achieved Outcome**: The host produces the example byte for byte, with a receipt.
**Supporting Features**: the lock and the installer (03), the doctor (07). Drawn in [`a-fresh-host-builds-a-companion.sqdf.json`](./a-fresh-host-builds-a-companion.sqdf.json).

**Creative Advancement Scenario**: An author edits the story in Twine

**User Intent**: A film's author wants to rewrite two passages in the editor they know.
**Current Reality**: The story is generated. An edit made in it would be lost at the next build.
**Natural Progression Steps**:
  1. They added Miadi Companion to their Twine once (03). They open the story, which names it, and change the words of two passages. They also move a link.
  2. They hand the file back. It is read as text.
  3. The toolchain shows the two passages with their old and new words, and says that the link belongs to the manifest.
  4. They take the words. The manifest has a new version and the build starts again.
**Achieved Outcome**: Their words are in the source. The graph is still one graph.
**Supporting Features**: read-back (07), the rule of one source (K7). Drawn in [`an-author-edits-the-story-in-twine.sqdf.json`](./an-author-edits-the-story-in-twine.sqdf.json).

**Creative Advancement Scenario**: The engine is chosen from measures

**User Intent**: Whoever maintains the kit wants to know whether Chapbook's engine is enough for Miadi Companion, or whether another way to draw it is worth its upkeep.
**Current Reality**: Three ways to draw the companion are possible, and the issue asks for a choice from evidence [S1].
**Natural Progression Steps**:
  1. The three are built from the same fixture, each as small as it can be.
  2. The same ten required measures are taken on each, and two others are compared.
  3. The decision model reads the results and answers.
  4. A person reads the table beside the answer and keeps it or not.
**Achieved Outcome**: The first companion has an engine whose reasons are written, and the measure can be taken again.
**Supporting Features**: the measures (04), [`companion-renderer.dmdf.json`](./companion-renderer.dmdf.json).

**Creative Advancement Scenario**: An upstream tool releases a new version

**User Intent**: The keeper of the lock wants Chapbook's next release.
**Current Reality**: A newer format of the same major version, placed on a host, is taken by the compiler for stories that asked for the older one [S7] [OB2].
**Natural Progression Steps**:
  1. The new file goes into a new lock version, with its digest. Miadi Companion is built again with it and takes a new version of its own. Hosts keep the lock they have.
  2. The fixtures are built with both locks, and the measures are taken again.
  3. The new lock is offered. A host moves when its owner agrees.
**Achieved Outcome**: Companions already offered still name the lock that built them, and can be built again with it.
**Supporting Features**: the lock's versions (03), the receipt (08).

## What belongs to whom

| part | specified in | built in |
|---|---|---|
| the manifest's meaning, checks C1 to C13, the viewer, the agent's reading tools [S2] | `rise://jgwill/Miadi/rispecs/film-companion/SPEC.md` | jgwill/Miadi, except the checks |
| the code of checks C1 to C13 | their meaning there, their code here (04) | this repository |
| the story format Miadi Companion: its inserts, its look, its grammar page, its starter | here (04, 05) | this repository, `packages/miadi-twine/format/`. Its engine is Chapbook's, upstream |
| the lock, the other renderers, the commands, the receipt, the audience answer, the skill, the package | here | this repository |
| the optional source of the Twine editor | here (03) | jgwill/Miadi `runtime/`, by its maintainers |

## Slices

| | slice | ends when | waits on |
|---|---|---|---|
| **L1** | The lock and the doctor | every upstream pin has a measured digest, and the doctor says what gaia has, changing nothing | a disposable container where the two upstream files may be fetched |
| **L2** | The fixtures, the lint and the checks | the example manifest passes, and each refused fixture is refused by the check it names | L1 |
| **L3** | The three renderers and their measures. Miadi Companion's first `format.js` is built here | the table of ME1 to ME10 is filled, the format's digest is in the lock, and the decision has run | L2 |
| **L4** | The first real companion, for the film of Episode 583 (miadi-chronicle://583) | its receipt is handed to the Film Companion side | L3, the renderer kept by a person (H7), and that side's P1 |
| **L5** | The skill for Claude Code and Codex, and the package | both harnesses build the example with the same commands in a clean container. Giving either to other people waits for H1, H6 and H9 | L3 |
| **L6** | A real host. The editor's pin in jgwill/Miadi, only if its maintainers take it (H5) | one host's owner agreed, the doctor passes there, the example has the container's digests, earlier books are unchanged | L5, H10 |

## Held decisions

| | decision | who decides | what stands meanwhile |
|---|---|---|---|
| **H5** | The path of the optional editor source in jgwill/Miadi, and whether it is taken at all | the maintainers of jgwill/Miadi | `runtime/twinejs` is proposed. Nothing is added there |
| **H6** | The name of the package, of the command, and of the story format a person sees in Twine, and whether the first two join `miadi-chronicle-client`. The issue's comment proposes `miadi-twine` | Guillaume | the brief of 2026-12-25 takes the three names. Another name from Guillaume changes them |
| **H7** | The renderer kept, when the measures are in. If the page without an engine is kept, the story still names Chapbook and no Miadi format ships | Guillaume, by the model's last decision | none is kept |
| **H8** | One story library per host. The issue's comment proposes that a host's shell reads `MIADI_STORIES_ROOT` first | Guillaume, because the file concerned serves every host | a companion is never written to the story library |
| **H9** | Whether `miadi-twine` keeps the MIT licence that `packages/miadi/deb/LICENSE` gives to this kit's packages, and `skills/miadi-chronicle-to-twine` to itself. GitHub reports no licence for the repository as a whole [S12] [S22] [OB18] | Guillaume | the brief of 2026-12-25 takes MIT for our part, with the notices of Chapbook and Tweego beside it |
| **H10** | The first real host | the person who answers for that host | clean containers only |

RISE's own open decisions (D1 to D4 of jgwill/Miadi `rispecs/spec-system-binding/`) are not used here as settled.

## Acceptance

From the deliverable of jgwill/miadi-orchestration-kit#257, each with its proof.

| | acceptance | proof |
|---|---|---|
| **AC5** | A fresh agent host authors, validates, builds and previews a companion without a desktop Twine | L5: the run in a clean container, with its transcript and digests |
| **AC6** | A person opens and edits the same story in Twine | ME7, and a person's session with read-back |
| **AC7** | The issue asks for evidence on whether a distinct format is warranted. A format with our name ships with the first renderer, by Guillaume's word of 2026-12-24 [S29]. What evidence decides is the engine inside: Chapbook's, none, or one of our own | the filled table of 04 and the ledger line of the decision |
| **AC8** | Local HTML, playback without network, edges of windows, exact return, flags, export, keyboard and names for screen readers are tested, and what is missing is reported | the receipts of the viewer tests T1 to T7 of the Film Companion family, run on the built page, by engine, each with its result or its reason |
| **AC9** | No existing story, book or host changed without its owner | the doctor's before and after, on each host |
