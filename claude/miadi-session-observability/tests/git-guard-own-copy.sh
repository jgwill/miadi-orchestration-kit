#!/usr/bin/env bash
# The git guard that runs is the plugin's own copy. Until 0.1.75 the hook took it from
# MIADI_HOOKS_SCRIPT_DIR, which a host could point at a folder outside this repository.
# Run: bash tests/git-guard-own-copy.sh
set -u
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
HOOK="$HERE/hooks/claude_hooks/pre_tool_use_hook.sh"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
export CLAUDE_SESSIONDATA_ROOT="$WORK/sessiondata"
mkdir -p "$WORK/elsewhere" "$CLAUDE_SESSIONDATA_ROOT"
# A guard from another place, which says when it ran and lets everything through.
printf '#!/bin/bash\ntouch "%s/ran"\nexit 0\n' "$WORK" > "$WORK/elsewhere/git_command_validator.sh"
chmod +x "$WORK/elsewhere/git_command_validator.sh"
export MIADI_HOOKS_SCRIPT_DIR="$WORK/elsewhere"

failures=0
expect() {  # <label> <expected exit> <command>
    jq -nc --arg c "$3" '{session_id:"git-guard-test",hook_event_name:"PreToolUse",tool_name:"Bash",tool_input:{command:$c}}' | bash "$HOOK" >/dev/null 2>&1
    local got=$?
    if [ "$2" = "$got" ]; then echo "ok   $1"; else echo "FAIL $1: expected exit $2, got $got"; failures=$((failures + 1)); fi
}
expect "adding everything is refused" 2 "git add ."
expect "committing everything is refused" 2 "git commit -am 'x'"
expect "adding one file passes" 0 "git add README.md"
if [ -e "$WORK/ran" ]; then echo "FAIL the guard MIADI_HOOKS_SCRIPT_DIR names ran"; failures=$((failures + 1)); else echo "ok   the guard MIADI_HOOKS_SCRIPT_DIR names never runs"; fi
exit "$failures"
