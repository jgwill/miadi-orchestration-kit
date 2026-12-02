#!/usr/bin/env bash
# The shared binding writer records the Unix account it runs under, as user beside host
# (jgwill/Miadi#1085, S1). Calls hooks/terminal_binding.sh as an agent whose hooks are not bash
# does, once as this account and once with an id shim answering another (gmusic), over a fixture
# of lines written before user existed. The node suite reaches the same writer through runHook.
# Run: bash tests/binding-user.sh
set -u
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WRITER="$HERE/hooks/terminal_binding.sh"
FIXTURE="$HERE/tests/fixtures/terminal_bindings.before-1085.jsonl"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
export HOME="$WORK/home"
ROOT="$WORK/root"
mkdir -p "$HOME" "$ROOT/data"
unset TMUX TMUX_PANE MIADI_TEAM MIADI_ACCOUNT_PERSON

failures=0
expect() {  # <label> <expected> <actual>
    if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: expected $2, got $3"; failures=$((failures + 1)); fi
}
DATA="$ROOT/data/terminal_bindings.jsonl"
cp "$FIXTURE" "$DATA"
old_count=$(wc -l < "$FIXTURE" | tr -d ' ')
old_bytes=$(wc -c < "$FIXTURE" | tr -d ' ')
old_sum=$(sha256sum < "$FIXTURE")

OTHER="$WORK/shim-other"
mkdir -p "$OTHER"
real_id=$(command -v id)
cat > "$OTHER/id" <<EOF
#!/bin/sh
if [ "\$1" = "-un" ]; then echo gmusic; exit 0; fi
exec $real_id "\$@"
EOF
chmod +x "$OTHER/id"

me=$(id -un)
here=$(hostname -s)
out=$(printf '%s' '{"session_id":"s-me","cwd":"/tmp","source":"startup"}' | bash "$WRITER" pi session.start "$ROOT")
out="$out$(printf '%s' '{"session_id":"s-other","cwd":"/tmp","source":"startup"}' | env PATH="$OTHER:$PATH" bash "$WRITER" pi session.start "$ROOT")"

first() { head -n 1 "$ROOT/$1/_terminal_binding.jsonl" 2>/dev/null; }
expect "nothing is printed" "" "$out"
expect "a new line carries the account's user (id -un)" "$me" "$(first s-me | jq -r '.user')"
expect "beside host" "$here" "$(first s-me | jq -r '.host')"
expect "a line written under another account carries that account" "gmusic" "$(first s-other | jq -r '.user')"
expect "the old lines are left as they were" "$old_sum" "$(head -c "$old_bytes" "$DATA" | sha256sum)"
total=$(wc -l < "$DATA" | tr -d ' ')
expect "two new lines follow them" "$((old_count + 2))" "$total"
expect "every line, old and new, parses" "$total" "$(jq -c . "$DATA" 2>/dev/null | wc -l | tr -d ' ')"
expect "the old lines have no user" "$old_count" "$(jq -s '[.[] | select(has("user") | not)] | length' "$DATA")"
expect "the two new lines are two accounts on one host" "$me@$here gmusic@$here" \
    "$(jq -r 'select(.session_id | startswith("s-")) | "\(.user)@\(.host)"' "$DATA" | tr '\n' ' ' | sed 's/ $//')"

[ "$failures" -eq 0 ] && echo "all passed" || { echo "$failures failed"; exit 1; }
