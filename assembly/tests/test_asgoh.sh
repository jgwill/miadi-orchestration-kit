#!/usr/bin/env bash
# asgoh is a Hermes-native Assembly seat: no Claude flags or profile mutation.
set -u
here=$(cd "$(dirname "$0")/.." && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export ASSEMBLY_TEAMS_HOME="$here" HOME="$tmp/home" ASSEMBLY_TEAMS_CONFIG="$tmp/config" ASSEMBLY_TEAMS_TABLE="$here/teams/teams.example.json"
mkdir -p "$HOME"
printf '%s\n' ASSEMBLY_LEAD_NAME=Lead ASSEMBLY_LEAD_ID=lead ASSEMBLY_OWNER_NAME=Owner \
  ASSEMBLY_EMOTION_RENDER_TOKEN=test-token ASSEMBLY_STUDIO_ROOT=/studio > "$ASSEMBLY_TEAMS_CONFIG"
# The seats' folders exist, as after a first launch: test_portable.sh covers the one that is missing.
"$here/bin/asgo-teams" ids | while read -r id; do "$here/bin/asgo-teams" folders "$id"; done | xargs -d '\n' mkdir -p
calls="$tmp/calls" bells="$tmp/bells"
: > "$calls"; : > "$bells"
mct() { printf '%s\n' "$@" > "$calls"; }
asgo-notify() { printf 'bell %s\n' "$*" >> "$bells"; }
source "$here/shell/asgo.sh"
fail=0
ok()  { echo "ok   $1"; }
bad() { echo "FAIL $1"; fail=1; }
settle() { python3 -c 'import time; time.sleep(0.4)'; }
has_arg() { grep -Fqx -- "$1" "$calls"; }

# asgoh establishes the runner contract: A2H title, Hermes launch, source
# correlation, ephemeral persona, and the non-Claude --no-name MCT boundary.
asgoh A2 forest-check >/dev/null 2>&1
rc=$?
[ "$rc" = 0 ] && ok "asgoh starts a known team" || bad "asgoh returned $rc"
has_arg new && has_arg A2 && has_arg A2H-forest-check && ok "asgoh gives MCT the A2H title" || bad "asgoh title"
has_arg --cwd && has_arg "$("$here/bin/asgo-teams" home A2)" && ok "asgoh uses the team workdir" || bad "asgoh workdir"
has_arg --launch && has_arg "tmux set-option -t =A2H-forest-check: @asgo-tool hermes; tmux set-option -t =A2H-forest-check: @asgo-hermes-source asgo-hermes:A2H-forest-check; exec hermes --skills assembly-hermes-seat --pass-session-id chat --source asgo-hermes:A2H-forest-check" && ok "asgoh launches a marked Hermes seat with a unique source" || bad "asgoh Hermes launch"
has_arg --no-name && has_arg -d && ok "asgoh suppresses Claude's MCT name flag" || bad "asgoh missing --no-name"
if has_arg --dry-run; then
  bad "asgoh made a normal launch dry"
else
  ok "asgoh leaves a normal launch live"
fi
grep -Fq -- 'HERMES_EPHEMERAL_SYSTEM_PROMPT=' "$calls" && ok "asgoh passes the team persona ephemerally" || bad "asgoh persona"
if grep -Eq -- '(^| )(--remote|--session-id|--agent|claude)( |$)' "$calls"; then
  bad "asgoh leaked a Claude-only flag"
else
  ok "asgoh has no Claude-only flags"
fi
settle
grep -Fq -- '--source asgoh --tool hermes' "$bells" && grep -Fq -- '--hermes-session-source asgo-hermes:A2H-forest-check' "$bells" \
  && ok "asgoh records truthful Hermes metadata" || bad "asgoh Hermes notification"

  # A manifest can reduce the native Hermes surface for this one seat.
  : > "$calls"
  asgoh A2 manifest-surface --toolsets terminal,file --dry-run >/dev/null 2>&1
  has_arg --dry-run && has_arg "tmux set-option -t =A2H-manifest-surface: @asgo-tool hermes; tmux set-option -t =A2H-manifest-surface: @asgo-hermes-source asgo-hermes:A2H-manifest-surface; exec hermes --skills assembly-hermes-seat --pass-session-id chat --toolsets terminal,file --source asgo-hermes:A2H-manifest-surface" \
    && ok "asgoh applies a manifest toolset only to its launch" || bad "asgoh manifest toolsets"

# The old name still opens the same seat, and says the new one on stderr.
: > "$calls"
out=$(ashe A2 old-name --dry-run 2>"$tmp/err"); rc=$?
[ $rc = 0 ] && [ -z "$out" ] && has_arg A2H-old-name && has_arg --dry-run && ok "ashe still opens the seat asgoh would" || bad "ashe, the old name"
[ "$(cat "$tmp/err")" = "ashe s'appelle maintenant asgoh : je le lance." ] && ok "ashe reminds the new name in one line" || { bad "ashe reminder"; cat "$tmp/err"; }
asgoh --help 2>&1 | grep -q "asgoh" && ! asgoh --help 2>&1 | grep -qw "ashe" && ok "asgoh help names the family, without the old name" || bad "asgoh help"

  # The original launcher path remains untouched by calling asgoh.
: > "$calls"
asgo A2 claude-still >/dev/null 2>&1
has_arg --remote && grep -Fqx -- 'claude --agent salix' "$calls" && ok "asgo remains the Claude path" || bad "asgo regression"

# The real registry accepts Hermes only under its own truthful metadata keys.
"$here/bin/asgo-notify" --session A2H-reg --team A2 --agent salix --cwd "$HOME" \
  --source asgoh --tool hermes --hermes-session-source asgo-hermes:A2H-reg \
  --hermes-session-id hermes-123 --registry-only
python3 -c '
import json, sys
rows = [json.loads(line) for line in open(sys.argv[1]) if line.strip()]
assert len(rows) == 1, rows
row = rows[0]
assert row["tool"] == "hermes", row
assert row["hermes_session_source"] == "asgo-hermes:A2H-reg", row
assert row["hermes_session_id"] == "hermes-123", row
assert "claude_session_id" not in row, row
assert "thread_id" not in row, row
' "$HOME/.miadi/session-registry.jsonl" \
  && ok "asgo-notify records truthful Hermes metadata" || bad "Hermes registry payload"

# The birth mail says the command's name. mail is a stand-in: nothing leaves.
mkdir -p "$tmp/fake" && printf '#!/bin/sh\ncat >/dev/null; echo "$2" >> "%s/subjects"\n' "$tmp" > "$tmp/fake/mail" && cp "$tmp/fake/mail" "$tmp/fake/msmtp" && chmod +x "$tmp/fake/"*
echo ASSEMBLY_NOTIFY_TO=sugi@example.test >> "$ASSEMBLY_TEAMS_CONFIG"; touch "$HOME/.msmtprc"
PATH="$tmp/fake:$PATH" "$here/bin/asgo-notify" --session A2X-m5 --tool codex --thread-id t-5
PATH="$tmp/fake:$PATH" "$here/bin/asgo-notify" --session A2H-m5 --tool hermes --hermes-session-source asgo-hermes:A2H-m5
PATH="$tmp/fake:$PATH" "$here/bin/asgo-notify" --session A2-m5
[ "$(paste -sd ' ' "$tmp/subjects")" = "[asgox] A2X-m5 [asgoh] A2H-m5 [asgo] A2-m5" ] && ok "the birth mail says [asgo], [asgox] or [asgoh]" || { bad "birth mail subjects"; cat "$tmp/subjects"; }

# A watcher must preserve the explicit runner marker instead of treating a
# Hermes seat as an implicit Claude session.
python3 - "$here/bin/asgo-watch" <<'PY'
import importlib.util
from importlib.machinery import SourceFileLoader
import sys

loader = SourceFileLoader("asgo_watch", sys.argv[1])
spec = importlib.util.spec_from_loader("asgo_watch", loader)
watch = importlib.util.module_from_spec(spec)
loader.exec_module(watch)

def fake_run(cmd):
    if cmd[:2] == ["tmux", "list-sessions"]:
        return "A2H-watch\tA2\thermes\n"
    if cmd[:2] == ["tmux", "list-panes"]:
        return "A2H-watch\t/work/a2\n"
    return ""

watch.run = fake_run
session = watch.tmux_sessions()["A2H-watch"]
assert session["team"] == "A2", session
assert session["tool"] == "hermes", session
PY
[ $? = 0 ] && ok "asgo-watch keeps the Hermes tmux marker" || bad "asgo-watch Hermes marker"

exit "$fail"
