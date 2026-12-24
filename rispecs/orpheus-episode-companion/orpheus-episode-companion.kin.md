# Kin of `rispecs/orpheus-episode-companion/`

Written 2026-11-29 with the folder's first spec. Vocabulary: came from, we rely on, relies on us,
walks beside, holds a decision (`llms-rispecs-kinship.md`).

| relative | relation | where it lives | what it asks of us |
|---|---|---|---|
| Guillaume's input of 2026-11-29 | came from | `00-input-verbatim.md` | Every claim in SPEC.md traces to it or to an observed file. It is kept word for word |
| The Orpheus narrative | came from | jgwill/orpheus#874, #875 | Read the persona records, never copy them, and never implement in jgwill/orpheus |
| The atelier plugin | came from | jgwill/miadi-orchestration-kit#44 (Gerico1007) | Keep its method and consent rule. Consolidation onto packages is proposed, not done, and is settled with its author |
| `mia-episode-companion` | we rely on | `claude/mia-episode-companion/`, `rispecs/mia-episode-companion/` | Its capture contract and editor loop are reused unchanged |
| `@miadi/ava8-measure`, `@miadi/ava8-atelier`, `@miadi/songbird`, `@miadi/jeremyai`, `@miadi/episode-capture`, `@miadi/musical-composition-to-episode` | we rely on | jgwill/Miadi `packages/` | Measurement and law come from the packages. A gap found is an issue in jgwill/Miadi, not a copy here |
| JamAI's workshop | we rely on | miadisabelle/jamai-core (upstream gmusic1007/jamai-core) | Its listen tools are used through its MCP server |
| The land side | walks beside | jgwill/eury `rispecs/lan-capture-companion/` | Entity names (Take, Device, Person, VoiceReading, Composition, Episode, ConsentEntry) are kept the same in both ERDs |
| The loom | we rely on | jgwill/smcraft, `claude/miadi-stateloom/` | Drawings are checked with its tools before the spec is called adopted |
| The music packages for apt | we rely on | `packages/miadi/deb/miadi-music*` | They bring the programs Orpheus renders with. What Orpheus needs more goes in a package of its own (`06-orpheus-on-a-host.spec.md`), so an album host stays small |
| Server and client agents | holds a decision | `rispecs/server-and-client-agents/` | D3 says which kind Orpheus is. O5 of its spec 10 is the Claude seat of `miadi-kit install` that Orpheus's setup uses |
| RISE 3.0.0 | holds a decision | jgwill/llms-txt#48 | D1 to D4. This folder settles none of them |
