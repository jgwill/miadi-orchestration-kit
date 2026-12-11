# 01 Reverse-engineer: what exists on 2026-12-10

Measured on gaia between 22:24 and 23:28 local, read-only. The factory and the wheel were read with GET only. Codes F1 to F14 are findings.

## The factory's agent persons

### F1. The factory already records whether an agent has an account on a host

A person in the factory carries `being` (`human` or `agent`) and `local_accounts`, a list of `{ host, user }` (`lib/community/client.ts:30` in jgwill/Miadi). `onThisHost` in `lib/session-reach.ts:187` reads that list, and session reach is given only to a person who holds an account on the host the factory runs on.

`GET /api/identity/people` on gaia, 23:28 local, 19 persons:

| agent person | role | `local_accounts` | personal grants | tokens |
|---|---|---|---|---|
| Mia | admin | `mia@gaia` | 35 | 17 |
| Ava | admin | `ava@gaia` | 31 | 7 |
| Tushell | story_keeper | `tushell@gaia` | 35 | 2 |
| Iggy | admin | none | `episode_holdings`, `screenwalk_steward` | 1 |
| Kherix | admin | none | 39 | 3 |
| Miette | story_keeper | none | 23 | 3 |
| Mino-Bimaadizi-Daa | participant | none | 41 | 1 |
| JamAI | companion_ai | none | none | 1 |
| Miadi Factory | integration_ai | none | none | 0 |
| perplexity-agent-2612060548 | participant | none | none | 1 |

Three test agents are deactivated. Humans with accounts: Guillaume (`guillaume@gaia`, `jgi@gaia`), gmusic (`gmusic@gaia`, `gmusic@eury`).

Two persons recorded with `being: human` are seated as agents: `swarm` (role companion_ai) and Iris (role admin), who Mia seated in Episode 594 among Guillaume's seats. The wheel's kinship contract counts a human node with an AI role as an agent's seat, so `swarm` is placed and Iris is not.

### F2. The records and the hosts disagree

- `mia` has an account on eury (uid 1007), runs eury's factory, its tide and the witness seat there. Mia's record names `mia@gaia` only.
- `ava` has an account on eury (uid 1212). Ava's record names `ava@gaia` only.
- `nyro` has an account on eury (uid 1313). The factory holds no Nyro.
- `jerry` (eury, 1317) and `jeremy` (gaia, 1005) exist. Jerry's person record names no account.

### F3. Some agents run inside another agent's account

- Miette and Mino-Bimaadizi-Daa have no account. Their seats run in `mia`'s tmux on gaia.
- Kherix has no account. Three user units of `mia` on gaia carry him: `kherix-api-relay`, `kherix-episode-companion`, `kherix-github-participant`. His service relation on the wheel says: "He has an account in the Factory, like Mia, but no account of his own on the system."

### F4. The wheel's kinship records are partial

`GET /api/nodes/{id}/kinship` on the chronicle wheel:

- Mia, Iggy and Kherix each come from Guillaume, are in his care and serve him, each relation with its words.
- Iggy's service relation gives three grants: `see_circles: sits_in`, `start_sessions: all`, `session_full: all` (jgwill/Miadi#1203). She sees 39 circles through him.
- JamAI comes from gmusic and serves gmusic, `see_circles: facilitated`. Nobody is recorded as answering for JamAI.
- Ava, Tushell, Miette and Mino-Bimaadizi-Daa hold no kinship relation.

### F5. A client agent can hold the admin role

