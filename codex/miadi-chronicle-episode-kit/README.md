# Miadi Chronicle Episode Kit for terminal Codex

This kit gives a factory terminal the published `inquiry-weave` MCP and an episode workflow skill. It uses the Gaia app's HTTP episode door. For an operation requiring the seat's identity, provision its `MIADI_ACCOUNT_TOKEN` in the terminal environment. The app checks its permissions.

Install `miadi-chronicle-episode-kit` from the kit's Codex marketplace and start a new session. Use the `chronicle-episode-door` skill for episode operations and the companion `miadi-chronicle-client` plugin for the Factory connector, Talking Circles and Missions.

The MCP server is `@miadi/inquiry-weave@0.22.5`. On a host where apt's `miadi-chronicle-client` carries that same release (0.1.10 carries 0.22.2, so until its next release npx runs this one), the kit runs its `/usr/bin/inquiry-weave-mcp` and downloads nothing. Elsewhere it runs the release through `npx`.

On a Miadi host, `miadi-kit install --seat codex-terminal` installs both kits with the rest of what a Codex terminal seat needs (jgwill/miadi-orchestration-kit#248).
