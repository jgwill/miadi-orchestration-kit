#!/usr/bin/env bash
# Only an explicit refusal (exit 2) gates a Pi tool. Return a controlled reason.
here="$(cd "$(dirname "$0")" && pwd)"
input=$(cat)
refusal() {
    local name=$1
    shift
    bash "$here/$name.sh" "$@" <<< "$input" >/dev/null 2>&1
    if [[ $? == 2 ]]; then printf '%s' "$name"; exit 0; fi
}
case "$1" in
    Bash)
        refusal git_command_validator "$(jq -r '.tool_input.command // ""' <<< "$input")"
        refusal session_lookup_guard
        refusal tmux_server_guard
        ;;
esac
refusal secret_print_guard
refusal workspace_clone_guard
