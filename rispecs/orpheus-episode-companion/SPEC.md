# Orpheus episode companion — proposal

Capability (proposed, not yet in `.miadi/capabilities.jsonl`):
`miadi-capability://jgwill/miadi-orchestration-kit/plugin/orpheus-episode-companion`.
System: [`orpheus-episode-companion.sysdf.json`](./orpheus-episode-companion.sysdf.json), one ERD
([`orpheus-episode-companion.erdf.json`](./orpheus-episode-companion.erdf.json), rendered in
[`orpheus-episode-companion.erd.mmd`](./orpheus-episode-companion.erd.mmd)).
RISE 2.3.0. Status: **proposal**, 2026-11-29. The person's words are in
[`00-input-verbatim.md`](./00-input-verbatim.md).

## Desired outcome

A musical companion that lives in a Chronicle episode. A person sings, plays or moves on a
phone. The companion hears the take, measures what was sung, keeps the register around the
person's voice empty in what it arranges, answers in the episode, and records what was measured
apart from what was chosen. The same seat can draft the episode's synopsis and the film cue from
the same takes. Its identity comes from the Orpheus narrative: listening with precision, and
returning with transformed expression.

The companion is reached when one take recorded on a phone inside an episode comes back as
(1) a reply in that episode, (2) a measured voice reading, (3) a composition that names the
band it left empty and proves it in the rendered MIDI, and (4) a consent ledger that says what
was allowed to travel.

## Current reality (observed 2026-11-29)

| code | what exists | where |
|---|---|---|
| F1 | A voice-take-to-reply loop: listener on the episode's `captures/`, manifest and SHA-256 checks, draft, developmental editor, revision, delivery to the phone page | `claude/mia-episode-companion/`, spec in `rispecs/mia-episode-companion/` |
| F2 | The atelier's method as a plugin: register law, ABC craft, movement scores, a consent guard hook, three agents, seven commands, and 11 scripts with a hand-rolled MIDI reader and FFT | jgwill/miadi-orchestration-kit#44 by Gerico1007, branch `feat/atelier-jerry-plugin`, open since 2026-08-17, 35 files, +9495 |
| F3 | The atelier's measurement and law now ship as packages: `@miadi/ava8-measure` 0.2.0 (MIDI register and mode, spectral share and f0 over PCM, OSC movement) and `@miadi/ava8-atelier` 0.2.0 (register plan with a required void band, spectral verdicts, provenance block, consent ledger) | jgwill/Miadi `packages/ava8-measure`, `packages/ava8-atelier` |
| F4 | Sung phrase to MIDI take with key and intonation reading: `@miadi/songbird` 0.1.1, `@miadi/songbird-ui` 0.1.1 | jgwill/Miadi `packages/songbird*` |
| F5 | The Orpheus narrative as persona memory records (Orpheus, JamAI, Jerehmy, Mia, Miette, Aureon, Nyro and others), a global memory, and a trace naming smcraft's work-unit lifecycle as the agents' state machine | jgwill/orpheus#874 (`copilot/explore-mythological-orpheus`) and jgwill/orpheus#875 (`copilot/orpheus-workunit-runtime`), both open since 2026-05-15 |
| F6 | JamAI's workshop fork `miadisabelle/jamai-core` was 8 commits behind `gmusic1007/jamai-core` (0.5.0, "listen/ hears a recording", six LISTEN MCP tools) and is a strict ancestor of it | measured with `git rev-list --left-right --count` |
| F7 | RISE is at 2.3.0: a new spec comes with its drawings and one `<topic>.sysdf.json`. 3.0.0 waits on D1 to D4 | jgwill/llms-txt `llms-rise-framework.txt`, jgwill/llms-txt#48 |
| F8 | The eury studio already depends on `ava8-core`, `ava8-measure`, `songbird`, `songbird-ui`, `capture-service`, `musical-composition` | jgwill/eury `apps/studio/package.json` |

### What PR 44 carries and what it does not

PR 44 carries the atelier's working method in words a seat obeys: the five skills, the three
agents and the consent guard. Those are the part to keep. It does not carry an episode: it works
on compositions and the studio portal, with no `miadi.episode-capture.v1` manifest, no listener on
an episode and no reply. Its scripts measure with code written before F3 existed, so a
consolidation reads the measurements from `@miadi/ava8-measure` and the law from
`@miadi/ava8-atelier`, and keeps the scripts only where no package does the work yet (the portal,
the watch, the render shell). The stridence figures the PR names as unverified stay unverified.

## Proposed contract

1. **One plugin, two parents.** The companion is the F1 loop with the F2 method. A take that
   wakes F1's listener is also read by the atelier: f0 and notes (`ava8-measure`, `songbird`),
   then the person's band on their newest take (`ava8-atelier` register plan).
2. **The episode is the room.** Takes reach the episode through `@miadi/episode-capture`. A
   composition is related to the episode through `@miadi/musical-composition-to-episode`, never
   copied into it.
3. **Measured apart from chosen.** Every output carries `ava8-atelier`'s provenance block. A
   claim about the rendered score is proven by reading the rendered MIDI.
4. **Consent is a ledger with one reader.** Transcription, a cloned voice, publication and a file
   leaving the host are acts of the person. PR 44's `PreToolUse` guard is kept and reads the
   `ava8-atelier` ledger.
5. **Identity from the narrative.** The seat's persona records come from jgwill/orpheus
   `memories/agents/*.md`. They are read, not copied. jgwill/orpheus is a source, not a place
   where the companion is implemented.
6. **Drawn before built.** The ERD here is the data model. A state machine for a take's
   lifecycle (heard, measured, answered, consented, published) and a sequence for one take on
   the land are the next drawings, made with the `miadi-stateloom` plugin.

## Held

| code | question | who settles it |
|---|---|---|
| Q1 | Does the companion grow inside `claude/mia-episode-companion/`, or as its own plugin that depends on it? | Guillaume and Jerry |
| Q2 | Does PR 44 merge as is and get consolidated after, or is it rebased onto the packages first? | Jerry (PR author) with Guillaume |
| Q3 | Name of the plugin: `orpheus-episode-companion` is this folder's working name | Guillaume |
| Q4 | Which persona speaks the reply on a music take: Mia, JamAI, or both in turn | Guillaume and Jerry |

Recommended answers to Q1, Q3 and Q4, and where the companion runs, are in
[`05-where-the-companion-runs.spec.md`](./05-where-the-companion-runs.spec.md) (2026-12-16).

The context sets to start a session on this work are in [`03-context-sets.md`](./03-context-sets.md).
The live interpretation of movement is specified in [`04-live-movement-interpretation.spec.md`](./04-live-movement-interpretation.spec.md).
The land side, phones on a LAN, is specified in jgwill/eury `rispecs/lan-capture-companion/`.
