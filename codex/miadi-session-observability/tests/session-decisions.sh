#!/usr/bin/env bash
# A Codex session's capture names each decision model it ran (hooks/session_decisions.sh, whose
# rules are tested in claude/miadi-session-observability/tests/session-decisions.sh).
# Run: bash tests/session-decisions.sh
set -u
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
export HOME="$WORK/home" CODEX_SESSIONDATA_ROOT="$WORK/root" CLAUDE_SESSIONDATA_ROOT="$WORK/root" MIADI_SESSION_DIR="$WORK/root"
unset TMUX TMUX_PANE MIADI_DECISIONS_DIR CLAUDE_CODE_SESSION_ID MIADI_TEAM
mkdir -p "$HOME/.miadi/decisions" "$WORK/root"
sid=01a2a40e-0000-7000-8000-00000000000c
jq -nc --arg s "$sid" '{id: "d-1", ran_in: {agent: "codex", session: $s}, definition: {name: "Desk", version: "1.0.0", sha256: ("a" * 64)}, outcomes: {move: "go"}, inputs: {text: "private"}}' > "$HOME/.miadi/decisions/desk.jsonl"
said=$(jq -nc --arg s "$sid" '{session_id: $s, hook_event_name: "PostToolUse", tool_name: "Bash", tool_use_id: "t1", cwd: "/tmp", tool_input: {command: "true"}, tool_response: "ok"}' \
    | bash "$HERE/hooks/codex_hooks/dispatch.sh" PostToolUse 2>&1)
out="$WORK/root/$sid/_decisions.jsonl"
for _ in $(seq 1 100); do [ -s "$out" ] && break; sleep 0.1; done
got=$(jq -r '"\(.event) \(.agent) \(.session_id) \(.decision.id) \(.decision.model.name) \(.decision.model.version) \(.decision.outcomes.move)"' "$out" 2>/dev/null)
want="session.decision codex $sid d-1 Desk 1.0.0 go"
[ "$got" = "$want" ] && [ -z "$said" ] && ! grep -q private "$out" && echo "ok   a Codex session's decision is in its capture, and the hook says nothing" \
    || { echo "FAIL expected '$want', got '$got' (hook said '$said')"; exit 1; }
