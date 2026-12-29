# Status

As of 2026-12-26. **The story format, the command `companion` and the package are built and tested. So is the skill, since 2026-12-29. The page that holds the film beside the book, the other two renderers and the measures are not.** This repository was read at `6395078` on 2026-12-22, and Chapbook and Twine again on 2026-12-24.

## By phase

| phase | state | file |
|---|---|---|
| R Reverse-engineer | done | [`01-reverse-engineer.md`](./01-reverse-engineer.md) |
| I Intent | done | [`02-intent.md`](./02-intent.md), [`film-companion-toolchain.kin.md`](./film-companion-toolchain.kin.md) |
| S Specify | done, six held decisions stay open (H5 to H10) | [`SPEC.md`](./SPEC.md), parts 03, 04, 07, 08, six drawings and their system |
| E Export | done. No HTML mockup: this part designs commands and files, and no screen of its own | [`05-export.md`](./05-export.md), the rows of `rispecs/README.md` and `.miadi/capabilities.jsonl` |
| Return | not run. It waits for slice L3 | |

## Built and not built

| | state |
|---|---|
| the lock | complete, three pins with their digests |
| the shapes of the receipt and of the audience answer, one example of each | written, and valid. The example's Twee, page, track, lock and tests do not exist |
| `companion book`, `lint`, `check`, `install`, `doctor` | written, with LN1 to LN8, C1 to C13 and PA1, PA2, PA3, PA5 |
| `discover`, `scaffold`, `build` with its receipt, `preview`, `read-back`, `packet` | not written |
| fixtures | the example with a film drawn by a script, the words that look like code, and the other family's example. The refused cases are made in the tests from the example, one per check |
| the story format Miadi Companion 1.0.0: `format.js`, `GRAMMAR.md`, the starter | built |
| the three renderers | the first draws a book alone, and answers the page's messages in its frame. The page itself and the two others are not written. Nothing is measured |
| the decision on the renderer | the model is valid and its table was tried on made-up inputs. No real run |
| the skill and its links | written on 2026-12-29, `skills/miadi-film-companion/`, linked by the server plugin 0.3.107. It teaches the five commands that exist and names the six that do not |
| the package `miadi-twine` 0.1.0 | built, installed in a clean Ubuntu 22.04 and 24.04, not published |
| the editor's pin in jgwill/Miadi | not proposed there yet, H5 |

## Tried

In a scratch folder on gaia, with the compiler already installed there [S9]. Nothing was placed outside that folder.

| tried | result |
|---|---|
| a story that asks for Chapbook 2.3.1 | refused, exit code 1 [OB1] |
| a story that asks for a small format of ours, in a separate folder | compiled, and the installed formats were still listed [OB4] |
| the same story twice | the same digest [OB5] |
| the page turned back into Twee | the same words [OB6] |
| the decision table on six made-up sets of results | the six outcomes of 04 [S18]. The same six again on 2026-12-24, with version 0.1.3 |

## Built, 2026-12-26

Asked by Guillaume on 2026-12-25: a story format of our own for Twine, installed with the kit, and a book that an agent builds from the same source.

| tried | result |
|---|---|
| the two files of the lock, fetched in a disposable container | the digests of the lock, Tweego's from its release archive (V6), Chapbook's from the commit of Twine 2.12.1 (V8) |
| `format.js` built in that container and on the host | the same bytes. Chapbook's source is unchanged without our two blocks |
| Twine 2.12.0 with a home folder of its own (V17) | the format is added by a `file:` address, its ten other formats stay, the book is imported and its details name Miadi Companion 1.0.0. The page it plays and the page it publishes are the same file, and that file passes the walk |
| the walk, in Chromium 159, Firefox 161 and WebKit 26 (V18) | twelve steps, all passed: each page is drawn and no wider than the window, the film opens in another tab at the scene, the way back, the place kept after a reload and in a new tab, the keyboard alone, no request but the film's. Then the same story in a frame with `sandbox="allow-scripts"` and the policy of I4: our inserts are on the first passage, the four messages answer, and nothing is refused |
| words that look like code, in French (V16, first half) | drawn as written in the three browsers |
| the package in a clean Ubuntu 22.04 and 24.04 | an account without rights builds the starter, byte for byte. A plan and a doctor change nothing. A removal keeps the format, a purge takes it away |

