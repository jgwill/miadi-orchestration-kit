#!/usr/bin/env bash
# asgo and asgox build their command from the table, and --dry-run rings no bell.
# mct, asco-launch and asgo-notify are stand-ins: nothing starts, nothing is mailed.
set -u
here=$(cd "$(dirname "$0")/.." && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export ASSEMBLY_TEAMS_HOME="$here" ASCO_LAUNCH=asco-launch ASSEMBLY_TEAMS_TABLE="$here/teams/teams.example.json"
# A home of its own: asgo installs the team agent into ~/.claude/agents/.
export HOME="$tmp/home" ASSEMBLY_TEAMS_CONFIG="$tmp/config"
mkdir -p "$HOME"
printf '%s\n' ASSEMBLY_LEAD_NAME=Lead ASSEMBLY_LEAD_ID=lead ASSEMBLY_OWNER_NAME=Owner \
  ASSEMBLY_EMOTION_RENDER_TOKEN=test-token ASSEMBLY_STUDIO_ROOT=/studio > "$ASSEMBLY_TEAMS_CONFIG"
# The seats' folders exist, as after a first launch: test_portable.sh covers the one that is missing.
"$here/bin/asgo-teams" ids | while read -r id; do "$here/bin/asgo-teams" folders "$id"; done | xargs -d '\n' mkdir -p
calls="$tmp/calls" bells="$tmp/bells"
mct()         { printf 'mct %s\n' "$*" >> "$calls"; printf '%s\n' "${MIADI_DRAFT_SESSION_ID:-}" > "$tmp/sid"; }
asco-launch() { printf 'asco-launch %s\n' "$*" >> "$calls"; printf '{"threadId": "t-1"}'; }
asgo-notify() { printf 'bell %s\n' "$*" >> "$bells"; }
# asgo-studio is a program, not a shell function: it finds mct on PATH. Without a
# stand-in there, asgo A7 opened the studio's four seats as real tmux sessions, and
# asgo-watch rang their bells (A4, 2026-12-28 14:03).
seats="$tmp/seats"; mkdir -p "$tmp/bin"
printf '#!/bin/sh\nprintf "mct %%s %%s %%s\\n" "$1" "$2" "$3" >> "%s"\n' "$seats" > "$tmp/bin/mct"
chmod +x "$tmp/bin/mct"; export PATH="$tmp/bin:$PATH"
source "$here/shell/asgo.sh"
teams="$here/bin/asgo-teams"
fail=0
ok()  { echo "ok   $1"; }
bad() { echo "FAIL $1"; fail=1; }
settle() { python3 -c 'import time; time.sleep(0.4)'; }

for id in $("$teams" ids); do
  : > "$calls"; : > "$bells"
  asgo "$id" "s-$id" "prime" >/dev/null 2>&1; settle
  # A team may carry launch options from the table (A7: --effort medium,
  # from asgo-studio options-lancement); the relayeur of a studio team is
  # still opened as a plain Claude session, its seats beside it.
  extra=$("$here/bin/asgo-studio" options-lancement "$id" 2>/dev/null)
  want="mct new --remote -d --launch claude --agent $("$teams" agent "$id")${extra:+ $extra} --cwd $("$teams" home "$id") $id $id-s-$id prime"
  [ "$(cat "$calls")" = "$want" ] && ok "asgo $id: $want" || { bad "asgo $id"; cat "$calls"; }
  grep -q -- "--session $id-s-$id --team $id" "$bells" && ok "asgo $id rings the bell" || bad "asgo $id: no bell"
  [ -f "$HOME/.claude/agents/$("$teams" agent "$id").md" ] && ok "asgo $id installed its agent" || bad "asgo $id: agent not installed"
done

# A team with a studio opens one seat per responsibility, through the stand-in only.
for id in $("$teams" ids); do
  "$here/bin/asgo-studio" a-un-studio "$id" || continue
  n=$("$here/bin/asgo-studio" roles "$id" | wc -l)
  got=$(grep -c "^mct new $id $id-s-$id-" "$seats" 2>/dev/null)
  [ "$got" = "$n" ] && ok "asgo $id opens its $n seats through the mct stand-in" || bad "asgo $id: $got seats of $n"
done

: > "$calls"; : > "$bells"
asgo A2 s-dry --dry-run >/dev/null 2>&1; settle
grep -q -- '--dry-run' "$calls" && [ ! -s "$bells" ] && ok "asgo --dry-run: plan asked, no bell" || bad "asgo --dry-run rang the bell"

# --dry-run leaves the installed agent as it is: missing, or from an older template
live="$HOME/.claude/agents/salix.md" mark="$HOME/.local/state/assembly-teams/agents/salix.sha256"
cp "$live" "$tmp/live"; cp "$mark" "$tmp/mark"; rm "$live" "$mark"
asgo A2 s-dry --dry-run >/dev/null 2>"$tmp/err"; rc=$?
[ $rc = 0 ] && [ ! -e "$live" ] && [ ! -e "$mark" ] && grep -q "would write $live" "$tmp/err" \
  && ok "asgo --dry-run: no agent written, and says it would be" || bad "asgo --dry-run wrote the agent (exit $rc)"
echo older > "$live"; printf older'\n' | sha256sum | cut -d' ' -f1 > "$mark"; cp "$mark" "$tmp/oldmark"
asgo A2 s-dry --dry-run >/dev/null 2>&1
[ "$(cat "$live")" = older ] && cmp -s "$mark" "$tmp/oldmark" && ok "asgo --dry-run: an older agent stays" || bad "asgo --dry-run replaced the agent"
echo "hand edit" >> "$live"; asgo A2 s-dry --dry-run >/dev/null 2>&1
[ $? = 3 ] && ok "asgo --dry-run: a hand edit stops the plan too (exit 3)" || bad "asgo --dry-run ignored a hand edit"
cp "$tmp/live" "$live"; cp "$tmp/mark" "$mark"

asgo NOPE x >/dev/null 2>&1; [ $? = 2 ] && ok "asgo unknown team: exit 2" || bad "asgo unknown team"

# the old name: asco still opens the same thread, and says asgox on stderr
: > "$calls"; : > "$bells"
out=$(asco A1 old-name "hello" 2>"$tmp/err"); rc=$?; settle
[ $rc = 0 ] && grep -q -- "--title A1X-old-name --cwd $("$teams" home A1) --instructions-file " "$calls" \
  && printf '%s' "$out" | grep -q "^threadId: t-1$" && ok "asco still opens the thread asgox would" || { bad "asco, the old name"; cat "$calls"; }
[ "$(cat "$tmp/err")" = "asco s'appelle maintenant asgox : je le lance." ] && ok "asco reminds the new name in one line" || { bad "asco reminder"; cat "$tmp/err"; }
asco A9 x >/dev/null 2>&1; [ $? = 2 ] && ok "asco keeps the exit code of asgox" || bad "asco exit code"
for c in asgo asgox asgoh asdraft asxdraft; do $c --help 2>&1; done > "$tmp/help"
grep -q asgox "$tmp/help" && grep -q asgoh "$tmp/help" && ! grep -qwE "asco|ashe" "$tmp/help" \
  && ok "every help shows asgo, asgox and asgoh, and no old name" || { bad "family help"; grep -nwE "asco|ashe" "$tmp/help"; }

# names: the team in front once
: > "$calls"; asgo A1 A1-studio >/dev/null 2>&1; asgo A1 a1-lower >/dev/null 2>&1; settle
grep -q -- " A1 A1-studio$" "$calls" && grep -q -- " A1 a1-lower$" "$calls" && ! grep -q "A1-A1-" "$calls" && ok "asgo keeps a name that already starts with A1-" || { bad "asgo names"; cat "$calls"; }
: > "$calls"; asgox A1 A1-studio >/dev/null 2>&1; asgox A1 A1X-studio2 >/dev/null 2>&1; settle
grep -q -- "--title A1X-studio --" "$calls" && grep -q -- "--title A1X-studio2 --" "$calls" && ok "asgox puts A1X- once: A1-studio and A1X-studio2 give A1X-…" || { bad "asgox names"; cat "$calls"; }
asgox A1 A1- >/dev/null 2>&1; [ $? = 2 ] && ok "asgox A1 A1-: no name left, exit 2" || bad "asgox empty name"

: > "$calls"
echo "hand edit" >> "$HOME/.claude/agents/salix.md"
asgo A2 s-edit >/dev/null 2>&1; rc=$?
[ $rc = 3 ] && [ ! -s "$calls" ] && ok "asgo stops (exit 3) when the agent copy was edited by hand" || { bad "hand edit: exit $rc"; cat "$calls"; }

: > "$calls"; : > "$bells"
asgox A3 short "hello" >/dev/null 2>&1; settle
grep -q -- "--title A3X-short --cwd $("$teams" home A3) --instructions-file " "$calls" && ok "asgox A3: title, folder and persona from the table" || { bad "asgox"; cat "$calls"; }
grep -q -- "--sandbox read-only --prompt hello" "$calls" && ok "asgox A3: read-only sandbox from the table" || { bad "asgox A3 sandbox"; cat "$calls"; }
: > "$calls"
asgox A1 short1 >/dev/null 2>&1; settle
grep -q -- "--instructions-file " "$calls" && ! grep -q -- "--sandbox" "$calls" && ok "asgox A1: persona, no sandbox override" || { bad "asgox A1"; cat "$calls"; }
grep -q -- "--source asgox --tool codex --thread-id t-1" "$bells" && ok "asgox rings the bell with the thread id" || bad "asgox: no bell"
grep -q -- "^mct new A1 A1X-short1 --cwd $("$teams" home A1) --launch codex resume t-1 --no-name -d$" "$calls" && ok "asgox opens tmux session A1X-short1 on A1 with codex resume of the thread" || { bad "asgox tmux"; cat "$calls"; }
: > "$calls"
asgox A5 talk "hello" -a >/dev/null 2>&1; settle
grep -q -- "--prompt hello" "$calls" && grep -q -- "^mct new A5 A5X-talk .* --no-name -d -a$" "$calls" && ok "asgox -a: prompt kept, session entered" || { bad "asgox -a"; cat "$calls"; }

# M8: asgo chooses the Claude session id, mct gets it, the bell records it
: > "$calls"; : > "$bells"
asgo A4 s-sid >/dev/null 2>&1; settle
sid=$(cat "$tmp/sid")
[[ $sid =~ ^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$ ]] && ok "asgo gives mct a new session id" || bad "no session id: $sid"
grep -q -- "--claude-session-id $sid" "$bells" && ok "the bell gets the same id" || bad "bell without the id"
: > "$bells"
MIADI_DRAFT_SESSION_ID=11111111-2222-3333-4444-555555555555 asgo A4 s-draft >/dev/null 2>&1; settle
[ "$(cat "$tmp/sid")" = 11111111-2222-3333-4444-555555555555 ] && ok "a draft's session id is kept" || bad "draft id not kept"
mkdir -p "$HOME/.claude/projects/p" && : > "$HOME/.claude/projects/p/11111111-2222-3333-4444-555555555555.jsonl"
MIADI_DRAFT_SESSION_ID=11111111-2222-3333-4444-555555555555 asgo A4 s-used >/dev/null 2>&1; settle
[ "$(cat "$tmp/sid")" != 11111111-2222-3333-4444-555555555555 ] && ok "a session id already used is replaced" || bad "used id reused"

# the real bell records the id (registry only: nothing is mailed)
"$here/bin/asgo-notify" --session s-reg --team A4 --agent nyro --cwd "$HOME" --source test --claude-session-id "$sid" --registry-only
grep -q "\"claude_session_id\": \"$sid\"" "$HOME/.miadi/session-registry.jsonl" && ok "asgo-notify writes claude_session_id in the registry" || bad "registry without claude_session_id"
grep -q '"remote_name": "s-reg"' "$HOME/.miadi/session-registry.jsonl" && ok "asgo-notify keeps remote_name as the session name for a Claude seat" || bad "remote_name lost for a Claude seat"

# asdraft and asxdraft, with a stand-in tmux: nothing is created
tmuxlog="$tmp/tmux"
tmux() { printf 'tmux %s\n' "$*" >> "$tmuxlog"; case "$1" in has-session) return 1 ;; capture-pane) printf '$ \n' ;; esac; return 0; }
unset TMUX
: > "$tmuxlog"; asdraft -d >/dev/null; python3 -c 'import time; time.sleep(0.8)'
grep -q -- "new-session -d -s asdraft-[0-9]\{10\} -e MIADI_DRAFT_SESSION_ID=" "$tmuxlog" && ok "asdraft: session asdraft-<minute> with its session id" || { bad "asdraft session"; cat "$tmuxlog"; }
grep -q -- "send-keys -t =asdraft-[0-9]\{10\}: -l asgo A-[0-9]\{10\}" "$tmuxlog" && grep -q -- "-N 11 Left" "$tmuxlog" && ok "asdraft: types 'asgo A' and puts the cursor before -<minute>" || { bad "asdraft typing"; cat "$tmuxlog"; }
! grep -q -- "attach\|switch-client" "$tmuxlog" && ok "asdraft -d stays here" || bad "asdraft -d attached"
: > "$tmuxlog"; asxdraft -d >/dev/null; python3 -c 'import time; time.sleep(0.8)'
grep -q -- "new-session -d -s asxdraft-[0-9]\{10\}$" "$tmuxlog" && grep -q -- "-l asgox A-[0-9]\{10\}" "$tmuxlog" && ok "asxdraft: session asxdraft-<minute>, 'asgox A' typed, no Claude id" || { bad "asxdraft"; cat "$tmuxlog"; }
: > "$tmuxlog"; asdraft A1 -d >/dev/null; python3 -c 'import time; time.sleep(0.8)'
grep -q -- "new-session -d -s asdraft-A1-[0-9]\{10\} -e MIADI_DRAFT_SESSION_ID=" "$tmuxlog" && grep -q -- "-l asgo A1 -[0-9]\{10\}" "$tmuxlog" && ok "asdraft A1: session asdraft-A1-<minute>, 'asgo A1 ' typed" || { bad "asdraft A1"; cat "$tmuxlog"; }
: > "$tmuxlog"; asxdraft -d A3 >/dev/null; python3 -c 'import time; time.sleep(0.8)'
grep -q -- "-l asgox A3 -[0-9]\{10\}" "$tmuxlog" && ok "asxdraft A3: 'asgox A3 ' typed" || { bad "asxdraft A3"; cat "$tmuxlog"; }
asdraft A9 -d >/dev/null 2>&1; [ $? = 2 ] && ok "asdraft unknown team: exit 2" || bad "asdraft A9"
unset -f tmux

help=$(asgo --help)
for id in $("$teams" ids); do printf '%s' "$help" | grep -q "^  $id  " || bad "help lacks $id"; done
printf '%s' "$help" | grep -q "LES ÉQUIPES" && ok "asgo help lists every team" || bad "asgo help"
# asgox --dry-run (2026-12-29): the thread's request is shown, nothing is opened. It used to
# become the thread's first message.
: > "$calls"; : > "$bells"
asgox A1 plan-only --dry-run >/dev/null 2>&1; rc=$?; settle
[ $rc = 0 ] && grep -q -- "--title A1X-plan-only .*--dry-run$" "$calls" && ! grep -q "^mct\|--prompt" "$calls" && [ ! -s "$bells" ] \
  && ok "asgox --dry-run: a plan, no tmux session, no bell" || { bad "asgox --dry-run (exit $rc)"; cat "$calls" "$bells"; }

exit $fail
