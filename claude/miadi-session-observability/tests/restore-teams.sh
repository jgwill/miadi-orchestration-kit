#!/usr/bin/env bash
# The team a restart took comes back: at a start from the session's own lines, and for the sessions already
# running with scripts/restore-teams.sh (jgwill/Miadi#1124, N17). Run: bash tests/restore-teams.sh
# On a tmux server of its own, with a stand-in for `tide agents list --json`.
set -u
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WORK="$(mktemp -d)"
REAL_TMUX="$(command -v tmux)" || { echo "skip: no tmux on this host"; exit 0; }
trap '"$REAL_TMUX" -S "$WORK/sock" kill-server 2>/dev/null; rm -rf "$WORK"' EXIT
unset MIADI_TEAM MIADI_ORCHESTRATION_KIT_ROOT TMUX TMUX_PANE
export CLAUDE_SESSIONDATA_ROOT="$WORK/root" MIADI_TEAMS_FILE="$WORK/teams.json"
mkdir -p "$WORK/bin" "$WORK/root"
echo '{"version": 1, "teams": [{"id": "T1", "folders": ["/work"], "name_patterns": ["^t1-"]}]}' > "$MIADI_TEAMS_FILE"
printf '#!/bin/sh\nexec "%s" -S "%s" -f /dev/null "$@"\n' "$REAL_TMUX" "$WORK/sock" > "$WORK/bin/tmux"
printf '#!/bin/sh\ncat "%s"\n' "$WORK/agents.jsonl" > "$WORK/bin/tide"
chmod +x "$WORK/bin/tmux" "$WORK/bin/tide"
export PATH="$WORK/bin:$PATH"
. "$HERE/hooks/claude_hooks/lib.sh"
. "$HERE/hooks/claude_hooks/terminal_binding.sh"

failures=0
expect() {  # <label> <expected> <actual>
    if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: expected $2, got $3"; failures=$((failures + 1)); fi
}
line() {  # <session> <tmux session> <team> <source>: one binding line, as the writers write it
    mkdir -p "$WORK/root/$1"
    printf '{"at":"2026-12-26T14:48:07.000Z","event":"session.observed","session_id":"%s","tmux":{"session":"%s","window":0},"team":{"id":"%s","source":"%s"},"episode":{"id":"x","source":"declared"}}\n' "$@" \
        >> "$WORK/root/$1/_terminal_binding.jsonl"
}
option() { tmux show-options -qv -t "=$1:" @miadi-team; }
agent() {  # <tmux session> <session> [state]
    printf '{"session":"%s","pane_id":"%s","agent":{"kind":"claude","state":"%s","session_id":"%s"}}\n' \
        "$1" "$(tmux display-message -p -t "=$1:" '#{pane_id}')" "${3:-running}" "$2" >> "$WORK/agents.jsonl"
}

for name in lost set moved two never parked off; do tmux new-session -d -s "$name" "sleep 600"; done
tmux set-option -t '=set:' @miadi-team T3

# The line that lost it is the last one, and the declared one is before it (F9 of the review).
line s-lost lost T8 declared; line s-lost lost unassigned "no rule matched"
line s-set set T8 declared
line s-moved elsewhere T8 declared; line s-moved moved unassigned "no rule matched"
line s-two-a two T8 declared; line s-two-b two T3 declared
line s-never never T1 folder; line s-never never unassigned "no rule matched"
line s-parked parked T8 declared
line s-off off T8 declared; line s-off off unassigned declared

expect "the last declared team, not the last line" '{"id":"T8","source":"binding"}' "$(_tb_team_json /else lost '' s-lost)"
expect "a declared team comes back before a folder's" '{"id":"T8","source":"binding"}' "$(_tb_team_json /work/x lost '' s-lost)"
expect "and before a name's" '{"id":"T8","source":"binding"}' "$(_tb_team_json /else t1-lost '' s-lost)"
expect "the environment still wins" '{"id":"T9","source":"declared"}' "$(MIADI_TEAM=T9 _tb_team_json /work lost '' s-lost)"
expect "a team a rule gave is found by the rule again" '{"id":"T1","source":"folder"}' "$(_tb_team_json /work never '' s-never)"
expect "an episode that is declared is no team" '{"id":"unassigned","source":"no rule matched"}' "$(_tb_team_json /else never '' s-never)"
expect "taken off its team, it stays off" '{"id":"unassigned","source":"binding"}' "$(_tb_team_json /work off '' s-off)"
expect "a session with no line of its own" '{"id":"T1","source":"folder"}' "$(_tb_team_json /work lost '' s-new)"
mkdir -p "$WORK/root/s-python"
echo '{"session_id": "s-python", "tmux": {"session": "lost"}, "team": {"id": "T8", "source": "declared"}}' > "$WORK/root/s-python/_terminal_binding.jsonl"
expect "a line another agent's writer spaced" '{"id":"T8","source":"binding"}' "$(_tb_team_json /else lost '' s-python)"

agent lost s-lost; agent lost s-lost; agent set s-set; agent moved s-moved; agent two s-two-a; agent two s-two-b
agent never s-never; agent parked s-parked parked
dry=$(bash "$HERE/scripts/restore-teams.sh" --dry-run)
expect "a dry run says what it would do" "would set lost: T8" "$(grep '^would set' <<< "$dry")"
expect "and counts it" "dry run, nothing changed. 1 to set, 1 already on a team, 1 never declared, 2 left as they are" "$(tail -n 1 <<< "$dry")"
expect "a dry run sets nothing" "" "$(option lost)"

said=$(bash "$HERE/scripts/restore-teams.sh"); code=$?
expect "it exits 0" 0 "$code"
expect "the lost team is set" T8 "$(option lost)"
expect "a team that is set is never replaced" T3 "$(option set)"
expect "an agent resumed elsewhere does not name the team there" "" "$(option moved)"
expect "it says where that agent was declared" "left      moved: its agent was declared T8 in elsewhere, another tmux session" "$(grep ' moved:' <<< "$said")"
expect "two teams in one tmux session are not settled" "" "$(option two)"
expect "both are named" 1 "$(grep -c ' two: its agents were declared on T8 and T3' <<< "$said")"
expect "a pane whose agent is not running is left" "" "$(option parked)"
expect "a second run changes nothing" "0 set, 2 already on a team, 1 never declared, 2 left as they are" "$(bash "$HERE/scripts/restore-teams.sh" | tail -n 1)"
bash "$HERE/scripts/restore-teams.sh" --all >/dev/null; expect "an unknown word changes nothing" 2 "$?"

[ "$failures" -eq 0 ] && echo "all restore checks pass" || echo "$failures restore checks fail"
exit "$failures"
