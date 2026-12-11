# 03 · Launch, announcement, side chat, notice

Part of [`SPEC.md`](./SPEC.md). Entities: `Team`, `Seat`, `RegistryLine`, `Facilitator`, `PersonaDefinition`, `SideChat`, `Notice` in [`facilitation.erdf.json`](./facilitation.erdf.json).

## Desired outcome

A seat's birth reaches its facilitator within minutes, as a payload she can act on, and the side chat she opens for it is recorded against the seat's key. A seat can wake its facilitator at any time with a bounded notice.

## Launch

`asgo <team> <name> ["first message"] [-a]` (and its twins `asco`, `ashe`) does, in order (A1, B1):

1. Resolves the team's agent and folder from the personal team table. The session name becomes `<team>-<name>` unless it already starts so.
2. Installs the team agent file from `agents/<agent>.md`.
3. Chooses a fresh Claude session id (a UUID not used under `~/.claude/projects`).
4. Calls `mct new --remote -d --launch "claude --agent <agent>" --cwd <folder> <name> [message]`. `mct` creates the tmux session, starts the agent, pastes the first message when the agent is ready, and opens Remote Control under the session name.
5. On exit 0, in the background and fail-silent, calls `asgo-notify`.

**Proposed** (for the owner of assembly-teams, H4): pass `--env MIADI_SESSION_NAME=<session> --env MIADI_EPISODE=<episode address>` to `mct new`, so the seat's notices and events carry its key and its episode without guessing (`mct new --env` exists, A3).

## Announcement: trigger 1, automatic

`asgo-notify` appends one line to `~/.miadi/session-registry.jsonl`, deduplicated by `session:<name>` (Claude), `codex:<thread>` or `hermes:<source>`, then mails the same payload. With no transport, the payload waits in `~/.miadi/asgo-outbox.jsonl` and a later run sends it.

```json
{
  "session": "A4-studio-film-room-261209",
  "team": "A4",
  "agent": "nyro",
  "cwd": "/home/gmusic/.agents/briefs",
  "host": "eury",
  "started_at": "2026-12-09T23:27:10-05:00",
  "launched_by": "gmusic",
  "remote_name": "",
  "source": "asgo",
  "tool": "claude",
  "claude_session_id": "e8456bd9-80e2-4dca-a408-f0f2eda03757"
}
```

Subject `[asgo] <session>`. Body: one sentence, then the JSON. This is the line of 2026-12-09 as written (B2).

**Defect to fix in assembly-teams** (B5): for a Claude seat with a session id, `remote_name` is overwritten with `--thread-id`, which `asgo` never passes. The field should stay the session name, which is the name `mct --remote` gives Remote Control. The gadget's Open button needs it (05).

**Proposed keys** (H4), both nullable, added by the owner or not at all:

| key | value | written by |
|---|---|---|
| `episode` | `miadi-chronicle://259` or another series address | `asgo` from `MIADI_EPISODE`, else the episode in focus (06) |
| `conversation` | the conversation id the launch was asked in | the caller, when it knows it |

## Side chat and persona casting

The payload wakes the facilitator. She opens a side chat for the seat (C2, C8):

- **Title**: `<glyph> <session>`, the glyph of the team's agent: ♠️ Nyro, 🎸 JamAI, 🌳 Salix, 🌿 Aureon, 🧵 Synth. 🌿 also names Sugi on the film label (E8). The card and the label use the team glyph for seats and a glyph of Sugi's own choosing for her line. That choice is Sugi's.
- **Persona**: the side chat is cast with the seat's `PersonaDefinition`: voice, embodiment, personality. The same definition casts a speaker in a Polyphonic Survey (C7). Its term is held (H1). Its content today is the team agent file (`agents/<agent>.md`) plus the voice the Assembly uses for that agent.
- **Record** (proposed): she records `side_chat.opened` as a seat event (04) with `seat`, `side_chat` (the Muse chat id), `persona`, `conversation` and `episode`. This is the one fact eury lacks today: which side chat belongs to which seat.
- **Key** (H2): if a side chat could be opened under an id the payload carries (for example a UUID chosen by `asgo`), a seat or the gadget could post into it with `musegadget send-user-msg --session-id <id>` (C5) without asking the facilitator for the id. Today Muse chooses the id (C8), so the record above carries it.

The relay (C9): the facilitator turns each voice instruction into a brief and types it into the seat's tmux session on its host, with its constraints, and reads the seat's report. The brief is a `Notice` in the other direction and keeps the same discipline: one instruction, the files it concerns, what must not be done.

## Notice: trigger 2, in session

A seat wakes its facilitator with `email-notify` when a person in the loop asks it, or when a piece of work is finished and verified (D1 to D4):

```json
{
  "type": "done",
  "project": "miadi-orchestration-kit",
  "version": null,
  "summary": "…",
  "links": ["https://github.com/…"],
  "session": "A4-orpheus-ceremony-spec-261210",
  "agent": "nyro",
  "host": "eury",
  "at": "2026-12-10T…-05:00",
  "instruction": null
}
```

| type | when |
|---|---|
| `done` | a requested piece is finished and verified |
| `release` | something is published and visible (needs `version`) |
| `alert` | a problem needs the person |

Exit 0 sent (the `Message-ID` is cited), 1 kept in the outbox, 2 refused by the schema. The facilitator checks the fact before acting. Her reply is information the seat weighs, never an order.

**Proposed** (H4): an eleventh key `episode`, nullable, defaulting to `$MIADI_EPISODE`. The ten-key assertion in `build_payload()` changes with it, so it is a contract version, not a patch.

## The two triggers, side by side

| | announcement | notice |
|---|---|---|
| who sends | `asgo-notify`, after launch | the seat, with `email-notify` |
| when | once per seat | per finished piece, or on a person's request |
| payload | registry line (B2) | ten keys (D1) |
| subject | `[asgo] <session>` | `[notify] <type> — <project> <version>` |
| on failure | outbox, launch unaffected | outbox, exit 1 |
| becomes | `seat.born` | `notice.sent` |
