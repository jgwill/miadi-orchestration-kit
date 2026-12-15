# 4 · Export: who takes up each part

Each part goes to the owner of the code it changes. Nothing here is built. Each row says how its builder proves it built.

| code | part | taken up by | where | proof it is built |
|---|---|---|---|---|
| X1 | `remote_name` keeps the session name for Claude seats (B5) | Jerry | Gerico1007/assembly-teams `bin/asgo-notify` | a new `asgo` launch writes `remote_name` equal to `session`. Old lines stay as written |
| X2 | `asgo` passes `--env MIADI_SESSION_NAME=<session>` and, when known, `--env MIADI_EPISODE=<address>` to `mct new` | Jerry | `shell/asgo.sh` | `email-notify --dry-run` inside a new seat prints the session and the episode without flags |
| X3 | `episode` and `conversation` keys in the registry payload, nullable (H4) | Jerry | `bin/asgo-notify` | the tests in `tests/` that send nothing show both keys, null when unknown |
| X4 | `episode` as an eleventh notice key, a contract version (H4) | Jerry | `bin/email-notify`, `skills/email-notify/SKILL.md` | `build_payload()` asserts eleven keys and the skill shows them |
| X5 | one writer for `~/.miadi/seat-events.jsonl` (envelope v1, lock, no write on error), called by `asgo-notify` (`seat.born`), `email-notify` (`notice.sent`), `status.py` (`status.milestone`) and the watcher (`seat.unreachable`) | Jerry, with Sugi for `status.py` | assembly-teams, `~/studio-berceuse/film-room/tilia-remote/` | the scenario of [`a-seat-is-born-and-facilitated.sqdf.json`](./a-seat-is-born-and-facilitated.sqdf.json) leaves one event per message that names an event, with date, seat and conversation |
| X6 | `agent.state_changed` from the `UserPromptSubmit` and `Stop` hooks, through X5's writer when it is on the path, nothing otherwise | the kit's T1 (observability) | `claude/miadi-session-observability` in this kit | a seat with the writer on the path logs working then done for one turn, and a seat without it logs nothing new |
| X7 | `side_chat.opened` and `SeatInCeremony` recorded when Sugi opens a seat's side chat | Sugi | through X5 on eury, by SSH as she does for the label | each new card on Tilia has a side chat |
| X8 | the session card and its buttons, G1 to G6 of [`05-gadget.spec.md`](./05-gadget.spec.md) | Jerry | eury's film-remote server and Tilia's page | a seat launched with `asgo` shows on Tilia within 10 s of `side_chat.opened` |
| X9 | conversation records and episode assignment, rules 1 to 5 of [`06-episode-moment.spec.md`](./06-episode-moment.spec.md) | Sugi opens conversations, Jerry writes `episode-in-focus.json`, H5 names the minting identity | eury, Muse | the events of one conversation all carry its id, and its `episode.assigned` names the rule that held |
| X10 | the `rispecs:` entry of Episode 259 | the seat that mints it, on Guillaume's decision (H5) | the chronicle | `episode.yaml` cites `rise://jgwill/miadi-orchestration-kit/rispecs/orpheus-facilitation-ceremony/SPEC.md` pinned to a commit |

## Questions to their owners

H1 to H6 of [`SPEC.md`](./SPEC.md). H3 (which ceremony types start seats) goes to William in this pull request's review. H1 goes to Iggy's side through Guillaume. H2 and H4 are Jerry's, with Sugi.

## Capability

When X6 is built, the kit states it in `.miadi/capabilities.jsonl` with this folder in its `specifications`. The rest belongs to assembly-teams, which has no capability file today.

## Recorded

- Issue: jgwill/miadi-orchestration-kit#220.
- Episode: 259 (miadi-chronicle://259), staged and not minted. This seat writes nothing in the chronicle. X10 records it when 259 is minted.
