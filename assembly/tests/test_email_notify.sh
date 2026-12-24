#!/usr/bin/env bash
# email-notify: the schema accepts the three types and refuses the rest.
# Sends nothing: HOME and the config point at an empty temporary folder.
set -u
here=$(cd "$(dirname "$0")/.." && pwd)
bin="$here/bin/email-notify"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export HOME="$tmp" ASSEMBLY_TEAMS_CONFIG="$tmp/none"
unset TMUX TMUX_PANE CODEX_THREAD_ID MIADI_SESSION_NAME MIADI_AGENT
fail=0
expect() {  # <exit code> <label> <args...>
  local want=$1 label=$2; shift 2
  "$bin" "$@" >"$tmp/out" 2>&1
  local got=$?
  if [ "$got" = "$want" ]; then echo "ok   $label"; else echo "FAIL $label (exit $got, wanted $want)"; cat "$tmp/out"; fail=1; fi
}
expect 0 "release, dry run"        --type release --project jamai-core --version 0.5.0 --summary "court" --link https://example.org/r --dry-run
expect 0 "done without version"    --type done --project assembly-teams --summary "fini" --dry-run
expect 0 "alert, dry run"          --type alert --project forest --summary "à voir" --dry-run
expect 2 "unknown type"            --type deploy --project x --summary s --dry-run
expect 2 "release without version" --type release --project x --summary s --dry-run
expect 2 "link not http"           --type done --project x --summary s --link "javascript:alert(1)" --dry-run
expect 2 "project with a space"    --type done --project "a b" --summary s --dry-run
expect 2 "summary too long"        --type done --project x --summary "$(printf 'a%.0s' $(seq 501))" --dry-run
expect 2 "six links"               --type done --project x --summary s --link https://a.org --link https://a.org --link https://a.org --link https://a.org --link https://a.org --link https://a.org --dry-run
expect 2 "missing summary"         --type done --project x --dry-run
expect 0 "instruction, dry run"    --type done --project x --summary s --instruction "Confirme la réception." --dry-run
expect 2 "instruction too long"    --type done --project x --summary s --instruction "$(printf 'a%.0s' $(seq 501))" --dry-run
expect 1 "no config: kept, not sent" --type done --project x --summary s
[ -s "$tmp/.miadi/email-outbox.jsonl" ] && echo "ok   outbox holds the payload" || { echo "FAIL outbox empty"; fail=1; }
"$bin" --type release --project jamai-core --version 0.5.0 --summary "a
b" --dry-run | python3 -c '
import sys, json
text = sys.stdin.read()
subject, body = text.split("\n\n", 1)
d = json.loads(body)
assert subject == "Subject: [notify] release — jamai-core 0.5.0", subject
assert list(d) == ["type","project","version","summary","links","session","agent","host","at","instruction"], list(d)
assert d["summary"] == "a b", d["summary"]
assert d["instruction"] is None, d["instruction"]
print("ok   subject, strict keys, summary on one line, instruction null when absent")' || fail=1

# All inbox tests are offline. The fixture seam must never connect to a server.
fixture="$tmp/imap-fixture"
mkdir -p "$fixture"
cat >"$tmp/config" <<'EOF'
ASSEMBLY_NOTIFY_TO=sugi@example.test
ASSEMBLY_NOTIFY_IMAP=imap.example.test:993
EOF
python3 - "$fixture" <<'PY'
from email.message import EmailMessage
from pathlib import Path
import sys

root = Path(sys.argv[1])
def write(uid, sender, date, subject, msgid, body, in_reply_to=None, references=None, html=False):
    msg = EmailMessage()
    msg['From'] = sender
    msg['To'] = 'agent@example.test'
    msg['Date'] = date
    msg['Subject'] = subject
    msg['Message-ID'] = msgid
    if in_reply_to:
        msg['In-Reply-To'] = in_reply_to
    if references:
        msg['References'] = references
    if html:
        msg.add_alternative(body, subtype='html')
    else:
        msg.set_content(body)
    (root / f'{uid}.eml').write_bytes(msg.as_bytes())

def write_repeated_header(uid, date, subject, msgid, body, name, first, second):
    msg = EmailMessage()
    msg['From'] = 'Sugi <sugi@example.test>'
    msg['To'] = 'agent@example.test'
    msg['Date'] = date
    msg['Subject'] = subject
    msg['Message-ID'] = msgid
    msg.set_content(body)
    raw = (f'{name}: {first}\n{name}: {second}\n').encode() + msg.as_bytes()
    (root / f'{uid}.eml').write_bytes(raw)

