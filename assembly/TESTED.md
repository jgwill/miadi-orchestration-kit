# Tested versions

The versions `asgo` and `asgox` were last tested on. An upgrade of any of them
adds a dated entry below, with the test session that proved it.

| dependency | version | how it is held |
|---|---|---|
| mct, `@miadi/chronicle-tui` | 0.28.1 | exact in `package.json`, tree in `package-lock.json` |
| Codex CLI and its app-server daemon | codex-cli 0.179.0 | not pinned: the Codex installer selects its release itself |
| Node | v24.15.0 | system |
| Python | 3.13.5 | system |
| tmux | 3.7c | system |
| msmtp | 1.8.24 | system |
| Hermes Agent | v0.14.0 (2026.5.16), in `~/.hermes/hermes-agent` | not pinned: Hermes updates itself |

## 2026-11-29, step S1

- Pinned mct: `node_modules/.bin/mct new A1 pin-probe … --remote -d --dry-run --json` answered `ready`, with the same agent launch as the global mct 0.28.0.
- `asgo-notify` reading the config: with the real config, the test session `asgo-config-test-2611291340` was registered and its email sent through msmtp, outbox empty. With no config (`ASSEMBLY_TEAMS_CONFIG` pointing at a missing file, isolated `HOME`), the payload was registered and queued in the outbox, exit 0.
- `asco-launch --list-threads` answered on codex-cli 0.172.0 (read-only).

## 2026-11-29, sugi-notify

- `tests/test_sugi_notify.sh`: 13 checks pass (three types accepted, unknown type, release without version, non-http link, bad project name, long summary, six links and missing summary refused, no config kept in the outbox, subject and strict keys).
- First real send: `sugi-notify --type done --project assembly-teams --version 094ea06 …`, subject `[notify] done — assembly-teams 094ea06`. msmtp: `smtpstatus=250`, `exitcode=EX_OK`, sender and recipient taken from `~/.msmtprc` and the local config.

## 2026-11-29, the sugi-notify skill and the instruction field

- `tests/test_sugi_notify.sh`: 15 checks pass, two of them new (an instruction accepted, an instruction over 500 characters refused), and the strict keys now end with `instruction`, `null` when absent.
- Skill seen by Claude: an agent with a `tools:` list sees `sugi-notify` only when `Skill` is in that list (headless probe on Claude Haiku, with and without it). The `skills:` field in an agent definition did not make it visible. After adding `Skill`, the real `synth` agent answered YES.
- Skill seen by Codex: the app-server's `skills/list` returns `sugi-notify`, scope `user`, enabled, from the link in `~/.codex/skills`.
- Real send at 14:06:48: `[notify] done — assembly-teams 0995e9d`, with an instruction asking Sugi to confirm receipt. msmtp: `smtpstatus=250`, `exitcode=EX_OK`.

## 2026-11-29, S2, S3 and S5

- S2, one team table: `asgo` and `asco` from `2faa551` and from this commit were run side by side with stand-ins for `mct`, `asco-launch` and `asgo-notify`, nothing started. The five `mct new` command lines, the `asco` call and both error messages are identical. The `asgo` help differs only in the line breaks of the A3 text, same words. `asgo-watch` matches the same team names as before (A1 to A5, either case).
- S5: the `2faa551` version rang the bell for `asgo A2 s-dry --dry-run`. This version does not.
- S3: with `teams/README.md` beside the live table, `mct list` shows a summary for each of the five teams and `mct A3` prints its section.
- `tests/test_teams.sh` (9 checks, including the pinned mct reading a summary for each team), `tests/test_asgo.sh` (15), `tests/test_sugi_notify.sh` (15): all pass.

## 2026-11-29 evening, sugi-notify renamed email-notify

Gerico1007: Sugi is the name of the agent that receives, not of the tool. `bin/sugi-notify` is now `bin/email-notify`, `skills/sugi-notify/` is `skills/email-notify/`, `tests/test_sugi_notify.sh` is `tests/test_email_notify.sh`. The payload, the subject and the config are unchanged. The ledger, outbox and log in `~/.miadi/` are named `email-notify.jsonl`, `email-outbox.jsonl` and `email-notify.log`. The entries above keep the old name, as it was then. `tests/test_email_notify.sh`: 15 checks pass.

