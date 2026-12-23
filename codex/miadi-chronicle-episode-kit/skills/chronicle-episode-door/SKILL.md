---
name: chronicle-episode-door
description: Use the Chronicle HTTP door from a Codex factory terminal to resolve, inspect, mint, relate or land episodes and verify their receipts, and to read or change a person's circles, a ceremony or a screenwalk.
---

# Chronicle episode operations

Resolve the intended episode with `chronicle_resolve` and inspect it with `chronicle_episode_status`. Keep the episode address with the result and distinguish an existing vessel from its commit, push, wheel registration and registration receipt. Report the stages the door verifies.

For an authorized episode write, use the corresponding `chronicle_episode_*` tool. Use its dry run when available, then verify the live result and status. Create a vessel through `chronicle_episode_mint` and use `chronicle_episode_lineage` for a relation between episodes so the episode manifest and wheel tell the same story. For audience, ceremony and mission work, use the Chronicle Client and its Factory MCP. A `miadi-tmux://` draft is read locally with Hooks Interpreter under the draft owner's Unix account.

# People, circles and screenwalks

Use `chronicle_person` to say whose token this terminal has or to find a person, `chronicle_circle` to read or change a circle and its ceremonies, and `chronicle_screenwalk` for a walk's follow-ups and review, instead of a request to `/api`. A change is first shown with a `confirm` code and with the name it would be recorded under. Send the code only when that is what was asked for.
