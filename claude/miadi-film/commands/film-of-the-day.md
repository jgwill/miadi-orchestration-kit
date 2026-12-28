---
description: Make a short private film of what changed for a person in a day or a week, one question, one to two minutes, with voice, music, captions and a watch page, or say why there is none
argument-hint: "<episode number or folder> [day | week] [--since <date>]"
allowed-tools: Bash, Read, Write, Edit
---

Follow the `film-of-the-day` skill of this plugin, from finding the question to handing the film over.

Arguments: `$ARGUMENTS`

1. Resolve the episode with the `chronicle-episode` skill (its number or folder name under `$MIADI_CHRONICLE_ROOT`).
2. The folder is `<episode>/film-of-the-day/<yymmdd>/`, or `<yymmdd>-week/` for a week. When it exists, go on from what it
   holds: `film.mjs plan` says what is missing. Never begin again over it.
3. When no one question holds what changed, stop there, and say in one sentence why there is no film.
4. Report the film's path, length and sha256, what was checked, and what only a person can judge.
