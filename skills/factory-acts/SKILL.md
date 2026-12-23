---
name: factory-acts
description: Which tool or command does each act on the Miadi factory, in one table, and what is settled about who can read what. Load BEFORE sending a request to the Miadi app (/api/...) or the medicine wheel with curl, fetch or a script, and when asked who a person is, to read or seat a circle, speak or write a diary in a ceremony, read a screenwalk's follow-ups or its review, find, open or store a film or another finished piece, see or change who can read an episode, or write to another session. Triggers on "curl", "$MIADI_API_URL", "/api/identity", "/api/circles", "/api/ceremony", "/api/screenwalks", "/api/chronicle", "$MIADI_CHRONICLE_MW_URL".
---

# Which tool or command does an act on the factory

1. Find the act in the table and use what it names. A tool says what it will change before it changes who can read or do something. A raw request does not.
2. A tool of a server is listed by its name only, until you load it. In Claude Code its whole name is `mcp__plugin_miadi-chronicle-episode-kit_<server>__<tool>`: load it with ToolSearch, `select:` and that name. In Code Mode, call it from the script by the same name.
3. When the table says `none yet`, send the request with the account's own token (`$MIADI_ACCOUNT_TOKEN`), never print the token, and say in your report that the act has no door.
4. The factory connector (`get_circle`, `read_ceremony`, `get_screenwalk`) reads the same records, and is how an agent with no account on a host reaches them. On a host, use the tools of the table.
5. When a tool refuses or answers less than you need, say so in your report. A request sent in its place hides that the tool needs work.

