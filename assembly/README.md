# Assembly

Seven seats for AI agents on one person's computer, A1 to A7, and the three commands that open them:
`asgo` (Claude Code), `asgox` (Codex) and `asgoh` (Hermes). It was made for the G.Music Assembly and
runs for anyone: the seats, their agents and their limits are here, and what is personal stays on your
computer. A session's title says its seat and its engine: `A4-` is Claude, `A4X-` Codex, `A4H-` Hermes.

| seat | holds | agent by default |
|---|---|---|
| A1 | music: a take becomes a measure, a score, a sound | 🎸 JamAI |
| A2 | the computers and devices | 🌳 Salix |
| A3 | tone, relations, and a voice when you give it one | 🌿 Aureon |
| A4 | memory, structure, decisions | ♠️ Nyro |
| A5 | finding and checking | 🧵 Synth |
| A6 | films | 🎬 Populus |
| A7 | a studio of several seats | 🎹 Studio |

**The invariant:** the ids A1 to A7 and the acts that need your word never change. The names, the
agents, their words, their folders and their tools are yours.

## Install

You need tmux, Python 3, Node 22 or later, and one engine: Claude Code, Codex or Hermes.

```bash
npm install -g --install-links ./assembly     # from a checkout of jgwill/miadi-orchestration-kit
assembly-install                              # a few questions, or the defaults with --yes
asgo A4 first-session
```

`--install-links` matters: without it npm links the folder and leaves out `mct`, which every launch needs.
The published package, `npm install -g @gmusicassembly/asgo`, is 0.1.0 and older than this text: its seats
still carry one person's folders, and it has no A7. It is the way to install once a release carries this
version.

There are three ways to set it up. Each ends in the same files.

- **With an agent you already have:** `assembly-init`. It offers the agents it finds (Claude Code,
  Codex, Antigravity, Gemini, or any command you name) and opens a session with one prompt. That agent
  asks before it looks at each place, asks you what matters, and writes a proposal. You read it, and
  nothing is in force before you approve it.
- **With a few questions:** `assembly-install --interactive`. `--configure` adds the optional parts.
- **Without a question:** `assembly-install --yes --lead "Ada" --workspace A6=~/Videos/films
  --create-folders --launchers commands`. `--dry-run` says what it would do and writes nothing.

Run `assembly-install` again after an update. It completes what is missing, changes only the keys you
name, and keeps a copy of any file it replaces. `assembly-install --status` says what is in force.

`asgo`, `asgox` and `asgoh` come with npm. From a checkout alone, `--launchers commands` puts them in
`~/.local/bin`, and `--launchers bashrc` adds one marked block to `~/.bashrc`. Without that option
neither is touched.

## The launchers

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
  the emails when a piece of work ends: a release, a finished task, or an alert for the human lead.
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

A team's workspace that is not there yet is never created in silence: at a terminal the launcher asks
(create it, use another folder, or stop), and without one it stops with exit 4 and says how.

