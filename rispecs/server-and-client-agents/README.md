# Server agents and client agents, and a chronicle plugin for each

A RISE plan for Episode 594 (miadi-chronicle://594), the factory's coordination circle. Its Root Circle is miadi-circle://circle:1796934650271:0r118e and its working directory is named by the ceremony miadi-ceremony://102cc0f1-d313-461e-878f-ca67ee592513.

Asked by Guillaume in three takes recorded in Episode 587 (miadi-chronicle://587): 261210215324, 261210220649 and 261210221322. Mia's brief (`261210-mia-brief-agent-kinds-plan.md`) carries the first two, and her addendum (`261210-mia-addendum-agent-kinds-plan.md`) the third. Both are in Episode 594's working directory, beside Iggy's answer. Written on 2026-12-10 and 11 by the lane `t8-agent-kinds-plan-2612102223` on gaia (Claude Opus 5.5), launched from the prompt miadi-tracing://eng/prompt/miadiRun-2612102223-t8-agent-kinds-plan-2612102223-agent-kinds-plan@1 and traced in miadi-tracing://eng/trace/2c364b7894d666498bdb3911c8537375. Reviewed by Mia, Episode 587's companion seat.

**Status, 2026-12-23:** the plan is built (01 to 08, the milestone of 2026-12-14 below), and continued by 09 and 10: which tool does each act, and how a session starts (jgwill/Miadi#1267). `07-export-order-of-work.md` keeps the order the plan was built in.

**To do an act on the factory,** read the table in the skill [`factory-acts`](../../skills/factory-acts/SKILL.md). **To see the drawings,** open [`server-and-client-agents.sysdf.json`](./server-and-client-agents.sysdf.json) in the stateloom designer (skill `system-open`).

**The name.** "Agent kind" already names the harness in [`agent-kind-restore-parity/`](../agent-kind-restore-parity/) (Claude Code, Codex, hermes-agent, pi). This packet's axis is where an agent runs and how it reaches the factory, so it uses Guillaume's words, server agent and client agent, and the folder is named after them.

## Desired outcome

1. An agent's kind is read from one fact the factory already holds. An agent person with an account on a host (`local_accounts`) is a server agent. An agent person with none is a client agent. The factory's pages, its API, the connector and the wheel say it the same way.
2. The kit holds two chronicle plugins. The server plugin is today's `claude/miadi-chronicle-episode-kit`, and it takes the server agent's skills out of `/etc/claude-code/skills`. The client plugin, `claude/miadi-chronicle-client`, carries the factory connector and nothing that reads or writes a host's disk.
3. `/etc/claude-code/CLAUDE.md` holds the host's law for every agent and harness, about a third lighter, and points to the server plugin for the rest.
4. Each host's inventory on the medicine wheel matches what runs there, and the server agent of that host keeps it so.
5. A server agent builds a Codex mission brief with Jev and the scout form of Episode 589 (miadi-chronicle://589), and the Codex seat does the work and reports on the mission's trace.

## Where the addendum's three points are answered

| the addendum asks | answered in |
|---|---|
| two chronicle plugins in the kit, one for a server agent and one for a client agent, with Episode 594 holding the whole record | 04 (D11 to D15). Episode 594 holds this packet as a RISE specification once it is merged (07, the morning's step 2) |
| Codex used with Jev and the decision models, so a server agent prepares other agents' sessions economically, and a mission delegated to a Codex seat tomorrow morning | 06 (D20 to D22), with the client plugin as the first mission |
| a clean `/etc/claude-code`: a lighter `CLAUDE.md`, and the server agent's skills moved into the kit's server plugin | 04 (D12, D16), and P3 and P4 in 07 |

## Files, in reading order

| file | phase | holds |
|---|---|---|
| `01-reverse-engineer.md` | R | what was measured on 2026-12-10: the factory's agent persons, the wheel's kinship and infrastructure records, the two plugins, `/etc/claude-code`, Codex on gaia |
| `inventory-261210.md` | R | the host inventory measured against the wheel, gaia and eury, with the commands to repeat it |
| `02-intent.md` | I | desired outcome, current reality, the tension, boundaries, who is touched |
| `03-specify-agent-kinds.md` | S | the rule that places an agent in a kind, what each kind holds, its permissions and its records on the wheel, Nyro and Sugi |
| `04-specify-chronicle-plugins.md` | S | the server plugin, the client plugin, which skills leave `/etc/claude-code` and what its `CLAUDE.md` keeps |
| `05-specify-host-inventory.md` | S | who keeps each host's inventory on the wheel, how, and the first pass |
| `06-specify-codex-mission-brief.md` | S | how a server agent builds and checks a mission brief for a Codex seat |
| `07-export-order-of-work.md` | E | the issues and pull requests for the coming days, in order, with owners and what each waits on |
| `08-source-ledger.md` | | each claim with its source and confidence |
| `raw-requests-261223.md` | R | two weeks of acts done by a raw request, the tool each had or lacked, and why it was not used |
| `09-specify-each-act-has-a-door.md` | S | the rule, the drawings, and the file behind each box, held by a check |
| `10-specify-how-a-session-starts.md` | S | the six ways to start a session, what each loads, and a proposal of which to keep |
| five drawings and their system | S | `agents-and-doors`, `episode-and-its-records` (entities), `new-machine-to-first-act`, `how-a-session-starts`, `episode-from-mint-to-audience` (scenarios), `server-and-client-agents` (the system) |
| `what-a-server-agent-does-261222.md` | R | two weeks of real acts, the skill or server each needs, what each account has, the start context before and after, and the client kit's test |

## The milestone of 2026-12-14, read again on 2026-12-23

Episode 594 (miadi-chronicle://594) holds it: `milestone-261214-server-and-client-agents.md`.

| its point | today |
|---|---|
| An agent's kind comes from its accounts on a host | done, and unchanged |
| Two chronicle plugins, server and client | done. The server plugin has since gained `miadi-run`, `tide-schedule`, `host-inventory` and `factory-acts`, and is at 0.3.92 |
| A lighter `/etc/claude-code/CLAUDE.md` | done, and unchanged: 25,359 bytes |
| No duplicate skill and no dead link on gaia | changed: two dead links in `~/.claude/skills` of the account `jgi`. Nothing checks this by itself |
| Two steps done by Codex seats | done |
| Open: the doors a client agent lacks (jgwill/Miadi#1267) | three of four are live since 2026-12-23. Adding a file to a ceremony's folder is not built |
| Open: who keeps each host's inventory (jgwill/medicine-wheel#118) | changed: the pass is the skill `host-inventory` (jgwill/miadi-orchestration-kit#237). The adapter of jgwill/medicine-wheel#118 is still open |
| Open: Iggy's role, the record corrections, Nyro's and Sugi's definitions (jgwill/Miadi#1265) | open. The issue has not changed since 2026-12-11 |
| Open: four places in jgwill/Miadi that name the removed skill paths | done: none is left in its instruction files, its skills or its code |

## Acceptance

1. Every agent person the factory holds is placed in one kind by the rule in 03, and each case the rule does not place by itself is named with its resolution.
2. Another agent can build the client plugin's first version from 04 alone.
3. The inventory in `inventory-261210.md` can be measured again with the commands it gives, and 05 names who keeps each host.
4. 07 names, for each issue and pull request, its repository, its owner and what it waits on.
5. Every claim in 01 has a source in 08.

## Related

- jgwill/Miadi#1264: several universes, Jerry's episode system, and the two kinds of agents.
- jgwill/Miadi#1233: an agent's participation capacity, personal service or factory mandate. 03 keeps that axis apart from this one.
- jgwill/Miadi#1238: an agent seated through its person.
- jgwill/Miadi#1090: the interlocutrice agent type.
- jgwill/Miadi#1098: which host each factory agent runs on, gaia and the eury fork.
- jgwill/Miadi#1091: the connector's tool map.
- jgwill/Miadi#1173: session reach on other hosts (M7).
- jgwill/medicine-wheel#118: the service-manager adapter that reads observed state.
- Iggy's answer, mail 396: `261210-iggy-types-d-agents.md` in Episode 594's working directory.
