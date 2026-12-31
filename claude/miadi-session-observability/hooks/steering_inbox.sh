#!/usr/bin/env bash
# The fast half of the Claude Code steering inbox (jgwill/Miadi#930). This hook runs on every tool
# call of every session, so with nothing pending it answers without starting node.
# steering_inbox.mjs holds the contract.
event="${1:-}"
# One root per account, the rule of steeringRoot in steering_inbox.mjs.
root="${MIADI_STEERING_DIR:-}"
if [ -z "$root" ]; then
  factory="${MIADI_FACTORY_DIR:-/srv/miadi/factory}"
  if [ -O "$factory" ]; then root="$factory/steering"; else root="$HOME/.miadi/steering"; fi
fi
# Only the head of the input: session_id comes first, and a tool's output can be many megabytes.
IFS= read -r -d '' -n 4096 head || true
case "$event" in
  session-start | session-end) ;;
  stop-watch)
    # The turn is ending. A correction can still land while the other Stop hooks finish, after the
    # Stop hook below has looked. This runs in the background (asyncRewake): for a short while it
    # looks again, and exit 2 from steering_inbox.mjs wakes the model with the correction.
    [[ "$head" =~ \"session_id\"[[:space:]]*:[[:space:]]*\"([0-9a-fA-F-]{8,64})\" ]] || exit 0
    dir="$root/${BASH_REMATCH[1]}"
    [ -f "$dir/adapter.json" ] || exit 0
    shopt -s nullglob
    found=
    for ((i = 0; i < ${MIADI_STEERING_WATCH_SECONDS:-30}; i++)); do
      for pending in "$dir/pending/"*.json; do
        # A quiet line does not wake a session: it waits for the next prompt, and the watch goes on.
        [[ "$(cat "$pending" 2>/dev/null)" == *'"quiet": true'* ]] || found=1
      done
      [ -z "$found" ] || break
      sleep 1
    done
    [ -n "$found" ] || exit 0
    ;;
  *)
    # The top-level session_id: inside a nested string its quotes are escaped, so this cannot match there.
    [[ "$head" =~ \"session_id\"[[:space:]]*:[[:space:]]*\"([0-9a-fA-F-]{8,64})\" ]] || exit 0
    shopt -s nullglob
    dir="$root/${BASH_REMATCH[1]}"
    pending=("$dir/pending/"*.json)
    if ((${#pending[@]} == 0)); then
      # A session that started before this adapter registers at its next prompt.
      [ "$event" = user-prompt-submit ] || exit 0
      if [ -f "$dir/adapter.json" ] && [[ "$(< "$dir/adapter.json")" == *'"accepts"'* ]]; then exit 0; fi
    fi
    ;;
esac
{ printf '%s' "$head"; cat; } | exec node "$(dirname "${BASH_SOURCE[0]}")/steering_inbox.mjs" "$event"
