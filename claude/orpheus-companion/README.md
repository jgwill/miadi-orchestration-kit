# orpheus-companion: a companion for music

A person records, types or sends a picture on the phone page, in a conversation of their own, and Orpheus answers
with its own name and voice. Guillaume asked for it in Episode 587 (takes 261216063338 and 261216065021): to talk with
an Orpheus companion about a composition exactly as with Mia.

It runs on the code of [`mia-episode-companion`](../mia-episode-companion): the same listener, phone page, editor,
checks and records. What differs between companions is one entry each in
[`scripts/companions.mjs`](../mia-episode-companion/scripts/companions.mjs). `scripts/`, `decisions/`, `agents/`
and the two hook scripts here are links to that plugin, so a change there reaches both. `agents/` is linked as a
folder: Claude Code 2.1.347 loads no agent from a linked file.

| here | what it is |
|---|---|
| [`skills/orpheus-companion`](skills/orpheus-companion/SKILL.md) | who Orpheus is, the turn, hearing a recording as music, making and proving a piece, what stays the person's |
| [`commands/orpheus-listen.md`](commands/orpheus-listen.md) | `/orpheus-listen`, which starts the listener |
| [`music/music.mjs`](music/music.mjs) | `hear` reads the notes, range and key of a recording of one voice. `render` turns an ABC score into MIDI and MP3 and reads the rendered MIDI back |
| [`hooks/hooks.json`](hooks/hooks.json) | the seat hooks of Mia's companion, run for Orpheus |

## Use it

On the phone page choose an episode, then **New conversation…**, write who talks, and pick **Orpheus**. Or choose a
composition of the studio: every conversation about one is started this way, and Orpheus is the one proposed. Its
recordings, its replies and what Orpheus makes are kept beside the piece, in `<composition>/companion/<conversation>/`,
and the piece changes only when the person asks. The first recording opens the
seat: `tide companion open --conversation <folder> --seat orpheus`, with the launcher `orpheuscompanionyolo`
(jgwill/Miadi `scripts/fn_miadi.sh`). Orpheus answers only in a conversation started this way. An episode's own
conversation is Mia's.

Or load it by hand in a conversation's folder:

```bash
claude --plugin-dir "$MIADI_ORCHESTRATION_KIT_ROOT/claude/orpheus-companion"
```

Hooks load when a session starts and do not change while it runs.

## What the host needs

- ironsilk 0.9.129 (miadi-tide 0.1.81) for the seat, and `@miadi/voice` with the persona `orpheus`.
- `music.mjs`: ffmpeg, fluidsynth with a General MIDI SoundFont, abc2midi, and a built jgwill/Miadi checkout
  (`MIADI_SRC`) for `@miadi/ava8-measure`, `@miadi/songbird` and `@miadi/jeremyai`. It says what is missing and
  exits 2. Nothing it reads leaves the host.

## Not yet

- **Orpheus has no node on the wheel**, so its seat writes no participation in the ceremony. A person says whom a new
  agent comes from before Miadi holds it. Its id then goes in `node` in `companions.mjs`.
- A plugin for Codex is step S9 of the
  [specification](../../rispecs/orpheus-episode-companion/05-where-the-companion-runs.spec.md).

## Test

```bash
node --test claude/orpheus-companion/music/music.test.mjs
```

It sings synthetic phrases to `hear` and renders small scores. The shared code is tested in
`claude/mia-episode-companion`.
