# Session types

> **A draft for the circle of Episode 583 (miadi-chronicle://583). RS1 is undecided.** Nothing here is merged, and nothing is applied to the episode's drawings. Where this page makes a choice, it says "proposed". If the circle resolves RS1 otherwise, this folder is what gets revised.

- **System:** [`session-types.sysdf.json`](./session-types.sysdf.json) lists the entity-relationship drawing [`session-types.erdf.json`](./session-types.erdf.json) and the scenario [`a-person-starts-a-session-of-a-type.sqdf.json`](./a-person-starts-a-session-of-a-type.sqdf.json). `check_system` on 2026-11-30, after the review: 0 errors, 0 warnings, 3 scenario paths accepted.
- **Capability:** none stated. `.miadi/capabilities.jsonl` has no row for the teams list.
- **Method:** RISE 2.3.0, a specification written with its drawings.
- **Pages:** [01-current-reality.md](./01-current-reality.md) (what was measured), [02-closing-with-respect.spec.md](./02-closing-with-respect.spec.md) (who decides that a session is complete), [03-session-record.spec.md](./03-session-record.spec.md) (the record a session leaves, from the session inventory), [session-types.kin.md](./session-types.kin.md) (relations), [STATUS.md](./STATUS.md).
- **Reviewed** on 2026-11-30 by the T8 review seat `t8-code-rs1-review-relations-2611300916`, at Guillaume's request. What the review changed is in [STATUS.md](./STATUS.md), with a code for each correction.
- **Issues:** jgwill/miadi-orchestration-kit#170, jgwill/Miadi#1124 (step A6), jgwill/Miadi#1132.

## Intent

Iggy's prayer for RS1, verbatim (factory mail uid 268). Iggy, at Guillaume's direction, 2026-11-30:

> I pray the circle sees what a team truly is — not a mould that stamps
> out one kind of session, but a house that can send out several kinds,
> each under its own alias, each carrying its tools. I pray the alias
> stays a servant: it loads what a session needs, it is written on the
> binding line, and it never hardens into the session's identity. And I
> pray the clarification from the dance holds inside the decision — that
> belonging is counted where a session actually sits, ceremony by
> ceremony, so a session faithful to two ceremonies is read as faithful
> to both, and not forced to choose a single home that was never its
> only one.

## The question and its recommended answer

- **Q1**, as the T4 session left it in the circle: "Is a team a session type, or does a team offer several?"
- **RS1**, the recommended resolution, decided by nobody: "A team offers one or several session types. A session type is a team with a launch alias. The alias is what loads tools and plugins, and the binding line already records it."
- **What RS1 resolves** (finding F1 of the T4 session): a team is named both as a session type and as a group of seats inside a session, and a session cannot hold more than one team.
- **The clarification from the dance recording.** Guillaume, 2026-11-29, in the transcription of the recording, at 19:13: "a session could be in multiple ceremony, so there's the description of a relation a session has with a ceremony". So whatever a session type is, its sessions' participations are counted per (session, ceremony), and one session of one type can hold several at once. jgwill/Miadi#1132 carries this as "RS1 confirmed". The recording says nothing of teams or of session types: it does not touch RS1 itself. The transcription reached the factory during the review (`_staging_for_new_episodes/decomposition-day-261129/capture/transcription-verbatim-261129.md` in the chronicle), and the review read it whole.

## Desired outcome

A person, a launcher or a ceremony can say what type a session is: the team it belongs to, and what it was started with. Each team's entry in `teams/teams.json` lists the types it offers, with the alias of each and what that alias loads. A ceremony lists a session once for each ceremony it sits in, with its type beside it.

## Current reality

Measured on 2026-11-30. The measures M1 to M9, with their tables, are in [01-current-reality.md](./01-current-reality.md). M means a measure taken for this draft.

- `teams/teams.json` at `e634ba5` names nine teams and no session type, alias or load (M1).
- The binding line already records `team`, `launch_alias` and `argv` for every session start (M2).
- Twelve aliases of `scripts/fn_miadi.sh` in jgwill/Miadi start an agent with plugins or MCP configs. Ten export a name of their own. `miadia` and `miadia2` do not, and the line records `claudeyolochronicle` for them (M3, M4).
- Every team starts with the same launcher, `miadia2`. On gaia, 270 sessions were launched with it, in all nine teams (M5).
- 268 of 1,614 sessions carry more than one alias on their lines (M7).

## What RS1 means

K means a clause of RS1 as this draft reads it. Each one is proposed.

### K1. A team offers one or several session types.

`Team` returns as an entity, and `Team 1:N SessionType` reads "offers". A team with one type and a team with five are both valid.

### K2. A session type is the team plus a launch alias.

Its id is proposed as `<team id>:<alias>`, for example `T8:miadia2`. The same alias offered by two teams makes two session types: `T1:miadia2` and `T8:miadia2`.

### K3. The alias loads, and the binding line records it.

An alias passes plugins (`--plugin-dir`) and MCP configs (`--mcp-config`), and with them the skills, hooks and MCP servers those carry. It exports its name as `MIADI_LAUNCH_ALIAS`. The binding line writes that name as `launch_alias` and the flags as `argv`.

### K4. A session's type is read from its binding line.

The type is the pair `team.id` and `launch_alias` on the session's latest `session.start` line. Nothing writes the type on the session. When the pair matches no session type, the session has no type, and no reader guesses one. Where two aliases share one recorded name (M4), `argv` on the same line tells them apart.

### K5. One session of one type holds several participations.

A participation is counted per (session, ceremony). A session that sits in two ceremonies has two participations and one type. `Participation` already joins sessions and ceremonies many to many in Episode 583's ERD, so this clause changes no shape.

### K6. The alias is never the session's identity.

A session is identified by its `session_id` and reached by its address, `miadi-tmux://<account>@<host>:<session>`. The alias is a field of a start line. It can change when the session is resumed (M7), and a process started from inside a session inherits it (M6). A participation names its session by `session_id`.

## Data

The drawing is [`session-types.erdf.json`](./session-types.erdf.json): Episode 583's ERD (`sessions-in-a-ceremony.erdf.json`, chronicle commit `dcdcf8cb`) with what RS1 would change. For RS1 it has 12 entities and 22 relations, and every element RS1 changes says so in its description. The review added 10 entities and 19 relations from the session inventory, each marked "Review of 2026-11-30" ([page 03](./03-session-record.spec.md)). The drawing now has 22 entities and 41 relations.

| element | in Episode 583's ERD | in this variant, proposed |
|---|---|---|
| `Team` | absent | an entity: `id`, `name`, `level`, `human_lead`, `agent_lead` |
| `SessionType` | stands for the team: `id`, `name`, `loads` | a team with a launch alias: `id`, `team_id`, `alias`, `launch_alias`, `loads`, `description`. `name` moves to `Team` |
| `Session` | `session_type_id` holds the team | `team_id` and `launch_alias` as the binding line holds them. `session_type_id` is read from those two and may be null |
| `Team 1:N SessionType` | absent | "offers" |
| `Team 1:N Session` | absent | "holds". `teams/diagrams/team_handoff.erdf.json` already draws it |
| `SessionType 1:N Session` | "types", meaning the team | "types", meaning the type that is read |
| `Participation` | one session in one ceremony | the same shape. Its description says it is counted per (`session_id`, `ceremony_id`). `state` no longer links to the machine, which stays in Episode 583. `closed_by_kind` and `closed_by` come from [page 02](./02-closing-with-respect.spec.md), apart from RS1 |
| `RoutingDecision.session_type_id` | names a team | names a team's type, so choosing a type chooses the team |

The other seven entities and nineteen relations are copied unchanged. Two of them would change under the dance recording's corrections, which nobody has decided (N12).

A reading aid, reduced from the drawing to the five entities RS1 touches. The drawing is the source.

```mermaid
erDiagram
    Team ||--o{ SessionType : "offers"
    Team ||--o{ Session : "holds"
    SessionType ||--o{ Session : "types"
    Session ||--o{ Participation : "takes part through"
    Ceremony ||--o{ Participation : "holds"
    Ceremony {
        string id PK
        string circle_id FK
        int episode_number FK
        string type
        boolean closed
    }
    Team {
        string id PK
        string name
        string level
        string human_lead
        string agent_lead
    }
    SessionType {
        string id PK
        string team_id FK
        string alias
        string launch_alias
        string loads
        string description
    }
    Session {
        string session_id PK
        string address
        string team_id FK
        string launch_alias
        string session_type_id FK
        int episode_number FK
    }
    Participation {
        string id PK
        string session_id FK
        string ceremony_id FK
        string speaks_as FK
        string joined_by
        string routing_decision_id FK
        string state
        datetime joined_at
        datetime left_at
        string resumption
        string closed_by_kind
        string closed_by
    }
```

## Scenario

The drawing is [`a-person-starts-a-session-of-a-type.sqdf.json`](./a-person-starts-a-session-of-a-type.sqdf.json).

**Creative Advancement Scenario**: A person starts a session of a type

**User Intent**: A person wants a session of their team that starts with the tools its work needs, and wants each ceremony it sits in to show what kind of session it is.

**Current Reality**: `mctgo <team> <session>` starts `$MIADI_TEAM_LAUNCH` (`miadia2`) for every team. The binding line records the team and `claudeyolochronicle`. No file lists a team's session types, and no ceremony lists a session.

**Natural Progression Steps**:
  1. The person names the team, the session and one of the team's aliases to the launcher. Proposed under RS1: the alias is one of the team's session types.
  2. The launcher declares the team on the tmux session. Exists today.
  3. The launcher runs the alias: its name is exported, and its plugins and MCP configs are loaded. Exists today.
  4. The session writes `session.start` with `team`, `launch_alias` and `argv`. Exists today.
  5. The session takes its place in a first ceremony. Proposed in Episode 583. How the participation is written is Q4.
  6. The ceremony reads the session's type from the line: team and `launch_alias`. Proposed under RS1.
  7. The ceremony lists the session with its type and its state. Proposed (C4 of jgwill/Miadi#1124).
  - Sometimes: the same session takes its place in a second ceremony. It has a second participation and the same type.
  - Sometimes: the session is resumed under another alias. Its `session_id` and its participations stay, and its type is read again from the latest start line.

**Achieved Outcome**: The person reads, in each ceremony the session sits in, which team's type it is, and the session is one session wherever it sits.

**Supporting Features**: `session_types` in `teams/teams.json`, the keys `team`, `launch_alias` and `argv` of the binding line, and the entities `Team`, `SessionType`, `Session` and `Participation`.

Rendered from the drawing by `render_diagram` on 2026-11-30:

```mermaid
sequenceDiagram
  actor p1 as Person
  participant p2 as Launcher
  actor p3 as Session
  participant p4 as Binding line
  participant p5 as Ceremony
  p1->>p2: 1 names the team, the session and one of the team's aliases
  p2->>p3: 2 declares the team on the tmux session
  p2->>p3: 3 runs the alias: its name is exported, its plugins and MCP configs are loaded
  p3->>p4: 4 writes session.start with team, launch_alias and argv
  p3->>p5: 5 takes its place in a first ceremony
  p5->>p4: 6 reads the session's type: team and launch_alias
  p5-->>p1: 7 lists the session with its type and its state
  opt the same session also sits in a second ceremony
    p3->>p5: f1.1 takes its place in a second ceremony
  end
  opt the session is resumed under another alias
    p3->>p4: f2.1 writes session.start again, with another launch_alias
    p5->>p4: f2.2 reads the type again from the latest start line
  end
```

## The shape of `teams/teams.json`, proposed

Each team gains a `session_types` list, and the file gains `session_types_about`. The branch's `teams/teams.json` carries them: the binding hook and every other reader answer the same with and without them ([STATUS.md](./STATUS.md) says how that was checked).

```json
{
  "id": "T8:miadia2",
  "alias": "miadia2",
  "also": ["miadicp2", "miadiclaudeallplugins2"],
  "launch_alias": "claudeyolochronicle",
  "loads": {
    "plugins": ["claude/miadi-chronicle-episode-kit", "claude/miadi-stateloom", "…"],
    "mcp_configs": [],
    "skills": [],
    "hooks": []
  },
  "description": "The default team launch (MIADI_TEAM_LAUNCH) …"
}
```

| key | what it holds |
|---|---|
| `id` | `<team id>:<alias>` |
| `alias` | the word a person or a launcher types |
| `also` | other names of the same alias, when it has some |
| `launch_alias` | what the binding line records for a session started with it |
| `loads.plugins` | the plugins the alias passes, as kit folders |
| `loads.mcp_configs` | the variables the alias gives to `--mcp-config` |
| `loads.skills`, `loads.hooks` | what the alias would load outside a plugin. Empty today: skills and hooks arrive with the plugins |
| `loads.env`, `loads.add_dirs` | present when the alias sets a variable or adds a directory |
| `description` | what the type is for, and the measure that placed it |

**How the list was filled.** The aliases are those of `scripts/fn_miadi.sh` in jgwill/Miadi at `39ef6895`. Each is placed in a team when at least one of that team's sessions on gaia was launched with it between 2026-09-28 and 2026-11-30. That gives 30 session types in nine teams:

| team | session types proposed (sessions measured) |
|---|---|
| T1 | `T1:miadia2` (27), `T1:miadia` (3), `T1:claudeyolochronicle` (7), `T1:claudeyolochroniclehoncho` (4), `T1:claudeissue` (8) |
| T2 | `T2:miadia2` (6), `T2:claudeyolochroniclehonchomiacompanion` (2), `T2:claudeissue` (5) |
| T3 | `T3:miadia2` (13), `T3:claudeyolochronicle` (1), `T3:claudeyolochroniclehoncho` (6), `T3:claudemietteinsight` (9), `T3:claudeissue` (23) |
| T4 | `T4:miadia2` (3), `T4:miadia` (2), `T4:claudeyolochronicle` (4), `T4:claudeissue` (4) |
| T5 | `T5:miadia2` (8), `T5:claudeissue` (2) |
| T6 | `T6:miadia2` (9), `T6:miadia` (1), `T6:claudeyolochronicle` (1), `T6:claudeissue` (7) |
| T7 | `T7:miadia2` (4) |
| T8 | `T8:miadia2` (126), `T8:miadia` (2), `T8:claudeyolochronicle` (1), `T8:claudeissue` (84) |
| T9 | `T9:miadia2` (3), `T9:claudeissue` (8) |

**Unplaced.** U means an alias or a launcher this draft could not place.

- **U1 to U4.** `claudeyolomiacompanion`, `claudeyoloep103`, `claudeyolochroniclemiette` and `claudeyolochroniclemiacompanion`: no session on gaia was launched with them in the window.
- **U5.** `miaclaudeyolo`: one session, in no team.
- **U6.** The launchers `mctgo`, `mctcode` (`mctgocodemode`, `mctgocm`), `mctsh`, `mctshcodemode` and `mctdraft`. They take a team as a word and start `$MIADI_TEAM_LAUNCH`. They name no alias of their own, so they are how a session of a type is started, not a type.

`loads` repeats when several teams offer the same alias. It is kept per team because RS1 makes the load a property of the type, and step P5 of `teams/README.md` expects a team's own packages to differ.

## What RS1 does not settle

N means a matter RS1 leaves open. N1 to N6 belong to the circle.

- **N1.** Q2, the ceremonial agent's identity.
- **N2.** Q3, routing and a person's approval.
- **N3.** Q4, how a participation is written.
- **N4.** Q5, where the accepted drawing becomes a specification. This folder is where RS5 would keep session types. Nobody has decided RS5.
- **N5.** CB, the description of a participation. Guillaume, in the recording: "associate sessions with ceremony with the description of our relation that it's going to have with the ceremony". "Written, not computed" is the wording of jgwill/Miadi#1132, not his. This draft adds no description to `Participation`. Page 03 shows one place where such a description is written today (SR4).
- **N6.** F2, where participation lives: a relation in the wheel's model, or a view computed in jgwill/Miadi.

Four more were found while measuring. Each has a proposed resolution resting on something the factory already does.

- **N7. `miadia` and `miadia2` have no recorded name.** Proposed: each exports its own name in `scripts/fn_miadi.sh`, as jgwill/binscripts@fc76ce9 gave every Claude launcher its name. That is a change in jgwill/Miadi and is not made here. Until then `launch_alias` in `session_types` says what the line records, and `argv` tells the two apart.
- **N8. A process started from inside a session inherits its alias** (M6). Proposed: a reader gives a type only when `argv` carries what the type's `loads` names. A headless `claude --print` then has no type of its own. No change to the hook.
- **N9. Code Mode.** `mctgo --code` and `mctcode` start the same alias with three differences, as jgwill/Miadi#1088 shows: `CLAUDE_CODE_EXPERIMENTAL_CODE_MODE=1` in the environment, `--model claude-fable-5-2`, and no `--remote-control`. The binding line has no key for the mode, and `argv` holds the model. Proposed: a mode of a launch, kept beside the type and outside it, because it changes no plugin and no MCP config. Recording it would be a new key on the binding line, which this draft does not add.
- **N10. What each team loads.** Today the nine `Tn:miadia2` types load the same eight plugins. RS1 gives the place where a team's own load is written. It does not choose the loads. Step P5 of `teams/README.md` holds that choice for Guillaume.

Three more were found by the review of 2026-11-30, in the relations of this draft.

- **N11. A session's kind is not its type.** jgwill/Miadi#1138, opened by the Mino seat on 2026-11-30, asks for a session kind, `mission | standing | companion | elder`, "carried by tide's agent list or the binding line". A kind says how a session is kept and how it ends. A type says what it was started with. Proposed: two words and two fields, never one. An episode companion is a kind, and it has a type or none.
- **N12. What the dance recording would change in elements copied here.** Guillaume, in the recording: "we're going to need to work carefully in choosing which ceremony a session is with", and "I'm not expecting the factory will do it automatically, but will need to be capable of wiring up a ceremony and its sessions". jgwill/Miadi#1132 reads this as: placing a session "is deliberate, never graduated to automatic by the rulings ledger; routing may propose, it does not place". "Never" and the rulings ledger are the decomposition's words, not his. Episode 583's circle sheet (`circle-sheet-261130.md`) draws the consequence of that reading: `RoutingDecision 1:1 Participation` ("opens") would become "proposes", and `Participation` would gain `placed_by`. This draft copied both elements unchanged, because Q3 is undecided. If the circle takes that reading, the variant is redrawn with it.
- **N13. A companion seat has no type today.** 18 of the 20 inventory records named `episode-<n>-mia-companion` are in no team, and 34 of the 36 sessions started with `claudeyolochroniclehonchomiacompanion` are in no team (M5). Under K4 they have no type. Proposed: the team that holds the episode's work offers the companion type, and the launch declares that team, the first rule the binding hook reads. The kin file gives the ground (SH2).

## Who decides that a session is complete

[02-closing-with-respect.spec.md](./02-closing-with-respect.spec.md) carries Guillaume's correction of 2026-11-30, in his words: "that statement that closing a session is a human decision is not true." An agent can decide that a session enters its completion phase, through a decision model whose answer and actor are recorded, and the cycle of finishing and exiting is done with respect whoever decides. The page is apart from RS1, and the circle can take RS1 without it.

The review set it against the session inventory, where that cycle is practised today: 69 sessions rested, 51 closed, 10 suspended, and one exited with its reason. It restored what its sources say and the first version left out: closing is rest.

## The record a session leaves

[03-session-record.spec.md](./03-session-record.spec.md) abstracts the session inventory, Mino's work, into a proposed schema: identity, the ceremonies a session remembers set against RS1's participation, the chart steps it stands on, its missions, how it ends, and how it is kept. It proposes the relation a chart needs to sessions and ceremonies, in both directions, and says what `app/stc-monitor/`, asterion and `config/stc-workspaces.json` would read. Its `pde` part is the session's side of jgwill/Miadi#1149. The page is apart from RS1.

## Academic grounding

Awaiting Cosmo, Stacy's agent, who keeps the research-as-ceremony method. The factory mail seat asked for recommendations on 2026-11-30 (Message-ID `<179604695826.3453483.3559092185108043130@sanctuaireagentique.com>`). This specification will be upgraded from them, quoted and attributed. Nothing is claimed here until then.
