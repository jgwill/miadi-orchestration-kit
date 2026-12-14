#!/usr/bin/env bash
# tmux-restore-at-start.sh
# Restore the last tmux-resurrect save into a tmux server that has just started, once per server
# start (jgwill/gaia#101). tmux-server.service runs it after it starts the server, and
# tmux-server-watch.sh runs it after it starts one, so tmux-continuum's own restore stays off.
#
# continuum restores only when it counts at most one other process whose command begins with `tmux`.
# On 2026-12-10 the tide daemon queried tmux in the second continuum counted, the restore was skipped
# without a word, and gaia came back from a crash with one empty session and 59 agents down.
# This script counts nothing. It restores when:
#   - the server started less than MIADI_TMUX_RESTORE_MAX_AGE seconds ago (default 600);
#   - the server loaded tmux-resurrect (a private server started with -f /dev/null did not);
#   - `last` names a save;
#   - no other call has restored this server start (a marker per server start).
# resurrect's restore.sh runs inside the server (run-shell -b), so its post-restore-all hook runs
# as after continuum's restore and hands the agents to tide. Beside it, `tide agents restore --lead`
# brings back the agents that lead the restore as soon as their panes are back (jgwill/Miadi#1287).
#
# Usage: tmux-restore-at-start.sh [socket]   (default: tmux's default socket for this user)
# Installed by 14-tmux-resurrect.sh. Packaged as miadi-terminal's session-continuity/restore-at-start.sh.

set -u
unset TMUX TMUX_PANE

socket="${1:-${TMUX_TMPDIR:-/tmp}/tmux-$(id -u)/default}"
max_age="${MIADI_TMUX_RESTORE_MAX_AGE:-600}"
state="${MIADI_HOME:-$HOME/.miadi/navigator}/restore"
log="$state/server-start.log"

say() {
    echo "$*"
    mkdir -p "$state"
    echo "$(date -Is) $*" >> "$log"
}

start="$(tmux -S "$socket" display-message -p '#{start_time}' 2>/dev/null)"
if [ -z "$start" ]; then
    say "no tmux server answers on $socket: nothing restored"
    exit 0
fi
age=$(( $(date +%s) - start ))
if [ "$age" -gt "$max_age" ]; then
    say "server started ${age}s ago, more than ${max_age}s: nothing restored"
    exit 0
fi

restore="$(tmux -S "$socket" show-options -gqv @resurrect-restore-script-path)"
if [ -z "$restore" ] || [ ! -f "$restore" ]; then
    say "server $start did not load tmux-resurrect: nothing restored"
    exit 0
fi

dir="$(tmux -S "$socket" show-options -gqv @resurrect-dir)"
dir="${dir:-$HOME/.local/share/tmux/resurrect}"
dir="${dir/#\~/$HOME}"
save="$(readlink "$dir/last" 2>/dev/null)"
if [ -z "$save" ] || [ ! -f "$dir/$save" ]; then
    say "server $start: no save in $dir: nothing restored"
    exit 0
fi

mkdir -p "$state"
if ! ( set -o noclobber; echo "$$" > "$state/tmux-restore-$start.started" ) 2>/dev/null; then
    say "server $start: its restore has already started"
    exit 0
fi

say "server $start: restoring $save"
tmux -S "$socket" run-shell -b "$restore"

# The lead pass (jgwill/Miadi#1287): while resurrect makes the sessions, tide brings back the standing
# duties, the seats a scheduled prompt waits for and the first wave, each as soon as its pane shows an
# empty prompt. On 2026-12-14 resurrect took from 10:25:06 to 10:30:43 and no agent started before it
# finished. The post-restore-all hook (restore-agents.sh) brings back the rest and skips what the lead
# pass started. A tide without --lead writes its refusal to the log and the hook restores everything.
tide="${MIADI_TIDE_BIN:-}"
if [ -z "$tide" ]; then
    for candidate in /usr/bin/tide "$(command -v tide 2>/dev/null)"; do  # miadi-tide's, then Termux's on PATH
        if [ -n "$candidate" ] && [ -x "$candidate" ]; then
            tide="$candidate"
            break
        fi
    done
fi
if [ -n "$tide" ]; then
    lead_log="$state/lead-$(date +%y%m%d-%H%M%S).log"
    say "server $start: lead pass $tide agents restore --lead ($(basename "$lead_log"))"
    (
        # This host's settings (/etc/miadi/miadi.env), such as MIADI_TIDE_FIRST_WAVE.
        for env_sh in /usr/share/miadi/env.sh "${PREFIX:-/nonexistent}/share/miadi/env.sh"; do
            if [ -r "$env_sh" ]; then
                . "$env_sh"
                break
            fi
        done
        if [ "$socket" != "${TMUX_TMPDIR:-/tmp}/tmux-$(id -u)/default" ]; then
            export TMUX="$socket,$(tmux -S "$socket" display-message -p '#{pid}' 2>/dev/null),0"
        fi
        MIADI_HOME="$(dirname "$state")" setsid nohup "$tide" agents restore --lead >> "$lead_log" 2>&1 < /dev/null &
    )
fi
exit 0
