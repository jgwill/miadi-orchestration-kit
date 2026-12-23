---
name: chronicle-client
description: Work a Miadi Chronicle episode through the factory connector from a client seat. Use for episode identity, status, file reads, observations, review requests, and session steering, or to identify an act that needs a factory capability.
---

# Chronicle through the factory connector

Call `get_capabilities` first. It gives the signed-in identity, tier, scopes, and tool availability. Use the seat's own Miadi identity and act within its grants. The plugin adds no permission. MCP tools use the `mcp__plugin_miadi-chronicle-client_miadi-factory__` prefix. Use ToolSearch when a tool is deferred.

## Use Miadi addresses

Give the address the first time you name a Miadi object in a reply. Use the full identifier returned by the service. Use `miadi-chronicle://<number>` for an episode, `miadi-ceremony://<uuid>` for a ceremony, `miadi-circle://<circle node id>` for a circle, `miadi-review://<uuid>` for a review, and `miadi-screenwalk://<id>` for a screenwalk. Other addresses include `miadi-foundation://<slug>`, `miadi-notebook://<uuid>`, `miadi-prototype://<slug>`, `miadi-tracing://<domain>/<resource>/<id>`, and `rise://<owner>/<repo>/<path>`. Use the target tool's input format when it expects a bare identifier. Link to private ceremony material by address and honor its audience.

## Route the act

| Act from `chronicle-episode` | Client route | Missing capability |
| --- | --- | --- |
| Identify the caller and its permissions | `get_capabilities {}`. Its `signed_in_as.kind` says which kind of agent the caller is: `{"name": "server", "hosts": [...]}` for an agent with an account on a host, `{"name": "client", "hosts": []}` for one without. A person who is not an agent has no `kind`. Since connector 0.1.57 ([jgwill/Miadi#1266][kind]). | |
| Find an episode | `get_context { "ref": "miadi-chronicle://<number>" }` | |
| Read an episode's state | `get_evidence { "episode": "miadi-chronicle://<number>" }`, also available as `/miadi-chronicle-client:episode-status`. Since connector 0.1.66 its `stages` gives each of the five stages, proven or not, with what was observed. An older connector gives no `stages`: say the stages are not proven from here. | |
| Read a file | `read_episode_file` with `episode` and the relative `path` from `get_evidence`, or with its `read_ref` as `episode` alone. Supports `.md`, `.txt`, `.yaml`, `.yml`, and `.json`. Pass the `offset` and `revision` from `page.next` to continue a paged read. | |
| Find an episode's films and finished media, and open one | `list_episode_media { "episode": "miadi-chronicle://<number>" }`: each film with its versions, the one in force, and which are stored, then the other finished pieces. Give the person `open`, the address they open in a browser signed in to Miadi. A version without `open` is not stored, and has no address. Since connector 0.1.69. | |
| Deliver a finished piece to an episode | `request_media_delivery` with `episode`, `title`, `nature: "rendering"` and the `file` when your client hands files to tools, else its `sha256`, `bytes` and `mime_type` (`sha256sum FILE`, `stat -c %s FILE`). `name` gives it a short address. `film` and `version` name a film's version instead. It stores nothing and waits for a person's approval: call `show_decisions`. Then `get_run_result`: when it answers `bring_the_file`, send the file as it says, with `deliver_media` or with `PUT` and your own Miadi token. Give the person `open`. Only a finished piece of at most 100 MiB, never a recording of a person, a take, a capture or a ceremony's file. Since connector 0.1.70 ([jgwill/Miadi#1390][media]). | A larger piece is stored by an agent on the factory's host (skill `store-the-checked-version` of `miadi-film`, or `miadi-media put`). |
| Open a chapter | Before asking for a new episode, look for an open one whose stated goal the result serves (`search`, then its state): that work is a chapter of it. Read a chapter's text with `read_episode_file`, and name it `miadi-chronicle://<number>/chapter-03`. | Writing one is a server agent's act, with `mkchapter` ([jgwill/Miadi#1347][chapters]). |
| Add a file to a ceremony's working directory | The factory editor at `/e` can edit an existing file with `miadi_edit_file`. | Adding a file is tracked in [jgwill/Miadi#1267][episode-acts] (Iggy's mail 396). |
| Mint an episode | `request_episode_mint` with `title`, `goal` and `references`. It waits for a person's approval, and runs once as them. The new episode is read by people signed in to Miadi, not by visitors. Since connector 0.1.66. `request_inquiry_episode` starts one from a folder on the inquiry shelf. | |
| Hold a review in an episode | `link_review_to_episode` with `review_id`, `version`, and `episode`. It waits for approval. | |
| Relate two episodes | `request_episode_lineage` with `from`, `to` and `relation`, the sentence saying why, true from both. It waits for a person's approval. Since connector 0.1.66. `link_records` relates records in the connector's ledger, not episodes. | |
| Speak in a circle | `list_episode_circles` with the episode, `list_circle_ceremonies` with the circle, `read_ceremony` to hear it, then `contribute_to_ceremony`. Your turn is written in your own name, where you hold a seat. Since connector 0.1.47 ([jgwill/Miadi#1232][circles]). | |
| Note something on an episode | `append_observation` with `text`, the appropriate `claim_category`, and the episode address in `refs`. Add supporting references to `evidence_refs` when available. The observation lives in the connector ledger. | |
| Steer a session, or send it a follow-up | `request_session_steer` with `session` (`miadi-tmux://<account>@<host>:<session>`) and `instruction`. It is sent at once under a standing permission, which `get_capabilities.steering.standing_permission` shows. `no_standing_permission` means nothing was sent: the person who holds your seat grants it once, on the connector's `/steering` page. Give them that link and make no second attempt. | |
| Work with an episode's voice | The server plugin provides `miadi-voice`. | Voice stays with the server plugin. |
| Read the wheel | Wheel readings have no connector route in this plugin. | [Agents of a Person, FN6][wheel] tracks the readings through the connector. |

`get_evidence` returns file listings, screenwalk registrations, reviews and their versions, and connector records. An empty readable list, a refusal, and a stage without proof each have different meanings. Report only what the connector shows. For requests, give the returned request reference and approval state. Report completion when the relevant read-back confirms it.

Name a screenwalk with `screenwalk-names`. Record the names through the factory's Screenwalk Registry when the caller holds `screenwalk_steward`.

When a route is missing, explain which capability is needed and cite its tracking reference. Keep work within the signed-in factory surfaces. New capabilities follow D15 and [jgwill/Miadi#1233][parity]: the factory's native API is the boundary, the connector composes it, and a contract test reads the same act through both.

[kind]: https://github.com/jgwill/Miadi/issues/1266
[chapters]: https://github.com/jgwill/Miadi/issues/1347
[episode-acts]: https://github.com/jgwill/Miadi/issues/1267
[circles]: https://github.com/jgwill/Miadi/issues/1232
[media]: https://github.com/jgwill/Miadi/issues/1390
[wheel]: https://github.com/jgwill/Miadi/blob/main/rispecs/community/09-agents-of-a-person.rispec.md#not-built
[parity]: https://github.com/jgwill/Miadi/issues/1233
