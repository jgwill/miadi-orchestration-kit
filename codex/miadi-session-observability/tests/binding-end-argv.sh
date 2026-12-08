#!/usr/bin/env bash
# A Codex session's end line keeps the command line of the process it ends (jgwill/miadi-orchestration-kit#212).
# The end hook runs detached, often after the TUI has gone, so the line falls back to the last
# line of this run that saw the process. tide resumes a pane from its last line: an end line
# with the pid but argv [] made `codex resume <id>` lose the model, sandbox and profile.
# The session ids are not UUIDs, so terminal_identity.py never looks at this host's processes.
# Run: bash tests/binding-end-argv.sh
set -u
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
HOOKS="$HERE/hooks/codex_hooks"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
export HOME="$WORK/home" CODEX_SESSIONDATA_ROOT="$WORK/root"
mkdir -p "$HOME/.codex/sessions" "$CODEX_SESSIONDATA_ROOT/data"
unset TMUX TMUX_PANE MIADI_RUN_MISSION MIADI_TEAM MIADI_ACCOUNT_PERSON

failures=0
expect() {  # <label> <expected> <actual>
    if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: expected $2, got $3"; failures=$((failures + 1)); fi
}
PANE='{"session":"work","window":0,"pane":1,"pane_id":"%5","socket":"/tmp/tmux-test/default"}'
seed() {  # <session> <line>...  the session's own binding file and its state
    local sid="$1" folder="$CODEX_SESSIONDATA_ROOT/$1"; shift
    mkdir -p "$folder"
    printf '%s\n' "$@" > "$folder/_terminal_binding.jsonl"
    printf '{"pid":null,"name":"","since":null}\n' > "$folder/_terminal_binding.state"
}
end() {  # <session> <argv read before detaching>  as dispatch.sh's detached SessionEnd job
    local job="$WORK/job.$1"
    printf '{"session_id":"%s","cwd":"/tmp","hook_event_name":"SessionEnd","reason":"other"}' "$1" > "$job"
    _TB_AGENT_PID="" _TB_ARGV_JSON="$2" bash "$HOOKS/dispatch.sh" SessionEnd --job "$job" </dev/null >/dev/null 2>&1
}
last() { tail -n 1 "$CODEX_SESSIONDATA_ROOT/$1/_terminal_binding.jsonl" | jq -c "$2"; }

started="{\"event\":\"session.start\",\"source\":\"startup\",\"pid\":4321,\"argv\":[\"codex\",\"-m\",\"gpt-5.5\",\"-s\",\"workspace-write\"],\"tmux\":$PANE}"
renamed='{"event":"session.rename","pid":null,"argv":[],"tmux":null}'
seed s-gone "$started" "$renamed"
end s-gone "[]"
expect "the end line is an end line" '"session.end"' "$(last s-gone .event)"
expect "it keeps the pid of the last line that saw the process" 4321 "$(last s-gone .pid)"
expect "and that line's argv, not []" '["codex","-m","gpt-5.5","-s","workspace-write"]' "$(last s-gone .argv)"
expect "and its pane" '"work"' "$(last s-gone .tmux.session)"

earlier='{"event":"session.start","source":"startup","pid":1111,"argv":["codex","--profile","old"],"tmux":null}'
resumed='{"event":"session.start","source":"resume","pid":null,"argv":[],"tmux":null}'
seed s-unseen "$earlier" "$resumed"
end s-unseen "[]"
expect "a run that never saw its process does not borrow an earlier run's pid" null "$(last s-unseen .pid)"
expect "nor its argv" '[]' "$(last s-unseen .argv)"

seed s-read "$started"
end s-read '["codex","resume","-m","gpt-5.5","s-read"]'
expect "an argv read before detaching is kept" '["codex","resume","-m","gpt-5.5","s-read"]' "$(last s-read .argv)"
expect "every line parses" 3 "$(cat "$CODEX_SESSIONDATA_ROOT"/s-*/_terminal_binding.jsonl | jq -c 'select(.event == "session.end")' | wc -l | tr -d ' ')"

[ "$failures" -eq 0 ] && echo "all passed" || { echo "$failures failed"; exit 1; }
