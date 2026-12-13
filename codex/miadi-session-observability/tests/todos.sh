#!/usr/bin/env bash
# Each update_plan call of a rollout becomes one line of _codex_todos.jsonl (kit 0.1.10): a
# function_call with JSON arguments, or, in code mode, `tools.update_plan({...})` inside an exec
# call (Codex 0.175.0, measured 2026-12-13). A call whose argument is code is listed as
# "unparsed". A second archive of the same rollout adds nothing.
# Usage: bash tests/todos.sh
set -uo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
native="$here/../hooks/codex_hooks/native.py"
dir="$(mktemp -d)"
trap 'rm -rf "$dir"' EXIT
out="$dir/root/CX1"
mkdir -p "$out"
rollout="$dir/rollout.jsonl"
{
    jq -nc '{timestamp:"2026-12-13T16:00:00Z",type:"event_msg",payload:{type:"task_started",turn_id:"turn-a"}}'
    jq -nc '{timestamp:"2026-12-13T16:00:01Z",type:"response_item",payload:{type:"function_call",name:"update_plan",call_id:"call_f",
        arguments:({plan:[{step:"Choose date",status:"in_progress"},{step:"Plan menu",status:"pending"}]}|tojson)}}'
    jq -nc --arg js 'const a = await tools.update_plan({explanation:"Menu clarified.", plan:[{step:"Choose date",status:"completed"},{step:"Plan menu for dietary needs",status:"pending",},]});
const b = await tools.update_plan({plan: steps});
text(a)' '{timestamp:"2026-12-13T16:00:02Z",type:"response_item",payload:{type:"custom_tool_call",name:"exec",call_id:"call_x",input:$js}}'
} > "$rollout"
python3 "$native" archive "$rollout" "$out"
python3 "$native" archive "$rollout" "$out"
ledger="$out/_codex_todos.jsonl"
fail=0
check() {
    if [ "$(jq -sc "$1" "$ledger" 2>/dev/null)" != "$2" ]; then
        echo "FAIL: $3: $(jq -sc "$1" "$ledger" 2>/dev/null)"
        fail=1
    fi
}
check 'length' '3' "three calls, archived twice, give three lines"
check 'map([.tool_use_id, .op, .via, .turn_id])' '[["call_f","replace","function_call","turn-a"],["call_x","replace","exec","turn-a"],["call_x-2","unparsed","exec","turn-a"]]' "calls"
check '.[1] | [.explanation, (.items | map(.status + ":" + .text))]' '["Menu clarified.",["completed:Choose date","pending:Plan menu for dietary needs"]]' "exec literal read as data"
check '.[2].call_excerpt | startswith("update_plan({plan: steps})")' 'true' "code argument kept as an excerpt"
check 'map(.list) | unique' '["plan"]' "list"
[ "$fail" -eq 0 ] && echo "ok: update_plan calls, plain and in code mode, are one ledger line each"
exit "$fail"
