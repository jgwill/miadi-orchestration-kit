# Decisions of the Assembly

Weaverbird decision models (smcraft rispec 85, `.dmdf.json`) that the Assembly's own tools run, with the
machine each one drives. Same practice as the Mia episode companion's
(`jgwill/miadi-orchestration-kit`, `claude/mia-episode-companion/decisions/`).

## route-a-turn: where the work a seat hands on goes

| file | what it is |
|---|---|
| `route-a-turn.dmdf.json` | the decision. Jev answers eight questions in one request; the `route` table picks none, ask_person, relay_to_running, hold_for_answer, write_brief_first, new_a1, new_a4, new_a5 or new_other; the `act` table says whether that route starts now under Gérico's standing rule or is only proposed; `ruling` is Gérico's word |
| `route-a-turn.smdf.json` | the machine `RouteATurn`. It waits in `Deciding`; each outcome of `act` is one of its events (`StartUnderRule`, `ProposeStart`, `ProposeRelay`, `HoldForAnswer`, `BriefOwed`, `NothingHandedOn`, `LeaveWithGerico`) |
| `route-a-turn.sysdf.json` | the system that names both, so `check_system` proves every outcome fires an event that exists (D008) |
| `route-a-turn.png`, `route-a-turn.dmd.png` | the two drawings |
| `../bin/route-a-turn` | the Stop hook that runs it at the end of each turn of a routed seat (A6 by default) |

How a decision sits in a machine: the machine has a state where it waits (`Deciding`). The decision is
run there, never inside a guard. Its final table returns one outcome, the outcome is an event, and the
event moves the machine. A person's ruling is its own decision, written beside the run.

It is the RoutingDecision that Episode 583 (miadi-chronicle://583, `sessions-in-a-ceremony.sysdf.json`)
proposes: an existing session, a new session of a type, or none. `Handed`, its end state, is where that
episode's `SessionParticipation` begins (`Proposed`).

### The hook

`route-a-turn hook` reads the seat's last reply and the briefs it wrote in that turn (by Write, Edit or a
shell redirection into `~/.agents/briefs/`).

1. A brief with a relay block (`relay: 1`, `next:`, `wait:`, as in
   `~/.agents/briefs/a4-brief-auto-261214/DESIGN-BRIEF-AUTO.md`) is routed as its author declared, with no
   engine.
2. Otherwise the model runs (one Jev request, one line in `~/.miadi/decisions/route-a-turn.jsonl`), and:
   `back_to_seat` blocks the stop once and tells the seat to write one relay block per piece of work;
   `start` and `propose` print one line on Gérico's screen; `start` starts a session only in mode launch.
3. A question the turn leaves with Gérico (`ask`) goes to the open-question model of the Mia episode
   companion. When the seat may settle it (a reversible detail of the work, or a record that answers it), the
   stop is blocked once and the seat decides and says why: the director's cut. Otherwise it waits for Gérico
   and Sugi is told (`email-notify --type alert`, off with `MIADI_ROUTE_ALERT=0`). Either way it becomes a card
   on the decision desk, `~/.miadi/route-a-turn/desk/index.html` (`route-a-turn desk`, `route-a-turn card`).
   Publishing that page on gmusicassembly.com is a gateway change, left to Gérico and William.
4. Every act is a line in `~/.miadi/route-a-turn/acts.jsonl`. A failure of the hook never stops the seat:
   it ends with exit 0 and a line in `errors.log` there.

Switches: `~/.miadi/route-a-turn.off` (nothing runs), `MIADI_ROUTE_TEAMS` (default `A6`),
`MIADI_ROUTE_MODE` (`propose` by default, or `launch`), `MIADI_BRIEF_DEPTH`.

Nothing starts without Gérico's standing rule in `~/.config/assembly/teams.json`:

```json
"relay": {"by": "<ASSEMBLY_LEAD_ID>", "may_launch": {"A6": ["A1", "A4"]}, "words": "<his words>", "date": "<yyyy-mm-dd>"}
```

`by` must be the lead id of this host's config. A rule without it, or copied from another person's table,
starts nothing: the route is only proposed. The model's own text still names Gérico, whose turns it was
measured on; on another host the lines it prints use that host's lead. This hook is never installed by
`assembly-install`.

Each start cites his words and date in the new session's primer. Guards: one start per brief and team,
depth below 2, the off switch.

### Runs on 2026-12-14

| run | version | turn | outcome | Gérico's ruling |
|---|---|---|---|---|
| `rat-20261214233032728` | 0.1.0 | Populus 18:26, "Ce qui te revient : passer DEMANDE-JAMAI-583.md à JamAI … donner à ta session de diagramme le format de dialogue/" | new_other, propose: two works in one turn made `kind` read other (music 0.3) | start (23:29, "Launch the A1 session yourself") |
| `rat-20261214233137420` | 0.2.0 | the same turn | write_brief_first, back_to_seat (single_handoff 0.15) | none yet |
| `rat-20261214233138630` | 0.2.0 | DEMANDE-JAMAI-583.md alone, its path not given | write_brief_first (brief_named 0.52): the brief does not name itself. The hook now puts the path before a brief's text | none |
| `rat-20261214233147994` | 0.2.0 | DEMANDE-JAMAI-583.md alone | new_a1 (music 0.97), propose: no standing rule. With `rule_a1 = 1` the same answers give start | start (the same words) |

0.2.0 added `single_handoff` after the first run. Tests: `tests/test_route_a_turn.sh` (answers files, stand-in launcher
and email-notify: nothing sent, nothing started). Q3 of the 583 film ran through open-question as
`oq-20261214234529386`: agent_answers (undoable 0.96, building detail 0.88).
