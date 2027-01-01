#!/usr/bin/env bash
# route-a-turn: the Stop hook of a routed seat. The engine is replaced by answers files and asgo by a
# stand-in bash, so nothing is sent to Jev and no session starts. Needs smcx (@miadi/stateloom-cli).
set -u
here=$(cd "$(dirname "$0")/.." && pwd)
command -v smcx >/dev/null || { echo "skip route-a-turn: smcx is not on PATH"; exit 0; }
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
rat="$here/bin/route-a-turn"
export HOME="$tmp/home" MIADI_ROUTE_STATE="$tmp/state" MIADI_ROUTE_LEDGER="$tmp/ledger.jsonl"
export ASSEMBLY_TEAMS_FILE="$here/teams/teams.example.json"
mkdir -p "$HOME/.agents/briefs/f" "$tmp/bin"
export ASSEMBLY_TEAMS_CONFIG="$tmp/config"
printf '%s\n' ASSEMBLY_LEAD_NAME=Robin ASSEMBLY_LEAD_ID=robin ASSEMBLY_MESSENGER_NAME=Post > "$ASSEMBLY_TEAMS_CONFIG"
unset TMUX_PANE MIADI_ROUTE_MODE MIADI_BRIEF_DEPTH
fail=0
ok()  { echo "ok   $1"; }
bad() { echo "FAIL $1"; fail=1; }

answers() {  # work_owed single_handoff music
  python3 - "$@" <<'EOF'
import json, sys
w, s, m = map(float, sys.argv[1:4])
n = lambda x: {"type": "noul", "noul": x}
print(json.dumps({"answers": {"work_owed": n(w), "single_handoff": n(s), "person_choice": n(0.1),
  "lane_holds": n(0.1), "waits_on_answer": n(0.1), "brief_named": n(0.95), "reaches_outside": n(0.1),
  "kind": {"type": "choice", "choice": "music", "confidence": m, "probabilities":
           {"music": m, "memory_and_decisions": round(1 - m - 0.02, 2), "archive_search": 0.01, "other": 0.01}}}}))
EOF
}
answers 0.97 0.15 0.82 > "$tmp/two.json"
answers 0.99 0.84 0.97 > "$tmp/one.json"
echo "Ce qui te revient : passe DEMANDE.md à JamAI, et le format du dialogue à la session de diagramme." > "$tmp/turn.txt"
seat=A6-film-test

# The hook: a transcript whose last turn wrote a brief, read by Write.
brief="$HOME/.agents/briefs/f/DEMANDE.md"
echo "# Demande" > "$brief"
python3 - "$tmp/t.jsonl" "$brief" <<'EOF'
import json, sys
p, brief = sys.argv[1:3]
rows = [{"type": "user", "message": {"content": "fais le film"}},
        {"type": "assistant", "message": {"content": [{"type": "tool_use", "name": "Write", "input": {"file_path": brief}}]}},
        {"type": "assistant", "message": {"content": [{"type": "text", "text": "Ce qui te revient : passe DEMANDE.md à JamAI."}]}}]
open(p, "w").write("\n".join(json.dumps(r) for r in rows) + "\n")
EOF
hook() { printf '{"transcript_path": "%s", "stop_hook_active": %s}' "$tmp/t.jsonl" "$1"; }

# A seat that is not routed (no tmux pane, so no team): silent.
out=$(hook false | MIADI_ROUTE_ANSWERS="$tmp/two.json" "$rat" hook)
[ -z "$out" ] && ok "a seat outside MIADI_ROUTE_TEAMS is left alone" || bad "unrouted seat: $out"

# The rest runs as the A6 seat: a stand-in tmux answers the pane's session name.
printf '#!/bin/sh\n[ "$1" = display-message ] && echo %s\nexit 0\n' "$seat" > "$tmp/bin/tmux"
chmod +x "$tmp/bin/tmux"
export PATH="$tmp/bin:$PATH" TMUX_PANE=%0

out=$(hook false | MIADI_ROUTE_ANSWERS="$tmp/two.json" "$rat" hook)
echo "$out" | grep -q '"decision": "block"' && ok "two works handed on: the seat is sent back to write relay blocks" || bad "two works: $out"
out=$(hook true | MIADI_ROUTE_ANSWERS="$tmp/two.json" "$rat" hook)
[ -z "$out" ] && ok "never blocks twice (stop_hook_active)" || bad "blocked twice: $out"
out=$(hook false | MIADI_ROUTE_ANSWERS="$tmp/one.json" "$rat" hook)
echo "$out" | grep -q "a new A1 session for $brief is proposed (no standing rule" && ok "one brief, no rule: proposed, nothing started" || bad "one brief: $out"
touch "$HOME/.miadi/route-a-turn.off" 2>/dev/null || { mkdir -p "$HOME/.miadi"; touch "$HOME/.miadi/route-a-turn.off"; }
out=$(hook false | MIADI_ROUTE_ANSWERS="$tmp/two.json" "$rat" hook)
[ -z "$out" ] && ok "the off switch stops everything" || bad "off switch: $out"
rm "$HOME/.miadi/route-a-turn.off"

# Relay blocks: the author's declared route, no engine.
printf -- '---\nrelay: 1\nfrom: %s\nnext:\n  - team: A4\n    say: "Le dialogue."\n---\n# x\n' $seat > "$tmp/a4.md"
printf -- '---\nrelay: 1\nfrom: %s\nnext:\n  - team: A1\nwait: "Robin, Q1"\n---\n# x\n' $seat > "$tmp/wait.md"
out=$("$rat" run --turn "$tmp/turn.txt" --seat $seat --brief "$tmp/wait.md")
echo "$out" | grep -q "waits: Robin, Q1" && ok "wait: holds" || bad "wait: $out"
out=$("$rat" run --turn "$tmp/turn.txt" --seat $seat --brief "$tmp/a4.md")
echo "$out" | grep -q "A4 session for a4.md is proposed" && ok "relay block without a rule: proposed" || bad "relay block: $out"

