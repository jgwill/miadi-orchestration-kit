# Live movement interpretation — the companion's interpretation layer

Part of [`SPEC.md`](./SPEC.md). Drawing:
[`live-movement-interpretation.erdf.json`](./live-movement-interpretation.erdf.json), rendered in
[`live-movement-interpretation.erd.mmd`](./live-movement-interpretation.erd.mmd), a member of
[`orpheus-episode-companion.sysdf.json`](./orpheus-episode-companion.sysdf.json).
RISE 2.3.0. Status: **proposal with a first slice built**, 2026-11-29. Asked for in the second
input of [`00-input-verbatim.md`](./00-input-verbatim.md).

## Desired outcome

While the person moves, the companion plays with them. A model trained on that person's gestures
reads each movement frame. Its answer, joined to the movement it answered, reaches the musical
agent layer as it happens, and the music changes in the same performance: a strike, a sustain, a
section that opens, a register that shifts. Nothing waits for the take to end. The take is still
kept, so the same performance can be replayed through the same model and give the same actions.

## Current reality (observed 2026-11-29)

| code | what exists | where |
|---|---|---|
| M1 | A phone sends nine-channel frames (acceleration, rotation rate, attitude) | `@miadi/termux-motion` 0.2.7 |
| M2 | The conductor hands each frame to many listeners at once: Wekinator on `/wek/inputs` (:6448), a score recorder, live meters. A studio state machine `idle → performing \| replaying → idle` | `@miadi/movement-conductor` 0.3.7 |
| M3 | Reading a score as music (dedupe first, onsets, stillness cuts, sextants, heading) runs over a **whole score after** the performance | `@miadi/movement-conductor/analysis`, `@miadi/ava8-measure/movement` |
| M4 | Until this branch, nothing in jgwill/Miadi, jgwill/eury, miadisabelle/gmtermux, miadisabelle/jamai-core or the kit's plugins listened to `/wek/outputs`. The trained model's answer went nowhere | measured by search on 2026-11-29 |
| M5 | **Built on this branch:** `WekinatorOutputListener` (binds :12000, yields each answer, counts and names every packet that is not one), `LiveInterpreter` (a conductor sink that joins each answer to the newest new frame, with the person's output names, the frame's age and `stale`), `HeldValueGate` (live dedupe). 49 of 49 package tests pass, 6 of them new, one a real UDP round trip on loopback | jgwill/Miadi `packages/movement-conductor/src/interpret.ts`, branch `claude/orpheus-companion-specs-g7tg4b`, not published |
| M6 | Training happens by hand in the Wekinator application. No record says which project, trained on which takes, with whose consent | no file found |
| M7 | No musical agent consumes an interpretation | no code found |

Measured on the capture of 2026-08-16 (the package's own figures): 98 Hz of packets, of which
23.8 Hz are new values, 41 ms median gap between new values. The answer time of a Wekinator
model on eury and the end-to-end time from body to sound are **not measured**.

## The layers

| layer | does | carried by | state |
|---|---|---|---|
| L1 capture | phone sensors to frames, on the LAN | `termux-motion`, `osc` | built |
| L2 conduct | one frame to Wekinator, the score and the interpreter at once | `movement-conductor` `Conductor`, `WekinatorSink` | built |
| L3 model | answers each frame with the outputs the person trained | Wekinator project on eury | runs, its record is unbuilt (M6) |
| L4 join | answer + newest new frame = one `Interpretation` | `WekinatorOutputListener`, `LiveInterpreter` | built on this branch (M5) |
| L5 musical action | an interpretation becomes what the music does now | a mapping the agent owns | proposed |
| L6 record | every action kept with its interpretation and latency, beside the take | the composition folder | proposed |

### L5: two speeds, one owner

A language-model agent cannot answer 24 times a second. So the per-frame decision is a
**mapping**: a small set of rules from named outputs to actions (an output above its threshold
strikes, a sustained output holds, a stillness opens the next section). The musical agent (JamAI,
or Mia) **owns** the mapping and changes it at the speed of music: per section, per phrase, or
when the person asks. The agent also reads the stream of interpretations over a window, and may
change the arrangement it plays. Nothing it decides at the slow speed blocks the fast path.

| action kind | from (proposed) | what the music does |
|---|---|---|
| `strike` | a named output crosses its threshold upward | a note or chord sounds |
| `sustain` | a named output stays above its threshold | the sound is held |
| `open-section` | a stillness span ends | the next section of the composition begins |
| `register-shift` | a named output moves between bands | the arrangement moves, never into the person's void band |
| `tempo` | the rate of onsets over a window | the tempo follows |

The names (`strike`, `sustain`, ...) are examples. The person names the outputs when they train the
project, and `LiveInterpreter.labels` carries those names. An unnamed output stays a number.

### L6: the same performance twice

`ScoreReplaySource` plays a recorded score onto the wire. Played through the same trained model
and the same mapping, it must give the same actions. That is how a mapping is rehearsed, and how
an agent's change to it is heard before the person performs again.

## Contract

1. **Live, not after.** An interpretation reaches L5 when the answer arrives. A measure that needs
   the whole score (M3) stays in the analysis subpath and is never on the live path.
2. **Held values never count.** The interpreter joins to the newest **new** frame. A gate wraps any
   live reader that needs the same.
3. **Stale is said.** An answer with no frame younger than `staleAfterMs` is marked `stale`. L5
   does not strike on a stale interpretation.
4. **The model is the person's.** A `TrainedModel` names whose gestures it learned, the takes it
   was trained on, and the consent entry that allows it to be kept and used. A model trained on one
   person is not used to read another.
5. **The meaning is the person's.** Output names come from the training. The code gives no output
   a meaning of its own.
6. **Latency is measured, not claimed.** Each `MusicalAction` records the time from its frame to the
   action. The first device session measures it on eury with one phone.

## Next steps

| code | step | where |
|---|---|---|
| A1 | Publish `@miadi/movement-conductor` with `interpret.ts` after review | jgwill/Miadi, through `miadi-factory-delivery` |
| A2 | A first mapping (L5) as data: named outputs, thresholds, action kinds, with a replay test on a recorded score | jgwill/Miadi, package to be named (Q5) |
| A3 | The `TrainedModel` record: project path, outputs, training takes, consent entry | jgwill/eury, beside the composition |
| A4 | One device session: one phone, Wekinator on eury, the studio page showing interpretations, latency measured | jgwill/eury, `04-movement-capture.spec.md` there |
| A5 | JamAI reads interpretations over a window and changes the mapping per section | this plugin |

## Held

| code | question | who settles it |
|---|---|---|
| Q5 | Does the mapping live in `movement-conductor`, or in a new `@miadi/movement-interpretation` package | Guillaume and Jerry |
| Q6 | Wekinator stays the model, or a model that runs in node or on the phone joins later | Jerry, after A4 |
| Q7 | Which agent owns the mapping on a music take: JamAI, Mia, or the person directly | Guillaume and Jerry (with Q4 of SPEC.md) |
| Q8 | The latency the person can play with: a number to hold the system to, set after A4 | Guillaume and Jerry |
