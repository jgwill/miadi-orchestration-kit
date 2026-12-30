# Decision models of the Mia episode companion

The documents below, written to smcraft rispec 85 and byte-identical to the ones drawn in Episode 587 (miadi-chronicle://587), `diagrams/`:

| document | version | what it decides | runs recorded |
|---|---|---|---|
| `companion-next-act.dmdf.json` | 0.2.0 | what the companion does next with a take | 6 on this version |
| `open-question.dmdf.json` | 0.1.0 | who settles an open question | 15 |
| `who-does-the-job.dmdf.json` | 0.2.0 | who does a job: a running session, this seat, a delegate, or the person. `holder_released=yes` says that the session which held the job gave it up, for instance by writing the brief that hands it over; the table then no longer sends the job back to it. The engine reads the author of a brief as its holder (0.9 twice on 2026-12-14, and 0.88 and 0.81 on the two cases written from them in `fixtures/who-does-the-job.cases.json`) | 2 on gaia, 4 on another host |
| `read-gate.dmdf.json` | see the file | read a file, a section of it, or nothing. Its code is in `claude/miadi-witness/` | in `read-gate.jsonl` |
| `../scripts/mail-read-gate.mjs` | 0.1.1 | whether the companion opens a mail, and which part of it it reads. Envelope rules, then the read gate's questions on the envelope and on each part (own text, quoted mail, each attachment) | in `mail-read-gate.jsonl` |
| `keep-posted.dmdf.json` | 0.1.0 | whether the companion seat posts a short note to the person now, while it works on a take, and what the note does (answer a reading at once, say it was heard, tell a step that settled something). Run by `../scripts/keep-posted.mjs`: by the listener on each reading of a take, and at the end of each turn while a take is unanswered. Drawn here, not in Episode 587 `diagrams/` | in `keep-posted.jsonl`, none live yet |
| `doc-upgrade.dmdf.json` | 0.1.0 | whether a document needs an upgrade after a piece of work: `correct` what the work made false, `extend` it with what its readers now need, `upgrade_at_source` when the text is a copy, or `leave` it. The runner counts the work's terms in the document by code first, and a document that names none goes to no engine (`mentions=0`). First run 2026-12-14 on jgwill/llms-txt after jgwill/Miadi#1285 | in `doc-upgrade.jsonl` |
| `when-to-compact.dmdf.json` | 0.2.0 | whether a seat compacts now, writes its state first, finishes its step, or goes on. Run by `../scripts/compact-gate.mjs` at the end of each turn of the companion seat. Its bar `mid_turn_at` (80, uncalibrated) is read by that script inside a turn, with no run | in `when-to-compact.jsonl`, 40 on 2026-12-23 |
| `reply-check.dmdf.json` | 0.5.0 | what the companion looks at again in a reply before it is sent: six questions, one flag each, never a block. Run by `../scripts/jev-check.mjs`. Its words and its version go on from `scripts/jev/questions.json` 0.4.0. On 17 recorded returns asked both ways on 2026-12-23, 96 of 102 flags were the same; the old way asked twice gave 100 of 102. Three of the six are `assumes_relationship`, raised where the old way did not. With the name put back in the questions it was one, so "the person" may raise that flag a little more often | in `reply-check.jsonl`. The 202 returns checked before it are in `mia-return.jsonl` |
| `reply-answers-take.dmdf.json` | 0.5.0 | whether one reply to several takes answers one of them. Run by `../scripts/jev-check.mjs` once for each take when there are two or more | in `reply-answers-take.jsonl` |
| `when-to-open-an-episode.dmdf.json` | 0.2.0 | whether a body of work goes into an episode that holds its purpose, a staged one, a new one with its circle, or none, and how a new one stands to an earlier one (`made_again`, `starts_from`). On the sixteen cases in `fixtures/` it named the recorded branch in 10, so it advises: the rule and the nearest episodes that `mkepisode --nearest` shows are answered by the agent (jgwill/Miadi#1347) | in `when-to-open-an-episode.jsonl` |
| `letter-leaves.dmdf.json` | 0.2.0 | whether a letter to another agent leaves (`send`, `revise`, `hold`) and what explains a lack: the `form` or the `subject`. Run by `../scripts/letter.mjs decide`, after the check by code and one reading. It never stands for the person's yes, which is its last decision, `word` | in `letter-leaves.jsonl`, on trial letters only |
| `commit-follow-up.dmdf.json` | 0.1.2 | what one statement found in a commit of the Medicine Wheel's data needs: nothing (`note_only`), a word from a person (`ask_person`), a place among the directions for later (`direction`), an issue (`issue`), an issue with its specification (`issue_and_spec`), and in which repository. Run by `../scripts/commit-follow-up.mjs`. On the 21 statements of December 2026 outside private circles, 18 were `note_only`, two were `direction` and one was `issue_and_spec`, the same on two runs. The order of its rules was set on that last one (jgwill/miadi-orchestration-kit#415) | in `commit-follow-up.jsonl` |

The plugin's scripts call `reply-check` and `reply-answers-take` (`scripts/jev-check.mjs`), `when-to-compact` (`scripts/compact-gate.mjs`), `companion-next-act` (`scripts/mia-listen.mjs`), `keep-posted` (`scripts/keep-posted.mjs`) `letter-leaves` (`scripts/letter.mjs`) and `commit-follow-up` (`scripts/commit-follow-up.mjs`). The others are not called yet (jgwill/miadi-orchestration-kit#187, jgwill/miadi-orchestration-kit#189).

`when-to-compact` 0.1.1 declares `context_used_pct` a number, and differs from the copy in Episode 587 `diagrams/` by that line and its version. 0.1.0 could not run under `smcx` 0.1.9: the runner passed the value as text and every run stopped at the table's first rule (`"<" takes numbers, and got "80"`). Its bars and questions are unchanged. 0.2.0 adds the bar `mid_turn_at` and changes no question and no table.

## Following up a commit of the wheel's data

`node scripts/commit-follow-up.mjs <commit>...` reads commits of `mw-data` (`--repo`, or `MIADI_MW_DATA_REPO_ROOT`), and leaves on each a git note with ids, routes and addresses, none of the words. It needs `smcx`. It never opens an issue: the agent that runs it does, in its own words, because the wheel is private and the repositories are public.

- `--intention "<what you look for>"` goes to the engine with each statement. `--issues` also asks `issue-decision` about each statement routed to an issue. `--dry` lists the statements and asks nothing.
- Only the words of relations, people, agents, circles, charts without an issue, and turns in a public circle are read. A turn in any other circle, a diary entry and a mark are counted and named by id. `--with-private` reads them on this run, and their lines say `private`.
- Two checks ask no engine: `permissions_given`, what a relation newly allows, and `old_name_left`, a circle that kept the former name of someone renamed.
- An `events:` commit carries ids only. Its records are looked up in the newest store.
- `set <item> <url>` writes the issue's address on the item's line. `show` prints the log with its notes. `push` sends `refs/notes/follow-ups` to origin. Another clone reads them after `git fetch origin refs/notes/follow-ups:refs/notes/follow-ups`.
- `pass` reads the commits of the last 7 days that have no note, as the switch says: `mode off`, `mode collect` (the start) or `mode act`, which adds `--issues`. The switch is kept in the clone (`git config miadi.followUp`), and `MIADI_FOLLOW_UP` stands above it. Nothing schedules a pass.

## Running one

The runner is released in `@miadi/stateloom-cli`, first in 0.1.9 (jgwill/smcraft#39). Use 0.1.11 or later, which names the session in the line it writes:

```bash
smcx --doc decisions/open-question.dmdf.json decide question=@q.txt records=@r.txt work=@w.txt --subject "<words>" --by "<who>"
smcx --doc decisions/open-question.dmdf.json decide --dry question=@q.txt records=@r.txt work=@w.txt   # sends nothing
smcx --doc decisions/open-question.dmdf.json decide --replay <id>                                    # asks no engine
```

A run writes one line to the ledger the document names (`~/.miadi/decisions/<name>.jsonl`) on the host that decided. The MCP tool `run_decision` of `@miadi/stateloom-mcp` 0.6.2 does the same. Since 0.1.11 and 0.6.2 the line names the agent session the decision ran in (`ran_in: {agent, session}`, absent outside a session), and `miadi-session-observability` 0.1.69 puts one `session.decision` line in that session's `_decisions.jsonl` (jgwill/miadi-orchestration-kit#183). `node claude/miadi-session-observability/scripts/session-decisions.mjs list <session>` lists a session's decisions, and `of <decision id>` names the session that ran one.

## Replaying the recorded runs

`node scripts/replay-decisions.mjs` runs every recorded decision of these models again from its stored answers, through the version of the document the run pinned, and names each run whose outcome changed. It asks no engine and writes nothing. `scripts/replay-decisions.test.mjs` does the same on `fixtures/recorded-runs.jsonl` and on the host's own ledgers.

Settled on 2026-12-23: 1,055 of the 1,055 runs in gaia's ledgers give their recorded outcome. The finding of 2026-12-05 (0 of 6 next-act runs and 0 of 15 open-question runs were found by `smcx decide --replay`) was about finding, and never about outcomes. Episode 587's prototype keyed a run `decision_id` and named no `kind`, and the runner looks for `id` and `kind: "decision"`. Its 24 lines (9 and 15) stay as they were written. The command reads those two fields for them, and they replay.