python3 - "$ASSEMBLY_TEAMS_FILE" "$tmp/rule.json" <<'EOF'
import json, sys
d = json.load(open(sys.argv[1])); d["relay"] = {"by": "robin", "may_launch": {"A6": ["A4"]}, "words": "TEST", "date": "2026-12-14"}
json.dump(d, open(sys.argv[2], "w"))
EOF
# The same rule in the table of someone who is not this host's lead starts nothing here.
sed 's/"by": "robin"/"by": "someone-else"/' "$tmp/rule.json" > "$tmp/other.json"
out=$(ASSEMBLY_TEAMS_FILE="$tmp/other.json" MIADI_ROUTE_MODE=launch "$rat" run --turn "$tmp/turn.txt" --seat $seat --brief "$tmp/a4.md")
echo "$out" | grep -q "A4 session for a4.md is proposed" && ok "another person's standing rule starts nothing: proposed" || bad "another lead's rule: $out"
printf '#!/bin/sh\necho "$@" >> %s/launches\nexit 0\n' "$tmp" > "$tmp/bin/bash"
chmod +x "$tmp/bin/bash"
out=$(ASSEMBLY_TEAMS_FILE="$tmp/rule.json" MIADI_ROUTE_MODE=launch "$rat" run --turn "$tmp/turn.txt" --seat $seat --brief "$tmp/a4.md")
grep -q "asgo A4 a4-" "$tmp/launches" && echo "$out" | grep -q "A4 started" && ok "rule A6 to A4, mode launch: asgo A4 with the brief" || bad "launch: $out"
out=$(ASSEMBLY_TEAMS_FILE="$tmp/rule.json" MIADI_ROUTE_MODE=launch "$rat" run --turn "$tmp/turn.txt" --seat $seat --brief "$tmp/a4.md")
[ "$(grep -c "^-ic asgo" "$tmp/launches")" -eq 1 ] && ok "one start per brief and team" || bad "started twice"
out=$(ASSEMBLY_TEAMS_FILE="$tmp/rule.json" MIADI_ROUTE_MODE=launch MIADI_BRIEF_DEPTH=2 "$rat" run --turn "$tmp/turn.txt" --seat $seat --brief "$tmp/wait.md" --brief "$tmp/a4.md")
[ "$(grep -c "^-ic asgo" "$tmp/launches")" -eq 1 ] && ok "depth 2: nothing more starts" || bad "started at depth 2"

# A question left with the lead: the open-question model says who settles it. Stand-in email-notify.
oq="${MIADI_ORCHESTRATION_KIT_ROOT:-$here/..}/claude/mia-episode-companion/decisions/open-question.dmdf.json"
if [ -r "$oq" ]; then
  export MIADI_OPEN_QUESTION_DOC="$oq" MIADI_OPEN_QUESTION_LEDGER="$tmp/oq.jsonl"
  printf '#!/bin/sh\necho "$@" >> %s/alerts\nexit 0\n' "$tmp" > "$tmp/bin/email-notify"; chmod +x "$tmp/bin/email-notify"
  python3 - "$tmp" <<'PY'
import json, sys
t = sys.argv[1]
n = lambda x: {"type": "noul", "noul": x}
ask = {"answers": {"work_owed": n(0.1), "single_handoff": n(0.5), "person_choice": n(0.9), "lane_holds": n(0.1),
       "waits_on_answer": n(0.1), "brief_named": n(0.1), "reaches_outside": n(0.1),
       "kind": {"type": "choice", "choice": "other", "confidence": 0.9, "probabilities": {"music": 0.05, "memory_and_decisions": 0.03, "archive_search": 0.02, "other": 0.9}}}}
json.dump(ask, open(f"{t}/ask.json", "w"))
json.dump({"answers": {"record_answers": n(0.1), "blocks_now": n(0.5), "owner_kind": n(0.2), "undoable": n(0.96), "builder_detail": n(0.88), "evidence": n(0.4)}}, open(f"{t}/oq-agent.json", "w"))
json.dump({"answers": {"record_answers": n(0.1), "blocks_now": n(0.8), "owner_kind": n(0.9), "undoable": n(0.3), "builder_detail": n(0.1), "evidence": n(0.4)}}, open(f"{t}/oq-person.json", "w"))
PY
  out=$(hook false | MIADI_ROUTE_ANSWERS="$tmp/ask.json" MIADI_OPEN_QUESTION_ANSWERS="$tmp/oq-agent.json" "$rat" hook)
  echo "$out" | grep -q '"decision": "block".*yours to settle' && ok "a question the seat may settle: it decides (director's cut)" || bad "settle: $out"
  out=$(hook false | MIADI_ROUTE_ANSWERS="$tmp/ask.json" MIADI_OPEN_QUESTION_ANSWERS="$tmp/oq-person.json" "$rat" hook)
  echo "$out" | grep -q "is Robin's.*Post is told" && grep -q -- "--type alert" "$tmp/alerts" && ok "a question for the lead: desk card and an alert to the messenger" || bad "person: $out"
  [ "$(grep -o "<article" "$MIADI_ROUTE_STATE/desk/index.html" | wc -l)" -eq 2 ] && ok "the desk lists both questions" || bad "desk"
else
  echo "skip question path: no open-question model at $oq"
fi

[ -s "$MIADI_ROUTE_STATE/errors.log" ] && { bad "errors logged"; cat "$MIADI_ROUTE_STATE/errors.log"; }
exit $fail
