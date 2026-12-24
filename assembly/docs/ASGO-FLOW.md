# The ASGO flow, from the first prompt to the media page

♠️ Nyro (A4), session `a4-asgo-flow-traceability-261212` on eury, 2026-12-12.
Status: **proposal**. Nothing here is a standing rule until Gérico says so. Read with
`RAPPORT.md` (what was checked, and how) and `proposals/` (drop-in texts for each owner).

Sources read for this document, all on 2026-12-12:

- the published flow page (unlisted, its link is kept by Sugi): its 8 steps, read from the page's data;
- `Gerico1007/assembly-teams` at `f213dc2` on eury: `shell/asgo.sh`, `bin/asgo-notify`, `bin/asgo-watch`, `bin/assembly-manifest`, `docs/launchers-vision.md`;
- `~/.miadi/session-registry.jsonl` (145 lines), `~/.miadi/primers/`, `~/.miadi/asgo-notify.log`, the Claude transcripts under `~/.claude/projects/`;
- the A1 Ariane archive in `Gerico1007/sugi`, `sessions/2026-12-11-a1-ariane-utile/` (commits `5b4c69de` and `339e0445`);
- the published A1 and A2 report pages under `media.gmusicassembly.com/briefs/`;
- `nyro-assembly/r2-media` 0.1.1 README;
- the earlier spec of the same mechanic, `rispecs/orpheus-facilitation-ceremony/` in jgwill/miadi-orchestration-kit#221 (open, not merged);
- the companion: `mia-episode-companion` 0.6.34 (installed on eury), its `phone-capture`, `tide companion`, and the Miadi app page `/chronicle/<episode>/companion`.

Not read: the `archive_protocol` skill and `publish-brief.sh`/`brief2html.py`. They live in
Sugi's workspace on Muse (`~/workspace/...` there), which eury cannot reach. What this document
says about them comes from what they produced: the sugi archive and the published pages.

---

## 0. The invariant

**One session name is the key, and the human's origin prompt is the first record of every layer.**

Every layer (registry line, primer, transcript, side chat, report, archive, page) names the
session, and every layer that holds a conversation starts with the origin prompt, quoted from
the same bytes. The Markdown on eury (primer, brief, report) and the origin chat in Muse are the
truth. The side chat, the archive and the page are views of them, and each view cites what it
was built from by hash.

The rest of this document is that invariant applied step by step.

---

## 1. The flow, eleven steps, and the trace each one leaves

The published page has 8 steps. Three are split or added here because each leaves its own trace:
the origin prompt (S1), the human in the loop (S7), and the archive (S10).

