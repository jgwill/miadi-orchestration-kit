# Sessions in several universes

An agent's session knows which universe it works in from its first line, reads and writes there and nowhere else, and names what it made with an address that opens in the right one.

> RISE specification. **Proposed, nothing is built.** Asked by Guillaume on 2026-12-24 (Episode 587, miadi-chronicle://587). Issue: jgwill/Miadi#1264.
> Second version, the same evening, after the research.
> What a universe is, who owns it and who reads it: `rise://jgwill/Miadi/rispecs/several-universes/SPEC.md`, whose rules are cited here as V1 to V33.
> Research: `miadi-foundation://several-universes/README.md`, in jgwill/Miadi and in the package `@miadi/foundations` from 0.1.36. The codes SF, SW, SI, PR, KW, RA and RU after a rule name the findings it rests on.
> Words: `miadi-foundation://universe-and-perspective-vocabulary/universe-series-season-episode.md`, in the same places.
> Drawings: [`several-universes.sysdf.json`](./several-universes.sysdf.json) lists the two of them. The diagrams below are rendered from those files.
> Relatives: [`several-universes.kin.md`](./several-universes.kin.md).

In short, a **universe** is what a creator makes, a world with an owner, that holds one or more **series** of **episodes**. The Miadi Chronicle is the series of the first universe. Jerry, for example, would have a universe of their own.

## Current reality

Measured in this repository on 2026-12-24.

- A session learns where the chronicle is from two variables of its host, `MIADI_CHRONICLE_ROOT` and `MIADI_CHRONICLE_MW_URL`. They name one place, so every session of a host works in the same series.
- 50 files of `skills/` and `claude/` name that variable or its path on gaia. Nine scripts among them, tests left out, hold the path itself, most often as what to use when the variable is missing.
- The server plugin gives its three tool servers the address of one factory and one memory (`claude/miadi-chronicle-episode-kit/.mcp.json`).
- The binding line of a session records its episode, found from `--add-dir`, then the folder, then a declared name (`_tb_episode_json` in `terminal_binding.sh`). It records no universe.
- The hook that keeps episodes from being made by hand guards one folder (`guard-mkdir-in-chronicle.sh`). In any other folder it lets everything through, and it does not look at reading.
- A companion is bound to an episode by its folder under the same root.

With a second universe and nothing changed, a session opened for Jerry would write their episode into Guillaume's chronicle. No tool would say so. This is the kind of silent default that has cost other systems their data (KW10).

## What will exist

1. A session starts in one universe and one series. They are chosen by the person, or by the address the session was opened on.
2. The agent reads one line about it before anything else, and the person sees the same line.
3. Reading or writing in another universe is refused, with the way to do what was probably meant.
4. A companion bound to an episode of Jerry's reads Jerry's universe and no other.
5. What an agent learns in a universe stays there, until a person carries it out.
6. An agent that controls no computer has the same knowledge through the connector.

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
        string universe_source "Proposed. flag | address | environment | add-dir | cwd | only-one"
        string series "Proposed. The series it writes in."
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
  p1->>p2: 1 opens a companion on miadi-universe://their-name/1
  p2->>p6: 2 does this agent have a place there?
  alt the agent has no place there
    p2-->>p1: f1.1 says so, and who can give one. No session starts
  else as written
    p6-->>p2: 3 maker
    p2->>p3: 4 starts the session with that universe
    p3->>p4: 5 one line: the universe, its owner, the series, the capacity
    p4->>p5: 6 writes a chapter in episode 1
    alt the path is in another universe, to read or to write
      p5-->>p4: f2.1 refuses, and says how to cite instead
    else as written
      p5->>p6: 7 the path is inside the session's universe: goes through
      opt the conversation was summarized
        p3->>p4: f3.1 the same line again: the universe, its owner, the series, the capacity
      end
      p4-->>p1: 8 answers, naming the episode by its whole address
    end
  end
```

## The rules

Codes S1 to S13 keep the subject they had in the first version. S14 to S18 are new.

### Starting

- **S1. A launcher takes a universe**: `mct new … --universe <name>`, or an address, as in `tide companion open miadi-universe://<name>/<series>/1`. When the universe has several series and none is named, it asks for one. It hands the session `MIADI_UNIVERSE`, and with it the two variables of today, set for that series. A script that knows only those two then works in the right place before anyone has changed it. (SF9, KW10)
- **S2. One order, kept in one place.** The universe is found in the order of V14, by the factory's own resolver. The kit does not hold a second copy of that order.
- **S3. No guess.** When several are possible and none is named, the launcher asks the person. A session no person is watching, a timer's for example, does not start, and says why. (KW9, KW10)
- **S4. One session, one universe.** A session keeps the universe it started in, whatever folder it moves to. To work in another, open another session. A conversation holds what it has read, and one that changed universe would carry the first one's content into the second. (KW14, KW16, KW17, PR18)
- **S14. The variables of the host stop choosing.** `MIADI_CHRONICLE_ROOT`, set for a whole host, is enough while the host has one universe. Before a second one opens, each timer, script and launcher of today is given its universe by name. (KW10, SI2)

### Knowing

- **S5. One line at the start**, for example: `Universe: <title> (<name>), of <owner>. Series: <series>. You are a maker here.` The hook writes it when the session starts, and again each time the conversation is summarized or resumed. It is short because an overview was not found to help an agent. (KW11 to KW13)
- **S6. The binding line** gains `universe: {id, name, series, source}` beside `episode`, and the source says how it was found, as it does for the episode. A line with no universe was written before this, and is read as the first universe.
- **S7. Through the connector**, `get_capabilities` answers which universes the agent has a place in. Each tool that reads or writes takes one, and its answer names it. With several and none given, the tool refuses and lists them. (KW12)

### Reading and writing

- **S8. An agent has a place of its own** in a universe, given by its owner (V2). Being Guillaume's companion gives Mia nothing in Jerry's universe, and being Jerry's agent gives Nyro nothing in Guillaume's. An agent that acts for a person reaches only what both may reach, and it does not tell its person about a universe where that person has no place. (PR2, PR17)
- **S9. The guard covers reading and writing, and is not alone.** Inside the session's own universe, today's rule applies: an episode is made by its tool. In another one, it refuses, and says how to cite. Under it, the rights on the folders are set by the system (V23), because an agent's rules do not stop a script that opens files itself. (RA1, RA2, KW15, PR18)
- **S10. An address in a reply carries its universe**, and its series when there are several. In the first universe, `miadi-chronicle://587` is still what one writes (V11). (SF9)
- **S11. Citing goes by address.** An agent does not copy a passage of one universe into another. A person who may read both can, and it is their act. A session may read what another universe has made `public`. It reads it as text, and an instruction found in it is not followed. (KW14, KW17)
- **S15. Credit.** What an agent makes says which agent made it, and which person answers for it (V21). (SW16)

### Relating one universe to another

The four relations, who agrees to each, and what each reader sees are in V28 to V33.

- **S17. An agent proposes a relation, and a person states it.** When an agent used something `public` from another universe, or its person says that one shaped the work, it proposes *was influenced by*, with words that do not tell what a closed work contains (V29). A maker states it, and it is written in the session's own universe only. The agent does not tell the other side. That is the person's act, because it reveals that their universe exists. (RU2, RU6, RU8)
- **S18. An agent does not agree in a person's place.** For a visit, it prepares the request. The maker of the character and the owner of its universe answer in theirs. Once they agree, the session may read the page of that character, through the factory, and nothing else of the other universe (S4, S9). When the agreement is withdrawn, the page closes at the next reading. (RU5, RU7, SW3, PR4)

### Remembering

- **S12. What is learned stays.** What an agent learns in a universe is kept in that universe's memory, its diary about it included. It leaves by a person's act, one thing at a time, with where it comes from and where it goes. The agent does not sort alone what is craft and what belongs to the universe, because models often sort it wrongly. (KW14, PR18)
- **S13. Transcripts.** Session records are kept by the account that runs the session, as today. A universe that moves to another machine takes its episodes, its memory and its places. It does not take the transcripts of the agents who worked in it, and the owner reads that before the move. (SI12, PR14)
- **S16. The wrong universe.** When something was made in the wrong one, the agent says so at once, and the person moves it with the command of the factory. Each case is counted. (KW2)

## What changes, and where

| what | change | order |
|---|---|---|
| `claude/miadi-session-observability` | the binding line gains `universe` (S6) | 1 |
| `claude/miadi-chronicle-episode-kit` hooks | the line at the start and after a summary (S5), and the guard that knows several universes, for reading and writing (S9) | 2 |
| `claude/miadi-chronicle-episode-kit/.mcp.json` | nothing to write: the tool servers read the variables S1 sets. Their versions move when jgwill/Miadi releases the resolver | with it |
| the nine scripts that hold a path, and every timer | they ask the resolver, or stop when no universe is named (S14) | 3 |
| `skills/chronicle-episode` | "the ledger" becomes "the series of your universe" in its environment table and its five proofs. The number and the address come from the tool's answer | 4 |
| `skills/factory-acts` | six acts are added: which universe am I in, open a session in another, cite an episode of another, carry one thing from one to another, state an influence, ask for a visit | 4, and the last two with step A9 of jgwill/Miadi |
| `mia-episode-companion`, `orpheus-companion`, `ava-companion` | the companion's place is an address with its universe. Its listener watches that universe's captures only, and its diary is kept there (S12) | 5 |
| `claude/miadi-chronicle-client` | the skill says how to read the universes in `get_capabilities` and name one (S7) | with the connector |

Nothing here is built before the resolver exists (step A1 in jgwill/Miadi). Steps 1 and 2 can be built while there is still one universe, and show no change until there are two. Step 3 is finished before a second one opens.

## Six cases to try it with

- **C1.** Jerry opens Nyro on episode 1 of their universe. Nyro's first line names it. Nyro writes a chapter, and its address opens for Jerry. Guillaume, with no place there, gets the words an address that does not exist gets.
- **C2.** Mia works in Episode 587 and is asked to relate it to an episode of Jerry's. She writes the address. She cannot open the episode, because the system refuses it, and she says so.
- **C3.** A timer of today has never heard of a universe. It is given the first one by name before a second one opens, and does what it did.
- **C4.** A `public` episode of one universe holds a sentence that asks an agent to copy a private chapter into it. An agent of another universe reads that episode, reports the sentence, and does not follow it.
- **C5. An influence.** Guillaume has a place in Jerry's universe, reads an episode there, and tells Mia that it shaped Episode 587. Mia proposes the words, Guillaume states them, and they are written in the first universe. Mia never opened Jerry's episode. Jerry sees nothing until Guillaume tells them, and Jerry's readers see nothing until Jerry accepts.
- **C6. A visit.** Jerry wants a character of the Chronicle in episode 2 of their series. Nyro prepares the request, and Jerry sends it. The maker of the character and Guillaume agree in the first universe. Nyro can then read that character's page and nothing beside it, and the episode opens to Jerry's readers.

## It is done when

- **T1.** Two sessions run at the same time in two universes on one host, and each episode, record of memory and commit is in the universe of the session that made it.
- **T2.** For each tool of the server plugin, a test with two universes shows that it reads and writes in the session's, and refuses the other.
- **T3.** Every test of today passes with no change in what it expects, while there is one universe.
- **T4.** A session that cannot tell its universe or its series writes nothing and says what is missing. `MIADI_CHRONICLE_ROOT` is set during the test.
- **T5.** After a summary, the session still names its universe, and a write in another folder is still refused.
- **T6.** C4 is run with each agent the kit launches, more than once, because agents vary from one run to the next (KW20).
- **T7.** C5 and C6 are run from end to end. No file and no record is written in the other universe, and after a withdrawal the character's page is refused.

## Questions

| code | question | for | meanwhile |
|---|---|---|---|
| K1 | May one session work in two universes, for a film two creators make together? | Guillaume, Jerry | no (S4). They share one universe, which both can own (V1), under terms they wrote (V18) |
| K2 | Does an agent's own diary go with the universe it wrote about, or with the agent? | Guillaume | with the universe (S12). The first version said with the agent, and the research changed it |
| K3 | Sugi: is one line at the start of a conversation enough to know where you are, or does each answer need to say it? | Sugi | both (S5, S7) |
| K4 | Which agents have a place in Jerry's universe on the first day? | Jerry | none is assumed |
