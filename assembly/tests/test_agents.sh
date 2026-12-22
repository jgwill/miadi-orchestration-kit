#!/usr/bin/env bash
# The agent templates: they render from a config, refuse without one, keep no
# personal value in the repo, and give Codex the persona without its header.
# Uses made-up values: nothing on the host is read or changed.
set -u
here=$(cd "$(dirname "$0")/.." && pwd)
bin="$here/bin/asgo-agents"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
fail=0
ok()  { echo "ok   $1"; }
bad() { echo "FAIL $1"; fail=1; }
cat > "$tmp/config" <<'CONF'
ASSEMBLY_LEAD_NAME=Lead
ASSEMBLY_LEAD_ID=lead
ASSEMBLY_OWNER_NAME=Owner
ASSEMBLY_EMOTION_RENDER_TOKEN=test-token
ASSEMBLY_STUDIO_ROOT=/studio
CONF
export HOME="$tmp/home" ASSEMBLY_TEAMS_CONFIG="$tmp/config"
mkdir -p "$HOME"
agents=$("$bin" list)
[ -n "$agents" ] && ok "templates: $(echo $agents)" || bad "no templates"
for a in $agents; do
  out=$("$bin" render "$a") || { bad "$a does not render"; continue; }
  case "$out" in *"{{"*) bad "$a keeps a placeholder" ;; *) ok "$a renders" ;; esac
  b=$("$bin" body "$a")
  [ "$(printf '%s' "$b" | head -1)" != "---" ] && [ -n "$b" ] && ok "$a body has no header" || bad "$a body"
done
ASSEMBLY_TEAMS_CONFIG="$tmp/none" "$bin" render aureon >/dev/null 2>&1
[ $? = 2 ] && ok "no config: refuses to render a placeholder" || bad "rendered without config"
# install: writes where Claude reads, keeps a hand edit
a1=$(echo $agents | cut -d' ' -f1)
live="$HOME/.claude/agents/$a1.md"
"$bin" install "$a1" && [ -f "$live" ] && [ "$(stat -c %a "$live")" = 600 ] && ok "install writes $a1 (mode 600)" || bad "install did not write $a1"
"$bin" install "$a1" && ok "install again: nothing to do" || bad "second install"
sed -i 's/^ASSEMBLY_LEAD_NAME=Lead$/ASSEMBLY_LEAD_NAME=Lead2/' "$ASSEMBLY_TEAMS_CONFIG"
"$bin" install "$a1" && [ "$(cat "$live")" = "$("$bin" render "$a1")" ] && ok "a changed template or value is installed" || bad "update not installed"
echo "hand edit" >> "$live"
"$bin" install "$a1" >/dev/null 2>&1; rc=$?
[ $rc = 3 ] && tail -1 "$live" | grep -q "hand edit" && ok "a hand edit stops install (exit 3) and stays" || bad "hand edit: exit $rc"
home_or_host='/(ho''me|s''rv|o''pt)/'
if grep -n -E "Bearer [A-Za-z0-9_-]{8,}|$home_or_host|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[a-z]{2,}" "$here"/agents/*.md; then
  bad "a template holds a token, a host path or an address"
else
  ok "templates hold no token, host path or address"
fi
exit $fail
