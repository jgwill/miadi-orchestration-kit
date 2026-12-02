# The record a session leaves: the session inventory as a proposed schema

Part of [SPEC.md](./SPEC.md). **Proposed, for the circle of Episode 583 (miadi-chronicle://583).** This page is apart from RS1: the circle can take RS1 without it. Its drawing is in [`session-types.erdf.json`](./session-types.erdf.json): ten entities and nineteen relations, each marked "Review of 2026-11-30".

Written on 2026-11-30 by the T8 review seat `t8-code-rs1-review-relations-2611300916` (miadi-tmux://mia@gaia:t8-code-rs1-review-relations-2611300916), at Guillaume's request through the factory mail seat.

## The request

Guillaume, 2026-11-30, verbatim:

> miadi-tmux://mia@gaia/gaia-t1-mino-2611292145 is where Mino had work on the session inventory that should be studied as part of the work we will do in the Medicine-wheel because session inventory that he started doing probably into /home/mia/workspace/.mino with its charts will affect also the @app/stc-monitor/  @config/stc-workspaces.json  because charts needs relations to session and ceremony or something like it... [...] I think the schema of that inventory could be abstracted as proposed schema as part of the whole process.

## Whose work this is

The session inventory is Mino's work, the T3 witness seat. This page reads it and changes nothing in it.

| what | where | how it was read |
|---|---|---|
| The schema | `/home/mia/workspace/.mino/session-inventory/SCHEMA.md`, version 1.0.0, in miadisabelle/workspace at `543945b` | whole, 461 lines |
| The records | 648 files `*.json` beside it. 631 are named by a session id, 17 otherwise | counted with `jq`, part by part |
| The writers | `claude/miadi-witness/scripts/inventory.mjs` and `free-host.mjs` in this kit, and `/inventory-exit` of `miadi-session-observability` | read |
| The seat | `/src/_sessiondata/abd7ba82-f029-4243-93fb-72b7de8537e5/MINO.md` | sections 13c and 16. The rest was not read |
| Its issues | miadisabelle/workspace#73 (the schema) and jgwill/Miadi#1138 (the factory side), both opened by the seat `gaia-t1-mino-2611292145` on 2026-11-30 | whole |
| A relative | jgwill/Miadi#1149, opened by the factory mail seat on 2026-11-30: a decomposition that knows its ceremonies and sessions | whole |

The factory mail seat counted 650 records at 09:10 EST. This page measured 648 at 09:25 EST.

## Current reality: what the records carry

P means a part of the record. A count is the number of records, out of 648, that carry the part with a value.

| part | keys of the record | records | entries |
|---|---|---|---|
| P1, identity | `session_id` | 645 | |
| | `tmux_session_name` | 584 | |
| | `team` | 622 | |
| | `binding`, a copy of the latest binding line | 619 | |
| | `binding.launch_alias`, not empty | 494 | |
| | `host` | 3 | |
| P2, ceremonies | `ceremonial_relations[]` with one entry or more | 22 | 36 |
| P3, charts | `chart_steps[]` | 69 | 83 |
| P4, missions | `missions[]` | 35 | 56 |
| P7, decompositions | `pde` | 34 | |
| P5, how it ends | `exit` | 1 | |
| | `suspension` | 10 | |
| | `rest` | 69 | |
| | `closed` | 51 | |
| | `disposition`, a proposed ending and a decided one | 219 | |
| P6, how it is kept | `standing` | 2 | |
| | `companion` | 3 | |
| | `elder` | 5 | |
| | a draft record | 0 | |

### P1. Identity: session id, tmux name, host, team, launch alias

One real record, reduced to this part:

```json
{
  "session_id": "e88f1ca8-a056-472c-add2-4f780ddebab2",
  "tmux_session_name": "t8-decision-kind-261116-2611160328",
  "team": "T8",
  "binding": {
    "at": "2026-11-30T04:51:23.484Z",
    "event": "session.end",
    "source": "prompt_input_exit",
    "launch_alias": "claudeissue",
    "tmux": { "session": "t8-decision-kind-261116-2611160328", "pane_id": "%177" },
    "names": ["t8-decision-kind-261116-2611160328"],
    "team": { "id": "T8", "source": "name" }
  }
}
```

Set against RS1:

- **The same.** The session id identifies the session, and the tmux name does not (K6). The team and the alias are the binding line's (K3).
- **It differs: which line.** K4 reads a session's type from its latest `session.start` line. The record copies the latest line of any event: `session.end` in 406 records, `session.start` in 189, `session.rename` in 23, `session.observed` in 1.
- **It differs: no `argv`.** The record's copy keeps `at`, `event`, `source`, `launch_alias`, `tmux`, `names` and `team`. The binding line also holds `argv`, `host`, `agent`, `account_person` and `episode`, and the copy drops them. 158 records record `claudeyolochronicle`, the one name that covers three loads (M4), and the record cannot tell them apart.
- **It differs: the last launch, not the first.** The 20 records named `episode-<n>-mia-companion` all record `claudeissue`, the alias of their last resume, and none records a companion alias (M7).
- **What K4 gives when it reads a record.** Of 648 records, 150 read exactly one of the 30 proposed session types. 89 read two or three types that only `argv` tells apart. 24 carry a team and an alias that no proposed type has. 385 carry no pair: no team from T1 to T9, or no alias.
- **Host.** Three records carry `host`: `eury` twice and `ilex` once. So the folder holds sessions of more than one host, and the other 645 records do not say which. The binding line holds the host, and the record's copy drops it.

### P2. `ceremonial_relations[]`, set against RS1's participation per (session, ceremony)

70 records carry the key. 22 have entries, 36 in all: 17 name a ceremony, 15 distinct ceremonies, and 19 name a circle that holds no ceremony. Nine records name one ceremony, four name two, and nine name circles only.

| `relation` | entries | means, in the schema's words |
|---|---|---|
| `recorded` | 20 | "the record already named it" |
| `spoke-in` | 8, in 6 records | "the session itself says it spoke or wrote a diary entry there" |
| `held-by-episode` | 5 | "an episode the session worked in holds it, and nothing says the session took part" |
| `named-by-session` | 3 | "the session's own words [...] name this ceremony or circle" |

One real record, with its two `spoke-in` entries. It is one session in two ceremonies of two episodes:

```json
{
  "session_id": "323203a1-4c7b-4b14-be15-73c178bc1b4a",
  "tmux_session_name": "t8-screenwalk-registration-2611200830",
  "ceremonial_relations": [
    {
      "ceremony": "miadi-ceremony://c55eeca1-2ccb-45d6-a037-b0ce23d7066e",
      "circle": "miadi-circle://circle:1791114683061:pj57c5",
      "episode": "miadi-chronicle://550",
      "relation": "spoke-in",
      "how_found": ["session"],
      "note": "opened by this session about the screenwalk conversation specification, jgwill/episodes@e8a65b56",
      "checked_at": "2026-11-30T03:25:04Z",
      "added_by": "Mia (Claude Code, Opus 5.5, seat t8-screenwalk-registration-2611200830)"
    },
    {
      "ceremony": "miadi-ceremony://1f6d4596-b333-499b-a5c9-fc0990449a67",
      "circle": "miadi-circle://circle:1794071813637:sy32sj",
      "episode": "miadi-chronicle://120",
      "relation": "spoke-in",
      "how_found": ["session"],
      "note": "opened by this session about the screenwalk conversation specification, jgwill/episodes@e8a65b56",
      "checked_at": "2026-11-30T03:25:04Z",
      "added_by": "Mia (Claude Code, Opus 5.5, seat t8-screenwalk-registration-2611200830)"
    }
  ]
}
```

| | RS1's `Participation` (Episode 583, proposed) | `ceremonial_relations[]` (the inventory, exists) |
|---|---|---|
| key | one per (session, ceremony) | one per (session, ceremony). **The same** |
| a session in several ceremonies | several participations (K5, correction CA) | several entries. Four records hold two ceremonies. **The same** |
| a circle with no ceremony | cannot be held: `ceremony_id` is required | held, with `ceremony: null`: 19 of 36 entries |
| when it is written | when the session joins (Q4, undecided) | after the fact, by `inventory.mjs relate` or by the session at `/inventory-exit` |
| what it says of taking part | a state of the machine: Proposed to Closed | a strength. Only `spoke-in` says the session took part |
| how it is known | written by the binding line or the first turn (RS4) | `how_found`: `record` 19, `session` 11, `episode-ceremonies` 3, `episode-circles` 2, `session-words` 2, `episode-folder` 1 |
| time | `joined_at`, `left_at` | `during_session`: unknown in 28 of 36, true in 7, false in 1 |
| who speaks | `speaks_as`, `joined_by` | `added_by`, who wrote the entry |
| its description | none in the drawing (N5, correction CB) | `note`, in 3 of 36 entries (two `spoke-in`, one `held-by-episode`), written by who added the entry |
| how it closes | `closed_by_kind`, `closed_by` (page 02) | nothing. An entry is never closed |

Three readings follow.

1. `ceremonial_relations[]` is not a participation. It is what a session remembers of the ceremonies around its work, with how sure the memory is. Five of its 36 entries say outright that nothing shows the session took part.
2. The 8 `spoke-in` entries are the nearest thing the factory has today to a participation written by the session itself. Two of them carry a `note`.
3. jgwill/medicine-wheel#159 (comment of 2026-11-30) proposes the same split on the wheel: `stands_in` to a ceremony, with the strength and `how_found`, and `heard_in` to a circle that holds no ceremony yet.

### P3. `chart_steps[]`

69 records, 83 entries, 6 charts in 4 stores.

| `relation` | entries |
|---|---|
| `inventoried-by` | 69, all written by the seat `gaia-t1-mino-2611292145` on one step of its own chart |
| `completed` | 6 |
| `resumes-on` | 4 |
| `created` | 2 |
| `worked-on` | 2 |

Four records carry a relation other than `inventoried-by`. One entry names a chart and no step.

| store, as the entries write it | entries | what it is |
|---|---|---|
| a file under `/home/mia/workspace/.mino/coaia/` | 71 | the Mino seat's own charts, in miadisabelle/workspace |
| `/srv/miadi/episodes/miadi-chronicle/2026-07-19-episode-251-deepdiver/stc/deepdiver-delays.jsonl` | 6 | a chart held in an episode's folder |
| `/a/src/Miadi-18/.coaia/jgwill-Miadi.issues.coaia-narrative.jsonl` | 5 | the charts jgwill/Miadi writes from issue events, one per issue, 300 today |
| `http://127.0.0.1:8040` | 1 | the chronicle's wheel |

One real record, reduced to one entry. Its chart is the chart of jgwill/Miadi#1030:

```json
{
  "session_id": "e88f1ca8-a056-472c-add2-4f780ddebab2",
  "chart_steps": [
    {
      "chart": "chart_1794780365501",
      "action_step": "chart_1794780365501_action_2",
      "relation": "completed",
      "store": "/a/src/Miadi-18/.coaia/jgwill-Miadi.issues.coaia-narrative.jsonl",
      "added_at": "2026-11-30T04:49:24.655Z",
      "added_by": "inventory-keeper (miadi-witness scripts/inventory.mjs)"
    }
  ]
}
```

RS1 has no chart. This part is new to the drawing: `Chart`, `ActionStep` and `ChartStep`.

### P4. Missions

35 records carry `missions[]`, 56 entries: `received` 53, `prepared` 3. 576 records also carry `mission`, the session's purpose in words.

```json
{
  "session_id": "042b3868-c381-4f71-921c-292c856dd4e3",
  "tmux_session_name": "t8-shelf-shared-through-circles-2611111400",
  "missions": [
    {
      "id": "miadiRun-2611111420-t4-mino-2611111253-share-a-shelf-report-with-a-person.v2",
      "how": "received",
      "given_at": "2026-11-11T18:48:33.044Z",
      "episode": "miadi-chronicle://568",
      "added_at": "2026-11-11T19:56:47.787Z"
    }
  ]
}
```

The schema says a tmux name alone never links a mission, "because tmux names are reused". That is K6 from another side. A mission also names an episode, which is one more way a record reaches ceremonies (`how_found: record`).

### P5. How it ends: exit, suspension, rest

The records hold four blocks. The schema file describes two of them.

| block | records | what it holds | in `SCHEMA.md` |
|---|---|---|---|
| `exit` | 1 | a session the person left before its work was done: `kind`, the person's `reason` verbatim, `given_by`, the models that answered, the line that restarts the work | "Exit reasons", 2026-11-19 |
| `suspension` | 10 | a session that waits: `holds`, `wake_when`, `first_step`, `resume_by`, the resume line, and a follow-up prompt composed when it is suspended | "Suspension", 2026-10-25 |
| `rest` | 69 | a session exited and kept ready to return: `at`, `by`, `prayer`, `returns_by`, `written`, `teaching`, and `own_words` in 3 | no section. `free-host.mjs` writes it |
| `closed` | 51 | a session whose work was done: `at`, `how` | no section |

Real records, each reduced to its block. The `reason` and the `prayer` are a person's words and a seat's words about one session. They stay in the records and are not copied here.

```json
{ "session_id": "675a74db-cbb8-4c91-a1f6-fe06c30851aa", "status": "aborted",
  "exit": { "kind": "wrong_model", "given_by": "Guillaume", "given_at": "2026-11-19T12:45:15.251Z",
            "models": { "started": "claude-sonnet-5-5", "answered": { "claude-sonnet-5-5": 88, "claude-opus-5-5": 6 } } } }
```

```json
{ "session_id": "76184d2e-03f6-4217-9d3b-999fa65b8fab", "status": "suspended",
  "suspension": { "at": "2026-10-19T21:04:26+00:00", "by": "mino-261019-inventory (5adae6db)",
                  "resume_by": "2026-10-26",
                  "resume": { "command": "cd /a/src/_sessiondata/abd7ba82-f029-4243-93fb-72b7de8537e5 && claude --resume 76184d2e-03f6-4217-9d3b-999fa65b8fab" },
                  "follow_up_prompt": { "address": "miadi-tracing:ceremony/prompt/miadiRun-2610250036-mino-261012a-follow-up@1" } } }
```

```json
{ "session_id": "02c20d41-aeca-4bf1-8fe6-fd744ada9573", "status": "in_progress",
  "rest": { "at": "2026-11-30T04:37:39.542Z", "by": "gaia-t1-mino-2611292145 (Mino, witness)",
            "returns_by": "session-door 02c20d41-aeca-4bf1-8fe6-fd744ada9573 --open",
            "written": "before exit, by the seat",
            "teaching": "Iggy, 2026-11-29, at Guillaume's direction: receive it, witness it, record it, say how it returns, then pray it to rest" } }
```

```json
{ "session_id": "081294f9-ad69-46c1-964a-e11521ad9730", "status": "complete",
  "closed": { "at": "2026-10-19T21:00:45.621Z",
              "how": "/exit sent by the seat, session.end verified on the binding line, then its pane or tmux session removed" } }
```

What the records say about each ending:

- **A rested session keeps the status it had.** Of 69 rested records, 42 say `in_progress`, 21 `held` and 6 `complete`. Only the `rest` block says the session rests.
- **Who wrote the rest.** `written` is "before exit, by the seat" in 42, "after exit, by the seat" in 20 and "before exit" in 7. The session's end is on the binding line for 63 of the 69.
- **Who sent the `/exit`.** Of the 51 `closed` blocks, 43 say the seat sent it, 6 name a command of the seat's script, one was sent over ssh to another host, and one was typed by William. None says the session ended itself.
- **Who decided.** 219 records carry `disposition`, with a proposed ending (`a` exit in 71, `b` complete then exit in 25, `c` record only in 116). 67 are decided: by a person in 48, by a seat naming a person's standing word in 8, by a seat in 11. No disposition names a decision model.

### P6. How it is kept: standing seat, episode companion, elder, draft

```json
{ "session_id": "c06e9b53-88c1-4d0b-bf72-90c3ff273c2c",
  "tmux_session_name": "f1-t6-mailing-and-prep-atelier-jerry-2611131123",
  "standing": { "function": "The reception: keeps the factory mailbox, receives and routes mail, and conceived the mailing agent type",
                "since": "2026-11-13", "named_by": "Guillaume",
                "systems": ["the factory mailbox", "miadi-factory-mail skill", "mail aliases of the seats"],
                "steered_by": "Guillaume",
                "successor": "session-door c06e9b53-88c1-4d0b-bf72-90c3ff273c2c --open resumes it under its tmux name" } }
```

```json
{ "session_id": "bec6499e-d950-4676-a6aa-8df144fb42a7", "tmux_session_name": "episode-567-mia-companion",
  "companion": { "kind": "mia-episode-companion", "episode": "miadi-chronicle://567", "person": "Guillaume",
                 "state": "resting", "rest_since": "2026-11-30T03:51:43Z",
                 "resume": "session-door bec6499e-d950-4676-a6aa-8df144fb42a7 --open, then /mia-episode-companion:mia-listen" } }
```

```json
{ "session_id": "5adae6db-b0ca-433c-afab-f052ef0a11cf", "tmux_session_name": "mino-261019-inventory",
  "elder": { "chosen_at": "2026-11-30T03:46:33.379Z", "by": "gaia-t1-mino-2611292145",
             "word": "Guillaume, 2026-11-29: keep a few of them, maximum five of the oldest sessions, as our elders" } }
```

- **Standing seats: 2.** The reception and the seat that watches `mino@jgwill.com`.
- **Episode companions: 3 with the block, all `resting`.** 20 records are named `episode-<n>-mia-companion`. 18 of them are in no team, one is in T2 by its folder and one in T9 by a session rule.
- **Elders: 5.** Two of them are episode companions.
- **Drafts: 0.** The schema proposes one file per draft in `drafts/`, and says it is "not written yet". No `drafts/` folder exists and no record carries `derived_from_draft`. The schema's rule stands for any future record: "A draft record never holds the draft's text".
- **A fifth mark the schema does not describe:** `do_not_close`, true in 8 records.

jgwill/Miadi#1138 names these as "kinds of session" and asks for a session kind, `mission | standing | companion | elder`, "carried by tide's agent list or the binding line". That kind is not RS1's session type. N11 of the spec keeps the two apart.

### P7. Decompositions

34 records carry `pde` with a value: one decomposition per record, with `id`, `experiment_type`, `focus_areas` and `inquiry_reference`. Nine of the 34 also carry a `ceremony`.

```json
{
  "session_id": "0fd8c046-55d3-4bb0-a398-d8b71ec94755",
  "tmux_session_name": "connector-261114-cd829e11",
  "pde": {
    "id": "2611141945--caa19bd7-71b2-46f6-95aa-e1005a0784e1",
    "experiment_type": "prompt_decomposition_experiment",
    "focus_areas": ["the five doors offered as a Twine book"],
    "inquiry_reference": null
  }
}
```

The block says which decomposition a session worked with. It does not say whether the session asked for it, made it or acted on it, and it names no ceremony.

jgwill/Miadi#1149 measures the other side: "No `meta.json` names a ceremony of the wheel, a talking circle, the asking session or an acting session." It proposes, on the decomposition, `ceremonies[]`, each with a description of the relation, then `asked_by` and `acted_on_by[]`. For the description it quotes Guillaume, "the description of a relation a session has with a ceremony", and it leaves open who writes it. Its own example is this review: the decomposition `1952aebc` was asked for in the mail seat, made by an engine session, and "is acted on by the review session `t8-code-rs1-review-relations-2611300916`". None of the three is written on the decomposition or in a record today.

## What the records carry that the schema file does not say

IR means an inventory reading: something measured in the records that `SCHEMA.md` does not say. They are for Mino. Nothing here changes the file.

- **IR1.** `rest`, in 69 records, has no section.
- **IR2.** `closed`, in 51 records, has no section.
- **IR3.** `disposition` (219), `team_fit` (198), `completion` (51) and `do_not_close` (8) have no section. The first two come from the `team-fit` skill (jgwill/miadi-orchestration-kit#76).
- **IR4.** `status` is defined as `complete | in_progress | held`. The records also hold `unreviewed` (215), `suspended` (6), `ONGOING` (5), `aborted`, `closed` and `completed` (1 each). No status says a session rests.
- **IR5.** `how_found` holds `episode-folder` once, outside the five values listed. Entries carry `note`, which the entry's shape does not list.
- **IR6.** `store` is written three ways: a host path, a path inside an episode, a URL.
- **IR7.** A record's `team` and its `binding.team` can disagree. The reception's record says `T6` in one and `unassigned` in the other.

## The schema, abstracted

Proposed. Each entity is in the drawing. "Exists" means the records hold it today. "Proposed" means this page puts it forward.

| entity | from the record | what it is | state |
|---|---|---|---|
| `SessionRecord` | the file `<session id>.json` | the record a session leaves, keyed by its session id | exists. Proposed as an entity, with `host` on every record |
| `CeremonialRelation` | `ceremonial_relations[]` | a ceremony or a circle the session remembers, with a strength and how it was found | exists. `participation_id` is proposed |
| `Chart`, `ActionStep` | the chart's own store | a structural tension chart and one of its steps | exist, outside the record |
| `ChartStep` | `chart_steps[]` | the step a session stands on, and how | exists. `ceremony_id` is proposed |
| `MissionLink` | `missions[]` | a miadi-run mission the session works on | exists |
| `DecompositionLink` | `pde` | a decomposition the session worked with | exists, one per record. A list with a `relation` is proposed |
| `Ending` | `exit`, `suspension`, `rest`, `closed` | one ending, with who decided it and how the session returns | exists as four blocks. One entity is proposed |
| `Keeping` | `standing`, `companion`, `elder` | why a pass that frees a host leaves a session, or rests it with the line that wakes it | exists as three blocks. One entity is proposed |
| `Draft` | `drafts/<draft id>.json` | what comes before a session | proposed in the schema, not written |

A reading aid, reduced from the drawing. The drawing is the source.

```mermaid
erDiagram
    Session ||--|| SessionRecord : "leaves"
    SessionRecord ||--o{ CeremonialRelation : "keeps"
    Ceremony ||--o{ CeremonialRelation : "is remembered in"
    TalkingCircle ||--o{ CeremonialRelation : "is remembered in"
    Participation ||--o| CeremonialRelation : "is remembered as"
    SessionRecord ||--o{ ChartStep : "stands on"
    Chart ||--o{ ActionStep : "has"
    Chart ||--o{ ChartStep : "is worked through"
    ActionStep ||--o{ ChartStep : "is advanced through"
    Ceremony ||--o{ ChartStep : "hears"
    Episode ||--o{ Chart : "holds"
    SessionRecord ||--o{ MissionLink : "works on"
    SessionRecord ||--o{ DecompositionLink : "works with"
    Ceremony ||--o{ DecompositionLink : "hears of"
    SessionRecord ||--o{ Ending : "ends through"
    SessionRecord ||--o{ Keeping : "is kept as"
    Draft ||--o| Session : "becomes"
```

## Charts need sessions and ceremonies

Guillaume: the inventory "with its charts will affect also the @app/stc-monitor/ @config/stc-workspaces.json because charts needs relations to session and ceremony or something like it".

### What was read

Both were read in `/a/src/Miadi-18`, jgwill/Miadi at `39ef6895`. Nothing there was changed.

- **`app/stc-monitor/`** is three files. Its `STATUS.md` (2026-09-28) says it is superseded by miadisabelle/asterion: "Do not build on it. Do not delete it yet either: it is still the only surface rendering the charts this repository writes." Its page lists the workspaces of `/api/stc/workspaces`, then asks `/api/stc/charts?repository=<owner/repo>` for each. A chart is found by its repository.
- **`config/stc-workspaces.json`** maps 31 repositories to a local folder, their STC files and their bots. Its keys per workspace are `id`, `repository`, `localPath`, `description`, `stcFiles`, `bots`, `createdAt` and `updatedAt`. No key names a session or a ceremony. The file holds an uncommitted edit by someone else (37 lines added). It was not read and not touched: every measure here is of the committed file.
- **The charts.** `lib/stc/chart-files.ts` reads "a workspace's own .coaia directory". `lib/stc/issue-charts.ts` writes one chart per GitHub issue to `<workspace>/.coaia/<owner>-<repo>.issues.coaia-narrative.jsonl`. In that file, a chart names its issue (`metadata.github.issue`) and no session. The words "session" and "ceremony" appear there only in the text of issues.
- **Asterion** (miadisabelle/asterion at `f75262c`) already keeps a session on one chart event: `tension.steered` carries `session_id` in its payload (`app/app/api/tensions/[id]/steer/route.ts`). Its imported rows carry `external_source` and `external_id`.

### One measured case

The inventory says session `e88f1ca8` completed steps 2, 3, 4 and 6 of the chart of jgwill/Miadi#1030. In the chart's own store, the four steps still carry `completionStatus: false`, and nothing there names the session. Three records name jgwill/Miadi#1030 in `related.issues`, and one of the three carries a chart step for it.

So today the relation exists in one direction, in the session's record, and the chart does not know it.

### The relation, proposed

CH means a proposal about the chart relation. Nobody has decided any of them.

- **CH1. A store is named so that it resolves on any host.** Today `store` is a host path or a URL, and `/src/Miadi` and `/a/src/Miadi-18` are one folder under two names. Proposed, three forms: `workspace:<id>/<file>` for a workspace of `stc-workspaces.json`, `episode:<number>/<file>` for a chart held in an episode's folder, and `wheel:<chart id>` for the chronicle's wheel. The ground is Mino's rule: "A chart id resolves only in the store that holds it, so the entry names the store."
- **CH2. From a session to its charts: `chart_steps[]`, as it is.** The record is the session's statement, and the store is the chart's. When they differ, as in the case above, a reader shows both and rewrites neither. Who marks a step complete in the store stays with the chart's keeper.
- **CH3. From a chart to its sessions: computed first, written later.** Computed: every record whose `chart_steps[]` names the chart, the query the schema already gives for a ceremony. This is the pattern of RS4, a participation "computed at first". Written: on the wheel, as the relation `advances` from a session to an action step, which jgwill/medicine-wheel#159 recommends in its comment of 2026-11-30.
- **CH4. From a chart to its ceremonies: three paths, each with its strength.**
  1. Through its sessions: the ceremonies those sessions stand in, with the strength of the weaker link.
  2. Through its store: a chart held in an episode's folder relates to that episode's ceremonies as `held-by-episode`. Six entries are of this kind.
  3. Written: `ChartStep.ceremony_id`, the ceremony in which the work on the step was spoken, when the session names it. No record holds it today.
- **CH5. A chart reaches a session through its issue, too.** A chart written from an issue names the issue, and 239 records name issues in `related.issues`. This join exists today and finds more sessions than `chart_steps[]` does: three against one for jgwill/Miadi#1030. It says a session touched the issue, not which step it advanced.

### What each surface would read

Proposals. No code was changed.

- **`app/stc-monitor/`: nothing new.** Its own status page says not to build on it. If a read is added before it retires, it is one number per action step: the sessions of CH3.
- **Asterion: the sessions and ceremonies of a step, as events.** The importer would project each `chart_steps[]` entry as an event on its action step, with `session_id`, `relation` and `added_by`, beside `tension.steered`, which already carries a session. One condition comes from stc-monitor's status page: jgwill/Miadi's issue charts are not published to Asterion because its sites are public. A session relation is published only for a chart that is itself published.
- **`config/stc-workspaces.json`: it resolves stores, and names no session.** A session and a ceremony are facts of records. The config says where charts are. Read through CH1, it can resolve one of the four stores the records name:

  | store | can the config resolve it today |
  |---|---|
  | jgwill/Miadi's issue charts | yes: workspace `jgwill-miadi`, folder `.coaia/` |
  | the Mino seat's charts | no: workspace `miadisabelle-workspace` exists, and the file is in `.mino/coaia/`, where `lib/stc` does not read |
  | a chart in an episode's folder | no: the chronicle, jgwill/episodes, is not among the 31 workspaces |
  | the chronicle's wheel | no: it is a URL, not a file |

  Proposed for the file's keeper: a workspace may name the folders that hold its chart files, with `.coaia` as the default, and the chronicle gets an entry. Section 16 of `MINO.md` says a seat's charts stay the seat's own and their ids are not handed to another seat. So the Mino seat's store is listed only if Mino says so.

## Proposed for the circle

SR means a proposal about the session record. Nobody has decided any of them.

- **SR1. The record is the account a session leaves, keyed by its session id.** The ten entities above are its abstract shape. T3 keeps it, as today.
- **SR2. The record keeps what K4 needs, and whose account it is.** It copies the latest `session.start` line beside the latest line, with `host`, `account_person` and the session type read at that moment, null when the pair matches none. Without that, 89 records read two or three types and the 20 companion records read `claudeissue`. Guillaume, in the dance recording of 2026-11-29, wants "the session data" to be "captured inside of the user's account, not inside a global folder like right now". Today the inventory is one folder in one account. A record that names its host and its person can be read with records kept in other accounts.
- **SR3. `ceremonial_relations[]` stays what it is, beside participation.** It gains `participation_id` once participations are written, and `how_found: binding` once A5 lands, as jgwill/Miadi#1138 asks.
- **SR4. A fourth place where the description of the relation can live.** Guillaume, in the dance recording: "associate sessions with ceremony with the description of our relation that it's going to have with the ceremony". Episode 583's circle sheet lists three places: a beat in the ceremony, a connector record, an edge on the wheel. The inventory shows a fourth that exists today: the session writes it in its own record at `/inventory-exit`, as the `note` of a `spoke-in` entry. It costs no new store. It is read only by who reads the inventory, so it does not replace a beat in the ceremony.
- **SR5. One shape for the four endings, and a status that says "resting".** `Ending` carries `decided_by_kind` and `decided_by`, the pair page 02 proposes for a participation.
- **SR6. Session kind and session type are two fields.** A kind says how a session is kept: `mission`, `standing`, `companion`, `elder` (jgwill/Miadi#1138). A type says what it was started with: a team and an alias (RS1). A companion is a kind, and it has a type or none.
- **SR7. `pde` becomes a list, and each entry says the session's relation to the decomposition.** Three values: `asked`, `made`, `acted-on`. It is the session's side of `asked_by` and `acted_on_by[]` in jgwill/Miadi#1149, as `chart_steps[].relation` is the session's side of a chart. When the record and the decomposition differ, a reader shows both, as for a chart (CH2).

## Not verified

- Eury's inventory. miadisabelle/workspace#73 says eury inventoried its sessions the same day. Only gaia's folder was read.
- The 15 distinct ceremonies were not opened to check that each exists.
- Asterion's importer was not run. What it projects is read from its status page and its schema.
- jgwill/Miadi#1138 counts "0 to 4 ceremonies" per record for twelve records on 2026-11-29. This page finds at most two ceremonies in a record on 2026-11-30. The difference was not traced.
- No person has looked at the added entities on the canvas.
