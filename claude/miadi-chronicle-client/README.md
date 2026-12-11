# miadi-chronicle-client

This Claude Code plugin works with Miadi Chronicle episodes through the factory connector. It reads episode evidence and text, records observations, and submits review and steering requests. The connector applies the signed-in person's tier and grants.

## Install

```bash
claude plugin marketplace add jgwill/miadi-orchestration-kit
claude plugin install miadi-chronicle-client@miadi-orchestration-kit
```

If you already added the marketplace, run `claude plugin marketplace update miadi-orchestration-kit` before installing. To try a kit checkout, run `claude --plugin-dir ./claude/miadi-chronicle-client` from its root. Use Claude Code with support for HTTP MCP and OAuth.

## Sign in

Start a session and open `/mcp`. Select `miadi-factory` under `miadi-chronicle-client`, choose Authenticate, and sign in to Miadi in the browser. The connector uses OAuth with dynamic client registration and PKCE. OAuth requires no environment credential. The server defaults to `https://mcp.sanctuaireagentique.com/mcp`. Set `MIADI_CONNECTOR_URL` before starting Claude Code to use another factory connector.

For a headless seat, set `MIADI_ACCOUNT_TOKEN` in the launch environment to that seat's own Miadi token. Never put a token there that answers another person. In a private kit checkout, use this configuration in the client plugin's `.mcp.json` and load it with `--plugin-dir` as above. Keep the literal variable reference in the configuration and the credential value in the environment.

```json
{
  "mcpServers": {
    "miadi-factory": {
      "type": "http",
      "url": "${MIADI_CONNECTOR_URL:-https://mcp.sanctuaireagentique.com/mcp}",
      "headers": { "Authorization": "Bearer ${MIADI_ACCOUNT_TOKEN}" }
    }
  }
}
```

Start with `get_capabilities` to confirm the caller and the available tools. If the MCP server is unavailable or the tool reports that authorization is missing, report the refusal and its reason.

## Work an episode

- `/miadi-chronicle-client:episode-status 594` reads the connector's evidence for Episode 594 (`miadi-chronicle://594`). It reports files, screenwalks, reviews, and connector records as visible to the caller. The five server-side stage proofs are outside its evidence.
- `chronicle-client` gives the route and permission boundary for each act. Review links wait for approval. Steering uses an existing grant or waits for a scoped decision.
- `screenwalk-names` gives the safe title, title, and description. Both Chronicle plugins share its canonical kit-root copy. Registration goes through the factory for a caller with `screenwalk_steward`.

General episode minting, adding a new ceremony file, episode lineage, direct ceremony turns, voice, and wheel readings are outside the connector routes provided here. See the [client skill](skills/chronicle-client/SKILL.md) for the tracked follow-ups.
