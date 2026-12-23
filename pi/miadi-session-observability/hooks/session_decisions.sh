#!/usr/bin/env bash
# session_decisions.sh — the decision models a session used, one line each, in its capture.
#
#   session_decisions.sh <agent> <session_id> <output_dir> [--again-after <seconds>]
#
# A decision model's runner writes one line per run in a ledger of this account,
# ~/.miadi/decisions/<model>.jsonl (MIADI_DECISIONS_DIR), and names there the session it ran in:
# `ran_in: { agent, session }`. This script reads the ledgers and appends to
# <output_dir>/_decisions.jsonl one `session.decision` line for each run that names this session:
# the run's id, its ledger, the model's name, version and sha256, and each outcome. It knows no
# model by name, so a new one needs nothing here (jgwill/miadi-orchestration-kit#183).
#
# - The capture's line is a reference. The inputs, the values, the subject and the words of a
#   ruling stay in the ledger, which only its account reads. An outcome is kept when it is a
#   label, a number or a boolean. Anything else is written as null.
# - A ledger is only read. A line with no `ran_in` names no session and gives no line here.
# - No decision waits for this: the hooks start it detached, after the run wrote its own line.
#   It prints nothing and always exits 0.
# - Each ledger is read from where the last call stopped (.decisions.state). When no ledger
#   changed since, it returns after one `stat`.
#
# --again-after: a second pass, for a decision about a session's end, which is written after it.
#
# One text in the three capture plugins (claude/, codex/ and pi/miadi-session-observability).
# tests/session-decisions.sh of the claude plugin compares them.
set -u
agent="${1:-}" session_id="${2:-}" output_dir="${3:-}"
ledgers="${MIADI_DECISIONS_DIR:-${HOME:-}/.miadi/decisions}"
[[ "$session_id" =~ ^[A-Za-z0-9][A-Za-z0-9_-]*$ ]] && [ -d "$output_dir" ] && [ -d "$ledgers" ] || exit 0
command -v jq >/dev/null 2>&1 || exit 0
state="$output_dir/.decisions.state" lines="$output_dir/_decisions.jsonl"

# "<bytes> <path>" for each ledger. GNU stat, else BSD's.
sizes() {
    local -a files
    shopt -s nullglob; files=("$ledgers"/*.jsonl); shopt -u nullglob
    [ "${#files[@]}" -gt 0 ] || return 0
    stat -L -c '%s %n' "${files[@]}" 2>/dev/null || stat -L -f '%z %N' "${files[@]}" 2>/dev/null
}

# The runs of one ledger that name this session, from byte <from> to byte <to>. Fails when they
# could not be read, so that the caller leaves them for the next call.
runs() {
    local ledger="$1" from="$2" to="$3" named
    named=$(tail -c "+$((from + 1))" "$ledger" 2>/dev/null | head -c "$((to - from))" \
        | LC_ALL=C grep -aF -- "\"$session_id\"")
    [ -n "$named" ] || return 0
    jq -cR --arg sid "$session_id" --arg agent "$agent" --arg ledger "$ledger" \
            --arg user "$(id -un 2>/dev/null)" --arg host "$(hostname 2>/dev/null)" \
            --arg now "$(date -u +%Y-%m-%dT%H:%M:%SZ)" --slurpfile kept <(cat "$lines" 2>/dev/null) '
        def short($n): if type == "string" and length > 0 and length <= $n and (test("[\\n\\r]") | not) then . else null end;
        def tag: if type == "boolean" or type == "number" then .
            elif type == "string" and test("^[A-Za-z0-9][A-Za-z0-9_.:/+-]{0,63}$") then . else null end;
        (fromjson? // empty)
        | select(type == "object" and (.ran_in | type) == "object" and .ran_in.session == $sid)
        | select((.id | short(200)) != null and .decision_id == null)
        | .id as $id
        | select(any($kept[]; .decision.id == $id and .decision.ledger == $ledger) | not)
        | (if (.definition | type) == "object" then .definition else {} end) as $d
        | {at: $now, event: "session.decision", session_id: $sid,
           agent: (.ran_in.agent | short(20) // $agent), host: $host, user: $user,
           decision: {id: $id, ledger: $ledger, at: (.at | short(40)),
             model: {name: ($d.name | short(120)), version: ($d.version | short(40)),
               sha256: ($d.sha256 | if type == "string" and test("^[0-9a-f]{64}$") then . else null end)},
             outcomes: (if (.outcomes | type) == "object" then .outcomes | with_entries(.value |= tag) else null end)}}' <<< "$named" 2>/dev/null
}

collect() {
    local now size ledger from last found next=""
    now=$(sizes)
    [ -n "$now" ] || return 0
    [ "$now" != "$(cat "$state" 2>/dev/null)" ] || return 0
    while read -r size ledger; do
        from=$(awk -v l="$ledger" '{ n = $1; sub(/^[0-9]+ /, ""); if ($0 == l) { print n; exit } }' "$state" 2>/dev/null)
        # A ledger shorter than what was read is another file under its name: read it whole.
        [ -n "$from" ] && [ "$from" -le "$size" ] || from=0
        if [ "$size" -gt "$from" ]; then
            # A line still being written is left for the next call.
            last=$(tail -c "+$((from + 1))" "$ledger" 2>/dev/null | head -c "$((size - from))" | LC_ALL=C awk 'BEGIN { RS = "\n" } { n = length($0) } END { print n + 0 }')
            [ "$(head -c "$size" "$ledger" 2>/dev/null | tail -c 1 | od -An -tx1 | tr -d ' ')" = 0a ] || size=$((size - last))
            if found=$(runs "$ledger" "$from" "$size") \
                && { [ -z "$found" ] || printf '%s\n' "$found" >> "$lines"; } 2>/dev/null; then :; else size="$from"; fi
        fi
        next+="$size $ledger"$'\n'
    done <<< "$now"
    printf '%s' "$next" > "$state.$$" && mv -f "$state.$$" "$state"
}

pass() {
    # Two hooks at once: the second waits, then finds what the first left. Without flock
    # (Termux) they run side by side, and the ids already kept are not written again.
    if command -v flock >/dev/null 2>&1; then
        ( flock -w 20 9 || exit 0; collect ) 9>"$output_dir/.decisions.lock"
    else
        collect
    fi
}

pass
if [ "${4:-}" = --again-after ] && [[ "${5:-}" =~ ^[0-9]+$ ]]; then
    sleep "$5"
    pass
fi
exit 0
