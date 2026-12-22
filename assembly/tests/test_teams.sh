#!/usr/bin/env bash
# The example team table: one entry per team, its words in README.example.md, mct reads both.
# Changes nothing on the host.
set -u
here=$(cd "$(dirname "$0")/.." && pwd)
teams="$here/bin/asgo-teams"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
fail=0
ok()   { echo "ok   $1"; }
bad()  { echo "FAIL $1"; fail=1; }
note() { echo "note $1"; }

ids=$("$teams" ids) && [ -n "$ids" ] && ok "table readable: $(echo $ids)" || bad "table unreadable"
for id in $ids; do
  agent=$("$teams" agent "$id") && [ -n "$agent" ] || { bad "$id has no agent"; continue; }
  home=$("$teams" home "$id") || { bad "$id has no folder"; continue; }
  case "$home" in /*) ;; *) bad "$id folder not absolute after expansion: $home" ;; esac
  grep -q "^## $id · " "$here/teams/README.example.md" && ok "$id: agent $agent, README section" || bad "$id has no README section"
  if [ -d "$HOME/.claude/agents" ]; then
    [ -f "$HOME/.claude/agents/$agent.md" ] || note "$id: no $HOME/.claude/agents/$agent.md on this host"
  fi
done
"$teams" agent NOPE >/dev/null 2>&1; [ $? = 1 ] && ok "unknown team answers 1" || bad "unknown team"
"$teams" render > "$tmp/teams.json" && ! grep -q '"~' "$tmp/teams.json" && ok "render expands ~" || bad "render"
mct="$here/node_modules/.bin/mct"
if [ -x "$mct" ]; then
  cp "$here/teams/README.example.md" "$tmp/README.md"
  MIADI_TEAMS_FILE="$tmp/teams.json" "$mct" list --json | python3 -c '
import sys, json
d = json.load(sys.stdin)
missing = [t["id"] for t in d["teams"] if not t.get("summary")]
assert not missing, missing
print("ok   pinned mct reads a summary for", len(d["teams"]), "teams")' || fail=1
else
  note "no node_modules/.bin/mct (run npm ci): mct check skipped"
fi
exit $fail
