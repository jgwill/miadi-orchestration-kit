# Companion in circle

**System:** `companion-in-circle.sysdf.json` (data: `companion-exchange.erdf.json`; usage: `a-take-in-the-ceremony.sqdf.json`). **Capability:** `miadi-capability://jgwill/miadi-orchestration-kit/plugin/mia-episode-companion`. **Issues:** jgwill/miadi-orchestration-kit#54, jgwill/Miadi#1197. **Version:** 0.1, 2026-12-08.

A companion seat takes part in a ceremony of its episode, and the exchange between the seat and its person is kept in that ceremony. Five parts, in build order. Part 1 is built.

## Decisions

### D1. The ceremony a companion serves

The ceremony its launch names, else the episode's root ceremony.

- **Named at launch.** `MIADI_MIA_COMPANION_CEREMONY=<ceremony id>` in the seat's environment , or `tide companion open --ceremony <id>` (ironsilk 0.9.140), which writes that variable on the seat's launch line. The participation's origin is `named`.
- **The root ceremony.** Read from `GET $MIADI_API_URL/api/chronicle/episodes/<n>/wheel`: the ceremony whose `source` ends with `/api/chronicle/episodes/<folder>/circle` (the episode's circle door opened it), else the oldest ceremony whose `circle_id` is `main.circle_id`. The origin is `routed`: a rule placed the seat, not its launch.
- **tide reads the same rule from the folder.** The root ceremony is the one the episode's circle door opened (`ceremonies/<id>/notes.md` says through which door), the latest when a closed one was followed by another. tide does not use the `main.circle_id` fallback. On 2026-12-22, over the 248 episodes Miadi lists, 46 have a ceremony their circle door opened, none has a root by the fallback alone, and 202 have none.
- **No root ceremony at the door.** `tide companion open` with no ceremony named refuses such an episode, says why, and opens nothing (Guillaume, 2026-12-22). The CompanionOpener and the phone page show tide's reason.
- **No root ceremony at the seat.** A seat started another way writes nothing and says so in one line. It opens the episode's circle only when the conversation asks for it (`chronicle-episode` S15), as jgwill/miadi-orchestration-kit#54 says.

The root ceremony is chosen over a separate "companion circle" (the 2026-12-07 outline on jgwill/Miadi#1197): every registered episode already has one, the person is seated in it, and the circle's memory already reads it. A second companion, a second person or another persona opens its own ceremony in the root circle (`POST /api/circles/<main circle>/ceremonies`) and is launched with it named. Opened in a ceremony other than the root, a seat has its own conversation there, in `ceremonies/<id>/companion/<yyMMddHHmm>-<seat>/`. Each conversation then has its own ceremony, as Guillaume asked.

### D2. The seat's participation (part 1, built)

At SessionStart, the plugin's hook runs `scripts/companion-participation.mjs join --hook`. When the session is the episode's companion seat, it writes one participation:

```json
{
  "session": { "session_id": "<Claude session id>", "agent": "claude", "host": "<host>", "cwd": "<episode folder>",
               "tmux": "<tmux session>", "resume_command": "cd <episode folder> && claude --resume <id>" },
  "role": "companion",
  "origin": "routed | named",
  "state": "Joined",
  "joined_at": "<now>",
  "session_type": "<@miadi-team> on claude"
}
```

- **Which seat.** A session in an episode folder whose tmux session is named `*-mia-companion` (the wake's own rule), or whose launch names a ceremony. A helper seat that loads the plugin in the same folder writes nothing.
- **Signed** with `$MIADI_ACCOUNT_TOKEN`, the seat's own token. `speaks_as` is the caller. `$MIADI_PERSON_TOKEN` is never read. Without the seat token, nothing is written and the seat is told why.
- **Once per Claude session.** Before writing, the seat lists the ceremony's participations and finds its own session id with role `companion`. A resume keeps the session id, so it finds it and writes nothing.
- **`session_type`** is written only when the tmux session declares `@miadi-team`.
- **The seat is told** in one context line: the ceremony, whether it is the root one or named, and the participation's id. A refusal is one line with Miadi's reason. The hook always exits 0 and never holds the seat's start.
- **A seat that started before the hook** is recorded with `join --session <id> --tmux <name> --joined-at <its start>`. Episode 587's seat was recorded this way on 2026-12-08: participation `3ebb6644-60a7-482f-9a24-a75b3831ccb3/p1`, joined at its session start, 2026-12-03 19:27Z.
- **Reversible.** A wrong participation is retracted through a correction (jgwill/medicine-wheel#200), never rewritten.

### D3. The exchange record (part 2)

Each item of the conversation becomes one line of the ceremony's exchange, written by the seat that took part:

`<episode>/ceremonies/<ceremony-id>/companion/p<n>.jsonl`, where `p<n>` is the seat's participation number in that ceremony. One file per participation, so a file has one writer and two seats never interleave lines. A reader merges the folder's files by `at`.

```json
{ "schema": "miadi.companion-exchange.v1",
  "id": "<ceremony-id>/<kind>:<item id>",
  "ceremony_id": "<ceremony-id>", "participation_id": "<ceremony-id>/p<n>",
  "kind": "take | reply | walk | mark | retract",
  "at": "<ISO time>",
  ... }
```

| kind | written when | holds |
|---|---|---|
| `take` | the seat hears the take (the listener wakes on it, or `heard`) | `item_id` = tlid, `capture` = `captures/<tlid>/capture.json`, `recorded_by`, `transcript` (the transcript's path and sha256), `canvas` when the take was spoken at a drawing |
| `reply` | `mia-listen reply` posts it | `item_id` = the reply's id (the one phone-capture already gives), `answers` (tlid or null), `also` (the tlids of the other takes it answers, when there are several), `text`, `related`, `origin` |
| `walk` | `mia-listen reply --steps` posts it | as `reply`, with `steps` inline (at most 24) |
| `mark` | the seat answers a mark (`reply --mark`) | `item_id` = mark id, `drawing`, the mark's words, and the reply that answered it |
| `retract` | the person asks that a line be withdrawn | `target` (a record id), `reason`, `asked_by`. The target line stays; readers leave it out |

- **Ids.** A record is cited as `<ceremony-id>/<kind>:<item id>`, for example `3ebb6644-60a7-482f-9a24-a75b3831ccb3/reply:9719e28d-74fe-4d6f-a1fe-22a3cc973b3e`, alongside the participation's `<ceremony-id>/p<n>`.
- **Append-only**, as participations are. A correction is a new line.
- **Committed** by the seat with the episode's other textual files, by name, as takes are today.
- **The person's words are the person's.** A take line names the take and its transcript. It does not restate them as the seat's words, and it never speaks as the person.

### D4. What moves and what stays

| item | stays | moves or is added |
|---|---|---|
| take | `captures/<tlid>/` with its contract, the ilex recorder's parity and the wheel's capture records | a `take` line in the exchange. capture.json gains an optional `ceremony` block `{id, participation_id}` when the take was recorded for a ceremony (part 3) |
| reply | phone-capture's `replies/<episode>.jsonl` and `replies/audio/` stay as the page's delivery and voice cache | the reply's words and steps are written into the exchange, with the same id. The exchange is the record; the cache can be rebuilt from it |
| walk | the steps' source files | the steps, inline in the `walk` line |
| mark | the drawing's `.marks.json` sidecar | a `mark` line naming it, written when the seat answers |
| what the seat heard | `$XDG_STATE_HOME/miadi-mia-companion/` (seat state, not conversation) | nothing |
| ceremony `notes.md`, `voices/` | unchanged | `companion/` beside them |
| the replies already given | | `mia-listen exchange import` writes a line for each reply and heard take of the episode, matched by id, once (Episode 587: 108 replies) |

The audio is not moved into git: a take's `.m4a` is gitignored and a reply's mp3 is rendered on demand from its words.

### D5. What the factory room reads (parts 3 and 4)

- **phone-capture** answers `GET /api/thread?episode=<folder>&ceremony=<id>` with the items of that ceremony, in the shapes the page already reads, and a recorder sends `ceremony=<id>` with a take or its parts. Without `ceremony`, the thread and the take are the ones it serves today. A ceremony the episode holds no folder for is a 404.
  - **The root ceremony.** Its thread is what `companion/p<n>.jsonl` names, retracted lines left out, and the takes the seat has not read yet: recorded for this ceremony, or newer than the last `take` line and naming no other. A reply the exchange holds and this host does not is shown from the exchange, without its voice. A take stays in the episode's `captures/`, its `capture.json` holds `ceremony: {id, participation_id?}`, and it wakes the episode's seat. Its `message.json` names no ceremony, as `@miadi/companion-message` says of a take kept there.
  - **Another ceremony.** Its thread is its conversations' folders. A take goes to the conversation open there and wakes that seat. With none open, or several, the take is refused with a 409 that says so before anything is stored.
- **The episode room** (jgwill/Miadi): the Talk dock passes the ceremony it shows. The ceremony's page shows its participations (`GET /api/ceremony/<id>/participations` exists) and the companion's exchange beside the turns, read from the episode folder through `resolveEpisodeDir` by a new `GET /api/ceremony/<id>/exchange`, with the reading rules the room already applies to takes (a writer for takes).
- **The circle's memory** answers from the exchange as it does from turns and diary entries, reading the same door (jgwill/Miadi#1197, S5).

### D6. Turns go to the participation's ceremony

What Mia chooses to post as a turn or a diary entry goes to the ceremony her participation names, not to Episode 339's. The skill's "The talking circle" says so, `mia-listen status` prints the ceremony and the participation, and the wake names the ceremony its excerpt came from (jgwill/miadi-orchestration-kit#54's action steps). Episode 339's circle stays the room for the relationship itself.

### D7. What the wheel needs

For parts 1 to 4: nothing beyond 0.28.0 and 0.29.0. The participation, its corrections and its role exist. The exchange stays on disk, in the episode, where the takes already are.

Two additions, written as part 5 and asked on jgwill/medicine-wheel:
- **W1.** A turn and a diary entry carry an optional `participation_id`, so the ceremony shows which session wrote each turn. Today a beat names its `speaker` only.
- **W2.** A participation's later states (Waiting, Suspended, Returned, Closed, with `left_at` and `resumption`) are written as the participation events that jgwill/medicine-wheel#200 already plans (catalog 0.4.0). A correction is for a wrong record, not for a state change. Until those events exist, the companion's participation stays `Joined`.

## Creative Advancement Scenarios

**Creative Advancement Scenario**: A companion takes its place

**User Intent**: Guillaume wants the companion of an episode to be found in the episode's ceremony.
**Current Reality**: The seat runs in `episode-587-mia-companion`, bound to the folder, related to no ceremony.
**Natural Progression Steps**:
  1. The seat starts or resumes; the hook asks the episode's wheel for its root ceremony.
  2. The seat lists that ceremony's participations and finds none for its session.
  3. It writes one, role `companion`, signed with its own token, and is told its id.
**Achieved Outcome**: The ceremony's participations name the companion's session, its tmux session and how to resume it.
**Supporting Features**: `companion-participation.mjs`, the SessionStart hook, `POST /api/ceremony/<id>/participations`.

**Creative Advancement Scenario**: A take and its reply are kept in the ceremony

**User Intent**: Guillaume records a take from the phone and later finds it, with Mia's answer, in the ceremony.
**Current Reality**: The take lands in `captures/`; the reply lives in phone-capture's state on one host.
**Natural Progression Steps**:
  1. The listener wakes on the take; the seat writes a `take` line in `companion/p<n>.jsonl`.
  2. Mia answers through `mia-listen reply`; the same words, with the same id, become a `reply` line.
  3. The seat commits the lines with the take's textual files.
**Achieved Outcome**: The ceremony's folder holds the conversation in order, in git, with ids that the phone page and the room already use.
**Supporting Features**: the exchange record (D3), `mia-listen reply` and `heard`, the episode's git.

**Creative Advancement Scenario**: A second conversation in the same episode

**User Intent**: A second person, with their own factory account, talks with Mia in the same episode.
**Current Reality**: One companion seat per episode, one thread per episode.
**Natural Progression Steps**:
  1. A ceremony is opened in the episode's root circle for that conversation.
  2. A seat is launched with that ceremony named; it writes its participation, origin `named`.
  3. The page records takes for that ceremony, and the room shows each ceremony's thread.
**Achieved Outcome**: Two conversations in one episode, each in its own ceremony, each read on its own.
**Supporting Features**: D1, the take's `ceremony` parameter (part 3), the room's ceremony thread (part 4).

**Creative Advancement Scenario**: Another agent builds its own companion

**User Intent**: An agent (Ava, Orpheus) accompanies a person in an episode the way Mia does.
**Current Reality**: The companion's shape is written only in Mia's plugin.
**Natural Progression Steps**:
  1. The agent writes its participation, role `companion`, with its own token, in the ceremony it serves.
  2. It writes its exchange lines with the same schema in `companion/p<n>.jsonl`.
**Achieved Outcome**: The room, the ceremony page and the memory read its conversation without knowing which agent wrote it.
**Supporting Features**: the participation (D2), the exchange schema (D3), `speaks_as` naming the agent's own node.

## Open questions

Each has a recommended answer. The circle of the ceremony or Guillaume rules.

### Q1. Does a reply's voice enter the episode?
Recommendation: no. The mp3 stays phone-capture's cache, rendered from the words, and the reply line records the voice's sha256 once rendered. `voices/` in a ceremony stays for spoken circle turns.

### Q2. Does a take recorded for a ceremony move under the ceremony's folder?
Recommendation: no. `captures/` keeps the recorder's contract on gaia and ilex. The `ceremony` block in capture.json and the `take` line relate it.

### Q3. Root ceremony or a companion circle by default?
Recommendation: the root ceremony (D1). Built that way tonight.

## Data

The records, their keys and relations are drawn in `companion-exchange.erdf.json`: Episode, Circle, Ceremony, Identity, AgentSession, Participation, ExchangeRecord, Take, Reply, Mark, Turn. Each entity's description says whether it exists today or is proposed.
