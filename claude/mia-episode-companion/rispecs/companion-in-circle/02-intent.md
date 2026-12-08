# 02 · Intent

## Desired outcome

A companion seat takes part in a ceremony of its episode as `companion`. Each take the person records for that ceremony, each reply and walk the companion gives, and each mark it answers is a record of that ceremony, with its own id, kept under `<episode>/ceremonies/<ceremony-id>/` and committed with the episode. The episode room, the ceremony's page and the circle's memory read the conversation from there. Another agent builds its own companion by writing the same participation and the same records.

Guillaume, 2026-12-08: "all the things that we store or that we worked on when we have the Mia Episode Companion would be stored inside of the ceremonies and this unique identifier on the file systems. [...] It's going to open the door for other agents to create their own companion based on the example."

Guillaume, 2026-12-07 (jgwill/Miadi#1197): several ceremonies can follow, each its own discussion and its own seat. Two people, each with their own factory account, can each talk with Mia in their own ceremony of the same episode. Other personas (Orpheus, Ava) follow the same shape.

## Current reality

- The seat is bound to an episode folder, not to a ceremony. Until part 1 of this spec, no record related a companion seat to any ceremony.
- Takes are in the episode, replies are in one host's state folder, marks are beside the drawings. None of them names a ceremony.
- The room reads the conversation from phone-capture, per episode.
- The companion posts turns to Episode 339's circle, whichever episode it serves.
- The wheel can hold a session's participation (0.28.0) and correct it (0.29.0).

## Structural tension

The person speaks to the companion inside an episode, and the factory remembers through ceremonies. The conversation is kept by a phone service per episode, so what the circle remembers and what was said live in different places. A seat that takes its place in a ceremony and writes its exchange there resolves that tension: the ceremony becomes the place where the conversation is kept and read.

The pattern is advancing when each part lets the next one work without undoing it: the participation gives the exchange its writer, the exchange gives the room and the memory their source, and the phone page keeps working throughout because nothing it reads is moved away from it.