write('100', 'Sugi <sugi@example.test>', 'Tue, 02 Dec 2026 10:00:00 +0000',
      'Earlier Sugi note', '<sugi-early@example.test>', 'Earlier Sugi body')
write('101', 'Sugi <sugi@example.test>', 'Fri, 04 Dec 2026 12:00:00 +0000',
      'Re: [notify] done — mail-project', '<sugi-reply@example.test>',
      'Sugi reply body', '<sent-123@eury>')
write('102', 'Other <other@example.test>', 'Fri, 04 Dec 2026 13:00:00 +0000',
      'Private other sender subject', '<other@example.test>', 'PRIVATE OTHER BODY')
write('103', 'Sugi <sugi@example.test>', 'Thu, 03 Dec 2026 12:00:00 +0000',
      'HTML fallback', '<sugi-html@example.test>', '<p>HTML <b>reply</b> body</p>', html=True)
write('104', 'Sugi <sugi@example.test>', 'Fri, 04 Dec 2026 11:00:00 +0000',
      'Re: [notify] done — subject-fallback', '<sugi-subject@example.test>',
      'Subject fallback body')
# Same subject but explicitly threaded to another mail: never a subject fallback.
write('105', 'Sugi <sugi@example.test>', 'Fri, 04 Dec 2026 15:00:00 +0000',
      'Re: [notify] done — mail-project', '<sugi-other-thread@example.test>',
      'Wrong same-subject thread', '<different-sent@eury>')
# A mailer may set References but omit In-Reply-To; it must still bind the session.
write('106', 'Sugi <sugi@example.test>', 'Fri, 04 Dec 2026 14:00:00 +0000',
      'Threaded response', '<sugi-references@example.test>', 'References-only body',
      references='<sent-123@eury>')
# Repeated headers are legal mail; every occurrence must be considered.
write_repeated_header('107', 'Fri, 04 Dec 2026 16:00:00 +0000',
                      'Re: [notify] done — mail-project',
                      '<sugi-duplicate-thread@eury.test>',
                      'Wrong repeated-header thread', 'In-Reply-To', '',
                      '<different-sent@eury>')
write_repeated_header('108', 'Fri, 04 Dec 2026 13:00:00 +0000',
                      'Repeated References response',
                      '<sugi-duplicate-reference@example.test>',
                      'Repeated References body', 'References', '',
                      '<sent-123@eury>')
PY
mkdir -p "$tmp/.miadi"
printf '%s\n' \
  '{"type":"done","project":"mail-project","version":null,"summary":"sent","links":[],"session":"A1-mail","agent":"nyro","host":"eury","at":"2026-12-04T10:00:00+00:00","instruction":null,"message_id":"<sent-123@eury>"}' \
  '{"type":"done","project":"subject-fallback","version":null,"summary":"sent","links":[],"session":"A1-subject","agent":"nyro","host":"eury","at":"2026-12-04T10:01:00+00:00","instruction":null,"message_id":"<sent-subject@eury>"}' \
  >"$tmp/.miadi/email-notify.jsonl"
export ASSEMBLY_TEAMS_CONFIG="$tmp/config"
export EMAIL_NOTIFY_IMAP_FIXTURE_DIR="$fixture"
export EMAIL_NOTIFY_IMAP_TRACE="$tmp/imap-trace"

"$bin" --inbox --limit 10 >"$tmp/inbox.jsonl" 2>"$tmp/inbox.err"
if [ "$?" = 0 ]; then echo "ok   inbox lists only Sugi messages"; else echo "FAIL inbox list"; cat "$tmp/inbox.err"; fail=1; fi
python3 - "$tmp/inbox.jsonl" <<'PY' || fail=1
import json, sys
rows = [json.loads(line) for line in open(sys.argv[1]) if line.strip()]
assert [row['uid'] for row in rows] == ['107', '105', '106', '108', '101', '104', '103', '100'], rows
assert rows[2]['session'] == 'A1-mail' and rows[3]['session'] == 'A1-mail', rows
assert all('PRIVATE' not in json.dumps(row) and 'other@example.test' not in json.dumps(row) for row in rows), rows
print('ok   inbox is newest-first, sender-scoped, and maps the reply session')
PY

