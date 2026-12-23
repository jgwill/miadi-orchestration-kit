# Decision models of the Mia episode companion

The documents below, written to smcraft rispec 85 and byte-identical to the ones drawn in Episode 587 (miadi-chronicle://587), `diagrams/`:

| document | version | what it decides | runs recorded |
|---|---|---|---|
| `companion-next-act.dmdf.json` | 0.2.0 | what the companion does next with a take | 6 on this version |
| `open-question.dmdf.json` | 0.1.0 | who settles an open question | 15 |
| `who-does-the-job.dmdf.json` | 0.1.0 | who does a job: a running session, this seat, a delegate, or the person | dry runs only |
| `read-gate.dmdf.json` | see the file | read a file, a section of it, or nothing. Its code is in `claude/miadi-witness/` | in `read-gate.jsonl` |
| `../scripts/mail-read-gate.mjs` | 0.1.1 | whether the companion opens a mail, and which part of it it reads. Envelope rules, then the read gate's questions on the envelope and on each part (own text, quoted mail, each attachment) | in `mail-read-gate.jsonl` |
| `keep-posted.dmdf.json` | 0.1.0 | whether the companion seat posts a short note to the person now, while it works on a take, and what the note does (answer a reading at once, say it was heard, tell a step that settled something). Run by `../scripts/keep-posted.mjs`: by the listener on each reading of a take, and at the end of each turn while a take is unanswered. Drawn here, not in Episode 587 `diagrams/` | in `keep-posted.jsonl`, none live yet |
| `doc-upgrade.dmdf.json` | 0.1.0 | whether a document needs an upgrade after a piece of work: `correct` what the work made false, `extend` it with what its readers now need, `upgrade_at_source` when the text is a copy, or `leave` it. The runner counts the work's terms in the document by code first, and a document that names none goes to no engine (`mentions=0`). First run 2026-12-14 on jgwill/llms-txt after jgwill/Miadi#1285 | in `doc-upgrade.jsonl` |
| `when-to-compact.dmdf.json` | 0.1.1 | whether a seat compacts now, writes its state first, finishes its step, or goes on. Run by `../scripts/compact-gate.mjs` at the end of each turn of the companion seat | in `when-to-compact.jsonl`, first engine run 2026-12-10 on a test seat |
| `when-to-open-an-episode.dmdf.json` | 0.2.0 | whether a body of work goes into an episode that holds its purpose, a staged one, a new one with its circle, or none, and how a new one stands to an earlier one (`made_again`, `starts_from`). On the sixteen cases in `fixtures/` it named the recorded branch in 10, so it advises: the rule and the nearest episodes that `mkepisode --nearest` shows are answered by the agent (jgwill/Miadi#1347) | in `when-to-open-an-episode.jsonl` |

The plugin's scripts call `when-to-compact` (`scripts/compact-gate.mjs`), `companion-next-act` (`scripts/mia-listen.mjs`) and `keep-posted` (`scripts/keep-posted.mjs`). The others are not called yet (jgwill/miadi-orchestration-kit#187, jgwill/miadi-orchestration-kit#189).

`when-to-compact` 0.1.1 declares `context_used_pct` a number, and differs from the copy in Episode 587 `diagrams/` by that line and its version. 0.1.0 could not run under `smcx` 0.1.9: the runner passed the value as text and every run stopped at the table's first rule (`"<" takes numbers, and got "80"`). Its bars and questions are unchanged.

## Running one

The runner is released in `@miadi/stateloom-cli`, first in 0.1.9 (jgwill/smcraft#39). Use 0.1.11 or later, which names the session in the line it writes:

```bash
smcx --doc decisions/open-question.dmdf.json decide question=@q.txt records=@r.txt work=@w.txt --subject "<words>" --by "<who>"
smcx --doc decisions/open-question.dmdf.json decide --dry question=@q.txt records=@r.txt work=@w.txt   # sends nothing
smcx --doc decisions/open-question.dmdf.json decide --replay <id>                                    # asks no engine
```

A run writes one line to the ledger the document names (`~/.miadi/decisions/<name>.jsonl`) on the host that decided. The MCP tool `run_decision` of `@miadi/stateloom-mcp` 0.6.2 does the same. Since 0.1.11 and 0.6.2 the line names the agent session the decision ran in (`ran_in: {agent, session}`, absent outside a session), and `miadi-session-observability` 0.1.69 puts one `session.decision` line in that session's `_decisions.jsonl` (jgwill/miadi-orchestration-kit#183). `node claude/miadi-session-observability/scripts/session-decisions.mjs list <session>` lists a session's decisions, and `of <decision id>` names the session that ran one.

**Known on 2026-12-05:** the released `--replay` does not find the runs recorded by Episode 587's prototype runner (lines keyed `decision_id`, without `kind: "decision"`): 0 of 6 next-act runs and 0 of 15 open-question runs were found. Replay those with the prototype, `node <episode 587>/companion-next-act-261203/run.mjs <document> --replay <id>`. Runs written by `smcx decide` replay with `smcx`.
