# 08 Distribution and handoff

> How the tools reach a host, what stands behind a companion, and what is handed to jgwill/Miadi. Rules K9 and K10 of [`SPEC.md`](./SPEC.md).

## Creative intent

Someone who receives a companion can answer three questions without asking its maker: which film, which tools, and what was checked.

## The package

`miadi-twine` (working name, H6), a Debian package beside those of `packages/miadi/deb/`, for a host that builds companions. It is separate from `miadi-chronicle-client` until H6 says otherwise, because a machine that reads the chronicle does not need a compiler.

| it holds | from |
|---|---|
| `companion` and its checks | this repository |
| the archives of the compiler and the engine, at the digests of the lock, each with its licence and notice. They are not in use until `companion install` places them | fetched once, when the package is built |
| the lock, the grammar page, the fixtures | this repository |

It does not hold the Twine editor, a book, a film, or a credential.

- **Behavior** The apt step is shown to the host's owner by name, version and list of files, before it is run (K10). It places the commands, the lock and the archives, and puts no compiler or engine in use. The owner then reads the plan of `companion install`, which is the second step and the one that changes how a story is built.
- **Behavior** Neither step writes in a home folder or changes a format that was there (K9). Removing the package leaves the installed folders until `companion install --remove`, or a purge, takes them away.
- Its licences are listed in `/usr/share/doc/miadi-twine/copyright`: BSD-2-Clause for Tweego, MIT for Chapbook, and the kit's own MIT unless H9 says otherwise.
- Its tests run in the clean container that `packages/miadi/deb/test-install.sh` uses for the other packages [S12].

**Publishing.** The rule for a change to an existing package is that finishing is publishing [S12] [OB20]. For this work the issue is narrower: no release, no global install and no change of a production host without the owner's approval [S1]. The first publication therefore waits for H6 and H9 and is asked for by name. Later versions follow the package rule.

## Hosts

| host | what happens |
|---|---|
| a clean container | everything: install, build, tests, removal, reinstall, rollback |
| a container with the earlier formats and a Harlowe story | the same, and the story's digest before and after |
| a real host | after its owner agreed to the plan (H10) |

`hu` has neither compiler nor engine, by the survey of 2026-12-17 [S1]. It is the host the issue's comment names for a first use. Step V9 of [`05-export.md`](./05-export.md) reads it again before a plan is shown.

## The receipt

`receipt.json`, schema `miadi.companion-build-receipt/1`, written by `companion build` and compared by the viewer's side.

| field | holds |
|---|---|
| `companion` | id, version, digest of `companion.json`, and digest of the form inside the page |
| `film`, `cues` | version, digest and measured duration of the film, digest of the cue file |
| `lock` | version and digest, the pins used, and the versions of the runtime and of the film probe |
| `outputs` | digest and size of the Twee, the page and the track |
| `checks` | each code of LN, C and PA with its result |
| `tests` | each viewer test with the browser engine and version, or `not_taken` and why |
| `sources_left_out` | a number |
| `audience` | the audience the build was made for |
| `built_at`, `built_by`, `host` | when, by which person or agent, where |

- **Behavior** A receipt says what was not tested as clearly as what was.
- **Behavior** A companion without a receipt, or whose files differ from it, is not taken by the Film Companion side. Its companion stays in `Checked`.
- The build ends `HandedOver` here and becomes `Rendered` there. The two machines meet at this file: [`companion-build.smdf.json`](./companion-build.smdf.json) and `rise://jgwill/Miadi/rispecs/film-companion/companion-lifecycle.smdf.json`.

## What is handed to jgwill/Miadi

| | what | how |
|---|---|---|
| **HO1** | the companion of the 583 film: its folder and receipt | given to its authors. It waits outside the episode until the file door keeps a `companion/` folder back, by the other family's rule (its `03`, V13) |
| **HO2** | the optional pin of the editor's source, with its `.miadi-pin` and the audit of its dependencies | a separate pull request there, after H5 |
| **HO3** | the relation of a film to its companion, as a need and not as a field | that repository's H2 |
| **HO4** | the example fixture, for the viewer's own tests | copied with its digest |

## Work of others that is left alone

The film workspace of Episode 596 (miadi-chronicle://596) and the cue-sheet formats being drafted belong to their authors. The toolchain reads the cue files that exist on `main` or in an episode, records which format it read, and proposes no change to them. A contribution held for review stays where it is, and nothing is published from a contributor's fork.
