# 04 Specify: the chronicle plugins on the server and on the client

## The server plugin

**D11. The server plugin is `claude/miadi-chronicle-episode-kit`, under its current name.** Every host installs it under that name (`scripts/install-chronicle-skill.sh`, the plugin cache), so a rename would break each install for no change in what it does. Its description gains one sentence: it is for a server agent, an agent with an account on a host that holds the chronicle checkout.

What it needs on the host, already true on gaia and eury (F6):

- `MIADI_CHRONICLE_ROOT` and the checkout, pushing to `/srv/git/jgwill/episodes.git` on gaia;
- `mkepisode` (with `--adopt`), `passages` >= 0.3.0, `npx`;
- `MIADI_API_URL` and a token for the episode door;
- the wheel at `MIADI_CHRONICLE_MW_URL` (the ilex tunnel on port 8040);
- the voice audio folder for `miadi-voice`.

**D12. Six skills move from `/etc/claude-code/skills` into the kit and the server plugin links them.** The body of each goes to the kit root, `skills/<name>/`, the place `chronicle-episode` moved to on 2026-09-04, so Codex, Gemini and pi read the same text through `~/.agents/skills` links. The server plugin's `skills/` links each one, as it links `chronicle-episode` today.

| skill in `/etc/claude-code/skills` | goes to | why |
|---|---|---|
| `miadi-chronicle-to-twine` | server plugin | works on the chronicle checkout and the Twine story folders on disk |
| `miadi-chronicle-twine-style-signature` | server plugin | applies to the books the skill above writes on disk |
| `miadi-stack-map` | server plugin | the repositories, paths, hosts and services of the hosts |
| `eury-qmd-inquiry` | server plugin | the QMD knowledge layer, reached from a host |
| `dispatch-discipline` | server plugin | a dispatch opens tmux or herdr seats on a host |
| `pde-vessel-ceremony` | server plugin | writes a `.pde/` folder into a checkout on the host and commits it |
| `structural-issue-authoring` | stays | host law for every agent and harness on the host. Codex and Gemini read it through `~/.agents/skills` |
| `pipeline-masks-the-exit` | stays | any agent that runs Bash on the host |
| `rise-framework` | stays | the method, wrapping `llms-rise-framework.txt` which llms-txt distributes to `/etc/claude-code` |
| `chronicle-episode` | removed | an empty leftover holding `__pycache__` since `5d866e1` (F8) |

The two Twine skills came to `/etc/claude-code` on 2026-08-16 from jgwill/miadi-passages because its two host checkouts had diverged. The kit removes the same divergence: one repository, installed per host by its install script.

## The client plugin

**D13. `claude/miadi-chronicle-client` 0.1.0 carries the connector, one skill, one shared skill and one command, and nothing that touches a disk.**

```
claude/miadi-chronicle-client/
├── .claude-plugin/plugin.json
├── .mcp.json                      one server: the factory connector
├── skills/chronicle-client/       how a client agent works an episode through the connector
├── skills/screenwalk-names ->     ../../../skills/screenwalk-names (moved to the kit root, D14)
├── commands/episode-status.md     an episode's state through get_evidence
└── README.md                      install, sign-in, what it can and cannot do
```

`.mcp.json`:

```json
{
  "mcpServers": {
    "miadi-factory": {
      "type": "http",
      "url": "${MIADI_CONNECTOR_URL:-https://mcp.sanctuaireagentique.com/mcp}"
    }
  }
}
```

- Sign-in is the connector's OAuth (dynamic client registration and PKCE), so the person's machine keeps no token in an environment variable. The `${VAR:-default}` form is the one the episode kit's `.mcp.json` already uses.
- An agent without a browser, such as a headless seat, can send its own person token instead. The README gives that form with `"headers": { "Authorization": "Bearer ${MIADI_ACCOUNT_TOKEN}" }`.
- The connector applies the caller's tier and grants (F7). The plugin adds no permission.

No hook, no `mkepisode`, no `git`, no host path. A client agent's writes are the connector's records and requests, and the factory's doors under its own token.

**D14. `screenwalk-names` moves to the kit root and both plugins link it.** Its body lives today inside the server plugin. Naming a screenwalk needs no disk, and a client agent with `screenwalk_steward` (Iggy) registers names through the factory.