## 2026-11-29 evening, the team agents in the repo, and their persona for Codex

- `agents/{jamai,salix,aureon,nyro,synth}.md` are templates of the live `~/.claude/agents/` files. The personal values became placeholders filled from the local config: the lead's name (11 places), the owner's name (1), the voice ids (2), the home path (1), the studio path (3), and a server token in the A3 agent's header. `bin/asgo-agents check`: all five render back to the live files byte for byte.
- `tests/test_agents.sh`: 13 checks pass (each template renders with made-up values and keeps no placeholder, each body has no header, no config refuses, no template holds a token, a home path or an address).
- Codex: `asco A3 persona-test-2611292142` from this repo's `shell/asgo.sh` created thread `01a22a55-0bca-78d0-a3f6-bdaab7fa1fc9`. Its record holds the A3 persona and the sandbox `read-only`, and its answer began "Je suis 🌿 Aureon". `tests/test_asgo.sh`: 17 checks pass.

## 2026-11-29 night, one place for the agents

- `bin/asgo-agents install <agent>` writes the rendered agent to `~/.claude/agents/<agent>.md` (mode 600), and `asgo` runs it at each launch. A copy edited by hand since the last install stops it (exit 3) and stays as it is. `tests/test_agents.sh`: 17 checks, `tests/test_asgo.sh`: 23, both in a throwaway home.
- On the maintainer's host: install of the five agents left every live file byte for byte as it was (same sha256), and recorded the baseline in `~/.local/state/assembly-teams/agents/`.

## 2026-11-29 night, asdraft, asxdraft and the session id at launch

- `tests/test_asgo.sh` (32 checks, stand-ins, a throwaway home): `asgo` gives mct a new session id and the bell the same one, keeps a draft's id, replaces an id already used, and `asgo-notify` writes `claude_session_id` in the registry. `asdraft -d` and `asxdraft -d` create their session, type the line and put the cursor before the minute, and stay detached.
- On the maintainer's host, with tmux: `asdraft -d` and `asxdraft -d` created `asdraft-2611292211` (with its `MIADI_DRAFT_SESSION_ID`) and `asxdraft-2611292211` (none), typed `asgo A-2611292211` and `asco A-2611292211` with the cursor right after `A`, and `tide drafts list` shows both lines as parked.
- `asdraft A1` / `asxdraft A3` take the team: `asgo A1 A1-` and `asco A3 ` typed, an unknown team refused (exit 2). `tests/test_asgo.sh`: 35 checks. On the host, `asdraft A1 -d` created `asdraft-A1-2611292220` with `asgo A1 A1--2611292220` typed and the cursor right after `A1-` (column 33).
- `asco` opens a tmux session named after the thread, on its team, running `codex resume <thread>`. `tests/test_asgo.sh`: 37 checks. On the host: `asco A5 tmux-test-2611292230 …` created thread `01a22a81-617c-79c1-96f9-82a4537e74d8` (agent synth) and tmux session `A5X-tmux-test-2611292230`, `@miadi-team` A5, pane running `codex` in the team folder. That `codex` process is connected by a unix socket to the shared Codex daemon (`/tmp/codex-daemon-1000/…`), so it shows the thread the ChatGPT app shows. Codex stopped first on its own question "Hooks need review: 12 hooks are new or changed", left for the person to answer.
- Names carry their team once: `asgo A1 studio` and `asgo A1 A1-studio` both start `A1-studio`, `asco A1 studio`, `asco A1 A1-studio` and `asco A1 A1X-studio` all title `A1X-studio`, `asdraft A1` types `asgo A1 `. `tests/test_asgo.sh`: 40 checks. On the host, `asgo A1 studio --dry-run` and `asgo A1 A1-studio --dry-run` through the real mct both plan `tmux new-session -d -s A1-studio`, and the registry stayed at 101 lines.

## 2026-12-04, ASHE, the launch manifest and the install step

By ♠️ Nyro (session `A4-chimera-queue-incident-261204`) on eury. The base of ASHE (`ashe`, the Hermes payload in `asgo-notify`, the Hermes marker in `asgo-watch`, `tests/test_ashe.sh`, `tests/test_manifest.sh`) was written on 2026-12-03 by the session `A2-hermes-asgo-lab-2612031405` and left uncommitted.

