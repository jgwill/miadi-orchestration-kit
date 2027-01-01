# Optional integrations

One file per tool an agent may use when this computer has it. No file here is needed for a seat to
open: `asgo-agents` adds the ones that are ready, and tells the agent what the others lack.

```
---
label: what it is, for a person
agents: the core agents it is for, or *
requires: what must be there (below), separated by commas
without: one sentence, what the agent does without it
tools: the tools it adds to the agent's list
mcpServers:
  - <the YAML block Claude Code reads>
---
The text the agent reads when it is ready.
```

| in `requires` | met when |
|---|---|
| `KEY` | the config has a usable value for it |
| `yes:KEY` | the value says yes |
| `file:KEY` | the value names a file that exists |
| `glob:PATTERN` | a file matches |
| `command:NAME` | the command is on `PATH` |

`asgo-agents integrations` prints the state of each one, never a value. `assembly-install --configure`
asks for what is missing. A token is typed at its hidden prompt or in the config file, never on a
command line and never in a conversation with an agent.

| file | seats | what it takes |
|---|---|---|
| `emotion-render.md` | A3 | an Emotion Render server's address and token, and the voices you allow |
| `jamai-core.md` | A1 and the A7 seats | the path of jamai-core's `jamai-mcp` |
| `suno.md` | A1 and the A7 seats | `ASSEMBLY_SUNO=yes`, and a Suno account Claude Code asks you to connect |
| `miadi-film.md` | A6 | the `miadi-film` plugin of this kit |
| `miadi-film-workspace.md` | A6 | a version of that plugin with `film.py`, not merged on 2026-12-29 (jgwill/miadi-orchestration-kit#255) |
| `email-notify.md` | all | an address that receives the emails, and msmtp |
