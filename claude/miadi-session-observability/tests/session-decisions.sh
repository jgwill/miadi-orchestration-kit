#!/usr/bin/env bash
# A session's capture names each decision model it used: hooks/session_decisions.sh writes one
# line per run in _decisions.jsonl, from the ledger line that names the session.
# The runs are real ones, made by `smcx decide` from an answers file: no engine is asked.
# Run: bash tests/session-decisions.sh        SMCX=<path or command> picks the runner
set -u
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
KIT="$(cd "$HERE/../.." && pwd)"
HOOKS="$HERE/hooks/claude_hooks" WRITER="$HERE/hooks/session_decisions.sh" FIXTURE="$HERE/tests/fixtures/decision"
SMCX="${SMCX:-npx -y -p @miadi/stateloom-cli@0.1.11 smcx}"
export npm_config_cache="${npm_config_cache:-$HOME/.npm}"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
export HOME="$WORK/home" CLAUDE_SESSIONDATA_ROOT="$WORK/root"
unset TMUX TMUX_PANE MIADI_DECISIONS_DIR CLAUDE_CODE_SESSION_ID CODEX_THREAD_ID PI_SESSION_ID MIADI_TEAM
LEDGERS="$HOME/.miadi/decisions"
mkdir -p "$HOME/.claude/sessions" "$LEDGERS" "$CLAUDE_SESSIONDATA_ROOT"

failures=0
expect() {  # <label> <expected> <actual>
    if [ "$2" = "$3" ]; then
        echo "ok   $1"
    else
        echo "FAIL $1: expected $2, got $3"
        failures=$((failures + 1))
    fi
}
count() { [ -f "$1" ] && grep -c . "$1" || echo 0; }
wait_for() { local i; for i in $(seq 1 100); do [ "$(count "$1")" -ge "$2" ] && return 0; sleep 0.1; done; }
write() { bash "$WRITER" claude "$1" "$CLAUDE_SESSIONDATA_ROOT/$1"; }

A=11111111-0000-4000-8000-00000000000a B=22222222-0000-4000-8000-00000000000b
OUT="$CLAUDE_SESSIONDATA_ROOT/$A" OTHER="$CLAUDE_SESSIONDATA_ROOT/$B"
mkdir -p "$OUT" "$OTHER"
DOC="$FIXTURE/refund-desk.dmdf.json" LEDGER="$LEDGERS/refund-desk.jsonl"
SHA="$(sha256sum "$DOC" | cut -d' ' -f1)"
decide() {  # [NAME=value]...: one run, in the session the environment names, or in none
    env "$@" $SMCX --doc "$DOC" decide "message=@$FIXTURE/message.txt" "order=@$FIXTURE/order.txt" amount=12 \
        --answers "$FIXTURE/answers.json" --subject "words of a person" --by a-test --ledger "$LEDGER" >"$WORK/decide.log" 2>&1
}

# --- a decision run in a session leaves one line in its capture ---
decide CLAUDE_CODE_SESSION_ID="$A"; expect "a decision runs in session A" 0 $?
said=$(jq -nc --arg s "$A" '{session_id: $s, hook_event_name: "PostToolUse", tool_name: "Bash", tool_use_id: "t1",
    tool_input: {command: "smcx decide"}, tool_response: {stdout: "done"}, cwd: "/tmp"}' | bash "$HOOKS/post_tool_use_hook.sh" 2>&1)
wait_for "$OUT/_decisions.jsonl" 1
expect "the hook says nothing in the conversation" "" "$said"
expect "one line, after the hook of the call that ran it" 1 "$(count "$OUT/_decisions.jsonl")"
line=$(head -1 "$OUT/_decisions.jsonl"); ran=$(tail -1 "$LEDGER"); id=$(jq -r .id <<< "$ran")
expect "it holds the run's id" "$id" "$(jq -r .decision.id <<< "$line")"
expect "its ledger" "$LEDGER" "$(jq -r .decision.ledger <<< "$line")"
expect "the model's name and version" "RefundDesk 1.0.0" "$(jq -r '.decision.model | "\(.name) \(.version)"' <<< "$line")"
expect "and its sha256, the document's own" "$SHA" "$(jq -r .decision.model.sha256 <<< "$line")"
expect "the outcome" '{"handling":"refund"}' "$(jq -c .decision.outcomes <<< "$line")"
expect "and the session" "session.decision $A claude" "$(jq -r '"\(.event) \(.session_id) \(.agent)"' <<< "$line")"
expect "nothing else of the run: no input, no value, no subject" "at,decision.at,decision.id,decision.ledger,decision.model,decision.outcomes" \
    "$(jq -r '(["at"] + (.decision | keys | map("decision." + .))) | join(",")' <<< "$line")"
expect "no word of the inputs or the subject" 0 "$(grep -c -e "words of a person" -e "charger" "$OUT/_decisions.jsonl")"

# --- replayed from its line, the decision gives the same definition and the same outcome ---
replay=$($SMCX --doc "$DOC" decide --replay "$id" --ledger "$(jq -r .decision.ledger <<< "$line")" --json 2>/dev/null); expect "the replay ends in order" 0 $?
expect "the replay pins the definition the capture names" "true $SHA" "$(jq -r '.replays[0] | "\(.document_matches) \(.pinned_sha256)"' <<< "$replay")"
expect "and gives the outcome it recorded" true "$(jq -r '.replays[0].run.same' <<< "$replay")"

# --- outside a session: a ledger line, no capture line, no error ---
decide NOTHING=1; expect "a decision runs outside a session" 0 $?
expect "its ledger line names no session" "2 false" "$(count "$LEDGER") $(tail -1 "$LEDGER" | jq 'has("ran_in")')"
write "$A"; write "$B"
expect "and no capture holds it" "1 0" "$(count "$OUT/_decisions.jsonl") $(count "$OTHER/_decisions.jsonl")"

