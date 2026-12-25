# 08 Distribution and handoff

> How the tools reach a host, what stands behind a companion, and what is handed to jgwill/Miadi. Rules K9 and K10 of [`SPEC.md`](./SPEC.md).

## Creative intent

Someone who receives a companion can answer three questions without asking its maker: which film, which tools, and what was checked.

## The package

`miadi-twine` (working name, H6), a Debian package beside those of `packages/miadi/deb/`, for a host that builds companions. It is separate from `miadi-chronicle-client` until H6 says otherwise, because a machine that reads the chronicle does not need a compiler.

| it holds | from |
|---|---|
| **the story format `Miadi Companion`** (working name, H6): `format.js` with Chapbook's engine inside, at the digest of the lock, with its notices | built in this repository from `packages/miadi-twine/format/` and Chapbook's file |
| its grammar page `GRAMMAR.md` and its starter | this repository |
| `companion` and its checks | this repository |
| the archive of the compiler, at the digest of the lock, with its licence and notice | fetched once, when the package is built |
| the lock, the fixtures | this repository |

The compiler and `format.js` are not in use until `companion install` places them. The first two rows are there when Miadi Companion is the renderer kept (H7). If the page without an engine is kept, the package holds no story format, and its stories name Chapbook.

It does not hold the Twine editor, a book, a film, or a credential.

- **Behavior** The apt step is shown to the host's owner by name, version and list of files, before it is run (K10). It places the commands, the lock, the grammar page, the starter and the archives, and puts no compiler or format in use. The owner then reads the plan of `companion install`, which is the second step and the one that changes how a story is built.
- **Behavior** Neither step writes in a home folder or changes a format that was there (K9). Removing the package leaves the installed folders until `companion install --remove`, or a purge, takes them away.
- Its licences are listed in `/usr/share/doc/miadi-twine/copyright`: BSD-2-Clause for Tweego, MIT for Chapbook's engine inside Miadi Companion, with the notices of what that engine bundles, and the kit's own MIT for our inserts and our look unless H9 says otherwise.
- Its tests run in the clean container that `packages/miadi/deb/test-install.sh` uses for the other packages [S12].

**Publishing.** The rule for a change to an existing package is that finishing is publishing [S12] [OB20]. For this work the issue is narrower: no release, no global install and no change of a production host without the owner's approval [S1]. The first publication therefore waits for H6 and H9 and is asked for by name. H1 is asked in the same question as H6, because the command, the skill and the format a person sees in Twine carry the product's name to other people. Later versions follow the package rule.

## Hosts

| host | what happens |
|---|---|
| a clean container | everything: install, build, tests, removal, reinstall, rollback |
| a container with the earlier formats and a Harlowe story | the same, and the story's digest before and after |
| a real host | after its owner agreed to the plan (H10) |

`hu` has neither compiler nor engine, by the survey of 2026-12-17 [S1]. It is the host the issue's comment names for a first use. Step V9 of [`05-export.md`](./05-export.md) reads it again before a plan is shown.

## The receipt

`receipt.json`, schema `miadi.companion-build-receipt/1`, written by `companion build` and compared by the other side. Its exact shape is [`companion-receipt.schema.json`](./companion-receipt.schema.json). A complete one is [`examples/receipt.json`](./examples/receipt.json), for the example manifest of the other family.

| field | holds |
|---|---|
| `build_id` | a random identifier, so two builds of one manifest on one day are two |
| `companion` | id, version, `manifest_sha256` and `reader_form_sha256` |
| `film`, `cues` | version, digest and measured duration of the film, digest and format of the cue file |
| `lock` | version, digest, and each pin used with its digest |
| `renderer` | which of the three drew it. `chapbook_extension` is Miadi Companion, our format with Chapbook's engine inside. `native_html` is the page without an engine. `standalone_format` is an engine of our own |
| `story_format` | the name and version a person sees in Twine for this story: `Miadi Companion`, or `Chapbook` when the page has no engine. The schema refuses a receipt whose renderer and name do not agree |
| `runtime`, `film_probe` | the versions of the runtime and of the probe |
| `audience` | the audience it was made for, and `answer_sha256` |
| `outputs` | path, digest and size of the Twee and of each file of `reader/` |
| `checks` | each code of LN, C and PA, once: `passed`. C11 alone may be `not_taken`, with the reason |
| `tests` | each viewer test per browser engine: `passed`, `failed`, `not_taken` or `not_applicable`, with the engine's version and who ran it, or the reason |
| `sources_left_out` | a number |
| `built_at`, `built_by`, `host` | when, by which person or agent, where |

| digest | of what |
|---|---|
| `manifest_sha256` | the bytes of `companion.json`, as its authors saved it |
| `reader_form_sha256` | the bytes of `companion.reader.json`. They are its RFC 8785 form, so this is also the digest of its content |
| `answer_sha256` | the bytes of `audience.json`. `null` when nobody could be asked |
| every other | the bytes of the file named |

- **Behavior** A receipt says what was not tested as clearly as what was.
- **Behavior** A refused check or a failed test ends a build before its receipt. The value `failed` exists for a test run again later on a built companion: the receipt is then written again with the new result, and the files are not.
- **Behavior** The receipt stays with the authors. It names a host and a person, and a reader needs neither.
- **Behavior** The Film Companion side accepts a build by RA1 to RA7 and offers it by OF1 to OF4 of its part 10. A companion without a receipt, or whose files differ from it, stays in `Checked` there.
- The build ends `HandedOver` here and becomes `Rendered` there. The two machines meet at this file: [`companion-build.smdf.json`](./companion-build.smdf.json) and `rise://jgwill/Miadi/rispecs/film-companion/companion-lifecycle.smdf.json`.

## The audience answer

`audience.json`, schema `miadi.companion-audience/1`, written by `companion check` beside the manifest and copied into the build. Shape: [`companion-audience.schema.json`](./companion-audience.schema.json). Example: [`examples/audience.json`](./examples/audience.json).

| field | holds |
|---|---|
| `manifest_sha256`, `film_sha256` | what it was asked for. A build of anything else refuses it |
| `audience`, `approval` | the audience asked about, and the address and revision of the record that names it |
| `episode`, `film`, `sources[]` | `yes`, `no` or `unknown` for everyone in that audience. For a source, whether the platform or the approval record said so |
| `asked_at`, `asked_as`, `platform` | when, with whose sign-in, where |

It names no reader. `unknown` is read as `no`. How two audiences are compared, how long an answer serves and what happens without a platform are in the other family's part 10.

## What is handed to jgwill/Miadi

| | what | how |
|---|---|---|
| **HO1** | the companion of the 583 film: `builds/<version>/`, both folders | given to its authors. It waits outside the episode until the file door keeps a `companion/` folder back, by the other family's rule (its `03`, V13) |
| **HO2** | the optional pin of the editor's source, with its `.miadi-pin` and the audit of its dependencies | a separate pull request there, after H5 |
| **HO3** | the relation of a film to its companion, as a need and not as a field | that repository's H2 |
| **HO4** | the example fixture, for the viewer's own tests and for whoever writes RA1 to RA7 | copied with its digest |

## Work of others that is left alone

The film workspace of Episode 596 (miadi-chronicle://596) and the cue-sheet formats being drafted belong to their authors. The toolchain reads the cue files that exist on `main` or in an episode, records which format it read, and proposes no change to them. A contribution held for review stays where it is, and nothing is published from a contributor's fork.
