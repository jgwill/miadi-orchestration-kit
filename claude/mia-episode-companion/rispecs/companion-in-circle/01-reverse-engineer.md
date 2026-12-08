# 01 · Reverse-engineer: where the companion's exchanges live today

Observed on gaia, 2026-12-08, for Episode 587 (miadi-chronicle://587). Read only.

## The exchange

| what | where it is kept | in git | on the wheel |
|---|---|---|---|
| a take | `<episode>/captures/<tlid>/`: `capture.json` (`miadi.episode-capture.v1`), the transcripts, the audio (`.m4a` is gitignored) | the textual files, committed by Mia by name when she hears the take | yes: `capture:<filename>` records, registered by phone-capture |
| a reply | `$XDG_STATE_HOME/miadi-phone-capture/replies/<episode>.jsonl` on the episode's host. Episode 587 holds 108. Its rendered voice is in `replies/audio/` | no | no |
| a walk | a reply posted with `--steps`: the steps live inside the reply line. Their source files sit where the seat wrote them (Episode 587: `walks-261203/`) | the source files only | no |
| a mark | the drawing's sidecar `<name>.<smdf\|erdf\|sqdf>.marks.json` under `diagrams/` | yes | no |
| what the seat heard | `$XDG_STATE_HOME/miadi-mia-companion/<episode>.json` | no | no |

phone-capture serves the conversation as one thread: `GET /api/thread?episode=<folder>` merges takes and replies, and marks with `include=marks`. The episode room's Talk dock ("Talk with Mia", `app/chronicle/components/EpisodeCompanion.tsx` in jgwill/Miadi) reaches it through `/api/chronicle/companion/*`, and `@miadi/companion-ui/node` reads the replies folder directly. Every reply carries its writer's origin: host, tmux session, pane, Claude session id.

Nothing in the exchange names a ceremony.

## The ceremony

On disk, `<episode>/ceremonies/<id>/notes.md` is written when the ceremony opens: episode, who opened it and through which door, circle, participants, intention. Episode 587 has four ceremonies. The root one, `3ebb6644-60a7-482f-9a24-a75b3831ccb3`, was opened by Guillaume through the episode's circle door (`/api/chronicle/episodes/<folder>/circle`) in the Episode 587 Root Circle (miadi-circle://circle:1796318877213:itgzuc). It also holds `voices/`: spoken circle turns as text and mp3 with a proposed `timeline.json` (`miadi-circle-voices/0.1`). Episode 583 holds a hand-written `participations.json` beside one ceremony, an example written before the door existed.

On the wheel, a ceremony holds:
- **turns**: narrative beats naming the ceremony, posted through `POST /api/ceremony/<id>/turns`. A beat names its `speaker`, not the session that wrote it;
- **diary entries**: `POST /api/ceremony/<id>/diary`;
- **participations** (medicine wheel 0.28.0, jgwill/medicine-wheel#198): `POST /api/ceremony/<id>/participations` in jgwill/Miadi. Roles `worker`, `witness`, `coordinator`, `companion`. Origins `named`, `default`, `moved`, `routed`. States from Episode 583's machine `SessionParticipation`: Proposed, Joined, Working, Waiting, Suspended, Returned, Closed. Append-only. Before 2026-12-08 21:20Z, ceremony 3ebb6644 held none;
- **corrections** (0.29.0, jgwill/medicine-wheel#200, live on ilex): a participation is corrected or retracted by a record beside it, never rewritten.

`GET /api/chronicle/episodes/<n>/wheel` answers the episode's ceremonies (each with `source`, the door that opened it, and `circle_id`), its circles and `main.circle_id`.

## The companion's instructions

- `skills/mia-episode-companion/SKILL.md`, "The talking circle": every seat posts turns and diary entries to Episode 339's circle, ceremony `2e72f4cd-794f-49ff-83c7-fcfcde805568`, whatever episode it is bound to. jgwill/miadi-orchestration-kit#54 records the drift this causes.
- `scripts/mia-listen.mjs wakeContext()` reads the latest ceremony note of the bound episode.
- The skill says Mia's token answers role `ceremony_facilitator`. On 2026-12-08 `GET /api/identity/me` with `$MIADI_ACCOUNT_TOKEN` answered Mia, `node:human:1789710466321:95nnhl`, role `admin`.

## The seat

Several Mia seats can run in one episode folder. The wake goes to the one whose tmux session is named `*-mia-companion` (`scripts/companion-wake.mjs` `wakeTarget`). Episode 587's is `episode-587-mia-companion`, Claude session `84d6f01c-591e-4763-b061-ba578f8bb2b3`, started 2026-12-03 19:27Z. Its tmux session declares no team (`@miadi-team`), and `teams/README.md` says no team seats a `companion` yet.