| step | who acts | where | trace it leaves | read on 2026-12-12 |
|---|---|---|---|---|
| **S1 Ask** | Gérico, typed or dictated | Muse, the Messenger-watcher chat | the message: `chat_id`, `message_id`, `seq`, `occurred_at` | in Muse only. Ariane: `5aaae98d…`, 21:51:13 |
| **S2 Mission** | Sugi, or Gérico himself in a terminal | Muse → eury | `~/.miadi/primers/<session>-<utc stamp>.md` (the first message, mode 600), and for bigger work `~/.agents/briefs/<session>/BRIEF.md` | primer present for both sessions checked |
| **S3 Launch** | `asgo` / `asgox` (`asco`) / `asgoh` (`ashe`) → `mct new --remote` | eury | tmux session; registry line; Claude session id chosen before launch; `.sent` marker when the primer is pasted; transcript `~/.claude/projects/<cwd>/<id>.jsonl`; Remote Control link in its `bridge_status` line | yes |
| **S4 Bell** | `asgo-notify` (background, fail-silent); `asgo-watch` every minute as safety net | eury → Muse Mail | one deduped registry line; mail `[asgo] <session>` (`[asco]`, `[ashe]`); `~/.miadi/asgo-notify.log`; outbox when mail is down | yes. Ariane: registered 21:52:26, mail sent 21:52:28 |
| **S5 Hear and verify** | Sugi: the `veille-asgo-asco` cron every 5 min, or the brain that launched | Muse, SSH to eury | watermark `~/workspace/asgo-watch/last-bell.txt` (Muse); SSH `tmux list-sessions` | from the flow page, not seen |
| **S6 Side chat opens** | Sugi | Muse | chat titled `<glyph> <session>`; opening message; binding in `~/workspace/asgo-handles/bindings.json` (Muse) | Ariane: opened 21:52:48, 22 s after launch |
| **S7 Work, human in the loop** | the seat works; Gérico speaks in the side chat; Sugi relays into tmux | eury, Muse | seat transcript; side chat messages; each relay arrives as a user turn in the transcript | Ariane: feedback 23:01, relay about 23:03 |
| **S8 Follow-up checks** | one-shot cron set by Sugi, sized to the ask (5, 15 min, longer) | Muse, SSH to eury | a message in the side chat per check (pane state, files, links tested) | Ariane: 22:10, 22:27, 22:41, 22:51, 23:11 |
| **S9 Report and page** | the seat writes `RAPPORT.md`; Sugi runs `publish-brief.sh` | eury → Muse → R2 | `RAPPORT.md`; page at `media.gmusicassembly.com/briefs/<sha256-16>/<name>.html` (r2-media puts the content hash in the key, so a link always names the same bytes) | A1, A2 pages HTTP 200 |
| **S10 Archive** | Sugi, archive protocol | Muse → `Gerico1007/sugi` (private) | `sessions/<date>-<slug>/`: `verbatim.json`, `session.md`, `graph.json`, and since 2026-12-12 `origin-prompt.json`; a commit | Ariane: `5b4c69de` then `339e0445` |
| **S11 Close** | the follow-up cron ends itself; the seat stays until someone closes it with its record | Muse, eury | last side-chat message with the closing photo; tmux session state | Ariane: seat still alive on 2026-12-12 |

### What the Ariane run shows about S1 → S6

Times from the registry, the notify log, the transcript and the archive:

```
21:51:13  Gérico's prompt, Messenger-watcher chat        (origin-prompt.json, seq 74193)
21:52:26  asgo launch, registry line, primer stamp       (registry line 143, primer 20261212025226)
21:52:28  bell mail sent                                 (asgo-notify.log line 293)
21:52:34  Remote Control link written                    (transcript bridge_status)
21:52:48  side chat opens with JamAI's message           (verbatim.json seq 74197)
```

The side chat opened 22 seconds after launch, faster than a 5-minute cron. The brain that
launched the session also opened its thread. So there are **two paths to a side chat**:

- **Path L, Sugi launches.** She holds the origin prompt in her context when she opens the thread.
- **Path T, someone launches in a terminal.** The bell wakes the `veille-asgo-asco` cron, which
  has a fresh context and has never seen the origin prompt.

In the Ariane run the origin prompt was in Sugi's context and still did not reach the side chat.
The primer she wrote paraphrased it ("Mission de Gérico, 2026-12-11 au soir : harmoniser…").
`verbatim.json` therefore starts with JamAI's opening, and the prompt was restored the next day as
a separate layer.

---

## 2. The opening rule

### The rule (proposed)

Every session side chat opens with one message holding, in this order:

1. **Title** `<glyph> <session>`, the glyph of the team (🎸 A1, 🌳 A2, 🌿 A3, ♠️ A4, 🧵 A5).
2. **Name and handle**: the session name, and the engine handle with its direct link. Claude:
   Remote Control name and the `claude.ai/code/session_…` link. Codex: the thread id. Hermes: the
   session source. This is the handle rule Gérico set on 2026-12-11 at 22:32 and 22:33.
3. **The responsible agent's audio intro**, in that agent's voice, with its words written above the
   player, the agent's picture beside it.
4. **Gérico's origin prompt, quoted verbatim**, followed by one source line:
   `Gérico, <chat name>, <date and time>, typed|dictated · sha256 <first 12>`.

### How it works mechanically

**Who writes the opening.** The brain's side-chat opener: today Sugi, either in the chat where
she launched (Path L) or in the `veille-asgo-asco` cron (Path T).

