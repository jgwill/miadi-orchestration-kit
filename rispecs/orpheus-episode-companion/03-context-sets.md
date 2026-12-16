# Three context sets for the Orpheus episode companion

Each set is enough to start a session on this work. They differ by where the session enters:
**CS1** from the story, **CS2** from the sound, **CS3** from the model. A session takes one set,
reads [`SPEC.md`](./SPEC.md) and [`00-input-verbatim.md`](./00-input-verbatim.md) first, then
the files in table order.

Paths are relative to each repository's root. A branch is named when the file is not on `main`.

## CS1 — Enter from the story

For a session that writes the companion's identity, voice and reply, and links the episode to the
Orpheus narrative.

| repository | file | how it is used, and why it was chosen |
|---|---|---|
| jgwill/orpheus | `ORPHEUS.md` (branch `copilot/explore-mythological-orpheus`) | The mythic root: descend, listen with precision, return transformed. It is the companion's purpose in one page |
| jgwill/orpheus | `memories/global-memory.md` (same branch) | The emotional anchor and timestamped inheritance every persona works within. The reply's tone is read from here |
| jgwill/orpheus | `memories/agents/jamai.md`, `memories/agents/jerehmy.md`, `memories/agents/orpheus.md` (same branch) | The JeremyAI to JamAI lineage and the Glyph Harmonizer role. Chosen because the companion speaks as these personas on a music take |
| jgwill/orpheus | `memories/traces/euryale-smcraft-integration-20260515.md` (same branch) | Where the narrative already named smcraft's lifecycle as the agents' state machine. It is the first link from the story to the drawings |
| jgwill/miadi-orchestration-kit | `claude/mia-episode-companion/README.md` | The loop the companion inherits: listener, manifest checks, editor, delivery. Chosen as the base, so nothing is rebuilt |
| jgwill/miadi-orchestration-kit | `claude/mia-episode-companion/agents/developmental-editor.md` | The editor that reads every draft before it is returned. The reply to a sung take passes through it too |
| jgwill/miadi-orchestration-kit | `skills/chronicle-episode/SKILL.md` | The episode vessel, its five-stage gate and receipts. The companion writes nowhere else |
| jgwill/storytelling | `README.md` | The narrative generation package that can draft the synopsis from an episode's takes and transcripts |
| jgwill/eury | `rispecs/film-music-commission/film-music-commission.rispec.md` | A real case (op-021 for Episode 44) where story, film and music met in one session. It shows what the companion is asked for |

## CS2 — Enter from the sound

For a session that consolidates PR 44 onto the packages: measurement, register law, consent.

| repository | file | how it is used, and why it was chosen |
|---|---|---|
| jgwill/miadi-orchestration-kit | `claude/atelier-jerry/BRIEF.md` (PR #44, branch `feat/atelier-jerry-plugin` on Gerico1007's fork) | The brief the four lanes built from. It is the atelier's intent in Jerry's words, and the measure of what a consolidation keeps |
| jgwill/miadi-orchestration-kit | `claude/atelier-jerry/skills/atelier-loop/SKILL.md`, `skills/register-law/SKILL.md` (PR #44) | The method a seat obeys: measure, leave the band empty, verify the render, publish with provenance. Kept as words, re-pointed to packages |
| jgwill/miadi-orchestration-kit | `claude/atelier-jerry/hooks/consent-guard.py` (PR #44) | The one rule enforced by a hook: transcription is the person's act. Chosen because the companion must carry it unchanged |
| jgwill/Miadi | `packages/ava8-measure/README.md` | f0 over PCM, MIDI register and mode, OSC movement, zero dependencies. Replaces the hand-rolled readers in PR 44's scripts |
| jgwill/Miadi | `packages/ava8-atelier/README.md` | Register plan with a required void band, spectral verdicts, provenance block, consent ledger. The atelier's law as data |
| jgwill/Miadi | `packages/songbird/README.md` | A sung phrase kept as a MIDI take with key and intonation reading. The voice-to-notes step of the companion |
| jgwill/Miadi | `packages/jeremyai/README.md` | MIDI to audio (fluidsynth), encoding (ffmpeg), engraving (abcm2ps), with every binary probed. The render step |
| miadisabelle/jamai-core | `listen/` and `mcp/` (from upstream `gmusic1007/jamai-core` 0.5.0) | JamAI's tools that hear a recording, and six LISTEN MCP tools. Chosen because the fork now carries upstream on this branch |
| jgwill/miadi-orchestration-kit | `claude/mia-episode-companion/scripts/prosody.py` | The prosody reading the existing companion already does on a take. The place where the atelier's measurement joins the loop |

## CS3 — Enter from the model

For a session that draws the companion before building it (RISE 2.3.0 toward 3.0) and shows the
drawings on a monitor beside the conversation.

| repository | file | how it is used, and why it was chosen |
|---|---|---|
| jgwill/llms-txt | `docs/rise-framework.md` (section *In transition: 2.3.0 toward 3.0*) | What a 2.3.0 spec owes: drawings beside it, one `.sysdf.json`, the capability address. D1 to D4 stay open |
| jgwill/llms-txt | `rispecs/rise-framework/rise-framework.erdf.json` and `.erd.mmd` | RISE drawn as an ERD. The reference for the shape of this folder's drawing |
| jgwill/Miadi | `rispecs/spec-system-binding/spec-system-binding.spec.md` | How a spec and its system name each other. This folder follows it |
| jgwill/smcraft | `rispecs/80-erdf-format.spec.md`, `81-sqdf-format.spec.md`, `82-sysdf-system.spec.md` | The file formats and checks (E001 to E005) the drawings here were checked against |
| jgwill/miadi-orchestration-kit | `claude/miadi-stateloom/skills/stateloom-erd/SKILL.md`, `stateloom-system/SKILL.md`, `stateloom-live-loop/SKILL.md` | How a seat opens the system on the canvas and changes it with the person watching. The monitor-beside-the-conversation goal |
| jgwill/miadi-orchestration-kit | `rispecs/mia-episode-companion/mia-episode-companion.sysdf.json`, `reply-to-a-take.sqdf.json` | The existing companion's sequence, drawn. The companion's take-to-reply sequence extends it |
| jgwill/orpheus | `jgwill_orpheus/workunit_runtime.py` (branch `copilot/orpheus-workunit-runtime`) | A work-unit lifecycle (Created to Archived, with WaitingForHITL) already written for Orpheus agents. Source for the take lifecycle machine |
| jgwill/miadi-orchestration-kit | `rispecs/orpheus-episode-companion/orpheus-episode-companion.erdf.json` | This folder's data model, to be opened with `set_project_file` and checked with `check_system` |
