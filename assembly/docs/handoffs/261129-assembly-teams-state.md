# assembly-teams on 2026-11-29: what exists, what runs, what is next

Handoff written by the Nyro seat of team A4 (memory and decisions) at the end
of the day the repo was created. It describes the repo as it stands at commit
`ea099a4`, for a collaborator who will clone or fork it, and
for the Deep Diver notebook that explains it.

Sources it rests on: [README.md](../../README.md),
[TESTED.md](../../TESTED.md),
[skills/email-notify/SKILL.md](../../skills/email-notify/SKILL.md).

## The ask

The repo's owner, Gerico1007, asked for one place that holds the two team
launchers of the G.Music Assembly, `asgo` (Claude Code seats) and `asco`
(Codex threads), with their helpers and the single team table, so that the
code is in git, public, free of personal values, and can be cloned or forked
by collaborators. The same day he asked for a second piece: a bridge by which
any agent tells Sugi, by email, that a piece of work is finished.

## Aspects

1. **Two layers.** mct, the command of William's npm package
   `@miadi/chronicle-tui` (source: `packages/chronicle-tui` in jgwill/Miadi),
   starts every Claude seat. This repo consumes it at an exact version and
   never copies or patches it. Everything specific to the Assembly sits in
   this repo, beside mct.
2. **The pin.** `package.json` names `@miadi/chronicle-tui` at `0.28.0`
   exactly, and `package-lock.json` holds the tested tree of 51 packages. An
   upgrade is meant to happen on a branch, after the tests and one live test
   session, and only then be merged.
3. **No personal values in git.** The address that receives notifications and
   the host label live in a local config file, `~/.config/assembly/config`,
   that is never committed. The repo holds `config.example` with a
   placeholder. Comments, help text and docstrings were scrubbed of names and
   absolute host paths, and each push was preceded by a scan of every file and
   of the commit metadata (author: the GitHub noreply address).
4. **The launch bell and the watcher.** `asgo-notify` records each new session
   or thread in `~/.miadi/session-registry.jsonl` and sends one email. It is
   fail-silent, so a notification problem never stops a launch.
   `asgo-watch`, a systemd user timer, registers team sessions started some
   other way.
5. **The agent → agent bridge.** `email-notify` (named `email-notify` until
   the evening of 2026-11-29: Sugi is the agent that receives, not the tool) sends one email whose body is
   strict JSON with ten keys: `type`, `project`, `version`, `summary`,
   `links`, `session`, `agent`, `host`, `at`, `instruction`. Three types
   only: `release`, `done`, `alert`. The schema bounds what an agent can say.
   `instruction` is optional, one line, and is the one field that asks Sugi to
   act. Sugi checks the facts before acting, does only routine actions, and
   takes anything new or consequential to the human lead first.
6. **The skill.** `skills/email-notify/SKILL.md` teaches agents when to
   notify, the command, the schema, examples, and the etiquette: one
   notification per finished piece of work, a short summary, links that prove
   the fact, nothing secret.

## Results

What exists and was tested, with its commit:

| commit | what landed | evidence |
|---|---|---|
| `2faa551` | S1: `shell/asgo.sh` (`asgo`, `asco`), `bin/asco-launch`, `bin/asgo-notify`, `bin/asgo-watch`, the two systemd units, `teams/teams.json`, the pin, `config.example` | each file diffed against the copy running on the host: only scrubbed lines differ. `asgo-notify` sent a test notification reading the config, and kept the payload in its outbox when the config was missing |
| `094ea06` | `bin/sugi-notify` and its tests, since renamed `bin/email-notify` and `tests/test_email_notify.sh` | first real send accepted by the SMTP server (`250`) |
| `0995e9d` | the skill, the `instruction` field | 15 test checks pass without sending. Claude agents see the skill once `Skill` is in their tool list. The Codex app-server lists it as a user skill, enabled |
| `7f6216b` | `TESTED.md` entries | second real send accepted (`250`), with an instruction asking Sugi to confirm receipt |

What runs from the repo on the maintainer's host today: `asgo-notify` and
`email-notify` (linked into `~/.local/bin`), and the skill (linked into
`~/.claude/skills` and `~/.codex/skills`), so a push reaches them at once.

What still runs from outside the repo: the `asgo` and `asco` functions are
still defined in the maintainer's `~/.bashrc`, and `asco-launch`,
`asgo-watch` and the live team table are still the host's own copies. The
team texts are linked: `mct list` on the host already reads
`teams/README.md`. The
repo's `shell/asgo.sh` still calls the `mct` found on `PATH`, not the pinned
one. Switching all of that to the repo is step S4, which waits for the
owner's go-ahead.

Later the same day, commit `ea099a4`:

| step | what landed | evidence |
|---|---|---|
| S2 | one team table. `teams/teams.json` gained each team's `agent`, and `bin/asgo-teams` is its only reader. `asgo`, `asco` and `asgo-watch` ask it instead of keeping their own list | run side by side with the S1 version, stand-ins for mct and mail: the five `mct new` command lines, the `asco` call and the error messages are identical |
| S3 | each team's words in `teams/README.md` | `mct list` shows a summary for each team, `asgo --help` prints the same words |
| S5 | `asgo … --dry-run` no longer registers or mails a session that never started | the S1 version rang the bell on `--dry-run`, this one does not |

Tests in `tests/`, none of which starts a session or sends mail: 9 checks
for the table, 15 for the launchers, 15 for `email-notify`.

Known limits, not fixed yet:

- `teams/teams.json` in the repo writes folders as `~/…`, but mct compares
  folders as absolute paths. The install step will write the expanded copy
  that `asgo-teams render` prints.
- `asgo-notify` and `email-notify` each carry the same small config reader.
- The Codex CLI is not pinned: its installer picks its own release.
- The repo has no LICENSE file yet.

The rest of the plan: S4 install from the repo (the `~/.bashrc` switch),
S6 mct functions not used yet (`--model`, `--prompt-file`, a session id
chosen before the start, Code Mode, a shell alone on a team), S8 deliberate
mct upgrades, S9 upstream proposals to the orchestration kit (a per-team
launch in `teams.json`, `mct --version`, a hook after a real start).

## Intended Use & Continuation

For a collaborator: clone or fork https://github.com/Gerico1007/assembly-teams,
copy `config.example` to `~/.config/assembly/config`, run `npm ci`, and read
the README before sourcing `shell/asgo.sh`. Nothing installs itself yet.

**The Deep Diver path.** Ask the notebook the open inquiries below. Make an
infographic of the two layers (mct consumed at a pinned version, the
Assembly layer beside it) with what already runs from the repo and what still
runs from the host, and an explainer video overview for a collaborator who is
about to clone or fork the repo. Then an Interactive report that names both.

### Open inquiries for the community

1. What does a collaborator need to clone and run `asgo` and `asco` on their own machine, and what in the repo is still tied to the maintainer's host?
2. How does the repo hold mct at a tested version, and how is an upgrade proven before it reaches the seats?
3. What can an agent do with `email-notify`, and what limits what it can ask Sugi to do?
