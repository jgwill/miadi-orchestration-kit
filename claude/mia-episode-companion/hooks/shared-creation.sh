#!/usr/bin/env bash
# The two hooks of a ceremony's agreement (shared-creation.mjs). They run in every session that loads this plugin, and one
# of them before every shell command, so what is no companion's conversation leaves here, before Node starts.
#   shared-creation.sh start    SessionStart
#   shared-creation.sh reply    PreToolUse on Bash
input=$(cat 2>/dev/null || true)
case "$1" in
  start) [ -f "$PWD/conversation.json" ] || [ -f "$PWD/episode.yaml" ] || exit 0 ;;
  reply) case "$input" in *mia-listen.mjs*reply*) ;; *) exit 0 ;; esac ;;
  *) exit 0 ;;
esac
printf '%s' "$input" | node "$(dirname "$(readlink -f "$0")")/shared-creation.mjs" "$1"
exit 0
