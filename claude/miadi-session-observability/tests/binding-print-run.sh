#!/usr/bin/env bash
# A `claude --print` run started inside a seat writes no binding line, so the seat keeps its pane
# in tide's eyes; a seat whose pane was taken by another session's line writes its own again at its
# next turn. Episode 587, take 261207130423 (jgwill/miadi-orchestration-kit#193).
# Run: bash tests/binding-print-run.sh
set -u
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
export HOME="$WORK/home" CLAUDE_SESSIONDATA_ROOT="$WORK/root"
mkdir -p "$HOME/.claude/sessions" "$CLAUDE_SESSIONDATA_ROOT/data"
GLOBAL="$CLAUDE_SESSIONDATA_ROOT/data/terminal_bindings.jsonl"

failures=0
expect() {  # <label> <expected> <actual>
    if [ "$2" = "$3" ]; then
        echo "ok   $1"
    else
        echo "FAIL $1: expected $2, got $3"
        failures=$((failures + 1))
    fi
}
lines() { [ -r "$GLOBAL" ] && wc -l < "$GLOBAL" | tr -d ' ' || echo 0; }

LOAD=". '$HERE/hooks/claude_hooks/lib.sh'; . '$HERE/hooks/claude_hooks/terminal_binding.sh'"
write() {  # <argv json> <session id> [event]
    _TB_ARGV_JSON="$1" bash -c "$LOAD; claude_write_terminal_binding ${3:-session.start} '{\"session_id\":\"$2\",\"cwd\":\"/w\",\"source\":\"startup\"}'"
}

write '["claude","--resume","a6a65968","--print","--output-format","json","--","## Settle what you can"]' nested-sid
expect "a claude --print run writes no binding line" 0 "$(lines)"
write '["claude","-p","say hi"]' nested-sid-2
expect "nor does claude -p" 0 "$(lines)"
write '["claude","--plugin-dir","/kit","--","use -p and --print in a prompt"]' seat-sid
expect "a seat whose prompt mentions -p is bound" 1 "$(lines)"
expect "with its own session id" seat-sid "$(jq -r '.session_id' "$GLOBAL")"

# Before 0.1.62 a nested run took the pane: its line is the last for %77 on this socket.
export TMUX="$WORK/sock,1,0" TMUX_PANE="%77"
mkdir -p "$CLAUDE_SESSIONDATA_ROOT/seat-sid"
printf '{"pid":null,"name":"","since":null}\n' > "$CLAUDE_SESSIONDATA_ROOT/seat-sid/_terminal_binding.state"
printf '%s\n' "{\"event\":\"session.start\",\"session_id\":\"seat-sid\",\"tmux\":{\"pane_id\":\"%77\",\"socket\":\"$WORK/sock\"}}" \
    "{\"event\":\"session.start\",\"session_id\":\"nested-old\",\"tmux\":{\"pane_id\":\"%77\",\"socket\":\"$WORK/sock\"}}" \
    "{\"event\":\"session.start\",\"session_id\":\"elsewhere\",\"tmux\":{\"pane_id\":\"%77\",\"socket\":\"/other/sock\"}}" > "$GLOBAL"
_TB_ARGV_JSON='["claude","--plugin-dir","/kit"]' bash -c "$LOAD; claude_check_terminal_binding_rename '{\"session_id\":\"seat-sid\",\"cwd\":\"/w\"}'"
expect "the seat writes its line again at its next turn" "session.observed seat-sid" "$(tail -n 1 "$GLOBAL" | jq -r '.event + " " + .session_id')"
# tmux cannot answer for this fake socket, so the healed line has no pane: add the one a live tmux writes.
printf '%s\n' "{\"event\":\"session.observed\",\"session_id\":\"seat-sid\",\"tmux\":{\"pane_id\":\"%77\",\"socket\":\"$WORK/sock\"}}" >> "$GLOBAL"
before=$(lines)
_TB_ARGV_JSON='["claude","--plugin-dir","/kit"]' bash -c "$LOAD; claude_check_terminal_binding_rename '{\"session_id\":\"seat-sid\",\"cwd\":\"/w\"}'"
expect "a seat that holds its pane writes nothing more" "$before" "$(lines)"

echo
if [ "$failures" -eq 0 ]; then
    echo "all print-run binding checks passed"
else
    echo "$failures check(s) failed"
    exit 1
fi