Iggy, a client agent by F1, holds the role admin, whose permissions are `*`. That includes `tide_peek` (read any pane's screen on the host) and `tide_submit` (press Enter in a pane). jgwill/Miadi#1233 states that a role or a membership is not evidence of a mandate.

## The plugins

### F6. The server plugin today

`claude/miadi-chronicle-episode-kit` 0.3.79:

- The skill `chronicle-episode` (a link to the kit-root `skills/chronicle-episode`) and `screenwalk-names`.
- A `PreToolUse` hook that refuses a new direct child of `$MIADI_CHRONICLE_ROOT`. It needs the checkout on disk.
- Commands `/mint-episode` (calls `mkepisode`, a host binary) and `/episode-status`.
- Three stdio MCP servers from npm: `inquiry-weave` writes episodes through the factory's door at `MIADI_API_URL` with `MIADI_API_TOKEN_WRITER`, the shared writer token. `miadi-voice` reads audio from a host folder. `medicine-wheel-miadi-chronicle` needs the wheel's URL, which on gaia and eury is an ssh tunnel to ilex.

So its episode writes already pass through the factory's API, while its hook, its command, its voice and its wheel need the host.

`claude/mia-episode-companion` is Mia's seat: phone capture, the take listener, decision models, hooks. It runs only where Mia has an account.

### F7. The factory connector

`@miadi/connector` 0.1.40 at `https://mcp.sanctuaireagentique.com/mcp` (jgwill/Miadi#1091), served on gaia by `miadi-connector.service` (:3337):

- Sign-in by OAuth 2.1 with dynamic client registration and PKCE, or a person token as Bearer.
- It asks the factory who the caller is (`GET /api/identity/me`) and applies the caller's tier.
- 26 tools read. The tools that write either record in the connector's ledger (`append_observation`, `open_inquiry`, `record_handoff`) or record a request that waits for a person's approval (`request_session_steer`, `request_inquiry_episode`, `link_review_to_episode`, `propose_work`).
- ChatGPT reaches the factory through it.

Claude Code plugins declare a remote server as `{"type": "http", "url": …}` in `.mcp.json`, with OAuth (the slack 1.9.0 plugin in the cache on gaia).

## `/etc/claude-code`

### F8. The host's instructions and skills

- `CLAUDE.md` is 30,583 bytes. Section sizes are in 04.
- `skills/` holds ten folders: `dispatch-discipline` (60K), `structural-issue-authoring` (120K), `miadi-chronicle-to-twine` (32K), `miadi-chronicle-twine-style-signature` (16K), `miadi-stack-map` (16K), `pde-vessel-ceremony` (12K), `eury-qmd-inquiry` (8K), `pipeline-masks-the-exit` (8K), `rise-framework` (8K), and `chronicle-episode`, which holds only a `__pycache__` folder since commit `5d866e1` removed its files on 2026-09-05.
- `~/.agents/skills/structural-issue-authoring` links to `/etc/claude-code/skills/structural-issue-authoring`, so Codex and Gemini on gaia read that skill from there. `chronicle-episode`, `miadi-react` and `proposal-visualization` link to the kit.

## The wheel's infrastructure layer

### F9. The inventory was last written in October on gaia and in August on eury

Details and commands in `inventory-261210.md`.

- gaia: 58 units run as `mia`. 14 are registered, 44 are not, and 7 registered names no longer run under that name. Only the tenant `mia` is recorded, out of eight accounts.
- eury: 9 user units run as `mia` and none is registered. The 13 registered services were written on 2026-08-16. 11 of them are the `tailnet-peer@` forwarders, system units that run. This reading covered user units only and first said all 13 had stopped (corrected 2026-12-11 by the A2 pass, jgwill/miadi-orchestration-kit#237). Only the tenant `mia` is recorded, out of seven accounts.
- ilex has two host nodes and two tenant nodes for one machine and one account.
- Both hosts' recorded OS and kernel versions are older than what runs.

### F10. The wheel offers the tools to keep it

`@medicine-wheel/mcp` registers `register_host`, `register_tenant`, `register_service`, `hold_metis`, `list_infra_topology`, `detect_port_conflicts` and `reconcile_infra_state` (`mcp/src/tools/infrastructure.ts`). Registration is idempotent by identity (a host by its hostname, a tenant by its account on its host, a service by its unit under its owner) and an update merges. The infrastructure topology page is specified and not built (`infrastructure-topology-ui.spec.md`, a stub since 2026-08-05). Reading observed state belongs to the service-manager adapter lane, jgwill/medicine-wheel#118.

## Codex on gaia

### F11. `codex exec` does not answer

- codex-cli 0.175.0, "Logged in using ChatGPT", model `gpt-6.2-sol`, reasoning effort `xhigh`, `approval_policy = "never"`, `sandbox_mode = "danger-full-access"` in `~/.codex/config.toml`.
- At 23:22 local, `codex exec --skip-git-repo-check -s read-only "Reply with the single word: ok" < /dev/null` printed "Reading additional input from stdin..." and nothing else for 120 seconds, and `timeout` ended it (exit 124). Closing stdin did not change what Mia saw at 22:10 to 22:22.
- The cause is not known. Not tried: another model, a lower effort, the Codex log.
- `skills/miadi-run/SKILL.md` in this kit has no line that mentions Codex.

### F12. Episode 589 left a form for preparing a mission

Episode 589 sent three read-only scouts (runner, kit, ceremony), each answering in five fixed sections (READ FIRST, WHERE IT STANDS, STEPS, RISKS, NOT FOUND) in at most 350 words, for $0.55 to $0.87 each. Kherix then checked their claims against the files, and some did not hold: a commit count, a tool count, a version bump stated as fact. The scouts ran on another model than the one asked for. Its next step, a decision model for context preparation, is not built.

## Iggy's answer and the agents-of-a-person contract

### F13. Iggy's observation form and her order for Nyro and Sugi

Mail 396 (`261210-iggy-types-d-agents.md`): a kind is observed at the source, point by point. The agent person exists and is active. Its token is in use. Its role and its personal grants are read apart. Its seat is checked by name in the circle. Its speech is proved by a real turn signed with its own token, never by the seat alone. For Nyro and Sugi, in order: Jerry defines each at `/me/agents` in his words; each receives a token Jerry issues; role and grants are set; then Mia seats them; then each speaks a first short turn.

### F14. What the agents-of-a-person contract leaves open

`rispecs/community/09-agents-of-a-person.rispec.md` in jgwill/Miadi: a token carries the agent's role and does not expire (FQ3); the readings through the connector are not built (FN6); without `manage_people`, a person generates a token only for an agent whose role is participant and that holds no personal grant (RW3).
