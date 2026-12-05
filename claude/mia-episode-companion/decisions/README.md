# Decision models of the Mia episode companion

`companion-next-act.dmdf.json` (0.2.0) decides what the companion does next with a take: hold one act, reply only, steer a running session, open a session, or act in the seat. It is written to smcraft rispec 85 and is byte-identical to the document drawn in Episode 587 (miadi-chronicle://587), `diagrams/`, sha256 `7d89f1cf19f6c95d…`. The ledger lines recorded there name this document too.

The plugin's scripts do not call it yet. The runner that executes a `.dmdf.json` (`smcx decide`, MCP tool `run_decision`) is built on jgwill/smcraft branch `feat/85-decision-runner` and not released. Until it is, run the model with the episode's prototype runner:

```bash
R=<episode 587>/companion-next-act-261203/run.mjs
node $R decisions/companion-next-act.dmdf.json --value take=@take.txt --value situation=@situation.md --by "<who>"
node $R decisions/companion-next-act.dmdf.json --replay <decision id>
```

A run writes one line to `~/.miadi/decisions/companion-next-act.jsonl` on the host that decided. The other models and the steps left are in jgwill/miadi-orchestration-kit#187.
