#!/usr/bin/env bash
# Proves pane-write-guard.sh still separates the two cases it exists to separate.
# Run it after ANY change to the guard. A guard that cannot distinguish is worse
# than none (MINO §9) — and the first version of this guard could not.
cd "$(dirname "$0")" || exit 3
fail=0
check() { # name expected file
  ./pane-write-guard.sh - --quiet < "$3"; got=$?
  if [ "$got" = "$2" ]; then echo "  ok    $1 → $got"; else echo "  FAIL  $1 → $got, expected $2"; fail=1; fi
}
echo "pane-write-guard selftest"
check "human mid-sentence" 1 fixtures/composing.txt
check "prompt empty"       0 fixtures/clear.txt
check "narrow, mid-turn"   2 fixtures/busy-narrow.txt
check "narrow, answered"   0 fixtures/answered-narrow.txt
./pane-write-guard.sh no-such-session-xyz --quiet; [ $? = 3 ] \
  && echo "  ok    missing pane → 3" || { echo "  FAIL  missing pane"; fail=1; }
[ $fail = 0 ] && echo "PASS" || echo "FAILED"
exit $fail
