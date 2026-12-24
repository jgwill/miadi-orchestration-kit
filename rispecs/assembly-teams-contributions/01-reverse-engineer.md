# 01 · Reverse-engineer

Read on 2026-12-08 on eury from `/home/gmusic/salix/repos/assembly-teams`. The public `main` is `a63385b`. The checkout is on the local branch `1-ashe-manifest-foundation` at `6ce5fa3`, five commits after `106a61e` (open as Gerico1007/assembly-teams#2). Its README, `TESTED.md`, the handoff `docs/handoffs/261129-assembly-teams-state.md` and the scripts in `bin/` were read as claims and checked against the code. The kit side was read from `teams/teams.json` and `teams/README.md` at `bcddb9c`, and mct from jgwill/Miadi `packages/chronicle-tui` 0.28.1.

## A. Core creative intent

The person who leads the Assembly (Gerico1007) steers his teams' agents from a phone or a chat instead of a terminal. Each launch opens one seat on one team with that team's agent, and announces it once to the receiving agent (Sugi), who checks the seat and opens a thread to steer it.

## B. Creation flows

| flow | what the person types | what exists after |
|---|---|---|
| Claude seat | `asgo A1 studio "first message"` | tmux session `A1-studio` in the team's folder, `claude --agent jamai` started by `mct new --remote -d`, the first message pasted when the agent is ready, one registry line, one email |
| Codex seat | `asco A1 studio` | a Codex thread titled `A1X-studio` in the local app-server daemon (visible in the ChatGPT app), and a tmux session where `codex resume <thread>` joins the same thread |
| Hermes seat | `ashe A1 studio` (local branch) | a Hermes seat titled `A1H-studio`, the team persona given through `HERMES_EPHEMERAL_SYSTEM_PROMPT`, tmux options `@asgo-tool hermes` and source tag `asgo-hermes:<session>` |
| Draft | `asdraft A1` / `asxdraft A1` | a tmux session of its own with `asgo A1 ` or `asco A1 ` typed and not sent. tide keeps the unsent line across a reboot |
| From a manifest | `assembly-launch <manifest.json>` (local branch) | the seat the manifest describes, started through `asgo`, `asco` or `ashe` |
| Work ends | the seat runs `email-notify --type done …` | one email with a strict JSON body to the receiving agent |

## C. Feature inventory

- **The team table** (`teams/teams.json`, read only through `bin/asgo-teams`). It has mct's fields (`id`, `name`, `level`, `human_lead`, `agent_lead`, `folders`, `name_patterns`) plus `agent` (the agent file to start) and, for A3, `"codex": {"sandbox": "read-only"}`. `teams/README.md` holds each team's own words. `mct list`, `mct A3` and `asgo --help` print them.
- **Agent templates** (`agents/<agent>.md`, `bin/asgo-agents`). Personal values are placeholders filled from `~/.config/assembly/config`. `asgo` installs the rendered file to `~/.claude/agents/` at each launch and refuses with exit 3 when that copy was edited by hand since the last install. `asco` gives the same body to Codex as developer instructions.
- **Session id before launch.** `asgo` takes `MIADI_DRAFT_SESSION_ID` from a draft, or a new UUID when the id already has a transcript, and mct passes it as `claude --session-id`.
- **Registry and bell** (`bin/asgo-notify`). It writes one deduplicated line to `~/.miadi/session-registry.jsonl`, keyed `codex:<thread>`, `hermes:<source>` or `session:<name>`, and sends one email through msmtp. With no recipient or no msmtp, the payload waits in `~/.miadi/asgo-outbox.jsonl`. It always exits 0, so it never stops a launch.
- **Watcher** (`bin/asgo-watch`, systemd user timer, every minute). It finds tmux sessions with the `@miadi-team` option (which mct sets) or a primer in `~/.miadi/primers/`, and registers those missing from the registry with `source: watcher`. The first run seeds the registry without email.
- **Agent-to-agent mail** (`bin/email-notify`, `skills/email-notify/`). The type is `release`, `done` or `alert`. The body is JSON with exactly `type`, `project`, `version`, `summary`, `links` (at most 5, http or https), `session`, `agent`, `host`, `at`, `instruction` (one line, at most 500 characters, `null` when absent). Exit 0 means sent, 1 means kept in `~/.miadi/email-outbox.jsonl` for `--flush-outbox`, and 2 means refused. Each sent payload is appended to `~/.miadi/email-notify.jsonl`.
- **Launch manifest** (`bin/assembly-manifest`, local branch). One JSON file per seat: `session`, `team`, `agent`, `workdir`, `runner` (`claude`, `codex` or `hermes`), `model`, `prompt_template`, `hermes.toolsets`, `hermes.mcp_tools`, `jev.mode`. Any key naming a token, secret, password, API key or credential refuses the manifest. `hermes.mcp_tools` is checked against the whitelist of `bin/asgo-hermes-mcp` (`web_search`, `web_extract`, `skills_list`, `skill_view`). `jev.mode` is only `disabled`. `assembly-launch --plan` prints `"mcp_wired": false`: the MCP config is not passed to Claude or Codex yet.
- **The pin** (`package.json`). `@miadi/chronicle-tui` at exactly `0.28.0`, with the tree in `package-lock.json`. `TESTED.md` dates each tested version and names the session that proved it.
- **Tests** in `tests/` start no session and send no mail.

## D. Aspirational goals

- One place for each fact: the team table, the agent template, the config. Nothing is kept by hand on the host.
- A seat is known before it starts (its id) and announced once it does.
- The schema limits what one agent can ask another.
- The repo can be cloned or forked by a collaborator: no personal value is in git.
- **ASTGO**, designed in Gerico1007's brief of 2026-12-03 (`~/salix/ASHE-ASTGO-BRIEF-261203.md` on eury, outside the repo) and not built: one steering session, a Hermes supervisor, parallel seats with a model chosen per seat, one report back. The same brief keeps the Jev token once, inside Hermes, behind a narrow `jev_decide` tool.

## E. Structural patterns worth preserving

- **Consume, never copy.** assembly-teams calls mct at a pinned version and never patches it. What is specific to the Assembly lives beside it. Ideas useful to every mct user are offered upstream once they have run on eury.
- **Fail-silent announcement.** A notification failure is logged and kept in an outbox. It never stops the launch it announces.
- **Refuse rather than overwrite.** A hand-edited agent copy and a manifest that names a credential are both refused, with the reason.
- **The receiver checks.** Sugi verifies a release (the tag, the served version) before acting on it, does only routine actions within the schema, and takes anything new to the human lead.

## F. Prototype addresses

- **Published:** https://github.com/Gerico1007/assembly-teams (`main`), with Gerico1007/assembly-teams#2 open.
- **Editing:** the checkout on eury, `/home/gmusic/salix/repos/assembly-teams`, branch `1-ashe-manifest-foundation`.
- **Explained:** two walkthrough videos, listed as Miadi reviews in jgwill/Miadi#1133.

## What it stands on, and what stands on it

Stands on: mct (`@miadi/chronicle-tui` 0.28.0), tmux 3.7c, the Codex CLI and its app-server daemon, Hermes Agent, msmtp, tide (drafts), Claude Code (`claude --agent`). Stands on it: Sugi, the receiving agent on the maintainer's host, and every Assembly seat that sends mail.

## What people value in it

Gerico1007 starts a seat with one line, and Sugi is told once, by email, where it is. Sugi pilots each seat in its own thread. A team's agent is changed in one file and every runner picks it up.
