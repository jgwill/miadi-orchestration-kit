# 08 Source ledger

Evidence types: `measured` (a command or a door answered, at the time given), `repo-path` (a file at a commit), `transcript` (a person's recorded words), `mail` (a factory mail), `synthesis` (this plan's reasoning).

| claim | source | type | confidence |
|---|---|---|---|
| F1 persons carry `being` and `local_accounts`; session reach reads them | jgwill/Miadi `lib/community/client.ts:30`, `lib/session-reach.ts:187` at `/a/src/Miadi-18` `3b690a9a` | repo-path | high |
| F1 the agent persons, roles, accounts, grant and token counts | `GET http://127.0.0.1:3335/api/identity/people` as Mia, 2026-12-11 04:29 UTC | measured | high |
| F1 Iris and `swarm` are recorded with `being: human` | same | measured | high |
| F2 accounts on gaia and eury | `getent passwd`, `loginctl list-users` on each host, 2026-12-11 03:28 UTC | measured | high |
| F3 Kherix's units run as `mia` | `systemctl --user list-units` on gaia; his service relation's words on the wheel | measured | high |
| F3 Miette and Mino run in Mia's tmux | the factory's records (no account) and Mia's seat names | synthesis | medium |
| F4 kinship relations and Iggy's grants | `GET /api/nodes/{id}/kinship` on the chronicle wheel, 2026-12-11 04:21 to 04:28 UTC | measured | high |
| F5 admin carries `tide_peek` and `tide_submit` | the permission catalog, jgwill/Miadi `lib/community/permissions.ts:117-170`; Iggy's role, F1 | repo-path | high |
| F5 a role is not evidence of a mandate | jgwill/Miadi#1233 body | repo-path | high |
| F6 what the episode kit carries and needs | `claude/miadi-chronicle-episode-kit/README.md`, `plugin.json` 0.3.79, at `24e9477` | repo-path | high |
| F7 the connector's sign-in, tools and approval gate | jgwill/Miadi#1091 (scout of 2026-11-23, 0.1.40) | repo-path | medium: a month old |
| F7 a remote MCP server in a Claude Code plugin is `type: http` with OAuth | `~/.claude/plugins/cache/claude-plugins-official/slack/1.9.0/.mcp.json` | measured | high |
| F8 `/etc/claude-code` sizes, skills, leftover folder | `wc -c`, `du -sk`, `git log -- skills/chronicle-episode` in `/etc/claude-code` (`a4165c5`) | measured | high |
| F8 the `~/.agents/skills` links | `ls -la ~/.agents/skills` | measured | high |
| F9 the inventory against the wheel | `inventory-261210.md` | measured | high for units; ports were not compared |
| F10 the wheel's infrastructure tools and their rules | jgwill/medicine-wheel `mcp/src/tools/infrastructure.ts`, `src/infra/README.md`, `src/infra/src/reconcile.ts:33` | repo-path | high |
| F11 Codex's configuration and its silence | `codex --version`, `codex login status`, `~/.codex/config.toml`, the probe at 2026-12-11 04:22 UTC; Mia's brief for 22:10 to 22:22 | measured | high that it did not answer; cause unknown |
| F11 `miadi-run` does not mention Codex; `mct new` takes `--launch` and `--mission` | `grep -i codex skills/miadi-run/SKILL.md` (no line); `mct new --help` | measured | high |
| F12 the scout form and its checked claims | Episode 589 `README.md`, `NEXT-STEPS-261205.md`, `scouts/prompts/2-kit.txt` | repo-path | high |
| F13 Iggy's observation form and order | mail 396, `261210-iggy-types-d-agents.md` in Episode 594's working directory | mail | high |
| F14 FQ3, FN6, RW3 | jgwill/Miadi `rispecs/community/09-agents-of-a-person.rispec.md` | repo-path | high |
| What Guillaume asked | takes 261210215324, 261210220649, 261210221322, Episode 587 `captures/` | transcript | high; the first take stops mid-sentence |
| Mia's addendum on scope: the two plugins with Episode 594 holding the record, the Codex brief built with Jev, a clean `/etc/claude-code` | `261210-mia-addendum-agent-kinds-plan.md` in Episode 594's working directory, written from take 261210221322 (read first as a temporary file of the same text, then in its final place) | repo-path | high |
| D1 to D22 | this packet | synthesis | proposals, nobody has decided them |

## What was not measured

- ilex's running services and ports.
- The ports of gaia and eury against the ports the wheel declares.
- The user units of accounts other than `mia`.
- Whether `mct new --launch codex --mission` starts a Codex seat on a mission.
- The connector's live tool list on 2026-12-10 (01 F7 rests on the 2026-11-23 map).
