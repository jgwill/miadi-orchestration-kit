#!/usr/bin/env bash
# A prompt leaves one line in <root>/data/steering.jsonl: when, which session, which pane, the prompt's
# length, never its words. tide reads it to bring back first the sessions a person steered last
# (jgwill/miadi-orchestration-kit#180, jgwill/Miadi#1183).
# Run: bash tests/steering-ledger.sh
set -u
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
HOOKS="$HERE/hooks/claude_hooks"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
export HOME="$WORK/home" CLAUDE_SESSIONDATA_ROOT="$WORK/root" XDG_STATE_HOME="$WORK/state"
mkdir -p "$HOME/.claude/sessions" "$CLAUDE_SESSIONDATA_ROOT"
unset TMUX TMUX_PANE MIADI_RUN_MISSION MIADI_TEAM

failures=0
expect() {  # <label> <expected> <actual>
    if [ "$2" = "$3" ]; then
        echo "ok   $1"
    else
        echo "FAIL $1: expected $2, got $3"
        failures=$((failures + 1))
    fi
}
hook() { printf '%s' "$2" | bash "$HOOKS/$1" > /dev/null 2>&1; }
ledger="$CLAUDE_SESSIONDATA_ROOT/data/steering.jsonl"

before_ms=$(date +%s%3N)
hook user_prompt_submit_hook.sh "$(jq -nc '{session_id: "s-1", cwd: "/a/src/Miadi-18", prompt: "rotate the zebra-quartz key", hook_event_name: "UserPromptSubmit"}')"
after_ms=$(date +%s%3N)
expect "a prompt writes one line" "1" "$(wc -l < "$ledger" 2>/dev/null || echo 0)"
expect "with the session id" "s-1" "$(jq -r .session_id "$ledger")"
expect "as a prompt from the claude hook" "prompt.submit claude-hook claude" "$(jq -r '"\(.event) \(.source) \(.agent)"' "$ledger")"
expect "its time in milliseconds" "yes" "$(jq -r --argjson a "$before_ms" --argjson b "$after_ms" 'if .at_ms >= $a and .at_ms <= $b then "yes" else "no" end' "$ledger")"
expect "and as an ISO time" "true" "$(jq -r '.at | test("^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9:]{8}Z$")' "$ledger")"
expect "its folder" "/a/src/Miadi-18" "$(jq -r .cwd "$ledger")"
expect "the prompt's length" "27" "$(jq -r .prompt_chars "$ledger")"
expect "never its words" "0" "$(grep -c zebra "$ledger")"
expect "outside tmux, no pane" "null" "$(jq -c .tmux "$ledger")"
expect "the account" "$(id -un)" "$(jq -r .user "$ledger")"

hook user_prompt_submit_hook.sh '{"session_id":"s-2","cwd":"/tmp","prompt":"again","hook_event_name":"UserPromptSubmit"}'
expect "each prompt appends a line" "2" "$(wc -l < "$ledger")"

hook user_prompt_submit_hook.sh '{"cwd":"/tmp","prompt":"no id"}'
expect "a prompt without a session id writes nothing" "2" "$(wc -l < "$ledger")"

printf '%s' '{"session_id":"s-off","cwd":"/tmp","prompt":"quiet","hook_event_name":"UserPromptSubmit"}' \
    | MIADI_STEERING_LEDGER=off bash "$HOOKS/user_prompt_submit_hook.sh" > /dev/null 2>&1
expect "MIADI_STEERING_LEDGER=off writes nothing" "2" "$(wc -l < "$ledger")"

out=$(cd "$HOOKS" && bash -c '. ./lib.sh; . ./terminal_binding.sh; . ./steering_ledger.sh; claude_steering_line "{\"session_id\":\"s-3\",\"prompt\":\"x\"}"' 2>&1)
expect "the line prints nothing into the conversation" "" "$out"
expect "and is written" "3" "$(wc -l < "$ledger")"

chmod 0500 "$CLAUDE_SESSIONDATA_ROOT/data"
out=$(cd "$HOOKS" && bash -c '. ./lib.sh; . ./terminal_binding.sh; . ./steering_ledger.sh; claude_steering_line "{\"session_id\":\"s-4\",\"prompt\":\"x\"}"; echo "rc=$?"' 2>&1)
chmod 0700 "$CLAUDE_SESSIONDATA_ROOT/data"
expect "a ledger that cannot be written costs the prompt nothing" "rc=0" "$out"

[ "$failures" -eq 0 ] && echo "all passed" || { echo "$failures failed"; exit 1; }