- Suites: `test_teams.sh` 9, `test_asgo.sh` 40, `test_agents.sh` 17, `test_email_notify.sh` 15, `test_ashe.sh` 13, `test_manifest.sh` 7, `test_install.sh` 8 checks, none failing. Before: `test_ashe.sh` failed its toolsets check (`printf %q` wrote `terminal\,file`), and `test_manifest.sh` failed 4 of 5 because `bin/assembly-manifest`, `bin/assembly-launch` and `bin/asgo-hermes-mcp` did not exist.
- The seat skill: Hermes refuses an unknown preloaded skill (`ValueError: Unknown skill(s)`, `cli.py`), and `assembly-hermes-seat` existed nowhere. Now in `skills/`, copied by `assembly-install`. Hermes' own `build_preloaded_skills_prompt` answered `loaded: ['assembly-hermes-seat'] missing: []`. A symlinked copy loaded too, with a warning that its real path is outside `~/.hermes/skills`, hence the copy.
- A live seat: `ashe A4 nyro-probe` (bell stubbed) opened `A4H-nyro-probe` in `~/.agents/briefs` with `@miadi-team A4`, `@asgo-tool hermes`, `@asgo-hermes-source asgo-hermes:A4H-nyro-probe`. Hermes reached its prompt with `Activated skills: assembly-hermes-seat`, the Nyro persona whole in `HERMES_EPHEMERAL_SYSTEM_PROMPT` (apostrophes kept). No message was sent to the model. The session was then closed.
- The MCP bridge: `asgo-hermes-mcp --tools web_search,skills_list` answered `initialize` and listed `skills_list` alone. Hermes skips `web_search` and `web_extract` on this host: no web backend (Firecrawl) is configured. `skill_view` and `skills_list` register.
- `assembly-install` on eury: the table written from `asgo-teams render` (old one kept as `teams.json.bak-2612041223`), `asgo-watch` and `asco-launch` in `~/.local/bin` replaced by links (the copies of 2026-11-28 kept as `.bak-2612041223`), `assembly-manifest`, `assembly-launch`, `asgo-hermes-mcp` linked, the seat skill copied. `asgo-agents check`: same for the five. A second run changed nothing.

## 2026-12-19, the npm package asgo 0.1.0, before its publication

By 🌳 Salix (session `A2-asgo-execution-d6d9-261219`) on eury. The tarball was packed from this repo, installed in a folder of its own with `npm install --ignore-scripts`, and its three commands opened one real session each. Claude Code 2.1.353, codex-cli 0.179.0, Hermes Agent v0.14.0, mct 0.28.1 from the package.

- `asgo A2 essai-paquet-asgo-261219 "…"` opened `A2-essai-paquet-asgo-261219`, agent salix, with its first message pasted. `asgox` opened the thread and the tmux session `A2X-essai-paquet-asgo-261219`. `asgoh` opened the seat `A2H-essai-paquet-asgo-261219` with the `assembly-hermes-seat` skill. Exit 0 for the three.
- The registry gained three lines, `source` `asgo`, `asgox` and `asgoh`. The three birth mails left (`email sent`), outbox empty.
- Each seat ran `email-notify … --dry-run` without `--session`, and each answered its own name (D11 on the three engines). `asgoh` takes no first message, so the request was typed in its session.
- The three agents were then exited and their tmux sessions closed.
- Suites: 10 files, 199 checks, none failing, and 12 of 12 for `questions-reponses`.
- `asgo … --dry-run` still writes the rendered agent to `~/.claude/agents/`. A dry run from another copy of this repo therefore changes the installed agent until the next launch from the first copy.
- On a home that never had ASGO, the commands stop (exit 2) and name `bin/assembly-install`, which the package holds without exposing it as a command: `node_modules/asgo/bin/assembly-install`. It then seeds the table, and the values of `config.example` are still to be filled in.

## 2026-12-19, the package asgo 0.1.0 again, with F1 and F2 corrected

By 🌳 Salix (session `A2-asgo-corriger-publier-261219`) on eury, from `c5051e2`. Same engine versions as the entry above. The two last points of that entry are what changed.

