# Where the companion runs, and how devices record for it

Part of [`SPEC.md`](./SPEC.md). Drawing:
[`two-devices-one-companion.sqdf.json`](./two-devices-one-companion.sqdf.json), a member of
[`orpheus-episode-companion.sysdf.json`](./orpheus-episode-companion.sysdf.json).
RISE 2.5.1. Status: **in progress**, 2026-12-16. S2, S3, S5 and S10 are built (see Steps). The rest is proposed: a
part is built only where a row says so. "Current reality" is what was observed that morning, before them.
Asked for by Guillaume in take 261216063338 of Episode 587 (miadi-chronicle://587).

## Desired outcome

Guillaume opens a composition in Orpheus, and the conversation about it opens with it. One phone
records the notes they play. Another records them singing. They tell the companion what to do with
both. The companion hears each recording when it is stored, makes the music or runs the processing
that was asked for, puts the result in the composition's folder, and says what it made.

It is reached when two phones record one composition at the same time, started by one press, and the
composition's folder holds both recordings, how far apart they started, one result made from both,
and the conversation that asked for it.

## Current reality (observed 2026-12-16)

| code | what exists | where |
|---|---|---|
| V1 | Mia's companion: a person records, types and adds pictures on a page. A service on gaia stores the message, wakes the seat, and gives the reply back to the page | `claude/mia-episode-companion/`, 0.6.38 |
| V2 | One message for voice, typed words and pictures, as the event `companion.message.sent`. It names an episode and a take. It does not name a composition, a ceremony, a companion or a session | `@miadi/companion-message` 0.1.1, jgwill/Miadi |
| V3 | A recording made where no companion listens starts Mia's | `phone-capture`, since 0.6.36 |
| V4 | A companion's seat is one entry of a table in tide (`SEATS`). Mia is the only entry | jgwill/Miadi `runtime/tide-runtime/tide_runtime/companion.py` |
| V5 | Orpheus is one app with the studio and the episode room. The composition page records in the browser and has no companion. The episode room has one | jgwill/eury branch `orpheus/one-app-261214`, not merged (jgwill/eury#26) |
| V6 | Compositions are stored in `/srv/miadi/episodes/miadi-studio/<shelf>/<slug>/`, in the same git repository as the episodes. Guillaume: this is the place for now | `MIADI_STUDIO_DIR` |
| V7 | A device can be told to record over HTTP: `@miadi/capture-client` drives `@miadi/capture-service`. The Termux driver has never run on a phone, and the client's control routes (`/api/recordings/*`) are not the service's (`/api/captures/*`) | both packages' READMEs |
| V8 | ilex has 3656 MB of memory, 1272 MB available, and its disk is 94% used. One Claude Code session takes 120 to 420 MB there. On 2026-10-18 Android stopped the whole Termux app when memory was short, with every session in it | measured over ssh; jgwill/eury `docs/termux-device/heavy-jobs-and-memory.md` |
| V9 | gaia has 64 GB of memory, 41 GB available. eury has 32 GB, 6 GB available. Both have fluidsynth, ffmpeg and abcm2ps. Neither has demucs or basic-pitch on its PATH | measured over ssh |
| V10 | `bin/miacompanionyolo` starts Mia's companion on ilex for an episode. No recording answered by a seat on the phone is on record (step B4) | jgwill/eury#16 |

## W1. The companion runs on a server, and gaia is the first

Guillaume named two choices: the companion on the Android device, calling a server when it needs
processing, or the companion on the server, reaching the devices. This specification takes the
second.

1. **It keeps running.** On ilex, a shortage of memory closes the companion together with the
   recorder (V8).
2. **One companion starts several devices.** Recording at the same time needs one place that knows
   every device and tells them to start. A companion on one phone makes that phone necessary to
   all the others.
3. **The result is already where it belongs.** The composition's folder is on the server (V6). A
   companion on the phone would send each recording out and bring each result back.

gaia comes first because the folder, the message service and the free memory are there. The host is
a setting of the conversation. eury can hold a companion the same way.

**Without a network**, on the land, a device goes on recording and keeps what it recorded. The
companion answers once the device reaches it again. A companion on the phone stays possible with
the same plugin (V10), for a person who needs answers with no network.

## W2. A device is a recording station

A station is a device that has joined a composition and records for it. Two kinds, one contract:

| kind | what it is | state |
|---|---|---|
| **page** | the Orpheus page open in the browser of any phone or computer. Nothing to install | recording in the page is built (V5). Being told to record is not |
| **service** | `@miadi/capture-service` in Termux. It records with the page closed | built, never run on a phone (V7) |

Pages come first, because they cover the iPhone and the Android phones alike.

The contract of a station:

- **It joins by its holder's act**, on that device, for one composition. The holder names it ("the
  guitar", "my voice") and can leave at any time.
- **It shows when it records**, and its holder can stop it there. The companion and the other
  devices cannot start a device that has not joined.
- **It keeps its recording until the server has stored it**, as the phone page does today.
- **It says what happened**: ready, recording since, stored, or why it did not start.

## W3. The interface and the plugin meet in a service

Guillaume asked whether the companion connects directly to the interface. It does not. Three parts,
each replaceable without the others:

```
page (Orpheus, the phone page)
   │  messages, stations, replies
companion service  ──  the folder, the events
   │  wake, reply, results
plugin (Claude Code first, Codex after)
```

- The **page** shows and records. It never knows which agent answers.
- The **service** stores each message, keeps the stations, wakes the seat and holds the replies. It
  is the part of `phone-capture` that is not about one page (V1).
- The **plugin** gives one kind of agent its instructions and its listener. It holds no page and no
  address of a page.

Where each part is:

| layer | where | state |
|---|---|---|
| the message | `@miadi/companion-message` | 0.2.0 published, with W5 |
| pieces of the page | `<companion-extras>` in that package; `@miadi/companion-ui` for the conversation; the Record button and the pause, still written in the phone page | partly built |
| the service | `phone-capture/` in `claude/mia-episode-companion`, one service for every companion | built |
| the seat's side: listen, reply, keep the exchange, status | `scripts/` and the two hook scripts of the same folder | built |
| what differs between companions: id, name, plugin, skill, voice, whether it hears the recording's sound | one entry in `scripts/companions.mjs` | built, for Mia and Orpheus |
| one companion | a plugin with its persona and its skills, which links to that shared folder, and one entry in tide's `SEATS` | Mia's and Orpheus's exist |

**No new npm package was made for the service and the seat's side.** Two packages were planned,
`@miadi/companion-service` and `@miadi/companion-seat`. Both companions are plugins of this kit and are installed
from the same commit, so one folder gives them the same code with nothing to publish between them. A package is
made when something outside the kit needs that code: the composition page of Orpheus (S6) is the first that could.
Two links are needed for a plugin to work once installed: `agents/`, `scripts/` and `decisions/` are linked as
folders, because Claude Code does not load an agent from a linked file.

## W4. A conversation belongs to a room, and a room is an episode or a composition

Opening a composition shows its conversation. It starts nothing. The first message, or the first
recording, starts the companion when none is listening, as V3 does for an episode.

A recording has a **purpose**, chosen by where it is made:

| purpose | made with | what the companion does |
|---|---|---|
| `message` | the Record button of the conversation | reads the words and answers |
| `material` | the composition's recorder, or a station | reads what was stored and measures it. It answers when it was asked to do something with it |

This is what lets one phone record singing for ten minutes while a person talks with the companion
on another.

### Where it is stored

The same folder shape in both rooms. `<conversation>` is `<yymmddHHMM>-<companion>`:

```
miadi-studio/<shelf>/<slug>/companion/<conversation>/                 a composition's conversation
<episode>/ceremonies/<ceremony id>/companion/<conversation>/          an episode's conversation
    conversation.json     the companion, the people, the room, the seat's sessions in order
    p<n>.jsonl            the exchange, one file per seat that took part, as today
    captures/<take>/      capture.json, message.json, pictures/, the transcription
```

- The folder of the recordings is named `captures/`, as in an episode. The listener, the page, the wake and
  `@miadi/capture-service` then take a conversation's folder wherever they take an episode's, with no second
  reader. Its id is its path under the chronicle root.
- A finished conversation has `closed_at` in `conversation.json`. It stays readable and leaves the page's list.
- One ceremony holds several conversations, with one companion or with several. Two people can each
  hold their own.
- A composition related to an episode keeps its conversation in the composition. The episode's
  relation to the composition leads to it. Nothing is copied.
- `material` is stored as the composition stores its clips today, not in the conversation. The
  exchange names it.
- The episode's own conversation stays in `captures/` and `companion/p1.jsonl`, and goes on there. Each further
  conversation uses the new place. This replaces the answer given to Q2 of
  `claude/mia-episode-companion/rispecs/companion-in-circle/03-companion-in-circle.spec.md`, which
  kept every take in `captures/`, because Guillaume asked for the takes to be in the ceremony.

## W5. The message says which room, which companion and which session

`companion.message.sent` 0.2.0 adds four fields. A reader of 0.1.0 still finds what it knows.

| asked for | field | state |
|---|---|---|
| audio | `voice.recording` | 0.1.0 |
| transcript | `voice.transcript`: `{ path, sha256, language }` | 0.2.0 |
| typed note | `text` | 0.1.0 |
| images | `pictures[]` | 0.1.0 |
| episode, ceremony, composition | `room`: `{ kind: "episode", episode, ceremony }` or `{ kind: "composition", shelf, slug }`. `episode` stays at its place for an episode | 0.2.0 |
| companion, session | `companion`: `{ id, conversation, session }`. `session` is absent when the message starts the companion | 0.2.0 |
| what it is for | `purpose`: `message` or `material` | 0.2.0 |

## W6. What happens in a composition is a stream of events

Each event has the fields of `MiadiEventEnvelope` and is one line on the host, as messages are
today. The seat's listener reads them in order, and wakes for those that ask something of it.

| event | written by | wakes the companion |
|---|---|---|
| `companion.message.sent` | the service | yes |
| `station.joined`, `station.left` | the service | no |
| `recording.started`, `recording.stopped` | the station, through the service | no |
| `composition.take.stored` | the service | when an instruction in the conversation waits for it |
| `processing.started`, `processing.finished`, `processing.failed` | the job | on finished and failed |
| `composition.result.stored` | the job | no. The page shows it |

A standing instruction ("each time I sing a verse, give me its notes") is kept in
`conversation.json` with the person's words. It is what makes a stored take wake the companion.

## W7. Record together

1. The person presses **Record together** on one page, or asks the companion to.
2. The service sends `start` to every station that joined, with one `group` id.
3. Each station starts, and answers with the moment it started on its own clock and the difference
   it measured with the service's clock.
4. The page names the stations that record and the one that did not, with its reason. The others
   go on.
5. One **Stop** ends them all. Each recording is stored with `group`, `started_at` and
   `offset_ms`.

A group can hold stations of several compositions. Each recording goes to the composition its
station joined.

Browsers do not start at the same instant, so the recordings are aligned afterwards.
`offset_ms` says how far apart they started and how it was measured: by the clocks first, then by
the sound the recordings share, when they share one.

## W8. Processing is a job on the server

- A job names its inputs by sha256, the tool and its version, the host, when it started and ended,
  and its output. A job asked twice on the same inputs gives the output that exists.
- One heavy job at a time on a host. Others wait, and the page says so.
- The tools are the packages [`SPEC.md`](./SPEC.md) names (F3, F4): `@miadi/ava8-measure`,
  `@miadi/songbird`, `@miadi/jeremyai`, and `jamai-core` for separating and hearing a recording.
  jamai-core gives 6 min 47 s to separate 140 s of sound. A job of that length reports while it runs.
- What must answer in milliseconds stays off this path: the reflex tier of
  [`04-live-movement-interpretation.spec.md`](./04-live-movement-interpretation.spec.md).

## W9. Several people, several companions

Added from Guillaume's take 261216065021. Today one companion answers in an episode, in one thread.
The need: Guillaume talks with Mia from their phone while Jerry opens another conversation with Mia in
the same episode, and Orpheus holds a third about a composition.

- **A conversation is one person or group with one companion.** Each has its own ceremony in the
  episode, its own seat and its own folder (W4). Two people with Mia are two seats of Mia.
- **Seats run on one server or on several.** `conversation.json` names the host of its seat. The
  page reaches a conversation, never a host.
- **The seat's name carries its conversation.** The episode's own seat is `episode-<n>-mia-companion`. A further
  conversation's is `episode-<n>-<yymmddHHMM>-mia-companion`, opened with `tide companion open --conversation
  <folder>` (ironsilk 0.9.126). A ceremony can hold several conversations, so the folder is what names one.
- **A door names the ceremony.** `tide companion open --ceremony <id>` (ironsilk 0.9.140, jgwill/Miadi#1197) is what
  the ceremony page, the circle page, the Chronicle room and the cockpit use. In the root ceremony Mia's is the
  episode's own seat. Elsewhere tide goes on with the conversation the person has open there with that companion, or
  starts one, and opens it as `--conversation` does. D1 of `companion-in-circle/03-companion-in-circle.spec.md` holds
  the rule.
- **The phone page lists the conversations** under "Conversation", and starts one: the person's name, and the
  companion they talk with, Mia or Orpheus (mia-episode-companion 0.6.41 to 0.6.45). Starting one opens a ceremony in
  the episode's main circle, with the service's own account. The first recording starts the seat.
- **What a companion made is heard where it is said.** A sound in a reply plays under its words, and a score or a
  picture opens from a card. The service gives only the files a reply's cards name, inside the episode's folder.
- **A seat that closed is resumed as itself** by the next recording, with what it knew (ironsilk 0.9.128).
- **Not built:** the person signs in with their own Miadi account, so a conversation knows who speaks. Until
  then it knows the name that was typed. The list in the episode room waits for S6.- **The speaker may be an agent.** The message's `actor.kind` already allows it.
- **A composition works the same way** (S4). The page lists the compositions after the episodes. No ceremony is
  opened, the takes are registered on the wheel with `composition: "<shelf>/<slug>"`, and the exchange stays in the
  conversation's folder. The seat is `composition-<shelf>-<slug>-<yymmddHHMM>-<companion>-companion` (ironsilk
  0.9.129). Opening the conversation from an episode the piece is related to is not built.

The episode room and the music studio are one application on the Android device, Orpheus
(jgwill/eury#26). Guillaume asks for this as the direction, not as today's work.

## What this answers in SPEC.md

| code | question | recommendation |
|---|---|---|
| Q1 | Inside Mia's plugin, or its own? | Its own plugin, `claude/orpheus-companion`. Both use one shared folder (W3). Built |
| Q3 | Its name | `orpheus-companion`, the name Guillaume uses. It works in compositions and in episodes, so "episode" leaves the name. Built |
| Q4 | Who speaks on a music take | Orpheus, one voice in its own conversation. Work that JamAI or Mia did is credited to them in the reply |
| Q2 | jgwill/miadi-orchestration-kit#44 | unchanged: Jerry and Guillaume settle it. Its method becomes the plugin's skills |

## Steps

Each step can be used when it ends. S10 was built first, then S3 and S5 together, then S4. S5 did not need a
composition: Orpheus answered in a conversation of an episode first, and S4 gave it the compositions.

| code | step | done when | waits for |
|---|---|---|---|
| S1 | Test two phones, one of them the iPhone: a page that has joined starts recording on a message from gaia, with no tap | two recordings stored, with the measured difference; or the answer that Safari needs a tap each time | nothing |
| S2, **done** 2026-12-16 | `@miadi/companion-message` 0.2.0 (W5) | Mia's page sends it, and a reader of 0.1.0 still reads it | nothing |
| S3, **done** 2026-12-16 | One shared folder for the service and the seat's side, and `companions.mjs` for what differs (W3) | Mia's tests pass, and she answers from it | S2 |
| S4, **done** 2026-12-21 | A conversation in a composition: folder, service, wake (W4). Tried on `miadi-studio/aureon/ava005`, conversation `2612161511-orpheus`: Orpheus read the piece's two MIDI files, wrote and rendered a two-bar line, sent both as cards, and changed nothing in the piece | a message sent from a composition is answered in it | S3 |
| S5, **done** 2026-12-16 | The plugin `orpheus-companion` for Claude Code, and its seat in tide. Tried in Episode 587, ceremony `77e858f2-6e1a-4132-bf06-79ab5b34ecc4`: it named the seven recorded notes, wrote and rendered two bars, and changed the last note when asked | Orpheus answers with its own name and voice | S3 |
| S6 | The conversation on the composition page of Orpheus | Guillaume talks with Orpheus from a composition on the phone | S5, and jgwill/eury#26 merged |
| S7 | Stations and Record together (W2, W7) | the desired outcome's two phones | S1, S6 |
| S8 | Processing jobs (W8) | one result made from both recordings | S5 |
| S9 | The Codex plugin on the same packages | the same conversation, answered by Codex | S5 |
| S10, **built** 2026-12-16 | Several conversations in one episode (W9). Tried in Episode 587 with a second conversation that Mia opened, answered by its own seat while the episode's own listened (ceremony `0409055d-b576-445e-bde7-c0870b912f2b`) | Guillaume and Jerry each talk with Mia in one episode, at the same time | Jerry and Guillaume |

## W10. The companion takes part under its own name

Built 2026-12-24 (jgwill/Miadi#1197), and tried with an invented agent on a wheel of its own. It takes effect for Orpheus
when a person has defined it.

- **Its kind.** Orpheus has no account on a host. It is a client agent hosted by the server agent whose account its seats
  run in (D3 of [`03-specify-agent-kinds.md`](../server-and-client-agents/03-specify-agent-kinds.md)).
- **One value says its node.** `MIADI_ORPHEUS_PERSON`, on the host. The kit and tide both read it. No id is in the code.
- **Its seat writes its participation**, role `companion`, once per session: when it starts, or when it next listens in a
  conversation that was already open. That conversation keeps its exchange file and its numbers (W4).
- **Never another agent's name.** The id must be an active agent called Orpheus. A token of another agent in
  `MIADI_SEAT_TOKEN`, or an account that answers as a person, writes nothing.
- **Its voice in the circle needs its own token and a seat there.** Miadi takes the speaker of a turn and the author of a
  diary entry from the token that signs, and refuses both from an agent that is not seated in the circle. A person gives
  each. The participation needs neither: the account of the host may name Orpheus.
- **Several people talk with it.** Anyone who reaches the phone page starts a conversation of their own with Orpheus, and
  is answered by a seat of their own (W9). On the wheel, whom an agent serves is a list: each person is named with the
  words that were said about it.

## Found by the trials, and built

- **A recording can be heard and never answered.** The seat counts it as heard when it wakes. When the seat then
  stops, because it closes or because its account reached a usage limit, nothing brought the recording back. In the
  trial of S4 the answer came five days later, when Mia asked for it. Since mia-episode-companion 0.6.49 a recording
  is finished when it is answered. A seat that has waited at its prompt for 15 minutes with a recording it heard and
  did not answer is given that recording again, with the date it was first heard. The capture service does it, so a
  seat that comes back after a restart needs no one to ask. Each return waits twice as long as the one before, up to
  four hours. While a usage limit holds the seat, it waits: Claude Code, or tide, has the seat go on at the reset first
  (jgwill/Miadi#850). A seat that answered some other way says so with `mia-listen heard <take>`.

## Not known yet

- Whom Orpheus comes from, and whom it serves. A person who made an agent says so when they define it in Miadi, and
  their name is kept with it. Until then Orpheus takes part in no ceremony, and its replies are kept in the
  conversation's folder (W10).
- Whether Safari on an iPhone starts a recording with no tap once the microphone was allowed, and
  whether it goes on while the screen is locked. S1 answers.
- Which processing Jerry means when they say that some of it cannot run on the phones. The one with a
  measured time here is jamai-core's separation (W8). S8 starts with Jerry's list.
- Whether the Termux driver records on ilex. It matters only for a station that works with its page
  closed.
- How closely two recordings can be aligned by the sound they share.