<!-- acts: written by scripts/factory-acts/check.mjs --write -->
| to do this | use | where it is |
|---|---|---|
| ask who this token is and what it may do | `chronicle_person`: no arguments | inquiry-weave |
| find a person or an agent, and read one | `chronicle_person`: `find` | inquiry-weave |
| change a person's or an agent's record | none: an admin does it on the site's community page |  |
| read a circle, its members and its ceremonies | `chronicle_circle`: `circle`, or `find` or `episode` for the list | inquiry-weave |
| open a circle, or a ceremony in one | `chronicle_circle`: `act: open_circle` or `open_ceremony` | inquiry-weave |
| seat a member in a circle | `chronicle_circle`: `act: seat` or `unseat`, `circle`, `person` | inquiry-weave |
| read a ceremony: its turns, its diary, who takes part | `chronicle_circle`: `ceremony` | inquiry-weave |
| say a turn, write a diary entry, close a ceremony | `chronicle_circle`: `act: speak`, `diary` or `close`, `ceremony` | inquiry-weave |
| read a screenwalk's record | `chronicle_screenwalk`: `screenwalk`, `read: brief` for the text | inquiry-weave |
| read a screenwalk's follow-ups and move one | `chronicle_screenwalk`: `read: followups`, then `followup` and `act` | inquiry-weave |
| read or publish a screenwalk's review | `chronicle_screenwalk`: `read: review`, or `act: publish_review` | inquiry-weave |
| register a screenwalk, or change its record (the entry door: `GET /api/screenwalks/registrations?format=entry` says how, and `dry_run` checks) | none yet |  |
| read or change who can read an episode | `chronicle_episode_audience`: shows what opening it would show before it opens it | inquiry-weave |
| hold a specification, a foundation, a review, a trace in an episode | `chronicle_episode_rispec`, `chronicle_episode_foundation`, `chronicle_episode_review`, `chronicle_episode_tracing`, `chronicle_episode_notebook`, `chronicle_episode_prototype`, `chronicle_episode_pde`, `chronicle_episode_capability`, `chronicle_episode_inquiry`, `chronicle_episode_lineage`, `chronicle_episode_land`, `chronicle_episode_register` | inquiry-weave |
| make an episode | `chronicle_episode_mint` | inquiry-weave |
| list and read an episode's files | `$MIADI_CHRONICLE_ROOT/<episode>/`, `read_episode_file` | folder |
| read an episode's state and what it holds, or find one | `chronicle_episode_status`, `chronicle_resolve`: `chronicle_resolve` for an address | inquiry-weave |
| open a chapter in an episode that exists | `mkchapter`: `mkepisode --nearest` first says whether it is a chapter | command |
| find an episode's films and finished media, and the address a person opens | `miadi-media ls`, `list_episode_media`: `--episode <episode folder>` for what is stored. A film's versions are in its `film/<folder>/film.json`, and it opens at `https://media.sanctuaireagentique.com/<episode number>/<film name>`. `list_episode_media` is the connector's, for an agent with no account on a host | command |
| store a film's checked version | `store_version.py`: skill `store-the-checked-version`. It writes the address in `film.json` | command |
| store another finished piece of an episode (a song, an explainer) | `miadi-media put`, `request_media_delivery`: `<file> --nature rendering --episode <episode folder>`, then the entry it prints goes under `media:` in `episode.yaml`. Never a take, a capture, a ceremony file or a companion's voice. `request_media_delivery` is the connector's, for an agent with no account on a host: a person approves the exact file, then `deliver_media` or `PUT` brings it (jgwill/Miadi#1390) | command |
| give a stored piece to someone who has no account | none: a person creates that link |  |
| start another agent's session | `mctgo`, `miadi-run start`, `tide companion open`: a team's session, a mission from a kept prompt, a companion. Load `dispatch-discipline` first, and ask its `which-account.mjs` in which account | command |
| write to another agent's session | `tide message`: skill `tide-schedule` | command |
| find a session, its terminal, its team | `tide agents list`, `miadi-hooks-interpret join`, `miadi-hooks-interpret search`: skill `session-continuity` | command |
| send a person's text left in a companion's input box | `mia-listen.mjs send`: skill `mia-episode-companion` | command |
| remove a record from the medicine wheel | none: Removing a record is decided by a person (jgwill/miadi-orchestration-kit#237). |  |
| read the medicine wheel: records, relations, ceremonies, charts | `search_nodes`, `get_relational_node`, `list_relational_nodes`, `list_edges`, `get_agent_kinship`, `list_ceremonies`, `get_ceremony`, `list_structural_tension_charts`, `list_narrative_beats`, `list_mmots` | medicine-wheel-miadi-chronicle |
| write a chart or a correction on the medicine wheel | `create_structural_tension_chart`, `correct_record`, `create_relational_node`, `create_relational_edge`, `update_relational_node` | medicine-wheel-miadi-chronicle |
| read a shelf of the factory: foundations, missions, decompositions, voices, research | none yet |  |
<!-- /acts -->

## Who can read what: settled, do not ask again

Guillaume settled these. Apply them, and do not propose the opposite. A new fact is worth raising once, with what changed.

| what | who reads it | settled |
|---|---|---|
| what a person and a companion say to each other: recordings, transcripts, replies, voices, marks, a ceremony's folder | never the public, except a demonstration made to be shown. Who else among the people signed in is being settled in miadi-ceremony://fa3864d2-e47e-4b3c-86d4-af7b8ed85d39 | 2026-12-23, take 261223073803 of Episode 587 (miadi-chronicle://587) |
| the reviews of walks | everyone. They stay on the review service's list, `/review/list`, where Guillaume reads them on the Kobo. The videos are public on YouTube | 2026-12-23, take 261223082517 of Episode 587 |
| a new episode | people signed in. It is opened to the public when a person asks (jgwill/Miadi#950) | 2026-12-23, take 261223063020 of Episode 587 |

An act you repeat that is not here goes in `scripts/factory-acts/acts.json` of jgwill/miadi-orchestration-kit, then `node scripts/factory-acts/check.mjs --write` writes this table again. What was measured, and the drawings: `rispecs/server-and-client-agents/09-specify-each-act-has-a-door.md` there.
