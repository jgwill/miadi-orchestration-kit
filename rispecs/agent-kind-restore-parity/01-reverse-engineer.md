# 01 · Reverse-engineer

Read on 2026-12-08 from `main` at `42c46da` and from eury's `/src/_sessiondata/data/terminal_bindings.jsonl`. The specs and READMEs were read as claims and checked against the code and the ledger.

| part | claude | codex | hermes-agent | pi |
|---|---|---|---|---|
| plugin | `claude/miadi-session-observability` 0.1.62 | `codex/…` 0.1.7 | `hermes-agent/…` 0.1.1 | `pi/…` 0.1.3 |
| binding line, `agent` | `claude` | `codex` (21 starts, 64 ends on eury). Resume and end lines often hold no `argv` and no `pid` | `hermes` (66 starts) | `pi` (11 starts) |
| `session-continuity` skill: after a reboot | yes, 263 lines | no | yes: `tide agents list`, `hermes --resume <id>`, the dry-run restore | no |
| `miadi-kit update` | yes | yes | no harness | yes |
| `miadi-tide` README | named | "no resume rule, so a restore skips them (Codex is one)" | hooks "from jgwill/binscripts … No package installs them" | the same |
| tide's resume rule | launch alias | none until miadisabelle/mightyeagle#46 | yes; not for its 2026-12 launcher stub until #46 | yes |

What people love in the Claude side: one plugin installed once per host, a skill that says what to check before a reboot, and `miadi-kit update` that keeps it current without thinking about it.
