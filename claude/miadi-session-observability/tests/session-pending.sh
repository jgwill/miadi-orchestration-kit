#!/usr/bin/env bash
# A real retry with synthetic records and an in-process Miadi door.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
hook="$here/../hooks/claude_hooks/session_ceremony.sh"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cat > "$work/miadi.mjs" <<'STUB'
import assert from "node:assert/strict";
globalThis.fetch = async (url) => {
  const door = new URL(url);
  assert.equal(door.pathname, "/api/participations");
  const session = door.searchParams.get("session_id");
  return Response.json({ participations: [{
    id: "example/p1", ceremony_id: "example", role: "worker", state: "Working",
    session: { session_id: session }
  }] });
};
STUB

at=2026-12-26T14:00:00.000Z
for session in empty partial; do
    dir="$work/$session"
    mkdir "$dir"
    jq -nc --arg at "$at" --arg id "$session" --arg cwd "$work" \
        '{at:$at,event:"session.start",session_id:$id,source:"resume",cwd:$cwd}' > "$dir/_terminal_binding.jsonl"
    : > "$dir/.ceremony-pending"
done
printf '%s\n%s' "$at" '{"source":"res' > "$work/partial/.ceremony-pending"

# Two resumed sessions may retry at the same time.
pids=()
for session in empty partial; do
    env -i PATH="$PATH" HOME="$work" CLAUDE_SESSIONDATA_ROOT="$work" MIADI_API_URL=http://127.0.0.1:3335 \
        MIADI_ACCOUNT_TOKEN=synthetic-account-key NODE_OPTIONS="--import=$work/miadi.mjs" bash "$hook" retry "$session" &
    pids+=("$!")
done
for pid in "${pids[@]}"; do wait "$pid"; done
for session in empty partial; do
    dir="$work/$session"
    if [ -e "$dir/.ceremony-pending" ]; then
        printf 'FAIL: %s still has a pending marker after the retry\n' "$session" >&2
        exit 1
    fi
    grep -q 'miadi-ceremony://example' "$dir/.ceremony-said"
    printf 'PASS: %s marker recovered\n' "$session"
done
