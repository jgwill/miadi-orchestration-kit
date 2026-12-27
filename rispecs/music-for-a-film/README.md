# music-for-a-film

A film asks for its music, and gets back a sound and a cue sheet it can be cut on, also when a person played the music and no score exists. Each bar says whether the film may rely on it.

**Status:** specified on 2026-12-27, not built, for jgwill/miadi-orchestration-kit#224. The validator and the example run.

| read | what |
|---|---|
| [`music-for-a-film.spec.md`](./music-for-a-film.spec.md) | the cue sheet of a recording, the request and its answer, and the rule on a person's sound |
| [`music-for-a-film.kin.md`](./music-for-a-film.kin.md) | what it stands on, and who decides what |
| [`example/request.json`](./example/request.json), [`example/cue-sheet.json`](./example/cue-sheet.json) | one invented film, what it asks and what it gets. `example/make-sound.mjs` makes the sound |
| [`check.mjs`](./check.mjs), `check.test.mjs` | the validator and its tests |
| `music-for-a-film.sysdf.json` | the drawings: what happens to a played bar, and the example as a sequence |
