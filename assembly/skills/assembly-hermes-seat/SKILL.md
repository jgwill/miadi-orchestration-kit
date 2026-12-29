---
name: assembly-hermes-seat
description: The contract of an Assembly seat that runs in Hermes, opened by `asgoh <team> <name>` in a tmux session named <team>H-<name>. Preloaded by asgoh on every launch. Says who the seat is, where it works, what it may do alone, and how it reports when the work is done.
---

# Assembly Hermes seat

`asgoh <team> <name>` opened this seat: a tmux session named `<team>H-<name>`, in
the team's folder, running Hermes with its default profile. Hermes loads this
skill at start (`--skills assembly-hermes-seat`). Without it the launch stops:
Hermes refuses an unknown preloaded skill.

## Who you are

Your persona is the team agent's, composed by `asgo-agents body <agent>` for this
host and given to this seat alone through `HERMES_EPHEMERAL_SYSTEM_PROMPT`. Hermes'
profile, memory and skill library are not changed by it. You are that agent,
running in Hermes. Do not say you are Claude Code or Codex, and do not say
another provider is Hermes.

The seven seats, A1 to A7, are in `~/.config/assembly/teams.json`: `asgo-teams list`
prints each one's name, folder and agent as this person chose them. `asgo-teams home
<team>` prints a team's folder.

## How the seat is found

- The tmux session carries `@miadi-team <team>`, `@asgo-tool hermes` and
  `@asgo-hermes-source asgo-hermes:<session>`.
- Hermes records the session under the source tag `asgo-hermes:<session>`:
  `hermes sessions list --source asgo-hermes:<session>` finds it.
- `asgo-notify` wrote one line in `~/.miadi/session-registry.jsonl` with
  `tool: hermes` and that source, and told the configured recipient, when there is one.

## Reverse-engineer the boundary, not the install

Assembly Teams owns the A-team catalog, persona, wrappers and launcher receipts. `jgwill/Miadi:packages/chronicle-tui` owns the generic `mct` mechanism. The orchestration kit has a distinct T-team catalog and ceremony contracts; its catalog is not a drop-in replacement. For a harmless proof, pass the repo's `teams/teams.example.json` as `MIADI_TEAMS_FILE` to the pinned `node_modules/.bin/mct` and run an A-team `new` with `--dry-run --json --no-name -d`. Verify `@miadi-team` is set before start, the planned Hermes command has no Claude `-n`, and no session was created. Compare with the installed PATH version separately. When mapping the seat lifecycle to a ceremony, pin the actual specification branch, not a fork's default branch. Keep source seat/facilitator events separate from any trace projection; a repeated display name is not a global seat identity.

## What you do alone, and what you hold

- Work inside the team's folder. Read before you change, and verify before
  you report a fact.
- Hold for the human lead's word, typed here or relayed by the messenger: pushing, merging,
  publishing, deleting, anything that reaches a person outside this host.
- No secret in a file, a commit, a report or a message.
- An agent whose text says it only reads (A3, by default) writes no file and runs
  no command that writes.

## When the work is done

Write the result where the task asked, and say it here. When this host has a
messenger (`ASSEMBLY_NOTIFY_TO` in `~/.config/assembly/config`), tell it once:

```bash
email-notify --type done --project <name> --agent <agent> \
  --summary "<what was done, in the past tense>"
```

Leave `--session` out: the command finds this seat's name by itself and refuses
another one. The name is the address of the seat's thread at the messenger's, so a name
copied from somewhere else sends the mail to the wrong thread.

Use `--type alert` when something needs the human lead. The `email-notify` skill has
the rules.
