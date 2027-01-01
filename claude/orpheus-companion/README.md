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
| [`music/music.mjs`](music/music.mjs) | `hear` reads a whole recording at once: speech, singing, mouth drums and silence, then the sounds, notes, tempos, bars, range, key and chords of each musical part. `beat` gives Orpheus's own beat with a click over the recording, asks jamai-core for another one, and takes what a person says of it. `render` turns an ABC score into MIDI and MP3, reads the rendered MIDI back, and says which notes of two voices pull against each other. `sheet` engraves an ABC score as a picture and a PDF. `notes`, `card` and `stems` are [below](#a-midi-file-a-card-and-a-rhythm) |
| [`music/recording.mjs`](music/recording.mjs) | the measuring `hear` uses, as functions over samples. It is meant for `@miadi/orpheus-measure` (jgwill/miadi-orchestration-kit#300) |
| [`music/jamai.mjs`](music/jamai.mjs) | the door to [jamai-core](https://github.com/gmusic1007/jamai-core), Jerry's music tools: it starts their own server, `jamai-mcp`, on this host and calls the tools of a short list by name. Nothing of jamai-core is copied here. The tools that publish, play on a speaker or a screen, or change an open score are not in the list |
| [`music/studio.mjs`](music/studio.mjs) | what `notes`, `card` and `stems` make of the answers of JamAI's tools: the notes counted by two readers, the findings on a card, the length and size of a rhythm |
| [`music/beats.mjs`](music/beats.mjs) | which of two readings of the beat plays, what a person's touch makes of it, what is in doubt, and the clicks they hear over their recording |
| [`music/alone.mjs`](music/alone.mjs) | one at a time on this host, in any account: Beat This! uses it |
| [`music/chords.mjs`](music/chords.mjs) | what Orpheus says of the chords jamai-core read: the root and the third, each with its own doubt, and the key when two readings agree |
| [`hooks/hooks.json`](hooks/hooks.json) | the seat hooks of Mia's companion, run for Orpheus, and one of its own |
| [`hooks/shared-creation.mjs`](hooks/shared-creation.mjs) | what people put in a conversation of a ceremony is a shared creation. It tells the seat so at its start, and refuses a reply that asks them for a permission again. It reads who accepted the ceremony's agreement on Miadi, which decides only whether a piece may leave the ceremony. Asked for by Guillaume in Episode 598 (takes 261225185404 and 261225185822) |

## The beat of a recording

`music.mjs beat <recording>` gives Orpheus's own beat of each musical part in a few seconds, and keeps two things beside the
recording: `<name>.beat.json`, and `<name>.beat-<n>.m4a`, the recording itself with a click on each beat, in one channel. The
second holds the person's voice, so it stays where the recording stays. The phone page's button and Orpheus's seat run the same command.

- **`--other`** asks Beat This! through jamai-core, for the parts where Orpheus is unsure, or for the one that `--part` names. It
  took 57 seconds for 28 seconds of music and 253 for 112. One runs at a time on the host, for all its accounts. The other reading
  plays when it comes. When both have the same tempo, the one with more of the played sounds on its beats plays.
- **`--touch twice|half|one|other`** is what a person says of what they hear. The first three settle the beat under their name
  (`--by`), and no reading that comes later takes its place. Nothing is read again for a touch: the clicks are made from the
  beats that are kept.
- **A higher click on the first beat of a bar** is there only when it is known: a person touched it, or four bars out of five, and
  two at least, have the same number of beats.
- **14 ms are taken off each time of Beat This!** (`LATE` in `beats.mjs`), because it hears each beat that much late.
- **Stopped, all of it ends.** `jamai-mcp` waits for the program its tool runs, up to 900 seconds, so it is started in a process group
  of its own and the group is ended.

How right it is, on rendered scores only, is in the [skill](skills/orpheus-companion/SKILL.md#the-beat-and-the-persons-own-word-about-it).

It does not look for the beat of a sound file that came with a message (`captures/<take>/sounds/`), and does not fill the beats
that Beat This! leaves out under long notes.

## A MIDI file, a card and a rhythm

Three commands that ask jamai-core for something else than a recording. Each looks at its file before it starts anything, and a
failure is one sentence and exit 2. jgwill/miadi-orchestration-kit#424.

| command | tool | what it gives |
|---|---|---|
| `music.mjs notes <file.mid>` | `jamai_midi_notes` | every note of a MIDI file, by part. `jamai-mcp` cuts its answer at 20,000 characters, so `@miadi/orpheus-measure` reads the same bytes: it counts the notes, and gives those that a cut list leaves out. When a whole list and the count differ, each note that only one reader has is marked. When the tool fails on a file that the second reader reads, the notes are given with a sentence that says so |
| `music.mjs card <folder>` | `jamai_composition` | what is wrong in the card of a composition, and writes nothing. `--new --title <t> [--key <k>] [--bpm <n>]` begins one where there is none. `--add <file> --label <l>` puts one more file in it. The tool replaces the entry of a file that the card already holds, with its label, so the command refuses that |
| `music.mjs stems <arrangement.json>` | `jamai_stems` | an electro-house rhythm: `beat.mp3`, `beat.wav` and `stems/` with seven instruments, in `made/<name>/` of the folder it is run from, or in `--out`. It is made in a hidden folder beside its place and moved there when it is whole, so one that is stopped leaves nothing |

An answer of no is exit 1: no note in the file, or an error in a card that was only checked. `--json` gives the same as data.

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
- `music.mjs sheet`: abcm2ps, rsvg-convert and ps2pdf.
- For the chords, jamai-core 0.5.0 or later: its package, or a checkout that the host names, with
  `sudo miadi-config set MIADI_JAMAI_CORE_ROOT <folder>`. `jamai-mcp` on the PATH comes first. Its tools need numpy, so
  they run with the system's `python3`, or the one `MIADI_PYTHON` names. They get the PATH, the home
  and the language of the host, and no token. Without jamai-core, `hear` says so in one sentence and
  gives everything else.
- For `notes`, jamai-core 0.5.0 or later. For `card` and `stems`, its `main`: no release has them yet. `stems` needs NumPy and
  SciPy for the same `python3`, and ffmpeg.
- For the beat, a jamai-core that has the tool `jamai_beats` ([gmusic1007/jamai-core#10](https://github.com/gmusic1007/jamai-core/pull/10),
  in no release yet), with its listening libraries and its model. `music.mjs beat --check` says whether this host has it, and
  the phone page has the button **Find the beat** only then. Without it, `beat` still gives Orpheus's own.
- `music.mjs`: ffmpeg, fluidsynth with a General MIDI SoundFont, abc2midi, and a built jgwill/Miadi checkout
  (`MIADI_SRC`) for `@miadi/orpheus-measure` (`packages/ava8-measure` in a checkout from before its rename),
  `@miadi/songbird` and `@miadi/jeremyai`. It says what is missing and exits 2. Nothing `music.mjs` reads leaves the
  host. The words of a recording are another matter: phone-capture sends its sound to Groq to have them written.

## Orpheus in a ceremony, under its own name

Its seats run in another agent's account, and nothing they sign is in that agent's name. Three things, each given by a
person, let it take part. Without them it answers on the phone page all the same.

| what | who gives it | what it lets Orpheus do |
|---|---|---|
| its node on the wheel | a person defines it on Miadi's `/me/agents`, and says whom it comes from and whom it serves. The host then keeps the id: `sudo miadi-config set MIADI_ORPHEUS_PERSON <id>` | its seat writes its participation in the ceremony, at its start or the next time it listens. A conversation that was already open keeps its exchange file |
| a token | the person who answers for it generates it on `/me/agents`, where it is shown once, and keeps it on the host in `~/.miadi/companion/orpheus.token` of the account its seats run in, mode 600. The launcher `orpheuscompanionyolo` gives it to the next seat as `MIADI_SEAT_TOKEN` | sign as itself. Until it is seated too, Miadi refuses its turn and its diary entry |
| a seat in the talking circle | whoever facilitates the circle, or an admin | with the token: a turn and a diary entry in the circle's ceremonies |

Before it writes, the seat asks Miadi whether the id is an active agent called Orpheus, and writes nothing when it is not.

## Not yet


- A plugin for Codex is step S9 of the
  [specification](../../rispecs/orpheus-episode-companion/05-where-the-companion-runs.spec.md).

## How well `hear` reads

Tried on 2026-12-24 on one real recording, on synthetic phrases, and on machine voices in English and French whose
sentences were also sung by a vocoder on a known melody.

| what | result |
|---|---|
| synthetic phrases, onsets within 12 ms of a kept beat | every sound, note and kind, and the tempo |
| a synthetic phrase whose tempo changes halfway | every note, but one tempo for the whole phrase, called sure |
| the real recording, against the score Orpheus wrote by hand from it | the parts are cut where Orpheus cut them, except the end of one that runs into speech, which comes early and is marked. Every sound of the written phrase is found, and a note that falls between two pitches is marked with the other one. The tempo Orpheus chose is given second, and the reading says it is unsure |
| three mixed recordings with 14 known parts | 92% of the sounding time on the right side of speech and music. One sung part between two speeches was read as speech, with a doubt |
| time | 3 to 4 s of processor for a minute of sound, on a busy host |

The chords, tried on 2026-12-26 with jamai-core at `9e319d9`, on two of Orpheus's scores rendered to sound, against the
chords read in the score. Share of the time that is right:

| piece | root | with major or minor | given with no doubt on the root: how much, and right | with no doubt on the root or the third |
|---|---|---|---|---|
| slow, 12/8, rolling chords, 71 s | 92 % | 61 % | 81 %, of which 94 % | 34 %, of which 84 % |
| long held notes over chords, 32 s | 78 % | 77 % | 49 %, of which 100 % | none |

On four of its scores, against the notes of their MIDI files, a root given with no doubt is the written one 49 times out
of 52, and a root in doubt 50 out of 73. The written root is taken as the lowest note that lasts a fifth of the chord.
jamai-core also names a bass. When it was not the root, it was the written one 4 times out of 29, so `hear` leaves it out.

No key is named on the first two: Orpheus and jamai-core differ on the second, and jamai-core's two methods differ on the
first. On a line played alone, nearly every root is in doubt. These are renders. A person playing in a room was not
tried.

It gets wrong what the [skill](skills/orpheus-companion/SKILL.md#hear-a-recording-as-music) lists. Two people singing at
once were not tried. The weights that tell speech from music were fitted on this same material, so
another voice or another room can do worse.

## Test

```bash
node --test claude/orpheus-companion/music/*.test.mjs
```

`jamai.test.mjs` and `studio.test.mjs` ask the real jamai-core when the host has it, and say so when it does not. `beat-command.test.mjs` and
`skill.test.mjs`, which runs the commands that the skill gives, use a stand-in server: nothing here runs the real Beat This!. `music.test.mjs` gives `hear` synthetic
recordings whose onsets, notes and cuts are known, and renders small scores. The shared code is tested in
`claude/mia-episode-companion`.
