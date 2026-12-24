#!/usr/bin/env bash
# asgo-trace reads a fake home: nothing on the host is read or written.
set -u
here=$(cd "$(dirname "$0")/../bin" && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export HOME="$tmp/home"
mkdir -p "$HOME/.miadi/primers" "$HOME/.claude/projects/p" "$HOME/.agents/briefs/A4-t1" "$HOME/team/A4-t1"
fail=0
ok()  { echo "ok   $1"; }
bad() { echo "FAIL $1"; fail=1; }
j()   { python3 -I -c "import json,sys; t=json.load(sys.stdin); print($1)"; }

cat > "$HOME/.miadi/session-registry.jsonl" <<EOF
{"session": "A4-t1", "team": "A4", "agent": "nyro", "cwd": "$HOME/team", "host": "h", "started_at": "2026-12-12T21:00:00-05:00", "launched_by": "u", "remote_name": "", "source": "asgo", "tool": "claude", "claude_session_id": "11111111-2222-3333-4444-555555555555"}
{"session": "A4X-t2", "team": "A4", "agent": "codex", "cwd": "$HOME/team", "host": "h", "remote_name": "A4X-t2", "source": "asco", "tool": "codex", "thread_id": "th-9"}
EOF
printf '%s\n' '# Mission' '' '## Origin prompt' '' '```text' 'Fais ça, euh, avec Nairobi.' '```' '' 'Reading note: Nairobi is Nyro.' '' '## What to do' 'x' \
  > "$HOME/.miadi/primers/A4-t1-20261213020000.md"
echo "2026-12-13T02:00:05Z sent after the agent started" > "$HOME/.miadi/primers/A4-t1-20261213020000.md.sent"
printf '%s\n' '{"type":"system","subtype":"bridge_status","url":"https://claude.ai/code/session_X","timestamp":"2026-12-13T02:00:03Z"}' \
  > "$HOME/.claude/projects/p/11111111-2222-3333-4444-555555555555.jsonl"
: > "$HOME/.agents/briefs/A4-t1/RAPPORT.md"

out=$("$here/asgo-trace" A4-t1)
[ "$(echo "$out" | j "t['origin_prompt']['text']")" = "Fais ça, euh, avec Nairobi." ] && ok "fenced origin prompt read verbatim, filler words kept" || bad "fenced origin"
[ "$(echo "$out" | j "t['origin_prompt']['reading_notes']")" = "Reading note: Nairobi is Nyro." ] && ok "reading notes kept apart from the words" || bad "reading notes"
[ "$(echo "$out" | j "t['handles']['remote_url']")" = "https://claude.ai/code/session_X" ] && ok "Remote Control link from bridge_status" || bad "remote url"
[ "$(echo "$out" | j "t['handles']['remote_name']")" = "A4-t1" ] && ok "empty registered remote_name read as the session name" || bad "remote name"
[ "$(echo "$out" | j "t['folders'][0]['files']")" = "['RAPPORT.md']" ] && ok "briefs folder found with its report" || bad "folders"
[ "$(echo "$out" | j "len(t['folders'])")" = 2 ] && ok "team folder of the same name listed too" || bad "team folder"
[ "$(echo "$out" | j "t['first_message']['sent'][:20]")" = "2026-12-13T02:00:05Z" ] && ok "sent marker read" || bad "sent marker"
[ "$("$here/asgo-trace" A4-t1 --no-text | j "'text' in t['origin_prompt']")" = False ] && ok "--no-text leaves the words out, keeps the hash" || bad "--no-text"

printf '%s\n' '## Gérico'"'"'s origin prompt (quoted verbatim)' '' '"Okay, so let'"'"'s test."' '' 'Note: x' '' '## Next' \
  > "$HOME/.miadi/primers/A4-t1-20261213020000.md"
[ "$("$here/asgo-trace" A4-t1 | j "t['origin_prompt']['text']")" = "Okay, so let's test." ] && ok "quoted paragraph form: quotes dropped" || bad "paragraph form"
printf '%s\n' '## Origin prompt' '> line one' '> line two' '' 'note' > "$HOME/.miadi/primers/A4-t1-20261213020000.md"
[ "$("$here/asgo-trace" A4-t1 | j "repr(t['origin_prompt']['text'])")" = "'line one\\nline two'" ] && ok "blockquote form" || bad "blockquote form"
printf '%s\n' 'Mission de Gérico : paraphrase.' > "$HOME/.miadi/primers/A4-t1-20261213020000.md"
[ "$("$here/asgo-trace" A4-t1 | j "t['origin_prompt']['present']")" = False ] && ok "a paraphrase is not an origin prompt" || bad "absent origin"

[ "$("$here/asgo-trace" A4X-t2 | j "t['handles']['codex_thread_id']")" = th-9 ] && ok "Codex thread id as handle" || bad "codex handle"
"$here/asgo-trace" nobody >/dev/null 2>&1; [ $? -eq 1 ] && ok "unknown session: exit 1" || bad "unknown exit"
"$here/asgo-trace" >/dev/null 2>&1; [ $? -eq 2 ] && ok "no argument: exit 2" || bad "usage exit"
exit $fail
