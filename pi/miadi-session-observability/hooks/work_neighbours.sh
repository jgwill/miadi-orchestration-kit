#!/usr/bin/env bash
# The real path of the nearest folder holding a .git, or the folder itself when there is none.
miadi_repo_of() {  # <folder>
    local here d
    here=$(cd -P "$1" 2>/dev/null && pwd) || return 1
    d="$here"
    while [ -n "$d" ] && [ "$d" != "/" ]; do
        [ -e "$d/.git" ] && { printf '%s' "$d"; return 0; }
        d="${d%/*}"
    done
    printf '%s' "$here"
}

# True while the session can still be working: its recorded agent pid runs, or, with no pid,
# a Claude Code process holds it. A Codex marker written under the shared app-server has no
# pid of its own and counts as live for the 12 hours the scan already allows.
miadi_session_live() {  # <session id> <agent pid or empty> <harness>
    local file
    if [ -n "$2" ]; then
        kill -0 "$2" 2>/dev/null
        return
    fi
    [ "$3" = codex ] && return 0
    file=$(grep -ls "\"sessionId\":\"$1\"" "$HOME"/.claude/sessions/*.json 2>/dev/null | head -n 1)
    [ -n "$file" ] && kill -0 "$(basename "$file" .json)" 2>/dev/null
}

# The text, for the agent, naming the other live sessions with a reply in progress in this
# session's repository, whichever harness runs them. Nothing when there are none.
miadi_work_neighbours() {  # <normalized hook input json>
    local sid cwd repo dir other other_cwd started prompt pid harness where files root shown=0 extra=0 lines=""
    local -A repo_of_cwd=()
    IFS=$'\t' read -r sid cwd < <(jq -r '[.session_id // "", .cwd // ""] | @tsv' <<< "$1" 2>/dev/null)
    [ -n "$sid" ] && [ -n "$cwd" ] || return 0
    dir="$2"
    [ -d "$dir" ] || return 0
    repo=$(miadi_repo_of "$cwd") || return 0
    while IFS=$'\037' read -r other other_cwd started prompt pid harness; do
        [ "$other" != "$sid" ] && [ -n "$other_cwd" ] || continue
        [ -n "${repo_of_cwd[$other_cwd]+x}" ] || repo_of_cwd[$other_cwd]=$(miadi_repo_of "$other_cwd" 2>/dev/null)
        [ "${repo_of_cwd[$other_cwd]}" = "$repo" ] || continue
        miadi_session_live "$other" "$pid" "$harness" || continue
        if [ "$shown" -ge 3 ]; then extra=$((extra + 1)); continue; fi
        shown=$((shown + 1))
        root="$3/$other"
        where=$(tail -n 1 "$root/_terminal_binding.jsonl" 2>/dev/null | jq -r '.tmux.session // empty' 2>/dev/null)
        files=$(cat "$root/_claude_files_written.jsonl" "$root/_codex_files_written.jsonl" "$root/_pi_files_written.jsonl" 2>/dev/null | tail -n 60 \
            | jq -r --arg base "$repo/" '.path | strings | select(startswith($base)) | ltrimstr($base)' 2>/dev/null | tac | awk '!seen[$0]++' \
            | head -n 5 | paste -sd, - | sed 's/,/, /g')
        lines+="- ${where:-a ${harness:-claude} session} ($other), since $started: \"${prompt:0:120}\"${files:+. Recent files: $files}"$'\n'
    done < <(find "$dir" -maxdepth 1 -name '*.json' -mmin -720 -exec jq -r \
        '[.session_id // "", .cwd // "", .started_at // "", .prompt // "", (.agent_pid // "" | tostring), .harness // ""] | @tsv' {} + 2>/dev/null | tr '\t' '\037')
    [ "$shown" -gt 0 ] || return 0
    printf 'Other sessions have a reply in progress in this repository (%s). Keep off what they hold. For what one did: miadi-hooks-interpret digest <id>\n%s' "$repo" "$lines"
    [ "$extra" -eq 0 ] || printf 'And %d more.\n' "$extra"
    return 0
}

if [[ ${BASH_SOURCE[0]} == "$0" ]]; then
    miadi_work_neighbours "$(cat)" "$1" "$2"
fi