"$bin" --inbox --session A1-mail >"$tmp/session.jsonl" 2>"$tmp/session.err"
python3 - "$tmp/session.jsonl" <<'PY' || fail=1
import json, sys
rows = [json.loads(line) for line in open(sys.argv[1]) if line.strip()]
assert [row['uid'] for row in rows] == ['106', '108', '101'], rows
print('ok   --session keeps replies linked by In-Reply-To or References')
PY

"$bin" --inbox --since 2026-12-03 >"$tmp/since.jsonl" 2>"$tmp/since.err"
python3 - "$tmp/since.jsonl" <<'PY' || fail=1
import json, sys
rows = [json.loads(line) for line in open(sys.argv[1]) if line.strip()]
assert [row['uid'] for row in rows] == ['107', '105', '106', '108', '101', '104', '103'], rows
print('ok   --since keeps the inclusive date range')
PY

"$bin" --read 101 >"$tmp/read.json" 2>"$tmp/read.err"
python3 - "$tmp/read.json" <<'PY' || fail=1
import json, sys
row = json.load(open(sys.argv[1]))
assert row['uid'] == '101', row
assert row['body'].strip() == 'Sugi reply body', row
print('ok   --read returns allowed headers and plain text')
PY

"$bin" --read 103 >"$tmp/html.json" 2>"$tmp/html.err"
python3 - "$tmp/html.json" <<'PY' || fail=1
import json, sys
row = json.load(open(sys.argv[1]))
assert 'HTML reply body' in row['body'], row
print('ok   --read converts HTML when no text/plain part exists')
PY

"$bin" --read 102 >"$tmp/other.out" 2>"$tmp/other.err"
got=$?
if [ "$got" = 2 ] && ! python3 - "$tmp/other.out" "$tmp/other.err" <<'PY'
import sys
text = ''.join(open(path).read() for path in sys.argv[1:])
raise SystemExit(0 if 'PRIVATE OTHER BODY' in text or 'other@example.test' in text else 1)
PY
then echo "ok   --read refuses a non-Sugi uid without exposing it"; else echo "FAIL non-Sugi read (exit $got)"; cat "$tmp/other.out" "$tmp/other.err"; fail=1; fi

"$bin" --wait-reply '<sent-123@eury>' --timeout 0 >"$tmp/wait-thread.json" 2>"$tmp/wait-thread.err"
python3 - "$tmp/wait-thread.json" <<'PY' || fail=1
import json, sys
row = json.load(open(sys.argv[1]))
assert row['uid'] == '106' and row['body'].strip() == 'References-only body', row
print('ok   --wait-reply finds References before unsafe same-subject fallback')
PY

"$bin" --wait-reply '<sent-subject@eury>' --timeout 0 >"$tmp/wait-subject.json" 2>"$tmp/wait-subject.err"
python3 - "$tmp/wait-subject.json" <<'PY' || fail=1
import json, sys
row = json.load(open(sys.argv[1]))
assert row['uid'] == '104' and row['body'].strip() == 'Subject fallback body', row
print('ok   --wait-reply falls back to Re: subject')
PY

expect 3 "--wait-reply times out" --wait-reply '<no-reply@eury>' --timeout 0
python3 - "$tmp/imap-trace" <<'PY' || fail=1
import sys
trace = open(sys.argv[1]).read().splitlines()
assert 'SELECT INBOX readonly=True' in trace, trace
assert any('BODY.PEEK' in line for line in trace), trace
assert all(line == 'LOGIN' or line == 'LOGOUT' or line == 'SELECT INBOX readonly=True'
           or line.startswith('UID SEARCH ') or line.startswith('UID FETCH ')
           for line in trace), trace
assert all('BODY.PEEK' in line for line in trace if line.startswith('UID FETCH ')), trace
for forbidden in ('STORE', 'COPY', 'MOVE', 'EXPUNGE'):
    assert not any(forbidden in line for line in trace), trace
print('ok   IMAP fixture used readonly select and BODY.PEEK only')
PY

