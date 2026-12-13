# One line of _claude_todos.jsonl from a PostToolUse record of a TODO tool: TaskCreate,
# TaskUpdate, TaskList, TaskGet (Claude Code 2.1.x, tasks with ids) or TodoWrite (each call the
# whole list). The same normalization as @miadi/hooks-interpreter's todos.ts, which folds these
# lines into each list's evolution. Prints nothing for any other tool.
def nz: with_entries(select(.value != null and .value != "" and .value != []));
def item: {
    id: (.id // null | if . == null then null else tostring end),
    text: (.subject // .content // .step // null),
    status: (.status // "pending"),
    active_form: (.activeForm // null),
    description: (.description // null),
    blocked_by: (.blockedBy // null),
    owner: (.owner // null)
  } | nz;
def response: .tool_response | if type == "string" then (try fromjson catch {}) else (. // {}) end;
. as $in
| response as $r
| ($in.tool_input // {}) as $i
| {
    session_id, at: (now | todate), harness: "claude", tool: .tool_name,
    tool_use_id: (.tool_use_id // null), prompt_id: (.prompt_id // null),
    agent_id: (.agent_id // null), agent_type: (.agent_type // null),
    task_list_id: ($ENV.CLAUDE_CODE_TASK_LIST_ID // null)
  }
+ (if .tool_name == "TodoWrite" then
     {op: "replace", list: ("todos" + (if .agent_id then "@" + .agent_id else "" end)), items: [($i.todos // [])[] | item]}
   elif .tool_name == "TaskCreate" then
     {op: "create", list: "tasks", task_id: ($r.task.id // null | if . == null then null else tostring end),
      item: (($i + ($r.task // {})) | item)}
   elif .tool_name == "TaskUpdate" then
     {op: (if $i.status == "deleted" then "delete" else "update" end), list: "tasks",
      task_id: ($i.taskId // null | if . == null then null else tostring end), changes: ($i | del(.taskId)),
      status_change: ($r.statusChange // null), updated_fields: ($r.updatedFields // null), success: ($r.success // null)}
   elif .tool_name == "TaskList" then
     {op: "list", list: "tasks", items: [($r.tasks // [])[] | item]}
   elif .tool_name == "TaskGet" then
     {op: "get", list: "tasks", task_id: ($i.taskId // $r.task.id // null | if . == null then null else tostring end),
      item: (($r.task // {}) | item)}
   else empty end)
| nz
