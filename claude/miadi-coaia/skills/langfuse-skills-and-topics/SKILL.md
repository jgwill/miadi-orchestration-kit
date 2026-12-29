---
name: langfuse-skills-and-topics
description: Publish, label, pull and read agent skills kept in Langfuse, and read Langfuse Topics (maps, facets, topics, trace assignments), with coaia fuse skills and coaia fuse topics and one Miadi domain's keys. Use when asked which skills are in Langfuse, to push or promote a skill folder, to compare a skill with its published version, or which topics the traces of Ceremony, Creative or Engineering fall in.
allowed-tools: Bash(llmops env:*), Bash(/usr/bin/coaia fuse:*)
---

# Langfuse skills and Topics

Two doors, one source (coaiajs, jgwill/miadi-orchestration-kit#400):

| door | reads | writes | whose keys |
|---|---|---|---|
| the MCP tools `coaia_fuse_skills_*` and `coaia_fuse_topics_*` (0.11.0) | yes | no | the `LANGFUSE_*` this session was started with: one project, for the whole session |
| the command `/usr/bin/coaia fuse skills` and `fuse topics` | yes | `push` and `label` | the domain you name in each command |

Use the command when the question names a domain, or when you compare two. Before you report what an MCP
tool answered, know which project the session's keys open: an empty list from the wrong one looks the
same as an empty project.

## Name the domain, and the binary

Each Miadi domain is its own Langfuse project, with its own keys. `llmops env` runs one command with
them, so say which domain you read every time you report a result:

```bash
llmops env eng -- /usr/bin/coaia fuse skills list       # ceremony | creative | eng
llmops domains                                          # which are configured here, never the keys
```

Write `/usr/bin/coaia` in full. On some hosts plain `coaia` is coaiapy, the Python tool, which answers
`invalid choice: 'skills'`. Where `/usr/bin/coaia` is absent: `sudo apt install miadi-tools`.

## Skills

A skill is a folder with a root `SKILL.md`. A push sends the whole folder as one numbered version that
never changes. A label (`staging`, `production`) points at one version and moves.

| to | run, after `llmops env <domain> --` |
|---|---|
| see what is published | `/usr/bin/coaia fuse skills list [--search <text>]` |
| read one version's files | `/usr/bin/coaia fuse skills get <name> --label latest [--content]` |
| write a version to disk | `/usr/bin/coaia fuse skills pull <name> --label latest --dir <parent folder>` |
| check a folder, sending nothing | `/usr/bin/coaia fuse skills push <folder> --dry-run` |
| publish a version | `/usr/bin/coaia fuse skills push <folder> --commit-message "<what changed>"` |
| promote a version | `/usr/bin/coaia fuse skills label <name> <version> --labels production` |

- `get` and `pull` serve `production` unless you pass `--label` or `--version`. A 404 can mean only
  that no version carries `production`: ask again with `--label latest`.
- A push writes to a project other people and agents read. Run `--dry-run` first and read the file
  list: every file of the folder goes, so a key or a private note in it would be published.
- An unchanged folder reuses the latest version.
- `label --labels` replaces every label of that version. Pass all of those it keeps.
- `production` is what agents load by default. Move it when the person asked for that skill to go
  live, and otherwise publish with no label or `staging` and say which version it is.
- The repository a skill was written in stays its source. Edit there, then push. A pulled copy is for
  reading and comparing.

## Topics

Read only, and beta at the provider.

| to | run, after `llmops env <domain> --` |
|---|---|
| see the maps | `/usr/bin/coaia fuse topics maps` |
| see the facets | `/usr/bin/coaia fuse topics facets` |
| topics with their trace counts | `/usr/bin/coaia fuse topics list --from <ISO time> --to <ISO time>` |
| which traces a topic holds | `/usr/bin/coaia fuse topics assignments --topic <stable id>` |
| a trace's summary per facet | `/usr/bin/coaia fuse topics summaries --help` |

- No maps means nobody has started one in that project. It does not mean the traces have no topics.
- A map is made in the Langfuse interface by a person, and its model calls are billed. Do not look for
  a way to start one from here: name the domain and the period it should cover, and leave it there.
- Ceremony traces hold what people said in circles. Do not propose a map over them unless their
  circle has agreed.
- A topic is a label a model gave a group of traces. Open two or three of its traces before you
  report what it is about.
