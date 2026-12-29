---
name: film-of-the-day
description: Make a short private film, one to two minutes, of what changed for a person in a day or a week, with one question that holds it, the companion's voice, music written for it, captions and a watch page. One command makes it from one folder (words, timetable, drawing, score) and checks the finished file. Use when a person asks for "a little film", "the film of the day", "a film of the week", when a companion ends a day or a review with one, or to correct a scene of a film made this way. Never for a film cut from a person's recordings (editing-room and scenes-to-timeline prepare that), and never to publish.
---

# A film of the day, or of the week

A person sees and hears in two minutes what changed for them. It is private to its episode. What a day needs to
be worth a film, and what never enters one, is in `rispecs/film-of-the-day/SPEC.md` of this kit.

```bash
F="${CLAUDE_PLUGIN_ROOT}/scripts/film-of-the-day/film.mjs"
node "$F"            # its commands. Its first lines say what each one reads and writes
```

The folder is `<episode>/film-of-the-day/<yymmdd>/`, or `<yymmdd>-week/`.

## 1. Find the one question

1. `film.mjs new <folder> --title "…"`, then `film.mjs record <folder> --since <iso> --repo <owner/name>` for what was merged.
2. Read the reports of that time, not the recordings. Write one question a person would ask, and three to five things
   they can see that answer it. **One idea, not a list.** When no question holds them, there is no film: say so.
   `film-today.dmdf.json`, beside the specification, helps to decide.
3. In `story.md`, one row for each scene: what is said and shown, and the report, change or measure that shows it.
   What was tried and never met in a real case is said so on the screen.

## 2. Say it

4. Write the words in `film.json`, one text for each scene, short sentences. Read each one against its source, once more,
   before it is spoken. In the film of
   December 27, one sentence was false for one thing of thirty, and the scene was spoken again.
5. `film.mjs voice <folder>`. Only the scenes whose words changed are spoken. It measures where each sentence starts.
6. Set `bars` and `lead` so that each voice has room, then `film.mjs plan <folder>`. One bar is `bar_s` seconds, and
   sounds and pictures start on bars. Everything after this reads the timetable.

## 3. Write its music

7. Write `music/film.abc` on that timetable, one line of the score for each scene, and `film.mjs music <folder>`.
   Give the music a part in the idea. In the film of December 27 it stops where something failed with no word.
   Never a sound or a melody that a person lent for one piece only.

## 4. Draw it

8. Write `stage.js`: one `scene("S1", (node, s) => (t) => …)` for each scene, `t` in seconds of the scene, with the
   helpers of `stage/base.js`. Files of `data/` are there as `data.<name>`, and pictures as `pictures/<name>.png`.
   Something new appears when its word is said: take the seconds from `starts` in `narration/voices.json`.
9. `film.mjs stills <folder>` and look at the sheet. Correct, and look again, before any scene is drawn. No text under
   32, because it is watched on a phone.
10. `film.mjs draw <folder>`: about ten minutes for two minutes of film, so run it in the background. After a
    correction, name the scene: `film.mjs draw <folder> S4`.

## 5. Join it and check it

11. `film.mjs join <folder>`, then `film.mjs check <folder>`. The check reads the length, the loudness, the texts (an
    address, a token, the words named in `never`) and puts frames of the finished file on two sheets. Look at both.
    It does not read what is written inside a picture. You do.
12. Play `exports/watch.html` at a phone's size, upright and on its side.
13. You cannot hear. Say that nobody has listened yet, until somebody has. `film.json`, `story.md` and the message to the
    person never say that a film was watched when only its frames were read.

## 6. Hand it over

14. Say where it is, how long it lasts and its sha256, once. `exports/` is not in git, so the film is on this host only
    until it is stored. A stored film opens for each person who can open its episode.
15. Commit `film.json`, `story.md`, `stage.js`, `captions.vtt`, `narration/`, `data/`, `pictures/` and `music/film.abc`,
    by name. The film is made again from them.
16. Write what the person said about it in `story.md`. The next film begins there.
17. A change they ask for is a direction, kept in the film's record, `film/<name>/film.json`: `node "${CLAUDE_PLUGIN_ROOT}/scripts/directions.mjs"` says how to write it, and its `list` answers what was asked and what was done.

## What stops, and what it means

| the command says | do |
|---|---|
| its words changed after it was spoken | `film.mjs voice <folder>` |
| its voice ends … after the scene | give the scene one more bar, or say less, then write the music on the new timetable |
| voice … has … bars, and the film has … | the score and the timetable differ. Correct the score |
| stage.js draws no … | that scene has no drawing yet |
| no playwright in … | `MIADI_SRC` names the Miadi checkout, which holds the one that draws |

`film.mjs voice` needs a host where `@miadi/voice-mcp` speaks, and Chrome draws. gaia has both.