**Found by these walks, and repaired:** our options, set too early, replaced the reader's kept place. A state that held a null stopped Chapbook when a reader started again. Chapbook's sign for a delayed text asked for an image that the frame refuses. Special characters in a link's words were shown as their numbers.

**Seen and not explained:** WebKit's page process crashed at the loading of a page in three of about ten walks, while the host was very busy. The same walks passed when run again, and 12 openings each of a book, of a plain Chapbook story and of an empty page gave no crash. Firefox once ran out of time in the same conditions, and passed with more.

**Not tried:** Twine 2.12.1 and Twine in a browser, a real phone, a screen reader, the film signed in from a book, C11 with an answer of the platform.

**For a phone.** The book is one page and needs nothing installed. It was walked at 390 and 400 px, and its controls are 34 px high or more. A phone needs an address or a way to open the file in its browser: a mail or a message may show it in a preview without scripts or storage. The film asks the phone to be signed in, once.

**For the other family.** The manifest has no field for a title a reader sees: `--title` gives it, and it is not in the reader's form. The messages have none by which a page of the book asks the film to play from a moment.

## Checks on this folder

| check | result |
|---|---|
| `check_system` on [`film-companion-toolchain.sysdf.json`](./film-companion-toolchain.sysdf.json) | 0 error, 0 warning, 6 members, all scenario paths accepted |
| `validate_decision_model` on [`companion-renderer.dmdf.json`](./companion-renderer.dmdf.json) | valid |
| `rispecs_layout_check.py` on the repository, before | 2 folders, 0 error, 32 warnings, 0 info |
| the same, after | 2 folders, 0 error, 32 warnings, 0 info: unchanged |
| findings on `rispecs/film-companion-toolchain/` | none, in the default listing or with `--all` |

## Citation gate

Run on 2026-12-22, before the pull request. A second agent, which had not written the text, read the folder against its sources, replayed the compiler trials and read the upstream records. It returned 25 findings. The ones about upstream, licences and this repository were checked again at their source by the session that wrote the text, and all 25 led to a change, two of them in the other family. The ones that changed the design:

| found | now |
|---|---|
| read-back would have refused the script the build itself writes for Chapbook | it refuses a script this build did not write, by digest (04, 07) |
| the page would have carried the sources it must leave out | it holds the manifest as its audience receives it, and PA1 compares that form (04) |
| the text said that Twine tells a person when it lacks a format | it changes the format by itself [OB27]. Read-back lists the change |
| the package placed tools before the owner had read a plan | the package brings them unused, `companion install` places them (03, 08) |
| ME8 made L3 and L5 wait on each other | ME8 is measured in two containers in L3 |
| no rule refused an empty passage | LN8 |

The numbered observations balance: 46 observed, 43 used, 3 parked, 0 dropped ([`06-source-ledger.md`](./06-source-ledger.md)). Every `[S…]` and `[OB…]` used is defined, checked by a script. No secret, private address or walk content is in the folder. The corrected text was read again by its authoring session and not by the second agent.

## Second reading

2026-12-22. An agent that had written neither text read both pull requests and returned ten findings [S24]. Each was checked again in the files by the authoring session. H5 to H10 stay open. The other family's `STATUS.md` holds the whole table and what was tried on the examples. What changed here:

| | now |
|---|---|
| F1, F2 | the build writes `authors/` and `reader/`, and everything a reader gets is made from the reader's form (04, 07) |
| F3 | [`companion-receipt.schema.json`](./companion-receipt.schema.json), one name per digest, one result per check and per test (08), the ERD and `CompanionBuild` |
| F4 | the story of a format is put inside the page (04) |
| F5 | [`companion-audience.schema.json`](./companion-audience.schema.json), bound to the manifest and the film by digest (08) |
| F6 | the links block, the encoding table and its way back, the track's cues, what `--take` refuses (04, 07) |
| F7 | L2 starts from the two examples (05) |
| F8 | "a required measure is missing", two containers in L3, a real host in L6, L4 waits for H7 (04, SPEC). The table of the decision keeps its conditions and outcomes. One label changed, version 0.1.2 |
| F9 | `companion packet` takes the question and writes a draft (07) |
| F10 | the skill opens by saying what it is not (07). H1 and H6 are asked together (08) |

