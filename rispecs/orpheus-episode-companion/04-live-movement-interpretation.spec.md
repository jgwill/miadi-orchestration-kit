# Live movement interpretation — the companion's interpretation layer

Part of [`SPEC.md`](./SPEC.md). Drawing:
[`live-movement-interpretation.erdf.json`](./live-movement-interpretation.erdf.json), rendered in
[`live-movement-interpretation.erd.mmd`](./live-movement-interpretation.erd.mmd), a member of
[`orpheus-episode-companion.sysdf.json`](./orpheus-episode-companion.sysdf.json).
RISE 2.3.0. Status: **proposal with two slices built**, 2026-11-29. Asked for in the second and
third inputs of [`00-input-verbatim.md`](./00-input-verbatim.md). Grounding: jgwill/Miadi
`foundations/live-movement-interpretation/` (stub) and
`foundations/movement-capture-and-networked-musical-expression/`.

## Desired outcome

While the person moves, the companion plays with them. A model trained on that person's gestures
reads each movement frame. Its answer reaches the musical agent layer as it happens, and the music
changes in the same performance: a strike, a sustain, a section that opens, a register that shifts.
Each kind of reading comes back at the speed its use needs: a conductor's gesture in milliseconds, a
recognised phrase in seconds, a complex reading within a minute. Today a reading of the movement can
take 15 minutes, after the take. The take is still kept, so the same performance replayed gives
the same actions.

## Current reality (observed 2026-11-29)

