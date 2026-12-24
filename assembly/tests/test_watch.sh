#!/usr/bin/env bash
# asgo-watch sends kept mails again: the births first, then the work notices.
# Everything runs in a home of its own, with stand-ins for tmux, the Codex
# client and the mail program: nothing is started and nothing is mailed.
set -u
here=$(cd "$(dirname "$0")/.." && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export HOME="$tmp/home" ASSEMBLY_TEAMS_CONFIG="$tmp/config" ASSEMBLY_TEAMS_TABLE="$here/teams/teams.example.json"
unset TMUX TMUX_PANE CODEX_THREAD_ID MIADI_SESSION_NAME MIADI_AGENT
mkdir -p "$HOME/.local/bin" "$HOME/.miadi" "$tmp/fake"
echo ASSEMBLY_NOTIFY_TO=sugi@example.test > "$ASSEMBLY_TEAMS_CONFIG"
touch "$HOME/.msmtprc" "$HOME/.miadi/.asgo-watch-seeded" "$HOME/.miadi/.asgo-watch-codex-seeded"
for c in asgo-notify asgo-watch email-notify; do ln -s "$here/bin/$c" "$HOME/.local/bin/$c"; done
printf '#!/bin/sh\necho "[]"\n' > "$HOME/.local/bin/asco-launch"
cat > "$tmp/fake/tmux" <<'EOF2'
#!/bin/sh
case "$1" in list-sessions) printf 'A2-born\tA2\t\t\n' ;; list-panes) printf 'A2-born\t/work\n' ;; esac
EOF2
cat > "$tmp/fake/msmtp" <<'EOF2'
#!/bin/sh
[ -e "$HOME/mail-down" ] && { cat >/dev/null; exit 75; }
grep '^Subject:' >> "$HOME/sent-mails"
EOF2
# asgo-notify prefers the mail command: the stand-in writes the same file.
cat > "$tmp/fake/mail" <<'EOF2'
#!/bin/sh
cat >/dev/null; [ -e "$HOME/mail-down" ] && exit 75
echo "Subject: $2" >> "$HOME/sent-mails"
EOF2
chmod +x "$HOME/.local/bin/asco-launch" "$tmp/fake/"*
export PATH="$tmp/fake:$PATH"
fail=0
ok()  { echo "ok   $1"; }
bad() { echo "FAIL $1"; fail=1; }
work="$HOME/.miadi/email-outbox.jsonl" birth="$HOME/.miadi/asgo-outbox.jsonl"
watch() { "$HOME/.local/bin/asgo-watch"; }

touch "$HOME/mail-down"
"$here/bin/email-notify" --type done --project kept-work --summary s --session A2-born >/dev/null 2>&1
watch
[ -s "$work" ] && [ -s "$birth" ] && [ ! -e "$HOME/sent-mails" ] \
  && ok "mail down: the birth and the work notice both wait" || bad "mail down"
rm "$HOME/mail-down"
watch
[ "$(grep -oE 'A2-born|kept-work' "$HOME/sent-mails" | paste -sd ' ')" = "A2-born kept-work" ] && [ ! -s "$work" ] && [ ! -s "$birth" ] \
  && ok "mail back: the birth leaves first, then the work notice" || { bad "resend"; cat "$HOME/sent-mails"; }
watch
[ "$(wc -l < "$HOME/sent-mails")" = 2 ] && ok "the next run sends nothing again" || bad "sent twice"

# One resend at a time: the watcher leaves the outbox to the one that holds the lock.
touch "$HOME/mail-down"; "$here/bin/email-notify" --type done --project locked --summary s >/dev/null 2>&1; rm "$HOME/mail-down"
( flock 9; watch; [ -s "$work" ] ) 9>>"$HOME/.miadi/email-outbox.lock" \
  && ok "a resend already running: the watcher sends nothing" || bad "lock ignored"
watch
[ "$(grep -c locked "$HOME/sent-mails")" = 1 ] && ok "the lock is free: the notice leaves once" || bad "after the lock"

[ -z "$(watch 2>&1)" ] && ok "nothing to send: silent, exit 0" || bad "noise"
exit $fail
