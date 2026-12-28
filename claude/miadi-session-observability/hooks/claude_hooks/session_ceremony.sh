#!/usr/bin/env bash
# session_ceremony.sh: the ceremony a session takes part in (jgwill/Miadi#1124).
#
#   session_ceremony.sh start             SessionStart, its own entry in hooks.json: take its places, then say so
#   session_ceremony.sh ask <session>     the detached half of a start that knows of no ceremony
#   session_ceremony.sh retry <session>   the next prompt, when the door had not answered (user_prompt_submit_hook.sh)
#   session_ceremony.sh begin <session> [said]   the first prompt after a join (user_prompt_submit_hook.sh)
#   session_ceremony.sh end <session> <iso> <reason>   the detached half of SessionEnd
#
# Which ceremonies: those this start names (`_tb_given_ceremonies_json` of terminal_binding.sh), those the
# session's own lines named before, and, when it comes back or was compacted, every place Miadi holds for it. A new
# session that names none starts no process here, and its lines are as before. The participations themselves are
# ../../scripts/session-participation.mjs, signed with the account's key. Once a place is written or found, the
# binding line gets one `session.ceremony` for it. Only a session that names a ceremony, now or in its own lines, waits
# for Miadi at its start. Any other that comes back asks detached, and reads at a later prompt what was found.
#
# Nothing here fails a session. A refusal is told to the session in one sentence, and kept in
# <root>/<session>/_session_ceremony.log. A door that does not answer leaves `.ceremony-pending`, written before the
# door is asked, so a start cut at its limit leaves it too. Each prompt then asks again, detached: no prompt waits.
# What that try has to tell waits in `.ceremony-said` for the prompt after it.
set -u
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
. "$SCRIPT_DIR/lib.sh"
script="$SCRIPT_DIR/../../scripts/session-participation.mjs"
command -v node >/dev/null 2>&1 || exit 0

note() {  # <session dir> <line>
    [ -d "$1" ] && claude_write_jsonl "$1/_session_ceremony.log" "$(date -u +%Y-%m-%dT%H:%M:%SZ) $2"
}

# One start, retry or end at a time for a session, so a place is never written twice, nor brought back after an end.
one_at_a_time() {  # <session dir> <seconds>
    command -v flock >/dev/null 2>&1 || return 0
    exec 9>"$1/.ceremony.lock" && flock -w "$2" 9
}

# Keep the whole retry record even if a hook is stopped while replacing it.
keep_pending() {  # <session dir> <start instant> <start input> [said]
    local temp
    temp=$(mktemp "$1/.pending-XXXXXXXX") || return 1
    if printf '%s\n' "$2" "$3" "${4:-}" > "$temp" && mv -f "$temp" "$1/.ceremony-pending"; then return 0; fi
    rm -f "$temp"
    return 1
}

# Takes the session's places and prints what the session reads. The marker holds the instant of the start, then its
# input, then `said` once the log has its line about a door that did not answer. The script answers in lines, so
# this starts no jq of its own: each one costs 0.15 s when the machine is busy.
take_places() {  # <session id> <session dir> <context|words> [ask|retry]
    local session_id="$1" dir="$2" since input logged="" source="" cwd tmux_session team line places=() outcome="" why="" error=""
    { IFS= read -r since; IFS= read -r input; IFS= read -r logged || :; } < "$dir/.ceremony-pending" || return 0
    if [ -z "$since" ] || ! cwd=$(jq -er --arg id "$session_id" 'select(.session_id == $id) | .cwd // ""' <<< "$input" 2>/dev/null); then
        # Earlier versions could leave a torn marker. The session's binding line keeps its start.
        input=$(jq -Rrc --arg id "$session_id" 'fromjson? | select(.session_id == $id and .event == "session.start" and (.at | type == "string"))'             "$dir/_terminal_binding.jsonl" 2>/dev/null | tail -n 1)
        [ -n "$input" ] || return 0
        since=$(jq -r '.at' <<< "$input")
        cwd=$(jq -r '.cwd // empty' <<< "$input")
    fi
    if [ "${4:-}" = "retry" ] && [ -z "$logged" ]; then
        note "$dir" "not answered: the start was cut before Miadi answered. Asked again now"
        logged=said
        keep_pending "$dir" "$since" "$input" "$logged" || return 0
    fi
    [[ $input =~ $SOURCE_OF ]] && source="${BASH_REMATCH[1]}"
    tmux_session=$(_tb_tmux_json | jq -r '.session? // empty' 2>/dev/null)
    team=$(_tb_team_json "$cwd" "$tmux_session" "" "$session_id")
    [[ $team =~ \"id\":\"([^\"]*)\" ]] && team="${BASH_REMATCH[1]}"
    [ "$team" != "unassigned" ] || team=""
    while IFS= read -r line; do
        case "$line" in
            "log not answered"*) [ -n "$logged" ] || note "$dir" "${line#log }" ;;
            "log "*) note "$dir" "${line#log }" ;;
            "told "*) printf '%s\n' "${line#told }" ;;
            "place "*) places+=("${line#place }") ;;
            joined) : > "$dir/.ceremony-joined" ;;
            waiting|answered) outcome="$line" ;;
            # What is left is stderr. Node ends its own crash with a stack and its version: the line with the error counts.
            ""|"Node.js v"*) ;;
            *Error:*) error="${error:-$line}" ;;
            *) why="$line" ;;
        esac
    done < <(node "$script" start --session "$session_id" --given "$(_tb_given_ceremonies_json)" --source "$source" \
        --since "$since" --bindings "$dir/_terminal_binding.jsonl" --cwd "$cwd" --tmux "$tmux_session" --team "$team" \
        --told "$3" 2>&1)
    if [ "$outcome" = "answered" ]; then
        rm -f "$dir/.ceremony-pending"
    else
        why="${error:-${why:-it gave no reason}}"
        [ -n "$outcome$logged" ] || note "$dir" "not answered: its script failed, ${why:0:300}. Asked again at the next prompt"
        keep_pending "$dir" "$since" "$input" said
    fi
    # One line per place, written once: a compaction, or a second resume, adds none.
    for line in "${places[@]}"; do
        _TB_CEREMONY_JSON="$line" claude_write_terminal_binding "session.ceremony" "$input"
    done
}

