#!/usr/bin/env bash
# PostToolBatch, between two model calls of a turn: the compact gate's measure (scripts/compact-gate.mjs tool-batch).
# It runs in every session that loads this plugin, after each batch of tool calls, so a seat that is not a
# companion's leaves here, before Node starts. The rule is gateOn's in compact-gate.mjs, which decides again.
case "${MIADI_COMPACT_GATE,,}" in
  off | 0) exit 0 ;;
  on | 1) ;;
  *)
    if [ -z "${MIADI_MIA_COMPANION_CEREMONY:-}" ]; then
      [ -n "${TMUX_PANE:-}" ] || exit 0
      case "$(tmux display-message -p -t "$TMUX_PANE" '#S' 2>/dev/null)" in *-companion) ;; *) exit 0 ;; esac
    fi
    ;;
esac
exec node "$(dirname "$(readlink -f "$0")")/../scripts/compact-gate.mjs" tool-batch
