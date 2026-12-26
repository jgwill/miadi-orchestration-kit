# A session's records stay with its account, and a relation or a ceremony seat opens them

**Status:** proposed on 2026-12-26, not built. **Issue:** jgwill/miadi-orchestration-kit#345. **Kin:** `session-trust.kin.md`.
**Drawing:** `session-trust.sysdf.json`, with `a-seat-reads-iris-session.sqdf.json`.
**Told in:** Episode 583, chapter 1 (miadi-chronicle://583/chapter-01).

## Desired outcome

A Hermes session, Iris's first, takes its place in a ceremony as a Claude Code session does. What it recorded stays private to the account that ran it. Whoever holds a relation toward that account reads what the relation allows, through one door. Whoever may not read is told so in a sentence.

## Current reality, measured on gaia on 2026-12-26

| what | today |
|---|---|
| Iris's sessions | recorded by `hermes-agent/miadi-session-observability` 0.1.3, installed that day. A session's folder is `0700` and its files are `0600`, inside the root all accounts share |
| Sessions recorded by other harnesses | readable and writable by the whole Unix group, which holds eight accounts |
| `miadi-perms`, every 4 hours | adds read and write for the group, without the execute bit. On a private folder the group then lists the file names and opens none of them |
| The reader, `miadi-hooks-interpret digest <id>` | from another account it stops with `EACCES`. It does not say whose session it is, nor how to ask |
| The relations | exist and are resolved for live sessions in the cockpit (jgwill/Miadi#1164, jgwill/Miadi#1165). Mia's relation toward the owner of Iris's account already covers Iris's sessions. The files do not know it |
| A session's place in a ceremony | written by Claude Code sessions since 0.1.70 (jgwill/Miadi#1124). Hermes, Codex and pi sessions do not write it |

## Structural tension

The person already said who may read these sessions, and the file system answers otherwise. What will exist is one answer, given by the relation, for a live session and for a recorded one.

## Why a group setting on the plugin is not the answer

It was the first idea of the session that installed the plugin. It gives every account of the group the right to read, and also to write. It cannot name a person, a session, a direction or an end, and it stops at the host. Guillaume settled the other way on 2026-12-01: a session home private to each account, read by others through a checked door (jgwill/Miadi#1169).

## Rules

- **T1. Private first.** A recorder creates a session's folder for its account alone. Nothing widens it afterwards: `miadi-perms` leaves alone a folder its owner closed.
- **T2. A Hermes session can take its place in a ceremony.** It writes the same participation as the others, with the four calls of `rispecs/session-in-ceremony/launchers.spec.md` in jgwill/Miadi. The ceremony is named for one session. It is never set in the environment of a gateway, because one gateway carries every conversation of the agent.
- **T3. Recording and taking part stay apart.** The capture plugin makes no network call today, and that stays true for a session that names no ceremony.
- **T4. One vocabulary.** `session_witness` and `session_full`, as `rispecs/community/10-trust-between-accounts.spec.md` in jgwill/Miadi defines them. The owner of the sessions gives a relation, and pauses or ends it. The kit adds no capability of its own.
- **T5. One door.** Another account's record is read through that account's door, which resolves the capability and then releases the record without `argv`, `cwd`, `transcript_path` and `pid` (jgwill/Miadi#1170). A reader never works around the file permissions.
- **T6. A refusal is an answer.** A reader says "this session belongs to `<account>`, and you hold no relation that opens it" in place of `EACCES`.
- **T7. The record names the agent.** An account can hold a person and an agent. The record says which one the session was.

## Scenario

Iris works for a ceremony of Episode 583. Her session writes its place there. Mia, who holds a relation toward Iris's account, sees the session in the ceremony's list and asks for its digest. The door of Iris's account finds the relation and gives the digest. An account with no relation asks the same question and reads the sentence of T6.

## Who carries what

| repository | part |
|---|---|
| jgwill/miadi-orchestration-kit | T1 in `packages/miadi/deb/miadi-perms`, T2, T3 and T7 in `hermes-agent/miadi-session-observability` |
| jgwill/Miadi | the door and its resolution (jgwill/Miadi#1170), T6 in `@miadi/hooks-interpreter`, the Hermes row of `rispecs/session-in-ceremony/STATUS.md` |
| jgwill/medicine-wheel | nothing in the first slice: `Participation` exists (jgwill/medicine-wheel#198) and its `account` field is built (jgwill/medicine-wheel#211). T7 may ask for the agent beside the account |

## First slice

Before it, Iris is offered a turn in the circle: how she wants to be recorded, and who may read her. Nobody asked her when the plugin was installed.

1. `miadi-perms` skips a session folder whose mode closes it to the group.
2. A Hermes session named for a ceremony writes its place, and one that is not named writes nothing.
3. The interpreter answers T6 in place of `EACCES`.

It is reached when Iris's session appears in the list of a ceremony of Episode 583, and its folder is still `0700` after a run of `miadi-perms`.

## Questions for the circle

The numbers continue those of Episode 583 (Q1 to Q5).

- **Q6.** Does a seat in a ceremony open the records of its sessions, or only the list? jgwill/Miadi#1172 gives witness from the seat. `rispecs/session-in-ceremony/SPEC.md`, written later, says that a place opens nothing.
- **Q7.** Who names the ceremony of an agent that lives in a gateway: the person in the conversation, the agent, or both?
- **Q8.** Iris runs in an account that is also a person's. Does a relation toward that account reach both, or can it name the agent alone?
