---
description: Report the evidence the factory connector can read for one Chronicle episode.
argument-hint: <episode number | miadi-chronicle://number | episode folder>
---

Read the episode named by `$ARGUMENTS` using `mcp__plugin_miadi-chronicle-client_miadi-factory__get_evidence` with `{ "episode": "<reference>" }`. Use ToolSearch if the tool is deferred. Accept one episode number, canonical episode address, or episode folder reference. Normalize `ep<N>` to its number. If the reference is missing or ambiguous, ask which episode to read.

Give the episode's `miadi-chronicle://<number>` address when its number is known. Summarize the returned files, screenwalks, reviews and their versions, and connector records. Cite returned references for the evidence. Report each unavailable result with the reason the connector gave, separately from an empty result it could read.

The server plugin's five stages require their own proof. Directory, manifest, commit, wheel card, and receipt remain unproven from this response. Base the status on `get_evidence` alone, including when the connector is unavailable.