**Where the words come from.** Always from the primer on eury, never from memory. One source
serves both paths:

1. When a mission is composed, the composer puts the origin prompt in the primer as its own
   section (format below), copied from the origin message, with the message's ids.
2. When Gérico launches by hand with a first message, that first message is the origin prompt.
3. The opener reads it back with `asgo-trace <session>` over the SSH it already uses to verify the
   tmux session. The trace gives the words, their sha256, the handle and the Remote Control link
   in one JSON. The bell mail does not carry the words, and it should not: mail is a weaker
   channel than the SSH read.

**Primer format.** A section whose heading contains "origin prompt", the words in a fenced block,
reading notes after it:

````markdown
## Origin prompt

- speaker: Gérico
- given in: Messenger-watcher, 2026-12-12 21:3x, message <id>
- mode: dictated

```text
Okay, so let's test that new functionality. …
```

Reading notes (not his words): "Nairobi" is the dictation of Nyro.
````

`asgo-trace` also reads the two forms already in use: a blockquote, or a first paragraph in
straight quotes (this session's primer). A primer without such a section has no origin prompt,
and the trace says `"present": false`. A paraphrase never counts.

**How it survives into `verbatim.json`.** The opening is the side chat's first message, so the
archive's chronological export starts with it. It is an assistant message quoting the human,
which is weaker than the human's own message. So the archive protocol keeps both:
`origin-prompt.json`, copied from the origin chat itself, is layer 0, and it checks that the
three copies are byte-identical: origin message, primer section, side-chat quote. A mismatch is
written in `session.md` and left as found. Nothing is rewritten.

**When the prompt was given by voice.** The words are the transcript the origin chat received,
as received: filler words, repetitions and misheard names stay ("euh", "Nairobi"). The mode says
`dictated`. What the composer understood goes in reading notes, apart from the words, the way
this session's mission did for "Nairobi". If the chat kept the audio, its link may be added, but
the audio is Gérico's voice on a public bucket, so that is his decision (Q3).

**What is not an origin prompt.** Instructions given later in the side chat (Ariane's "more plain
chords" at 23:01) are steering. They belong to the interaction record (section 3), not to the
opening.

### This session is the first test

The primer of `a4-asgo-flow-traceability-261212` carries the origin prompt in its own section.
`asgo-trace` extracts it: 2 520 characters, sha256 `2b24f91c65bb…`, with Sugi's note on "Nairobi"
kept apart. The same words are in `origin-prompt.json` in this folder. Whether this session's side
chat opened with the same bytes can only be checked in Muse: Sugi compares the quote in the
opening with that hash.

---

## 3. Traceability

### The identifiers that bind the layers

| identifier | made at | lives in | binds |
|---|---|---|---|
| session name | S2/S3 | everywhere | the key of every layer |
| origin message id, chat id | S1 | Muse | the human's words to their source |
| origin sha256 | S2 | primer, opening, `origin-prompt.json`, page | the three copies of the words |
| primer sha256 | S2 | eury | the mission as the seat received it |
| Claude session id / Codex thread id / Hermes source | S3 | registry | the seat to its engine |
| Remote Control name and link | S3 | registry (once X1 lands), transcript | Gérico to the seat, from his phone |
| side chat id | S6 | Muse `bindings.json` | the thread to the seat (H2 of #221: Muse chooses it, so it must be recorded) |
| report path and sha256 | S9 | eury | what the page was built from |
| page URL (`<sha256-16>` in the key) | S9 | R2 | the page's exact bytes |
| archive commit | S10 | `Gerico1007/sugi` | the whole record |

### One JSON per session: `assembly.session-trace.v1`

`tools/asgo-trace` (prototype in this folder, 14 tests) writes the half eury knows: registry line,
handles, Remote Control link, primer and its hash, origin prompt and its hash, transcript path,
brief and report folders, whether tmux holds the session. It leaves a `brain` object for the half
only the brain knows:

```json
"brain": {
  "side_chat": {"id": "…", "title": "🎸 A1-…", "opened_at": "…", "first_seq": 0, "last_seq": 0,
                "opening_origin_sha256": "…"},
  "archive": {"repo": "Gerico1007/sugi", "path": "sessions/…", "commit": "…"},
  "pages": [{"url": "https://media.gmusicassembly.com/briefs/<sha16>/<name>.html",
             "built_from": {"RAPPORT.md": "<sha256>", "origin-prompt.json": "<sha256>"}}]
}
```

The archive protocol saves the completed trace as `trace.json` beside `verbatim.json`.

### What the final media page must contain

Today's pages hold: navigation cards, Listen (audio with its words), a picture, the report's
sections, a dated status note. The ceremony page adds three sections and keeps the rest:

1. **Origin prompt.** First after the navigation. The words verbatim, the source line, the reading
   notes visibly marked as not his words.
2. **The brief.** `BRIEF.md` when one exists. Otherwise the mission as the seat received it (the
   primer), because that was the brief.
3. **The report**, as today.
4. **How the session was steered.** The human-in-the-loop record: one line per human turn, follow-up
   check, relay and decision, with time, who, what, and a link to its evidence. This is the
   chronology the archive's `session.md` already writes (Ariane's has 15 entries), as data
   (`interaction.json`). The verbatim stays in the private repo.
5. **Trace footer.** Session name, handles, origin hash, report hash, archive commit.

A section whose source file is absent says "not recorded" instead of disappearing, so a missing
layer is visible.

**Order that follows from this:** report verified (S9) → archive (S10) → page built from the
report and the archive's layers → the page URL written back into the archive with a second commit.
A page made at S9, before the archive, is a report page. The ceremony page is made after S10.
r2-media gives each its own link, and the first link keeps naming its first bytes.

---

## 4. The brain: what Muse-as-Sugi does, as an interface

Each act below is a port. Another brain plugs in by doing the same act with the same input and
output. "Today" is how Sugi does it in Muse, from the flow page, the Ariane archive and the
mission briefs. "Portable" is the part that needs no Muse.

| act | input | output | today in Muse | portable form |
|---|---|---|---|---|
| **B1 Receive the ask** | Gérico's message | origin message with ids | Messenger-watcher chat | any chat or capture that keeps message id, time and mode |
| **B2 Compose and launch** | origin message | primer with origin section; `BRIEF.md` for big work; `asgo …` run on eury | Sugi writes, runs `asgo` by SSH | the primer format; `asgo` over SSH |
| **B3 Hear the bell** | `[asgo]` mail | a session to open | `veille-asgo-asco` cron, Muse Mail, watermark | read `~/.miadi/session-registry.jsonl` by SSH, or the mail |
| **B4 Verify** | session name | alive or not | SSH `tmux list-sessions` | `asgo-trace <session>` → `alive` |
| **B5 Open the thread** | trace JSON | side chat with the opening (section 2) | Muse chat API, persona picture and voice | a conversation surface that can be named and hold audio |
| **B6 Record the binding** | side chat id | `side_chat` in the trace | `bindings.json` in Muse | a line on eury (X7 of #221) |
| **B7 Relay** | a human turn in the thread | text typed into the seat | SSH `tmux send-keys` | the same; or `tide schedule add` (types only at an empty prompt) |
| **B8 Follow up** | session, cadence | one check per tick, posted in the thread | Muse one-shot cron | any timer: Claude `ScheduleWakeup`/cron, systemd, `tide schedule` |
| **B9 Publish** | `RAPPORT.md`, archive layers | page URL | `publish-brief.sh`, `brief2html.py` (stdlib), r2-media, TTS | the same scripts on any host with R2 keys; the TTS is the only engine-specific part |
| **B10 Archive** | the thread, the trace | `sessions/<date>-<slug>/` + commit | archive protocol, `chat.read_messages` export | the layer format is portable; the export is Muse's |
| **B11 Close** | last check | closing message, cron removed | Muse | any |

**Muse-specific:** the chat surface and its API (creating a side chat, choosing its id,
`chat.read_messages`), Muse Mail, Muse's cron, the persona voices and pictures as Muse plays them,
and the files kept in Sugi's workspace (`bindings.json`, `last-bell.txt`, the archive and publish
scripts).

**Portable today:** everything on eury (launchers, registry, primers, bell, watcher, transcripts),
SSH, tmux relay, r2-media, the archive's layer format, and with this proposal the trace JSON and
the primer's origin section.

**What a second brain must not lose:** the origin prompt's ids and words (B1), the binding (B6),
and the rule that a relay is one instruction, its files, and what must not be done (#221, 03).

The flow does not depend on Muse once two things move out of Sugi's workspace: `publish-brief.sh`
with `brief2html.py` (to `assembly-teams` or the r2-media repo), and the archive protocol's text
(to `Gerico1007/sugi/skills/`, where other skills already sit).

---

## 5. The companion, the side chat's twin

The side chat is Sugi watching over one session for Gérico. Mia's team builds the same relation
as the **episode companion**: a Mia seat bound to a Chronicle episode, which the person talks to by
voice, and which keeps the whole conversation in the episode.

| in the ASGO flow | in the companion | on eury today |
|---|---|---|
| side chat `<glyph> <session>` in Muse | the conversation page `/chronicle/<episode>/companion` in the Miadi app | app on `127.0.0.1:3335`, page answers 200 for episode 590 |
| Gérico's voice message in Messenger | a take recorded in iPhone Safari, `phone-capture` | `127.0.0.1:8771`, tailnet `:8443` listening |
| Sugi (the brain in the thread) | Mia, a Claude Code seat with `mia-episode-companion` | plugin 0.6.34 installed, user scope |
| bell mail → cron opens the thread | `tide companion open --episode <N> --brief <file>` opens the seat | `tide` installed; dry run by default |
| first message / primer | `--brief <file>`: the handoff the seat reads first | the primer or `BRIEF.md` can be that file |
| follow-up cron | event-driven: a take wakes the seat (`mia-listen await`; `companion-wake` every 30 s through `tide schedule add`) | no timed check of a work seat exists |
| relay into the work seat | the seat drives forks ("the forks it drove" on the page) | `session-fork` skill |
| archive in `Gerico1007/sugi` | the exchange in `ceremonies/<id>/companion/p<n>.jsonl` in the episode | episode vessels under `$MIADI_CHRONICLE_ROOT` |
| key: the session name | key: the episode (and the ceremony participation) | an ASGO session carries no episode yet (X2, X3 of #221) |

The two differ in one place that matters: **the side chat is keyed by session, the companion by
episode.** To try an ASGO mission in the companion, the mission needs an episode.

### What Gérico needs in Muse to keep doing it today

Already there: SSH to eury, `veille-asgo-asco`, Muse Mail, `bindings.json`, the follow-up rule,
the archive protocol, `publish-brief.sh`. To add:

1. the opening rule in Sugi's `~/AGENTS.md` (`proposals/opening-rule.md`);
2. the origin section in every primer Sugi composes (same file);
3. `asgo-trace` on eury, so the opener reads words, hash, handle and link in one call (`tools/`);
4. the archive protocol's addendum (`proposals/archive-protocol-addendum.md`);
5. the three page sections in `publish-brief` (`proposals/publish-brief-sections.md`).

### What Gérico needs to try it with the companion

On eury, checked today:

| piece | state |
|---|---|
| `mia-episode-companion` plugin | installed, 0.6.34 |
| `phone-capture` | listening on 8771 and 8443 (started by `ensure.sh`, its systemd unit is inactive) |
| Miadi app (voice layer, conversation page) | running on 3335 |
| `tide companion open` | installed |
| `MIADI_CHRONICLE_ROOT` | set, `/srv/miadi/episodes/miadi-chronicle`. This account only drops files there; William's agent commits |
| `MIADI_ACCOUNT_TOKEN` | set |
| `MIADI_MIA_COMPANION_PERSON_NAME` | **unset**: Mia says "the person" |

A trial, step by step, once Gérico picks the episode (Q5):

1. `export MIADI_MIA_COMPANION_PERSON_NAME=<the name he wants Mia to use>`.
2. `tide companion open --episode <N> --brief ~/.agents/briefs/<session>/MISSION-RECUE.md`, read the
   plan, then again with `--run`.
3. Open the host's `phone-capture` address (its tailnet name, port 8443) on the iPhone, choose the episode, speak the
   origin prompt as the first take. That take is the origin prompt, recorded with its audio, its
   transcript and its receipts: the companion keeps the human's first message by construction.
4. Watch the conversation at `http://127.0.0.1:3335/chronicle/<N>/companion` on eury.

Not checked: whether the companion page can show a work seat's follow-up checks, and whether a
Mia seat may type into an Assembly seat. Those are the two pieces the side chat does today that
the companion does not yet do.

---

## 6. The components as one map

| component | lives | owner | step | trace |
|---|---|---|---|---|
| `asgo`, `asgox`/`asco`, `asgoh`/`ashe` | `assembly-teams/shell/asgo.sh`, sourced from `~/.bashrc` | Gérico | S3 | tmux, registry |
| `mct new --remote` | `@miadi/chronicle-tui` 0.28.1 installed on eury | William | S3 | tmux, Remote Control |
| team table | `~/.config/assembly/teams.json` | Gérico | S3 | – |
| primers | `~/.miadi/primers/`, written by `mct`, which pastes the first message and leaves `.sent` or `.failed` beside it | William (`mct`) | S2, S3 | primer, `.sent` |
| `asgo-notify` | `assembly-teams/bin/` | Gérico | S4 | registry, mail, log |
| `asgo-watch` | `assembly-teams/bin/`, systemd timer each minute | Gérico | S4 | registry (`watcher`) |
| `email-notify` / `sugi-notify` | `assembly-teams/bin/` | Gérico | S7, S9 | `[notify]` mail |
| `veille-asgo-asco` | Muse cron | Sugi | S5, S6 | watermark |
| follow-up cron | Muse, one-shot per session | Sugi | S8 | side-chat messages |
| `bindings.json` | Muse workspace | Sugi | S6 | side chat ↔ session |
| `asgo-trace` | **proposed**, prototype in `tools/` | Gérico | S5, S6, S10 | `assembly.session-trace.v1` |
| `publish-brief.sh`, `brief2html.py` | Muse workspace `~/workspace/briefs-html/` | Sugi | S9 | page URL |
| r2-media | npm `r2-media` 0.1.1, repo `nyro-assembly/r2-media` | Nyro | S9 | content-addressed links |
| archive protocol | Muse workspace `~/workspace/custom-skills/archive_protocol/` | Sugi | S10 | `Gerico1007/sugi/sessions/` |
| episode companion | `mia-episode-companion`, `phone-capture`, `tide companion`, Miadi app | Mia's team (William) | the twin of S5 to S10 | ceremony exchange |

---

## 7. Proposals

| code | proposal | owner | state |
|---|---|---|---|
| P1 | `remote_name` keeps the session name for Claude seats (X1 of #221) | Gérico, `assembly-teams` | **done on a branch**, tested, not pushed, not live |
| P2 | `asgo-trace` joins `assembly-teams/bin/` | Gérico | prototype and 14 tests here |
| P3 | the primer's origin section | Sugi's mission composer | `proposals/opening-rule.md` |
| P4 | the opening rule | Sugi's `~/AGENTS.md` | `proposals/opening-rule.md` |
| P5 | archive protocol: layer 0, three-copy check, `interaction.json`, `trace.json` | Sugi | `proposals/archive-protocol-addendum.md` |
| P6 | page: origin, brief, steering record, trace footer; built after the archive | Sugi (`publish-brief`) | `proposals/publish-brief-sections.md` |
| P7 | move `publish-brief` and the archive protocol text out of Muse's workspace | Gérico, Sugi | named here, not started |

Decisions held for Gérico are in `RAPPORT.md`, Q1 to Q6.
