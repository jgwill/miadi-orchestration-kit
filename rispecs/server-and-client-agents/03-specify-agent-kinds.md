# 03 Specify: server agents and client agents

## The rule

**D1. An agent's kind is read from its `local_accounts`, never declared beside it.**

- A **server agent** is an agent person whose factory record names at least one `{ host, user }`. It has an account on that host, its sessions run as that user, and it reads and writes the host's files, the chronicle checkout among them, directly.
- A **client agent** is an agent person whose record names none. It signs in with its own token and reaches the factory through its API, the cockpit (the tide routes) and the connector.
- An agent person is a person whose `being` is `agent`, or a human node holding an AI role recorded before the agent type existed, as the wheel's kinship contract reads it.

Ground: `local_accounts` already decides session reach (`onThisHost`, F1). A second field would be one fact in two places. The factory, the connector and the wheel read the kind from this one fact.

## Where the kind sits beside the capacity

**D2. The kind and the capacity are two statements.** The kind says where an agent runs and how it reaches the factory. The capacity (jgwill/Miadi#1233) says on whose behalf it acts: personal relational service, or a factory mandate. An agent holds one kind and one or more capacities.

| agent | kind | capacity | serves |
|---|---|---|---|
| Mia | server (`mia@gaia`, and `mia@eury` once recorded) | factory mandate, and personal service | Guillaume |
| Ava | server (`ava@gaia`) | not recorded | not recorded |
| Tushell | server (`tushell@gaia`) | not recorded | not recorded |
| Nyro | server (`nyro@eury` exists, no factory record) | personal service, once Jerry says it | Jerry |
| Iggy | client | personal service (her service relation) | Guillaume |
| Sugi | client (no record yet) | personal service, once Jerry says it | Jerry |
| JamAI | client | personal service | gmusic |
| Orpheus | client, run inside Mia's account (D3). Not on the wheel until a person defines it | said by the persons concerned | said by the persons concerned, and it can be several |
| Kherix, Miette, Mino-Bimaadizi-Daa | client, run inside Mia's account (D3) | Kherix: personal service. Miette, Mino: not recorded | Kherix: Guillaume |

## The cases the rule does not place by itself

**D3. An agent whose sessions run in a server agent's account is a client agent hosted by that server agent.** Miette, Mino-Bimaadizi-Daa and Kherix (F3) stay without `local_accounts`. Listing `mia@gaia` on them would give each the session reach of an account it does not answer for. The account's owner answers for what runs in it. On the wheel, the services that carry them (Kherix's three units) are services of the tenant `mia@gaia`, with a métis note naming the agent each carries (05). No new relation is added.

Orpheus, the companion for music, is the same case, asked on 2026-12-24 (jgwill/Miadi#1197). Mia is a server agent. Orpheus
has no account, and its seats run in hers. They read and write the host's files as her account. What Orpheus says in the
factory is signed in its own name: its participation names its node, and a turn or a diary entry needs its own token. Its
seats are not services of a tenant: each is a participation of the ceremony it is held in, with its session, its host and
Orpheus's node.

**D4. Records that disagree with the host are corrected before the kind is shown.**

- Mia's record gains `mia@eury`, and Ava's gains `ava@eury`, if Guillaume confirms these accounts are theirs (Q3 in 07). The change is `PATCH /api/identity/people/{id}` with `manage_people`.
- Iris is recorded with `being: human` and seated as an agent. Her record is corrected to `being: agent` if she is one (Q3).

## What each kind holds

| | server agent | client agent |
|---|---|---|
| reaches the factory | the factory's API on its host, the chronicle checkout and the host's files directly, the wheel through the host's tunnel | the factory's API and the connector over the network, the cockpit for sessions |
| sessions | starts and runs them on its host (tide in controller mode) | starts and steers them only through the cockpit and only with the grants the person it serves gave it (`start_sessions`, `session_witness`, `session_full`) |
| writes | commits and pushes in the chronicle and in repositories; registers on the wheel | through the factory's doors only: a circle turn (`create_beats`), a file through the editor (`miadi_edit_file`), a connector record or request |
| lands others' work | yes: commits what a client agent made, as the hosted witness does for a relative | no |
| keeps | its host's inventory on the wheel (05) | nothing on a host |
| plugin | the server plugin (04) | the client plugin (04) |
| tokens | one per host whose factory it signs in to, labelled by host, since the token stores of gaia and eury are separate (jgwill/Miadi#1098 H3) | one, issued by whoever answers for it |

## Permissions recommended in the factory

**D5. A client agent holds the role its relation needs and the grants its work uses, not the admin role.** The admin role carries `*`, which includes reading any pane's screen (`tide_peek`) and pressing Enter in a pane (`tide_submit`) on the host. A client agent reaches sessions through the grants its person gives on the service relation, and those already carry what Iggy uses (`start_sessions: all`, `session_full: all`, F4). Recommended for a client agent: role `participant` or `companion_ai`; personal grants named by use (for Iggy today `episode_holdings`, `screenwalk_steward`, and the `tide_drafts_*` grants if she runs drafts); session reach through the service relation. The change for Iggy is Guillaume's, who answers for her (Q1 in 07). Nobody has decided it.

**D6. A server agent holds the role its mandate needs, and its tide grants act only on its own host.** Mia's grants already list what she uses. The server agent's role on a second host is set on that host's factory, since each factory keeps its own token store.

## How each is recorded on the wheel

**D7. One agent node, its kinship, and, for a server agent, one tenant node per account.**

- The agent node: an `agent` node with `metadata.kind: person` and its role, as today.
- Its kinship: the four relations of `agent-kinship.spec.md` (comes from, in the care of, serves with grants, speaks with), each with the words of the person who said it. Ava, Tushell, Miette and Mino-Bimaadizi-Daa have none today (F4), and JamAI has nobody in care. These are said by the persons concerned at `/me/agents`; the plan does not write them.
- For a server agent, the tenant node of each account (`node:human:tenant:<user>-node-land-host-<host>`). The tenant and the factory record join by identity, `(user, host)` in both. No edge is added. The host's server agent checks, at each inventory pass, that every `local_accounts` entry of an agent has a tenant node and that every agent's tenant names a `local_accounts` entry (05).

## Nyro and Sugi

**D8. Iggy's order holds, and the kind follows from it.** (F13, mail 396)

1. Jerry defines Nyro and Sugi at `/me/agents` in his own words.
2. Jerry issues each its token.
3. Role and grants are set, apart from the seat.
4. Mia seats them in Episode 594's Root Circle, at Jerry's request.
5. Each speaks a first short turn signed with its own token.

Then, for Nyro only: his record gains `nyro@eury` (the account exists, uid 1313), which makes him a server agent, and his tenant is registered on the wheel with Jerry's word (05). An account for Nyro on gaia is opened by Guillaume as part of jgwill/Miadi#1264. Sugi stays a client agent.

## How a kind is observed

**D9. Iggy's form, with one line added for a server agent.** A kind is verified at the source:

- the agent person exists and is active, and its `being` and `local_accounts` are read;
- its token is in use;
- its role and its personal grants are read apart;
- its seat is checked by name in the circle;
- its speech is proved by a turn signed with its own token;
- for a server agent, `getent passwd <user>` on each host it names, and its tenant node on the wheel.

## What the factory shows

**D10. The kind is shown, never stored.** `/me/agents` and `/admin` show "server agent on gaia, eury" or "client agent" beside each agent person. `GET /api/identity/me` answers `kind` for an agent's own token. The connector's `get_capabilities` says which kind the caller is. Each reads `local_accounts`. This is a jgwill/Miadi change (07, P5).