The names until 2026-12-18, `asco` for `asgox` and `ashe` for `asgoh`, still work and remind the new one
in one line. What `asgo`, `asgox`, `asgoh` and `asgo-studio` print is in French, except the questions
about a workspace, which follow `ASSEMBLY_LANGUAGE`.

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
shell/asgo.sh          asgo(), asgox() and asgoh(); shell/launcher is the same as commands
bin/assembly-install   the config, the seven teams, the folders, the links and the launchers (lib/assembly_setup.py)
bin/assembly-init      the same setup with an agent of yours: prompt, discover, check, apply (lib/assembly_init.py)
lib/assembly_config.py the one reader of the config, the profile, the integrations and the permissions
integrations/          one file per optional tool: which agents it is for, what it needs, what it adds
profiles/              one person's habits, off by default; gmusic/ is the example
onboarding/            the prompt any agent can follow, and an example proposal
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
docs/PORTABILITY-AUDIT.md  what was personal in the core on 2026-12-29, and where each thing went
sugi/                  the place kept for the receiving agent's tools, and the list of what is expected
skills/email-notify/   the skill that teaches agents when and how to call email-notify
tests/                 tests that send nothing
systemd/               asgo-watch.service and asgo-watch.timer (every minute)
bin/asgo-teams         the one reader of the team table: ids, agent, folder, Codex sandbox, help, render
bin/asgo-agents        composes each agent from its layers with the local config, and checks the installed ones
agents/                the seven core agents: identity, responsibility and limits, nothing personal
teams/teams.example.json  the team table every new home starts from: mct's fields plus each team's agent
teams/README.example.md   each team's words, as an example: mct list shows them, asgo --help prints them
config.example         the local config template
package.json           mct, pinned to the tested version
TESTED.md              the versions this was tested on
```

## Configuration

`assembly-install` writes `~/.config/assembly/`, for you only. Nothing of it goes in the repository.

| file | holds |
|---|---|
| `config` | your name, and the optional parts this computer has (mode 600) |
| `teams.json`, `README.md` | the seven teams: name, agent, folder, and each one's words |
| `agents/<agent>.md` | an identity of yours, for a seat |
| `agents/<agent>.extend.md` | lines you add to one of the core agents |
| `profiles/<name>/` | a profile of yours, or one a friend gave you: read it first, it adds text and tools |
| `permissions/<agent>.<topic>.md` | what you allow for good ([below](#standing-permissions)) |

Only `ASSEMBLY_LEAD_NAME` is needed. Every other key is in `config.example` with what it is for, and an
empty one is a part this computer does not have.

| key | without it |
|---|---|
| `ASSEMBLY_LEAD_ID`, `ASSEMBLY_OWNER_NAME`, `ASSEMBLY_NAME`, `ASSEMBLY_LANGUAGE`, `ASSEMBLY_HOST_LABEL` | made from the name; the lead; Assembly; the language you write in; the hostname |
| `ASSEMBLY_PROFILE` | the core agents, with no one's habits |
| `ASSEMBLY_EMOTION_RENDER_URL`, `_TOKEN`, `_VOICES` | A3 writes, and asks before it says anything aloud |
| `ASSEMBLY_JAMAI_MCP`, `ASSEMBLY_SUNO` | A1 writes notation, and says which tool a request lacks |
| `ASSEMBLY_NOTIFY_TO`, `ASSEMBLY_MESSENGER_NAME`, `ASSEMBLY_NOTIFY_IMAP` | no email leaves; the registry is kept, and questions stay in the session |

`ASSEMBLY_TEAMS_CONFIG` names another config, `ASSEMBLY_TEAMS_TABLE` another table. Mail goes through
msmtp (`~/.msmtprc`, not part of this repo). `asgo-teams set-folder A6 ~/Videos/films` moves one seat.

## How an agent is made

`asgo-agents render <agent>` puts four layers together, in this order:

1. **The core**, `agents/<agent>.md`: who the agent is, what it holds, how it works, what it never does.
   It names no person, folder, device or service.
2. **The integrations** that are ready on this computer (`integrations/`), and one line for each one that
   is not, so the agent says what is missing instead of trying it.
3. **The profile** you chose, if any (`profiles/`).
4. **Your own lines**, `agents/<agent>.extend.md`. A file `agents/<agent>.md` of yours replaces layer 1.

Then, always last, "What needs your word": pushing, merging, publishing, writing to a person, spending
and deleting. No layer can remove it. `asgo-agents sources <agent>` lists what an agent is made of, and
`asgo-agents integrations` what each optional part lacks.

## Standing permissions

An agent waits for your word for each of those acts. When you want to give one for good, write it
yourself, in `~/.config/assembly/permissions/<agent>.<topic>.md`:

```
---
granted-by: ada
host: willow
date: 2026-12-29
---
Publish a finished film on my own site without asking again. Nothing else.
```

It counts only when `granted-by` is this config's `ASSEMBLY_LEAD_ID`, `host` is this machine's hostname
(`hostname` prints it) and a date is there. A folder copied from another person or another machine grants
nothing, and the launcher says which file it left out and why. A package, a profile, a proposal of
`assembly-init` and `assembly-install` cannot write one. `route-a-turn` holds the same rule for the
sessions it may start (`"by"` in the table's `relay`).

## Upgrading

From a version before 2026-12-29, the agents held the G.Music Assembly's own habits. They are now a
profile and that person's permissions. Your config, your table and your folders are not touched, and
`assembly-install` names what is new.

- **You are not the G.Music Assembly:** nothing to do. The seats open with less text that was not yours.
  Check the folders the old table gave A5 (`~`) and A6 (`~/studio-berceuse`): `asgo-teams folders`.
- **You are:** three things to put back, once.

```bash
assembly-install --profile gmusic --set ASSEMBLY_EMOTION_RENDER_URL=http://127.0.0.1:<port>/mcp \
  --set ASSEMBLY_EMOTION_RENDER_VOICES=<the voices A3 may use>
