# 2 · Intent

## Desired outcome

A facilitated ceremony that the kit can describe and any factory can run. A person speaks a change. A facilitator agent hears it in a side chat cast with the right persona, relays it to the seats that do the work, and every seat states its own progress as events. A small device in the person's hand shows each seat the moment it is born, its status, and two buttons, facilitate and notify. A result reaches the person only after its verification. Every act carries the episode it belongs to, so the moment can be opened, played back and walked together, then remembered.

William's reason for this packet: understand the mechanic by reading it drawn and specified, not by watching it run.

## Current reality

What ran on 2026-12-09 and 2026-12-10 is observed in [`01-reverse-engineer.md`](./01-reverse-engineer.md). In short:

- The launch (`asgo`) and the announcement (`asgo-notify`) are code, with a stated payload (A1, B2). The announcement's `remote_name` is empty on every Claude line (B5).
- The facilitator's side of the mechanic is practice, not code: Sugi opens a Muse side chat titled with the seat's glyph and name (C2, C8) and types briefs into tmux (C9). Nothing on eury records which side chat belongs to which seat.
- The in-session notice (`email-notify`) is code with a strict ten-key payload (D1).
- Status is inferred: a watcher reads two hard-coded panes every 20 s (E3). Events have no date, no seat id and no episode (E4). The seats already fire hooks at each turn (E6).
- Ceremony types exist in `mct` (F1). None starts a seat (F3). The four-seat night left no ceremony record (F6).
- Episodes are numbered by a door, minted by a person's decision, and 259 is reserved and not minted (F7 to F9).

## Structural tension

The mechanic works today because Sugi holds it in her own thread: she knows which side chat goes with which seat, which episode a voice instruction belongs to, and when a result was verified. The factory holds none of these relations as records. The desired outcome needs each of them written where every participant, the device and a later reader can find it.

## Beloved qualities (keep these)

1. **The person never leaves the creative moment.** Direction is by voice, from anywhere. No form, no ticket (Orpheus pattern R1).
2. **One facilitator answers for the whole.** Seats work in their craft. Sugi holds the circle and reports back.
3. **Fail-silent announcements.** A launch is never delayed or broken by mail (B1).
4. **Notices prove facts.** A notice carries links that prove what it says, and the receiver checks before acting (D1, skill "Étiquette").
5. **Glance, never poll people.** The label is a projection of events. Only a transition makes an event (E3).
6. **Nothing opens before it is checked.** The verification gate (E5, "26/26").
7. **The work stays clean of its story.** The film carries no explanation. The Space beside it does (pattern R6).
8. **Honest precision.** Use the route that works now and name its limits (pattern R8: USB when the gadget is offline).

## Boundaries

- This packet specifies. It changes no code in assembly-teams, mct, the Muse SDK or the film-room scripts.
- It mints no episode and writes nothing in the chronicle. Minting stays Guillaume's act (F8).
- The persona term is Iggy's side's to name. The packet holds a placeholder for it.
- Sugi's own platform (Muse) is read through its public SDK only.