- F1: `asgo … --dry-run` writes nothing. In a home set up for it, the checksums of every file were the same before and after. It says on stderr which agent file a launch would write, and a hand edit still stops it (exit 3).
- F2: `npm install -g` of the tarball gives four commands, `assembly-install` with the three launchers. In a home that never had ASGO, `asgo` stopped (exit 2) and named the command and its full path, `assembly-install` seeded the table and said where the config template is, and once that was copied and the team's folder existed `asgo A2 x --dry-run` printed its plan (exit 0).
- One real session per engine, `A2-`, `A2X-` and `A2H-essai-paquet-corrige-261219`: opened (exit 0), in the registry, birth mail sent. Each ran `email-notify … --dry-run` without `--session` and answered its own name. Hermes did so on the second try: the first request had a stray `.` after the command, which it passed as an argument (exit 2).
- The three were exited and their tmux sessions closed. The six files in `~/.claude/agents/` kept their checksums.
- Suites: 10 files, 206 checks, none failing.
- Known, not corrected: `asgox` has no `--dry-run`. It takes the word as the first message and opens a real thread.

## 2026-12-19, the package is named @gmusicassembly/asgo

npm refused the name `asgo` at publication (403, too similar to `asap`, `astro`, `args` and others), so the package carries the Assembly's scope, chosen by Gerico1007. Only the name, the README's install line and this entry changed since the real sessions above: the commands stay `asgo`, `asgox`, `asgoh` and `assembly-install`.

## 2026-12-28, the A7 studio in the kit

By ♠️ Nyro (session `A4-ouvrir-pr-a7-261228`) on eury, on the kit's copy with A7 imported from `bd9b1fc`. mct 0.28.1 from `npm ci`, Python 3.13.5, tmux 3.7c, `ASSEMBLY_TEAMS_TABLE` on `teams/teams.example.json`.

- Eleven suites, 286 checks, none failing: `test_agents.sh` 21, `test_asgoh.sh` 17, `test_asgo.sh` 55, `test_asgo_trace.sh` 14, `test_email_notify.sh` 52, `test_install.sh` 17, `test_manifest.sh` 7, `test_route_a_turn.sh` 13, `test_studio.sh` 73, `test_teams.sh` 11 ("pinned mct reads a summary for 7 teams"), `test_watch.sh` 6. The questions-and-answers suite: 12 tests, OK.
- Nothing opened and nothing rang: 210 tmux sessions, 671 bell-log lines and 332 registry lines before the run and 65 seconds after it.
- `test_studio.sh` runs each `asgo-studio` command by its French and its English name and compares output, calls and files. Its five checks on the lead's and the host's names fail on the program as imported.

## 2026-12-29, the portable core

By ♠️ Nyro (session `A4-portable-assembly-261229`) on eury, on the kit's copy, from `3ba3bb11`. mct 0.28.1 from `npm ci`, Python 3.13.5, tmux 3.7c, `ASSEMBLY_TEAMS_TABLE` on `teams/teams.example.json`. Every session below is a stand-in for Claude on a tmux server of its own: no real agent ran.

- Fourteen suites, 369 checks, none failing. Three are new: `test_portable.sh` 25, `test_profiles.sh` 28, `test_init.sh` 24. The questions-and-answers suite: 12 tests, OK. Before the work, at `3ba3bb11`: eleven suites, 286.
- An empty home, a `PATH` without `tide`, `jamai-*`, Node or any of the Assembly's programs: `assembly-install --dry-run` wrote no file, one command with no question made the seven seats ready, `asgo A1` to `asgo A7` opened each agent in its folder and pasted its first message, A7 opened its four seats, A3 ran in text, A6 worked in the folder the person chose, and a second install changed no file.
- The tarball of `npm pack`, installed in an empty folder: the seven `--dry-run` exit 0. The Debian tree, built from that tarball with the kit's own `prep/miadi-chronicle-npm.sh`, read-only, with `miadi-node`'s Node 24.21.0 and no other Node on `PATH`: the same, `asgox` and `asgoh` too, and `/usr/bin/assembly-init` appears with no change to the packaging. The two trees are the same bytes as the source.
- `npm install -g ./assembly`, as documented until today, links the folder and installs no `mct`: a new host could not launch. With `--install-links` it does. The guides say so now.
- On a host without Miadi's session hooks, `mct` waited 90 s for a binding line before each first message. `asgo` and `asgo-studio` now give it 5 s there, then its own check of a still screen.
- Not run: a real Claude Code, Codex, Hermes, Antigravity or Gemini session on the new texts, and anything on gaia.
