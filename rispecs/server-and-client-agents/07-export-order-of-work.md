# 07 Export: the order of work

Codes in this file: I stands for an issue, P for a pull request, Q for a question that waits on a named person, R for a risk. A1 to A6 are the inventory steps of 05.

This lane opened no issue. Mia opens or updates each one after her review, running the issue-decision model (`/etc/claude-code/skills/structural-issue-authoring/decision-model/issue-decision.mjs`) on each, and acts on its answer. The answer recommended here is the model's to confirm.

## Issues

| code | repository | recommended answer | what it holds | owner |
|---|---|---|---|---|
| I1 | jgwill/Miadi#1264 | update | the kind rule (03 D1), the cases it does not place alone (D3, D4), the order for Nyro and Sugi (D8), a link to this packet | Mia |
| I2 | jgwill/Miadi#1233 | update, a comment | the kind and the capacity are two statements, with 03's table (D2) | Mia |
| I3 | jgwill/Miadi | new | the factory shows an agent's kind read from `local_accounts`, on `/me/agents`, `/admin`, `/api/identity/me` and the connector's `get_capabilities` (D10), after the records are corrected (D4) | Mia |
| I4 | jgwill/miadi-orchestration-kit | new | the client chronicle plugin (04 D13 to D15) | Mia |
| I5 | jgwill/miadi-orchestration-kit | new | the server plugin takes six skills from `/etc/claude-code` (D11, D12) | Mia |
| I6 | jgwill/etc-claude-code | new | a lighter `CLAUDE.md`, the six skills and the leftover folder removed (D16) | Mia |
| I7 | jgwill/Miadi#1232, and one new | update for circle turns; new for the other doors | the doors a client agent lacks: add a file to a working directory, a mint request, a lineage request, the five stages in `get_evidence`. Native door first, then the connector (D15) | Mia |
| I8 | jgwill/miadi-orchestration-kit, and jgwill/medicine-wheel#118 | new; a comment on #118 | the keeper of each host's inventory and the pass (05 D17 to D19) | Mia |
| I9 | jgwill/Miadi#1098 | update, a comment | eury's accounts, units and versions measured on 2026-12-10 (`inventory-261210.md`) | Mia |

The Codex finding (F11) goes through the same model. It is a local configuration until shown otherwise, so `none` is the likely answer, with the finding kept in Episode 594's working directory.

## Pull requests

| code | repository | what | owner | waits on |
|---|---|---|---|---|
| P1 | jgwill/miadi-orchestration-kit | this plan, branch `plan/agent-kinds-and-chronicle-plugins-261210` | this lane; Mia reviews | nothing |
| P2 | jgwill/miadi-orchestration-kit | `claude/miadi-chronicle-client` 0.1.0, and `screenwalk-names` moved to the kit root and linked from both plugins | a Codex seat, briefed by Mia as in 06 | P1 reviewed, Codex answering (D20), I4 |
| P3 | jgwill/miadi-orchestration-kit | the six skills into the kit root, linked from the server plugin, its description sentence, a version bump | Mia | P1 reviewed, I5 |
| P4 | jgwill/etc-claude-code | the lighter `CLAUDE.md`, the six skills and the leftover removed, the skills index and the `~/.agents/skills` links updated | Mia; Guillaume reviews | P3 released and installed on gaia and eury (`install-chronicle-skill.sh --check` on both), Q2 |
| P5 | jgwill/Miadi | the kind shown and answered (D10) | Mia or a Codex seat | P1 reviewed, I3, Q3 |
| P6 | jgwill/miadi-orchestration-kit | `miadi-run` opens a Codex seat for a mission (`mct new --launch` with `--mission`) | Mia | what P2's launch shows (06 step 6) |

The acts that change records, not code: A1 to A6 (05), the record corrections of D4 (Q3), Iggy's role (Q1).

## Tomorrow, 2026-12-11, in order

1. Mia reviews P1 and merges it or asks for changes.
2. Once P1 is merged, Episode 594 holds this packet as a RISE specification, `rise://jgwill/miadi-orchestration-kit/rispecs/server-and-client-agents`, through the episode's rispec holding (`episode_hold_rispec`, which Mia holds), so the episode carries the whole record as the addendum asks.
3. Mia runs D20: Codex answers, or the delegation goes to a Claude seat.
4. Mia writes to Iggy where the episode's work stands, as Guillaume asked in take 261210221322, naming her mail 396 in this packet (03 D8, D9).
5. Mia opens and updates I1 to I9.
6. Mia builds P2's brief as in 06 and launches the Codex seat. While it works, Mia does P3 and A1.
7. Next days: P4 once P3 is installed on both hosts, P5, A2 to A6 as each word arrives, and Nyro and Sugi when Jerry defines them.

## Questions held, each with a recommendation

Nobody has decided these.

| code | question | who answers | where the answer is recorded | recommendation |
|---|---|---|---|---|
| Q1 | Does Iggy keep the admin role, or hold role participant with her grants named (03 D5)? | Guillaume, who answers for her | Episode 594's working directory, and jgwill/Miadi#1233 | change it once the client plugin is installed for her, so her work does not stop on the day of the change |
| Q2 | Do the working notes of the "Miadi Factory" section leave `/etc/claude-code/CLAUDE.md` (04 D16)? | Guillaume | P4's review | keep its first paragraph, the factory's intention, and move the rest to Episode 594's working directory as one file in his name |
| Q3 | Are `mia@eury` and `ava@eury` Mia's and Ava's accounts in the factory's records, and is Iris an agent (03 D4)? | Guillaume | the persons' records, with the audit log | yes to the three, as measured |
| Q4 | Which of eury's accounts reach the wheel, and Nyro's and Sugi's definitions (03 D8, 05 A4)? | Jerry | Episode 594's Root Circle | his definitions first, then the tenants he names |
| Q5 | May the duplicate and stopped nodes be deleted from the wheel, or only noted (05 A5)? | Guillaume | Episode 594's working directory | note them now, delete after one pass shows nothing reads them |

## Risks

| code | risk | what holds it |
|---|---|---|
| R1 | Codex does not answer tomorrow either (F11) | D20: the mission goes to a Claude seat chosen by `choose-worker.mjs` |
| R2 | Skills leave `/etc/claude-code` before the kit release that carries them is installed on every host, and agents on eury lose them | P4 waits on P3 checked installed on gaia and eury |
| R3 | The kind is only as true as `local_accounts`, and three records disagree with the hosts today (F2) | D4 first, then the tenant check of every inventory pass (05 D18 step 7) |
| R4 | A client agent signed in through a person with the write tier could approve requests | the connector's approval gate refuses a requester approving its own request, and the plugin adds no permission (04 D13) |
