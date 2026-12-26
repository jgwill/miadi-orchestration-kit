# A result stays in sight, and the person it is for is told

**Built in:** `claude/mia-episode-companion/phone-capture/` (`pins.mjs`, `server.mjs`, `public/index.html`) and `scripts/mia-listen.mjs`. **Tested by:** `phone-capture/test/readers.test.mjs`, `phone-capture/test/pins-page.test.mjs`, `scripts/mia-listen.test.mjs`. **Issue:** jgwill/miadi-orchestration-kit#337. **Asked by** Guillaume on 2026-12-25, in a conversation of Episode 598. **Relations:** `pin-and-tell.kin.md`.

## Desired outcome

Several people talk with a companion in one conversation, each when they can. When a result is given, it stays in sight with its cards for everybody who may read it. The person it is for learns that it is there without opening the page to look.

## What is there today

The page shows the last 40 messages, newest first. A result moves down with every message after it, and the service tells nobody that it came.

## 1. Pin (built)

A person or the companion pins a message, a companion's reply or a person's own take. It stands at the top of the conversation until it is unpinned.

### Rules

- P1. A pinned message is shown to a person who may read that message, and to nobody else. For a person who came later, a message from before their hour is not among the pinned ones, and no count and no answer says that one exists. A request about it is answered as for a message that is not there.
- P2. Whoever may talk in the conversation may pin. Whoever pinned may unpin, and the host's person may unpin any. A companion unpins what it pinned.
- P3. A pin and an unpin are lines of their own. No line is changed. A message pinned twice is pinned once, by the first who did.
- P4. The pinned copy is made from what the conversation shows that reader, so a card kept from a guest is kept from them there too.
- P5. The page never shows the login of whoever pinned. It shows their name.
- P6. One bar over the top of the words, on every screen. It holds the last message pinned, or how many there are. A touch lays the messages under it, over the words. It is under the drawing or the page a message names, and never reaches the controls, so Record stays in place and in reach.
- P7. What a person reads further down stays where it is when a pin arrives or goes. At the start of the words, the bar takes its height above the newest message, as a new message does.

### Data

One file a place, `<replies folder>/pins/<place>.jsonl`, written by the page's service alone:

`{ schema: "miadi.companion-pin.v1", id, kind: "pin" | "unpin", place, message: "reply:<id>" | "take:<id>", by: { login, name } | { companion }, at }`

A companion's own pin is also a line of its exchange, `pin:<id>` or `unpin:<id>`, written by its seat. A person's pin is not in an exchange, since an exchange has one writer, its seat.

### Doors

| door | who | what |
|---|---|---|
| `POST /api/pins {episode, message, pinned}` | whoever may talk there | pins or unpins, and answers the line's id and hour |
| `POST /api/replies {…, pin: true}` | a companion | gives a reply and pins it in one act. Answers `pinned: true` |
| `GET /api/thread` | whoever reads there | `pinned`, the pinned messages this reader may read, the one pinned last first, each with `pinned: { by, you?, at, unpin? }` |
| `mia-listen.mjs reply --pin`, `pin <id>`, `unpin <id>` | a companion's seat | the two doors above, and the line of the exchange |

### Not there

Miadi's own page of a ceremony does not show pins. It reads the same service through `GET /api/thread?ceremony=`, which leaves them out.

## 2. Tell (not built)

A person chooses on the page, for each conversation, to be told when something is there for them, and stops it there. What leaves says that something is there, from whom, and the link to that message. It never says what was said.
