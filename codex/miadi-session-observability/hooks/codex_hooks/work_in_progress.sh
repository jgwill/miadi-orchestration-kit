#!/usr/bin/env bash
# Work in progress: a Codex session that took a prompt and has not finished its reply.
#
# The same marker the Claude plugin writes (claude_hooks/work_in_progress.sh, 0.1.27), in the
# same folder, so tide's restore and every session's neighbour notice read both harnesses:
# UserPromptSubmit writes <state>/miadi/working/<session_id>.json; Stop, Interrupt and SessionEnd
# remove it. The marker adds `harness` and `agent_pid`, because a Codex session has no
# ~/.claude/sessions registry to prove it is alive. Codex ends the turn when it proposes a plan,
# so a marker never stands for a plan waiting on the person.
# Sourced by dispatch.sh after lib.sh and terminal_binding.sh. Prints only the neighbour notice.

codex_working_dir() {
    printf '%s/miadi/working' "${XDG_STATE_HOME:-$HOME/.local/state}"
}

codex_work_started() {  # <normalized hook input json>
    local input="$1" dir sid tmp pid
    sid=$(jq -r '.session_id // empty' <<< "$input" 2>/dev/null)
    [ -n "$sid" ] || return 0
    dir=$(codex_working_dir)
    (umask 077 && mkdir -p "$dir") || return 0
    pid=$(_tb_agent_pid "$sid" 2>/dev/null)
    tmp="$dir/.$sid.json.$$"
    if (umask 077 && jq -c --arg at "$(date -u +%Y-%m-%dT%H:%M:%SZ)" --arg pid "$pid" \
            '{session_id, started_at: $at, cwd, transcript_path, harness: "codex",
              agent_pid: ($pid | tonumber? // null), turn_id,
              prompt: ((.prompt // "") | gsub("\\s+"; " ") | .[0:600])}' <<< "$input" \
            | hook_secret_sanitize_stream > "$tmp") && [ -s "$tmp" ]; then
        mv -f "$tmp" "$dir/$sid.json"
    fi
    rm -f "$tmp"
}

codex_work_finished() {  # <normalized hook input json>
    local sid
    sid=$(jq -r '.session_id // empty' <<< "$1" 2>/dev/null)
    [ -n "$sid" ] || return 0
    rm -f "$(codex_working_dir)/$sid.json"
}

. "$(dirname "${BASH_SOURCE[0]}")/../work_neighbours.sh"
codex_work_neighbours() {
    miadi_work_neighbours "$1" "$(codex_working_dir)" "$CODEX_SESSIONDATA_ROOT"
}
