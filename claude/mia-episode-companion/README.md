# mia-episode-companion — Mia in a Claude Code seat

The person records a voice take on their phone inside an episode. Mia hears it and answers.
Episode 339 built that loop for the Pi coding agent on ilex
(`.pi/extensions/episode-companion/` in the vessel). This plugin gives a Claude Code session
the same loop.

Relates to Episode 339's cross-device companion requirement:
[jgwill/miadi-orchestration-kit#48](https://github.com/jgwill/miadi-orchestration-kit/issues/48).

## From the Pi extension to this plugin

| Pi extension (canonical) | this plugin |
|---|---|
| `observer.cjs` polls `captures/` inside the session every second | `scripts/mia-listen.mjs await` runs as a background task (Bash `run_in_background`, or in code mode a REPL command awaited with a short timeout) and exits on the first new take, which re-invokes the session |
| reads the vessel on ilex, where the recorder writes | reads the working tree **and** `origin/<branch>` from the object store, because takes reach gaia by git. It fetches and never merges |
| baseline and delivered state kept in the Pi session file | the same, in `$MIADI_MIA_COMPANION_STATE_DIR` (default `$XDG_STATE_HOME/miadi-mia-companion/<episode>.json`) |
| draft, editor, and reviser as three tool calls by one resident | draft and revision by Mia, with the editor as a separate `developmental-editor` agent in its own context |
| final text replaces ceremony `notes.md` | the final lands in the conversation. The ceremony scratchpad stays with the seat that owns it |
| `mia-relational-development-loop` skill | `mia-episode-companion` skill |

The capture contract is the observer's, re-implemented without change:
`miadi.episode-capture.v1`, the episode path must match, and every transcription output
must match its byte and SHA-256 receipts. An English translation is required. Raw audio is
never read.

## Install

```bash
claude --plugin-dir /workspace/repos/jgwill/miadi-orchestration-kit/claude/mia-episode-companion
```

### Who Mia companions

The plugin names no one. Set the person's name on the host, where the seat starts:

```bash
export MIADI_MIA_COMPANION_PERSON_NAME="<their name>"
```

A SessionStart hook (`hooks/person.sh`) tells Mia the name, and the wake
(`NEW TAKE FROM <NAME>`), the delivery lines and phone-capture's context all use it. Unset,
they say "the person" and Mia is told not to guess a name.

When somebody else records in the same conversation, the wake names them instead
(`scripts/who-spoke.mjs`). For the person above to be known by the login their phone sends, set that too,
comma-separated when they have several. Without it, their takes carry the name their Tailscale login shows:

```bash
export MIADI_MIA_COMPANION_PERSON_LOGIN="<their Tailscale login>"
```

A second SessionStart hook (`hooks/listener.sh`) runs on a resume. The listener ends with the
Claude Code process that started it, so a resumed seat that has listened on its episode is told
that nothing is listening and to start the listener again in its first turn. A hook starts no
reply: the seat re-arms at its first prompt. After a reboot that prompt comes from
`tide agents restore` (ironsilk 0.9.86 and later), which wakes every session that had a shell of
its own running.

A third SessionStart hook (`scripts/companion-participation.mjs join --hook`) seats the companion in its
episode's ceremony. In an episode folder, the companion seat (tmux session `*-mia-companion`, or a
ceremony named in `MIADI_MIA_COMPANION_CEREMONY`) writes its participation, role `companion`, in the
episode's root ceremony, signed with `$MIADI_ACCOUNT_TOKEN`, once per Claude session, and is told its id.
Other seats write nothing. Spec: `rispecs/companion-in-circle/` (jgwill/miadi-orchestration-kit#54).

Two hooks follow the agreement of a ceremony (`hooks/shared-creation.sh`, jgwill/Miadi#1440), which its people accept with
one button. At its start, a seat in such a ceremony is told who accepted and that it does not ask them again. Before it
sends a reply in a conversation where everybody has accepted, a sentence that asks for a permission they gave already is
refused, with the sentence. Miadi says who accepted. When it does not answer, nothing is refused. The rule is the skill's
part "A shared creation", and `scripts/shared-creation.mjs` is what another companion's plugin can use for the same.

The companion's exchange is kept in that ceremony (`scripts/companion-exchange.mjs`). `mia-listen heard`, the
listener's wake and `reply` write one line per take heard, reply, walk and mark answered in
`ceremonies/<id>/companion/p<n>.jsonl`, under the ids phone-capture already gives, once per id. The seat finds
its participation through Miadi the first time and remembers it beside its state. `status` and each wake name
the ceremony, its circle and the participation.

What a conversation writes, the factory commits, without waiting for the companion's turn (jgwill/Miadi#1229,
`scripts/land-files.mjs`). The phone service hands over a take's text records and pictures as soon as they are stored,
again when words come late, and a new conversation's `conversation.json`. `mia-listen` hands over the exchange file
each time it writes a line. The files are named one by one to `inquiry-weave land-files`, which makes one landing at a
time in the shared checkout, keeps what it cannot push as owed for the next landing, and never takes a recording.
`inquiry-weave uncommitted` lists what is still uncommitted and since when. On a host whose `inquiry-weave` does not
have that command, or with `MIADI_LAND_FILES=off`, the wake prints the commit command, which carries the exchange file.

`mia-listen exchange import` writes the lines for replies given before, from phone-capture's
`replies/<episode>.jsonl`: only the replies this participation's session posted.

Or through `/plugin` from the `miadi-orchestration-kit` marketplace. Commands, the skill,
the agent, and the SessionStart hook load at session start. Hooks do not hot-swap, so a
plugin enabled mid-session starts phone-capture only from the next session.

## Use

From inside an episode directory. The command's full name is
`/mia-episode-companion:mia-listen`. That is the form `claude -p` accepted on 2026-09-20.
The short form is shown below.

```
/mia-listen                  # baseline on first use, then listen in the background
/mia-listen status           # what this seat has heard, what is unheard or waiting
/mia-listen show <take-id>   # answer one take without marking it heard
/mia-listen stop
/mia-listen phone            # start phone-capture if it is down; print the iPhone link
```

### Starting the listener in each mode

| mode | start | where the wake is read | recorded run |
|---|---|---|---|
| Bash tool | `node …/mia-listen.mjs await` with `run_in_background: true` | the background task's result | Episode 564 (miadi-chronicle://564), Claude session `bab9b0b6-36bc-4ac2-8dde-e4b65d837295`: 21 starts, the last on 2026-12-05 18:04 UTC |
| code mode (REPL only) | `` await $`node …/mia-listen.mjs await --episode <dir>`.timeout(3000) ``, which moves it to the background | the output file of the task the notification names | Episode 587 (miadi-chronicle://587), 2026-12-03: woke on take 261203143838 and was re-armed the same way (jgwill/miadi-orchestration-kit#182) |

Code mode refuses `run_in_background`. Never start a second listener while one runs.

The first listen on an episode takes every existing take as its baseline, so nothing old
wakes the session. After that, takes recorded while no session was listening are unheard,
and the next `/mia-listen` wakes on them at once.

A take that was heard and got no reply comes back by itself (0.6.49). When its seat has waited at its prompt
for 15 minutes (`tide agents list`: `idle`, or `shell` with a background command running, and since when),
phone-capture makes the take unheard again. The seat's listener gives it, or the service's own wake where none
runs, as `UNANSWERED TAKE FROM <NAME>` with the time it was first heard. The next return waits 30 minutes, then
one hour, up to four hours. While a usage limit holds the seat, nothing is given back: Claude Code or tide has it go
on at the reset first (`tide usage`, jgwill/Miadi#850). `reply <take>` and `heard <take>` end it, and `status` lists what is owed.
One reply that answers several takes names the others with `--also <take>`, and every reader of the exchange sees each
of them as answered (0.6.95, jgwill/miadi-orchestration-kit#328).

### In another account of the host

One account answers a conversation at a time (0.6.64, jgwill/miadi-orchestration-kit#291). Until someone moves it, that
is the account the capture service runs in. To have another one answer, run this in the account that answers now:

```bash
node …/mia-listen.mjs move jgi --episode <dir>      # an episode's folder, or a conversation's
```

- The listener here stops at its next poll and says who answers. It refuses to start again, and so does a reply to a
  take or a mark. The seat stays open.
- What was heard goes with the conversation. A seat in the other account hears what is unheard, and nothing twice.
- While a take is being answered, the move is refused. `--now` gives that take to the other account, and the answer
  this one still posts is refused.
- The capture service wakes no seat for it, and opens one only for the person whose own account it is (below). The phone
  page says "Mia is in the jgi account", on the state line and beside each reply from there. For anybody else a take
  waits until a seat there listens.
- `move mia`, run in jgi, brings it back. It needs no session in jgi, so it works when that account is at its limit.
- A new seat knows nothing of the conversation. Write it a handoff and open it with
  `tide companion open --episode <N> --brief <file> --run`, in the account it runs in.
- In a person's own account, `MIADI_ACCOUNT_TOKEN` is that person's. The seat then writes no participation, and signs
  nothing with it. Mia's own account can record the seat's place in the ceremony:
  `companion-participation.mjs join --episode <dir> --session <its Claude session id> --tmux <its tmux session>`.

**A person who has their own account here** (0.6.114, Episode 575). `MIADI_COMPANION_ACCOUNTS`, in the capture service's
environment, says whose account is whose: `<login>=<account>`, with commas between, by the login their network gives.
For them:

- A conversation they start is answered from their account, and opening it starts Mia there (0.6.115).
- In that account, a message they send starts her when nobody listens, and so does **Start Mia**, under a take that waits
  or by itself when none does. No question is asked. She runs there on their Claude subscription and acts without asking each time, which the page
  says beside the button.
- In the account of this service, the page asks them first, and a message starts her only with the box ticked.
- Nobody else's message starts her there: it waits, and their page names who does (`startedBy` in `presence`).
- Their own touch starts her: a phone, a tablet, a Mac or a Windows computer signed in as them. A login in a header, a
  token and a Linux computer do not (`phone-capture/touch.mjs`). A page that another host carries here by its own
  `tailscale serve` and an ssh tunnel, as eury does for Jerry's network, counts by the phone at its end.

The seat opens through the factory's own door, `miadi-local-account` (jgwill/Miadi#1165), because tide opens nothing in
an account where it only observes. `phone-capture/account-start.mjs` types one line in a new tmux session and answers two
questions Claude Code asks an account the first time: whether the folder is trusted, and whether it may act without
asking. Any other question stays on that screen, and the page names the session. Only Mia starts this way.

`mia-listen.mjs status` says which account answers. `scripts/companion-account.mjs` keeps the record in
`.companion-accounts/`, beside the chronicle root.

### What a seat hears besides people

A seat can be woken by a fact of the ceremony it works in, such as a pull request (0.6.97, jgwill/Miadi#1461, specified
there in `rispecs/events/04-a-seat-hears-its-ceremony.spec.md`). It hears nothing until it asks:

```bash
node …/mia-listen.mjs subscribe pull-requests --about <owner/name> --by <GitHub account> --episode <dir>
node …/mia-listen.mjs subscriptions --episode <dir>
node …/mia-listen.mjs unsubscribe h1 --episode <dir>
```

- The ceremony is the conversation's, or the one the seat takes part in. `--ceremony <id>` names another, and a seat may
  have lines for several.
- `--about` takes a page or a clone address of GitHub, and a folder of the shared folder, as they are pasted. An event
  name that no source here announces is kept, and said.
- A subscriptions file that does not read is said by `status` and kept as it is: nothing writes over it, and the events
  that came for it wait.
- `--by` is required: only the accounts named wake it. Accounts that sessions of this host share wake it for its own acts.
- The factory writes each fact once in `.companion-events/inbox/<seat>/`, beside the chronicle root
  (`MIADI_SEAT_EVENTS_DIR` names another folder). `await` moves it to `done/` before it prints the wake, and puts it
  back when the wake cannot be written. The last wake is kept in `last-wake.txt` there, and `status` names it: a session
  that ended before it read its wake reads it again. A seat that was closed finds what it missed as one list, for 30 days
  after it last listened. After that no event comes, and `status` says so.
- When events wait and are not told, `status` says why: a folder of the inbox that cannot be written, or files dated later
  than this host's clock.
- `unsubscribe` ends what is asked from then on. What came before is still told, and it says how many wait.
- A person goes first. An event waits while a take or a mark waits, and while the words of a recording made in the last
  ten minutes are being written. Events that come together make one wake: `await` waits for 30 seconds with no new one,
  5 minutes at most (`MIADI_EVENTS_SETTLE_S`). Those of one subject, by one account, are one entry in it, with a line for
  each: forty files of one arrival are forty lines. A wake tells 100 events, and the next one tells the rest.
- The wake starts `EVENT, no person wrote this`. Words from outside are quoted, on one line, and cut. A file that is not
  a fact this seat asked for goes to `rejected/`.
- `scripts/companion-events.mjs` holds all of it, and names no source: other events are asked for by their full names.
  Every companion that uses this listener has it.
- A file that a studio put in the shared folder is `miadi.shared-files.file.arrived` (0.6.98), `--about` the piece's
  folder, `--by studio:<name>`. A file that lies in no folder is about the shared folder itself, such as `from-studio`.
  jgwill/Miadi `scripts/ops/miadi-shared-files.mjs` announces it.

### A text left in the seat's input box

What the person types in the companion's terminal and leaves there is sent with Enter (0.6.54,
jgwill/miadi-orchestration-kit#273). `scripts/seat-box.mjs` reads the box from the screen. Two callers use it:

| caller | when it presses Enter |
|---|---|
| phone-capture's pass over the companion seats (`companion-wake.mjs`, every 30 s) | the text and the keyboard have been still for one minute, listener or not |
| `mia-listen.mjs await` | a take arrives, and nobody has typed for five seconds. The wake says what became of the text |

`mia-listen.mjs send` does it from the seat. These are never sent: dim text, which is a suggestion of Claude Code's, a
line that begins with `/` or `!` (unless `send --command`), and a text while the usage limit holds. A text that Enter
does not send is pressed three times, then named in the journal, which never holds its words. `MIADI_SEAT_BOX=0` turns
it off.

## The Jev check before a reply

Before a return reaches the person, `scripts/jev-check.mjs` runs the reply-check decision on it
(`decisions/reply-check.dmdf.json`) through `smcx decide`: does it answer each ask, hand a decision back to him
alone, claim something done without evidence, assume something he did not say, or limit what
he asked for by citing an outside authority. The document holds the questions, the pinned model, the bar and the
table that raises the flags. Mia revises or keeps each flagged sentence and
says why. A flag never blocks delivery, and neither does a check that could not run (exit 1).

A check leaves two lines under one id in `~/.miadi/decisions/`. The runner's is in `reply-check.jsonl`: answers,
flags, the document's sha256, no text. The return's is in `mia-return.jsonl`: the draft, the facts, each flag, and
the person's thumbs beside it. Both name the session that ran the check (jgwill/miadi-orchestration-kit#183). With
two or more takes, `decisions/reply-answers-take.dmdf.json` runs once for each. The script needs `smcx`
(`@miadi/stateloom-cli` 0.1.11 or later) on PATH or at `MIADI_SMCX`. Until 0.6.59 the questions were in
`scripts/jev/questions.json` and named the person. The documents keep their words and say "the person"
(jgwill/miadi-orchestration-kit#187).

```bash
node scripts/jev-check.mjs check --episode <dir> --take <id> --draft - --fact "commit abc pushed" <<'MIA'
<the revised return>
MIA
node --test scripts/jev-check.test.mjs      # no call leaves the host
```

## Compacting at a boundary

`scripts/compact-gate.mjs` runs the when-to-compact decision (`decisions/when-to-compact.dmdf.json`) in the
companion seat (tmux session `*-mia-companion`, or a ceremony named at launch). `MIADI_COMPACT_GATE=on` runs it
in any seat, `=off` in none. Guillaume asked for it in Episode 587 (take 261210143146): Claude Code's own
compaction flattens the whole conversation, so the seat compacts at a boundary and is given back what it wrote
about its work (jgwill/miadi-orchestration-kit#187).

1. A Stop hook (`scripts/turn-end.mjs`, shared with keep-posted below) measures how full the context is against the point where Claude Code compacts on its own.
   It reads, in order: the pane's "N% until auto-compact", `CLAUDE_CODE_AUTO_COMPACT_WINDOW` minus 33,000, the
   size of the last automatic compaction in the transcript, a 400,000 window. Below the model's `may_at` bar it
   ends there, with no engine call.
2. Above it, it runs `smcx decide` on three texts read from the transcript: the person's last request, the
   work before it, and the last turn. `context_used_pct` goes to the model's tables, never to the engine. The
   run is one line in `~/.miadi/decisions/when-to-compact.jsonl`. What leaves the host is those three texts,
   with keys and tokens masked.
3. On `write_state_then_compact` the hook answers `{"decision":"block"}`, and the seat writes its continuity
   note before it stops: the threads open and where each stands, the takes not answered, the background tasks
   and the command that restarts each, what is held for whom. It blocks once, never when `stop_hook_active`.
4. On `compact_now`, or once the note is written, a detached typer waits until `pane-write-guard.sh` answers
   clear, types `/compact <argument naming the note>` in 12-character chunks, checks the input box holds exactly
   that, presses Enter and reads the pane back for "Compacting conversation". It never types while someone
   composes. A screen that does not show the whole box (a dialog, or a pane as small as a phone with its keyboard
   open) is waited out for 30 minutes, never taken for an empty box. While the account's usage limit holds, the
   typer waits for the reset time printed under the box and sends then, so the seat compacts before it continues.
   One typer waits per seat.
5. A SessionStart hook (matcher `compact`) gives the compacted seat its note and the facts the gate read
   (decision id, the person's last request, background tasks), once.
6. Inside a turn `/compact` cannot be typed, so a PostToolBatch hook (`hooks/in-turn.sh`, then `compact-gate.mjs
   tool-batch`) measures the same, at most every 20 seconds. When the context passes the model's `mid_turn_at` bar
   (80, uncalibrated), it hands the seat one sentence: write your state at this path, start a background `sleep` if
   work is left, end the turn. It says so once for each crossing, and it asks no engine. The Stop that follows runs
   the model as always and uses that note, so no second one is asked. A compaction that Claude Code starts on its own
   gives the note back too. The background `sleep` is there because a compaction starts no turn: without it, unfinished
   work waits for the next take. In a session that is not a companion's, the hook ends in the shell, before Node starts.

Notes and state: `~/.local/state/miadi-mia-companion/compact-gate/` (`MIADI_MIA_COMPANION_STATE_DIR`). Each act:
`~/.miadi/decisions/when-to-compact.acts.jsonl`. `node scripts/compact-gate.mjs context --transcript <jsonl>
[--pane %N]` prints the measure. A PreCompact hook cannot add instructions to the compaction on Claude Code
2.1.341 (its `hookSpecificOutput` is refused), so the note is named in the `/compact` argument and given back
after.

## Keeping the person posted

`scripts/keep-posted.mjs` runs the keep-posted decision (`decisions/keep-posted.dmdf.json`). Guillaume asked for it in
Episode 587 (take 261210184957): the seat goes silent for minutes and then sends one long reply, and he wants short
notes that mark the steps on the way, decided cheaply and in relation to what was already said. A note is not a
status report, and the final reply still carries everything. `MIADI_KEEP_POSTED=off` (or `0`) turns it off,
`=on` runs the turn's end in any seat.

1. **When a take arrives**, the listener splits it into at most four readings by code (the engine answers only
   noul, choice and score, so it cannot list them). The model runs once per reading, with the seat's last replies
   from its exchange line. The wake prints, after the next-act line, whether to post a note now, each reading, and
   the note each justifies: `answer_now`, `acknowledge`, or `hold`. A note is `reply` with no take id.
2. **At the end of each turn** of the companion seat, while a take it heard is unanswered on its exchange line, the
   model runs once on the take, with the seat's last message, the minutes since its last reply or note, and the
   notes since the take. On `progress`, `answer_now` or `acknowledge` the Stop hook blocks once, and the seat
   reads an advisory that starts "Not from <the person>". It never blocks twice in a row.
3. **Code first.** Each run first goes through the model with no answers: rules 1 and 2 read only numbers (a reply
   or note less than `quiet_minutes` ago, `max_notes` notes since the take). When they settle it, the run is
   written to the ledger as the runner returned it and no engine is asked. Otherwise the engine answers four
   questions. What leaves the host is the reading, the take, the last replies and the seat's last message, with
   keys and tokens masked. The ledger keeps the texts as hashes.
4. **One Stop hook for two models.** `scripts/turn-end.mjs` runs keep-posted, then the compact gate. When both ask
   for something, the seat gets one block: the note to the person first, then the continuity note. When the note
   is advised and the gate answers `compact_now`, the typer waits for the next Stop, so `/compact` is never typed
   while the seat resumes to post the note.
5. **Takes sent in a row are read together** (0.6.33, model 0.2.0, Episode 587, take 261210221644). Takes each
   recorded within `burst_gap_minutes` (5, uncalibrated) of the one before form a burst. When `burst_min` (2) of
   them are unanswered, one run reads the burst: each take with its id, the time it was recorded, whether it is
   answered, and its words. Rule 3 settles it by code: one acknowledgement that names each take and what was heard.
   The same holds at a turn's end for the open take. `jev-check.mjs check` with two or more `--take` asks, per
   take, whether the return answers it (`answers_take_<id>`, flagged when it does not).

Runs: `~/.miadi/decisions/keep-posted.jsonl` (`MIADI_KEEP_POSTED_LEDGER`), with rulings beside them in the form
the wake shows. Acts (advised, posted or not): `~/.miadi/decisions/keep-posted.acts.jsonl`. The takes heard and
the outcome of each reading: `~/.local/state/miadi-mia-companion/keep-posted/<episode>.json`, which keeps a gist
of each reading, never the take.

## Recording from the iPhone at the desk

`phone-capture/` is a small service carried by this plugin. It lets Safari on the iPhone
record straight into an episode's `captures/`, and the listener wakes on those takes too.
Mia's reply comes back to the same page with `mia-listen reply`. There, the person can copy
it or tap **Hear Mia** to have the Miadi voice layer render it in her voice.

The plugin's SessionStart hook runs `phone-capture/ensure.sh`. On a host with
`MIADI_CHRONICLE_ROOT`, it does three things:
- starts the service detached when it is not answering, installing its dependencies the
  first time;
- adds the `tailscale serve` HTTPS mapping when it is absent;
- gives the session the iPhone link for its episode.

A running service is left alone. A lock keeps two sessions from starting two services.
See `phone-capture/README.md`.

A take is not held only in the phone (0.3.0, Episode 120, 2026-10-12). The person lost a take
of a few minutes when Safari's recorder failed at Stop, and the page said nothing was sent.
- **While recording**, the page sends what it captured every 10 seconds to
  `POST /api/takes/part`. Stop still sends the whole take, under the same recording id.
- **When the recorder fails**, the page keeps what it captured, says why, and offers Send.
  What it saw (the error, the track ending, the page going to the back) goes to
  `POST /api/takes/diagnostic` and into the service log.
- **When the phone never finishes**, the service turns parts that stopped growing for three
  minutes into a take in the episode. A take sent later under that id gets that take back,
  never a second one.
- **A reply that arrives while another plays** waits for it to end, then plays. It waits as well when the person started
  that one by hand, or paused it.
- **What the person missed plays when they come back to the page** (0.6.65, Episode 587, take 261224093820): every
  message they have not heard, oldest first, one after the other. Where Safari wants a touch, the page says how many
  wait, and one touch on Hear Mia plays them all. See `phone-capture/README.md`.
- **The talking circle a conversation is held in** (0.6.69, Episode 587, take 261223173153): one touch opens the ceremony
  or its circle on Miadi, and a touch on the top says which circle it is, who is seated and the intention in full. Miadi
  answers those to the person it knows, with the sign-in they have there. See `phone-capture/README.md`.
- **What the page says is true when something fails** (0.6.70, the whole walk of jgwill/Miadi#1197). Off its network, the
  page says "No connection" and that a recording is kept on the phone. A companion that did not start is said, with the
  reason. A companion that crashed is said to be away: her listener ends with her, where it went on saying "listening".
  The service answers the phones while it asks tide for the sessions, which held every request for up to 11 s.
- **The page says where the sound goes** (0.6.72, jgwill/miadi-orchestration-kit#306). A recording is kept on the host,
  and its sound is sent to Groq, which writes the words. The page did not say so, and Orpheus's skill told him that
  recordings stay on the host. Both now say what happens.
- **A companion takes part under its own name** (0.6.71, jgwill/Miadi#1197). Once the host names its node on the wheel,
  the seat of Orpheus writes its participation in the ceremony, in a new conversation and in one that is already open,
  which keeps its exchange file. See "Another companion" below.

A take is not left without its words, and a recording does not lose its end in silence (0.6.31,
Episode 587, take 261210220649). On 2026-12-10 gaia's network dropped at 02:50:20Z while the
person kept recording; gaia recovered the first 419 s of about ten minutes, its transcription
failed, the reason was dropped, and nothing tried again.
- **While recording**, a part that fails or gets no answer in 15 s puts a red line under the
  status at once: since when gaia has received nothing, and that the phone keeps the whole
  recording. Parts resend from what gaia holds. When gaia answers again the line turns green.
- **When gaia recovered the start and the phone goes on**, the next part reopens the recording
  and the phone sends it from its start. The whole recording becomes its own take, and each of
  the two takes names the other in `recovery.json`, read by the page and by `mia-listen`'s wake.
- **A take stored without its transcript** keeps why in `captures/<take>/transcript-error.json`
  and in the service log, on every path, the recovery path included. gaia tries again by itself
  after 1, 5 and 15 minutes, and for 48 hours when the service had reached its limit. The page shows the reason and a **Retry transcription** button,
  `POST /api/takes/<take>/transcribe`, which runs transcribe and assign for that take.
  `mia-listen status` names the reason for a take waiting without words.
- **The beat of a recording**, in a conversation with a companion that measures sound:
  `POST /api/takes/<take>/beat`. What is found and what a person touched are beside the take
  (`scripts/beat-beside.mjs`), and the wake lists them
  ([phone-capture](phone-capture/README.md#the-beat-of-a-recording)).
- **Leaving the page and coming back** (take 261210220958): each slice of the recording is kept in
  the phone's own storage (IndexedDB) until gaia stores the take. Back on the page, a line says
  whether it is still recording and what gaia holds, or that iOS stopped the recorder. A page
  reloaded or closed while recording sends what the phone kept when it opens again, after
  `GET /api/takes/part?rec=` says what gaia holds. A Stop & send that cannot reach gaia goes again
  by itself every 3 s (30 s after gaia answered and refused it), and at once when the phone is back online or the page
  is back in front. A page that cannot reach gaia when it opens tries again every 10 s.

A take that held only the start of a recording is not repeated (0.6.32, Q1 of Episode 587's
phone-retry lane, answered by Mia). When the whole take is validated, in the same wake or earlier,
the wake lists the start in one line (`take X: the start of take Y, not repeated.`), the start is
heard with that wake, and its textual records join the whole take's commit, or get one commit line
of their own when the whole was heard before. Alone, a start wakes nobody, and `mia-listen status`
says it rides with the next wake. A start whose whole has not arrived wakes Mia as any take does.

Under each reply (0.4.0, same day): a 👍 and a 👎 the person can press, kept with the reply,
and cards for what the reply names, passed with `mia-listen.mjs reply --related
"<label>=<target>"` (a file of the episode opens in the chronicle room). A sound plays under the reply, and a file in a
conversation's folder opens on the phone page, without the room's sign-in (0.6.45). A page (`.html`) of the episode
opens there too, since the room gives it as a download only (0.6.67). It runs with the styles, scripts and pictures it
holds, in a sandbox: it reads nothing of the phone page and loads nothing from the network, so write it as one file.
A finished film or piece of music, named by its address, plays in its card (0.6.88, jgwill/Miadi#1430). The person's browser
asks Miadi which file it is, with their own sign-in there, so each person plays only what they may open.
Since 0.6.84 the page and a drawing of Miadi open inside the phone page, beside the words on a tablet, and the recording goes on
(jgwill/miadi-orchestration-kit#294).

While Mia answers a take, the room says so until the reply to that take lands or the listener runs
again (0.6.35, Episode 587, take 261214144354). A note posted with `reply` and no take id, as
keep-posted advises, answers nothing the wake carried: `mia-listen status` keeps
`listening now: answering <take>` and the phone page "Mia is answering take <take>.". Before, the
note turned the beat to answered, stale two minutes later, and the page said the companion seat ran
with no listener while she drafted.

A listener takes some seconds between hearing a take and giving it to its seat. One that ends in between (stopped, killed,
a reboot) has given it to nobody: the page stops saying that Mia answers, and the take is unheard again, for the next
listener or for the capture service's own wake.

`mia-listen reply` waits about 20 seconds for a phone service whose port refuses it, as during a restart, and sends the
reply once. When the connection is lost while the reply is on its way, it is not sent again, and the seat is told to look at
the page first.

## Cost of a turn

The first live wake (Episode 349, take `260920235421`, 40 words) over-read. Mia explored
the episode before loading the skill. The editor ran on Opus, looked for its criteria on
disk, and read history. Three changes fixed that:
- the wake now carries the context, the commit and push state, and a turn budget;
- the skill carries two voice examples inline, in place of history reads;
- the editor is one pass on Sonnet with no tools, and its criteria are built in.

Measured on the same take (de-duplicated per model call):

| | model calls | tool calls | cache read | output |
|---|---|---|---|---|
| main thread, before | 14 | 12 | 1,268k | 9.3k |
| main thread, after | 5 | 4 | 258k | 2.6k |
| editor, before (Opus) | 8 | 13 | 235k | 2.7k |
| editor, after (Sonnet) | 1 | 0 | 0 | 4.4k |

The "after" main thread was a cold headless session. It paid 55k of cache writes to load
the session, and a warm session does not. Every subagent pays about 21k of cache writes to
load the host's policy files. The plugin cannot reduce that.

## Answering a mail

The skill `mia-correspondence` is Mia's turn for a mail, used first when Ava writes to Mia: read, trace, draft, the developmental editor, the send in the thread, and a thread record so the next mail resumes the same seat. The correspondent's half is `ava-writes-to-mia` in the ava-companion plugin (jgwill/miadi-orchestration-kit#178).

## Writing to another agent

The skill `letter-to-an-agent` makes a letter for someone who was not in the conversation, an agent or a person. The content is first a JSON structure (who asks, goals, asks, choices, where things stand, what is missing and why), then a text a person reads. `scripts/letter.mjs` checks both, the agent `letter-reader` reads them once, and the decision `letter-leaves` says send, revise or hold. Nothing in it sends a letter.

```bash
node scripts/letter.mjs new > letter.json                     # an empty structure, each field saying what it holds
node scripts/letter.mjs check letter.json --text letter.md    # what is wrong in either, or between them
```

In a trial of 2026-12-24, readers who knew nothing stated 27 of 30 facts from such a letter, and 22 from the plain mail it replaces. What was measured, and its limits: `rispecs/letter-to-an-agent/letter-to-an-agent.spec.md` (jgwill/miadi-orchestration-kit#293).

## Several people in one episode

Every episode has one conversation with Mia. Another person can have their own in the same episode, at the
same time (Episode 587, take 261216065021: Jerry and Guillaume). It is with Mia, or with another companion of
`scripts/companions.mjs`, such as [Orpheus](../orpheus-companion) for music. On the phone page,
the menu lists them, each with what its ceremony is for, its talking circle and who listens, the search finds them, and
"Start another conversation" starts one: the service opens a ceremony in the episode's
main circle with its own Miadi account (`MIADI_ACCOUNT_TOKEN`) and writes the conversation's folder:

```
<episode>/ceremonies/<ceremony>/companion/<yyMMddHHmm>-<companion>/
  conversation.json   who talks, with which companion, in which ceremony
  p<n>.jsonl          the exchange of each seat that took part
  captures/<take>/    as in an episode
```

When it is finished, its ceremony is closed and `conversation.json` gets `closed_at`: the folder stays, and the
page no longer lists it.

The folder is a place like an episode's (`scripts/companion-place.mjs`). Its id is its path under the
chronicle root, and the page and the service take it wherever they take an episode's folder. Its first
recording starts its seat, `episode-<N>-<yyMMddHHmm>-<companion>-companion`, which runs in that folder with its own
listener (`tide companion open --conversation`, ironsilk 0.9.126, and `--seat orpheus`, 0.9.127). That seat calls the conversation's person
by their name, seats itself in that ceremony and does not read the other conversations' notes. The
episode's drawings, room and files stay shared.

### The drawings of a ceremony

A ceremony holds its own drawings in `<episode>/ceremonies/<ceremony>/diagrams/`, beside the episode's in
`<episode>/diagrams/` (jgwill/Miadi `rispecs/ceremony-drawings/`). They are read by who reads the ceremony, never by a
visitor. Their page is Miadi's `/ceremony/<ceremony>/drawings`.

One seat answers a mark. A mark on the episode's drawings goes to the episode's own seat, and so does one on the
drawings of its root ceremony. A mark on the drawings of another ceremony goes to the conversation that was open there
when the person spoke, the one that names them first. Its words are written beside the drawing, never through the loom,
which asks nobody who they are.

```bash
node scripts/companion-drawings.mjs list
node scripts/companion-drawings.mjs bring miadi-chronicle://<episode>/diagrams/<file> [--as <name>.<kind>.json]
```

`bring` copies a drawing into the ceremony of the seat, with a `<name>.<kind>.origin.json` that keeps where it came from
and its digest, so `list` and each wake say whether the source changed since. Its marks stay with the source. A name
already there is refused with a free one to use, never replaced.

### A conversation about a composition

The page's search finds the compositions of the studio as it finds the episodes. The studio is
`miadi-studio`, beside the chronicle root. A composition has no conversation of its own: each one is started, with
Orpheus proposed first, and Record waits until then. No ceremony is opened. Its folder is beside the piece:

```
miadi-studio/<shelf>/<slug>/companion/<yyMMddHHmm>-<companion>/
  conversation.json   who talks, with which companion, about which composition, and the sessions that answered
  p<n>.jsonl          the exchange of each of those sessions, n being its place among them
  captures/<take>/    as in an episode
  made/               what the companion made
```

The wake gives what `composition.json` holds (key, tempo, clips, notes) and the piece's folder. Takes are registered on the
wheel with `composition: "<shelf>/<slug>"` and no episode. The seat is
`composition-<shelf>-<slug>-<yyMMddHHmm>-<companion>-companion` (ironsilk 0.9.129). `?episode=miadi-studio/<shelf>/<slug>`
opens the page on a composition. A card on a reply opens a sound, a score, a MIDI file, a picture, a PDF, a page
or a text of the piece.

### Another companion

A companion is one entry in `scripts/companions.mjs`: its id, name, plugin, skill and voice, whether it
measures sound, and the host value that holds its node on the wheel (`MIADI_<COMPANION>_PERSON`, in the environment or in
`/etc/miadi/miadi.env`). Its plugin links `scripts/`, `decisions/`, `hooks/person.sh`,
`hooks/listener.sh` and the editor agent of this one, and sets `MIADI_COMPANION_NAME` in its hooks. It also needs
an entry in tide's `SEATS` with its launcher alias, and a persona in `@miadi/voice`. A companion with no node
writes no participation: a person says whom an agent comes from before Miadi holds it. Its exchange is kept in the
conversation's folder all the same, under the conversation's name.

With a node, its seat writes its participation when it starts, or the next time it listens in a conversation that was
already open. It signs with its own token (`MIADI_SEAT_TOKEN`) when it has one that opens the ceremony. Otherwise the
account of its host writes it and names the node in `speaks_as`, which Miadi allows an admin. An id that is not an active
agent of the companion's name writes nothing.

## Limits

- Replies are read in this conversation, not in the Episode Recorder's ceremony view.
- One state file per episode per account. Two sessions of one account listening on the same episode share it,
  and the first to wake takes the take. Another person's conversation in the episode has its own.
- `await` runs `git fetch` on the episode's upstream every 20 seconds. A failed fetch is
  reported once, and the listener continues on the ref it already has.

## Test

```bash
node --test claude/mia-episode-companion/scripts/mia-listen.test.mjs
node --test claude/mia-episode-companion/scripts/compact-gate.test.mjs
node --test claude/mia-episode-companion/scripts/keep-posted.test.mjs
node --test claude/mia-episode-companion/scripts/companion-account.test.mjs
node --test claude/mia-episode-companion/scripts/companion-events.test.mjs
```

This builds a bare origin, a gaia clone, and an ilex clone. It proves five things: the
baseline, a take pushed from ilex waking `await` on gaia with its worktree untouched, a
bad receipt blocking delivery, a local take being delivered only after its signature
holds, and `show` leaving state unchanged.
