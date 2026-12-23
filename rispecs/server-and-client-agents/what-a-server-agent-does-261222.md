# What a server agent does, and what each account has

Measured on 2026-12-22 for jgwill/miadi-orchestration-kit#236 and jgwill/Miadi#1267, from Guillaume's take 261222212148 in Episode 587 (miadi-chronicle://587): a server agent in any account, and a client agent, each have what their work needs.

## How it was measured

- **Acts.** Every Claude Code transcript written in the 14 days before 2026-12-22 in the accounts `jgi` (46 sessions) and `mia` (141 sessions) on gaia: each Skill call, each command run in Bash, each MCP tool call. A count reads uses/sessions. A session in Code Mode (43 in `mia`) runs its commands inside a script, so its counts are a floor.
- **Launches.** The binding lines of the same days.
- **Start context.** `claude -p "/context"` in an empty folder, with the plugins of each launch. It counts no MCP tool, because a plugin's servers are not connected yet when it answers.

## The acts, and what each one needs

| act | uses/sessions, `jgi` | uses/sessions, `mia` | what it needs | carried by |
|---|---|---|---|---|
| read and write issues and pull requests | `gh` 304/24 | 744/43 | `gh` | the host |
| decide whether work needs an issue | `issue-decision.mjs` 68/17 | 114/20 | skill `structural-issue-authoring` | `/etc/claude-code`, every account |
| build, test and publish a package | `npm` 184/16 | 326/23 | skills `miadi-factory-delivery`, `miadi-package-truth` | jgwill/Miadi `skills/`, listed only in a session started in that checkout |
| write to another session, or schedule a prompt | `tide` 211/14 | 257/23 | skill `tide-schedule` | **was** the operator desk only, so a team launch only. Now the server plugin |
| work on another host | `ssh` 129/10 | 120/10 | skills `miadi-stack-map`, `miadi-hosts` | the server plugin, and jgwill/Miadi `skills/` |
| start or follow a mission from a pinned prompt | `miadi-run` 3/2 | 35/12 | skill `miadi-run` | **was** a hand-made link in `mia` only. Now the server plugin |
| start a Codex seat | 37/8 | 36/7 | skills `miadi-run`, `codex-setup` | the server plugin, `miadi-session-observability` |
| find what a session did | `miadi-hooks-interpret` 2/2 | 67/30 | skill `session-continuity` | `miadi-session-observability`, installed in each account |
| answer a decision that repeats | `smcx` 3/2 | 44/6 | skill `decision-models` | the server plugin |
| choose what to read | read gate 6/4 | 9/1 | skill `decision-models` | the server plugin |
| say what a repository provides | `mw-repomap` 10/3 | 40/3 | skill `repository-capabilities` | the operator desk |
| decompose a prompt | `miaco` 5/3 | 20/4 | skill `pde-vessel-ceremony` | the server plugin |
| create, relate, close an episode | `mkepisode` 3/2, `inquiry-weave` 9/6 | 4/1, 18/4 | skill `chronicle-episode`, MCP `inquiry-weave` | the server plugin |
| open a session on a team | `mct` 5/2 | 25/5 | `teams/launches.json`, skill `dispatch-discipline` | the server plugin |
| keep the host's services on the wheel | none | `register_service` 161/1, `hold_metis` 101/1, `reconcile_infra_state` 10/1 | skill `host-inventory`, the wheel's MCP | **was** nowhere (#237). Now the server plugin |
| read and answer the factory's mail | 3 sessions | about 9 | skill `miadi-factory-mail` | jgwill/Miadi `skills/` |
| listen to a person in an episode | none | `mia-listen.mjs` 300/15 | skill `mia-episode-companion` | the companion plugin |

The factory's own skills stay in jgwill/Miadi. They change with its code, and a copy in the plugin would be a second one. `miadi-stack-map` now lists them by act and by path, so a session started elsewhere finds them.

## What each account has on gaia

| account | before | now, at its next start |
|---|---|---|
| `mia` | every server skill, most of them by hand-made links in `~/.claude/skills` | the same skills from the plugin |
| `jgi` | no `miadi-run`, no `host-inventory`, and `tide-schedule` with a team launch only | the same skills as `mia` |
| `ava` | `miadi-session-observability`. No server plugin | not changed. `ava` lacks the server plugin |
| `gmusic` | `miadi-session-observability`, `atelier-jerry`. No server plugin | not changed. `gmusic` lacks the server plugin |
| `guillaume` | no plugin, no skill | not changed. `guillaume` lacks both the server plugin and `miadi-session-observability`, so a message from another session cannot reach a session there |

On hu, `jgi` and `mia` have the same kit checkout and `miadi-session-observability` 0.1.68. On eury nothing was changed.

## What was left out of the server plugin, and why

- **D1.** `miaco`: `pde-vessel-ceremony` is loaded before any `miaco decompose run` and says how. No session invoked the skill `miaco` in 14 days.
- **D2.** `inquiry-weave`: `chronicle-episode` carries the birth sequence and the relations, and the plugin's MCP server is the door. No session invoked it. Its copies differ between `mia` (18369 bytes) and `jgi` (14763), so a third copy would add a difference.
- **D3.** `miadi-voice`: the plugin's MCP server `miadi-voice` is the door. The skill `mia` links was written for the persona `mino`. No session invoked it.
- **D4.** `miadi-review`: maintained in jgwill/dotagents, and the review service has its own MCP tools. No session invoked it.

## Start context

Tokens at start, and skills listed. Claude Code gives the whole list about 10k tokens. Past that, it shows a skill by its name only.

| launch | `jgi` before | `jgi` after | `mia` before | `mia` after |
|---|---|---|---|---|
| no plugin | 61.5k | 61.6k | 59.5k | 58.6k |
| `claudeyolochronicle` (server plugin) | 61.5k | 61.6k | 59.4k | 58.6k |
| `miacompanionyolo` | 62k | 62k | 59.8k | 59.9k |
| `miadia2` (team) | 62.8k | 64.1k | 60.8k | 59.9k |

"Before" was measured on 2026-12-22. "After" was measured on 2026-12-23 at 02:55 from the shared checkout, with server plugin 0.3.89, the eight launches in one run. `mia` starts 0.9k lower with no plugin too, so that difference does not come from the kit. The team launch in `jgi` grew in its messages part. Its skills part is 9.9k, as it was an hour before.

In `jgi` every skill keeps its description. In `mia` about 148 of the 207 rows the team launch listed before the change were names only. The plugins `vercel` (43 skills) and `cloudflare` (22), installed in that account, take the room. Disabling them there would give the kit's skills their descriptions back. That is a setting of the account and was not changed.

Hand-made links in `mia`'s `~/.claude/skills` that the server plugin now makes redundant: `chronicle-episode`, `decision-models`, `dispatch-discipline`, `eury-qmd-inquiry`, `miadi-chronicle-to-twine`, `miadi-chronicle-twine-style-signature`, `miadi-run`, `miadi-stack-map`, `pde-vessel-ceremony`. They point at the same files, so Claude Code lists each skill once, under the link's short name. They are listed here and were not removed.

## Two test sessions

Started on 2026-12-23 with `claudeyolochronicle` in `/a/src/Miadi-18`, then closed. Their records are kept.

| | `jgi`, session `1c3b0921-efe8-47f3-965b-72fbebad8027` | `mia`, session `836fe45f-e7a1-4c7f-b4cb-0c4b97aa001e` |
|---|---|---|
| listed under `miadi-chronicle-episode-kit:`, the plugin's two commands included | 13 | 5 |
| listed under the short name only | `chronicle-episode` | 8 |
| not listed | none | `eury-qmd-inquiry` |
| `miadi-run` resolves the test prompt | yes, exit 0 | yes, exit 0 |

- **F5.** Both accounts have the same skills. They do not have the same names. A link in `~/.claude/skills` to a kit skill hides the plugin's name for it. Checked in an empty configuration: with one link to `miadi-run`, that skill lists as `miadi-run`, and the others keep the prefix. A call to `miadi-chronicle-episode-kit:miadi-run` fails in `mia`. The short name works in both: in `jgi`, a call to `host-inventory` loads the plugin's skill. So a brief names a skill by its short name.
- **F6.** `.claude/settings.local.json` in `/a/src/Miadi-18` turns `eury-qmd-inquiry` off by its short name. That hides it in `mia`, and not in `jgi`, where it has the plugin's name.
- **F7.** There is no command `miadi-run`. The skill gives the line to run, `node $MIADI_ORCHESTRATION_KIT_ROOT/skills/miadi-run/miadi-run.mjs`.

## One way to start

`teams/launches.json` says which alias is for what and which plugins it loads. jgwill/Miadi `scripts/fn_miadi-launches.test.sh` fails when an alias and its line differ, when a plugin is loaded twice, and when a folder holds no plugin.

- **F1.** The team launch loaded `miadi-storyweaver-orchestration-kit`, whose folder has no manifest. It gave a session nothing, and left the list.
- **F2.** Two aliases named `claude/miette`, which no longer exists. They keep their names and load the server plugin.
- **F3.** No alias loaded a plugin twice.
- **F4.** 44 sessions in `mia` and 24 in `jgi` started with no `--plugin-dir`. Most are probes and subprocesses.

## The client kit on real work

A Claude Code session with only `miadi-chronicle-client` and the factory connector, the host's folders hidden from it, in `mia`'s account with her own token (session `2f81c731-b94a-4474-b373-0dffedc8cb59`). Her token is a server agent's with the role `admin`, so a client agent with the role `participant` would be refused more than this.

| act | what happened | then |
|---|---|---|
| read the state of Episode 594 (miadi-chronicle://594) | files and records read, none of the five stages proven | connector 0.1.67, in service since 2026-12-23: `get_evidence` answers `stages`, and all five read proven |
| read chapter 2 of Episode 596 (miadi-chronicle://596) | read whole | |
| name a screenwalk | names given for miadi-screenwalk://2612211301, the registry not written | |
| ask that a chapter be opened | a work proposal waits for a person, `work_proposal:0a17c288-1270-43c5-8950-afee2bfb8cec` | connector 0.1.67: `request_episode_mint` and `request_episode_lineage` ask for an episode and for a relation |
| send a follow-up to a session | refused, `no_standing_permission` | a person gives it once on the connector's `/steering` page |

Adding a file to a ceremony's working directory has no door for a client agent yet (jgwill/Miadi#1267).

## A message to another host

`tide message` reaches a session on another host over SSH, from ironsilk 0.9.141 (`miadi-tide` 0.1.93). On 2026-12-23 at 01:31:46 a session of `jgi` on hu read a message sent from gaia, both with the installed package.

The sending shell needs `MIADI_TIDE_SSH_ACCOUNTS=jgi@hu`. Only the factory's service has it today, so a terminal session on gaia is refused until a person adds it to `/etc/miadi/miadi.env`, with `MIADI_TIDE_SSH_OBSERVE` beside it. A session on hu can answer only when hu's environment names gaia the same way, and it does not.
