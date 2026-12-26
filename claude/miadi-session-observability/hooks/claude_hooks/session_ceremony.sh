#!/usr/bin/env bash
# session_ceremony.sh: the ceremony a session takes part in (jgwill/Miadi#1124).
#
#   session_ceremony.sh start             SessionStart, its own entry in hooks.json: join, then say so
#   session_ceremony.sh begin <session>   the first prompt after a join (user_prompt_submit_hook.sh)
#   session_ceremony.sh end <session> <iso> <reason>   the detached half of SessionEnd
#
# Which ceremony: `_tb_ceremony_json` of terminal_binding.sh. A session that names none starts no process
# here, and its lines are as before. The participation itself is ../../scripts/session-participation.mjs, signed
# with the account's key. Once it is written, the binding line gets `session.ceremony`.
#
# Nothing here fails a session. A refusal is told to the session in one sentence, and kept in
# <root>/<session>/_session_ceremony.log.
set -u
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
. "$SCRIPT_DIR/lib.sh"
script="$SCRIPT_DIR/../../scripts/session-participation.mjs"
command -v node >/dev/null 2>&1 || exit 0

note() {  # <session dir> <line>
    [ -d "$1" ] && claude_write_jsonl "$1/_session_ceremony.log" "$(date -u +%Y-%m-%dT%H:%M:%SZ) $2"
}

case "${1:-}" in
    start)
        . "$SCRIPT_DIR/terminal_binding.sh"
        input=$(cat -)
        session_id=$(jq -r '.session_id // empty' <<< "$input" 2>/dev/null)
        [[ "$session_id" =~ ^[A-Za-z0-9][A-Za-z0-9_-]*$ ]] || exit 0
        ceremony=$(_tb_ceremony_json "$session_id")
        [ -n "$ceremony" ] && [ "$ceremony" != "null" ] || exit 0
        # A tool the session uses (`claude -p`) is no seat.
        _tb_print_run "$(_tb_argv_json "$(_tb_agent_pid "$session_id")")" && exit 0
        dir="$CLAUDE_SESSIONDATA_ROOT/$session_id"
        mkdir -p "$dir"
        cwd=$(jq -r '.cwd // empty' <<< "$input")
        tmux_session=$(_tb_tmux_json | jq -r '.session? // empty' 2>/dev/null)
        team=$(_tb_team_json "$cwd" "$tmux_session" "" | jq -r 'if .id == "unassigned" then empty else .id // empty end' 2>/dev/null)
        answer=$(node "$script" join --session "$session_id" --ceremony "$(jq -r .id <<< "$ceremony")" \
            --role "$(jq -r .role <<< "$ceremony")" --cwd "$cwd" --tmux "$tmux_session" --team "$team" 2>/dev/null)
        participation=$(jq -c '.participation // empty' <<< "$answer" 2>/dev/null)
        if [ -n "$participation" ]; then
            _TB_CEREMONY_JSON=$(jq -c --argjson p "$participation" '. + {role: $p.role, participation: $p.id}' <<< "$ceremony")
            # One line per place: a compaction, or a second resume, adds none.
            if ! grep -F '"session.ceremony"' "$dir/_terminal_binding.jsonl" 2>/dev/null \
                | jq -e -s --arg p "$(jq -r .id <<< "$participation")" 'any(.ceremony.participation == $p)' >/dev/null 2>&1; then
                claude_write_terminal_binding "session.ceremony" "$input"
            fi
            [ "$(jq -r .state <<< "$participation")" = "Joined" ] && : > "$dir/.ceremony-joined"
            note "$dir" "$(jq -r '"\(.did) \(.participation.id) \(.participation.state)"' <<< "$answer")"
        else
            note "$dir" "not written: $(jq -r '.refused // "no answer"' <<< "$answer" 2>/dev/null)"
        fi
        # Read by the session itself, as its context.
        jq -c 'select(.context) | {hookSpecificOutput: {hookEventName: "SessionStart", additionalContext: .context}}' <<< "$answer" 2>/dev/null
        ;;
    begin)
        dir="$CLAUDE_SESSIONDATA_ROOT/${2:?}"
        note "$dir" "begin $(node "$script" begin --session "$2" 2>&1 | tail -n 1)"
        ;;
    end)
        dir="$CLAUDE_SESSIONDATA_ROOT/${2:?}"
        rm -f "$dir/.ceremony-joined"
        # Asked something at least once: its work began, also when no first prompt was seen here (a companion's seat).
        worked=no; [ -s "$dir/_claude_user_inputs.jsonl" ] && worked=yes
        said=$(node "$script" end --session "$2" --at "${3:-}" --why "${4:-}" --worked "$worked" --bindings "$dir/_terminal_binding.jsonl" 2>&1 | tail -n 1)
        # Most sessions take part in no ceremony: nothing to say then.
        [ "$said" = '{"ended":[]}' ] || note "$dir" "end $said"
        ;;
esac
exit 0
