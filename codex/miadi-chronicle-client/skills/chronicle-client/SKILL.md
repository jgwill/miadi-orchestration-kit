---
name: chronicle-client
description: Use the authenticated Miadi Factory MCP from terminal Codex for Chronicle episodes, mission briefs and approvals, and talking circles. Use when asked to use app/missions, shape a mission together, or read a parked draft by its miadi-tmux URI.
---

# Chronicle and Missions through the Factory

Call `get_capabilities` first. Check the signed-in identity, current scopes and live tools. For an episode, use `get_context` with `miadi-chronicle://<number>` and use `get_evidence` to find its records and files. Read an identified file with `read_episode_file`. To see where the caller can take part, use `list_episode_circles`, `list_circle_ceremonies` and `get_ceremony` when advertised. Read existing turns with `read_ceremony`. Speak only when asked, using `contribute_to_ceremony` with the chosen ceremony and its existing audience.

## Prepare a mission with the person

1. Call `mission_status` with the primary issue or mission ID. Read the existing record before proposing work. Treat related references as context and follow the mission's own decision and receipts.
2. Shape the brief with the person. Include the outcome, accountable circle, source episode, primary issue, exact delivery target and evidence that will show the outcome. If they name a Talking Circle, use its existing ceremony and audience for contributions they request.
3. When asked to record the mission, call `propose_work` or `request_authorized_run` with an idempotency key. For an existing pending card, use `revise_pending_request`. Name Codex as the execution provider when the person asked for it and follow the returned provider decision. The person chooses whether and how the work runs on the approval page.
4. Read back by record ID. Give the person the approval URL and the [Missions](https://miadi.sanctuaireagentique.com/missions) link with `?mission=<encoded record ID>`. A pending card is a place to review and revise the brief.

## Read a draft before a mission runs

A `miadi-tmux://` URI can name a parked draft from Chronicle TUI or `mctdraft`. On the named host in the owning Unix account, use `miadi-hooks-interpret draft '<uri>' --json` with Hooks Interpreter 0.16.0 or later. Treat the output as the author's saved draft. Keep its text within the account and use an author-approved brief when recording work in Missions.
