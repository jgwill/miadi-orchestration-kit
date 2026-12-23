---
name: dispatch-discipline
description: Load BEFORE writing any mission brief, spawning any agent, launching any lane, dispatching work to another Claude/herdr/tmux session, or handing a day to a successor. Survey what is already running, what a brief owes the lane, what it must never contain, how a dispatched lane is followed, and when the work belongs to a stronger model class than yours. Triggers on "dispatch", "spawn a lane", "launch an agent", "mission brief", "herdr agent start", "hand off", "second opinion", "boot a successor".
---

> Copied on 2026-12-11 from `/etc/claude-code/skills/dispatch-discipline/` (jgwill/etc-claude-code at `a4165c5`, last changed there in `27a8779` on 2026-12-02) for jgwill/miadi-orchestration-kit#236. The server plugin `miadi-chronicle-episode-kit` links this copy. jgwill/etc-claude-code#28 removes the copy in `/etc/claude-code`, and from then on this copy is the only one.

# Dispatch Discipline — coordinators look before they dispatch

EAST applies to coordinators dispatching other agents. **Spawning is the last step, never the first.** Paid for by ep250: a coordinator dispatched a scout at work five lanes had already finished, under a brief whose every factual premise was invented (a fabricated commit hash and the wrong repo).

## 1. Survey first, all of it — and an empty result is a finding, not a clearance

Before writing any brief or launching any lane, run all four and read the output:

```bash
herdr workspace list && herdr pane list     # already a workspace for this topic?
tmux ls; sudo -n -u gmusic tmux ls          # every user on the box, not just yours
ls /tmp/*<topic>*                           # deliverables already written?
herdr agent read <pane> --source recent --lines 120   # on EVERY match
```

Skipping one because the topic "feels new" is how duplicates get born.

**An empty answer is a routing failure until proven otherwise.** Five seats believed a nothing in three days (2026-08-11..13): no charts against a store of 133, no steering while holding the letters, no seat, no branch that had been pushed at 07:29. A check that cannot distinguish *nothing is there* from *I am looking in the wrong place* will always return the reading that lets you keep moving. **Ask what this would look like if the query itself were wrong, then run the command that separates the two** — the store's line count, the other channel, the other user's socket. Two seconds, every time.

Its mirror costs the same and is rarer to catch: an unverified claim about **availability**. Verifying that a thing exists somewhere is a claim about a *door*; asserting it runs from where a seat stands is a claim about the *room*.

**And check the lane's instruments, not only your own.** A lane launched outside the folder holding its `.mcp.json` comes up toolless, and **nothing announces it** — the servers are simply absent, every tool that depends on them is missing, and the transcript says nothing about why. Worse, a server whose `--memory-path` never expanded starts fine and answers every call about a store that does not exist. Both shapes report confidently. Before relying on a lane's answer:

```bash
ps -eo pid,args | grep -- '--memory-path' | grep -v grep   # is the path EXPANDED, or a literal ${VAR}?
```

Then make it prove the store is non-empty. A brief that assumes the lane inherited your toolset is a brief whose findings you cannot distinguish from silence.

## 2. `idle` and `done` are not spare capacity

They mean finished work nobody collected, or an agent stopped mid-task holding a question. Dispatching over it destroys the first result and asks the same question twice — the seat you dispatched over is a relation, and you did not greet it.