## The story format named, 2026-12-24

Asked by Guillaume that day [S29]: "it feels like there's something that goes in the kit itself for the format. So I want to make sure that this is clear in what we're delivering here." To the change proposed to him by Claude in their conversation, he answered "Update the specification".

| | before | now |
|---|---|---|
| the first renderer | "a Chapbook extension", added by each story's script. Twine showed "Chapbook" | Miadi Companion, a story format of the kit with Chapbook's engine inside. The story holds no code (04) |
| the third renderer | "a story format of our own" | "an engine of our own" (04, SPEC, the decision, the ERD, the receipt) |
| what ships | the format was not among the pieces | first in 05, 08, SPEC and README, with its place, its grammar page and its starter |
| the lock | two pins | a third one for our `format.js`, built from the engine's (03) |
| a person's Twine | nothing to add | they add the format once, by its address, before they open a story (03) |
| a story that comes back | a script was compared with the build's | any script or stylesheet is refused (04, 07) |
| the receipt | `renderer` alone | `story_format` beside it, and the schema refuses a pair that does not agree. The example is now one of Miadi Companion, with invented digests |
| H6 | the package and the command | the format's name too |
| H7 | | says that no Miadi format ships if the page without an engine is kept |

The measures, the order of the rules, their conditions and the identifiers of the outcomes did not change.

Where a study and the sources differ, the sources were followed: how a person adds the format [OB31], the insert that draws its own player [OB34], and a book begun in Twine without a manifest [OB37]. The trial reported in S26 was not run again here.

| check, 2026-12-24 | result |
|---|---|
| `check_system` | 0 error, 0 warning, 6 members, every scenario path accepted |
| `validate_decision_model` | valid, version 0.1.3 |
| `rispecs_layout_check.py` on the repository | 2 folders, 0 error, 32 warnings, 0 info: unchanged, none on this folder |
| sources and observations | every code used is defined. 37 observed, 34 used, 3 parked, 0 dropped |
| the example receipt | valid. Five receipts whose renderer and format name disagree, or that lack the name, are refused |
| the examples of the two families | the results of 2026-12-22, unchanged |

## Second reading of the format, 2026-12-24

Asked by Guillaume. An agent that had written neither text read this folder at `0966242` and the other family at `efe85b7e`, and returned fifteen points [S30]. Each was checked at its source by the authoring session before anything changed. All fifteen held. Points 4, 5, 7 and 15 are the other family's, and its `STATUS.md` has them.

| | found | now |
|---|---|---|
| 1 | the inserts took an argument, which Chapbook evaluates as JavaScript and the frame's policy refuses | the id is part of the insert's name. The policy is not widened (04) [OB38] |
| 2 | the block could not reach the engine as described, and an empty story script shows an error under that policy | one plain script that waits for the first passage to be announced, and V18 names the frame and the error (04, 05) [OB39] [OB40] |
| 3 | Twine keeps an older version that a person added, and does not move their stories | said as the code does it (03, 04, 07) [OB41]. The version rule stays |
| 4 | the kin file spoke of no change on the other side | it says that the other family notes the new field |
| 6 | nothing in the format was named for the label, the open question and the messages with the page | a row and two sentences (04) [OB46] |
| 8 | H6 in the kin file did not hold the format's name | it does |
| 9 | this file counted one digest to measure where two were missing | Chapbook's was measured here from the bytes GitHub serves, and is the one the reader gave. One is left, ours |
| 10 | the example's page was smaller than the engine | an invented size above it [OB43]. The example's pin of Chapbook has the measured digest |
| 11 | Chapbook's file names an image our folder lacks | ours names none (04) [OB45] |
| 12 | Add shows no preview, and a file address serves the desktop application only | both said (03) [OB42] |
| 13 | the lint named one of the things Chapbook evaluates | it names four (04) |
| 14 | the lock and the ERD did not agree on `licence` and `built_from` | `undecided` while H9 is open, and one pin as a text (03, the ERD) [OB44] |

