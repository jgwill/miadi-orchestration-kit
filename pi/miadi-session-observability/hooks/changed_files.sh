#!/usr/bin/env bash
# A Pi bash or MCP call can write files even if it returns an error. The two
# private marks delimit the observation. Emit at most 201 NUL-terminated paths.
cwd=$1 start=$2 end=$3 root=$4 native=$5
[ -d "$cwd" ] && [ "$cwd" != / ] || exit 0
timeout 3 find "$cwd" -xdev \( -type d \( -name .git -o -name node_modules -o -name .venv \
    -o -name .cache -o -name __pycache__ -o -name build -o -name dist -o -name target \
    -o -name _sessiondata -o -name .pi -o -name .claude -o -name .codex \) -prune \) \
    -o \( -path "$root" -prune \) -o \( -type f ! -path "$native" -cnewer "$start" ! -cnewer "$end" -print0 \) \
    2>/dev/null | head -z -n 201
status=${PIPESTATUS[0]}
# The caller records when the search timed out, including after partial results.
case "$status" in
    0|141) ;;
    124) printf '\0scan timed out\0' ;;
    *) printf '\0scan incomplete\0' ;;
esac
