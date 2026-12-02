#!/usr/bin/env bash
# The Codex binding line records the Unix account the hook runs under, as user beside host, so
# user@host names the account (jgwill/Miadi#1085, S1; F1 and F4 of its spec). Against a fixture
# of lines written before user existed: the new lines carry user, the old lines are left as they
# were and still parse, and two accounts on one host with the same tmux session name are told
# apart. The second account is an id shim on PATH: the test never runs as another user.
# The fixture is a copy of the Claude suite's: the line is the same.
# Run: bash tests/binding-user.sh
set -u
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
HOOKS="$HERE/hooks/codex_hooks"
FIXTURE="$HERE/tests/fixtures/terminal_bindings.before-1085.jsonl"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
export HOME="$WORK/home" CODEX_SESSIONDATA_ROOT="$WORK/root"
mkdir -p "$HOME/.codex/sessions" "$CODEX_SESSIONDATA_ROOT/data"
unset TMUX TMUX_PANE MIADI_RUN_MISSION MIADI_TEAM MIADI_ACCOUNT_PERSON

failures=0
expect() {  # <label> <expected> <actual>
    if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: expected $2, got $3"; failures=$((failures + 1)); fi
}
DATA="$CODEX_SESSIONDATA_ROOT/data/terminal_bindings.jsonl"
cp "$FIXTURE" "$DATA"
old_count=$(wc -l < "$FIXTURE" | tr -d ' ')
old_bytes=$(wc -c < "$FIXTURE" | tr -d ' ')
old_sum=$(sha256sum < "$FIXTURE")

# Shims. tmux answers one pane in a session named miette, as on eury where mia and gmusic each
# had one (F4). id answers another account, gmusic.
TMUX_ONLY="$WORK/shim-tmux"
OTHER="$WORK/shim-other"
mkdir -p "$TMUX_ONLY" "$OTHER"
cat > "$TMUX_ONLY/tmux" <<'EOF'
#!/bin/sh
case "$*" in *display-message*) printf '4242\tmiette\t0\t0\t%%1\n' ;; esac
exit 0
EOF
real_id=$(command -v id)
cat > "$OTHER/id" <<EOF
#!/bin/sh
if [ "\$1" = "-un" ]; then echo gmusic; exit 0; fi
exec $real_id "\$@"
EOF
cp "$TMUX_ONLY/tmux" "$OTHER/tmux"
chmod +x "$TMUX_ONLY/tmux" "$OTHER/tmux" "$OTHER/id"

out=""
hook() {  # <json> [env assignments...]
    local json="$1" o; shift
    o=$(printf '%s' "$json" | env "$@" bash "$HOOKS/session_start_hook.sh")
    out="$out$o"
}
me=$(id -un)
here=$(hostname -s)
hook '{"session_id":"s-me","cwd":"/tmp","source":"startup"}' \
    PATH="$TMUX_ONLY:$PATH" TMUX="$WORK/sock,4242,0" TMUX_PANE="%1"
hook '{"session_id":"s-other","cwd":"/tmp","source":"startup"}' \
    PATH="$OTHER:$PATH" TMUX="$WORK/sock,4242,0" TMUX_PANE="%1"

first() { head -n 1 "$CODEX_SESSIONDATA_ROOT/$1/_terminal_binding.jsonl" 2>/dev/null; }
expect "nothing is printed to the conversation" "" "$out"
expect "a new line carries the account's user (id -un)" "$me" "$(first s-me | jq -r '.user')"
expect "beside host" "$here" "$(first s-me | jq -r '.host')"
expect "a line written under another account carries that account" "gmusic" "$(first s-other | jq -r '.user')"
expect "the old lines are left as they were" "$old_sum" "$(head -c "$old_bytes" "$DATA" | sha256sum)"
total=$(wc -l < "$DATA" | tr -d ' ')
expect "two new lines follow them" "$((old_count + 2))" "$total"
expect "every line, old and new, parses" "$total" "$(jq -c . "$DATA" 2>/dev/null | wc -l | tr -d ' ')"
expect "the old lines have no user" "$old_count" "$(jq -s '[.[] | select(has("user") | not)] | length' "$DATA")"
expect "the new lines all have one" "2" "$(jq -s '[.[] | select(.user != null)] | length' "$DATA")"

# A reader: user@host from the line, else the account read from transcript_path, as before S1.
account='(.user // ((.transcript_path // "") | capture("^/home/(?<u>[^/]+)/").u? // null)) as $u
         | if $u then "\($u)@\(.host)" else "unknown@\(.host)" end'
expect "an old Claude line still yields its account from transcript_path" "mia@eury gmusic@eury" \
    "$(head -n 2 "$DATA" | jq -r "$account" | tr '\n' ' ' | sed 's/ $//')"
expect "an old line with no transcript_path (hermes) cannot name its account" "unknown@eury" \
    "$(sed -n 3p "$DATA" | jq -r "$account")"
expect "the two new lines share a host and a tmux session name" "1 1" \
    "$(jq -rs '[.[] | select(.session_id | startswith("s-"))] | "\([.[].host] | unique | length) \([.[].tmux.session] | unique | length)"' "$DATA")"
expect "and are two accounts" "$me@$here gmusic@$here" \
    "$(jq -r 'select(.session_id | startswith("s-")) | "\(.user)@\(.host)"' "$DATA" | tr '\n' ' ' | sed 's/ $//')"

[ "$failures" -eq 0 ] && echo "all passed" || { echo "$failures failed"; exit 1; }
