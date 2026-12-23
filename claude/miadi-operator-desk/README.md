# miadi-operator-desk

The operator desk (T7 in `teams/README.md`) as a Claude Code plugin. William asks how a part of the factory works, such as a tool's commands, tmux, which team a session is on, or where a practice lives. The desk answers from the owning team's text, checked against the tool, and keeps the question.

## Install

```bash
claude plugin marketplace add jgwill/miadi-orchestration-kit
claude plugin install miadi-operator-desk@miadi-orchestration-kit
```

## What it holds

| part | what it does |
|---|---|
| skill `operator-desk` | Answers a question from the owning team's text, checks it against the tool and records it. Sends a question the docs or tools could not answer to the team that owns them, and turns a question that comes back into a pointer in the skill. |
| skill `explain-factory-changes` | What is new, changed or installed in the factory's packages and features, for a person on any machine: where to look without a clone, what a feature needs before they can use it, and the answer written from their point of view, technician or person with no technical ability. Keeps both views of its first case. jgwill/miadi-orchestration-kit#275. |
| skill `repository-capabilities` | An inventory of what a repository or one of its packages provides, asked in a person's words. The method is read from the two skills `mw-repomap` ships (`mw-repomap skill show capability-mapping`, `capability-hub`); this skill keeps what is the factory's: signing, the jgwill hub, `miadi-repomap` reading a clone, and the cases met (package folders, a skill inside a package, a CLI's commands, work in progress, consumers elsewhere). Worked cases: jgwill/mia-code#101, jgwill/smcraft. |
| skill `closing-a-cycle` | How a cycle of work closes, for the person and the agent: the explainer, one circle turn per item answered makes sense or does not, and the agents acting on each answer, including starting or resuming sessions. Points to the skills that do each step. Its case is Episode 573 (miadi-chronicle://573). |
| skill `tide-schedule` (kit root `skills/tide-schedule`, linked) | Sends a prompt to an agent seat at a later time with `tide schedule`: after a reboot, or after Claude Code's usage limit resets. Says which account owns the queue, why the text is one line, the margin after a reset, how to read a job, and gives a short map of tide's other doors (`tide agents list`, `recovery`, `return`, `transcript`, `tide drafts`, `tide doctor`). Its first case is jgwill/Miadi#1286. |
| command `/desk-record` | Writes the conversation's questions to the ledger, makes the handoffs, grows the skill, commits and pushes. |
| `desk/ledger.jsonl` | One line per question: William's words, the answer, its sources, the owning team, whether it was a gap, and the handoff. |

The plugin has no hooks and no MCP server.

## Where the ledger is written

The skill writes to the kit checkout at `$MIADI_ORCHESTRATION_KIT_ROOT/claude/miadi-operator-desk/desk/ledger.jsonl`, never to the installed copy, which an update replaces. It stops when `MIADI_ORCHESTRATION_KIT_ROOT` is not set.

## Related

- `teams/README.md`, section T7. `teams/teams.json`, where `^desk-` puts a tmux session named `desk-…` on T7.
- jgwill/miadi-orchestration-kit#71
