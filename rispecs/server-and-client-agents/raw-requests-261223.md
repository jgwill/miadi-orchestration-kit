# The acts agents did by a raw request, and why

Measured on 2026-12-23 for jgwill/Miadi#1267, from Guillaume's take 261223064151 in Episode 587 (miadi-chronicle://587): an act that agents repeat is done through a tool or a command, not through `curl`. It covers 2026-12-09 12:05 to 2026-12-23 12:05 UTC. [`what-a-server-agent-does-261222.md`](./what-a-server-agent-does-261222.md) counts the same days by command name and is not repeated here.

The table to use when you have an act to do is in [`09-specify-each-act-has-a-door.md`](./09-specify-each-act-has-a-door.md). This file is the measure behind it.

## How it was measured

```bash
node scripts/factory-acts/measure.mjs --out <folder>     # about a minute
node scripts/factory-acts/table.mjs --in <folder>
```

- It reads the shared session capture through `@miadi/hooks-interpreter`, so every account is in it.
- It reads `curl`, `fetch`, `urllib` and the other request libraries, in a command, in a Code Mode script, and in a program written to a file and then run.
- **Tests are counted apart:** 727 requests that ask only whether the site answers, that draw a page, or that read a route the session was changing.
- 45 requests are in no act. They go to the companion's phone line, to Langfuse, or to an address the command does not say.
- "Listed" is read from the plugins the session started with. The capture does not say whether the server answered.

## What was found

- **F9. 33 of 163 sessions did an act by a raw request: 639 requests in 562 commands.** 20 sessions are in `mia`, 13 in `jgi`. Mia's first count was 36 of 131 sessions and 823 commands, with the tests in it.
- **F10. One session sent most of them.** The companion seat of Episode 587 sent 396, all inside Code Mode scripts. Nine sessions sent theirs from a script.
- **F11. 393 of the 639 had no door.** They are who a person is, a circle and its ceremonies, a screenwalk's follow-ups and review, the shelves of the factory, and the removal of a record from the wheel.
- **F12. For 161 of those, a skill of this kit tells the agent to send the request.** Seven skills give the address and the body: `chronicle-episode`, `mia-episode-companion`, `ava-companion`, `closing-a-cycle`, `witness-a-circle-session`, `mia-ava-podcast` and `drafts-witness`.
- **F13. A tool that is listed is almost never called.** 67 sessions started with the server plugin. Two called its `inquiry-weave` server, two called its medicine wheel server, and none called `miadi-voice`. Two sessions searched for one of these tools by name. A session sees only a tool's name until it looks for it. The skill that names these tools, `chronicle-episode`, was loaded in two sessions.
- **F14. One session was refused.** `chronicle_episode_number` answered 401 to session `be56f953`, because the server had no token there. The session then sent the request with a token of its own.
- **F15. Slower was not measured.** No duration was compared, so this file does not say whether a tool was left for its speed.

## The acts

Requests and sessions, then the calls of the same act through its door. The number after a reason is its count of sessions.

| act | requests/sessions | through a door | door | why the request |
|---|---|---|---|---|
| ask who this token is and what it may do | 25/10 |  | none | no door, and a skill teaches the request (10) |
| find a person or an agent, and read one | 37/7 |  | none | no door, and a skill teaches the request (7) |
| change a person's or an agent's record | 5/3 |  | none | no door (3) |
| read a circle, its members and its ceremonies | 11/1 |  | none | no door, and a skill teaches the request (1) |
| open a circle, or a ceremony in one | 7/1 |  | none | no door, and a skill teaches the request (1) |
| seat a member in a circle | 39/1 |  | none | no door, and a skill teaches the request (1) |
| read a ceremony: its turns, its diary, who takes part | 21/2 |  | none | no door, and a skill teaches the request (2) |
| say a turn, write a diary entry, close a ceremony | 21/2 |  | none | no door, and a skill teaches the request (2) |
| read a screenwalk's record | 11/1 |  | none | no door (1) |
| read a screenwalk's follow-ups and move one | 87/2 |  | none | no door (2) |
| read or publish a screenwalk's review | 74/1 |  | none | no door (1) |
| register a screenwalk, or change its record | 7/2 |  | none | no door (2) |
| read or change who can read an episode | 28/1 |  | `chronicle_episode_audience` | the door did not exist yet (1) |
| hold a specification, a foundation, a review, a trace in an episode | 17/3 | 2 | `chronicle_episode_rispec` | listed, and never called (1); the session used the tool, and sent the request too (1); the server refused this session (1) |
| make an episode | 0/0 |  | `chronicle_episode_mint` |  |
| list and read an episode's files | 27/5 | 3 | `$MIADI_CHRONICLE_ROOT/<episode>/` | the same content is on the disk (5) |
| read an episode's state and what it holds, or find one | 53/11 |  | `chronicle_episode_status` | listed, and never called (8); not listed: the session had no plugin that carries it (2); the server refused this session (1) |
| write to another agent's session | 3/2 |  | `tide message` | the session used the command, and asked the site too (2) |
| find a session, its terminal, its team | 25/6 |  | `tide agents list` | the session used the command, and asked the site too (6) |
| remove a record from the medicine wheel | 33/1 |  | none | no door (1) |
| read the medicine wheel: records, relations, ceremonies, charts | 87/13 | 46 | `search_nodes` | listed, and never called (8); the session used the tool, and sent the request too (2); not listed: the session had no plugin that carries it (3) |
| write a chart or a correction on the medicine wheel | 6/2 | 5 | `create_structural_tension_chart` | the session used the tool, and sent the request too (1); listed, and never called (1) |
| read a shelf of the factory: foundations, missions, decompositions, voices, research | 15/7 |  | none | no door (7) |
