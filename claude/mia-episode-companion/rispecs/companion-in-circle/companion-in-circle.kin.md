# companion-in-circle · kin

| relative | relation | where it lives | what the relationship asks of us |
|---|---|---|---|
| Episode 587 (miadi-chronicle://587) | came from | `/srv/miadi/episodes/miadi-chronicle/2026-12-03-episode-587-the-threshold-in-practice-the-episode-that-lives-the-ceremony-model-it-specifies` | record the spec in its `episode.yaml` and the marks in `lanes/companion-in-circle/PROGRESS.md` |
| Episode 583 (miadi-chronicle://583) | came from | its `diagrams/session-participation.smdf.json` and `sessions-in-a-ceremony.erdf.json` | use its states (Joined) and its Participation record as they are |
| jgwill/Miadi#1197 | walks beside | jgwill/Miadi `rispecs/` (its stub `ceremonial-companion/` is not written yet) | its open sections are answered here: S1 by D1, S2 by part 3 (a take's `ceremony`), S3 by D3 and D4, S4 by D3 (`retract`) and D5 (reading rules), S5 by D5. Tell it, and let its stub point here |
| jgwill/miadi-orchestration-kit#54 | holds a decision | this repository | D1 and D6 settle it; its four action steps are part 2 |
| medicine wheel 0.28.0 participations, 0.29.0 corrections | we rely on | jgwill/medicine-wheel `src/ontology-core/src/participation.ts`, `rispecs/record-corrections.spec.md` | change there first: W1 and W2 are asked on jgwill/medicine-wheel |
| Miadi doors `/api/ceremony/<id>/participations`, `/api/chronicle/episodes/<n>/wheel` | we rely on | jgwill/Miadi `app/api/` | their answers' shapes are read by `companion-participation.mjs`; a change there is told here |
| phone-capture | relies on us | `claude/mia-episode-companion/phone-capture/` | part 3 reads the exchange; its replies stay its cache |
| episode room Talk dock, `@miadi/companion-ui` | relies on us | jgwill/Miadi `app/chronicle/components/EpisodeCompanion.tsx` | part 4 reads per ceremony |
| `teams/` (`participation-roles.json`) | walks beside | this repository | when a team seats a companion, its `@miadi-team` becomes the participation's `session_type` |
| circle Factory Orchestration and Capability Evolution, ceremony `9ab33130-dc84-4505-9c7f-51436a0c6644` (miadi-circle://circle:1796746978480:n0tlrx) | holds a decision | Episode 590 | rules W2 together with jgwill/medicine-wheel#200's open decisions |
