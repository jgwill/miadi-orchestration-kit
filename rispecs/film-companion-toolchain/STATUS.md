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

The numbered observations balance: 28 observed, 25 used, 3 parked, 0 dropped ([`06-source-ledger.md`](./06-source-ledger.md)). Every `[S…]` and `[OB…]` used is defined, checked by a script. No secret, private address or walk content is in the folder. The corrected text was read again by its authoring session and not by the second agent.

## Corrections

**2026-12-22, 18:45, from Guillaume.** The order in [`05-export.md`](./05-export.md) named, as a step still to come, a person who says they watched v4 of the Episode 583 film. Guillaume had watched it and validated it on 2026-12-15, verdict great. Jerry's own watching is a separate matter and is still awaited. The other family's `STATUS.md` holds the whole correction.

The cause is an empty field read as a fact. So `companion discover` answers "no record" where a film's sheet has none, and never "not watched" ([`07`](./07-agent-skills-and-doctor.spec.md)).

## Open

- H5 to H10, in [`SPEC.md`](./SPEC.md).
- V6 to V12 and V14, in [`05-export.md`](./05-export.md).
- The host `hu` was not visited. What is said of it is the survey of 2026-12-17.
