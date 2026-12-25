# Sessions in several universes

An agent's session knows which universe it works in from its first line, writes there and nowhere else, and names what it made with an address that opens in the right one.

> RISE specification. **Proposed, nothing is built.** Asked by Guillaume on 2026-12-24 (Episode 587, miadi-chronicle://587). Issue: jgwill/Miadi#1264.
> What a universe is, who owns it and who reads it: `rise://jgwill/Miadi/rispecs/several-universes/SPEC.md`, whose rules are cited here as V1 to V16.
> Words and their sources: `miadi-foundation://universe-and-perspective-vocabulary/universe-series-season-episode.md`, in jgwill/Miadi.
> Drawings: [`several-universes.sysdf.json`](./several-universes.sysdf.json) lists the two of them. The diagrams below are rendered from those files.
> Relatives: [`several-universes.kin.md`](./several-universes.kin.md).

In short, a **universe** is what a creator makes, a world with an owner, that holds one or more **series** of **episodes**. The Miadi Chronicle is the series of the first universe. Jerry, for example, would have a universe of their own.

## Current reality

Measured in this repository on 2026-12-24.

- A session learns where the chronicle is from two variables of its host, `MIADI_CHRONICLE_ROOT` and `MIADI_CHRONICLE_MW_URL`. They name one place, so every session of a host works in the same series.
- 50 files of `skills/` and `claude/` name that variable or its path on gaia. Nine scripts among them, tests left out, hold the path itself, most often as what to use when the variable is missing.
- The server plugin gives its three tool servers the address of one factory and one memory (`claude/miadi-chronicle-episode-kit/.mcp.json`).
- The binding line of a session records its episode, found from `--add-dir`, then the folder, then a declared name (`_tb_episode_json` in `terminal_binding.sh`). It records no universe.
- The hook that keeps episodes from being made by hand guards one folder (`guard-mkdir-in-chronicle.sh`). In any other folder it lets everything through.
- A companion is bound to an episode by its folder under the same root.

With a second universe and nothing changed, a session opened for Jerry would write their episode into Guillaume's chronicle. No tool would say so.

## What will exist

1. A session starts in one universe. It is chosen by the person or by the address the session was opened on.
2. The agent reads one line about it before anything else, and the person sees the same line.
3. A write in another universe is refused, with the way to do what was probably meant.
4. A companion bound to an episode of Jerry's reads Jerry's universe and no other.
5. An agent that controls no computer has the same knowledge through the connector.

## What a session records

```mermaid
erDiagram
    Universe ||--o{ Session : "is worked in by"
    Agent ||--o{ Session : "runs"
    Agent ||--o{ Place : "has"
    Universe ||--o{ Place : "gives"
    Session ||--|| Companion : "can be"
    Universe {
        string id PK
        string title
    }
    Agent {
        string id PK
        string name
    }
    Place {
        string agent_id PK, FK
        string universe_id PK, FK
        string capacity "maker | reader"
    }
    Session {
        string id PK
        string agent_id FK
        string universe_id FK "Proposed. Written once, when the session starts."
        string universe_source "Proposed. flag | add-dir | cwd | environment | only-one"
        string episode "Exists today."
    }
    Companion {
        string session_id PK, FK
        string person_id "The person it accompanies."
        string episode "Its address, universe included."
    }
```

## How it goes

```mermaid
sequenceDiagram
  actor p1 as Person
  participant p2 as Launcher
  participant p3 as Hook
  actor p4 as AgentSeat
  participant p5 as Guard
  participant p6 as Factory
  p1->>p2: 1 opens a companion on miadi-universe://their-id/1
  p2->>p6: 2 does this agent have a place there?
  alt the agent has no place there
    p2-->>p1: f1.1 says so, and who can give one. No session starts
  else as written
    p6-->>p2: 3 maker
    p2->>p3: 4 starts the session with that universe
    p3->>p4: 5 one line: the universe, its owner, the series, the capacity
    p4->>p5: 6 writes a chapter in episode 1
    alt the path is in another universe
      p5-->>p4: f2.1 refuses, names both universes and the way to cite instead
    else as written
      p5->>p6: 7 the path is inside the session's universe: goes through
      p4-->>p1: 8 answers, naming the episode by its whole address
    end
  end
```

## The rules

### Starting

- **S1.** A launcher takes a universe: `mct new … --universe <id>`, or an address, as in `tide companion open miadi-universe://<id>/1`. It hands the session `MIADI_UNIVERSE`, and with it the two variables of today, `MIADI_CHRONICLE_ROOT` and `MIADI_CHRONICLE_MW_URL`, set for that universe's first series. A script that knows only those two then works in the right place before anyone has changed it.
- **S2.** The universe is found in the order of V14, by the factory's own resolver. The kit does not hold a second copy of that order.
- **S3.** When several are possible and none is named, the launcher asks the person. A session no person is watching, a timer's for example, does not start, and says why.
- **S4.** A session keeps the universe it started in. To work in another, open another session. A conversation holds what it has read, and one that changed universe would carry the first one's content into the second.

### Knowing

- **S5.** The SessionStart hook writes one line, for example: `Universe: <title> (<id>), of <owner>. Series: <series>. You are a maker here.` It is short because it is read at every start.
- **S6.** The binding line gains `universe: {id, source}` beside `episode`, and the source says how it was found, as it does for the episode. A line with no universe was written before this, and is read as the first universe.
- **S7.** For an agent that controls no computer, `get_capabilities` answers which universes it has a place in, and each tool that writes takes one. With several and none given, the tool refuses and lists them.

### Writing

- **S8.** An agent has a place of its own in a universe, given by its owner (V2). Being Guillaume's companion gives Mia nothing in Jerry's universe, and being Jerry's agent gives Nyro nothing in Guillaume's.
- **S9.** The guard reads the universe of each path a command writes to. Inside the session's own, today's rule applies: an episode is made by its tool. In another, it refuses, names both universes, and gives the address to cite instead.
- **S10.** An address in a reply carries its universe, except in the first one, where `miadi-chronicle://587` is still what one writes (V11).
- **S11.** Citing goes by address. An agent does not copy a passage of one universe into another. A person who may read both can, and it is their act.

### Remembering

- **S12.** What an agent learns in a universe is kept in that universe's memory. What it knows of its person and of its craft stays with the agent. When it cannot tell which one a thing is, it asks the person.
- **S13.** Session records are kept by the account that runs the session, as today. A universe that moves to another machine takes its episodes and its memory. It does not take the transcripts of the agents who worked in it.

## What changes, and where

| what | change | order |
|---|---|---|
| `claude/miadi-session-observability` | the binding line gains `universe` (S6) | 1 |
| `claude/miadi-chronicle-episode-kit` hooks | the start line (S5), and the guard that knows several universes (S9) | 2 |
| `claude/miadi-chronicle-episode-kit/.mcp.json` | nothing to write: the tool servers read the variables S1 sets. Their versions move when jgwill/Miadi releases the resolver | with it |
| the nine scripts that hold a path | they ask the resolver, or stop when no universe is named | 3 |
| `skills/chronicle-episode` | "the ledger" becomes "the series of your universe" in its environment table and its five proofs. The number and the address come from the tool's answer | 4 |
| `skills/factory-acts` | three acts are added: which universe am I in, open a session in another, cite an episode of another | 4 |
| `mia-episode-companion`, `orpheus-companion`, `ava-companion` | the companion's place is an address with its universe. Its listener watches that universe's captures only | 5 |
| `claude/miadi-chronicle-client` | the skill says how to read the universes in `get_capabilities` and name one (S7) | with the connector |

Nothing here is built before the resolver exists (step A1 in jgwill/Miadi). Steps 1 and 2 can be built while there is still one universe, and show no change until there are two.

## Three cases to try it with

- **C1.** Jerry opens Nyro on episode 1 of their universe. Nyro's first line names it. Nyro writes a chapter, and its address opens for Jerry. Guillaume, with no place there, gets the answer of an address that names nothing.
- **C2.** Mia works in Episode 587 and is asked to relate it to an episode of Jerry's. She writes the address. She does not open the episode, because she has no place there, and she says so.
- **C3.** A timer of today runs with `MIADI_CHRONICLE_ROOT` set and has never heard of a universe. It does tomorrow what it does today.

## It is done when

- **T1.** Two sessions run at the same time in two universes on one host, and each episode, record of memory and commit is in the universe of the session that made it.
- **T2.** For each tool of the server plugin that writes, a test with two universes shows that it writes in the session's, and refuses the other.
- **T3.** Every test of today passes with no change in what it expects.
- **T4.** A session that cannot tell its universe writes nothing and says what is missing.

## Questions

| code | question | for | meanwhile |
|---|---|---|---|
| K1 | May one session work in two universes, for a film two creators make together? | Guillaume, Jerry | no (S4). They share one universe where both have a place |
| K2 | Does an agent's own diary go with the universe it wrote about, or with the agent? | Guillaume | with the agent (S12) |
| K3 | Sugi: is one line at the start of a conversation enough to know where you are, or does each answer need to say it? | Sugi | one line, and every tool's answer names its universe |
| K4 | Which agents have a place in Jerry's universe on the first day? | Jerry | none is assumed |
