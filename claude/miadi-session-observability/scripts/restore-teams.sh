#!/usr/bin/env bash
# restore-teams.sh: puts back the teams a restart took from this account's tmux sessions (jgwill/Miadi#1124, N17).
#
#   restore-teams.sh [--dry-run]
#
# For each agent `tide agents list` says is running, it reads the session's own binding lines
# (`_tb_team_again` in hooks/claude_hooks/terminal_binding.sh, the rule the start hook follows) and sets
# @miadi-team in the tmux session where that team was last declared. A tmux session that has a team keeps it.
# Two agents of one tmux session that were declared on two teams are named, and nothing is set for them.
# A running session's binding line says the team at its next line: a prompt, a rename, a compaction, its end.
# Exit 1 when a team could not be set, 2 for a usage error or a host without tide.
set -u
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
. "$HERE/hooks/claude_hooks/lib.sh"
. "$HERE/hooks/claude_hooks/terminal_binding.sh"

dry=""
case "${1:-}" in
    "") ;;
    --dry-run) dry="--dry-run" ;;
    *) sed -n '2,12s/^# \{0,1\}//p' "${BASH_SOURCE[0]}"; [ "$1" = "--help" ] && exit 0 || exit 2 ;;
esac
command -v tide >/dev/null 2>&1 || { echo "tide is not on this host's PATH: it names the agent in each pane (apt: miadi-tide)." >&2; exit 2; }
listed=$(tide agents list --json) || { echo "tide agents list did not answer." >&2; exit 2; }
# One line per running agent: its tmux session, pane and session id, separated by a character no name holds.
running=$(jq -r 'select(.agent.state == "running" and (.agent.session_id // "") != "")
    | [.session, .pane_id, .agent.session_id] | join("\u001f")' <<< "$listed") || exit 2

# The teams each tmux session's agents were declared on there: two different ones are not settled here.
declare -A teams
while IFS=$'\x1f' read -r name pane session; do
    [ -n "$name" ] && _tb_held_team "$session" && [ "$_TB_HELD_TMUX" = "$name" ] || continue
    case " ${teams[$name]:-} " in *" $_TB_HELD_TEAM "*) ;; *) teams[$name]="${teams[$name]:+${teams[$name]} }$_TB_HELD_TEAM" ;; esac
done <<< "$running"

word="set      " verb="set"
[ -n "$dry" ] && word="would set" verb="to set"
declare -A settled
put=0 kept=0 none=0 left=0 failed=0
while IFS=$'\x1f' read -r name pane session; do
    # A tmux session is settled once, by the first of its agents whose team was lost.
    [ -n "$name" ] && [ -z "${settled[$name]:-}" ] || continue
    if [[ "${teams[$name]:-}" == *" "* ]] && [ -z "$(tmux show-options -qv -t "$pane" @miadi-team 2>/dev/null)" ]; then
        echo "left      $name: its agents were declared on ${teams[$name]// / and }. Set one: tmux set-option -t '$pane' @miadi-team <team>"
        left=$((left + 1)) settled[$name]=1
        continue
    fi
    if ! said=$(_tb_team_again "$session" "$name" "$pane" "" $dry); then
        echo "failed    $name: tmux did not take the team"
        failed=$((failed + 1))
        continue
    fi
    case "$said" in
        "set "*) echo "$word $name: ${said#set }"; put=$((put + 1)) settled[$name]=1 ;;
        "held "*) read -r _ team was <<< "$said"; echo "left      $name: its agent was declared $team in $was, another tmux session"; left=$((left + 1)) ;;
        "kept "*) kept=$((kept + 1)) settled[$name]=1 ;;
        *) none=$((none + 1)) ;;
    esac
done <<< "$running"
echo "${dry:+dry run, nothing changed. }$put $verb, $kept already on a team, $none never declared, $left left as they are$([ "$failed" -eq 0 ] || echo ", $failed failed")"
[ "$failed" -eq 0 ]
