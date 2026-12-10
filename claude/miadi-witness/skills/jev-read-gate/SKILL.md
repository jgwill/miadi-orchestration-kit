---
name: jev-read-gate
description: >
  Before reading a file for a mission, send the mission and the file to Jev and read only what
  it admits. One call per candidate file, in parallel, a third of a second each; the file is
  Jev's state and never the seat's context until the verdict says read. Verdicts: read whole,
  skim the heading Jev picked, skip unread. Every decision lands in a ledger with its bar written
  beside the number, and a read made against a verdict is recorded as a ruling. Use when a
  mission names more files than the seat should open (a survey of a week's episodes, a staging
  folder, an inquiry shelf, the PDE's files_needed list), when "which of these should I read"
  is the question, when a person says the context is being cluttered, and at the start of every
  mission in Jerry's circle (context building, Episode 564), with the cost receipt from
  scripts/context-cost.mjs in the report. Triggers on "context building", "token cost", "what did
  that cost", "how much did we save",
  "read gate", "should I read", "which files matter", "don't read a hundred files",
  "send it to Jev first".
---

# The read gate

William, 2026-10-30: "you don't look at the file, but you send into that decision engine with
somehow the mission or what we're trying to do, and it gives you a score like, should you read it
or should you not read it ... If it's not, you don't read it." The seat interprets and composes
the questions; Jev decides. The form is Episode 564's levels 8 and 9 (miadi-chronicle://564,
`jev-study-261026.md`): a file is the state and the agent never reads it, one call per file.

## The protocol

