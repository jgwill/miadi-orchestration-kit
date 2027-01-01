---
label: miadi-film's film workspace, a film from its voices to a checked project
agents: populus
requires: glob:~/.claude/plugins/cache/miadi-orchestration-kit/miadi-film/*/scripts/film.py
without: Keep the versions yourself: one folder per film, one new file per change, and a note of what was kept.
---
## The film workspace

The skill `film-workspace` of the same plugin makes a film's folder, finds it and continues it. In the same `$F`:

- `$F/film.py` takes a film from its voices to a checked project, and its `--help` gives the order: `list`, `status`, `build --version vN`, `render`, `check`, `sheet`. A change is the next version, `build <film> --version vN`. Its music goes through `ask-music` and `take-music`, which compares the delivery with the request: read each `DIFFERS` line before you draw. What another seat made enters with `receive`, which keeps its source and its sha256. What {{LEAD}} keeps or drops goes on the sheet: `sheet <film> --watched-by <name> --kept-by <name> --next "…"`.
- `$F/place_music.py PROJECT MUSIC --cues CUES.json --lang <fr|en> --out FILE` lays a music under a stringout, scene by scene, with the video's own sound muted and the sections named from the music's cue sheet. Without a cue sheet, `--sections` names them.

A film of a Chronicle episode lives in the episode, `<episode>/film/<yymmdd>-<name>/`. An episode's folder is shared: write only in your film's folder and never commit there.
