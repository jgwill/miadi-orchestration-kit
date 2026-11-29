# orpheus-episode-companion

A musical companion in a Chronicle episode: hears a take from a phone, measures the voice, leaves
its register empty in what it arranges, answers in the episode, and keeps consent as a ledger.
Status: **proposal**, 2026-11-29. One slice is built: the live return path from a trained model (jgwill/Miadi `packages/movement-conductor/src/interpret.ts`, branch `claude/orpheus-companion-specs-g7tg4b`).

| order | file | what it holds |
|---|---|---|
| 1 | [`00-input-verbatim.md`](./00-input-verbatim.md) | Guillaume's input, word for word |
| 2 | [`SPEC.md`](./SPEC.md) | Desired outcome, current reality (F1 to F8), what PR #44 carries, the proposed contract, held questions Q1 to Q4 |
| 3 | [`03-context-sets.md`](./03-context-sets.md) | Three context sets to start a session: CS1 story, CS2 sound, CS3 model |
| 4 | [`orpheus-episode-companion.erd.mmd`](./orpheus-episode-companion.erd.mmd) | The ERD rendered as Mermaid |
| 5 | [`orpheus-episode-companion.erdf.json`](./orpheus-episode-companion.erdf.json), [`.sysdf.json`](./orpheus-episode-companion.sysdf.json) | The drawing and its system (RISE 2.3.0) |
| 6 | [`04-live-movement-interpretation.spec.md`](./04-live-movement-interpretation.spec.md) | The interpretation layer: movement to a trained model to a musical action, live. Layers L1 to L6, first slice built in jgwill/Miadi `movement-conductor` |
| 7 | [`live-movement-interpretation.erd.mmd`](./live-movement-interpretation.erd.mmd), [`.erdf.json`](./live-movement-interpretation.erdf.json) | Its ERD, a member of the system |
| 8 | [`orpheus-episode-companion.kin.md`](./orpheus-episode-companion.kin.md) | Its relatives and what each asks |

The land side, phones on a LAN capturing video, audio and voice frequencies, is in jgwill/eury
`rispecs/lan-capture-companion/` on branch `claude/orpheus-companion-specs-g7tg4b`.
