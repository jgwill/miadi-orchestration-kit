#!/usr/bin/env bash
# steering_ledger.sh — one line per prompt a session receives, so a restore knows whom a person steered.
#
# Appended to $CLAUDE_SESSIONDATA_ROOT/data/steering.jsonl: when (at, at_ms), the session id, the agent,
# the tmux pane it runs in, its folder, the account and the prompt's length. Never the prompt's words.
# tide reads it after a reboot (tide_runtime/steering.py in jgwill/Miadi) and brings back first the
# sessions a person steered last, before the drafts and the other agents. tide writes the briefings a
# restore sends into the same file (source "tide-restore"), so a briefing never counts as a person's
# steer. jgwill/miadi-orchestration-kit#180, jgwill/Miadi#1183.
#
# Sourced after lib.sh and terminal_binding.sh (_tb_tmux_json). Hooks inject their stdout into the
# conversation, so nothing here may print.

claude_steering_line() {  # <hook input json>
    local input="$1" sid at_ms tmux line
    [ "${MIADI_STEERING_LEDGER:-}" = "off" ] && return 0  # the session's environment turns the line off
    sid=$(jq -r '.session_id // empty' <<< "$input" 2>/dev/null)
    [ -n "$sid" ] || return 0
    at_ms=$(date +%s%3N)
    tmux=$(_tb_tmux_json 2>/dev/null)
    line=$(jq -c --argjson at_ms "$at_ms" --argjson tmux "${tmux:-null}" --arg user "$(id -un)" \
            --arg host "$(hostname)" \
            '{at: (($at_ms / 1000) | floor | todate), at_ms: $at_ms, event: "prompt.submit",
              source: "claude-hook", agent: "claude", session_id, tmux: $tmux, cwd: (.cwd // null),
              user: $user, host: $host, prompt_chars: ((.prompt // "") | length)}' \
            <<< "$input" 2>/dev/null) || return 0
    [ -n "$line" ] || return 0
    mkdir -p "$CLAUDE_SESSIONDATA_ROOT/data" 2>/dev/null || return 0
    printf '%s\n' "$line" >> "$CLAUDE_SESSIONDATA_ROOT/data/steering.jsonl" 2>/dev/null
    return 0
}
