#!/usr/bin/env bash
# restore-at-start: a tmux server that has just started gets the last save restored, and its
# post-restore-all hook runs, even while other `tmux` commands run (jgwill/gaia#101: on 2026-12-10
# continuum skipped the boot restore because the tide daemon queried tmux in the second it counted).
# Every server here is private: -S in a temporary folder, a config that loads tmux-resurrect alone,
# a save folder and a hook of its own. Nothing reaches the user's server, saves or tide.
#   bash tests/restore-at-start.sh [tmux-resurrect dir]   (default: ~/.tmux/plugins/tmux-resurrect)
set -u
unset TMUX TMUX_PANE
here="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
script="$here/miadi-terminal/usr/share/miadi-terminal/session-continuity/restore-at-start.sh"
resurrect="${1:-$HOME/.tmux/plugins/tmux-resurrect}"
[ -f "$resurrect/resurrect.tmux" ] || { echo "skip: no tmux-resurrect at $resurrect"; exit 0; }

work="$(mktemp -d)"
sock="$work/s"
cleanup() {
    [ -n "${loop:-}" ] && kill "$loop" 2>/dev/null
    tmux -S "$sock" kill-server 2>/dev/null
    rm -rf "$work"
}
trap cleanup EXIT
mkdir -p "$work/resurrect" "$work/state"
cat > "$work/tmux.conf" <<EOF
set -g @resurrect-dir '$work/resurrect'
set -g @resurrect-capture-pane-contents 'off'
set -g @resurrect-hook-post-restore-all 'touch $work/hook-ran'
run-shell '$resurrect/resurrect.tmux'
EOF
run() { MIADI_HOME="$work/state" bash "$script" "$sock" > "$work/out" 2>&1; }
failures=0
expect() {  # <label> <command...>
    local label="$1"; shift
    if "$@"; then echo "ok   $label"; else echo "FAIL $label: $(cat "$work/out")"; failures=$((failures + 1)); fi
}
wait_for() {  # <seconds> <command...>
    local n=$(( $1 * 5 )); shift
    while [ "$n" -gt 0 ]; do "$@" && return 0; sleep 0.2; n=$((n - 1)); done
    return 1
}
sessions() { tmux -S "$sock" list-sessions -F '#{session_name}' 2>/dev/null | sort | tr '\n' ' '; }

# A save holding two sessions, made by resurrect itself on a private server.
tmux -S "$sock" -f "$work/tmux.conf" new-session -d -s alpha -c "$work"
tmux -S "$sock" new-session -d -s beta -c "$work"
tmux -S "$sock" run-shell "$resurrect/scripts/save.sh quiet"
expect "the save names alpha and beta" grep -q $'^pane\tbeta' "$work/resurrect/last"
tmux -S "$sock" kill-server

# A new server, started while another tmux command runs every 50 ms.
( while :; do tmux -S "$sock" list-sessions > /dev/null 2>&1; sleep 0.05; done ) &
loop=$!
tmux -S "$sock" -f "$work/tmux.conf" new-session -d -c "$work"
run
expect "the restore started" grep -q "restoring" "$work/out"
expect "alpha and beta are back" wait_for 20 bash -c "[ \"\$(tmux -S '$sock' list-sessions -F '#{session_name}' | sort | tr '\n' ' ')\" = 'alpha beta ' ]"
expect "the post-restore-all hook ran" wait_for 20 test -f "$work/hook-ran"
kill "$loop"; loop=

run
expect "a second call restores nothing" grep -q "already started" "$work/out"

MIADI_TMUX_RESTORE_MAX_AGE=-1 run
expect "an old server is not restored" grep -q "nothing restored" "$work/out"
tmux -S "$sock" kill-server

tmux -S "$sock" -f /dev/null new-session -d -c "$work"
run
expect "a server without tmux-resurrect is not restored" grep -q "did not load tmux-resurrect" "$work/out"
expect "it still holds its one session" [ "$(sessions)" = "0 " ]

[ "$failures" -eq 0 ] && echo "restore-at-start: all checks pass" || echo "restore-at-start: $failures failed"
exit "$failures"
