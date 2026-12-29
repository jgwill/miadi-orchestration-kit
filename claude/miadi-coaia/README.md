# miadi-coaia

[coaiajs](https://github.com/jgwill/coaiajs) in a Claude Code session: its MCP server, and a skill for
the Langfuse skills and Topics its CLI manages.

```
/plugin install miadi-coaia --marketplace jgwill/miadi-orchestration-kit
```

Or, from a checkout: `claude --plugin-dir claude/miadi-coaia`. An MCP server starts with the session, so
a session already open has it after `/reload-plugins` or at its next start.

| part | what it does |
|---|---|
| MCP server `coaia` | `coaiajs-mcp`: structural tension charts and their knowledge graph, prompt decomposition, plans, Redis, Langfuse traces, prompts and datasets, and since 0.1.1 eight tools that read Langfuse skills and Topics |
| skill `langfuse-skills-and-topics` | publish, label, pull and read skills in Langfuse, and read Topics, with one domain's keys |

## Which server runs

`bin/coaiajs-mcp.sh` starts the first of these:

1. `COAIAJS_MCP=coaiajs@<version>`, when the environment sets it: that npm release, for a trial.
2. `/usr/bin/coaiajs-mcp`, from the `miadi-tools` package (`sudo apt install miadi-tools`). It needs no
   npm cache, no network and no Node of the account's own.
3. `coaiajs@0.11.0` through `npx`, on a machine without the package.

With neither the package nor `npx` it stops and says what to install.

## Settings

The server reads the environment the session was started in, and the plugin sets none of it.

| variable | used for |
|---|---|
| `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY`, `LANGFUSE_BASE_URL` | the Langfuse tools. For one Miadi domain, start the session with its keys: `llmops env eng -- claude` |
| `COAIAJS_MEMORY_PATH` | the charts' JSONL file. Unset, it is `coaia-memory.jsonl` in the folder the session started in |
| `REDIS_URL` | the Redis tools |

A Miadi host's episode charts live on the medicine wheel (`miadi-chronicle-episode-kit`), not in this
server's file.

## From coaiajs-langfuse

This plugin replaces `coaiajs-langfuse-claude-plugin/` in jgwill/coaiajs. Remove that one before
installing this: both register the same server.

Ref: jgwill/miadi-orchestration-kit#400