| code | what exists | where |
|---|---|---|
| M1 | A phone sends nine-channel frames (acceleration, rotation rate, attitude) | `@miadi/termux-motion` 0.2.7 |
| M2 | The conductor hands each frame to many listeners at once: Wekinator on `/wek/inputs` (:6448), a score recorder, live meters | `@miadi/movement-conductor` 0.3.7 |
| M3 | Reading a whole score as music (dedupe, onsets, stillness cuts, sextants, heading) after the performance | `@miadi/movement-conductor/analysis`, `@miadi/ava8-measure/movement` |
| M4 | The return path from a trained model: `WekinatorOutputListener` (:12000), `LiveInterpreter`, `HeldValueGate`. 49/49 package tests | jgwill/Miadi `packages/movement-conductor/src/interpret.ts`, commit `c90c170` |
| M5 | **`@miadi/movement-interpretation` 0.1.0**, zero dependencies: providers (`KnnClassifier`, `KnnRegressor`, `DtwRecognizer`, `OutputsProvider` for a model elsewhere), `FrameWindow` (held values dropped, series or per-channel features), `MappingEngine` (rules as data, hysteresis, versions with their owner), `LiveInterpretation` (three tiers on the frames' clock, latency on the wall clock, late answers marked and counted). 10/10 tests, including a replay giving the same actions twice | jgwill/Miadi `packages/movement-interpretation/`, same branch |
| M6 | Measured with `scripts/bench.mjs` (x86_64 container, node 22): kNN over 200 examples 46 µs per frame, kNN regression 38 µs, DTW of a 2 s window against 12 templates 263 µs, features of a 60 s window 61 µs. New values arrive every 41 ms (capture of 2026-08-16) | same package |
| M7 | JamAI's analysis is audio only: `jamai-core` 0.5.0 (upstream `gmusic1007/jamai-core`, 2026-11-27) adds `listen/`. Its own timings for 140 s of audio: Demucs separation 6 min 47 s, faster-whisper lyrics about 3 min, basic-pitch melody 2 s, pyin 39 s. These are the minutes a post-take reading costs today | miadisabelle/jamai-core branch `claude/orpheus-companion-specs-g7tg4b`, `CHANGELOG.md` |
| M8 | Training happens by hand in the Wekinator application. No record names the project, its training takes, or the person's consent | no file found |

## Latency tiers

| tier | what it is for | budget | provider kind | where it runs |
|---|---|---|---|---|
| **reflex** | what a conductor does: the beat, a strike, a cut-off | 50 ms frame to action | per-frame kNN, regression, or a model elsewhere through `OutputsProvider` | the phone or eury, never a language model |
| **phrase** | a gesture recognised whole, a section that opens, a tempo that follows | 2 s | DTW over a window of seconds, windowed features | the phone or eury |
| **composition** | a complex reading of what the body has been doing: energy, form, a change of character | 60 s | an agent (JamAI, Mia) over a window of up to a minute, `M3`'s measures, `jamai-core` listen tools on the sound beside it | eury |

The budgets are `DEFAULT_BUDGET_MS` in the package and are set per performance. A reading that
comes back after its budget is still delivered, marked `late`, and counted in `stats()`, so a
session reports how often each tier kept its word. The 15-minute post-take reading becomes the
composition tier: the same kinds of reading, over the last minute, while the person performs.

## Providers: what to explore, and in what order

A provider is one way of learning and answering. All sit behind `Provider.read(input, frameAt)`.

| code | provider | runs on | tier | state | why |
|---|---|---|---|---|---|
| PV1 | built-in kNN and DTW (`@miadi/movement-interpretation`) | node anywhere, the phone included | reflex, phrase | **built** | the families Wekinator and RapidLib use, zero dependencies, trained from a handful of examples |
| PV2 | Wekinator over OSC (`OutputsProvider` + `WekinatorOutputListener`) | eury (Java desktop) | reflex | **built** (the wiring) | the person already knows it; its GUI is the fastest way to train by demonstration today |
| PV3 | an agent over the window (`Provider` returning a promise) | eury | composition | seam built | the musical agent's reading, within a minute |
| PV4 | TensorFlow.js, pure-JS CPU or WASM backend | node on the phone, no native library | reflex, phrase | to try | small MLP or recurrent models where kNN and DTW stop being enough |
| PV5 | RapidLib (`rapidlib` on npm) | node | reflex, phrase | to try | Wekinator's own JS sibling (kNN, MLP, DTW). Last updated 2018: a reference to compare against, not a dependency |
| PV6 | a Python service on eury (scikit-learn, River for online learning, onnxruntime) | eury | phrase, composition | to try | the wider model family; whether any of them installs in Termux is unverified |

**Explored right away, with no person in the loop:** PV1 against PV4 on the same recorded scores.
A score is replayed through each provider, and its labels, its actions and its timings are compared,
with `scripts/bench.mjs` run on the phone. The person is asked only when a provider is to be
**kept**, or when a model is trained on a new person's body.

## L5: two speeds, one owner

A language model cannot answer every 41 ms. So the per-frame decision is the **mapping**: rules
from named outputs and labels to actions (`MappingEngine`). The musical agent (JamAI, or Mia)
**owns** it, reads the composition tier's readings, and replaces the mapping at the speed of music:
per section, per phrase, or when the person asks. Every version is kept with its owner and a note.
Nothing the agent decides blocks the reflex tier.

| action kind | from (example rules) | what the music does |
|---|---|---|
| `strike` | a named output crosses its threshold upward | a note or chord sounds |
| `sustain` | an output rule with `hold`: `start`, then `release` under the hysteresis level | the sound is held |
| `open-section` | a recognised gesture, or a stillness span ending | the next section begins |
| `register-shift` | the composition tier names a change of character | the arrangement moves, never into the person's void band |
| `tempo` | a pulse gesture, or the onset rate over a window | the tempo follows |

The names are examples. The person names outputs and gestures when they teach them.

## Contract

1. **Live, not after.** Each tier delivers when its answer arrives. A measure that needs the whole
   take stays in the analysis subpath, off the live path.
2. **Held values never count.** Every tier drops a frame equal to its predecessor first.
3. **Each tier keeps its word or says so.** Latency is recorded for every reading and action. A late
   answer is marked and counted, never hidden.
4. **The same performance twice.** Scheduling follows the frames' clock, so a replayed score gives
   the same actions. That is how a mapping or a provider is rehearsed.
5. **The model is the person's.** A trained model names whose gestures it learned, its training
   takes, and the consent entry that allows it to be kept. It is not used to read someone else.
6. **The meaning is the person's.** Output and gesture names come from the training.

## Next steps

| code | step | where |
|---|---|---|
| A1 | Release `@miadi/movement-conductor` (with `interpret.ts`) and `@miadi/movement-interpretation` 0.1.0 | jgwill/Miadi release through `miadi-factory-delivery` |
| A2 | Run `scripts/bench.mjs` on each eury phone in Termux, and record the figures in M6 | jgwill/eury, first device session |
| A3 | Compare PV1 and PV4 on the recorded scores of 2026-08-16 | jgwill/Miadi `packages/movement-interpretation/` |
| A4 | The trained-model record: provider, examples or project, the takes it was trained on, consent | jgwill/eury, beside the composition |
| A5 | JamAI as the composition-tier provider: reads the window, proposes a mapping version | this plugin |
| A6 | Run lanes LMI1 to LMI5 of the foundation | jgwill/Miadi `foundations/live-movement-interpretation/` |

## Held

| code | question | who settles it |
|---|---|---|
| Q5 | ~~mapping in movement-conductor or a new package~~ **settled 2026-11-29: `@miadi/movement-interpretation`** | Guillaume |
| Q6 | Which providers are kept after A3, and which run on the phone | Jerry and Guillaume, from the comparison |
| Q7 | Which agent owns the mapping on a music take: JamAI, Mia, or the person directly | Guillaume and Jerry (with Q4 of SPEC.md) |
| Q8 | ~~one latency for the system~~ **settled 2026-11-29: three tiers, milliseconds, seconds, within a minute.** The exact budget of each tier is set after A2 | Guillaume and Jerry |
