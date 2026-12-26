# A result stays in sight, and the person it is for is told

**Built in:** `claude/mia-episode-companion/phone-capture/` (`pins.mjs`, `tell.mjs`, `server.mjs`, `public/index.html`) and `scripts/mia-listen.mjs`. **Tested by:** `phone-capture/test/readers.test.mjs`, `phone-capture/test/pins-page.test.mjs`, `phone-capture/test/tell.test.mjs`, `phone-capture/test/tell-service.test.mjs`, `phone-capture/test/tell-page.test.mjs`, `scripts/mia-listen.test.mjs`. **Issue:** jgwill/miadi-orchestration-kit#337. **Asked by** Guillaume on 2026-12-25, in a conversation of Episode 598. **Relations:** `pin-and-tell.kin.md`.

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

## 2. Tell (built)

A person chooses on the page, for each conversation, to be told by mail when something is there for them and they are not on the page. They stop it in the same place. The drawing is `told.smdf.json`.

### Why a mail

Two ways were compared for a person who reads on a phone.

| | a notice of the page kept on the home screen | a mail from the factory's address |
|---|---|---|
| what the person does first | adds the page to the home screen, opens it from that icon, touches a control, and allows notices. On iPhone and iPad this exists since iOS 16.4, for such pages only ([WebKit](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)) | one touch in the menu |
| what changes for them | the page of the icon does not hold what the page in Safari holds ([WebKit bug 181849](https://bugs.webkit.org/show_bug.cgi?id=181849)). A recording that waits in Safari is not seen from the icon | nothing |
| what we keep | a manifest, a service worker, keys, and a subscription for each device | nothing new: Miadi already mails a person it knows |
| how fast | at once | within minutes. A mail can be late, or be filed as unwanted |
| what it needs | the four acts above, on each device | an address on the person's record in Miadi |

The mail is what is built. It works on every phone, asks for one touch, and leaves the recorder where it is. A notice on the home screen can be added beside it later, for a person who wants to know at once.

### Rules

- T1. Off for everybody. Only a person's own touch on this page, on a device signed in as them, turns it on. No companion, no program and no other person does.
- T2. What leaves says that something is there, from whom, one link, and how to stop. It holds no word of the conversation, no title and no name of the episode.
- T3. What is there for a person: a companion's answer to them, a companion's message that answers nobody by name, and a message somebody else pinned. Each only if they may read it now. A message from before their hour is not told, pinned or not.
- T4. A mail leaves when two minutes passed and the conversation was not in front of them since. Then no other leaves until they come back, whatever comes.
- T5. No address reaches the page, a log or a file of this service. The service names the person to Miadi, and Miadi holds the address. When Miadi holds none, the page says so and nothing is turned on.
- T6. The link names nothing. It opens the conversation at that message for a person who reads there, and the page alone for anybody else.
- T7. A host says whom it offers this to: its own person first, everybody when that person has seen it. Where it is not offered, the menu does not show it, and a choice made before sends nothing.
- T8. The message the link names is brought into sight once. Something newer does not move it.

### Data

One file a place, `<replies folder>/tell/<place>.jsonl`, written by the page's service alone, no line changed:

`{ schema: "miadi.companion-tell.v1", id, kind: "on" | "off" | "seen" | "told", place, login, at }`, with `person` and `page` on `on`, and `message` on `told`.

`id` of a `told` line is the link's. When the conversation was last in front of a person is held in memory, and becomes a `seen` line when something was there.

### Doors

| door | who | what |
|---|---|---|
| `POST /api/tell {episode, on}` | whoever reads there, by a touch on this page | turns it on or off |
| `GET /api/thread` | whoever reads there | `tell: { on }`, where this host offers it. The page adds `here=1` while it is in front of somebody |
| `GET /t/<id>` | anybody | the conversation at that message, or the page alone |
| Miadi `POST /api/identity/people/<id>/mail` | this service, with its account's token | the mail. The token needs `manage_people` |

### Known limits

- A browser that an agent opens under a person's login counts as that person being there, and a mail then does not leave.
- A conversation left open and in sight on a computer nobody sits at counts in the same way.