# A successful send records its message id while preserving its JSON payload schema.
mkdir -p "$tmp/fake-bin"
cat >"$tmp/fake-bin/msmtp" <<'EOF'
#!/usr/bin/env python3
import sys
sys.stdin.buffer.read()
EOF
chmod +x "$tmp/fake-bin/msmtp"
touch "$tmp/.msmtprc"
PATH="$tmp/fake-bin:$PATH" "$bin" --type done --project mail-ledger --summary "sent for ledger test" >"$tmp/send.out" 2>"$tmp/send.err"
if [ "$?" = 0 ]; then echo "ok   fake msmtp accepted send"; else echo "FAIL fake send"; cat "$tmp/send.err"; fail=1; fi
python3 - "$tmp/.miadi/email-notify.jsonl" <<'PY' || fail=1
import json, sys
rows = [json.loads(line) for line in open(sys.argv[1]) if line.strip()]
row = next(row for row in rows if row['project'] == 'mail-ledger')
assert row['message_id'].startswith('<') and row['message_id'].endswith('>'), row
assert set(row) == {'type','project','version','summary','links','session','agent','host','at','instruction','message_id'}, row
print('ok   sent ledger remembers Message-ID without changing payload schema')
PY

# The session name is the thread's address: found by itself, and never another one.
# tmux is a stand-in that knows pane %7 only, in session $FAKE_TMUX.
cat >"$tmp/fake-bin/tmux" <<'EOF'
#!/usr/bin/env bash
case "$*" in *"-t %7 "*) printf '%s\n' "$FAKE_TMUX" ;; *) printf '\n' ;; esac
EOF
chmod +x "$tmp/fake-bin/tmux"
printf '%s\n' \
  '{"session":"A4-claude","tool":"claude"}' \
  'not json' \
  '{"session":"A2X-codex","tool":"codex","thread_id":"t-2"}' \
  '{"session":"A title with spaces","tool":"codex","thread_id":"t-3"}' \
  '{"session":"A2H-hermes","tool":"hermes"}' >"$tmp/.miadi/session-registry.jsonl"
signed() {  # <wanted session|refused> <warning|-> <label> <VAR=value...> -- <args...>
  local want=$1 warn=$2 label=$3 got rc; shift 3
  local -a vars=(); while [ "$1" != -- ]; do vars+=("$1"); shift; done; shift
  env PATH="$tmp/fake-bin:$PATH" "${vars[@]}" "$bin" --type done --project p --summary s --dry-run "$@" >"$tmp/name.out" 2>"$tmp/name.err"; rc=$?
  if [ $rc = 2 ]; then got=refused; else got=$(sed -n 's/^  "session": "\{0,1\}\([^",]*\).*/\1/p' "$tmp/name.out"); fi
  if [ "$got" = "$want" ] && { [ "$warn" = - ] && ! grep -q warning "$tmp/name.err" || grep -q "warning: .*$warn" "$tmp/name.err"; }
  then echo "ok   $label"; else echo "FAIL $label (got $got, wanted $want)"; cat "$tmp/name.err"; fail=1; fi
}
in_tmux=(TMUX=/tmp/s,1,0 TMUX_PANE=%7)
signed A2X-codex - "Codex: the thread id gives the registry's name, outside tmux" CODEX_THREAD_ID=t-2 --
signed A2X-codex - "Codex: its own name is accepted" CODEX_THREAD_ID=t-2 -- --session A2X-codex
signed refused   - "Codex: another session's name is refused" CODEX_THREAD_ID=t-2 -- --session A4-claude
signed A2X-codex - "Codex: the thread wins over a tmux session left in the environment" CODEX_THREAD_ID=t-2 "${in_tmux[@]}" FAKE_TMUX=A4-claude --
signed null "no session name" "Codex: an unknown thread gives no name, with a warning" CODEX_THREAD_ID=t-9 --
signed null "no session name" "Codex: a title with spaces gives no name, with a warning" CODEX_THREAD_ID=t-3 --
signed A4-claude - "Claude: the tmux session of the pane" "${in_tmux[@]}" FAKE_TMUX=A4-claude --
signed refused   - "Claude: the same name in another case is refused" "${in_tmux[@]}" FAKE_TMUX=A4-claude -- --session a4-claude
signed A2H-hermes - "Hermes: the tmux session of the pane" "${in_tmux[@]}" FAKE_TMUX=A2H-hermes --
signed refused   - "Hermes: the name copied from an example is refused" "${in_tmux[@]}" FAKE_TMUX=A2H-hermes -- --session A2H-forest-check
grep -q 'this session is A2H-hermes' "$tmp/name.err" && echo "ok   the refusal names the real session" || { echo "FAIL refusal text"; cat "$tmp/name.err"; fail=1; }
signed refused   - "a wrong \$MIADI_SESSION_NAME is refused too" "${in_tmux[@]}" FAKE_TMUX=A4-claude MIADI_SESSION_NAME=A2X-codex --
signed A4-claude-fork1 "not in .*registry" "a name the registry does not hold: sent, with a warning" "${in_tmux[@]}" FAKE_TMUX=A4-claude-fork1 --
signed A4-claude - "outside tmux and Codex, a known name is taken as given" X=1 -- --session A4-claude
signed nowhere "not in .*registry" "outside tmux and Codex, an unknown name warns" X=1 -- --session nowhere

