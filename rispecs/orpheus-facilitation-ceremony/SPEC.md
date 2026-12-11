# Orpheus facilitation ceremony

System: [`orpheus-facilitation-ceremony.sysdf.json`](./orpheus-facilitation-ceremony.sysdf.json), with one ERD ([`facilitation.erdf.json`](./facilitation.erdf.json)), two state machines ([`seat-lifecycle.smdf.json`](./seat-lifecycle.smdf.json), [`media-change.smdf.json`](./media-change.smdf.json)) and one sequence ([`a-seat-is-born-and-facilitated.sqdf.json`](./a-seat-is-born-and-facilitated.sqdf.json)).
Capability: none yet. No repository states this ceremony as one capability. Its parts live in Gerico1007/assembly-teams (launch, notices), the Muse SDK (side chats) and this kit (`miadi-session-observability`). The export names where a capability row would go ([`07-export.md`](./07-export.md)).
RISE 2.5.1. Status: **proposed**, 2026-12-10, by the A4 seat on eury (Nyro, iel).

## Desired outcome

A person directs work by voice. A facilitator agent hears it in a side chat cast with the right persona, briefs the seats that do the work, and answers for the whole. Seats state their own progress as events. A device in the person's hand shows each seat as it is born, its status, and two buttons: facilitate and notify. A result is opened only after its verification. Every act carries its conversation and its episode, so the moment can be played back, walked together and remembered. ([`02-intent.md`](./02-intent.md))

## Current reality

Observed on eury on 2026-12-09 and 2026-12-10, each line sourced in [`01-reverse-engineer.md`](./01-reverse-engineer.md): the launch and its announcement are code (A1, B2), the side chat and the relay are Sugi's practice (C2, C8, C9), the notice is code (D1), status is inferred from panes (E3), ceremony types exist and start no seat (F1, F3), and episodes are minted by a person's decision (F8).

## The lattice

