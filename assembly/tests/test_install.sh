#!/usr/bin/env bash
# assembly-install puts the checkout in force in a home of its own, twice the
# same. The personal team table and words are seeded from the repo examples
# when missing and never overwritten.
set -u
here=$(cd "$(dirname "$0")/.." && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export HOME="$tmp/home" HERMES_HOME="$tmp/home/.hermes" ASSEMBLY_TEAMS_CONFIG="$tmp/config"
unset ASSEMBLY_TEAMS_TABLE
mkdir -p "$HOME/.local/bin" "$HOME/.config/assembly"
printf '%s\n' ASSEMBLY_LEAD_NAME=Lead ASSEMBLY_LEAD_ID=lead ASSEMBLY_OWNER_NAME=Owner \
ASSEMBLY_EMOTION_RENDER_TOKEN=tok ASSEMBLY_STUDIO_ROOT="$tmp/studio" > "$ASSEMBLY_TEAMS_CONFIG"
echo old > "$HOME/.local/bin/asgo-watch"           # a stale copy, as on eury before
fail=0
ok()  { echo "ok   $1"; }
bad() { echo "FAIL $1"; fail=1; }

"$here/bin/assembly-install" --dry-run > "$tmp/dry" 2>&1
[ ! -e "$HOME/.config/assembly/teams.json" ] && [ ! -e "$HOME/.config/assembly/README.md" ] \
  && [ "$(cat "$HOME/.local/bin/asgo-watch")" = old ] \
  && ok "--dry-run changes nothing" || bad "--dry-run changed a file"

"$here/bin/assembly-install" > "$tmp/run" 2>&1
[ -f "$HOME/.config/assembly/teams.json" ] && ! grep -q '"~' "$HOME/.config/assembly/teams.json" \
  && [ "$("$here/bin/asgo-teams" home A2)" = "$HOME/assembly/forest" ] \
  && ok "the personal table is seeded from the example, folders in full" || bad "table seed"
grep -q '^## A2 · ' "$HOME/.config/assembly/README.md" \
  && ok "the personal words are seeded from the example" || bad "words seed"
[ "$(readlink -f "$HOME/.local/bin/asgo-watch")" = "$here/bin/asgo-watch" ] && ok "asgo-watch links the checkout" || bad "asgo-watch link"
ls "$HOME/.local/bin/"asgo-watch.bak-* >/dev/null 2>&1 && ok "the stale copy is kept" || bad "copy backup"
for c in asgo-notify asgo-studio asco-launch email-notify sugi-notify assembly-manifest assembly-launch asgo-hermes-mcp; do
  [ -L "$HOME/.local/bin/$c" ] || bad "$c not linked"
done
ok "every command is linked"
[ -f "$HERMES_HOME/skills/assembly/assembly-hermes-seat/SKILL.md" ] && ok "the Hermes seat skill is in reach" || bad "seat skill"
for s in assembly-hermes-seat email-notify; do
  copy="$HERMES_HOME/skills/assembly/$s"
  [ ! -L "$copy" ] && diff -rq "$here/skills/$s" "$copy" >/dev/null && ok "Hermes has its own copy of $s" || bad "Hermes copy of $s"
done

# A personal edit is the person's own: the next install keeps it.
python3 - "$HOME/.config/assembly/teams.json" "$HOME/my-salix" <<'PY'
import json, sys
path, folder = sys.argv[1], sys.argv[2]
doc = json.load(open(path))
for t in doc["teams"]:
    if t["id"] == "A2":
        t["folders"] = [folder]
open(path, "w").write(json.dumps(doc, indent=1, ensure_ascii=False) + "\n")
PY
echo "a stale line" >> "$HERMES_HOME/skills/assembly/email-notify/SKILL.md"
"$here/bin/assembly-install" > "$tmp/stale" 2>&1
diff -rq "$here/skills/email-notify" "$HERMES_HOME/skills/assembly/email-notify" >/dev/null \
  && grep -q "a stale line" "$HOME/.local/state/assembly-teams/replaced/email-notify."*/SKILL.md \
  && ok "a changed copy is replaced, and kept outside the skills tree" || bad "stale skill copy"
echo "my own words" >> "$HOME/.config/assembly/README.md"
"$here/bin/assembly-install" > "$tmp/again" 2>&1
[ "$("$here/bin/asgo-teams" home A2)" = "$HOME/my-salix" ] \
  && grep -q '^my own words$' "$HOME/.config/assembly/README.md" \
  && ok "a personal table and words are never overwritten" || bad "personal files overwritten"
grep -q "would\|-> " "$tmp/again" && bad "a second run changed something" || ok "a second run changes nothing"

# Words behind a link into the repo become a personal copy.
rm "$HOME/.config/assembly/README.md"
ln -s "$here/teams/README.example.md" "$HOME/.config/assembly/README.md"
"$here/bin/assembly-install" > "$tmp/link" 2>&1
[ -f "$HOME/.config/assembly/README.md" ] && [ ! -L "$HOME/.config/assembly/README.md" ] \
  && grep -q '^## A2 · ' "$HOME/.config/assembly/README.md" \
  && ok "linked words become a personal copy" || bad "linked words"
# The npm package offers it as a command (F2): a link to a JavaScript entry, as npm
# makes one, in a home that never had ASGO. asgo names it, and it names the config.
export HOME="$tmp/new"; export HERMES_HOME="$HOME/.hermes"; unset ASSEMBLY_TEAMS_CONFIG
mkdir -p "$HOME" "$tmp/npm-bin"
entry=$(python3 -c 'import json, sys; print(json.load(open(sys.argv[1]))["bin"]["assembly-install"])' "$here/package.json")
ln -s "$here/$entry" "$tmp/npm-bin/assembly-install"
"$here/bin/asgo-teams" ids 2>&1 | grep -q "run assembly-install .*$here/bin/assembly-install" \
  && ok "with no table, the message names the command and its path" || bad "message without the command"
"$tmp/npm-bin/assembly-install" > "$tmp/new.out" 2>&1; rc=$?
[ $rc = 0 ] && [ "$("$here/bin/asgo-teams" home A2)" = "$HOME/assembly/forest" ] \
  && ok "the package's assembly-install seeds a new home" || { bad "package command (exit $rc)"; cat "$tmp/new.out"; }
grep -q "cp $here/config.example $HOME/.config/assembly/config" "$tmp/new.out" && [ ! -e "$HOME/.config/assembly/config" ] \
  && ok "a missing config: says where the template is, writes none" || { bad "config hint"; cat "$tmp/new.out"; }
"$tmp/npm-bin/assembly-install" --nope >/dev/null 2>&1; [ $? = 2 ] && ok "the command keeps the exit code" || bad "exit code lost"
exit "$fail"
