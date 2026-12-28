#!/usr/bin/env bash
# Assembly manifests are declarative, credential-free and runner-specific.
set -u
here=$(cd "$(dirname "$0")/.." && pwd)
tmp=$(mktemp -d)
export ASSEMBLY_TEAMS_TABLE="$here/teams/teams.example.json"
trap 'rm -rf "$tmp"' EXIT
workdir=$("$here/bin/asgo-teams" home A2)

write_manifest() {
  python3 - "$1" "$2" "$workdir" <<'PY'
import json
import sys

path, runner, workdir = sys.argv[1:]
doc = {
    "version": 1,
    "session": "forest-contract",
    "team": "A2",
    "agent": "salix",
    "workdir": workdir,
    "runner": runner,
    "model": "default",
    "prompt_template": "agent-body",
    "hermes": {
        "toolsets": ["terminal", "file", "skills"],
        "mcp_tools": ["web_search", "skills_list"],
    },
    "jev": {"mode": "disabled"},
}
with open(path, "w") as fh:
    json.dump(doc, fh)
PY
}

ok() { printf 'ok   %s\n' "$1"; }
bad() { printf 'FAIL %s\n' "$1" >&2; fail=1; }
fail=0
native="$tmp/native.json"
codex="$tmp/codex.json"
write_manifest "$native" hermes
write_manifest "$codex" codex

"$here/bin/assembly-manifest" validate "$native" > "$tmp/validated.json"
python3 - "$tmp/validated.json" "$workdir" <<'PY'
import json
import sys
p = json.load(open(sys.argv[1]))
assert p["runner"] == "hermes", p
assert p["agent"] == "salix", p
assert p["workdir"] == sys.argv[2], p
assert p["hermes"]["toolsets"] == ["terminal", "file", "skills"], p
assert p["jev"] == {"mode": "disabled"}, p
PY
[ $? -eq 0 ] && ok "manifest validates the matched A2 Hermes declaration" || bad "manifest validation"

"$here/bin/assembly-manifest" mcp "$codex" > "$tmp/mcp.json"
python3 - "$tmp/mcp.json" <<'PY'
import json
import sys
p = json.load(open(sys.argv[1]))
server = p["mcp_servers"]["assembly-hermes"]
assert server["args"][-2:] == ["--tools", "web_search,skills_list"], server
assert "agent.transports.hermes_tools_mcp_server" not in " ".join(server["args"]), server
assert "JEV" not in json.dumps(p).upper(), p
assert "token" not in json.dumps(p).lower(), p
PY
[ $? -eq 0 ] && ok "MCP config carries only the narrow Hermes tool whitelist" || bad "MCP manifest config"

"$here/bin/asgo-hermes-mcp" --check --tools web_search,skills_list > "$tmp/mcp-check.json"
python3 - "$tmp/mcp-check.json" <<'PY'
import json
import sys
assert json.load(open(sys.argv[1])) == {"tools": ["web_search", "skills_list"]}
PY
[ $? -eq 0 ] && ok "Hermes MCP bridge accepts its declared whitelist" || bad "MCP bridge allowlist"

python3 - "$tmp/unsafe.json" "$workdir" <<'PY'
import json
import sys
p = json.load(open(sys.argv[1].replace("unsafe.json", "native.json")))
p["hermes"]["mcp_tools"] = ["browser_click"]
json.dump(p, open(sys.argv[1], "w"))
PY
"$here/bin/assembly-manifest" validate "$tmp/unsafe.json" >/dev/null 2>&1
[ $? -ne 0 ] && ok "manifest rejects MCP tools outside the Assembly whitelist" || bad "unsafe MCP tool accepted"

python3 - "$native" "$tmp/secret.json" <<'PY'
import json
import sys
p = json.load(open(sys.argv[1]))
p["hermes"]["api_token"] = "x"
json.dump(p, open(sys.argv[2], "w"))
PY
"$here/bin/assembly-manifest" validate "$tmp/secret.json" >/dev/null 2>"$tmp/secret.err"
[ $? -eq 1 ] && grep -q "hermes.api_token" "$tmp/secret.err" && ok "manifest refuses a credential key" || bad "credential accepted"

python3 - "$native" "$tmp/elsewhere.json" "$tmp" <<'PY'
import json
import sys
p = json.load(open(sys.argv[1]))
p["workdir"] = sys.argv[3]
json.dump(p, open(sys.argv[2], "w"))
PY
"$here/bin/assembly-launch" --plan "$tmp/elsewhere.json" >/dev/null 2>&1
[ $? -eq 1 ] && ok "a plan refuses a workdir the launcher would not open" || bad "foreign workdir planned"

"$here/bin/assembly-launch" --plan "$native" > "$tmp/plan.json"
python3 - "$tmp/plan.json" <<'PY'
import json
import sys
p = json.load(open(sys.argv[1]))
assert p["runner"] == "hermes", p
assert p["command"] == ["asgoh", "A2", "forest-contract", "--toolsets", "terminal,file,skills"], p
PY
[ $? -eq 0 ] && ok "manifest runner plans a native Hermes seat without starting it" || bad "Hermes manifest plan"

exit "$fail"