| entity | what it is | today | part |
|---|---|---|---|
| `Person` | Jerry (Gérico), who directs. William (Guillaume), who designs and decides the chronicle | voice in the side chat | all |
| `Team` | A1 to A5: an agent, a folder, a glyph | personal `teams.json` | 03 |
| `Seat` | one running agent session: tmux name, tool, ids, host | `mct new` | 03, 04 |
| `RegistryLine` | the seat's announcement record (`asgo-notify` payload) | `~/.miadi/session-registry.jsonl` | 03 |
| `Facilitator` | the agent that holds the circle (Sugi) | Muse | 03 |
| `PersonaDefinition` | what casts a speaker: voice, embodiment, personality. **Placeholder name**: Iggy's side names the term, in Episode 593 (miadi-chronicle://593) | not recorded | 03 |
| `SideChat` | the facilitator's thread for one seat, cast with the seat's persona | Muse side chat, title `<glyph> <session>` | 03, 05 |
| `Notice` | a seat's message to the facilitator (`email-notify` payload) | `~/.miadi/email-notify.jsonl` | 03 |
| `Ceremony` | a Chronicle ceremony on a circle, one of the types below | the wheel, through the app | SPEC |
| `SeatInCeremony` | "the description of a relation a session has with a ceremony" (Guillaume, PR #175) | not recorded | SPEC, 06 |
| `SeatEvent` | one transition, written once, by whoever saw it | `events.jsonl` in the film room | 04 |
| `MediaChange` | the change a person asked for on a media, with its lifecycle | Sugi's milestones | 04, 06 |
| `StatusLabel` | the glanceable projection of events | `/status` on `127.0.0.1:8917` | 04 |
| `Gadget` | the device in the person's hand (Tilia, Muse node `homelink-d4da6c`) | film remote over USB | 05 |
| `SessionCard` | one seat as the gadget shows it | not built | 05 |
| `Conversation` | one time William and Jerry speak, on a computer or not | not recorded | 06 |
| `Episode` | the vessel the moment belongs to. Key: folder name. Nickname: number | chronicle | 06 |

## Invariants

These must not break, whatever transport carries them.

1. **One seat, one key.** The seat's session name is written once at launch and every record names the seat by it: registry line, side chat, notice, event, card. A display name ("Nyro") is never a key. Today the watcher and the label key by display name (E4).
2. **Only a transition publishes.** An event is written when a state changes, once. The label, the card and the Space are projections. They never write events.
3. **Nothing opens before its check.** A `MediaChange` reaches `Opened` only after a verification event that names what was checked.
4. **Every act carries its conversation from birth.** The episode address joins later, by assignment, and is never inferred from a time window ([`06-episode-moment.spec.md`](./06-episode-moment.spec.md)).

## Ceremony types

William's framing (brief item 5): the Chronicle terminal UI creates ceremonies, four or five types start sessions and do work, and ASGO → email → side chat → seat coordination is ceremonial technology development. What eury holds:

| type | verified on eury | starts a seat on eury | what the observed mechanic did that has its shape |
|---|---|---|---|
| `talking_circle` | yes, `mct` 0.28.0 `CEREMONY_TYPES` (F1) | no (F3) | The circle Sugi held around Jerry with the film and music seats, 2026-12-09 23:29 to 2026-12-10 11:40 (C8 to C10). Left no record (F6) |
| `opening` | yes (F1) | no | A seat's birth: launch, first message, announcement, side chat opened (A1, B1, C8) |
| `smudging` | yes (F1) | no | Nothing observed |
| `spirit_feeding` | yes (F1) | no | Nothing observed |
| `closing` | yes, made by closing a ceremony (F1) | no | Publication and the message to the development circle (C10). A seat's rest is governed by PR #175 page 02 |

Not verified: whether the Chronicle web app or the wheel's `mw_ceremony_open` start seats (F4). This spec does not invent that link. It proposes the record that lets a ceremony and its seats be wired (F5): when the facilitator opens a side chat for a seat inside a circle she holds, she writes one `SeatInCeremony` with the ceremony id, the seat key, and the description of the relation in the words of whoever gives it.

## The parts

| file | holds |
|---|---|
| [`03-launch-notify-side-chat.spec.md`](./03-launch-notify-side-chat.spec.md) | launch, announcement, side chat and persona casting, in-session notice: the two notify triggers and their payloads |
| [`04-seat-events.spec.md`](./04-seat-events.spec.md) | the event envelope, who emits what, seat and media-change machines, the label as projection |
| [`05-gadget.spec.md`](./05-gadget.spec.md) | the session card on Tilia, facilitate and notify, transports and their limits |
| [`06-episode-moment.spec.md`](./06-episode-moment.spec.md) | conversation, episode assignment, labels on every act, Episode 259 and its threads |

## Creative Advancement Scenario: a seat is born and facilitated

Drawn in [`a-seat-is-born-and-facilitated.sqdf.json`](./a-seat-is-born-and-facilitated.sqdf.json).

**User Intent**: Jerry wants a film change made while he stays in the studio, and to watch the result with William.
**Current Reality**: A film project is open on eury. No seat works on it yet.
**Natural Progression Steps**:
  1. Jerry asks Sugi by voice for a film seat. Sugi runs `asgo A4 studio-film-room-261209 "<brief>"` on eury.
  2. `asgo` starts the seat and `asgo-notify` writes its registry line and emails its payload. The seat emits `seat.born`.
  3. The payload wakes Sugi. She opens the side chat « ♠️ A4-studio-film-room-261209 », cast with Nyro's persona, and records `side_chat.opened` with the seat's key and the conversation it belongs to.
  4. Tilia shows a new session card: ♠️, A4, the name, Nyro, "born".
  5. Jerry speaks the change in the side chat. Sugi briefs the seat. The seat's hooks emit `working`, then `done`, and its notice tells Sugi what it delivered.
  6. Sugi asks for the render check. The seat emits `verification` with "26/26". The change moves to `Opened`. The label and the card say so.
  7. Jerry presses Play on Tilia. The change moves to `Watched`. The film goes into the Space and is published, and Jerry and William play it together.
**Achieved Outcome**: The change is watched, verified and published, and every record of it names the seat, the conversation and Episode 259.
**Supporting Features**: the registry line and its payload, the side chat key, the seat events, the session card, the verification gate, the episode assignment.

## Held

| code | question | who settles it |
|---|---|---|
| H1 | The term for a persona definition (placeholder `PersonaDefinition`). It belongs to Episode 593 (miadi-chronicle://593), the Polyphonic Survey and the protocol that makes it (Mia, 2026-12-10) | Iggy's side, for Guillaume, in Episode 593 |
| H2 | Can a side chat Sugi opens be keyed by an id the payload carries, so a seat or Tilia posts into it with `send-user-msg --session-id`? Today Muse chooses it (C8) | Sugi with Jerry |
| H3 | Which ceremony types start seats, and in which program (F4) | William |
| H4 | `episode` and `side_chat` keys in the assembly-teams payloads (03) | Jerry, owner of assembly-teams |
| H5 | Who mints Episode 259 and with which identity (map Q3). Minting stays Guillaume's act (F8) | Guillaume |
| H6 | The series for the episodes that do not fit 250 to 259 (retro N1 to N4) | Jerry and William |
