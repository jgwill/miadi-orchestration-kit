# Kin of pin-and-tell

| relative | the relationship | what it asks |
|---|---|---|
| `rispecs/companion-page/` (jgwill/miadi-orchestration-kit#294) | we rely on it | The bar is one more part of that page. It keeps R1 to R10, and a change to the page's grid places it with the words |
| jgwill/Miadi `rispecs/companion-access/` (jgwill/Miadi#1427) | we rely on it | Who reads a conversation, from which hour, and who answers. A pin adds no reader |
| `phone-capture/card-files.mjs` (jgwill/Miadi#1440) | we rely on it | Which file of a card a guest is given. A pinned copy is made after that answer |
| `scripts/companion-exchange.mjs` (jgwill/miadi-orchestration-kit#54) | walks beside | One writer a file. `pin` and `unpin` are two kinds more, which a reader that does not know them leaves out |
| jgwill/Miadi `app/api/identity/people/[id]/mail` | we rely on it | It holds the address and sends the mail. An answer with `delivery.sent` other than true counts as not sent |
| `phone-capture/touch.mjs` (jgwill/Miadi#1440) | we rely on it | It says that a touch came from a person's own device. A choice to be told is taken only then |
| `claude/orpheus-companion` | relies on us | It pins with the same two doors, from its own scripts |
| Guillaume | holds a decision | What a person is told, and when it is turned on for somebody else |
