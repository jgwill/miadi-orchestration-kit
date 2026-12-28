# Music for a film: ask for it, and cut the film on what was played

**Status:** specified. The validator and one invented example are here. Nothing writes or places a cue sheet in this repository yet. **Issue:** jgwill/miadi-orchestration-kit#224. **Asked by** Guillaume. **Drawings:** `music-for-a-film.sysdf.json`, with `a-played-bar.smdf.json` and `a-film-on-played-music.sqdf.json`. **Relations:** `music-for-a-film.kin.md`. RISE 2.5.1.

## Desired outcome

A person makes a film and says whom they ask for its music, JamAI or Orpheus. They get back a sound and a cue sheet. The film is cut on the bars of that music, also when a person played it and no score exists. For each place where the film can be cut, the sheet says whether to rely on it.

## Current reality

- jgwill/miadi-orchestration-kit#224 describes a cue sheet whose seconds come from the MIDI file of a rendered score. JamAI and Nyro, in Jerry's studio, worked with such a file first. When a person plays, there is no MIDI file.
- `music.mjs beat` (`claude/orpheus-companion`) writes each beat and each first beat of a bar beside a recording, with a click over it. It asks jamai-core for them, which uses Beat This!. It was tried with a stand-in only. How right Beat This! is on one person playing alone is not known here (jgwill/miadi-orchestration-kit#300).
- `music.mjs hear` gives one even tempo for a musical part and counts bars of four from the first sound. For the sound of the example below it answers 80, "sure". An even beat of 80 is up to 0.26 seconds from the beats in that sound, more than six pictures at 25 a second.
- `music.mjs render` makes a MIDI file and an MP3 from a score, and does not write the time of its bars.
- `scenes_to_kdenlive.py` (`claude/miadi-film`) lays the scenes of a film on a timeline and leaves the music track empty.

## 1. The cue sheet

One JSON file for one sound, `miadi.cue-sheet.v1`. Whoever makes the music writes it, and the film reads it.

### Rules

- S1. **One sheet, one sound.** The sheet names the sha256 of the file that was measured, and the film places that file. The same music in another format is another file, because a conversion can move its start. Convert first, then measure. The recording with its clicks, `<name>.beat.m4a`, is never the sound of a film: it begins with a count of its own length, so its times are not those of the sheet.
- S2. **It says what it was measured from.** It has a block `render` or a block `recording`, and never both.
- S3. **Each bar has its own time.** For a recording, each beat has one too, because a person slows down and speeds up. The length of one bar (`bar_s`) is never given for a recording.
- S4. **Every time counts from the start of the sound file.** One number, `answers.file_starts_at_s`, says where that start falls in the film. It is negative when the first seconds of the file are left out.
- S5. **Each bar says what a film may do with it**, in `rely`. A section has the `rely` of its first bar.

| `rely` | when | what the film does |
|---|---|---|
| `yes` | the time comes from the MIDI file of a render, or a person heard the clicks over this bar and said it is right, and nobody said it is wrong | cuts on it |
| `listen` | a program read it, nothing makes it doubtful, and nobody has heard it | may cut on it in a first version. The guide on the timeline ends with `?`. A person hears it before the film is shown as finished |
| `no` | a person said it is wrong, or a doubt is on this bar or on the whole reading and nobody has heard it | does not cut on it. It takes a bar near it that is not `no`, or the start or the end of the sound |

- S6. **A doubt stays beside the time it is about**, in the words it was said in: in `doubts` of its bar, or in `beat.doubts` when it is about the whole reading. It stays there after a person answered it.
- S7. **Only a person's ear gives a `yes` to a recording.** `heard` holds who listened, which bars were really played to them, and whether it was right. `right` comes from their touch, `true` or `false`, and is never read out of their words. Silence is not a yes, and no agent and no program is the one who listened. A bar that one person called wrong is `no`, also when another person called it right, until a new version of the sheet is made from what they said. No later reading replaces it.
- S8. **Bar 1 is the first whole bar.** What is played before the first "one" is bar 0.
- S9. **Names.** In an answer to a film, a section has the name of its scene. Otherwise `named_by` says who named it, and a name that Orpheus proposes says Orpheus.
- S10. **A render can sound later than its MIDI file.** On four renders of Orpheus, the sounds came 0 to 46 thousandths of a second after it. The bars keep the time of the MIDI file. `render.sound_after_midi_s` holds the difference when it was measured, and the film adds it.

### Data

| field | what it holds |
|---|---|
| `schema`, `piece`, `version` | `miadi.cue-sheet.v1`, the name of the piece, the version of the sheet |
| `render` | `midi`, `midi_sha256`, and the sound: `mp3`, `mp3_sha256`, or `wav`, `wav_sha256`. `sound_after_midi_s` when measured. `instruments_of` when an instrument is made from a person's sounds: its `name` and the `person` (C1) |
| `recording` | `file`, `sha256`, `from_s` and `to_s` of the musical part, `played_by`. `ceremony` when it was put in a conversation held in one, and `voice`: whether somebody is heard speaking or singing in it (C3) |
| `beat` | for a recording: `by` (the tool, its version, its model), `bpm`, `between` (the slowest and the fastest bar), `doubts` |
| `heard` | for a recording: `by`, `bars` (first and last), `right`, `at`, and `said` when they said something |
| `bars`, `notes_end_s` | the number of the last bar, and when the last sound ends |
| `onsets` | for each bar: `bar`, `s`, `rely`, and for a recording `beats_s` and `doubts` |
| `sections` | `section`, `first_bar`, `last_bar`, `start_s`, `end_s`, `rely`, and `how` in an answer (RQ3) or `named_by` (S9) |
| `answers` | when it answers a film: `request`, `request_sha256`, `file_starts_at_s`, `shown`, `not_met` |
| `made_by` | `name` (Orpheus, JamAI), the `seat` that wrote it, and `at` |

`render`, `onsets`, `sections`, `bars` and `notes_end_s` have the names used in the packet proposed for the issue. A sheet that JamAI measures from a render holds here with nothing added: no `rely` means `yes`.

### How it is filled from a recording

`music.mjs beat` writes `<name>.beat.json`. It has one entry for each musical part, and each part gets its own sheet.

| in the sheet | from |
|---|---|
| `recording.sha256` | the sound file itself. `<name>.beat.json` does not hold it |
| `recording.from_s`, `to_s` | `from` and `to` of the part |
| `onsets[].s` | `downbeats` |
| `onsets[].beats_s` | the `beats` from one first beat to the next. Those before the first one are bar 0 |
| `beat` | `by`, `bpm`, `between` |
| a doubt with a time | `unsure`, on the bar that holds that time |
| "2 of 9 bars do not have 4 beats" | `unsure`, on those bars |
| "the bars it found do not have the same number of beats" | `unsure`, in `beat.doubts`: it names no usual number, so it is about the whole reading |
| any other doubt without a time | `unsure`, in `beat.doubts` |

- When Orpheus's own reading gives another tempo, that is a doubt about the whole reading, and its sentence gives both tempos.
- When the host has no tool that finds the first beat of a bar, Orpheus's own reading fills the sheet, and the whole of it is in doubt: every bar is `no` until a person has heard it.

## 2. The request, and the answer

The film writes one JSON file, `miadi.music-request.v1`. The answer is two files: a sound, and its cue sheet.

### Rules

- RQ1. **The person who makes the film says whom they ask.** `asked_of` is JamAI or Orpheus. No program chooses for them. JamAI works with its own tools and Orpheus with its own, and both give back the same two files.
- RQ2. **The request says four things**: when each scene starts, the words that light a shape, when somebody speaks, and what the person wants to feel in each scene. No two scenes have one name, and none starts at or after the end of the film.
- RQ3. **What they want to feel is said in their own words**, a few for each scene. When the words are missing, somebody asks the person. Nobody writes them in their place. In `how`, the answer says in one sentence what the music does for each scene. Whether they feel it, only they can say.
- RQ4. **One side moves**, and `who_moves` says which. Written music is made to fit, so `music` moves and each scene starts where the film has it, within one picture. A recording is not changed, so the `picture` moves: each scene starts on a bar near the time that was asked. What is said and shown in a scene moves with it, and no scene ends before its words do.
- RQ5. **A shape lights on its word.** The music has a sound within `within_s` of that word, or `not_met` says that it does not.
- RQ6. **The voice has its place.** Where somebody speaks, written music keeps its leading line out of the range of that voice, and `how` says what was done. A recording stays as it was played, and the film turns it down on the timeline.
- RQ7. **The sheet comes last.** It names the sha256 of the sound, so a sheet that is there means that its sound is finished.
- RQ8. **A changed request is a new version**, with a new answer. The sheet names the sha256 of the request it answers.
- RQ9. **What was not done is said** in `not_met`, with the reason.

### A person's sound

- C1. **A recording of a person, and an instrument made from a person's own sounds, are never in a film unless that person asks for it.**
- C2. **Asking is done by the person, in their own words, for this sound in this film.** The one who makes the film cannot ask for the one who played. When several people play, each of them asks. Orpheus, JamAI and the film's agent do not propose it.
- C3. **In a ceremony, a person asks by putting the sound there.** What people put in a conversation held in a ceremony is a shared creation: the companion works with it and asks nobody again (`claude/orpheus-companion`, "A shared creation"). So where the film and the sound belong decides what holds:

| the sound | the film | what holds |
|---|---|---|
| put in a conversation of the ceremony | stays in that ceremony | the shared creation. Nobody is asked |
| the same | goes outside it | everyone who gave something to the film has accepted the ceremony's agreement. They accept with its button, and no companion asks them to. A voice goes out only when its person asks for that (C2) |
| recorded in no ceremony, or brought from another one | any | C2 |
| an instrument made from a person's own sounds, or a sound to which a person gave a rule of its own | any | C2, also inside a ceremony |

- C4. **When nothing says that the film stays inside, it goes outside.** A request says it with `stays_inside`.
- C5. **A recording can have a cue sheet before anybody thinks of a film.** The sheet and the clicks stay beside the recording, for the same readers. Neither goes in a public place.

### Data

| field | what it holds |
|---|---|
| `schema`, `film`, `version` | `miadi.music-request.v1`, the name of the film, the version of the request |
| `asked_by`, `asked_of` | the person who makes the film, and JamAI or Orpheus |
| `fps`, `length_s`, `who_moves` | pictures a second, the length of the film, `music` or `picture` |
| `scenes` | `scene`, `start_s`, `feel` |
| `speech` | `scene`, `from_s`, `to_s`, `who` |
| `shown`, `within_s` | `scene`, `what` lights, the `word`, `at_s`, and how far from the word its sound may be |
| `recordings` | `file`, `sha256`, `asked_by`, `said` (C2) |
| `instruments` | `name`, `asked_by`, `said` (C2) |
| `ceremony`, `stays_inside`, `accepted` | for a film made in a ceremony: its address, whether the film stays there, and who has accepted its agreement, as Miadi answers it (C3) |

In the answer, `answers.shown` has `what` and `sound_s`, and `answers.not_met` has `what` and `why`.

## A film cut on what Noor played

**Creative Advancement Scenario**, drawn in `a-film-on-played-music.sqdf.json`. The person, the film and the music are invented.

- **User Intent:** Noor makes a film of 45 seconds about bread, and wants what they played on Sunday under it. No ceremony holds it.
- **Current Reality:** three scenes with their words. One recording, no score. The tempo of a bar is between 74 and 83, and Noor waits one beat longer at the end of bar 9.
- **Natural Progression Steps:**
  1. Noor says "Put what I played on Sunday under it", asks Orpheus, and says in a few words what they want to feel in each scene.
  2. Orpheus reads the beat, and Noor hears their recording with a click on each beat. They stop after bar 8 and say that the "one" is right. Those eight bars are `yes`.
  3. Bar 9 has five beats and the others four, so it is `no`. Bars 10 to 14 are `listen`.
  4. Each scene takes a bar. The second starts on bar 5, 0.8 seconds before the time that was asked, and the third on bar 10 and not on bar 9. The words move with their scenes.
  5. The jar lights on "yeast", with a beat 0.03 seconds from the word. No beat is near enough to "bread", and the sheet says so.
- **Achieved Outcome:** the film changes scene on the first beat of a bar that Noor played. Noor is told that the third scene starts on a bar nobody has heard yet, and hears it before showing the film.
- **Supporting Features:** a time for each beat, `rely` on each bar, `not_met`.

The two files are `example/request.json` and `example/cue-sheet.json`. `example/make-sound.mjs` makes the sound they name. No program read its beat: the times and the doubt were written by hand, to show each value of `rely`.

## Checked by

```bash
cd rispecs/music-for-a-film
node --test check.test.mjs
node example/make-sound.mjs                                  # optional: the sound, so that its sha256 is checked too
node check.mjs example/cue-sheet.json example/request.json
```

`check.mjs` refuses a `rely` that says more than is known, two scenes of one name, a scene after the end of the film, a time that does not agree with its bar, a sound that is not the one measured, a person's recording that nothing in C1 to C4 lets in, a tool named as the one who listened, a scene that ends before its words, and something asked that has neither an answer nor a line in `not_met`. It does not listen. A wrong beat written neatly passes, and only a person who hears the clicks finds it. It reads that a person asked, listened or accepted, and cannot prove it. For a film that goes outside a ceremony it looks at those who play in the recording, and not at everyone else who gave something to the film. It knows that an instrument is made from a person's sounds only when the sheet says so.

## Open

| code | question | who settles it |
|---|---|---|
| Q1 | The names of the fields shared with the packet proposed for the issue, its cue id, and where the program that writes the sheet lives | Jerry and Guillaume |
| Q2 | Once jgwill/miadi-orchestration-kit#300 has measured Beat This! on real recordings: can some bars be `yes` with no person's ear, for example with drums over many bars? Today none can | Guillaume, with those numbers |
| Q3 | Whether the time of a bar is moved to the nearest sound that was heard, when the two are close | the same measure |
| Q4 | In no ceremony, a person asked for their recording in a film that a few people see. Are they asked again before more people see it? | the person who was recorded |
