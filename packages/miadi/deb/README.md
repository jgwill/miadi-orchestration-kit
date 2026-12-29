# miadi (apt packages)

`sudo apt install miadi` sets up a Miadi host. `miadi` is the umbrella
package: each part of a host is its own package and joins it as a dependency.
On a new system, add the repository first:

```bash
curl -fsSL https://apt.sanctuaireagentique.com/sanctuaire-agentique.gpg \
  | sudo tee /usr/share/keyrings/sanctuaire-agentique.gpg >/dev/null
echo "deb [signed-by=/usr/share/keyrings/sanctuaire-agentique.gpg] https://apt.sanctuaireagentique.com stable main" \
  | sudo tee /etc/apt/sources.list.d/sanctuaire-agentique.list
sudo apt update && sudo apt install miadi
```

`miadi` brings `miadi-tide`, whose tide runtime needs Python 3.11 or newer with
`venv`. Ubuntu 24.04 has it. On 22.04, add the deadsnakes PPA before installing
(see [miadi-tide](#miadi-tide)).

| package | gives the host | since |
|---|---|---|
| `miadi` | its dependencies (through 0.1.x it held the settings itself) | 0.1.0 |
| `miadi-config` | the `MIADI_*` settings and the `miadi-config` command | 0.2.0 |
| `miadi-tmux` | `/usr/bin/tmux` 3.7c built from the upstream release, replacing the distribution's tmux (3.2a on 22.04): one tmux version on a host, since a client cannot attach to a server of another version. `kill-server` from inside a pane of the server it would end is refused (`prep/patches/tmux-3.7c/0002`), at install, with no server restart | 3.7c-4 |
| `miadi-terminal` | a client's clickable `miadi-chronicle:`, `miadi-ceremony:`, `miadi-circle:`, `miadi-foundation:` (0.2.2), `miadi-notebook:`, `miadi-prototype:`, `miadi-tracing:` and `rise://` (0.4.0), `miadi-capability:`, `miadi-tmux:` (0.4.8; `//<account>@<host>/<session>` 0.4.10), `miadi-review:` (0.4.11; `enable desktop` 0.4.12) (0.4.1) references, bare circle ids (0.1.4), and connector record ids, `inquiry:<uuid>` (0.4.10): desktop, Terminator, tmux; the tmux settings every user starts with, `/etc/miadi/tmux.conf` (0.3.0; `miadi` depends on it since 0.5.0) | 0.1.0 |
| `miadi-tide` | the review loop (`tan`, `plannotator-tui`) and the tide runtime (`tide`, its daemon) | 0.1.0 |
| `miadi-perms` | group read and write on the shared session capture (`MIADI_SESSIONDATA_ROOT`), every 4 hours, so one user's agent hooks can write where another user's session created files | 0.1.0 |
| `miadi-node` | Node.js 24 LTS at `/usr/lib/miadi-node`, private to the packages that run on it: nothing on `PATH`, no npm | 24.21.0-1 |
| `miadi-tools` | the commands Miadi publishes to npm, for every account: `miadi-chronicle`, `mct`, `coaia`, `coaiajs-mcp`, `coaia-narrative`, `miaco`, `llmops`, `mw-repomap`, `miadi-repomap` and others (`miadi` recommends it since 0.5.2) | 0.1.0 |
| `miadi-chronicle-client` | the chronicle's commands and MCP servers from pinned npm releases: `inquiry-weave`, `inquiry-weave-mcp`, `passages`, `mkepisode`, `mkchapter`, `miadi-voice-mcp`, `medicine-wheel-mcp` | 0.1.0 |
| `miadi-chronicle-server` | the chronicle's host services: `miadi-capture-service` (a per-user unit, not started), `miadi-episode-capture`, `miadi-transcription`, `miadi-hooks`, `miadi-hooks-interpret`, `miadi-chart-pulse` (0.1.3), `plan-insight-register` (`miadi` depends on it since 0.4.0) | 0.1.0 |
| `miadi-server` | the Miadi web app as a per-user service: `miadi-server` (launcher, `check`) and a unit, not started. Not part of `miadi` | 0.1.0 |
| `miadi-music` | music on the host, for an album or an episode's score: brings the three below and the `miadi-music` command | 0.1.0 |
| `miadi-music-render` | ABC to MIDI, audio and the engraved page: abcmidi, abcm2ps, fluidsynth with the FluidR3 soundfont, ffmpeg | 0.1.0 |
| `miadi-music-measure` | NumPy, SciPy and Pillow, pinned, in their own venv, built from one of the three below | 0.1.0 |
| `miadi-music-wheels-cp310`, `-cp311`, `-cp312` | the wheels for that venv, one package per Python (Ubuntu 22.04, Debian 12, Ubuntu 24.04); apt installs the one matching `python3` | 0.1.0 |
| `miadi-music-video` | score videos for an episode: ImageMagick and ffmpeg beside the two above (recommended by `miadi-music`) | 0.1.0 |
| `miadi-film` | a film made with an episode: Kdenlive (editing), Ardour (sound design), ffmpeg, mediainfo, exiftool, sox, v4l-utils, and the `miadi-film` command; recommends `miadi-music`, OBS Studio, frei0r, mkvtoolnix | 0.1.0 |
| `miadi-twine` | a story format of our own for Twine, `Miadi Companion`, and the `companion` command that builds a book that goes with a film, with no Twine window. Needs `miadi-node` | 0.2.4 |
| `miadi-retext` | optional desktop Markdown editor with clean paste for Miadi references, paths and Markdown source | 8.1.0-mia3 |
| `miadi-feedback` | for a maintainer's host: an issue opened with one of the kit's forms wakes a seat that ships a minor fix, answers a question, or brings the rest to a maintainer | 0.1.0 |
| `miadi-kit` | `miadi-kit update`: each account updates the kit's plugins in every harness it uses (Claude Code, Codex, Copilot CLI, Gemini CLI, hermes-agent since 0.1.1, Pi) with one command. `miadi-kit install --seat codex-terminal` (0.2.0) adds the plugins a Codex terminal seat needs. Not part of `miadi` | 0.1.0 |
| `miadi-assembly` | the G.Music Assembly's launchers from the pinned npm release `@gmusicassembly/asgo` 0.1.0, run by `miadi-node`: `asgo` (Claude Code), `asgox` (Codex), `asgoh` (Hermes) and `assembly-install`, with the `mct` the release pins. Its source is [`assembly/`](../../../assembly/), which also holds the tests and the A7 studio, not in 0.1.0. Not part of `miadi`, and nothing depends on it | 0.1.0 |

Kit-built packages have a directory here with `DEBIAN/control` and the files
they install. Their license is in `LICENSE`. The Retext add-on carries the
ReText fork's license and build metadata in the pinned release artifact.

## miadi-config

| file | holds | on upgrade |
|---|---|---|
| `/etc/miadi/miadi.env` | this host's values, plain `KEY=VALUE` | conffile: an edited copy is kept |
| `/usr/share/miadi/env.sh` | the defaults and how each value is built | replaced |
| `/usr/share/miadi/settings` | every known setting and what it does | replaced |
| `/etc/profile.d/miadi.sh` | loads `env.sh` into bash login shells | conffile |
| `/usr/bin/miadi-config` | the command below | replaced |
| `/usr/bin/miadi-hermes-tailnet` | opt-in Kherix/Laskmi API provisioning | replaced |
| `/usr/share/miadi/hermes-tailnet/` | repeatable installer, publisher and runbook | replaced |
| `/usr/bin/miadi-mirror-monitor` | opt-in, lid-aware X11 monitor reconciliation | replaced |

A value in the environment wins over `miadi.env`, which wins over the defaults.
`env.sh` prints nothing and loads under `set -u`. Sourced a second time in the
same shell, as a loader may after reading `~/.env`, it rebuilds the values
it filled in the first time from the new inputs and keeps any value changed in
between. Because `miadi.env` is plain
`KEY=VALUE`, systemd `EnvironmentFile=` and docker compose `env_file` read it
too. It holds no secrets: a user's tokens stay in that user's `~/.env`, a
service's in its own env file.

```bash
miadi-config                              # every setting, its value, and its source: env, miadi.env, default, unset
miadi-config get MIADI_DATA_DIR           # one resolved value, for scripts
sudo miadi-config set MIADI_SRC /a/src/Miadi
sudo miadi-config unset MIADI_SRC
miadi-config check                        # what this host is missing
miadi-config onboard                      # the same, walked at a terminal: asks before each change (0.2.15)
miadi-config settings                     # what each setting does
miadi-config report                       # what to paste into an issue: versions, sources, check, units (0.2.8)
miadi-config report --url install         # the same, as a link to the issue form, filled in (or music, question)
```

`miadi.env` stays the same file from 0.1.x on. A host that edited it keeps its
edits through the upgrade without a prompt.

### Onboarding a person (0.2.15)

`miadi-config onboard` is the command an agent recommends to a person on a Miadi
host. Run it as yourself at a terminal. It walks what `check` finds in seven
steps, asks before each change, and calls `sudo` only for a step that needs root:

1. this host's paths in `miadi.env` (`MIADI_SRC` and the data directories), each with
   its source, and any of them changed on request (0.2.16). A value your shell sets
   wins over `miadi.env`, and onboard says so when it writes one
2. who this account acts for, after saying what the three names are (0.2.16):
   paste a token made on the app's `/me` page. The token is checked against the
   apps this host names and written to `~/.miadi/person.env`, mode 600, with the
   person id the app answers. A token every app refuses is not written
3. the `miadi-terminal` integrations that are present and not enabled
4. `tide-runtime.service` and `tide-agents-return.timer` when tmux comes back at
   boot, after a dry run of what the timer would bring back now
5. the Claude Code capture plugin, `miadi-session-observability`
6. `miadi-kit update`
7. the tailscale operator, for phone-capture

A step already done prints `ok` and asks nothing, so it can run again. It ends
with `miadi-config check`, and a failing `check` names it.
Ref: jgwill/miadi-orchestration-kit#256.

Termux cannot install Ubuntu packages. There, set `MIADI_ETC` and source
`miadi-config/usr/share/miadi/env.sh` from this checkout.

### Optional Hermes tailnet APIs (0.2.5)

After restoring Hermes's default and `laskmi` profiles and connecting/tagging
Tailscale, run `miadi-hermes-tailnet` as the Hermes account. It uses the existing
`TAILSCALE_API_TOKEN` from `~/.env` to publish and approve Kherix (`:8643`) and
Laskmi (`:8646`), preserving the supported shared gateway and distinct profile
keys. It installs only `apache2-bin` if the loopback proxy needs it; no default
Apache server. Package installation alone publishes nothing.

`miadi-hermes-tailnet --verify --chat-smoke` checks both HTTPS completion
endpoints, bearer-key isolation and streaming. Keys stay in the private Hermes
`.env` files, never this package. The adjacent runbook covers reinstallation,
boot ownership and overrides. Copies track Gaia's `linux_migration/` installer;
run `bash tests/hermes-tailnet-sync.sh` after changing either copy.

### Optional X11 monitor mirror (0.2.7)

On an X11/KDE laptop, run `miadi-mirror-monitor --install-autostart` as the
**desktop user** (needs `x11-xserver-utils` and a systemd user manager). It
installs that user's `mirror-monitor.timer` and KDE autostart; package
installation alone changes no display or home directory. For 5 minutes after
each login (`MIRROR_CHECK_WINDOW`, seconds), every 10 seconds, `--ensure`
checks the layout and only applies a modeset when it is wrong:

- Lid open: both outputs use the external's native resolution at the same
  origin, falling back to the highest common mode. The external refresh is
  capped at 144 Hz (override: `MIRROR_EXTERNAL_MAX_HZ` in a service drop-in).
- Lid closed: the external alone stays at that resolution, as the primary.
- External disconnected: restore the internal panel's native mode when open.
- Late monitor detection, failed modesets and KScreen overrides are retried
  until the window ends. Each check runs `xrandr --query` 5 times and each
  probe holds the X server ~0.27 s, so checking indefinitely made the cursor
  lag (0.2.7). A monitor plugged in or turned on later needs `--apply`.

KDE login refreshes the user manager's actual `DISPLAY`/`XAUTHORITY`; no `:0`
is hardcoded. `systemctl --user status mirror-monitor.timer` checks it,
`journalctl --user -t mirror-monitor` shows changes/errors, and
`miadi-mirror-monitor --uninstall-autostart` removes the automation (for
example, before choosing an extended desktop). `--apply` is a one-time repair.
Copies track Gaia's `linux_migration/66-mirror-monitor.sh`; run
`bash tests/mirror-monitor-sync.sh` after editing either side (jgwill/gaia#71,
jgwill/miadi-orchestration-kit#102).

## miadi-terminal

For a machine that reads chronicle references, not one that serves them. A
click turns `miadi-chronicle:126` into `<front>/api/chronicle/open?uri=…` and the
Miadi server redirects to the room, so nothing is resolved here. A ceremony or
circle reference opens its page the same way: `miadi-circle:<id>`,
`miadi-ceremony:<id>`, or the bare wheel id `circle:1790787727155:2slscw`
(jgwill/Miadi `rispecs/miadi-chronicle-dsl/SPEC.md` §9).

```bash
sudo apt install miadi-terminal
miadi-terminal front https://<your Miadi>   # when MIADI_URL_BASE is not already it
miadi-terminal enable                       # per user; or: enable desktop terminator tmux defaults
miadi-terminal status
```

| integration | a click is | file |
|---|---|---|
| `desktop` | an OSC 8 link or a page link carrying `miadi-chronicle:`, `miadi-ceremony:`, `miadi-circle:`, `miadi-foundation:`, `miadi-notebook:`, `miadi-prototype:`, `miadi-tracing:` (`miadi-trace:`, `miadi-prompt:`) or `rise:` | `/usr/share/applications/miadi-chronicle-open.desktop` |
| `terminator` | Ctrl+click a bare reference | `/usr/share/miadi-terminal/terminator/`, linked into Terminator's plugin directory |
| `tmux` | click, or tap on Termux, a bare reference in a pane | `/usr/share/miadi-terminal/tmux/miadi-chronicle.conf` |
| `defaults` (0.3.0) | the tmux settings every user starts with: `/etc/tmux.conf` reads `/etc/miadi/tmux.conf`; enabling comments out the lines of the user's config that repeat it | `/etc/tmux.conf`, `/etc/miadi/tmux.conf` |
| `restore` (0.2.0, by name only) | tmux starts at boot, restores its sessions, and tide brings the agents back | `/usr/share/miadi-terminal/session-continuity/`, `/usr/lib/systemd/user/tmux-server.service`, `tmux-save.timer` |

The package installs system-wide; its maintainer scripts write nothing into a
home directory. `enable`, run by the user, changes that user's Terminator
`enabled_plugins`, adds one line to their tmux config, and sets the scheme
default in `~/.config/mimeapps.list`. Each config it changes keeps a
`.bak-miadi-terminal` copy of how it was before the first change. The plugin
and wrapper an earlier `inquiry-weave terminal install` left are moved to
`~/.local/share/miadi-terminal/legacy/`; its environment drop-in stays, since
the session may read its values. `status` names each key that drop-in still
sets over `/etc/miadi/miadi.env`, with both values, and says nothing when it
overrides none. The front is `MIADI_CHRONICLE_OPEN_URL`, else `MIADI_URL_BASE`.
A Termux build of the same tree is made by `build.sh` (`termux/README.md`).
Contract: jgwill/Miadi `rispecs/miadi-chronicle-dsl/SPEC-TERMINAL.md` §3.

### tmux settings for every user

Every tmux reads `/etc/tmux.conf` before the user's `~/.tmux.conf`, so a line
a user writes there wins. `miadi-terminal` installs both files as conffiles:

| file | holds | change it |
|---|---|---|
| `/etc/tmux.conf` | one line, `source-file -q /etc/miadi/tmux.conf`, and room for the host's own settings | never in the package: as long as it stays the same, dpkg asks at most once, on a host that already had its own `/etc/tmux.conf` |
| `/etc/miadi/tmux.conf` | the settings mia, jgi and ava each kept on gaia: extended keys, focus events, `tmux-256color` with 24-bit colour, the mouse on, 50,000 lines of history, the wheel scrolling tmux's scrollback | here, with a version bump; an unedited copy is replaced on upgrade, an edited one makes dpkg ask |

`status-left-length` stays with each user (ava 50, mia and jgi 100), and the
plugin lines stay with `enable restore`. `miadi-terminal enable defaults`
comments out each line of the user's config that repeats one of
`/etc/miadi/tmux.conf`, marked `# in /etc/miadi/tmux.conf: `, after a
`.bak-miadi-terminal` copy; `disable defaults` puts them back. A running
server reads the settings with `tmux source-file /etc/tmux.conf`.

## A user on a Miadi host

The steps an administrator runs for one more account (group, linger,
`miadi-terminal enable`, restore, the user units) are in `miadi`'s
`/usr/share/doc/miadi/README`. Creating the accounts `mia`, `ava` and
`tushell` on a new host, each for its own purpose, is
jgwill/miadi-orchestration-kit#79.

### Who you are on this host

A person's acts from a terminal carry one person, and `tan` and `miadi-chronicle`
choose that person by one rule:

1. `MIADI_PERSON_TOKEN`, when the shell has it: who this shell acts for.
2. `MIADI_ACCOUNT_TOKEN`: who this Unix account acts for, kept in
   `~/.miadi/person.env`.

An account approved in the app's `/admin` is bound when it is approved. To bind your
own, run `miadi-config onboard`, which asks for the token, checks it and writes the file.
By hand: make a token on the app's `/me` page and write the file, plain `KEY=VALUE` with no
quotes, mode 600:

```bash
install -d -m 700 ~/.miadi
install -m 600 /dev/null ~/.miadi/person.env
printf 'MIADI_ACCOUNT_PERSON=%s\nMIADI_ACCOUNT_TOKEN=%s\n' '<person id>' '<token>' > ~/.miadi/person.env
```

A person is a `human` node on the chronicle wheel, and `MIADI_ACCOUNT_PERSON` is its id.
The token is kept hashed by the app it was made on (`MIADI_IDENTITY_DIR`), never on the
wheel, so another app refuses it. `check` and `onboard` ask every app this host names,
`MIADI_API_URL` first, and take the first that knows the person (0.2.16).

`env.sh` loads that file in every login shell, and the review loop reads it when the
shell has no token. Log in again, then:

```console
$ miadi-config check
ok       this Unix account acts for Ada, checked at http://127.0.0.1:3335 (MIADI_ACCOUNT_TOKEN)
```

A person and an agent sharing one Unix account stay two people. `person.env` names the
account's own person, the agent, which signs with that token over the API. The person at
the keyboard exports `MIADI_PERSON_TOKEN` in a file their shell reads. Nothing the kit
installs reads `~/.env`: a developer workstation's own shell files may, and a bare host's
do not. On gaia, `mia` holds both, and `miadi-config check` prints one line for each.

With no token, a refused one or no app answering, `tan` still opens and says why its
marks are unsigned, before the TUI opens and again after. A mark made unsigned stays that
way.

A workstation's own shell files and older copies can hide what is installed.
`miadi-config check` (0.2.17) names every command of an installed miadi package that another
copy on `PATH` runs instead of, one line per copy. For an npm copy it gives the release that
runs and the one the package carries, since either can be the newer:

```console
$ miadi-config check
missing  miadi-hooks: npm's @miadi/hooks-core 0.6.2 in /home/ada/.nvm/versions/node/v24.22.2/bin comes before the packaged one on PATH (miadi-chronicle-server carries 0.6.2). Once nothing starts it by that path: npm uninstall -g @miadi/hooks-core
```

Before you remove a copy, look for what starts it by its path: units, hooks, plugins and
scripts. `check` cannot see a shell function or an alias, so `type -a tan` is the check for
`tan`. Ref: jgwill/miadi-orchestration-kit#134, jgwill/miadi-orchestration-kit#284.

## miadi-tide

The terminal half of Miadi's review loop and the tide runtime, as one
`amd64` package. It is built from sources pinned in other repositories and is
neither an npm nor a PyPI release (jgwill/miadi-orchestration-kit#55).

| installed | what it is | client or server |
|---|---|---|
| `/usr/bin/tan <target>` | review the last reply of the agent in a tmux pane, deliver on submit | client |
| `/usr/bin/plannotator-tmux-review` | the loop itself; the script and its pane-write guard sit in `/usr/lib/miadi-tide/` | client |
| `/usr/bin/plannotator-tui` | the annotator, built from `miadisabelle/mia-plannotator-tui` at jgwill/Miadi's `runtime/plannotator-tui` pin | client |
| `/usr/bin/tide` | the tide CLI, from the runtime venv | client |
| `/usr/share/miadi-tide/node/@miadi/{tide,tide-contract}` | the Node client, as `pnpm pack` would publish it, the contract compiled | client |
| `/usr/lib/systemd/user/tide-runtime.service` | `tide daemon --interval 60`, the context daemon the cockpit reads through `$MIADI_HOME/daemon.sock` | server |
| `/usr/lib/systemd/user/tide-store-prune.{service,timer}` | keeps the daemon's snapshot store to 7 days | server |
| `/usr/lib/systemd/user/tide-agents-return.{service,timer}` | every minute, `tide agents return --run`: brings back an agent cut mid-work while tmux kept running, and answers the trust prompt of a session tide relaunched for a directory its own command line adds (jgwill/Miadi#1285) | server |
| `/usr/share/miadi-tide/SOURCE` | the repository and commit each part was built from | |

Since 0.1.11, the review loop, Codex/Pi session resolver and pane guard come
from `jgwill/Miadi/packages/tide/scripts`. The native annotator is built at
Miadi's `runtime/plannotator-tui` gitlink. Build and runtime require no Gaia
`linux_migration` checkout. The same backend serves `/tide` and
`@miadi/chronicle-tui` through `/api/tide/annotate/*`.

Each user's replies and marks live in `$MIADI_TIDE_DIR/reviews/<user>/` and
`$MIADI_TIDE_DIR/annotations/<user>/` (`MIADI_TIDE_DIR` defaults to
`$MIADI_DATA_DIR/tide`), so the host's data backup carries them. `miadi-config`'s
`env.sh` sets `PLANNOTATOR_TMUX_REVIEW_DIR` and `PLANNOTATOR_DATA_DIR` from it in
login shells; a service such as the Miadi app sets the same two in its unit.
`postinst` creates both parents, sticky and writable by every user, since a tmux
pane id names a pane in one user's server only (jgwill/miadi-orchestration-kit#96).

`MIADI_SRC` names the jgwill/Miadi checkout the package is built from, `/a/src/Miadi`
unless it is set. A fresh worktree with nothing installed will do: `prep/miadi-tide.sh`
copies the two Node packages' files into a scratch workspace, compiles
`@miadi/tide-contract` there with the TypeScript the checkout's lockfile pins, and
stops when a file a packed `package.json` names is absent. `test-install.sh` imports
the installed contract (jgwill/miadi-orchestration-kit#283).

The tide runtime (`ironsilk`) runs in its own venv, `/usr/lib/miadi-tide/tide-runtime`,
which `postinst` builds from the wheels in the package with `--no-index`. Its
dependencies are pinned in `prep/miadi-tide.constraints.txt`, and it reads nothing
from system site-packages or a user's conda. It needs a Python 3.11 or newer with
`venv`. That is `python3-venv` on Ubuntu 24.04. On 22.04, add the deadsnakes PPA
first so apt can install `python3.12-venv`:

```bash
sudo add-apt-repository -y ppa:deadsnakes/ppa && sudo apt update
sudo apt install miadi-tide
```

`/etc/profile.d/miadi-tide-line.sh` (conffile) loads `/usr/share/miadi-tide/shell/line.bash` in each
interactive bash inside tmux. That shell then hands tide its unsent line when tide asks, so a draft
comes back word for word after a reboot, whatever the pane's size was (ironsilk 0.9.133, jgwill/Miadi#1319).
A shell started before the install is read from its screen until it starts again. `tide drafts check`
says which drafts were `verified` by their shell. The Termux build does not load it.

The daemon observes one user's tmux, so it is a user unit that each user turns on.
`tide service install --now` enables the packaged units, `tide-runtime.service`,
`tide-store-prune.timer` and `tide-agents-return.timer`; `miadi-terminal enable restore` enables
the daemon and `tide-agents-return.timer` with the tmux units, and `miadi-config check` names an
account that restores tmux without that timer. After a boot a session that a prompt in
`tide schedule list` waits for comes back first, then the agents that were working, and the idle
ones wait `MIADI_TIDE_IDLE_DELAY_SECONDS` (default 300). A session that showed an idle shell shows
the window where its agent came back (ironsilk 0.9.113, jgwill/Miadi#1287). The boot hook
reads `/etc/miadi/miadi.env`, so `sudo miadi-config set` holds it. Per-user settings go in a drop-in under
`~/.config/systemd/user/tide-runtime.service.d/`. tide refuses to run beside a user unit
file of the same name. A new ironsilk reaches the daemon in a new `miadi-tide` (bump, build,
test, publish, `apt-get install --only-upgrade miadi-tide`):

```bash
tide service install --now     # systemctl --user enable --now tide-runtime.service tide-store-prune.timer
```

To check it, as the user who enabled it:

```bash
systemctl --user status tide-runtime.service   # Active: active (running)
tide doctor --require-daemon --strict          # last line: READY package=<ironsilk version>
```

`tide doctor` prints one row per check, then `READY` or `BLOCKED`. With
`--require-daemon`, `daemon_ping` must answer on the daemon socket,
`~/.miadi/navigator/daemon.sock`: the unit sets `MIADI_HOME=%h/.miadi/navigator`,
and a login shell leaves `MIADI_HOME` unset. `--strict` makes `BLOCKED` exit 1.
`user_service` reads `ok packaged /usr/lib/systemd/user/tide-runtime.service`.
`domains_config` reads `warn` until `tide init` and does not block.
`miadi-config check` is a different check: it covers this host's `MIADI_*`
settings and directories, not the runtime.

`build.sh` runs `prep/miadi-tide.sh` to add what git does not keep: the binary
(rustup's cargo), the wheels (`pip`), and the packed Node sources (`pnpm`). It reads
`MIADI_SRC` (default `/a/src/Miadi`), `GAIA_SRC` (`/a/src/gaia`, for the review
script) and `PANE_WRITE_GUARD_SRC`, and caches builds under `MIADI_DEB_CACHE`
(`~/.cache/miadi-deb`).

### Enroll a remote cockpit worker

On the worker, install `miadi-tide` from the Miadi apt repository and run
`tide service install --now` as the account that owns the tmux sessions.
`tide doctor --require-daemon` and `tide operator terminals --format json`
verify the service and its host/user-stamped inventory. Install and configure
OpenSSH according to the host's policy, and verify an authenticated connection
from the factory service account with its known-hosts entry already established.

In the factory's identity administration, add the worker's `{host, user}` to
the existing person's local accounts. For example, HU contributes `jgi@hu`
alongside `jgi@gaia`. Configure `MIADI_TIDE_SSH_ACCOUNTS=jgi@hu` in the factory
server's systemd user unit environment (space- or comma-separated for multiple
workers), then reload the unit and restart the factory. Check the connection
as the factory service account:

```bash
ssh -o BatchMode=yes -o StrictHostKeyChecking=yes jgi@hu 'hostname -s; id -un; tide doctor --require-daemon'
```

The host and user reported over SSH must match the wheel account and the
configuration. The cockpit uses the registered person's existing own,
full-trust and witness relations when listing, reading or steering existing
sessions. A citation such as `miadi-tmux://jgi@hu/work` opens the associated
cockpit account. Remove the account from the allowlist to discontinue access.
The worker only needs Tide, tmux and SSH for this increment.

On Termux, `miadi-tide` and tmux are already packaged. Android can report
`localhost` and an application UID-derived user, so enrollment requires a
stable logical device identity tied to its authenticated endpoint. This part
is tracked in jgwill/medicine-wheel#208. See also jgwill/Miadi#1313 and
jgwill/miadi-orchestration-kit#260.

## miadi-kit

Run as the account whose plugins should move:

```bash
miadi-kit update --check                  # what would move; changes nothing
miadi-kit update                          # update every kit plugin this account has installed
miadi-kit update --harness claude,codex   # only these harnesses
```

Each harness is updated with its own command: `claude plugin update`, `codex plugin add`,
`copilot plugin update`. Gemini extensions added with `link` and Pi packages added from a
path read a kit checkout in place, so that checkout, and the one
`MIADI_ORCHESTRATION_KIT_ROOT` names, is fast-forwarded instead. A checkout with commits
of its own is left as it is, and its line says so. `--check` reads Claude Code's
marketplace from its upstream, because a refresh of a marketplace with `autoUpdate`
moves the plugins itself.
From a kit checkout without the package, `source scripts/miadi-kit-plugins.sh` gives the
same command.

## miadi-feedback

A person trying these packages reports through one of the kit's issue forms
(installation, music, question). `miadi-config report --url <form>` opens it with
their host's facts filled in. On the maintainer's host, `miadi-feedback` reads the
open issues of each channel every 5 minutes and starts one seat per new issue
(jgwill/miadi-orchestration-kit#109):

```bash
sudo apt install miadi-feedback
miadi-feedback enable              # per user, from the shell where agents start
miadi-feedback poll --dry-run      # what the next run would start
miadi-feedback status              # channels, the timer, live seats, the last decisions
miadi-feedback trust <login>       # a tester whose minor reports a seat may fix and ship
miadi-feedback release <o/r#n> "<why>"   # give back an issue a seat should not have taken
```

| file | holds |
|---|---|
| `/etc/miadi/feedback.d/<channel>.conf` | the repository, the form's label, `SINCE` and `EXPIRES`, the seat's team, folder, brief and models (conffile; a user's file of the same name under `~/.config/miadi/feedback.d/` is read after it) |
| `/usr/share/miadi-feedback/briefs/` | what a seat does: `install.md` (installation and music), `question.md` |
| `/usr/lib/systemd/user/miadi-feedback.timer` | every 5 minutes, off until `enable` |
| `~/.local/state/miadi-feedback/decisions.jsonl` | each seat started and each decision |
| `/workspace/wikis/miadi-feedback/dashboard.md` | the page the Factory shows at `/v/workspace/wikis/miadi-feedback/dashboard.md` (admins, `miadi_edit_file`): what needs the maintainer, what is in a seat, what is decided, rewritten every poll (0.1.6, `MIADI_FEEDBACK_DASHBOARD`) |

A seat is a tmux session started with `mct new`, so tide and tmux restore
bring it back after a reboot, and the timer comes back with the user manager
(linger). Its model is the channel model nearest to what Episode 564's worker
chooser (Jev, `claude/miadi-witness/scripts/choose-worker.mjs`) answers. An issue
opened by the maintainers' circle (owner, members, collaborators, the poll's own
account, the logins in `/etc/miadi/feedback.d/circle`) wakes no seat. A tester listed
by `miadi-feedback trust`, or an active person on the Miadi wheel whose profile names
the GitHub handle and whose role or grants carry `feedback_ship` (0.1.5), gets a seat
that may merge and ship a minor fix; any other author gets a seat in plan mode, and the
maintainer approves its plan. Every change a seat makes is a pull request referring to
the issue. A seat merges it itself only for a minor fix from a trusted author; otherwise
it leaves it open and decides `needs-guillaume --pr <url>`, and the maintainer's merge
wakes a ship seat (`briefs/ship.md`) that publishes it and answers the author. The brief says what is minor and what is a maintainer's. Every
seat ends with `miadi-feedback decide`, which sets one label: `feedback:shipped`,
`answered`, `no-change`, `waiting` or `needs-guillaume`. After `EXPIRES` a channel
posts what it handled to its tracking issue and reads nothing more. A new kind of
feedback is one more channel file and brief.

## miadi-perms

Several users' agent sessions write into one capture directory,
`MIADI_SESSIONDATA_ROOT` (`/src/_sessiondata` by default). A file one user
creates there is often not writable by the others. `miadi-perms.timer`, a
system timer enabled at install, runs `miadi-perms` as root at 00:00, 04:00,
08:00, 12:00, 16:00 and 20:00, and at the next boot when a run was missed. It
gives the group read and write on every file there that lacks it, and leaves
the others untouched.

```bash
systemctl list-timers miadi-perms.timer        # when it runs next
sudo miadi-perms                               # run it now; or: sudo miadi-perms <dir>...
journalctl -u miadi-perms.service              # how many entries each run changed
sudo systemctl disable --now miadi-perms.timer # stop it; an upgrade keeps it off
```

It replaces the `sudo chmod -R g+rw /workspace/repos/ /src/_sessiondata` that
jgwill/Miadi's `.github-hooks/push` ran on every push until 2026-10-08: that
walked 3 million files per push, and push bursts started several at once.

## miadi-node, miadi-chronicle-client, miadi-chronicle-server

The chronicle's commands are npm packages from jgwill/Miadi `packages/*`. These
three packages put them on a machine without npm, npx or a Node of its own
(jgwill/miadi-orchestration-kit#77). They split as a client and a server half
around one private runtime:

| package | half | for |
|---|---|---|
| `miadi-node` | runtime | Node.js 24 LTS from nodejs.org, sha256-checked, at `/usr/lib/miadi-node/bin/node`. Nothing on `PATH`, so a system or nvm `node` is left alone |
| `miadi-chronicle-client` | client | any machine an agent or a person works from: reads, relates and writes the chronicle through the Miadi API |
| `miadi-chronicle-server` | server | the host where sessions run and takes are recorded; `miadi` (the host) depends on it and recommends the client |

```bash
sudo apt install miadi-chronicle-client          # a client: brings miadi-node
inquiry-weave --help
systemctl --user enable --now miadi-capture-service   # on a host, per user
```

Each half installs its pinned npm releases (`prep/<half>.packages`) under
`/usr/lib/<half>` with the npm of the same Node it runs on, and gets a
`/usr/bin` wrapper for every command those packages declare. Install scripts
are not run; no package in either list has a native module. `SOURCE` in
`/usr/share/<half>/` lists the pins and the resolved tree. The MCP servers are
pinned at the versions the `miadi-chronicle-episode-kit` plugin runs with
`npx`, so an MCP config can call `/usr/bin/miadi-voice-mcp` instead, with no
npm cache and no network at session start. A user's own npm install, earlier
on `PATH`, still wins, and `miadi-config check` names it.

### miadi-chart-pulse (miadi-chronicle-server 0.1.3)

A seat's chart moves with its commits. A session that sets
`MIADI_CHART_PULSE_STORE` to its chart store file is stopped at the end of a
turn when it committed and the store did not move, once per commit. A session
without the setting is not checked. The `miadi-chronicle-episode-kit` plugin
(0.3.43) wires both hooks, so a seat only sets the variable, in its launch
shell or in the `env` of its `settings.json`.

A Stop block makes the next message the last one, and that is the message `tan`
annotates. So the agent moves the chart and sends its complete reply again. The
hook counts that message's characters and sends back anything under 90% of the
reply, up to three times, then lets the turn end and says so.

To move a pin: change `prep/<half>.packages`, bump the half's `Version:`,
build, test, publish. A Node release is a new `miadi-node` Version
(`24.21.0-1` names `v24.21.0`); the halves accept any 24.x.

## miadi-tools

The commands of the npm packages Miadi publishes, beside the chronicle's own, in `/usr/bin` for
every account (jgwill/miadi-orchestration-kit#399). `prep/miadi-tools.packages` pins them and says
why the others are left out. A package jgwill/Miadi publishes later joins with one line there.

```bash
sudo apt install miadi-tools
miadi-config use-packaged --check   # as yourself: what it would remove, and what it keeps
miadi-config use-packaged
```

An npm copy in an account comes first on `PATH` and hides the packaged command.
`miadi-config use-packaged` (0.2.19) removes those copies under every Node the account has. It keeps
a copy that a systemd unit, a settings file, an MCP configuration or a running process names by its
path, one newer than the package, and one linked to a checkout, and says which. When a package that
stays used a module of a removed one, it is installed again at the release it has. It covers
`miadi-chronicle-client` and `miadi-chronicle-server` too.

## miadi-server

The launcher and per-user unit for the Miadi web app (jgwill/Miadi). The checkout, its
dependencies and its build stay with the checkout, the package starts nothing, and `miadi` does
not depend on it, because most hosts do not serve the app. The launcher reads three host settings
(`MIADI_PROJECT_DIR`, else `MIADI_SRC`, then `MIADI_MODE_FILE` and `MIADI_PORT`) and passes the app
nothing else, so the app's settings stay in the checkout's `.env`. Setup is in
`/usr/share/doc/miadi-server/README`. `tests/miadi-server.sh` covers what it starts and refuses.

`docker/miadi-server/Dockerfile` builds the app in a container from this package and a `git archive` of
the source. Nothing secret stays in the image.

## miadi-film

`miadi-film` installs what a host needs to make a film with a Chronicle episode (Episode 120,
relational film production, jgwill/miadi-orchestration-kit#130). Kdenlive edits and Ardour
designs the sound (decided 2026-11-04): a `.kdenlive` project is MLT XML and an Ardour session is
XML with headless Lua (`ardour6-lua` on 22.04, `ardour8-lua` on 24.04), so an agent can read a project and add markers while the
editor makes every cut.

```bash
sudo apt install miadi-film     # Kdenlive, Ardour, media tools; miadi-music, OBS and frei0r recommended
miadi-film check                # each tool, its version and its package
```

## miadi-twine

`miadi-twine` installs the story format `Miadi Companion` and the command `companion`
(jgwill/miadi-orchestration-kit#257). The source, how to add the format in Twine and how to build a book are in
[`packages/miadi-twine/README.md`](../../miadi-twine/README.md).

```bash
sudo apt install miadi-twine
companion doctor                # what the host has and lacks, and the address to give to Twine
```

The build fetches two files, Tweego and Chapbook, and keeps them only with the digests of
`packages/miadi-twine/companion-toolchain.lock.json`. It runs the package's tests before it packs. The install
test needs the `miadi-node` package beside it.

## miadi-music

Music on a Miadi host, installed beside the platform. The parts are split by
what a host makes, so an album workstation and a host scoring episodes each
install only what they use:

| package | an album | an episode's score |
|---|---|---|
| `miadi-music-render` | yes | yes |
| `miadi-music-measure` | yes | yes |
| `miadi-music-video` | no | yes |

```bash
sudo apt install miadi miadi-music                          # the platform, and music with score video
sudo apt install --no-install-recommends miadi-music        # an album host: render and measure only
miadi-music check                                           # every tool each part needs, and its package
miadi-music python script.py                                # run under the measuring Python
```

`miadi-music-measure` follows `miadi-tide`: its `postinst` builds
`/usr/lib/miadi-music/venv` with `--no-index` from the wheels in
`/usr/share/miadi-music/wheels/cp<NN>/`, and checks that NumPy and SciPy import
together without a warning. A NumPy that pip put in `/usr/local` cannot pair with
the distribution's SciPy there. The pins are in
`prep/miadi-music-measure.constraints.txt`.

The wheels for all three Pythons came to about 175 MB, over the repository's
100 MB limit for a `.deb`. They are three packages instead, about 55 MB each,
built by `prep/miadi-music-wheels.sh`. Each `miadi-music-wheels-cp<NN>` depends on
the `python3` of its version, and `miadi-music-measure` depends on any one of them,
so apt installs only the set the host can use. A wheels package installed,
upgraded or replaced triggers `miadi-music-measure` (`DEBIAN/triggers`), which
rebuilds the venv: after a release upgrade changes `python3`, apt swaps the
wheels package and the venv follows.

`miadi-music` itself carries the watch tools (rsync, ssh, jq, curl, file) and
`/usr/bin/miadi-music`. `MIADI_MUSIC_SOUNDFONT` (else `JAMAI_SOUNDFONT`) and
`MIADI_MUSIC_PYTHON` override its defaults. The `atelier-jerry` plugin
(jgwill/miadi-orchestration-kit#44) tries the venv first for its measurements.

## miadi-deepdiver

A clean amd64 Ubuntu 22.04/24.04 or Debian 12 host with the Sanctuaire source
above can install the actual `miadisabelle/deepdiver` fork in one APT command:

```bash
sudo apt install miadi-deepdiver -y     # or: sudo apt install deepdiver
miadi-deepdiver setup --claude         # desktop user; never sudo
miadi-deepdiver doctor --offline --claude
deepdiver chrome launch               # existing fork lifecycle, 127.0.0.1:9222
# SIGN-IN NEEDED: human signs in once in this persistent user profile.
deepdiver chrome status
miadi-deepdiver doctor --claude
```

`miadi-deepdiver` 0.1.0-2 carries source commit
`91898f367d519f8468943afcec356b839652a58c`, a normalized reproducible fork wheel,
and all locked dependencies for Python 3.10/3.11/3.12, in
`/usr/share/miadi-deepdiver/`. Its upstream Python metadata still says 0.1.1;
it is **not** the obsolete PyPI artifact. `SOURCE.json` records the source and
wheel URLs/hashes. Builds use the committed `prep/miadi-deepdiver.lock.json`,
never a moving branch or another seat's checkout. `postinst` builds only
`/usr/lib/miadi-deepdiver/venv`, offline with `--no-index --require-hashes`.

`miadi-deepdiver-chromium` 1.64.1-1 contains a small installer and manifest,
NOT redistributed browser binaries. At APT configuration the host fetches
Playwright 1.64.1's full Chrome for Testing 156.0.8078.4 (revision 1248),
headless shell and ffmpeg 1013 **directly from upstream**, checking committed
SHA256 before extraction and staging before a swap. First installation needs
network/CA trust; `/var/cache/miadi-deepdiver/browser-archives` permits offline
reinstall. No install-time pip/network Python package resolution occurs.
The upstream browser terms apply; no redistribution of restricted components
is attempted. Raw fork debug captures/source archives are not shipped either.

Ubuntu's `chromium-browser` is a snap transition, unsuitable for clean
container/agent installation. The private browser and Debian runtime deps
handle Ubuntu 24.04's t64 names. The driver/browser work on glibc 2.35+;
no claim for Python 3.13+, arm64, Termux or older Ubuntu. Publish the small
browser-installer `.deb` first, Python runtime second, `deepdiver` alias last
with the established publisher. All stay below its direct-upload cap; the
signed APT index authenticates them. Never overwrite a released version.
First browser configuration downloads about **328 MB** and retains about
**1 GB** of extracted browser files plus cached archives.

If upstream is unavailable, configuration fails closed and may leave these
packages unpacked/half-configured; later APT operations can also report that
failure. Restore network/CA trust (or the verified archive cache), then run
`sudo dpkg --configure -a`. To remove this installation instead, run
`sudo dpkg --remove deepdiver miadi-deepdiver miadi-deepdiver-chromium`.
Profiles/config are retained. The downloader uses standard `https_proxy`/
`http_proxy` environment settings, not an APT-only `apt.conf` proxy; when needed
use `sudo --preserve-env=https_proxy,http_proxy,no_proxy dpkg --configure -a`.

Setup writes config only when absent, mode 600, and preserves all existing
skills/settings. It calls the **existing** marketplace plugin
`miadi-deepdiver@miadi-orchestration-kit` and the fork's
`skills install --agent claude`, without `--force`. An explicitly disabled
plugin stays disabled; the helper reports the intended enable command instead
of overriding personal/project policy. Claude Code installation/authentication
is separate, except that a Claude Code too old to list plugins (2.0.76 has no
`plugin list`) is brought forward with its own `claude install stable`. `setup --claude` and `doctor --claude` end
with what `/deepdive` reaches beyond this CLI: `OK factory` or `FACTORY NEEDS`
with its remedy, then `FACTORY READY` or `FACTORY NOT READY`. Plain notebooks are
never blocked by these. Restart Claude after installing: hooks are loaded at session
start. The kit's canonical `screenwalk-notebook` and plan-before-render gate
are unchanged; the embedded fork manual is read with `deepdiver skills show`.

APT upgrades replace the old package files and private venv. Setup/doctor
also detect legacy PATH launchers so an old manual copy cannot silently shadow
`/usr/bin/deepdiver`. `miadi-deepdiver setup --remove-legacy`, run by the user,
uninstalls only a verified caller-owned venv DeepDiver distribution, preserving
the venv, other dependencies and all config/profile/output data. Unknown,
shared/system and other-manager copies stay blocked with a diagnostic for
their own uninstaller. Run `hash -r; type -a deepdiver` afterwards.

No root browser, postinst sign-in, automatic account choice, maintainer home-directory
writes or external CDP. A desktop/XWayland display is required for manual
sign-in; doctor distinguishes absent/unreachable displays. The standard
Chromium setuid sandbox is retained; hardened hosts that block all sandbox
mechanisms must fix their scoped policy, not use `--no-sandbox`. CDP is not
authenticated against other local users: use only a dedicated profile, and
never expose or tunnel it to untrusted hosts. The APT default profile is
`~/.chrome-deepdiver-apt`, separate from the fork's old `~/.chrome-deepdiver`:
Chrome for Testing and Google Chrome can use different keyring names. No old
profile is opened or migrated automatically, and sign-in compatibility with
old profiles is not claimed. Removal/purge preserves profiles,
credentials, config and Claude settings. An offline headless smoke is not
NotebookLM authorization or end-to-end proof.

```bash
bash build.sh miadi-deepdiver-chromium
bash build.sh miadi-deepdiver
bash build.sh deepdiver
IMAGE=ubuntu:22.04 bash tests/deepdiver.sh
IMAGE=ubuntu:24.04 bash tests/deepdiver.sh
IMAGE=debian:12 bash tests/deepdiver.sh
# With an existing Claude Code executable (never copies sign-in/credentials):
IMAGE=ubuntu:24.04 bash tests/deepdiver-claude.sh
# After publication, from this deb/ directory; disposable container only:
docker run --rm --cap-add=SYS_ADMIN --security-opt apparmor=unconfined \
  --shm-size=1g -v "$PWD/tests:/tests:ro" ubuntu:24.04 \
  bash /tests/deepdiver-apt-smoke.sh
```

The containers grant SYS_ADMIN and an unconfined **container** AppArmor profile
to allow Chromium's sandbox inside Docker. These flags are test-fixture-only;
the production launcher never disables sandboxing. Fixtures test install,
reinstall, a generated prior-version upgrade, remove/purge, private config,
source CLI, embedded skills, sandboxed headless launch and loopback CDP with
no account credentials. Run a separate signed-repository clean install after
publication, and test the real Claude marketplace installation in a disposable
user home. Refresh locks explicitly with `prep/deepdiver-capture-lock.py`
after resolving supported-ABI wheel sets and downloading browser archives in
a scratch directory; inspect every version/hash, bump affected Debian versions,
review/test and publish security updates. Ordinary builds never resolve latest.

Factory home/Wall relative association and permissioned mission interaction
are a **separate** follow-up, jgwill/Miadi#941, not part of this package release.

## miadi-retext

On an amd64 desktop with the APT repository configured, run
`sudo apt install -y miadi-retext`, then launch `retext`. APT replaces the
former `mia-retext` package or the distribution's `retext` during installation.

The [ReText fork](https://github.com/miadisabelle/mia-retext/tree/master/packaging/deb)
owns the source and Debian build. This kit owns APT distribution. For a new release:

1. Build and test the `.deb` in the fork, then upload it with the fork's `packaging/deb/release.sh`.
2. Update `prep/miadi-retext.release` here with the package version and the SHA-256 of the uploaded `.deb` on one line. `bash build.sh miadi-retext` verifies the GitHub asset and stages it in `dist/`. The full kit build stages the same asset.
3. Run `bash retext-release.sh --publish` to publish the signed APT entry. The pool URL redirects to the GitHub asset, which exceeds the Worker's direct-upload limit.
4. Run `sudo apt update` and `sudo apt install -y miadi-retext` on the desktop host. Check `apt-cache policy miadi-retext` and launch `retext`.

Source and distribution are tracked in miadisabelle/mia-retext#1 and
jgwill/miadi-orchestration-kit#251.

## Build, test, install

```bash
bash build.sh                               # -> dist/<package>_<version>_<arch>.deb for each package
bash build.sh miadi-tide                    # one package
bash test-install.sh dist/*_<version>_*.deb     # clean ubuntu:22.04 container
IMAGE=ubuntu:24.04 bash test-install.sh dist/miadi-tide_<version>_amd64.deb
python3 tests/tmux-click.py miadi-terminal/usr/share/miadi-terminal/tmux/miadi-chronicle.conf miadi-terminal/usr/bin/miadi-chronicle-open
bash tests/session-continuity-sync.sh   # restore's copies against jgwill/gaia's installer
bash tests/tmux-server-watch.sh          # a server that ended comes back, one a person stopped stays down
bash tests/hermes-tailnet-sync.sh        # tailnet installer/publisher/proxy tests against Gaia
bash tests/mirror-monitor-sync.sh        # lid/hotplug/reboot mirror tests against Gaia
bash tests/feedback.sh                   # which issue wakes a feedback seat, its trust, model and labels
node --test tests/chart-pulse.mjs        # the commit check, and that its block leaves the complete reply last
node --test tests/use-packaged.test.mjs  # which npm copies an account loses and keeps, on real npm
node --test tests/packed-files.mjs       # a file a packed package.json names and the tarball lacks stops the build
sudo apt install ./dist/*_<version>_all.deb
```

The host-level check is `runtime/miadi-host` in miadisabelle/workspace. It
installs through apt with the published repository beside the kit's build,
covers the upgrade from the published version, and opens a shell in a clean
host (`shell.sh`).

Publishing to `apt.sanctuaireagentique.com` uses this folder's `apt-publish.sh`
(checked by `tests/apt-publish.sh`), which needs the repository's signing key and
`APT_PUBLISH_TOKEN`. It takes one `.deb` per run. Bump `Version:` in each
`DEBIAN/control`, build, and publish the dependencies before `miadi`, so the
index never lists a `miadi` whose dependency is missing:

```bash
publish=./apt-publish.sh   # on gaia as mia, whose account holds the token and the key
bash "$publish" dist/miadi-config_<version>_all.deb
bash "$publish" dist/miadi-perms_<version>_all.deb    # after miadi-config, before the miadi that depends on it
bash "$publish" dist/miadi-node_<version>_amd64.deb   # before the two halves that run on it
bash "$publish" dist/miadi-chronicle-client_<version>_all.deb
bash "$publish" dist/miadi-chronicle-server_<version>_all.deb   # before the miadi that depends on it
bash "$publish" dist/miadi-tools_<version>_all.deb    # after miadi-node, before the miadi that recommends it
bash "$publish" dist/miadi-terminal_<version>_all.deb   # after the miadi-config it depends on, before the miadi that depends on it
bash "$publish" dist/miadi_<version>_all.deb
bash "$publish" dist/miadi-tide_<version>_amd64.deb     # before the miadi that depends on it
bash "$publish" dist/miadi-music-render_<version>_all.deb
for w in dist/miadi-music-wheels-cp3*_<version>_amd64.deb; do bash "$publish" "$w"; done
bash "$publish" dist/miadi-music-measure_<version>_all.deb   # after the wheels it depends on
bash "$publish" dist/miadi-music-video_<version>_all.deb   # after the two it depends on
bash "$publish" dist/miadi-music_<version>_all.deb         # last
bash "$publish" dist/miadi-film_<version>_all.deb         # after the miadi-music it recommends; nothing depends on it
bash "$publish" dist/miadi-twine_<version>_amd64.deb      # after the miadi-node it depends on; nothing depends on it
bash "$publish" dist/miadi-feedback_<version>_all.deb      # after the miadi-config it recommends; nothing depends on it
bash retext-release.sh --publish                          # index the pinned GitHub Release asset
```

The repository publishes `amd64` only, so the Termux builds in `dist/termux/`
go into a flat apt repository on the phone (`termux/README.md`). The Cloudflare
Worker's direct upload limit is 100 MB. The music wheel packages are split by
Python, and `miadi-retext` uses a GitHub Release asset.

The Miadi umbrella packages (`packages/miadi/js`, `packages/miadi/py` in
jgwill/Miadi) can join here later.
