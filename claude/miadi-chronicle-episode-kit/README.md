# miadi-chronicle-episode-kit

A Claude Code plugin that carries the Chronicle skill, the chronicle's three MCP servers, and one
hook that refuses the move that breaks episodes. Anchor issues: jgwill/miadi-orchestration-kit#41,
jgwill/miadi-orchestration-kit#64 (MCP).

## What is here

```
.claude-plugin/plugin.json
.mcp.json                                                       (inquiry-weave, miadi-voice, medicine-wheel-miadi-chronicle)
skills/chronicle-episode -> ../../../skills/chronicle-episode   (symlink, not a copy)
skills/screenwalk-names -> ../../../skills/screenwalk-names
skills/miadi-film-companion -> ../../../skills/miadi-film-companion
skills/miadi-chronicle-to-twine -> ../../../skills/miadi-chronicle-to-twine            (and the others, below)
hooks/hooks.json
hooks/guard-mkdir-in-chronicle.sh
hooks/selftest.sh
commands/mint-episode.md
commands/episode-status.md
```

## Shared skills

The canonical `chronicle-episode` and `screenwalk-names` skills live in the kit's root `skills/`
directory. This plugin links both with relative symlinks. The client plugin shares `screenwalk-names`.

This plugin is for a server agent, an agent with an account on a host that holds the chronicle
checkout. Since 0.3.81 it also links six skills only a server agent can use, copied from
`/etc/claude-code/skills` on 2026-12-11 (jgwill/miadi-orchestration-kit#236):
`miadi-chronicle-to-twine`, `miadi-chronicle-twine-style-signature`, `miadi-stack-map`,
`eury-qmd-inquiry`, `dispatch-discipline` and `pde-vessel-ceremony`. jgwill/etc-claude-code#28
removes the copies in `/etc/claude-code`. Since 0.3.83 it also links `decision-models`, the
decision models in use and the read-gate rule, which left `/etc/claude-code/CLAUDE.md` at the same
time, and `miadi-stack-map` holds that file's note on the `MIADI_SHAREDSPARK_SYMPHONY_DIR` name.

Since 0.3.88 it links three more, so that every account that loads this plugin has what a server
agent does, with no hand-made link in `~/.claude/skills` (jgwill/Miadi#1267): `miadi-run` (start a
mission from a pinned prompt), `tide-schedule` (write to another session, or schedule a prompt for
it, moved to the kit's root from the operator desk) and `host-inventory` (a host's services on the
wheel, jgwill/miadi-orchestration-kit#237). What was measured to choose them, and what was left out
with its reason, is `rispecs/server-and-client-agents/what-a-server-agent-does-261222.md`. Which
launch alias loads this plugin, and for what, is `teams/launches.json`.

Since 0.3.92 it links `factory-acts`: one table that says which tool or command does each act on the
factory, so an agent does not send the request by hand (jgwill/Miadi#1267). `scripts/factory-acts/check.mjs
--live` fails when a tool of the table is no longer offered by the servers below.

Since 0.3.97 it links `chart-from-session`: it reads one session in order of time, writes the
structural tension chart its to-do list left out, and decides by a counted rule whether the work is
restructured or finished and revised (jgwill/miadi-orchestration-kit#250).

`claude plugin validate` reports this as a warning and says why, verbatim (measured on
Claude Code 2.1.261, 2026-09-04):

> 1 entry here is a symlink and was not read — components are read without following
> symlinks. **A session loading this plugin does follow them**, so validate the real paths
> separately.

Claude Code follows the links when loading a checkout with `--plugin-dir`. Marketplace installation materializes the shared skills inside the plugin cache. The validator skips the links in a checkout:

- Validate the skill bodies separately: `claude plugin validate "$MIADI_ORCHESTRATION_KIT_ROOT/skills"`.
- Do **not** put `--strict` on this plugin in CI without accepting that warning — `--strict`
  turns it into a failure (measured: exit 1).

## The MCP servers

Loading the plugin starts three stdio servers from the npm registry, so a host needs no Miadi
checkout, only `npx`:

| server | package | what it does |
|---|---|---|
| `inquiry-weave` | `${MIADI_INQUIRY_WEAVE_MCP:-@miadi/inquiry-weave@0.22.12}` | the episode verbs: `chronicle_episode_mint`, `_status`, `_land`, `_audience` (who can read an episode, and changing it), `_review`, `_foundation` (hold a foundation packet, jgwill/Miadi#713), `_lineage` (relate two episodes with the sentence saying why), `_inquiry`, `_register`, `chronicle_resolve` (also `miadi-foundation:` and `<episode>/prototypes`, `<episode>/compaction`), the attention tools. Since 0.22.4 also `chronicle_person` (who a token answers for, and who a person is), `chronicle_circle` (circles, ceremonies, seats, turns, diary) and `chronicle_screenwalk` (follow-ups and review). They send `MIADI_SEAT_TOKEN`, else `MIADI_ACCOUNT_TOKEN`, and say whose it is |
| `miadi-voice` | `${MIADI_VOICE_MCP:-@miadi/voice-mcp@0.5.1}` | an episode's voice: `voice_resolve_episode`, `voice_publish_to_episode`, `voice_play_episode`, `voice_list_episode_voices`, `voice_create_episode`, `voice_episode_closing_status`. The only sanctioned voice path (the `miadi-voice` skill). 0.4.4 is the first version whose bin starts under npx (jgwill/Miadi#704). |
| `medicine-wheel-miadi-chronicle` | `${MIADI_CHRONICLE_MW_MCP:-@medicine-wheel/mcp@4.37.0}` | the chronicle wheel itself: nodes, edges (`create_relational_edge` takes a `description`), ceremonies, circles |

`inquiry-weave` runs with `MIADI_EPISODE_DOOR=http`: every episode write goes through the app at
`MIADI_API_URL`, the same door the episode page uses, so manifest, wheel and commit move together.
Relate episodes with `chronicle_episode_lineage`, not the wheel server's `create_relational_edge`,
which writes the wheel alone and leaves `episode.yaml` behind.

Tools arrive under the plugin prefix, e.g.
`mcp__plugin_miadi-chronicle-episode-kit_inquiry-weave__chronicle_episode_lineage`. Where MCP tools
are deferred, load them with ToolSearch first. Servers start with the session; a version change
needs a new session.

Proved 2026-09-30 from a scratch directory: `claude --plugin-dir … mcp list` shows all three
`plugin:miadi-chronicle-episode-kit:*` servers connected, and a headless session loading only this
plugin called `chronicle_episode_status` for episode 40 through the app (`capabilities.mint: true`).
A server that failed once (e.g. `npx` answering `ETARGET` before a fresh publish is visible) is
skipped for 15 minutes by Claude Code; editing the plugin config retries it sooner.

Maintenance (moving a pin, adding a server, proving it): the `chronicle-episode-kit-plugin` skill
in jgwill/Miadi (`skills/chronicle-episode-kit-plugin`).

## The hook

`PreToolUse` on `Bash`. It blocks a command that would bring a **new direct child of
`$MIADI_CHRONICLE_ROOT`** into existence — `mkdir`, `mkdir -p`, `install -d`, or a `>` / `>>`
redirect into a path whose missing ancestor is a direct child of the root — and prints the
`mkepisode … --register` invocation plus the `mkepisode --adopt` repair.

It deliberately does **not** block:

- `mkdir` inside an episode directory that already exists (`rooms/`, assets, passages) —
  ordinary work in a vessel that already has a manifest;
- anything outside the chronicle;
- anything at all when `MIADI_CHRONICLE_ROOT` is unset. It says so on stderr and gets out of
  the way. A guard that blocks when it cannot see is a guard people switch off;
- a target it cannot resolve: a variable set nowhere it can see, or a relative path after
  `cd -`. It says "not judged" on stderr (jgwill/miadi-orchestration-kit#177).

A target is read in the shell context the command builds before it (#177). That context is the
variables the command assigns (`D=/tmp/x && mkdir -p $D`) and the directory a `cd` moved to
(`cd /tmp && mkdir -p newdir`, also `cd /tmp; …`, and a `cd` inside `( … )` stays inside). A
heredoc's body is text, so it is never read for targets (kit#165).

Exit codes: `0` allow, `2` block with the reason on stderr. Every internal failure —
unparseable payload, no `python3` — is also `0`, on purpose.

**Hooks load at session start and do not hot-swap.** Editing `hooks/hooks.json` or the guard
does nothing to a running session. Exit Claude Code and start it again.

### Proving the hook

```bash
./hooks/selftest.sh    # 27 fixtures, exit 0
```

The suite is mutation-tested: an always-allow stub fails 16 of 27, an always-block stub fails
26 of 27 (measured 2026-11-30, #177). The guard of 0.3.68 fails the 6 fixtures #177 added
for what it refused wrongly. A suite that cannot tell a broken guard from a working one is worse than none.

## Install

```bash
"$MIADI_ORCHESTRATION_KIT_ROOT/scripts/install-chronicle-skill.sh" --check     # look
"$MIADI_ORCHESTRATION_KIT_ROOT/scripts/install-chronicle-skill.sh" --dry-run   # say
"$MIADI_ORCHESTRATION_KIT_ROOT/scripts/install-chronicle-skill.sh"             # do
```

Or load the plugin directly for one session, without installing anything:

```bash
claude --plugin-dir "$MIADI_ORCHESTRATION_KIT_ROOT/claude/miadi-chronicle-episode-kit"
```

## Runtime floors

`passages >= 0.3.0` (ep<NNN> resolution, `attention`) and `@miadi/inquiry-weave >= 0.8.0`.
`mkepisode` must carry `--adopt`. The install script preflights all three and exits `3`
rather than proceeding, per `claude/AGENTS.md` rule 3.

## Environment

| variable | meaning |
|---|---|
| `MIADI_CHRONICLE_ROOT` | the chronicle. Read from the environment, never a literal. `/srv/miadi/episodes/miadi-chronicle` on Gaia; `/data/data/com.termux/files/srv/miadi/episodes/miadi-chronicle` on Ilex. |
| `MIADI_CHRONICLE_MW_URL` | the wheel. `MW_API_URL` derives from it. `https://mw.tail3b11eb.ts.net` is retired and offline since 2026-07-29. |
| `MIADI_ORCHESTRATION_KIT_ROOT` | this repo. |
| `MIADI_API_URL` | the Miadi app whose `/api/chronicle/episodes` door the `inquiry-weave` server uses. Default `https://miadi.tail3b11eb.ts.net`. |
| `MIADI_API_TOKEN_WRITER` | passes that door's write gate. Without it the episode tools read and every write answers 401. |
| `MIADI_PERSON_TOKEN` | optional; names the person who opens a review's talking circle. |
| `MIADI_ASSEMBLY_VOICE_AUDIO_DIR` | where `miadi-voice` finds generated audio; default `/srv/miadi/voice-audio`. |
| `MIADI_SRC` | optional; `miadi-voice` reads the writer token from `$MIADI_SRC/.env` when the environment lacks it. |
| `MIADI_INQUIRY_WEAVE_MCP`, `MIADI_VOICE_MCP`, `MIADI_CHRONICLE_MW_MCP` | optional package overrides for the three servers, for trying a version by hand. Nothing on a host sets them, so the pins in `.mcp.json` govern and a plugin upgrade moves the version every new session starts. The host-wide `MWCV` (`/opt/binscripts/etc/bash_env_common`) is not read here: a seat launched from a shell that carried a stale `MWCV` kept 4.27.10 after the plugin moved to 4.27.15 (2026-11-17). |

## No `agents/`

Deliberate. The skill plus two thin commands already carry the procedure; an agent here
would be a second prose copy of it, which is the divergence this whole lane exists to end.

🌸: An agent that reaches for `mkdir` in the chronicle now gets the working command back
instead of a directory nobody can read later.