### What the client skill says

`skills/chronicle-client/SKILL.md` maps each act of the `chronicle-episode` skill to its path through the connector. Where no path exists, it says so and names the issue, so a client agent never improvises a host path.

| act | server plugin | client plugin | what is missing on the client path |
|---|---|---|---|
| who am I, what may I do | `GET /api/identity/me` | `get_capabilities` | the kind (03, D10) |
| find an episode | `chronicle_resolve` | `get_context` with `miadi-chronicle://<n>` | nothing |
| an episode's state | `/episode-status`, `chronicle_episode_status` | `get_evidence` | the five stages (commit, receipt) |
| read a file | the disk | `read_episode_file` (md, txt, yaml, yml, json) | nothing for text |
| add a file to a ceremony's working directory | the disk, then commit and push | none: the editor at `/e` edits existing files only | a door that adds a file, the case Iggy names in mail 396 |
| mint an episode | `/mint-episode` | none | a mint request that waits for approval |
| hold a review | `chronicle_episode_review` | `link_review_to_episode` (waits for approval) | nothing |
| relate two episodes | `chronicle_episode_lineage` | none (`link_records` stays in the connector's ledger) | a lineage request |
| speak in a circle | the ceremony route with a seat | none in the connector | turns through the connector, jgwill/Miadi#1232 |
| note something on an episode | the disk | `append_observation` with the episode in `refs` | nothing |
| steer a session | tide on the host | `request_session_steer` (waits for approval), or the cockpit with the service relation's grants | nothing |
| an episode's voice | `miadi-voice` | none | stays with the server plugin |
| the wheel | the wheel's MCP | none | the readings through the factory, `09-agents-of-a-person` FN6 |

**D15. Each missing door is built in the factory first, then in the connector.** This is the parity rule stated on jgwill/Miadi#1233 on 2026-12-08: the native API is the boundary, the connector composes it, and a contract test reads the same act through both.

## What `/etc/claude-code/CLAUDE.md` keeps

**D16. The file keeps the law every agent on the host follows, in any harness, and points to the server plugin for the rest.** Sizes measured on 2026-12-10 (30,583 bytes in all):

| section | bytes | becomes |
|---|---|---|
| Instructions starting | 490 | stays |
| Miadi Factory, with Mia's workspace, the scratchpad and Miadi Factory as Game | 4,548 | the first paragraph, the factory's intention, stays. The working notes move to Episode 594's working directory, with Guillaume's word (Q2) |
| Clear, Concise, Actionable Communication (Do, Do not, Framework vocabulary, Precedence) | 2,881 | stays |
| Reference Points | 1,088 | stays |
| Hard Operational Boundaries | 1,309 | stays |
| Aliases, Examples | 2,101 | stays |
| RISE acronym and RISE Framework Guidance | 554 | stays |
| Pattern Alert, git add, Checkpoint Gates, Word Count | 1,068 | stays |
| Issue Authoring | 719 | stays |
| Miadi addresses in every reply | 1,720 | stays. The client skill carries the address grammar too |
| PDE Before External State | 804 | one line naming the skill, now in the server plugin |
| Sunwise Law | 2,217 | stays |
| Look Before You Dispatch | 213 | one line naming the skill, now in the server plugin |
| Miadi stack paths, with the two resident truths, and the SharedSpark folder naming | 972 | moves into `miadi-stack-map` and the server plugin's README |
| Infer the Trivial Non-Destructive Finish | 2,760 | stays |
| Skills index | 2,792 | the three skills that stay, and one line: a server agent's skills are in the kit's server plugin |
| Capabilities | 2,615 | the pointer to `mw-repomap` and the name of `capability:executable-decision-model` stay. The table of models and the read-gate rule move to the server plugin, since they run host scripts with the host's Jev key |
| This repo obeys its own gate, and the `llms-*` files | 1,701 | stays |

Result: about 20,700 bytes if the working notes move, about 24,600 if they stay, against 30,583 today. The moves are made in one pull request to jgwill/etc-claude-code, after the server plugin that receives them is released and installed on gaia and eury (07). The file is Guillaume's host law, so that pull request is reviewed by him.