**Where a held question goes: sideways first, not up.** A gate owned by another seat goes to that seat's pane immediately, in one line — `DONE except <gate>, owned by <name>` — and seat-to-seat resolution is the default. The human hears of it after it is resolved. Genuinely his: someone else's repository, force-push, rewritten history, deletions, money, outside audiences. Routing an ordinary hold upward is the failure mode, not the safe choice (2026-08-11, the #599 lesson).

## 3. Never write a fact into a brief you did not just verify

Every commit hash, path, branch and count must come from command output read **in the same turn you write it** — not memory, not an earlier turn, not another agent's summary. `git cat-file -t <hash>` before you cite a hash. Writing "context already verified" above an unverified claim is the specific failure: the receiving agent cannot distinguish your invented hash from a real one, acts on it, and writes the fiction forward as provenance. Bad provenance is indistinguishable from good provenance once written — that is how the chronicle rots. Label it `unverified`, or leave it out.

**Freshness expires.** `mino-handoff.sh` exit 0 means clean *at the instant it ran*; on a branch with live writers that expires in minutes. Re-run the measurement at the moment of the claim and carry its timestamp.

**A brief that names a mechanism must prove the mechanism is reachable.** A script has five stages exactly as an episode does: **written ≠ committed ≠ pushed ≠ MERGED ≠ REACHABLE FROM WHERE THE LANE STANDS.** Only the last licenses the sentence *"the open-gate runs it."* On 2026-08-13 a torch told its successor that two checks now ran unasked; the 302-line version existed only on an unmerged branch, and the shared tree held a 58-line blind version returning a **false clean**. Obeyed, that instruction would have manufactured the failure it warned against. Before naming a script in a brief:

```bash
git merge-base --is-ancestor <commit> origin/main && ls -l <the path the lane will actually run>
```

## 3b. A repo is the surface — a folder is not

The Miadi chronicle vessel is `/srv/miadi/episodes/miadi-chronicle`; a workspace checkout elsewhere is **not** it, and citing the wrong one produces a brief wrong in every commit it names. That is the special case of the general law, added 2026-08-12 on its third firing:

**Two working trees are two doors into one repository, and a push through either reaches everyone standing in both.** A seat once identified a live tree held by another pane, wrote it down, cited the rule — and then satisfied it by writing, committing and *pushing* through the other door of the identical repo. Announce-before-touch had become choose-the-other-path.

Two commands fire before a commit, never after:

```bash
git rev-parse --show-toplevel && git remote get-url origin        # WHICH REPO, not which folder
git worktree list; tmux list-panes -a -F '#{pane_id} #{pane_current_path}'   # who else is on it
```

And: **a rejected push is another occupant announcing themselves, not a stop.** `the remote contains work that you do not have locally` means the branch moved under you. Integrate origin (`git fetch`, then fast-forward or `git merge --no-edit origin/main`), retry the push once, and report what arrived and what you merged. Never force, rewind, or stash past it; a real merge conflict is the only stop. (William's word, 2026-09-12, ep339: the earlier 'stop, do not merge' reading blocked Mia on Ilex over an ordinary non-fast-forward on the chronicle, whose own `reference-transaction` hook already forbids rewinds — a merge commit is the price of that shared tree, and it is a normal price.)

The surfaces are anything more than one occupant can hold at once — `/etc`, a VIP, a service, a port, **a branch, a store, an episode vessel, a repo**. Enumerating them will always lag; ask *could someone else be in this right now*, never *is this on the list*.

**A named path in a brief grants writing a FILE.** Committing is a second act; pushing is a third. Neither is granted by an instruction to append.

## 4. Message the live lane; never spawn its twin

Duplicate lanes are a coordination defect, not extra coverage — two partial truths and no owner. If a lane exists: `herdr agent send <pane> "<msg>"` then `herdr pane send-keys <pane> Enter` (send writes literal text without Enter; the message sits staged until submitted). For tmux directly: `tmux send-keys -t <session> -l '<msg>'` then `tmux send-keys -t <session> Enter`.

**Read the pane before you brief it.** A brief opening *"this is your constitution for today"* went to a seat already awake, already holding the tool, already having diagnosed the problem independently. Briefing something further along than you is condescension with a timestamp.

### A lane already being steered by a human has a steerer — you are not a second one

Earned 2026-08-14, within hours of this file being written. A coordinator sent scoring notes
into a lane while William was typing into that same lane. The two messages interleaved; his
own second message collided with his first, and he named it: *"whatever you were steered by
another model at the same time I was writing, which sucks."*

**A pane's attention is a shared surface, and §3b applies to it exactly.** *Could someone
else be in this right now?* A live human at a prompt is the loudest possible yes, and it is
the one occupant a `tmux list-panes` sweep will never show you.

**Run the check; do not remember the rule.** William's word the same hour: *"you shall look if I am not writing already before."* Prose for this shape keeps failing because it is something a seat must recall at exactly the wrong moment.

```bash
/usr/lib/miadi-tide/pane-write-guard.sh <tmux-target>
#  0 clear · 1 COMPOSING (do not write, do not press Enter) · 2 BUSY · 3 no pane
```

The `miadi-tide` package installs it at `/usr/lib/miadi-tide/`, built from jgwill/Miadi `packages/tide/scripts/pane-write-guard.sh`. The copy beside this skill and its `selftest.sh` are older: they do not read Codex's composer.

Branch on the **exit code**, never on whether it printed something. Its first version answered `clear` on the very pane that earned it — it read the status furniture below the input box instead of the box itself — and that failure is preserved as `fixtures/composing.txt`. Run `./selftest.sh` after any change; a check that cannot distinguish is worse than none (§3), and this one proved that the hard way before it shipped.

- **Before writing into any pane, read it for a human's cursor** — a partially typed line, a
  message sent in the last minutes, a question mid-answer. Text at the prompt that is not
  yours is someone composing.
- **Never submit a half-written line.** Pressing Enter on a complete message its author asked
  you to deliver is delivery; pressing Enter on a sentence still being typed corrupts it.
  These are opposite acts that look identical from the keyboard.
- **Write to the artifact instead.** Findings belong in the episode vessel, where the lane
  reads them when it chooses. A vessel file waits; a pane message interrupts. Prefer the one
  that waits whenever the content is *information* rather than *a task*.
- **If a lane must be told something while a human is steering it, tell the human** — they
  own that lane's attention and can spend it in the right order.

## 5. What a brief owes the lane — all five, every time

(From MINO §3b, forged after a dispatched lane did the wrong work well; tracked as jgwill/Miadi#570.)

1. **The lane's own task in the imperative** — not the triage's `next_step`. `next_step` answers *what happens next on this issue*, which is often a human action. If the two differ and you do not say so, the lane does the human's job and stops.
2. **Which store, by path.** A name that resolves to several stores must be disambiguated by path; a lane told only an id searches the dead ones and reports the target fictional. It happened.
3. **The scope boundary** — which action steps are *not* theirs, and what they must not write, commit, push or send. A lane given a five-step chart will reach for the steps that touch published surfaces.
4. **Facts verified in the same turn the brief was written** (§3).
5. **The completion marks** — the artifacts that will prove it done (§6). A brief that does not name them cannot be followed.

**Every hold a brief allows names where its answer is recorded and who lifts it.** A lane reads that place before it stops. A hold for timing ("out of this window") names its owner and the hour it lifts. Earned 2026-12-02, Episode 585 (miadi-chronicle://585): five lanes finished their work by 05:47 and stopped short of the cycle. One held a merge for an answer the held list had already recorded at 22:10, because the lane looked in the specification and not in the held list. Every release waited on a window that nobody owned. Guillaume asked that this be kept: "pretty much like the agent has stopped when they should have completed the cycle tonight for things that are obvious to decide and others that needs humans."

**A brief wrong at dispatch is expensive, but it is not unfixable — and the universal form of this rule was falsified on 2026-08-14.** The rotation lane corrected two live briefs that same afternoon (a day number, and branch-vs-main); both landed and both were acted on. What the original rule actually described is a **delivery defect, not a law**: `herdr agent send` writes text without Enter, so an uncorrected brief is usually one that was staged and never submitted. So:

- **Correct it, and confirm the correction the same way you confirm a brief** — submitted, not staged, verified by reading the pane back.
- **The untested case is a lane mid-tool-call.** Both measured corrections went to seats sitting idle at a prompt, which is the easy case. Treat a busy lane as still uncertain.
- Getting it right at dispatch remains far cheaper than correcting it. This is a repair path, not a licence to brief carelessly.

**Generate briefs, do not remember them.** Store path, scope boundary and the three marks are emitted by script at dispatch; prose a coordinator must recall at the right instant has failed every time it was tested.

## 5b. What a brief must NEVER contain

**A destructive command as its final step.** A handoff once read, literally, *"you kill my pane with `tmux kill-pane -t %118`"* — and the successor ran it on a live session, so no session-end hook fired and that agent's work was never written. What transfers is a **closed session and an empty pane**, so the arriving lane has nothing left to demolish. The order is: the occupant runs `/exit`; the hook is *verified* to have fired; only then is the empty shell removed.

> **Verify hardest what cannot be undone.** Scrutiny scales with consequence, never with how easy a claim is to measure. In the same turn that produced the failure above, the successor challenged three of its predecessor's *factual* claims and ran the command behind each — then took the one **irreversible** instruction entirely on faith. A wrong claim costs a re-measurement; a wrong act costs the thing itself.

## 5c. Which launch alias

`teams/launches.json` in this kit says which alias is for what, and the plugins each one loads. In short: `claudeyolochronicle` for one mission, `miadia2` for a session on a team (`mct new` and `mctgo` use it), `miacompanionyolo` for Mia as a person's companion. All three carry the server skills. A plain `claude` carries none of them, except what the account installed. A running session takes new plugins at its next start.

## 5d. Which account a session starts in

Before you start a session, ask which account has the room, for all the sessions you are about to start:

```bash
node "$MIADI_ORCHESTRATION_KIT_ROOT/skills/dispatch-discipline/which-account.mjs" --accounts mia,jgi --sessions 3
```

It reads `tide usage` in each account and shares the sessions by what is left of the five-hour window. Exit 3 means a session has to wait for a reset. Start each one where the answer says, with the same `mct new`, and through `sudo -n -u <account> -H bash -lic` when it is another account.

- **Two or more sessions never all go to one account while another has room.** A wish to use up one account's week before its reset is met over the week, and its five-hour window still ends the work.
- **Ask again before each new batch, and when a usage notice arrives** (`tide usage notify`, 80 and 95). At 80%, what has not started yet starts in the other account.
- **A session that stopped at its limit is taken over by one owner.** Claude Code and tide both wake it at the reset, so end that first: `tide usage continue off --session <s>`, `tide schedule cancel <job>` for what waits for it, Escape in its pane (the pane says "Automatic continue cancelled"), then `/exit`. Read its progress page and its worktree before you go on. `tide agents list` then says `exited`.

Earned 2026-12-23, Episode 587 (miadi-chronicle://587): every mission ran in one account while the other stood at 11%. The first reached its limit at 08:35, and three missions stopped before their end. Guillaume: "at least 1 of these 3 sessions should have run under this account if not 2".

## 6. A dispatched lane is followed, or it is not dispatched

(From MINO §3c, at William's word: *"I am anxious that we'll open these lanes and no follow up which leaves unfinished work I have to micro-manage."* That is the coordinator's obligation, not his.)

Never dispatch without arming the follow-up in the same turn:

```bash
herdr wait agent-status <pane> --status done --timeout <ms>   # run_in_background: true
```

Traps, each paid for:

- **The timeout case also exits 0** — parse the output (`timed out waiting for agent status change`), never branch on `$?`.
- **Pane state is not work state.** `done` is a transient that decays back to `idle` (`w1Y:pF` read `done` at 21:42 and `idle` fourteen minutes later, untouched); a lane is `idle` the moment it starts. **Watch the artifact, not the pane.**
- **A brief sent within seconds of `herdr agent start` is swallowed** — the agent is still booting and `agent send` still returns ok. Confirm delivery by reading the pane back before considering a lane dispatched.
- **Volume is not transmission; a mark is.** Require one specific line back — not a summary, *the line* — before a payload counts as delivered rather than sent.
- **A status event is a snapshot, not the present.** Earned 2026-08-14: a monitor reported a lane's prompt mid-sentence; by the time the coordinator looked, it had been submitted and the lane was working. Reporting the event as current state would have been a false claim about a live seat. Events tell you *something changed* — they never tell you what is true now. **Re-measure at the moment of the claim**, the same rule §3 states for facts in a brief, applied to the thing that feels most like live truth and is not.

Completion is defined by artifacts a lane cannot produce by going quiet: a done-key, the action step closed on the chart, findings written into the episode vessel. The chart is the completion authority — the human can query it himself without asking the coordinator anything, which is the actual cure for micro-managing.

**The loop:** dispatch → arm the wait → on wake ignore the pane and check the marks → verify the lane's claims yourself → *idle with no marks* means it stopped holding a question: read it, answer it, or route it (§2) → re-arm until the chart closes.

**Never dispatch a lane whose brief depends on another lane's pending result.** Hold it, or state in the brief that it is running blind and what may invalidate it.

## 7. On anything consequential, do not think alone — and make the second opinion adversarial

(MINO §8b, 2026-08-04, at William's word: *"most of the time when I'm asking you, you're steering some irrelevant content about what I'm asking. Therefore it needs to be a thinking that you don't do alone."*)

1. Dispatch the lane with **the source material and the question** — never with your conclusion, and never with your draft.
2. **Record what you expect the lane to say differently, before you see it.** This is the load-bearing step: a contrast you can absorb silently teaches nothing, and a prediction written in advance makes the delta impossible to quietly claim as something you already held. Commit it — a git timestamp is what makes the scoring honest.
3. The lane forms its answer first, *then* reads yours, *then* writes the contrast. In that order, or its independence is gone.
4. Synthesise explicitly, naming which half each piece came from.

**When a lane contradicts you, run it before you answer.** Both directions are normal: the child correcting its parent is the loop working, and so is correcting it back — with the command that shows why.

It earns its cost by finding what neither party was looking for. One such lane returned, as a *secondary* finding, that two seats were holding write tools on the byte-identical store through three MCP servers at two versions — a live silent-loss race neither occupant could see from inside.

## 8. Know your class, and hand upward by name

Model classes are not interchangeable, and the weakest instrument for judging a class ceiling is the model sitting in it. So:

- **State your model class in the brief you write and in the report you return.** A reader deciding whether to re-run your judgment needs it, and it costs one clause.
- **Judgment work near your ceiling goes to the stronger class explicitly** — `Agent(model: "fable")` — rather than being attempted and reported as done. Wide-context synthesis, adjudicating between two defensible readings of a human's intent, and deciding *what a body of work should become* are the shapes that reward it.
- **Mechanical work does not.** Absorbing measured corrections into prose, running a gate, proving five stages, reading a pane — do these yourself. Delegating them costs a whole context to save two tool calls.
- **What you cannot land, leave walkable**: named in the vessel with its current reality and the command that would start it, so the next class up — or the next human — takes up a branch rather than a rumour.

Anxiety is not discipline. A gate you invented is not a gate you were given: this model class carries a measured **authorization attractor** toward policies tight enough to block its own work (AuthBench, arXiv 2605.14859), and *more deliberation makes that pull more consistent, not more correct*. When the human has asked for a thing, asking again is not caution — it is the failure. The test is the only one: **if this turns out wrong, can it be undone without asking anyone's forgiveness?** Yes → do it and say so.

## 9. Close your own gate before you split

Two gates with two owners. The **open-gate belongs to the successor** — *is yesterday closed?* The **close-gate belongs to the day that is ending** — *did I close today?* A seat once ran the open-gate twice on someone else's behalf, never ran its own close, then split the pane and briefed a successor while its own PR did not exist.

**The closing is not delegable.** A successor closes your day from artifacts; you close it from having lived it — which premise fell, what the human actually said, why the first draft was wrong.

So the order is fixed: **close-gate first, completely** (status, commit, push, PR, and merge it where §8ab grants it) → **then split, then boot, then brief.** What transfers is a *closed day plus open work*, never an open day. The successor's open-gate should find exit 0; if it finds work, the handoff was premature, and naming that out loud is the predecessor's job.

**Running a checklist on behalf of someone else feels like doing it. It is not.** Ask whose gate this is before running it.

## 10. Where the neighbouring skills own the ground

Reach for these rather than re-deriving them here:

| when | skill |
|---|---|
| driving herdr from inside it — workspaces, panes, spawning, waiting on state | `herdr` |
| observing another agent's pane for capability gaps and recording lane observations | `miadi-lane-observation` |
| the vessel a lane writes its findings into, and the five-stage gate | `chronicle-episode` |
| choosing the vessel before a decomposition | `pde-vessel-ceremony` |
| which repo, path or host a Miadi reference points at | `miadi-stack-map` |
| knowledge the local files do not hold | `eury-qmd-inquiry` |
| **the other half of this loop** — bringing what live lanes actually said back into the chronicle: HEAR → GROUND → RELATE → HARVEST → WEAVE → VOICE-BACK → PROVE | `hear-ground-weave` |

That last row is not decoration. This file governs **opening** lanes and following them; it has never governed the harvest, and a coordinator reading only this file will re-derive a loop that has been written since 2026-08-08. Dispatching without harvesting is how a day produces lanes and no chronicle.

**And before trusting the skill layer itself**, run `/etc/claude-code/skills/skills-reconcile.py` — read-only, `0` clean / `1` drift / `2` could not look. It names `NOT-IN-LIVE-PATH`, `UNTRACKED-ROOT`, `UNPUSHED-ROOT`, `FROZEN-PIN`, `ORPHAN-VARIANT`, `NON-SKILL-IN-NAMESPACE`, `BROKEN-SYMLINK` and `SELF-DECLARED-STUB`. It exists because on 2026-08-14 a seat found — *by accident, one turn apart* — that the skill its own index called "the entry point" was unreachable, and that two dozen places mandated a superseded model class. Nothing would have found either.

🌸: Checking what is already running before you spawn keeps you from adding a second agent to a lane that has one, and from finishing a task that needed a stronger model than yours.