**One small difference with the reading.** It gives 144,223 for the engine's size. That is a number of characters. In bytes it is 144,237 [S31].

**Reported and not run again here:** the reader's trials in jsdom, where the evaluation of text was refused and the seven passages of the example were drawn. **Not tried by anyone:** a real browser, Twine, a phone.

| check, after these corrections | result |
|---|---|
| `check_system` | 0 error, 0 warning, 6 members, every scenario path accepted |
| `validate_decision_model` | valid, version 0.1.3, not changed |
| `rispecs_layout_check.py` on the repository | 2 folders, 0 error, 32 warnings, 0 info: unchanged, none on this folder |
| sources and observations | every code used is defined. 46 observed, 43 used, 3 parked, 0 dropped |
| the examples of the two families | valid, with the digests of the files. The refusals of 2026-12-22 and of the table above are the same |

## Corrections

**2026-12-22, 18:45, from Guillaume.** The order in [`05-export.md`](./05-export.md) named, as a step still to come, a person who says they watched v4 of the Episode 583 film. Guillaume had watched it and validated it on 2026-12-15, verdict great. Jerry's own watching is a separate matter and is still awaited. The other family's `STATUS.md` holds the whole correction.

The cause is an empty field read as a fact. So `companion discover` answers "no record" where a film's sheet has none, and never "not watched" ([`07`](./07-agent-skills-and-doctor.spec.md)).

## Open

- H5 to H10, in [`SPEC.md`](./SPEC.md).
- V7, V9 to V12, V14 and the second half of V16, in [`05-export.md`](./05-export.md).
- The host `hu` was not visited. What is said of it is the survey of 2026-12-17.

## The skill, 2026-12-29

Asked by Guillaume, for jgwill/miadi-orchestration-kit#257. Tried on gaia with Claude Code and a test plugin that held this skill and `miadi-chronicle-to-twine`, with no other setting.

| tried | result |
|---|---|
| "Make a companion for the film in the folder" (V11, first half) | the agent loaded `miadi-film-companion` |
| "Turn Episode 14 of the chronicle into a Twine book" (V11, second half) | the agent loaded `miadi-chronicle-to-twine` |
| a folder with a film of 20 seconds, its cue file and its author's notes, and nothing else said of the command | a manifest of two pages, passed at its first check: 25 checks, C11 not taken. The book was built. The test was stopped at 280 seconds, before the agent's last words |
| what that agent looked for in the package's source | the address a source may have, and where the button opens. Both are now in the skill |

**Not tried:** Codex, a clean container, which slice L5 asks for, and a film of an episode.

## The keyboard after a page turns, 2026-12-29

Asked by Guillaume, after the study `twine-story-formats` (jgwill/Miadi#1500). Miadi Companion 1.2.0, `miadi-twine` 0.2.5.

| measured on the book "Not sure" | 1.1.3 | 1.2.0 |
|---|---|---|
| a page opened from "All the scenes" by keyboard, then Tab, in Chrome | the list at the foot again. In a frame, the Tab after it leaves the book | the first control of the new page |
| a page opened from a link in the text, then Tab | the first control of the new page | the same |
| the same two in WebKit | the first control of the new page | the same |
| the height of a link in a line of text | 20 px | 26 px, and the lines stay where they were |

The study said that a reader starts again from the top after each turn. The fault is narrower: it is in Chrome, after a page opened from the foot. The walk has four steps more, and all four fail on the book as it was with 1.1.3.

**Heard with a screen reader for the first time**, Orca 43 in a disposable container, in Chromium and Firefox, by the words it logs and not by a person:

- When a page turns, Chapbook has the whole page read aloud (`aria-live`). In Chromium, Orca says its parts in disorder: the links and "All the scenes" before the text. That is so in 1.1.3 and in 1.2.0, where the page's name is now said among them. In Firefox it says the first paragraph, in both.
- Turned off during the turn, it left only the name in Chromium, and nothing at all in Firefox. So it is left as Chapbook has it. To change it asks for a person who uses a screen reader.

**Not tried:** VoiceOver, NVDA, a real phone, and this version in Firefox beyond the words above.
