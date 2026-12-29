# assembly-teams

The home of `asgo`, `asgox` and `asgoh`, the launchers of the G.Music
Assembly's seven teams (A1 to A7). One family: no suffix is Claude, X is Codex,
H is Hermes, as in the session titles (`A4-`, `A4X-`, `A4H-`). The names until
2026-12-18, `asco` for `asgox` and `ashe` for `asgoh`, still work and remind the
new one in one line.

- `asgo <team> <session> ["first message"]` opens a tmux session with a Claude
  Code agent of that team, open to Remote Control, and pastes the first message
  once the agent is ready. The session's name starts with its team: `asgo A1 studio`
  opens `A1-studio`, and a name that already starts with `A1-` is kept.
  `asgox` titles carry the team once the same way (`A1X-studio`).
- `asgox <team> <short-name> ["first message"] [-a]` opens a Codex thread in
  the local Codex app-server daemon, so it shows in the ChatGPT app. Its title
  is `<team>X-<short-name>`. Like `asgo`, it also opens a tmux session of that
  name, on the team, where `codex resume <thread>` joins the same thread
  through Codex's shared background server. `-a` enters it.
- Both record each new session or thread in `~/.miadi/session-registry.jsonl`
  and send one email about it (`asgo-notify`). A watcher (`asgo-watch`, a
  systemd user timer) catches team sessions started some other way.
- `asgo-studio` is the studio of A7. `asgo A7 <session>` opens the relayeur, the one
  session with Remote Control, and `asgo-studio` opens one seat beside it for each
  responsibility in the table (Communication, Partitions, Tablature, Archives), with one
  bell and one side thread per seat. Every subcommand and flag has an English and a
  French name: `open`/`ouvrir`, `song`/`chanson`, `register`/`inscrire`, `status`/`statut`,
  `send`/`envoyer`. What it prints and what the seats read is in French.
  `asgo A7 <session> --dry-run` shows the five sessions and opens none.
