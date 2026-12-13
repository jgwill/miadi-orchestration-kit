#!/usr/bin/env bash
# A TODO tool's call becomes one line of _claude_todos.jsonl (kit 0.1.64): TaskCreate, TaskUpdate,
# TaskList and TaskGet as Claude Code 2.1.346 sends them (measured 2026-12-13), and TodoWrite.
# Any other tool writes no line. @miadi/hooks-interpreter's `todos` folds the lines.
# Usage: bash tests/todos.sh
set -uo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
hook="$here/../hooks/claude_hooks/post_tool_use_hook.sh"
root="$(mktemp -d)"
trap 'rm -rf "$root"' EXIT
export CLAUDE_SESSIONDATA_ROOT="$root"
fail=0
post() {
    jq -nc --arg tool "$1" --argjson input "$2" --argjson response "$3" --arg id "$4" --arg agent "${5:-}" \
        '{session_id:"S1", cwd:"/tmp", prompt_id:"P1", hook_event_name:"PostToolUse", tool_name:$tool,
          tool_use_id:$id, tool_input:$input, tool_response:$response} + (if $agent == "" then {} else {agent_id:$agent} end)' \
        | bash "$hook"
}
post TaskCreate '{"subject":"Choose date","description":"Pick a park"}' '{"task":{"id":"1","subject":"Choose date","description":"Pick a park"}}' t1
post TaskUpdate '{"taskId":"1","status":"in_progress"}' '{"success":true,"taskId":"1","updatedFields":["status"],"statusChange":{"from":"pending","to":"in_progress"}}' t2
post TaskUpdate '{"taskId":"1","subject":"Choose date and park"}' '{"success":true,"taskId":"1","updatedFields":["subject"]}' t3
post TaskList '{}' '{"tasks":[{"id":"1","subject":"Choose date and park","status":"in_progress","blockedBy":[]}]}' t4
post TaskUpdate '{"taskId":"1","status":"deleted"}' '{"success":true,"taskId":"1","updatedFields":["deleted"]}' t5
post TodoWrite '{"todos":[{"content":"Read the file","status":"pending","activeForm":"Reading the file"}]}' '{"oldTodos":[],"newTodos":[]}' t6 agent-7
post Bash '{"command":"true"}' '{"stdout":""}' t7
ledger="$root/S1/_claude_todos.jsonl"
check() {
    if [ "$(jq -sc "$1" "$ledger" 2>/dev/null)" != "$2" ]; then
        echo "FAIL: $3: $(jq -sc "$1" "$ledger" 2>/dev/null)"
        fail=1
    fi
}
check 'length' '6' "six todo calls give six lines, Bash none"
check 'map(.op)' '["create","update","update","list","delete","replace"]' "operations"
check '.[0] | [.list, .task_id, .item.text, .item.status, .item.description, .prompt_id, .tool_use_id]' \
    '["tasks","1","Choose date","pending","Pick a park","P1","t1"]' "TaskCreate"
check '.[2].changes' '{"subject":"Choose date and park"}' "TaskUpdate keeps what it changed"
check '.[3].items' '[{"id":"1","text":"Choose date and park","status":"in_progress"}]' "TaskList snapshot"
check '.[5] | [.list, .agent_id, .items[0].text, .items[0].active_form]' '["todos@agent-7","agent-7","Read the file","Reading the file"]' \
    "a subagent's TodoWrite is its own list"
check 'map(.harness) | unique' '["claude"]' "harness"
[ "$fail" -eq 0 ] && echo "ok: TODO tool calls are one ledger line each, normalized; other tools write none"
exit "$fail"
