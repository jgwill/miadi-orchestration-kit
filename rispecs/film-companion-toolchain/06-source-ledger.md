# 06 Source ledger

> Every source this family drew on, what it supports and how far it is trusted. Every observation made on the way, numbered when it was seen, and what became of it. All readings are of 2026-12-22 unless a row says otherwise. This repository was read at `6395078`, jgwill/Miadi at `4c5c003e`. The codes S and OB are local to this folder.

**Confidence.** *High*: read or measured directly for this work, on the surface that decides. *Medium*: read through one step, a description or another person's report. *Low*: relayed or produced by a machine and not checked.

Upstream repositories were read through GitHub's API. No upstream file was downloaded or installed.

## Sources

| | source | supports | confidence |
|---|---|---|---|
| S1 | jgwill/miadi-orchestration-kit#257 and its comment of 2026-12-18 | the outcome, the work packages, the tests, the proposals P1 to P3 | high for what is asked. Its survey of the host `hu` (2026-12-17): medium, that host was not visited |
| S2 | jgwill/Miadi#1309 and `rispecs/film-companion/` in jgwill/Miadi, written in the same session | the manifest, the checks, the viewer, the frame | high |
| S3 | `https://llms.jgwill.com/llms-rise-framework.txt`, version 2.5.1 of 2026-12-06 | the phases, the files, the citation gate | high |
| S4 | `klembot/twinejs` at 2.12.1, `4ebcce6a`, and its `repair-story.ts` | GPL-3.0, the Chapbook 2.3.1 file it carries (blob `8b0e3729`, 158,285 bytes), and what the editor does with a format it lacks | high for the source. The editor was not opened |
| S5 | `klembot/chapbook` at 2.3.1, `6192d1ce`, its state source and its guides on custom inserts, on continuity and on JavaScript in passages | MIT, how an insert is defined, when the state is saved, what a passage can run | high |
| S6 | `iftechfoundation/twine-specs` at `74b3d895`: Twee 3 v3.0.2, HTML output, story formats | the story's identifier and data, the shape of a format, how versions of a format replace each other | high |
| S7 | `tmedwards/tweego` at v2.1.1, `81d1d717`, `formats.go`, its releases and its branches | BSD-2-Clause, how a format is read and chosen, what a release lists, the dates of the last work | high |
| S8 | the compiler installed on gaia, in the home folder of one account: version text, SHA-256 `7270b882…1d833066`, its list of formats, the shell's environment, the owner of `/etc/miadi` | what one host has | high, for gaia |
| S9 | a scratch trial on gaia with that compiler: a two-passage story asked to compile with Chapbook 2.3.1, then with a format of a few lines in a separate folder, twice, then turned back into Twee | the refusal, the separate folder, equal bytes, the way back | high for this version on this host |
| S10 | `skills/miadi-chronicle-to-twine/SKILL.md` and `skills/miadi-chronicle-twine-style-signature/SKILL.md` | how an episode's book is made, the donor file, the Harlowe collisions | high |
| S11 | jgwill/Miadi `packages/passages/`, its rispecs, and `passages --help` on gaia | sketch and validate, the stamp, the contracts that name `tweego` | high |
| S12 | `packages/miadi/deb/`: `AGENTS.md`, `README.md`, `LICENSE`, `build.sh`, and the control file of `miadi-chronicle-client` 0.1.8 | how a package is tested and published, what the client holds, the MIT licence of the kit's packages | high |
| S13 | jgwill/Miadi `.gitmodules`, `runtime/*.miadi-pin`, `skills/miadi-submodules/SKILL.md` | the convention for someone else's source | high |
| S14 | `claude/miadi-chronicle-episode-kit/skills/`, `codex/miadi-chronicle-episode-kit/skills/`, `AGENTS.md`, and the links of `~/.agents/skills` on gaia | how a skill reaches each harness | high |
| S15 | jgwill/Miadi `packages/story-format/package.json`, 0.1.0 | what that package is | high |
| S16 | `videlais/extwee`, its description, licence and latest release | an alternative compiler exists and is maintained | medium. Its output was not tried |
| S17 | WHATWG HTML, web storage | a document with an opaque origin gets a `SecurityError` | high. Seen in two browser engines by the other family |
| S18 | six runs of `smcx decide` on [`companion-renderer.dmdf.json`](./companion-renderer.dmdf.json) with made-up inputs, written to a scratch ledger | each rule gives its outcome | high for the table. It says nothing of a renderer |
| S19 | the formulation of 2026-11-30, as relayed by the session brief | that an earlier text exists. No rule rests on it | low. The original was not found on gaia |
| S20 | walk 2612050753, Episode 257 (miadi-chronicle://257), its registration | that the walk exists and is an ancestor by the brief. No rule rests on it | low. Its headings were read by a machine, marked unverified |
| S21 | the published stories of the library on gaia, counted by the format each names | Harlowe for nearly all, Chapbook for one | high, for gaia. Only the format was read |
| S22 | GitHub's repository records | the licence reported for each repository | high for what GitHub reports |
| S23 | search for `tweego`, `storyFormat(`, `chapbook` and `companion-toolchain` over this repository, this folder excepted | one skill, `miadi-chronicle-to-twine`, names one of them. No lock, format or companion build | high for this repository |
| S24 | a second reading of both pull requests, by an agent that had written neither, kept in Episode 587 (miadi-chronicle://587) and received on 2026-12-22 | ten findings, each checked again here in the files before anything changed | high for what the two texts said |
| S25 | the study "The Miadi story format ships inside the orchestration kit", prepared by Claude in a conversation with Guillaume for Episodes 120 and 39 (miadi-chronicle://120, miadi-chronicle://39), 2026-12-24 | that the first renderer ships under our own name, what ships for it, and the places proposed | high for what is asked |
| S26 | the study "A Miadi story format for film companion books", same author and day, Episode 39, with the code in its appendix | reported, not verified here: Chapbook 2.3.1 under another name, with one insert, walked a two-passage story in jsdom without an error. Twine, a real browser, a phone and a real film were not tried | medium. The report was read, the trial was not run again |
| S27 | `klembot/chapbook` at 2.3.1, `6192d1ce`, read on 2026-12-24: `scripts/website.mjs`, `package.json`, `src/runtime/index.ts` and `index.html`, `story/story.ts`, `state/state.ts`, `extensibility.ts`, `display/events.ts`, `template/`, `src/twine-extensions/` | how its `format.js` is made and with which fields, when its engine starts, when a story's script runs, what it evaluates as code, what its editor part offers, its declared dependencies | high for the source. The built file is S31 |
| S28 | `klembot/twinejs` at 2.12.1, `4ebcce6a`, read on 2026-12-24: the help pages on adding, versions and extensions of story formats, and the code that adds, keeps and loads one | how a person adds a format, what Twine keeps of it, when it moves a story to a newer version. Its help and its code differ on two points [OB41] [OB42], and the code is followed | high for the source. The editor was not opened |
| S29 | Guillaume, 2026-12-24, received as a steering correction by the authoring session: "it feels like there's something that goes in the kit itself for the format. So I want to make sure that this is clear in what we're delivering here." and, to the change proposed, "Update the specification" | that the kit carries a named story format, and that this folder says so | high |
| S30 | a second reading of `0966242` here and `efe85b7e` in jgwill/Miadi, by an agent that had written neither text, asked by Guillaume and received on 2026-12-24 as a steering correction in two parts | fifteen points, each checked at its source before anything changed. Its trials in jsdom, with the evaluation of text refused, are reported and were not run again here | high for the points. Medium for the trials |
| S31 | `format.js` of Chapbook 2.3.1 as `klembot/twinejs` 2.12.1 carries it, its bytes read through GitHub's interface on 2026-12-24, not run and not kept | 158,285 bytes, the git blob and the SHA-256 of the lock. Its `source` is 144,237 bytes, and 164,286 once written in the frame's attribute. It names `logo.svg` as its image. `{{STORY_DATA}}` comes after its module | high |

## Observations

| | observed | became |
|---|---|---|
| OB1 | Asked for Chapbook 2.3.1, the compiler on gaia stops with exit code 1 and lists the formats it has | used: 01, 02, SPEC |
| OB2 | The compiler takes the greatest version it finds with the same major number | used: 02, 03, the fourth scenario of SPEC |
| OB3 | The compiler takes a format's description from the text of its file, as JSON, without running it | used: 04 |
| OB4 | A format in a folder named by `TWEEGO_PATH` compiles, and the installed ones are still listed | used: 03, 04, SPEC |
| OB5 | Two runs on the same story gave the same digest | used: 04, SPEC |
| OB6 | A page turned back into Twee has the same words, with a size and a zoom added | used: 07, read-back |
| OB7 | Text that looks like Harlowe code goes through the compiler unchanged | used: 04, the text rule and a fixture |
| OB8 | The release files of Tweego are listed with a size and without a digest | used: 03, V6 |
| OB9 | Tweego's last release is of 2020-02-25, the last commit of `master` of 2021-02-16, of `develop` of 2024-06-15 | used: 03 |
| OB10 | Twine 2.12.1 carries the Chapbook 2.3.1 file in its own repository | used: 03, the pin's `taken_from` |
| OB11 | Two routes build an episode's book, a donor file and a compiler. Neither records the engine's digest | used: 01, SPEC |
| OB12 | On gaia and on `hu`, the command `twine` uploads Python packages | used: 07, the doctor |
| OB13 | Twine lists the HTML files of its Stories folder when it starts | used: H8, a companion is never written there |
| OB14 | `@miadi/story-format` is not a Twine story format | used: 01 |
| OB15 | Chapbook saves its state in the browser unless told otherwise | used: 04 |
| OB16 | A Chapbook insert's name holds a space, and an insert is defined before the passage that uses it | used: 04 |
| OB17 | The Twine specification says that a newer minor version of a format replaces the older one. The code of 2.12.1 does it only for the formats Twine brings [OB41] | used: 03, 04, the version rule |
| OB18 | GitHub reports no licence for this repository, while its package folder and one Twine skill declare MIT | used: H9 |
| OB19 | One published story of the library on gaia already names Chapbook | used: K9 and DR5, a new Chapbook is not placed among the installed formats |
| OB20 | The package rule says finishing is publishing, and the issue says no release without the owner's approval | used: 08 |
| OB21 | `rispecs/README.md` describes packets with `03-specify.md`, `04-export.md` and `05-source-ledger.md` | parked: this folder uses the names of RISE 2.5.1. The text of the index is for the kit's keepers |
| OB22 | `TWEEGO_PATH` is not set on gaia | used: 03 |
| OB23 | `rispecs/` had 32 warnings of the layout checker before this folder existed | parked: other folders, out of scope. The counts are in STATUS |
| OB24 | GitHub reports no licence for the Twine specifications | used: 03, cited and never copied |
| OB25 | A second compiler, Extwee, released a version on 2026-11-20 | used: 03 |
| OB26 | The record of a decision that asks no question still names the transport `engine` | parked: a label of that tool, in jgwill/smcraft. Nothing was sent |
| OB27 | Twine 2.12.1 gives a story another format when it lacks the one asked for, and says so only in its console | used: 03, 07, read-back |
| OB28 | Chapbook runs what follows a `[JavaScript]` line in a passage | used: 04, the lint of a returned story and a fixture |
| OB29 | The receipt was described by a table of fields, without a shape, and one digest name covered two different contents | used: 08, the two schemas, the examples |
| OB30 | Twine looks for a replacement format with `^` and the version the story asks for. For 0.1.0 that accepts 0.1.1 and not 0.2.0 | used: 04, the first version given to a person is 1.0.0 |
| OB31 | Twine adds a format by an address typed in a field. There is no file to pick, and a local file is given as a `file://` address. S25 says "from its file or its address" | used: 03, where the source reading is kept |
| OB32 | Chapbook's file holds an editor part, `hydrate`, beside the engine. Its toolbar offers JavaScript, CSS, embeds and bold | used: 04, left out of our format, as S26 did |
| OB33 | Chapbook's build writes no licence field in `format.js` | used: 03, 04, the notice inside our file |
| OB34 | The insert tried in S26 draws a player in the story. In a companion the page holds the film, and the frame's policy lets the story load nothing | used: 04, not taken. `{miadi return}` asks the page instead |
| OB35 | The text of 2026-12-22 named four inserts and did not say where the story holds them | used: 04, the last line of a passage |
| OB36 | S26 started the format's script by hand in its simulated page, so the order in which a browser runs it was not shown | used: 04, V18 |
| OB37 | S25 lets a person begin a book in Twine from the starter. Here a companion starts from a manifest | used: 04, the starter is for learning the format, K7 stands |
| OB38 | Chapbook evaluates an insert's argument as JavaScript. Where a policy refuses that, the insert stays as typed. An insert without an argument is drawn, and receives its whole text | used: 04, how the inserts are written |
| OB39 | Chapbook creates `engine` when its module starts, announces the first passage inside that module, and draws it right after. A plain script runs too early, and a second module too late | used: 04, what our script waits for |
| OB40 | Tweego and Twine always write a script element for the story, empty or not, and Chapbook evaluates it. Under the frame's policy the page then shows an error | used: 04, V18 |
| OB41 | Twine 2.12.1 removes an older version only among the formats it brings, and changes a story's format only when the version it names is absent. Its help says that both happen for every format | used: 03, 04, 07 |
| OB42 | In Twine 2.12.1, Add adds a format as soon as its file is read. Its help describes a preview first | used: 03 |
| OB43 | The page of the example receipt was smaller than the engine alone | used: the example, with an invented size above it |
| OB44 | The lock and the ERD did not agree on the licence and on `built_from` of our format | used: 03, the ERD |
| OB45 | Chapbook's file names an image that lies beside it | used: 04, ours names none |
| OB46 | Nothing in the format was named for the label, the open question and the messages of the other family's 04 | used: 04, the table and the inserts |

Balance: 46 observed, 43 used, 3 parked, 0 dropped.