1. **Write the mission in two or three sentences**, as what is being done next and for whom,
   not as a rule. A broad mission admits almost everything (the first trial's "what the newest
   episodes changed" admitted ten of fourteen files); a narrow one cuts. The mission goes in the
   state as data. Never put a rule in the state (study 2.3 measured what a rule in the state does).
2. **Gather the candidates by listing, never by reading**: `ls`, `find`, an episode's file list,
   `git log --name-only`, the tmux list, the PDE room's `files_needed`. Photos and audio are
   pruned by name; the gate judges text.
3. **Run the gate**, dry first when the set is new, then for real:

   ```bash
   G=${CLAUDE_PLUGIN_ROOT:-/workspace/repos/jgwill/miadi-orchestration-kit/claude/miadi-witness}/scripts/read-gate.mjs
   node "$G" --mission-file mission.md [--known-file known.md] [--recursive] --dry <file|dir|glob>...
   node "$G" --mission-file mission.md [--known-file known.md] [--recursive] <file|dir|glob>...
   ```

4. **Read by verdict, and only so.**

   | verdict | what the seat does |
   |---|---|
   | `read` | reads the file whole when `action` is `read_whole` above the bar; otherwise reads the picked `section` (the line Jev named) and the beginning |
   | `skim` | reads the picked section or the first forty lines, nothing more |
   | `skip` | does not open it; names it in the report as skipped by the gate |
   | `ask` | Jev did not answer; the seat decides with its own eyes and records a ruling |

   `sed -n 'A,Bp'` on the section is the read. A file over the state budget (about 25k tokens)
   is judged on its first forty lines and heading outline, and the record says `basis: outline`:
   a verdict on an outline is a verdict on the outline.
5. **Record departures as rulings.** A read against a `skip`, or a skip against a `read`, is
   written beside the decision: `node "$G" --ruling read|skip --by <who> --path <file> [--words
   "<verbatim>"]`. William's word on a file is a ruling too. Nothing is calibrated until twenty
   rulings exist in a class (study F1 and S5); until then the bars are starting lines.
6. **Report** the verdict table, the lines read against the lines offered, the tokens paid and
   the ledger path. Name what was skipped so the person can rule.

## The numbers, and what they measure

- `relevant` is a noul: the probability that reading the file would change or ground what is
  done next for the mission. Read at ≥ 0.7, skip at ≤ 0.3 (TypeSafe's suggested yes and no
  lines), skim between.
- `action` is a choice of four (`read_whole`, `read_part`, `skip`, `later`); its confidence is a
  shape statistic, and the bar 0.6 is a top probability of 0.7. Both are in the record.
- `section` is a choice whose options are the file's own headings (level 1 to 3, keyed by line)
  plus `none`, so the pick is a real place in the file.
- `new_to_us` (only with `--known`) asks whether the file adds to what the seat already holds.
  In the first trial it read 0.73 to 0.93 on every file and separated nothing. Treat it as a
  column to watch, not a cut, until its criteria are rewritten (kit issue, action step 4).

## The rulings loop (added 2026-11-03, Episode 567 fork 01)

The bars become the person's through rulings, never by hand.

1. **What waits.** `node "$G" rulings [--mission <words>] [--json]` lists the decisions no ruling
   answers yet, newest first, grouped by mission.
2. **Where the person rules.** The phone page of `mia-episode-companion` (the one that takes his
   takes, `https://<host>.<tailnet>.ts.net:8443/`) shows the waiting verdicts under his thread,
   with two buttons per verdict, Read it or Skip it. Each tap appends a ruling to the same ledger
   (`source: phone`, his login as `decided_by`, his words when he types any). A seat rules from the
   command line with `--ruling`, as before. The latest ruling on a decision is the one in force.
3. **What the rulings set.** `node "$G" calibrate --class relevant [--target 0.95] [--min 20]`
   reports, for each cut from 0.5 to 0.95, how often a `read` ruling sat above it and a `skip`
   ruling below its mirror, and suggests `read_at` and `skip_at` once a cut has twenty rulings
   agreeing 95% of the time (lane-check's shape). `--class action` does the same for the action
   bar. `--write --by <who>` writes the suggestion to `read-gate-policy.json` beside the script,
   with the name, the count and the date; the gate reads that file on every run and prints whose
   bars it used. Under twenty rulings nothing is written.
4. **The PDE room feeds the gate.** `--pde <pde-dir>` reads the decomposition's
   `context.files_needed`, keeps the entries that name a path existing on this host, and judges
   them; the entries that are prose or name another host are listed and left.
5. **`new_to_us`** now asks, against `known_items` (the known text split on lines and semicolons),
   for one thing the file says that no item covers. Whether it separates is measured on the next
   runs; until then it is a column, not a cut.

## What leaves the host, and what it costs

The mission, the known text, and each file's text (or its outline) go to the Jev service the
key belongs to (`JEV_AI_API_KEY`, jev-ai.pro), pinned to `jev-1.14.0`. Nothing else. Do not
gate a file that holds a credential, a person's private page, or words not cleared for a third
party: the gate sends the file.

Measured 2026-10-30: 14 files, 2 seconds, 53,831 paid input tokens, about $0.0023 at TypeSafe's
$0.042 per million, about $0.03 at jev-ai.pro's dearest pack. A 15k-token file costs about the
same as a 2k one to judge, so the saving is in the seat's context, not in Jev's bill: ten files
read by their sections came to about 500 lines where the candidates held 1,100 and the study
behind them 702 more.

## Context building, and the receipt every seat owes (added 2026-12-10, Episode 259)

Guillaume, 2026-12-10: every agent of Jerry's circle builds its context this way from now on, and
reports what it cost, because "we are working on making artificial intelligence sustainable". The
practice is Episode 564's context building (miadi-chronicle://564), made executable in Episode 587
(miadi-chronicle://587). It applies to every seat that has a shell: Claude Code, Codex, Hermes. A seat
without the plugin calls the script by its path in a kit checkout.

1. Before reading, run the protocol above: mission, candidates by listing, the gate, read by verdict.
2. A large skill or reference is a candidate too. For one fact in it (a price, a flag), `grep` its
   files. Do not load the whole skill. Measured on 2026-12-10: loading the `claude-api` skill for one
   price added 45,481 tokens to a seat's context, the largest jump of its session. The gate had kept
   about 10,000 tokens out for 35,878 Jev tokens, about $0.0015.
3. Put a receipt in the report of the work. It has two lines:
   - what Jev was paid: the gate's last line (`… tokens paid · ≈$…`), and the ledger path;
   - what the seat paid, from its own transcript:
     ```bash
     S=${CLAUDE_PLUGIN_ROOT:-/workspace/repos/jgwill/miadi-orchestration-kit/claude/miadi-witness}/scripts/context-cost.mjs
     node "$S" <claude session id | transcript.jsonl> [--since <ISO time of the gate run>] --jumps 3
     ```
     It prints calls, cache writes and reads, output, the context the last call carried, a floor in
     dollars at Opus 5.5 list prices, and the largest jumps of context with the tool that caused each.
     It reads Claude Code transcripts. A Hermes or Codex seat reports its provider's usage line for
     the session instead, and says which.
4. The saving is computed, never guessed: tokens kept out × (one cache write + one cache read for
   each later call). `avoided()` in `context-cost.mjs` does it. On 2026-12-10, 10,000 tokens kept out
   over 32 later calls came to about $0.10, about seventy times what Jev was paid.

## What the gate does not do

- It does not read for the seat. A `read` verdict is a permission to read, and the seat still
  reads.
- It does not know what the seat has read; `--known` is the seat's own statement of it.
- It does not open sessions. A session capture as a candidate is judged on its outline only;
  the state for a session is its digest (`miadi-hooks-interpret digest`), to be wired (kit
  issue, action step 7).
- It does not decide the mission. When two missions compete, run the gate twice and compare.

## Kin

- `choose-worker.mjs` beside it: which worker takes a task, the same decider and ledger shape.
- `score-lanes.mjs`: the band a plan's lanes get before dispatch.
- The proposal scorer (jgwill/miadi-orchestration-kit#80): one call per card, the same form.
- `pde-vessel-ceremony`: the PDE room whose `files_needed` list is the gate's natural input.
- Ledger: `~/.miadi/decisions/read-gate.jsonl` (`READ_GATE_LEDGER` for another file).
