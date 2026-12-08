# Current reality, measured 2026-11-30

Part of [SPEC.md](./SPEC.md). M means a measure taken for this draft, on gaia, by the T8 seat `t8-code-rs1-session-types-2611300830`, with the kit at `e634ba5` and jgwill/Miadi at `39ef6895`. It takes no value word. The first facts were measured by the factory mail seat between 08:20 and 08:30 EST and were read again here.

## M1. `teams/teams.json` names no session type

At `e634ba5` the file has `version`, `about` and `teams`: nine teams, T1 to T9. Each team has `id`, `name`, `level`, `human_lead`, `agent_lead`, `sessions`, `folders` and `name_patterns`. Four have `stub`, and T5 has `practice`. No key names a session type, an alias or what a session loads.

## M2. The binding line already records the team, the alias and the flags

`claude/miadi-session-observability/hooks/claude_hooks/terminal_binding.sh` writes one line per session start, end, rename and first sighting. Its keys include `team` (`{id, source}`), `launch_alias` (from `MIADI_LAUNCH_ALIAS`) and `argv` (the agent's command line, with the flags the alias expanded to). The team comes from `MIADI_TEAM` or the tmux option `@miadi-team`, then from the rules of `teams.json`: sessions, folders, name patterns.

## M3. The launch aliases of `scripts/fn_miadi.sh`

jgwill/Miadi at `39ef6895`. The file was last changed at `3fb389bb` (2026-11-25). Twelve aliases start an agent with plugins, MCP configs, a variable or a directory:

| alias | line | what it passes | the line records |
|---|---|---|---|
| `claudeyolomiacompanion` | 153 | plugins `mia-episode-companion` | `claudeyolomiacompanion` |
| `claudeyoloep103` | 161 | MCP configs `$MIADI_MCP_CONFIG_VOICE`, `$MIADI_MCP_CONFIG_MW_CHRONICLE`. directory `$MIADI_CHRONICLE_ROOT/$MIADI_CHRONICLE_PROD_EPISODE` | `claudeyoloep103` |
| `claudeyolochroniclemiette` | 164 | plugins `miette`. MCP configs `$MIADI_MCP_CONFIG_VOICE`, `$MIADI_MCP_CONFIG_MW_CHRONICLE` | `claudeyolochroniclemiette` |
| `claudeyolochronicle` | 165 | plugins `miadi-chronicle-episode-kit` | `claudeyolochronicle` |
| `claudeyolochroniclemiacompanion` | 167 | plugins `miadi-chronicle-episode-kit`, `mia-episode-companion` | `claudeyolochroniclemiacompanion` |
| `claudeyolochroniclehoncho` | 168 | plugins `miadi-chronicle-episode-kit`. MCP configs `$MIADI_MCP_CONFIG_HONCHO` | `claudeyolochroniclehoncho` |
| `claudeyolochroniclehonchomiacompanion`, `miacompanionyolo` | 169 | plugins `miadi-chronicle-episode-kit`, `mia-episode-companion`. MCP configs `$MIADI_MCP_CONFIG_HONCHO` | `claudeyolochroniclehonchomiacompanion` |
| `miaclaudeyolo` | 171 | plugins `miette`, `miadi-chronicle-episode-kit`, `miadi-stateloom`. MCP configs `$MIADI_MIA_SEAT_MCP_CONFIG`, `$MIADI_MCP_CONFIG_HONCHO` | `miaclaudeyolo` |
| `claudemietteinsight` | 178 | plugins `miadi-chronicle-episode-kit`. MCP configs `$MIADI_MCP_CONFIG_HONCHO` | `claudemietteinsight` |
| `miadia`, `miadicp`, `miadiclaudeallplugins` | 237 | plugins `miadi-chronicle-episode-kit`, `miadi-stateloom`, `miadi-storyweaver-orchestration-kit`, `miadi-witness`, `mia-episode-companion` | `claudeyolochronicle` |
| `miadia2`, `miadicp2`, `miadiclaudeallplugins2` | 243 | plugins `miadi-chronicle-episode-kit`, `miadi-stateloom`, `miadi-storyweaver-orchestration-kit`, `miadi-witness`, `mia-episode-companion`, `miadi-deepdiver`, `miadi-operator-desk`, `ava-companion` | `claudeyolochronicle` |
| `claudeissue` | 446 | environment `MIADI_SESSION_ISSUE=1` | `claudeissue` |

- All but `claudeissue` go through `claudeyolo`, a function of jgwill/binscripts (`scripts/fn_llm.sh`) that exports its own name and adds `--dangerously-skip-permissions`. `claudeissue` runs plain `claude`.
- Each alias writes `MIADI_LAUNCH_ALIAS=${MIADI_LAUNCH_ALIAS:-<its name>}`, so the outermost alias that sets a name is the one recorded.
- `claudemietteinsight` relies on the `miette-plan-insight` plugin installed at user scope. The alias does not pass it.
- `claudeyolochroniclemiette` does not go through `claudeyolochronicle`, so it does not pass the chronicle episode kit.

The file also defines the launchers `mctgo`, `mctgocodemode` (`mctgocm`, `mctcode`), `mctsh`, `mctshcodemode` (`mctshcm`), `mctdraft` and `mctdraftcodemode` (`mctdraftcm`, `mctcodedraft`). Each calls `mct new` with a team and a session name. `mct new` starts `$MIADI_TEAM_LAUNCH`, which the file sets to `miadia2`. `MIADI_TEAM_LAUNCHES` adds `claudeyolochronicle` and `claude` as choices.

## M4. `miadia` and `miadia2` are recorded as `claudeyolochronicle`

Neither sets `MIADI_LAUNCH_ALIAS`. Both expand to `claudeyolochronicle` with more `--plugin-dir` flags, so the name exported is `claudeyolochronicle`. The seat that wrote this page is an example. Its start line (session `91dd6d41-cd2f-4113-92fb-e8c48aa5f611`) holds `"team":{"id":"T8","source":"declared"}`, `"launch_alias":"claudeyolochronicle"`, and an `argv` with the eight `--plugin-dir` flags of `miadia2`. One recorded name therefore covers three loads: one plugin, five plugins and eight plugins. `argv` tells them apart.

That seat runs in Code Mode. Its environment holds `CLAUDE_CODE_EXPERIMENTAL_CODE_MODE=1`, and its binding line has no key that says so.

## M5. Every team starts with the same launcher

The help of `mct` (`packages/chronicle-tui/src/teams.ts`, `@miadi/chronicle-tui` 0.28.0) says: "A team does not change what the agent loads yet: every team starts with the same launcher. Plugins per team are step P5 in the kit's teams/README.md."

Sessions on gaia, from `/src/_sessiondata/data/terminal_bindings.jsonl`: 6,035 lines and 1,614 sessions, from 2026-09-28 to 2026-11-30. A session is counted in a cell when one of its `session.start` lines carries that team and that alias. A session launched twice is counted once in each cell it reached.

| started with | T1 | T2 | T3 | T4 | T5 | T6 | T7 | T8 | T9 | no team | sessions |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `miadia2` (recorded `claudeyolochronicle`, eight plugins in `argv`) | 27 | 6 | 13 | 3 | 8 | 9 | 4 | 126 | 3 | 72 | 270 |
| `miadia` (recorded `claudeyolochronicle`, five plugins in `argv`) | 3 | 0 | 0 | 2 | 0 | 1 | 0 | 2 | 0 | 17 | 25 |
| `claudeyolochronicle` (one plugin in `argv`) | 7 | 0 | 1 | 4 | 0 | 1 | 0 | 1 | 0 | 79 | 93 |
| `claudeyolochronicle` recorded, another set of plugins in `argv` | 0 | 0 | 1 | 5 | 0 | 0 | 0 | 0 | 0 | 10 | 16 |
| `claudeyolochronicle` recorded, no plugin in `argv` (M6) | 6 | 1 | 9 | 6 | 1 | 2 | 2 | 51 | 1 | 39 | 118 |
| `claudeissue` | 8 | 5 | 23 | 4 | 2 | 7 | 0 | 84 | 8 | 338 | 475 |
| `claudeyolochroniclehoncho` | 4 | 0 | 6 | 0 | 0 | 0 | 0 | 0 | 0 | 19 | 29 |
| `claudeyolochroniclehonchomiacompanion` | 0 | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 34 | 36 |
| `claudemietteinsight` | 0 | 0 | 9 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 9 |
| `miaclaudeyolo` | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | 1 |
| `claudeyolo` (jgwill/binscripts) | 24 | 0 | 6 | 5 | 0 | 1 | 0 | 11 | 0 | 132 | 175 |
| `clauderesume` (jgwill/binscripts) | 2 | 0 | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 7 | 12 |
| `claudehaiku` (jgwill/binscripts) | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 2 |
| `mino_start` | 1 | 0 | 33 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 34 |
| no alias on the line | 26 | 8 | 20 | 7 | 3 | 3 | 2 | 18 | 0 | 547 | 638 |

- `miadia2`, `miadia` and bare `claudeyolochronicle` are told apart by the plugins in `argv`, since the line records one name for the three.
- `claudeyolo`, `clauderesume` and `claudehaiku` are defined in jgwill/binscripts, outside `fn_miadi.sh`. This draft does not fill them.
- `mino_start` is on 34 sessions' lines, 33 of them T3. Its definition is in neither file read here, and it was not looked for further.

## M6. A process started from inside a session inherits its alias

118 sessions have start lines that record `claudeyolochronicle` with no `--plugin-dir` in `argv`. On their 147 start lines: 57 are `claude --print`, 31 are `claude --resume … --print`, 38 have an empty `argv`, and 21 are other headless forms (`claude -p`, and a Codex run). The variable `MIADI_LAUNCH_ALIAS` is exported, so a child process carries the name of the alias that started its parent.

## M7. A session's alias and team change over its life

268 of 1,614 sessions carry more than one alias on their lines, for example `claudeyolo`, then `claudeyolochronicle`, then `clauderesume`. 125 carry more than one team. The `session_id` is the one value that stays.

## M8. Sessions with no alias

638 sessions have a start line with no alias, 547 of them in no team. A session started by typing `claude`, or by a launcher that exports no name, records an empty `launch_alias`.

## M9. Who reads `teams.json`, and what each keeps

| reader | where | what it keeps |
|---|---|---|
| the binding hooks | `claude/`, `codex/` and `pi/miadi-session-observability` (`_tb_team_json`, a `jq` filter), `hermes-agent/miadi-session-observability/binding.py` | `.teams[].id`, `sessions`, `folders`, `name_patterns` |
| the witness | `claude/miadi-witness/scripts/team-fit.mjs`, `service/threads.mjs` | the same rule keys |
| `mct` | `packages/chronicle-tui/src/teams.ts` in jgwill/Miadi (`parseTeams`) | `id`, `name`, `level`, `human_lead`, `agent_lead`, `sessions`, `folders`, `name_patterns` |
| the app | `lib/factory-teams.ts` in jgwill/Miadi | the same eight keys |

Each builds its answer from the keys it names, so a key it does not name is left out. [STATUS.md](./STATUS.md) says which of these were run against the proposed file.

## Also measured

- `teams/diagrams/team_handoff.erdf.json` (a draft by the T7 seat, approved by nobody) already draws `Team 1:N Session` ("holds") and `Ceremony N:M Session` with no attributes.
- Binding lines are kept per host. Of the 6,035 lines read, 6,026 name the host gaia and 9 name two container hosts. Eury's lines were not read.