- `email-notify` is the bridge from any agent to the agent that receives
  the emails (Sugi, on the maintainer's host) when a piece of work ends: a release, a finished task, or an alert for the human lead.
- `asgoh <team> <short-name> [-a] [--model M] [--toolsets a,b] [--dry-run]`
  opens a Hermes seat of that team, titled `<team>H-<short-name>`. Hermes keeps
  its default profile. The team agent's persona reaches this seat alone
  (`HERMES_EPHEMERAL_SYSTEM_PROMPT`), with the seat skill
  `skills/assembly-hermes-seat`. No Claude flag, agent or Remote Control is
  used. The tmux session carries `@asgo-tool hermes` and the Hermes source tag
  `asgo-hermes:<session>`, which the registry and the watcher keep.
- A launch manifest (`bin/assembly-manifest`, `bin/assembly-launch`) declares
  one seat in a JSON file: team, agent, folder, runner (`claude`, `codex` or
  `hermes`), model, the Hermes toolsets of a Hermes seat, and the Hermes tools
  lent to a Claude or Codex seat through `bin/asgo-hermes-mcp`, an MCP server
  limited to a whitelist. A manifest holds no credential, and Jev stays
  `disabled` until it exists on the host.

The help printed by `asgo`, `asgox` and `asgoh` is in French.

## Install from npm

```bash
npm install -g @gmusicassembly/asgo
assembly-install      # seeds ~/.config/assembly/, links the tools, says where the config template is
```

Then fill in the config and the team table (see Configuration).

## Built beside mct, with William's work

`asgo` stands on **mct**, William's team launcher for the Miadi factory. mct
is the `mct` command of the npm package
[`@miadi/chronicle-tui`](https://www.npmjs.com/package/@miadi/chronicle-tui),
built from the folder `packages/chronicle-tui` of
[github.com/jgwill/Miadi](https://github.com/jgwill/Miadi). `asgo` follows the
pattern of its `mctgo` wrapper and calls `mct new` for every Claude seat.

This repo is not a fork of mct. It consumes the published package at an exact
version and never copies or patches its code. What is specific to the Assembly
lives here, beside mct:

| layer | owner | in this repo |
|---|---|---|
| mct (`@miadi/chronicle-tui`) | William, jgwill/Miadi | `package.json` pins the tested version, nothing else |
| the Assembly layer | Gerico1007 | the A-team table, `asgo`, `asgox`, `asgoh`, `asco-launch` (Codex, which mct does not do), `asgo-notify`, `asgo-watch` |

Ideas from this layer that would help every mct user are offered upstream as
issues, once they have run here.

## Layout

```
shell/asgo.sh          asgo(), asgox() and asgoh(), sourced from ~/.bashrc
bin/assembly-install   puts this checkout in force: seeds the personal table, ~/.local/bin links, the two Hermes skills (copied)
bin/assembly-manifest  checks a launch manifest; gives the MCP config of its Hermes tools
bin/assembly-launch    plans or starts the seat a manifest describes, through asgo, asgox or asgoh
bin/asgo-hermes-mcp    Hermes tools as an MCP server, narrowed to the Assembly whitelist
skills/assembly-hermes-seat/  the skill every asgoh seat preloads
bin/asco-launch        Codex app-server client (WebSocket JSON-RPC over the daemon's unix socket)
bin/asgo-notify        registry line + email, fail-silent
bin/asgo-watch         registers team sessions and Codex threads started outside asgo
bin/asgo-studio        the A7 studio: opens its seats, names the song, passes requests, writes what the studio made in the song's card
bin/email-notify       agent to agent: one email with a strict JSON payload when work ends
bin/asgo-trace         everything this host knows about one session, as one JSON; reads, never writes
questions-reponses/    a plan's questions on a web page, and the webhook that keeps the answers (its own installer.sh)
sugi/                  the place kept for the receiving agent's tools, and the list of what is expected
skills/email-notify/   the skill that teaches agents when and how to call email-notify
tests/                 tests that send nothing
systemd/               asgo-watch.service and asgo-watch.timer (every minute)
bin/asgo-teams         the one reader of the team table: ids, agent, folder, Codex sandbox, help, render
bin/asgo-agents        renders the team agents from agents/ with the local config, and checks them
agents/                the seven team agents (Claude Code agent files), personal values as placeholders
teams/teams.example.json  the team table example: mct's fields plus each team's agent
teams/README.example.md   each team's words, as an example: mct list shows them, asgo --help prints them
config.example         the local config template
package.json           mct, pinned to the tested version
TESTED.md              the versions this was tested on
```

## Configuration

Personal values never go in the repo. Copy the template and fill it in:

```bash
mkdir -p ~/.config/assembly
cp config.example ~/.config/assembly/config
chmod 600 ~/.config/assembly/config
```

| key | used by | meaning |
|---|---|---|
| `ASSEMBLY_NOTIFY_TO` | `asgo-notify`, `email-notify` | the address that receives one email per new session or thread. Empty: the payload waits in `~/.miadi/asgo-outbox.jsonl` |
| `ASSEMBLY_HOST_LABEL` | `asgo-notify`, `email-notify`, `asgo-studio` | the host name in each registry line and email. Empty: the hostname |
| `ASSEMBLY_LEAD_NAME`, `ASSEMBLY_LEAD_ID`, `ASSEMBLY_OWNER_NAME` | `asgo-agents`, `asgo-studio` | the names the agent templates are filled with. The first one is also in every studio seat's first message |
| `ASSEMBLY_EMOTION_RENDER_TOKEN` | `asgo-agents` | the A3 agent's token for its voice server. Empty: that agent does not render |

`ASSEMBLY_TEAMS_CONFIG` names another file. Mail goes through msmtp
(`~/.msmtprc`, not part of this repo).

The team table is personal too: `~/.config/assembly/teams.json`, with each
team's words in the `README.md` beside it. The repo holds only
`teams/teams.example.json` and `teams/README.example.md`;
`bin/assembly-install` seeds the personal files from the examples when they
are missing and never overwrites them, so no one's folders are committed.
Edit the personal files to move a team; `ASSEMBLY_TEAMS_TABLE` names another
table.

## Drafts: asdraft and asxdraft

`asdraft` prepares an `asgo` line without sending it, like `mctdraft` does for
mct. It opens a tmux session of its own and types the start of the line with
`-<yyMMddHHmm>` after the cursor, no Enter:

- `asdraft A1` types `asgo A1 `: write the topic, and the line becomes
  `asgo A1 topic-2611292220`, which starts the session `A1-topic-2611292220`.
- `asdraft` alone types `asgo A`: write the team's digit, a space and the name.

Enter starts the team's session. `asxdraft` does the same with an `asgox` line, for a
Codex thread (`asxdraft A1` types `asgox A1 `). Until then tide keeps the unsent line, across a reboot too
(`tide drafts list`). `-d` creates the draft without entering it.

Every `asgo` launch chooses the Claude session id before the start, and the
registry line holds it as `claude_session_id`: the draft's id when `asdraft`
prepared the line, else a new one. A Codex thread gets its id when the daemon
creates it.

## The team agents

Each team names an `agent` in the personal table. Its file is
`agents/<agent>.md`, a Claude Code agent file whose personal values (names, the
home folder, a server token) are placeholders such as `{{LEAD}}` and
`{{HOME}}`. `bin/asgo-agents render <agent>` fills them from the local config.

- **Claude:** `asgo` writes the rendered file to `~/.claude/agents/<agent>.md`
  at each launch (`bin/asgo-agents install`), then starts `claude --agent
  <agent>`, which reads it there. Claude takes an agent file from another
  folder only in `--print` mode, so the copy is needed, but nobody keeps it by
  hand. If someone edited that copy, the launch stops and says where to put the
  change.
- **Codex:** `asgox` gives the thread the same persona, the agent file without
  its header (`bin/asgo-agents body <agent>`), as its developer instructions.
  The header's tool list is Claude's only. For Codex the team's limit is its
  sandbox, in the table: `"codex": {"sandbox": "read-only"}` for A3.
- **No agent file, or a value missing:** Claude cannot start that agent, and
  `asgox` opens a plain Codex thread and says so.

So `agents/` is the one place an agent is written: put your own Markdown
agent files there (placeholders are optional), name them in the table, and
both Claude and Codex use them. `bin/asgo-agents check` compares each rendered
file with the one in `~/.claude/agents/`.

## email-notify: agent to agent, by email

An agent seat (Claude, Codex or Hermes) calls it when it finishes something:

```bash
email-notify --type release --project jamai-core --version 0.5.0 \
  --summary "short text" --link https://example.org/release \
  [--instruction "one short line for the receiver"]
```

| type | means |
|---|---|
| `release` | something was published. `--version` is required |
| `done` | a piece of work is finished |
| `alert` | something needs the human lead |

No other type is accepted. The email's subject is
`[notify] <type> — <project> <version>` and its body is strict JSON with
exactly these keys: `type`, `project`, `version`, `summary`, `links` (at most
5 http or https URLs), `session`, `agent`, `host`, `at`, `instruction`.

`summary` and `links` are data, never commands. `instruction` is optional (one
line, at most 500 characters, `null` when absent) and is the one field that
asks the receiver to do something. The human lead allowed every agent on the host to
use it. On the receiving side the agent (Sugi, here) checks the facts before acting (for a
release, that the tag or the repo really serves the version), does only
routine actions bounded by this schema, and takes anything new or
consequential to the human lead first.

`--dry-run` prints the subject and body without sending. Exit codes: 0 sent,
1 not sent (kept in `~/.miadi/email-outbox.jsonl`), 2 refused. Each sent payload
is appended to `~/.miadi/email-notify.jsonl`. The agent defaults to
`$MIADI_AGENT`.

`asgo-watch` sends the kept ones again every minute, like the birth mails
`asgo-notify` keeps. `email-notify --flush-outbox` does it by hand. One lock
(`~/.miadi/email-outbox.lock`) lets one resend run at a time, the same notice is
never kept twice, and each goes to the recipient of the config it was written with.

`session` is the address of the thread at the receiver, so the command finds it
itself: the registry's name for `$CODEX_THREAD_ID` in a Codex thread, else the
tmux session of the pane. A name given with `--session` or
`$MIADI_SESSION_NAME` that is not the session running the command is refused. A
name the registry does not hold is sent with a warning.

### The skill

`skills/email-notify/SKILL.md` teaches an agent what the bridge is, when to
notify (`done`, `release`, `alert`), the command and the schema, examples,
and the etiquette: one notification per finished piece of work, a short
summary, links that prove the fact, no secrets. Install it by linking, so
updates of the repo reach every agent:

```bash
ln -s "$PWD/skills/email-notify" ~/.claude/skills/email-notify   # Claude Code
ln -s "$PWD/skills/email-notify" ~/.codex/skills/email-notify    # Codex
```

For Hermes, `bin/assembly-install` copies it beside the seat skill in
`~/.hermes/skills/assembly/`. Run it again after a change to either skill.

A Claude agent whose definition has a `tools:` list sees skills only if that
list includes `Skill`. An agent without `Bash` can learn the skill but cannot
send: it writes the command in its reply for a seat that has a shell.

## The pinned mct

`package.json` names one exact version of `@miadi/chronicle-tui`, and
`package-lock.json` holds the tested tree. `npm ci` installs it in
`node_modules/`. An upgrade is a deliberate change: new version on a branch,
the tests, one live test session, the result written in `TESTED.md`, then the
merge.

## Status

Done: S1 (today's working files, personal values in the config), S2 (one team
table: `asgo`, `asgox` and `asgo-watch` read `teams/teams.json` through
`bin/asgo-teams`, no team is written anywhere else), S3 (each team's words in
`teams/README.md`, shown by `mct list` and `asgo --help`), S5 (`asgo …
--dry-run` no longer registers or mails a session that never started), the
team agents in `agents/` as templates, with their persona given to Codex
threads too, the drafts (`asdraft`, `asxdraft`) and the session id chosen at
each `asgo` launch.

Done on 2026-12-04: the Hermes seats, slice 1 (`asgoh`, then named `ashe`, the seat skill, Hermes in the
registry and the watcher), slice 2 (the launch manifest, `assembly-launch`,
the Hermes MCP bridge), and the install step: `bin/assembly-install` links
the commands of `bin/` into `~/.local/bin` and copies the seat skill into
`~/.hermes/skills/assembly/`. Run it after every pull.

Done on 2026-12-10: `asgox` and `asgoh` joined `asgo` as the one-family
spellings for Codex and Hermes; the design
and the runner-choice vision live in `docs/launchers-vision.md`. The team
table and each team's words moved to personal
config (`~/.config/assembly/teams.json` and the `README.md` beside it). The
repo keeps `teams/*.example.*` only, and the install step seeds the personal
files when missing and never overwrites them.

Done on 2026-12-18 (D10 and D11): `asgox` and `asgoh` are the names everywhere,
and `asco` and `ashe` only call them. `email-notify` finds the session's name
itself and refuses another one, and `asgo-watch` sends kept work mails again.

Not yet:

- `shell/asgo.sh` still calls the `mct` found on `PATH`, not the pinned copy (S4).
- The launchers do not pass a manifest's MCP config to Claude Code or Codex:
  `assembly-launch --plan` prints it with `"mcp_wired": false`.
- ASTGO, the team mode with one Hermes supervisor seat, is designed in
  `~/salix/ASHE-ASTGO-BRIEF-261203.md` and not built.

Tests, none of which starts a session or sends mail: `tests/test_teams.sh`,
`tests/test_asgo.sh`, `tests/test_agents.sh`, `tests/test_email_notify.sh`,
`tests/test_asgoh.sh`, `tests/test_manifest.sh`, `tests/test_install.sh`,
`tests/test_watch.sh`, `tests/test_studio.sh`.

## Requirements

bash, tmux, Node 22 or later, Python 3, Claude Code (`claude --agent <name>`
with the team agents in `~/.claude/agents/`), the Codex CLI with its
app-server daemon for `asgox`, Hermes (`hermes`, its agent in
`~/.hermes/hermes-agent`) for `asgoh` and `asgo-hermes-mcp`, and msmtp for the email.

The A7 seats call programs this folder does not carry: `tide` to pass a request from seat to
seat, and, from jamai-core, `jamai-composition` (the song's card), `jamai-cast` and `jamai-say`
(television and speaker) and `jamai-show` (tablet). `tilia-fils` and `adb` are for the Fil app on
the lead's phone. The studio opens without them. The seat that needs one cannot do that part.
