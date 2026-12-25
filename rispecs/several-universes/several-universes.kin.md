# Sessions in several universes: kin

> Speaks for `./SPEC.md`.

## Came from

| relative | where it lives | what it gave |
|---|---|---|
| Guillaume's take of 2026-12-24 | Episode 587 (miadi-chronicle://587) | a person, their agent and every part of the factory can choose a universe, and a pull request in each repository |
| Guillaume's take 261224215058 | Episode 587 | characters who come from another universe, and an episode shaped by one of Jerry's (S17, S18) |
| jgwill/Miadi#1264 | the issue | Jerry's place, with Nyro and Sugi, two kinds of agents |

## We rely on

| relative | where it lives | what it asks of us |
|---|---|---|
| Several universes in the factory | jgwill/Miadi, `rispecs/several-universes/` | The universe, the place and the resolver are defined there. A change to them begins there |
| The research | jgwill/Miadi, `foundations/several-universes/`, and `@miadi/foundations` from 0.1.35 | The findings each rule names. When one is corrected there, the rule is read again |
| The vocabulary foundation | jgwill/Miadi, `foundations/universe-and-perspective-vocabulary/` | Its words. "Universe" never names a grouping of terminals, which is `domain` (D3) |
| Server agents and client agents | `../server-and-client-agents/` | The two kinds (S1 to S6 for one, S7 for the other), and its list of the ways a session starts |
| The binding line | `claude/miadi-session-observability/hooks/claude_hooks/terminal_binding.sh` | One more field, written the way `episode` is |

## Relies on us

| relative | where it lives | what we owe it |
|---|---|---|
| The companions | `claude/mia-episode-companion`, `claude/orpheus-companion`, `claude/ava-companion` | An address that names the universe, a listener that hears only that one, and a diary that stays in it (S12) |
| tide, when it brings a session back | jgwill/Miadi, `rispecs/tide-runtime/` | The universe on the binding line, so that a restored session returns to the one it left |

## Walks beside

- `../session-exit-reasons/` and `../agent-memory-provenance-framework/`. They say where a thing was learned and how sure it is. S12 adds in which universe.

## Holds a decision

| decision | who holds it |
|---|---|
| K1, K2 | Guillaume |
| K3 | Sugi, with Jerry |
| K4 | Jerry |