# The first prompt: Joined becomes Working. Not answered, it is told again at the next one, and logged once.
begin_work() {  # <session id> <session dir> [said]
    local said code
    rm -f "$2/.ceremony-joined"
    said=$(node "$script" begin --session "$1" 2>&1)
    code=$?
    [ "$code" -eq 3 ] && [ -n "${3:-}" ] || note "$2" "begin ${said##*$'\n'}"
    [ "$code" -ne 3 ] || printf 'said\n' > "$2/.ceremony-joined"
}
SOURCE_OF='"source": ?"([a-z]+)"'

case "${1:-}" in
    start)
        . "$SCRIPT_DIR/terminal_binding.sh"
        input=$(cat -)
        input="${input//$'\n'/ }"
        [[ $input =~ \"session_id\":\ ?\"([A-Za-z0-9][A-Za-z0-9_-]*)\" ]] || exit 0
        session_id="${BASH_REMATCH[1]}"
        source=""
        [[ $input =~ $SOURCE_OF ]] && source="${BASH_REMATCH[1]}"
        # A new session that names no ceremony holds no place yet: nothing is asked.
        case "$source" in
            resume|compact) ;;
            *) [ "$(_tb_given_ceremonies_json)" != "[]" ] || exit 0 ;;
        esac
        # A tool the session uses (`claude -p`) is no seat.
        _TB_AGENT_PID=$(_tb_agent_pid "$session_id")
        _TB_ARGV_JSON=$(_tb_argv_json "$_TB_AGENT_PID")
        _tb_print_run "$_TB_ARGV_JSON" && exit 0
        dir="$CLAUDE_SESSIONDATA_ROOT/$session_id"
        mkdir -p "$dir"
        keep_pending "$dir" "$(date -u +%Y-%m-%dT%H:%M:%S.%3NZ)" "$input" || exit 0
        rm -f "$dir/.ceremony-said"
        if [ "$(_tb_given_ceremonies_json)" = "[]" ] && ! grep -qsE '"ceremony": ?\{' "$dir/_terminal_binding.jsonl"; then
            claude_detach env _TB_FROM_PID="$PPID" bash "${BASH_SOURCE[0]}" ask "$session_id"
            exit 0
        fi
        one_at_a_time "$dir" 5
        take_places "$session_id" "$dir" context
        ;;
    ask|retry)
        . "$SCRIPT_DIR/terminal_binding.sh"
        dir="$CLAUDE_SESSIONDATA_ROOT/${2:?}"
        one_at_a_time "$dir" 60 || exit 0
        # The start, or an earlier prompt's try, had its answer while this one waited.
        [ -f "$dir/.ceremony-pending" ] || exit 0
        said=$(take_places "$2" "$dir" words "$1")
        if [ ! -f "$dir/.ceremony-pending" ]; then
            [ -z "$said" ] || printf '%s\n' "$said" > "$dir/.ceremony-said"
            # The prompt that asked again is its first: its work has begun. A start's own try comes before any prompt.
            [ "$1" = "retry" ] && [ -f "$dir/.ceremony-joined" ] && begin_work "$2" "$dir"
        fi
        ;;
    begin)
        dir="$CLAUDE_SESSIONDATA_ROOT/${2:?}"
        begin_work "$2" "$dir" "${3:-}"
        ;;
    end)
        dir="$CLAUDE_SESSIONDATA_ROOT/${2:?}"
        [ -d "$dir" ] && one_at_a_time "$dir" 60
        # What its start left to do ends with it. A start that came after this end keeps its own.
        [ -d "$dir" ] && find "$dir" -maxdepth 1 -name '.ceremony-*' ! -newermt "${3:-now}" -delete 2>/dev/null
        # Asked something at least once: its work began, also when no first prompt was seen here (a companion's seat).
        worked=no; [ -s "$dir/_claude_user_inputs.jsonl" ] && worked=yes
        said=$(node "$script" end --session "$2" --at "${3:-}" --why "${4:-}" --worked "$worked" --bindings "$dir/_terminal_binding.jsonl" 2>&1 | tail -n 1)
        # Most sessions take part in no ceremony: nothing to say then.
        [ "$said" = '{"ended":[]}' ] || note "$dir" "end $said"
        ;;
esac
exit 0
