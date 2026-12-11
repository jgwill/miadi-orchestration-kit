# 05 · The gadget: a session card on Tilia, facilitate and notify

Part of [`SPEC.md`](./SPEC.md). Entities: `Gadget`, `SessionCard`, `SideChat`, `SeatEvent`. Asked by William and Jerry at 11:43 ([`00-input-verbatim.md`](./00-input-verbatim.md)). Jerry builds from this chapter.

## Desired outcome

When Sugi opens a side chat for a new seat, a card for that seat appears on Tilia within seconds. Jerry sees who was born, in which team, as which persona, and what it is doing now. From the card he can open the seat, watch it, speak to it through Sugi, and ask Sugi to tell the circle where it stands, without a computer.

## Current reality on Tilia

- Tilia is a Samsung Galaxy A20, rooted, with Ubuntu 24.04 inside, paired as Muse gadget node `homelink-d4da6c` (E7). Its gadget Linux was offline on the morning of 2026-12-10.
- The film remote page runs in Tilia's browser against eury's `server.py` on `127.0.0.1:8917`, over USB with `adb reverse`. It polls `/status` every 3 s and shows one line per agent with its glyph (E1, E2).
- The Muse Linux Gadget SDK on a paired host posts into a side chat with `musegadget send-user-msg --session-id <id> "<text>"`, can wait for the answer from that side chat only (`--wait`), and can mark a spoken turn with `device="mcu-wearable"` so Muse answers in short sentences (C5).
- Muse can run `system.run`, `file.read`, `file.write` and `device.health` on a paired gadget.

## The session card

One card per seat, born on `side_chat.opened` (03), newest first.

| field | from | example |
|---|---|---|
| glyph | team agent | ♠️ |
| team | registry line `team` | A4 |
| session | registry line `session`, the seat's key | A4-studio-film-room-261209 |
| persona | the side chat's persona (term held, H1) | Nyro (iel) |
| status | newest seat-machine event | working · 10:55 |
| change | newest `status.milestone` naming the seat | r6 verified 26/26, opened for Jerry |
| last notice | newest `notice.sent` from the seat | done: r6 rendered for the Space |
| episode | `episode` of its events | miadi-chronicle://259 |
| born | registry line `started_at`, host, tool | 23:27 · eury · claude |

A seat with `seat.born` and no `side_chat.opened` after five minutes shows as one quiet line, "born, no side chat yet", so a lost announcement is seen (B1 puts mail in an outbox when it cannot send). A seat with `seat.unreachable` shows it in its status.

## The four buttons

| button | what it does | transport | today |
|---|---|---|---|
| **Open** | opens the seat in the Claude app through Remote Control, by session name | the Claude app on Tilia | blocked: `remote_name` is empty on every Claude line (B5). The card shows the session name to pick by hand until the fix |
| **Attach** | a read-only view of the seat's pane, refreshed every 3 s | eury serves `tmux capture-pane` text for that seat only | buildable now on the same server. Input stays with Sugi, so nothing typed on Tilia reaches a pane |
| **Facilitate** | hold to speak: the voice note goes into the seat's side chat, and Sugi relays it as a brief (C9) | on Tilia's gadget Linux: `musegadget send-user-msg --session-id <side chat> …`, or a spoken turn with the wearable hint | needs the gadget service running and the side chat id on the card (03, H2) |
| **Notify** | asks Sugi to tell the circle where this seat stands: its newest verified state, with its links | the same side chat, with a fixed text: `notify <session>` | same as Facilitate |

When the gadget service is offline, Facilitate and Notify are shown disabled with the reason. Nothing falls back to mail: `email-notify` has no type for a person's request, and a request sent as `alert` would misname it.

## Transports, in the order to build

| step | what | runs on | depends on |
|---|---|---|---|
| G1 | `/sessions` on eury's film-remote server: the cards as JSON, computed from `~/.miadi/session-registry.jsonl` and `~/.miadi/seat-events.jsonl` (04) | eury | the event file (04). Until seats emit, the watcher's events and the registry are enough for glyph, team, session, born and status |
| G2 | the cards on the existing Tilia page, under the label, polled every 3 s like `/status` | Tilia browser | G1 |
| G3 | Attach: `/sessions/<session>/pane`, read-only | eury | G1. The session must be a registry line, so the server never reads an arbitrary pane |
| G4 | Facilitate and Notify through `musegadget` on Tilia's gadget Linux | Tilia | the gadget service online, the side chat id on the card |
| G5 | Open, through Remote Control by name | Tilia | the `remote_name` fix (B5) |
| G6 | the cards without USB: Tilia reaches eury over the LAN, or Sugi writes the card file on Tilia with Muse's `file.write` | Tilia, Muse | G2. A route Jerry chooses when the USB cable is not there |

## What the gadget does for facilitate and notify

William's closing question: what on Jerry's device would help support facilitate and notify. The card answers it with one rule: **the gadget speaks to the facilitator, never to a seat**. Facilitate puts Jerry's voice in the seat's side chat, where Sugi already listens. Notify asks Sugi to send what a seat has verified. The seat's own notices reach Sugi by `email-notify` and appear on the card as its last notice. So the circle keeps one facilitator, and the device shows what she holds.
