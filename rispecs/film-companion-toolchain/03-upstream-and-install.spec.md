# 03 Upstream and install

> What the toolchain is made of, how each piece is named, and how a host receives it. Rules K6, K9 and K10 of [`SPEC.md`](./SPEC.md). Data: `ToolchainLock`, `ToolPin`, `HostInstall` in the ERD. Life of an install: [`host-install.smdf.json`](./host-install.smdf.json).

## The upstream pieces

Read through GitHub's API on 2026-12-22. Nothing was downloaded.

| piece | role | version and commit | licence | on a host without a screen |
|---|---|---|---|---|
| Tweego, `tmedwards/tweego` | compiler, Twee 3 to HTML | v2.1.1, `81d1d717d195e95ae6b0765e7a47214bb5534ad6` | BSD-2-Clause | needed |
| Chapbook, `klembot/chapbook` | story engine | 2.3.1, `6192d1ce1b2304de6f3fde590fa400c0664b5ea0` | MIT | needed while a renderer uses it |
| Twine, `klembot/twinejs` | editor for people | 2.12.1, `4ebcce6a69c62b1c4b51bb76f2b7ac51dd84d9d2` | GPL-3.0 | not needed |
| Twine specifications, `iftechfoundation/twine-specs` | the meaning of Twee 3, of the HTML and of a format | `74b3d895651a29aa47d0ce9244eddf3ba4478058` | none reported | cited and linked, never copied [OB24] |
| Extwee, `videlais/extwee` | an alternative compiler | v2.4.2 of 2026-11-20 | MIT | not used. The first to try if Tweego has to be replaced [S16] |

Sources: [S4] [S5] [S6] [S7] [S16].

Two facts weigh on the compiler. Its last release is of 2020-02-25, the last commit of its `master` of 2021-02-16 and of its `develop` of 2024-06-15 [S7] [OB9]. Its release files are listed with a size and without a digest [OB8]. The binary on gaia reports the release's commit [S8]. So the lock carries a digest we measure ourselves, and the contract of 04 is written so that another compiler can take its place.

## The lock

`companion-toolchain.lock.json`, at the root of the format's folder.

```json
{
  "schema": "miadi.companion-toolchain-lock/1",
  "lock_version": "0.1.0",
  "complete": false,
  "pins": [
    { "pin_id": "tweego@2.1.1", "role": "compiler",
      "upstream": "https://github.com/tmedwards/tweego",
      "commit": "81d1d717d195e95ae6b0765e7a47214bb5534ad6",
      "licence": "BSD-2-Clause", "needed_on": "headless",
      "artefact": "tweego", "platform": "linux-x64",
      "sha256": "7270b8827c6f079d4429d328af347714bb226dc42a4b7a1f4a3afaf41d833066",
      "measured": "gaia, 2026-12-22, on the installed binary" },
    { "pin_id": "chapbook@2.3.1", "role": "story_format",
      "upstream": "https://github.com/klembot/chapbook",
      "commit": "6192d1ce1b2304de6f3fde590fa400c0664b5ea0",
      "licence": "MIT", "needed_on": "headless",
      "artefact": "format.js", "bytes": 158285,
      "git_blob": "8b0e3729a0bbdf2555936cf50ba52199a25021f9",
      "taken_from": "klembot/twinejs 2.12.1, public/story-formats/chapbook-2.3.1/format.js",
      "sha256": null }
  ]
}
```

- `complete` is true when every pin a build uses has a `sha256` measured on the file itself. A build with an incomplete lock stops (guard on `Checked` to `Compiled` in [`companion-build.smdf.json`](./companion-build.smdf.json)).
- The digest of the gaia binary describes that binary. Whether it is the file of the official release is a check of slice L1: V6 in [`05-export.md`](./05-export.md).
- `git_blob` lets the first download be compared with what GitHub serves, before our own `sha256` is written.
- A lock version is never edited once a receipt names it. A change is a new version.
- Two roles are recorded and not pinned: the runtime of the commands, and the probe that measures the film's length. The receipt gives their versions ([`08`](./08-distribution-and-handoff.spec.md)).
- A licence is copied beside each distributed file, with its notice. The licence audit lists every pin with `needed_on` other than `nobody`.

## Where the files live on a host

| what | where |
|---|---|
| the commands, each lock, and the archives of its tools, unused until installed | `/usr/lib/miadi-twine/`, `/usr/share/miadi-twine/<lock version>/`, placed by the package |
| our tools and formats | `/var/lib/miadi-twine/<lock version>/`, one folder per lock, placed by `companion install` |
| the lock in use | `/etc/miadi/companion-toolchain.lock.json` |
| the formats folder the compiler reads for a companion | the lock's own folder, given by `TWEEGO_PATH` to that one command |

- **Behavior** The variable is set for the command and not for the shell. gaia has none set today [OB22], and a story that is not a companion keeps finding what it found before.
- **Behavior** Chapbook 2.3.1 is not placed among the installed formats. The compiler takes the greatest version with the same major number [S7] [OB2], so a new file in that folder can change how another person's story is built (K9).
- **Behavior** The build names the format and its version in the story, and compares the version the compiler wrote into the page with the lock. A difference stops the build.

## The editor, for people who want it

- A person may use the Twine they already have. Twine 2.12.1 repairs a story at import: when it lacks the format a story asks for, it gives the story a compatible version or the person's preferred format, and says so only in its console [S4] [OB27]. So a story can come back with another format than it left with. Read-back lists that change and does not keep it ([`07`](./07-agent-skills-and-doctor.spec.md)).
- The source of the editor can be pinned in jgwill/Miadi as an optional submodule, by the Factory's own convention: `update = none` in `.gitmodules`, so a clone does not fetch it, and a `.miadi-pin` file that names the commit, the version and the reason [S13]. The proposed path is `runtime/twinejs` (H5).
- That pin holds no change of ours. The editor is GPL-3.0 [S4], and nothing here distributes it.
- To fetch it: `git submodule update --init --checkout runtime/twinejs`. To take the pin away: remove the path from `.gitmodules` and the index in one commit. No other part of the Factory reads it.

## Release file or source build

The issue asks for the comparison. It is made in L1 on a disposable container, and its result is a row per tool.

| compared | release file | built from source at the pinned commit |
|---|---|---|
| what is trusted | the upstream account that published it | the source we can read, and our builder |
| what is recorded | our digest of the file | our digest of the result, the builder's version |
| what a host needs | nothing more | a Go toolchain for Tweego, Node.js for Chapbook, on the builder only |

HYPOTHESIS: a build of Tweego at the pinned commit gives a binary that compiles the fixtures to the same bytes as the release. Settled by building both in L1 and comparing the pages.

## Install, update, rollback

**`companion install --plan`**
- **Behavior** Prints each file, its digest, its size, its place, and what is left alone. Changes nothing. The plan has an identifier. It says which account would place the files, because the folders above belong to the system.

**`companion install --plan-id <id>`**
- **Behavior** Runs that plan and no other. Compares each digest before placing the file. A difference stops everything before anything is placed. It then writes `/var/lib/miadi-twine/baseline.json`: the digests of the formats and books that were there before.
- An update is an install of another lock beside the first. `/etc/miadi/companion-toolchain.lock.json` moves last.
- **Rollback** puts the earlier lock back in that place. Its folder was never removed: the package does not own it, so a package upgrade leaves it in place.
- The doctor runs after each of the three, and compares the existing formats and books with the baseline.

On a real host the owner sees the plan and agrees (K10). In a clean container the test agrees by itself, because nobody lives there.
