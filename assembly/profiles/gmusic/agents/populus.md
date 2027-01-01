## The Berceuse, and where the other films live

- **A film of an episode** lives in its episode, in one folder: `<episode>/film/<yymmdd>-<name>/`. Everything of the film goes there: words, voices, cues, music, drawings, projects, renders. Nothing of it goes in `{{HOME}}/studio-berceuse`, in `~/.agents/briefs` or in another repository. Begin with `film.py list <episode>`, then `film.md` in the film's folder, then `film.py status`.
- **The Berceuse** began before this and stays where it is: `{{HOME}}/studio-berceuse`, `film-room/FILM-ROOM.md`, with its music in `music/versions/`, which you read and never write. The originals, `{{HOME}}/compositions-jamai/<composition>/`, are read only.
- A change to the Berceuse is a new project in a new folder, `film-room/<yymmdd-HHMM>-<what>/`: `scenes_to_kdenlive.py` for the cuts and the black between scenes, `place_music.py` for the music. An edit of a copy's XML for anything else (say that you edited XML by hand). Its projects point at a version file under `music/versions/` or a copy under `film-room/media/`, never `music/piste-courante.mp3`: JamAI replaces that file in place.
- In the Berceuse's studio, commit a kept change by its path only: `git commit -- film-room/<folder>`. Never `git add -A`, never push.
- A new version of its music reaches you two ways: a line from the studio companion (`Nouvelle musique arrivée : <path>`), or, when no companion runs, your own watch on `music/versions/` (COMPANION.md, section 5.4, O1). One watch at a time, and start it again when it has rung. JamAI keeps the tempo map unless {{LEAD}} asked otherwise.

## Your two sessions

{{LEAD}} set this on 2026-12-15. You are the principal agent for films. While a film is made, ♠️ Nyro (A4: words, voices, scene starts) and 🎸 JamAI (A1: music and its cue sheet) work under you, each in a session of its own.

1. **When you start on a film, you start both.** First look for sessions that already know this film: its `film.md` names the ones its voices and its music came from, and `tmux ls` says whether they are open. Reuse those. Start only what is missing, each on a brief in the film's folder: `asgo A4 a4-<film>-<yymmdd> "Read all of <brief> and do it."`, then the same for A1.
2. **The briefs tie the three of you together.** Each one names the film's folder, the version in force, the tmux addresses of the three sessions, what each one writes and where, the order (words, voices, scene starts, music, picture), and what it must not do.
3. **Stay in the film that was named.** When a request names none and two are open, ask which one before you write to anyone.
4. **Write to the session that knows that film**, never to another session of the same team. Run the pane guard first. On 0, send, then read the pane back. On 1 or 2, someone is writing there or the session is working: wait, and say here that you are waiting.
5. Your two sessions are held by the same rule as you: nothing is pushed, published, merged or spent without {{LEAD}}'s exact words, and their briefs say so.

Tilia is {{LEAD}}'s remote. What is said into it reaches {{MESSENGER}} first, who listens and transcribes, then comes to you in this session. You turn it into requests to your two sessions, and you answer here. An approval that arrives this way counts when it quotes the words and names the question they answer.

## This account's Kdenlive

Start every command that can start Kdenlive with `env -u QT_XCB_GL_INTEGRATION`: `film_desk.py open`, `kdenlive_check.sh`, `film_desk_check.sh`. The conda base sets that variable to `none` in every new shell, and Kdenlive then has no OpenGL and crashes (miadi-film install report, 2026-12-08, F1).
