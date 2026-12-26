# orpheus-episode-companion

A musical companion in a Chronicle episode: hears a take from a phone, measures the voice, leaves
its register empty in what it arranges, answers in the episode, and keeps consent as a ledger.
Status: **proposal**, 2026-11-29. Two slices are built on jgwill/Miadi branch `claude/orpheus-companion-specs-g7tg4b`: the return path from a trained model (`packages/movement-conductor/src/interpret.ts`) and `@miadi/movement-interpretation` 0.1.0 (providers, mapping, three latency tiers).

| order | file | what it holds |
|---|---|---|
| 1 | [`00-input-verbatim.md`](./00-input-verbatim.md) | Guillaume's input, word for word |
| 2 | [`SPEC.md`](./SPEC.md) | Desired outcome, current reality (F1 to F8), what PR #44 carries, the proposed contract, held questions Q1 to Q4 |
| 3 | [`03-context-sets.md`](./03-context-sets.md) | Three context sets to start a session: CS1 story, CS2 sound, CS3 model |
| 4 | [`orpheus-episode-companion.erd.mmd`](./orpheus-episode-companion.erd.mmd) | The ERD rendered as Mermaid |
| 5 | [`orpheus-episode-companion.erdf.json`](./orpheus-episode-companion.erdf.json), [`.sysdf.json`](./orpheus-episode-companion.sysdf.json) | The drawing and its system (RISE 2.3.0) |
| 6 | [`04-live-movement-interpretation.spec.md`](./04-live-movement-interpretation.spec.md) | The interpretation layer: movement to a trained model to a musical action, live: latency tiers, the provider plan, the mapping the agent owns |
| 7 | [`live-movement-interpretation.erd.mmd`](./live-movement-interpretation.erd.mmd), [`.erdf.json`](./live-movement-interpretation.erdf.json) | Its ERD, a member of the system |
| 8 | [`orpheus-episode-companion.kin.md`](./orpheus-episode-companion.kin.md) | Its relatives and what each asks |
| 9 | [`05-where-the-companion-runs.spec.md`](./05-where-the-companion-runs.spec.md) | 2026-12-16: the companion on a server, devices as recording stations, the service between the page and the plugin, a composition's conversation and its folder, Record together, several people and companions at once, ten steps. S2 (the message) and S10 (several conversations with Mia in one episode) are built. Recommends answers to Q1, Q3 and Q4 |
| 10 | [`two-devices-one-companion.sqdf.json`](./two-devices-one-companion.sqdf.json) | Its sequence: two phones record one composition together, and the companion makes a result from both |
| 11 | [`06-orpheus-on-a-host.spec.md`](./06-orpheus-on-a-host.spec.md) | 2026-12-24, proposal: what a host needs, measured on an empty machine. Four levels, thirteen steps, what each package gains and in which order, `miadi-music check orpheus`, and the place of jamai-core |
| 12 | [`orpheus-on-a-host.sqdf.json`](./orpheus-on-a-host.sqdf.json) | Its sequence: from an empty machine to a first answered recording |

The land side, phones on a LAN capturing video, audio and voice frequencies, is in jgwill/eury
`rispecs/lan-capture-companion/` on branch `claude/orpheus-companion-specs-g7tg4b`.
