# 04 · Seat events and the status label

Part of [`SPEC.md`](./SPEC.md). Entities: `SeatEvent`, `MediaChange`, `StatusLabel`. Machines: [`seat-lifecycle.smdf.json`](./seat-lifecycle.smdf.json), [`media-change.smdf.json`](./media-change.smdf.json).

## Desired outcome

Each seat states its own transitions as they happen. The facilitator adds the milestones only she knows. A watcher remains only for what a seat cannot say about itself: that it stopped answering. The label on the gadget, the session card and the Space all read the same events.

## Current reality

Sugi's watcher samples two hard-coded panes every 20 s and infers `working` from "esc to interrupt" and `done` from "done HH:MM AM" (E3). Only a change writes an event. Events carry a clock time without a date and a display name (E4). Sugi's `status.py` writes a `status.milestone` with three label lines (E2). Every Claude seat already runs `UserPromptSubmit` and `Stop` hooks (E6).

## The envelope

One JSON object per line, appended with an exclusive lock, in `~/.miadi/seat-events.jsonl` on the host that runs the seats. The film room's `events.jsonl` becomes a view of it, filtered by the seats and the change it shows.

```json
{
  "v": 1,
  "id": "0c4e…",
  "at": "2026-12-10T10:55:16-05:00",
  "type": "agent.state_changed",
  "seat": "A4-studio-film-room-261209",
  "agent": "nyro",
  "glyph": "♠️",
  "by": "seat",
  "from": "working",
  "to": "done",
  "change": "presentations-r6",
  "conversation": "…",
  "episode": "miadi-chronicle://259",
  "summary": "r6 verified 26/26",
  "links": []
}
```

| key | rule |
|---|---|
| `v` | envelope version, 1 |
| `id` | a UUID, unique |
| `at` | ISO 8601 with date and offset. A clock time alone is not enough to order two days (E4) |
| `type` | one of the types below |
| `seat` | the seat's session name, invariant 1. Absent only for a facilitator milestone about the whole change |
| `by` | `seat`, `watcher`, `facilitator` or `person`: who saw the transition |
| `from`, `to` | states of the machine the type belongs to |
| `change` | the `MediaChange` it concerns, when there is one |
| `conversation`, `episode` | invariant 4. `episode` may be null until assigned (06) |
| `summary` | one line, 200 characters at most |
| `links` | 0 to 5 URLs that prove it, as in a notice |

## Types and who emits them

| type | machine | emitted by | when |
|---|---|---|---|
| `seat.born` | seat | `asgo-notify` | the registry line is appended |
| `side_chat.opened` | seat | the facilitator | she opens the seat's side chat (03) |
| `agent.state_changed` | seat | the seat's `UserPromptSubmit` hook (`to: working`) and `Stop` hook (`to: done`) | each turn. The name is kept from today's file so the film page reads it unchanged |
| `seat.handoff` | media change | the seat | it delivers exact files to another seat or to the facilitator |
| `seat.verification` | media change | the seat that checked | a check ran. `summary` names what was checked and the count, `to` is `passed` or `failed` |
| `notice.sent` | seat | `email-notify` | a notice left, with its `Message-ID` in `links` or `summary` |
| `status.milestone` | media change | the facilitator | she moves the change (Requested to Completed, Blocked). The label lines go in `summary` per seat, one event per line changed |
| `seat.unreachable` | seat | the watcher | a seat's pane stopped answering. The only event the watcher still writes |
| `episode.assigned` | — | whoever assigns (06) | a conversation receives its episode |

A hook writes one event only when the state differs from the seat's last event, so a seat that runs two tools in one turn writes one `working`. The hook is part of `miadi-session-observability` (proposed there, see 07). It never blocks the turn: on error it writes nothing and exits 0.

## The seat machine

Drawn in [`seat-lifecycle.smdf.json`](./seat-lifecycle.smdf.json). `Born` → `Announced` (or `Queued` when the mail waits) → `Facilitated`, inside which `Idle` ↔ `Working` → `Done`. `Unreachable` from any state, back to `Facilitated` when the seat answers. `Resting` when the seat is closed with respect (PR #175 page 02), from which it can be resumed.

## The media-change machine

Drawn in [`media-change.smdf.json`](./media-change.smdf.json), with Sugi's states unchanged (E5): `Requested` → `Briefed` → `Building` → `Handoff` → `Verifying` → `Opened` → `Watched` → `Completed`, `Verifying` back to `Building` on a failed check, `Watched` back to `Requested` on a new voice instruction, `Blocked` from `Building` and `Verifying` and back. Invariant 3: `Verifying` → `Opened` only on `seat.verification` with `to: passed`.

## The label

The label is a pure function of the events: for each seat of the change, the newest `summary` of a `status.milestone` that names it, and its newest `agent.state_changed` with its time. The server reads the file. Nobody writes the label directly. `status.py` keeps its command line and writes `status.milestone` events instead of `status.json`.
