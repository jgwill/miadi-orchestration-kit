# Status

As of 2026-12-22, read at jgwill/miadi-orchestration-kit `6395078`. **Specified. Nothing is built, installed or downloaded.**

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
| the lock | specified, with one digest measured (the compiler installed on gaia) and one to measure |
| the shapes of the receipt and of the audience answer, one example of each | written, and valid. The example's Twee, page, track, lock and tests do not exist |
| commands, checks, fixtures | not written |
| the three renderers | not written, not measured |
| the decision on the renderer | the model is valid and its table was tried on made-up inputs. No real run |
| the skill and its links | not written |
| the package | not made |
| the editor's pin in jgwill/Miadi | not proposed there yet, H5 |

## Tried

In a scratch folder on gaia, with the compiler already installed there [S9]. Nothing was placed outside that folder.

| tried | result |
|---|---|
| a story that asks for Chapbook 2.3.1 | refused, exit code 1 [OB1] |
| a story that asks for a small format of ours, in a separate folder | compiled, and the installed formats were still listed [OB4] |
| the same story twice | the same digest [OB5] |
| the page turned back into Twee | the same words [OB6] |
| the decision table on six made-up sets of results | the six outcomes of 04 [S18] |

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

The numbered observations balance: 29 observed, 26 used, 3 parked, 0 dropped ([`06-source-ledger.md`](./06-source-ledger.md)). Every `[S…]` and `[OB…]` used is defined, checked by a script. No secret, private address or walk content is in the folder. The corrected text was read again by its authoring session and not by the second agent.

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

## Corrections

**2026-12-22, 18:45, from Guillaume.** The order in [`05-export.md`](./05-export.md) named, as a step still to come, a person who says they watched v4 of the Episode 583 film. Guillaume had watched it and validated it on 2026-12-15, verdict great. Jerry's own watching is a separate matter and is still awaited. The other family's `STATUS.md` holds the whole correction.

The cause is an empty field read as a fact. So `companion discover` answers "no record" where a film's sheet has none, and never "not watched" ([`07`](./07-agent-skills-and-doctor.spec.md)).

## Open

- H5 to H10, in [`SPEC.md`](./SPEC.md).
- V6 to V12, V14 and V16, in [`05-export.md`](./05-export.md).
- The host `hu` was not visited. What is said of it is the survey of 2026-12-17.
