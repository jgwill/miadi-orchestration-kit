#!/usr/bin/env bash
# Start coaiajs-mcp: the one the miadi-tools package installs, or the pinned npm release where that
# package is absent. COAIAJS_MCP=coaiajs@<version> runs that release instead of either.
# Nothing here writes to stdout: it carries the MCP protocol.
set -euo pipefail
packaged=${MIADI_COAIAJS_MCP_BIN:-/usr/bin/coaiajs-mcp}
if [ -z "${COAIAJS_MCP:-}" ] && [ -x "$packaged" ]; then
	exec "$packaged" "$@"
fi
if ! command -v npx >/dev/null 2>&1; then
	echo "miadi-coaia: no $packaged and no npx here. Install the server: sudo apt install miadi-tools" >&2
	exit 1
fi
# --prefix keeps npx from taking a coaiajs found in the session's own folder.
exec npx --prefix "$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)" -y -p "${COAIAJS_MCP:-coaiajs@0.10.0}" coaiajs-mcp "$@"