# --- another session's run is in its own capture ---
decide CLAUDE_CODE_SESSION_ID="$B"; write "$A"; write "$B"
expect "B's run is B's" "1 1" "$(count "$OUT/_decisions.jsonl") $(count "$OTHER/_decisions.jsonl")"

# --- a model nobody named here, written by another runner ---
new() { jq -nc --arg s "$A" "$@"; }
{ new '{id: "n-1", at: "2026-12-23T00:00:00Z", ran_in: {agent: "claude", session: $s}, definition: {name: "BrandNew", version: "0.1.0", sha256: ("a" * 64)}, outcomes: {move: "ask_a_person", words: "I would rather wait, said the person", score: 0.4}, inputs: {text: "private words"}}'
  new '{id: "old-1", session: $s, session_id: $s, definition: {name: "Older"}, outcomes: {x: "y"}}'
  new '{id: "rul-1", decision_id: "n-1", ran_in: {agent: "claude", session: $s}, note: "private words"}'
  echo "not json $A \"$A\""; } >> "$LEDGERS/brand-new.jsonl"
write "$A"
expect "a new model needs no new code" "BrandNew 0.1.0 ask_a_person" "$(tail -1 "$OUT/_decisions.jsonl" | jq -r '.decision | "\(.model.name) \(.model.version) \(.outcomes.move)"')"
expect "an outcome that is a sentence is not copied, a number is" "null 0.4" "$(tail -1 "$OUT/_decisions.jsonl" | jq -r '.decision.outcomes | "\(.words) \(.score)"')"
expect "a line about the session, a ruling and a broken line give none" 2 "$(count "$OUT/_decisions.jsonl")"
expect "no private word" 0 "$(grep -c "private\|rather wait" "$OUT/_decisions.jsonl")"

# --- a line still being written waits; one ledger rewritten does not write twice; ten calls at once ---
whole=$(new '{id: "n-2", ran_in: {agent: "claude", session: $s}, definition: {name: "BrandNew"}, outcomes: {}}')
printf '%s' "${whole:0:60}" >> "$LEDGERS/brand-new.jsonl"; write "$A"
expect "half a line is left for the next call" 2 "$(count "$OUT/_decisions.jsonl")"
printf '%s\n' "${whole:60}" >> "$LEDGERS/brand-new.jsonl"
for _ in 1 2 3 4 5 6 7 8 9 10; do write "$A" & done; wait
expect "then kept once, by ten calls at once" "3 n-2" "$(count "$OUT/_decisions.jsonl") $(tail -1 "$OUT/_decisions.jsonl" | jq -r .decision.id)"
head -1 "$LEDGERS/brand-new.jsonl" > "$WORK/short" && cp "$WORK/short" "$LEDGERS/brand-new.jsonl"; write "$A"
expect "a ledger that became shorter is read again and gives nothing twice" 3 "$(count "$OUT/_decisions.jsonl")"
before=$(cat "$LEDGERS"/*.jsonl | sha256sum); write "$A"; write "$B"
expect "the ledgers are only read" "$before" "$(cat "$LEDGERS"/*.jsonl | sha256sum)"

# --- a read that fails is tried again ---
mkdir -p "$WORK/bin" && printf '#!/bin/sh\nexit 5\n' > "$WORK/bin/jq" && chmod +x "$WORK/bin/jq"
new '{id: "n-3", ran_in: {agent: "claude", session: $s}, definition: {name: "BrandNew"}, outcomes: {}}' >> "$LEDGERS/brand-new.jsonl"
PATH="$WORK/bin:$PATH" bash "$WRITER" claude "$A" "$OUT"; held=$(count "$OUT/_decisions.jsonl"); write "$A"
expect "what could not be read is kept by the next call" "3 4 n-3" "$held $(count "$OUT/_decisions.jsonl") $(tail -1 "$OUT/_decisions.jsonl" | jq -r .decision.id)"

# --- nothing to read is no error ---
expect "no ledger folder: silent, exit 0" "0:" "$(out=$(MIADI_DECISIONS_DIR="$WORK/none" bash "$WRITER" claude "$A" "$OUT" 2>&1); echo "$?:$out")"
expect "no session folder: silent, exit 0" "0:" "$(out=$(bash "$WRITER" claude "$A" "$WORK/none" 2>&1); echo "$?:$out")"
expect "an id that is a path is refused" "0:" "$(out=$(bash "$WRITER" claude ../x "$OUT" 2>&1); echo "$?:$out")"

# --- the second pass, for what is decided about the end ---
( bash "$WRITER" claude "$A" "$OUT" --again-after 1 ) & sleep 0.4
new '{id: "end-1", ran_in: {agent: "claude", session: $s}, definition: {name: "AtTheEnd", version: "1"}, outcomes: {close: true}}' >> "$LEDGERS/at-the-end.jsonl"; wait
expect "a decision written after the end is kept" "end-1 true" "$(tail -1 "$OUT/_decisions.jsonl" | jq -r '.decision | "\(.id) \(.outcomes.close)"')"

# --- one text in the three capture plugins ---
for other in codex pi; do
    [ -d "$KIT/$other/miadi-session-observability" ] || continue
    cmp -s "$WRITER" "$KIT/$other/miadi-session-observability/hooks/session_decisions.sh"; expect "the $other plugin holds the same script" 0 $?
done

[ "$failures" -eq 0 ] && echo "session-decisions: all passed" || { echo "session-decisions: $failures failed"; exit 1; }
