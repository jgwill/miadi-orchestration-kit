# Kin of `rispecs/orpheus-facilitation-ceremony/`

Written 2026-12-10 with the folder's first spec. Vocabulary: came from, we rely on, relies on us, walks beside, holds a decision (`llms-rispecs-kinship.md`).

| relative | relation | where it lives | what it asks of us |
|---|---|---|---|
| William's words and the addendum of 11:43 | came from | [`00-input-verbatim.md`](./00-input-verbatim.md) | Every claim traces to them or to an observation in `01-reverse-engineer.md`. Kept word for word |
| The episode moment of 2026-12-09/10 | came from | Gerico1007/sugi `sessions/2026-12-09-studio-film-room-episode-moment/` (private), `~/studio-berceuse/film-room/tilia-remote/ORPHEUS-COMPANION-PATTERN.md` and `ARCHITECTURE.md` on eury | Its requirements R1 to R8 and its media-change machine are kept as Sugi drew them. Names of states are not changed |
| `assembly-teams` (`asgo`, `asgo-notify`, `email-notify`, `asgo-watch`) | we rely on | Gerico1007/assembly-teams | The payloads in `03-launch-notify-side-chat.spec.md` are read from its code. A change proposed here (the `remote_name` fix, `episode` and `side_chat` keys) is proposed there, by its owner |
| `mct` (`@miadi/chronicle-tui` 0.28.0) | we rely on | jgwill/Miadi `packages/chronicle-tui` | Ceremony types are read from its `CEREMONY_TYPES`. A new flag (an episode or a ceremony at `mct new`) is an issue in jgwill/Miadi, never a patch |
| Muse Linux Gadget SDK | we rely on | muse-gadget-sdk `linux/` (cloned on eury) | Side chats are reached only through `musegadget send-user-msg --session-id` and `musegadget chat`. Nothing here assumes a private Muse API |
| `miadi-session-observability` | we rely on | this kit, `claude/miadi-session-observability` | Its `UserPromptSubmit` and `Stop` hooks are the proposed source of seat events. Its binding line stays as it is |
| `assembly-teams-contributions` | walks beside | jgwill/miadi-orchestration-kit#214, `rispecs/assembly-teams-contributions/` | That packet states what the kit's teams take from assembly-teams. This one states the facilitated ceremony built on it. Entity names `Seat`, `RegistryLine`, `Notice` agree |
| `session-types` | walks beside | jgwill/miadi-orchestration-kit#175 (draft), `rispecs/session-types/` | Its open relation "a session has with a ceremony" is the `SeatInCeremony` entity here. Its closing-with-respect page governs how a seat rests |
| `orpheus-episode-companion` | walks beside | branch `claude/orpheus-companion-specs-g7tg4b` of this kit | The musical companion lives in an episode. This packet is how its seats are facilitated. `Person`, `Episode`, `Take` keep its names |
| The Tilia gadget | relies on us | salixassembly/tilia, `~/.agents/briefs/A2-tilia-muse-device-261207/` on eury | Jerry builds the session card from `05-gadget.spec.md` |
| Episode 259 (miadi-chronicle://259) | relies on us | staged in `_staging_for_new_episodes/participant-experience-episode-259-261113/` | When minted, its `episode.yaml` lists this folder under `rispecs:` |
| Guillaume (William) | holds a decision | — | Minting 259 and who mints for Jerry (map Q3), the ceremony types that start seats (F4) |
| Jerry (Gérico) | holds a decision | — | assembly-teams changes, the card's build, the series of his own episodes (retro N1 to N4) |
| Iggy's side | holds a decision | Guillaume's Muse agent | The term for a persona definition |
| Sugi | holds a decision | Gérico's Muse agent | Whether her side chats can be keyed by an id from the payload (H2) |