# The outbox: the same notice is kept once, and one resend runs at a time.
rm -f "$tmp/.miadi/email-outbox.jsonl"
cat >"$tmp/fake-bin/msmtp" <<'EOF'
#!/usr/bin/env bash
# Slow enough for two resends to meet. $MAIL_DOWN: the server does not answer.
[ -e "$HOME/mail-down" ] && { cat >/dev/null; echo "no route" >&2; exit 75; }
tee "$HOME/last-mail" | grep -E '^(To|Subject):' | paste -sd ' ' >>"$HOME/sent-mails"; sleep 0.5
EOF
export PATH="$tmp/fake-bin:$PATH"
touch "$tmp/mail-down"
expect 1 "mail down: the notice is kept" --type done --project keep-a --summary s
expect 1 "mail down: a second notice is kept" --type done --project keep-b --summary s
rm "$tmp/mail-down"
expect 1 "the same notice, mail back: not sent a second time, it waits already" --type done --project keep-a --summary s
[ "$(wc -l <"$tmp/.miadi/email-outbox.jsonl")" = 2 ] && [ ! -e "$tmp/sent-mails" ] && echo "ok   each notice is kept once" || { echo "FAIL outbox"; cat "$tmp/.miadi/email-outbox.jsonl"; fail=1; }
for _ in 1 2 3; do "$bin" --flush-outbox >/dev/null 2>&1 & done
sleep 0.3; printf '%s\n' '{"type":"done","project":"keep-c","version":null,"summary":"s","links":[],"session":null,"agent":null,"host":"h","at":"x","instruction":null}' >>"$tmp/.miadi/email-outbox.jsonl"
wait
[ "$(grep -c keep-a "$tmp/sent-mails")" = 1 ] && [ "$(grep -c keep-b "$tmp/sent-mails")" = 1 ] && echo "ok   three resends at once: each mail leaves once" || { echo "FAIL double send"; cat "$tmp/sent-mails"; fail=1; }
grep -q keep-c "$tmp/.miadi/email-outbox.jsonl" && [ "$(wc -l <"$tmp/.miadi/email-outbox.jsonl")" = 1 ] && echo "ok   a notice kept during a resend is not lost" || { echo "FAIL notice lost"; cat "$tmp/.miadi/email-outbox.jsonl"; fail=1; }
expect 0 "the next resend empties the outbox" --flush-outbox
# A caller may write with another config, so to another recipient.
echo ASSEMBLY_NOTIFY_TO=other@example.test >"$tmp/other-config"
touch "$tmp/mail-down"
ASSEMBLY_TEAMS_CONFIG="$tmp/other-config" "$bin" --type done --project keep-d --summary s >/dev/null 2>&1
rm "$tmp/mail-down"
"$bin" --flush-outbox >/dev/null 2>&1
grep keep-d "$tmp/sent-mails" | grep -q 'To: other@example.test' && ! grep -q '"config"' "$tmp/last-mail" && echo "ok   a kept notice goes to the recipient it was written for" || { echo "FAIL recipient of a resend"; cat "$tmp/sent-mails"; fail=1; }
[ ! -s "$tmp/.miadi/email-outbox.jsonl" ] && [ "$(grep -c '"project": "keep-' "$tmp/.miadi/email-notify.jsonl")" = 4 ] && ! grep -q '"config"' "$tmp/.miadi/email-notify.jsonl" && echo "ok   the four are in the sent ledger" || { echo "FAIL ledger"; fail=1; }

exit $fail
