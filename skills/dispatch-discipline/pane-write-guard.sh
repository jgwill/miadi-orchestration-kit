#!/usr/bin/env bash
# pane-write-guard.sh — refuse to write into a pane a human is already composing in.
#
# Earned 2026-08-14 (ep325): a coordinator sent notes into a lane while William was
# typing into it. His own two messages collided. He said, verbatim:
#   "yeah, you shall look if I am not writing already before....!!!!!!!"
#
# Prose corrections for this shape failed three times in one day in this ecosystem,
# because prose is something a seat must recall at the right instant. This is the
# check instead.
#
# Usage:
#   pane-write-guard.sh <tmux-target>          # exit 0 = safe to write
#   pane-write-guard.sh <tmux-target> --quiet  # exit code only
#   pane-write-guard.sh - < captured-pane.txt  # read a capture from stdin (testing)
#
# Exit codes — branch on these, never on "it printed something":
#   0  clear      — prompt is empty, nobody is composing
#   1  COMPOSING  — text sits at the prompt. DO NOT WRITE, DO NOT PRESS ENTER.
#   2  BUSY       — lane is mid-turn; its empty prompt means working, not free.
#   3  NO PANE    — target does not exist.
#
# The distinction this exists to protect, and it is the whole point:
#   Enter on a COMPLETE message its author asked you to deliver  = delivery
#   Enter on a sentence still being typed                        = corruption
# They are opposite acts and they look identical from the keyboard.
#
# HOW IT READS THE PANE, and why the obvious way is wrong. The Claude TUI draws its
# input box between TWO horizontal rules, with status furniture below the second:
#
#     ────────────────────────────── session-name ──   <- rule N-1
#     ❯ the text a human is typing                     <- THE INPUT REGION
#     ──────────────────────────────────────────────   <- rule N
#       ⏵⏵ bypass permissions on ...                   <- furniture
#
# The first version of this script captured everything after the LAST rule, which is
# only the furniture — so it reported "clear" on the very pane that produced it. That
# failure was reproduced against a fixture before this version was written, and both
# fixtures ship beside this file so the next change has to prove it too. An identifier
# that cannot distinguish is worse than none (MINO §9); the only way to know which you
# have is to measure two cases that must come out different.

set -uo pipefail

TARGET="${1:-}"
QUIET=0
[ "${2:-}" = "--quiet" ] && QUIET=1

if [ -z "$TARGET" ]; then
  echo "usage: $(basename "$0") <tmux-target|-> [--quiet]" >&2
  exit 3
fi

say() { [ "$QUIET" -eq 1 ] || echo "$@"; }

if [ "$TARGET" = "-" ]; then
  PANE=$(cat)
else
  PANE=$(tmux capture-pane -p -t "$TARGET" 2>/dev/null) || {
    say "NO PANE   $TARGET does not exist. Re-survey before dispatching."
    exit 3
  }
fi

# Extract the region BETWEEN the last two horizontal rules. A pane as small as a phone with its keyboard
# open cuts the lower rule, or the box itself: until 2026-12-21 that read as an empty box, and this guard
# answered clear over a person's words (jgwill/Miadi#850). A box out of sight is held, never clear.
if printf '%s\n' "$PANE" | grep -q '^›'; then
  # Codex has no horizontal-rule composer. Its last › row is the live input;
  # the native placeholder proves emptiness. Blank/unknown prompts stay held.
  INPUT=$(printf '%s\n' "$PANE" | awk '/^›/ { input = $0 } END { print input }' \
    | sed 's/^›[[:space:]]*//; s/[[:space:]]*$//')
  if [ "$INPUT" = 'Ask Codex to do anything' ]; then
    INPUT=''
  elif [ -z "$INPUT" ]; then
    INPUT='Codex composer has no visible empty-input placeholder'
  fi
else
INPUT=$(printf '%s\n' "$PANE" | awk '
  { line[NR] = $0; if ($0 ~ /[─━]{10,}/) rule[++r] = NR; if ($0 !~ /^[[:space:]]*$/) last = NR }
  END {
    if (r && line[rule[r] + 1] ~ /^[[:space:]]*❯\302\240/) {
      for (i = rule[r] + 1; i <= NR; i++) print line[i]
      exit
    }
    if (r && (r < 2 || line[rule[r-1] + 1] !~ /^[[:space:]]*❯/) && (rule[r] == last || line[rule[r]] ~ /↑ [0-9]+ more/)) {
      print "(the pane is too small to show its input box: what it holds is out of sight)"
      exit
    }
    if (r < 2) exit
    for (i = rule[r-1] + 1; i < rule[r]; i++) print line[i]
  }
' \
  | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' \
        -e 's/^❯[[:space:]]*//' -e 's/^>[[:space:]]*//' \
        -e 's/\xc2\xa0/ /g' \
  | grep -viE 'bypass permissions|esc to interrupt|shift\+tab|for agents|^/rc$|ctrl\+' \
  | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' \
  | grep -v '^$')
fi

if [ -n "$INPUT" ]; then
  say "COMPOSING  $TARGET has text at its prompt — someone is writing."
  say "           ┌─ what is sitting there:"
  [ "$QUIET" -eq 1 ] || printf '%s\n' "$INPUT" | sed 's/^/           │ /' | head -8
  say "           └─ DO NOT write and DO NOT press Enter, unless its author asked you"
  say "              to deliver THAT message. Put findings in the episode vessel —"
  say "              a vessel file waits, a pane message interrupts."
  exit 1
fi

# Mid-turn: "esc to interrupt" on the status line, or, when a narrow pane cuts that
# line to "· esc …", Claude's spinner: a glyph, then one verb ending in "…"
# ("✽ Cerebrating… (3s)"). An answered turn reads "✻ Cooked for 18s". Alternation,
# not a bracket, so the multibyte glyphs match in any locale. Earned 2026-10-21.
if printf '%s\n' "$PANE" | grep -qE 'esc to interrupt|^(·|✢|✳|✶|✻|✽|\*) [^ …]+…'; then
  say "BUSY       $TARGET is mid-turn. Its empty prompt means working, not free."
  say "           A brief sent now can be swallowed while 'agent send' still returns ok."
  say "           Read the pane back after sending, or wait."
  exit 2
fi

say "clear      $TARGET prompt is empty and the lane is not mid-turn."
exit 0
