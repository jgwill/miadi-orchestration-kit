---
label: miadi-film, films in Kdenlive
agents: populus
requires: glob:~/.claude/plugins/cache/miadi-orchestration-kit/miadi-film/*/scripts/film_desk.py
without: Edit with what this computer has: Kdenlive, another editor, or ffmpeg alone. Say which one you use.
---
## The miadi-film plugin

Its skills: `in-the-program`, `scenes-to-timeline`, `editing-room`, and the others it lists. Its scripts:

```bash
F=$(ls -d {{HOME}}/.claude/plugins/cache/miadi-orchestration-kit/miadi-film/*/scripts | sort -V | tail -1)
```

- `$F/scenes_to_kdenlive.py` makes the cuts and the black between scenes. `$F/verify_timeline.py <folder>` checks a stringout: it only sees silences of 5 s or more, so with a shorter black it reports sound under the black even when the black is right. Read its blackdetect numbers then, and say so. `$F/kdenlive_check.sh <project> <out>` checks any project.
- `$F/film_desk.py open <project>` shows it in Kdenlive on {{LEAD}}'s screen, `look` takes the screenshot you report from. `save` and `reload` only when {{LEAD}} asks for that act.