# your standing permissions, one file each, in ~/.config/assembly/permissions/
# "by": "<your lead id>" in the table's "relay", if route-a-turn may start sessions
asgo-agents check
```

To go back, source the older checkout again. The config keys it knew kept their names.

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

## The agents, engine by engine

- **Claude:** `asgo` writes the composed agent to `~/.claude/agents/<agent>.md` at each launch
  (`asgo-agents install`), then starts `claude --agent <agent>`, which reads it there. Claude takes an
  agent file from another folder only in `--print` mode, so the copy is needed, but nobody keeps it by
  hand. If someone edited that copy, the launch stops and says where to put the change. An agent of
  yours that already had that name is never replaced: the seat takes another name.
- **Codex:** `asgox` gives the thread the same text, without its header (`asgo-agents body <agent>`), as
  its developer instructions. The header's tool list is Claude's only. For Codex the limit is the team's
  sandbox, in the table: `"codex": {"sandbox": "read-only"}` for A3.
- **Hermes:** the same text again, for that seat alone.
- **An agent the Assembly does not know** (one of yours, named in the table): it starts with its own text
  and its own rules. The Assembly adds nothing to it.

`asgo-agents check` compares each composed agent with the one in `~/.claude/agents/`.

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
asks the receiver to do something. The receiving agent should check the facts before acting (for a
release, that the tag or the repo really serves the version), do only
routine actions bounded by this schema, and take anything new or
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
merge. The npm commands use that pinned copy. The functions of `shell/asgo.sh` use the `mct` on `PATH`
first, and the pinned copy when there is none.

On a host without Miadi's session hooks, `asgo` gives `mct` 5 seconds instead of 90 before it looks for a
still screen and pastes the first message. `MIADI_PRIMER_BINDING_WAIT_MS` sets another wait.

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

Done on 2026-12-29: the core agents hold nothing personal, the four layers, `assembly-init`, the
interactive installer, workspaces chosen at install or first launch, `asgox --dry-run`.

Done on 2026-12-18 (D10 and D11): `asgox` and `asgoh` are the names everywhere,
and `asco` and `ashe` only call them. `email-notify` finds the session's name
itself and refuses another one, and `asgo-watch` sends kept work mails again.

Not yet:

- The launchers do not pass a manifest's MCP config to Claude Code or Codex:
  `assembly-launch --plan` prints it with `"mcp_wired": false`.
- ASTGO, the team mode with one Hermes supervisor seat, is designed and not built.

Tests, none of which starts a real agent or sends mail: `for t in tests/test_*.sh; do bash "$t"; done`.
`tests/test_portable.sh` is the whole path in a home that never saw the Assembly: install, seven seats
opened on a private tmux server with a stand-in for Claude, a second install. `tests/test_profiles.sh` holds
the core free of personal values, and `tests/test_init.sh` the limits of the guided setup.

## Requirements

bash, tmux, Node 22 or later, Python 3, Claude Code (`claude --agent <name>`
with the team agents in `~/.claude/agents/`), the Codex CLI with its
app-server daemon for `asgox`, Hermes (`hermes`, its agent in
`~/.hermes/hermes-agent`) for `asgoh` and `asgo-hermes-mcp`, and msmtp for the email.

Only tmux, Python 3, Node and one engine are needed. The A7 seats can use programs this folder does not
carry: `tide` to pass a request from seat to seat (without it, `asgo-studio` types the request in the seat's
pane, and never in a shell), and, from jamai-core, `jamai-composition` (the song's card), `jamai-cast` and `jamai-say`
(television and speaker) and `jamai-show` (tablet). `tilia-fils` and `adb` are for the Fil app on
the lead's phone. The studio opens without them. The seat that needs one cannot do that part.
