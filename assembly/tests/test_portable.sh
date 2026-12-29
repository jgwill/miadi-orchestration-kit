#!/usr/bin/env bash
# A person who has nothing of ours: an empty home, a PATH with the system and nothing else.
# assembly-install, then the seven seats, for real: the pinned mct, a tmux server of its own, and a
# stand-in for claude that only listens. No voice server, no film folder, no device, no email.
# Nothing on the host is read or changed.
set -u
here=$(cd "$(dirname "$0")/.." && pwd)
tmp=$(cd "$(mktemp -d)" && pwd -P)
node=$(command -v node || true)
fail=0
ok()   { echo "ok   $1"; }
bad()  { echo "FAIL $1"; fail=1; }
note() { echo "note $1"; }
[ -x "$here/node_modules/.bin/mct" ] && [ -n "$node" ] && command -v tmux >/dev/null \
  || { note "needs tmux, node and node_modules/.bin/mct (npm ci): skipped"; exit 0; }

home="$tmp/first"; mkdir -p "$home" "$tmp/bin" "$tmp/tmux" "$tmp/sys"
# The system's own programs, without ours or an agent's that this host may have in /usr/bin.
find /usr/bin /bin/ -maxdepth 1 \( -type f -o -type l \) ! -name 'jamai*' ! -name 'asgo*' ! -name 'assembly-*' ! -name 'miadi*' \
  ! -name 'tilia*' ! -name tide ! -name mct ! -name claude ! -name codex ! -name gemini ! -name agy ! -name hermes ! -name email-notify \
  -print0 | xargs -0 ln -sf -t "$tmp/sys"
ln -s "$node" "$tmp/bin/node"
# The stand-in: writes down how it was started, then shows what is typed to it.
cat > "$tmp/bin/claude" <<'S'
#!/usr/bin/env python3
import os, sys
with open(os.environ["HEARD"] + "/" + sys.argv[sys.argv.index("--agent") + 1] + "." + str(os.getpid()), "w") as fh:
    fh.write(os.getcwd() + "\n" + "\n".join(sys.argv[1:]) + "\n")
    fh.flush()
    for line in sys.stdin:
        fh.write("typed: " + line); fh.flush()
S
chmod +x "$tmp/bin/claude"; mkdir "$tmp/heard"
base=(env -i HOME="$home" PATH="$tmp/bin:$tmp/sys" TERM=xterm LANG=C.UTF-8 SHELL=/bin/bash USER=ada MIADI_SESSION_DIR="$tmp/none" TMUX_TMPDIR="$tmp/tmux" HEARD="$tmp/heard")
clean() { "${base[@]}" PATH="$home/.local/bin:$tmp/bin:$tmp/sys" "$@"; }
# At the end this test closes the sessions it opened, by their names, on the tmux socket in its own
# folder, and nothing else: it never stops a tmux server, and closes nothing if the socket is not its own.
close_ours() {
  local socket name
  socket=$(clean tmux display-message -p '#{socket_path}' 2>/dev/null) || return 0
  case "$socket" in "$tmp"/*) ;; *) echo "FAIL the tmux socket is not this test's: $socket" >&2; return 1 ;; esac
  for name in $(sessions | grep -E '^A[1-7]-first(-|$)'); do clean tmux kill-session -t "=$name"; done
}
trap 'close_ours; rm -rf "$tmp"' EXIT
own="$home/.config/assembly"
state() { (cd "$home" && find . \( -type f -exec sha256sum {} + -o -type l -printf '%p -> %l\n' -o -type d -print \) | sort); }
sessions() { clean tmux list-sessions -F '#S' 2>/dev/null | sort; }
wait_for() { local n; for n in $(seq 200); do eval "$1" && return 0; sleep 0.1; done; return 1; }

# 1. A dry run, then the installation without a question.
state > "$tmp/before"
clean "$here/bin/assembly-install" --dry-run --lead "Ada L" --launchers commands < /dev/null > "$tmp/out" 2>&1; rc=$?
state | cmp -s - "$tmp/before" && [ $rc = 0 ] && [ -z "$(sessions)" ] && ok "assembly-install --dry-run writes no file" || bad "the dry run wrote (exit $rc)"
clean "$here/bin/assembly-install" --lead "Ada L" --launchers commands --workspace "A6=~/my films" < /dev/null > "$tmp/out" 2>&1; rc=$?
[ $rc = 0 ] && [ "$(grep -c ' · ready$' "$tmp/out")" = 7 ] && ok "one command, no question: the seven seats are ready" || { bad "install (exit $rc)"; cat "$tmp/out"; }
[ "$(stat -c %a "$own/config")" = 600 ] && [ ! -d "$home/.hermes" ] && [ ! -e "$home/.local/bin/sugi-notify" ] \
  && ok "the config is private, and nothing is made for programs that are not there" || bad "extra files"
grep -rqiE 'jerry|gerico|sugi|berceuse|gmusic-routine|eury' "$own" && bad "someone else's values in the config" || ok "nobody else's name or folder in the new config"

# 2. Dry runs of the seven seats, before any folder exists.
state > "$tmp/before"
for id in A1 A2 A3 A4 A5 A6 A7; do
  clean asgo $id first "hello" --dry-run < /dev/null > "$tmp/out" 2>&1; rc=$?
  [ $rc = 0 ] && grep -q "new-session -d -s $id-first" "$tmp/out" || { bad "asgo $id --dry-run (exit $rc)"; cat "$tmp/out"; }
done
state | cmp -s - "$tmp/before" && [ -z "$(sessions)" ] && ok "asgo --dry-run, seven seats: a plan, no file, no session" \
  || { bad "a dry run left something"; state | diff "$tmp/before" - | head; sessions; }

# 3. A folder that is not there: nobody at the terminal, so nothing is made.
clean asgo A6 first < /dev/null > "$tmp/out" 2>&1; rc=$?
[ $rc = 4 ] && [ ! -e "$home/my films" ] && grep -q "asgo-teams set-folder A6" "$tmp/out" && [ -z "$(sessions)" ] \
  && ok "a missing workspace, no terminal: nothing created, exit 4, and it says how" || { bad "missing folder (exit $rc)"; cat "$tmp/out"; }

# 4. The same at a terminal: the person chooses.
at_terminal() {  # answers, then the command: runs it in a pseudo-terminal of its own
  "${base[@]}" PATH="$home/.local/bin:$tmp/bin:$tmp/sys" python3 - "$@" <<'PY'
import os, pty, select, signal, sys, time
answers, cmd = sys.argv[1].split("|"), sys.argv[2:]
pid, fd = pty.fork()
if pid == 0:
    os.execvp(cmd[0], cmd)
out, last = b"", time.time()
while time.time() - last < 20:
    r, _, _ = select.select([fd], [], [], 0.6)
    if r:
        try:
            d = os.read(fd, 65536)
        except OSError:
            break
        if not d:
            break
        out += d; last = time.time()
    elif answers:
        os.write(fd, (answers.pop(0) + "\n").encode()); last = time.time()
done, status = os.waitpid(pid, os.WNOHANG)
if not done:
    time.sleep(1); done, status = os.waitpid(pid, os.WNOHANG)
    if not done:
        os.kill(pid, signal.SIGKILL); _, status = os.waitpid(pid, 0)
sys.stdout.write(out.decode(errors="replace").replace("\r\n", "\n"))
sys.exit(os.waitstatus_to_exitcode(status) & 255)
PY
}
at_terminal "n" asgo-teams workspace A6 > "$tmp/out" 2>&1; rc=$?
[ $rc = 4 ] && [ ! -e "$home/my films" ] && ok "at a terminal, no: nothing created" || { bad "refused (exit $rc)"; cat "$tmp/out"; }
at_terminal "~/Videos/my cinema|y" asgo-teams workspace A6 > "$tmp/out" 2>&1; rc=$?
[ $rc = 0 ] && [ -d "$home/Videos/my cinema" ] && [ "$(clean asgo-teams home A6)" = "$home/Videos/my cinema" ] && ls "$own"/teams.json.bak-* >/dev/null 2>&1 \
  && ok "another folder: created on a yes, remembered, the table before it kept" || { bad "chosen folder (exit $rc)"; cat "$tmp/out"; }
at_terminal "" asgo-teams workspace A3 > "$tmp/out" 2>&1; rc=$?
[ $rc = 0 ] && [ -d "$home/assembly/voice" ] && ok "Enter creates the folder it names" || { bad "Enter (exit $rc)"; cat "$tmp/out"; }

# 5. The seven seats, started.
clean "$here/bin/assembly-install" --create-folders < /dev/null > "$tmp/out" 2>&1 || bad "create folders"
for id in A1 A2 A3 A4 A5 A6 A7; do
  clean asgo $id first "good evening $id" < /dev/null > "$tmp/out" 2>&1 || { bad "asgo $id"; cat "$tmp/out"; }
done
# The first message comes once the agent is on screen: mct pastes it, seconds later.
wait_for '[ "$(grep -l "^typed: " "$tmp/heard"/* 2>/dev/null | wc -l)" -ge 11 ]'
n=0
for pair in A1:jamai A2:salix A3:aureon A4:nyro A5:synth A6:populus A7:studio; do
  id=${pair%:*} agent=${pair#*:} where=$(clean asgo-teams home "${pair%:*}")
  f=$(grep -lxF "typed: good evening $id" "$tmp/heard/$agent".* 2>/dev/null | head -1)
  if [ -n "$f" ] && [ "$(head -1 "$f")" = "$where" ] && sessions | grep -qx "$id-first" \
     && [ "$(stat -c %a "$home/.claude/agents/$agent.md")" = 600 ]; then n=$((n+1))
  else bad "$id: $agent did not start in $where"; fi
done
[ $n = 7 ] && ok "A1 to A7 start: each agent in its own folder, with its first message" || sessions
[ "$(grep -lxF -- --agent "$tmp/heard"/* | wc -l)" = 11 ] && [ "$(sessions | grep -c '^A7-first-')" = 4 ] && ok "A7 opens its four seats beside it" || { bad "studio seats"; sessions; ls "$tmp/heard"; }
f="$home/.claude/agents/aureon.md"
! grep -q "mcpServers" "$f" && grep -q "Text is your first voice" "$f" && ok "A3 runs in text, with no voice server configured" || bad "A3"
grep -qiE "tilia|sugi|jamai-cast|jamai-show|la télé «|l'iPad" "$tmp/heard"/* && bad "a studio seat was told of a device nobody has" || ok "A7's seats are told of no device"
clean asgo-studio status A7-first > "$tmp/out" 2>&1; rc=$?
[ $rc = 0 ] && grep -q "appareils  aucun" "$tmp/out" && ! grep -qi "tilia" "$tmp/out" && ok "asgo-studio status: no device, no error" || { bad "status (exit $rc)"; cat "$tmp/out"; }
clean asgo-studio song A7-first "First Song" --title "First Song" > "$tmp/out" 2>&1; rc=$?
card="$home/assembly/studio/First Song/composition.json"
[ $rc = 0 ] && [ -f "$card" ] || card=$(find "$home/assembly/studio" -name composition.json | head -1)
[ $rc = 0 ] && python3 -c 'import json,sys; d=json.load(open(sys.argv[1])); assert d["title"]=="First Song" and d["clips"]==[]' "$card" \
  && ok "a song gets its card without jamai-composition" || { bad "song (exit $rc)"; cat "$tmp/out"; }
echo "grid of the first song" | clean asgo-studio send A7-first tablature > "$tmp/out" 2>&1; rc=$?
wait_for 'grep -q "typed: .*grid of the first song" "$tmp/heard"/jamai.*' && [ $rc = 0 ] && ok "a request reaches a seat without tide" || { bad "send (exit $rc)"; cat "$tmp/out"; }
clean tmux new-session -d -s A7-first-shell; echo "touch $tmp/ran" > "$tmp/cmd"
python3 - "$here/bin/asgo-studio" "$tmp" <<'PY' && ok "a request is never pasted into a shell" || bad "pasted into a shell"
import importlib.machinery, importlib.util, os, sys
loader = importlib.machinery.SourceFileLoader("studio", sys.argv[1])
m = importlib.util.module_from_spec(importlib.util.spec_from_loader("studio", loader)); sys.dont_write_bytecode = True
os.environ.update(TMUX_TMPDIR=sys.argv[2] + "/tmux", PATH=sys.argv[2] + "/sys"); loader.exec_module(m)
m.shutil.which = lambda n: None
rc, said = m.remettre("A7-first-shell", "touch %s/ran\n" % sys.argv[2])
assert rc == 1 and not os.path.exists(sys.argv[2] + "/ran"), (rc, said)
PY
clean "$here/bin/asgo-agents" check > "$tmp/out" 2>&1 && ok "the installed agents are the composed ones" || { bad "agents differ"; head -20 "$tmp/out"; }

# 6. A second installation: what is the person's is kept to the byte.
echo "A line of mine." >> "$own/README.md"; mkdir -p "$own/agents" "$own/permissions"
echo "Speak softly." > "$own/agents/nyro.extend.md"
printf -- '---\ngranted-by: ada-l\nhost: %s\ndate: 2026-12-29\n---\nShow a page.\n' "$(hostname)" > "$own/permissions/studio.ecran-public.md"
printf '# mine\nASSEMBLY_SUNO=yes\nMY_OWN_KEY=kept\n' >> "$own/config"
state > "$tmp/before"
clean "$here/bin/assembly-install" < /dev/null > "$tmp/out" 2>&1; rc=$?
state | cmp -s - "$tmp/before" && [ $rc = 0 ] && ok "a second installation changes no file" || { bad "second install (exit $rc)"; state | diff "$tmp/before" - | head; }
clean "$here/bin/assembly-install" --language es < /dev/null > "$tmp/out" 2>&1
grep -qx "MY_OWN_KEY=kept" "$own/config" && grep -qx "ASSEMBLY_SUNO=yes" "$own/config" && grep -qx "ASSEMBLY_LANGUAGE=es" "$own/config" && ls "$own"/config.bak-* >/dev/null 2>&1 \
  && ok "one changed answer changes one line, the file before it is kept" || bad "config rewrite"

# 7. The login shell. Sourced by mistake, the installer does nothing and the shell goes on.
for s in "bash --norc -i" "bash" "dash" "bash -l"; do
  command -v ${s%% *} >/dev/null || continue
  for c in assembly-install assembly-init; do
    got=$(clean $s -c ". $here/bin/$c; echo alive" 2>/dev/null | tail -1)
    [ "$got" = alive ] || bad "sourcing $c ended \`$s\`"
  done
done
ok "sourced by mistake, assembly-install and assembly-init end no shell"
state > "$tmp/before"
printf 'export MINE=1\n# a comment about asgo.sh\n' > "$home/.bashrc"
clean "$here/bin/assembly-install" --launchers bashrc < /dev/null > "$tmp/out" 2>&1
clean "$here/bin/assembly-install" --launchers bashrc < /dev/null > "$tmp/out2" 2>&1
[ "$(grep -c '>>> assembly launchers' "$home/.bashrc")" = 1 ] && grep -qx 'export MINE=1' "$home/.bashrc" && ls "$home"/.bashrc.bak-* >/dev/null 2>&1 \
  && [ "$(clean bash -ic 'type -t asgo; echo $MINE' 2>/dev/null | tail -2 | tr '\n' ' ')" = "function 1 " ] \
  && ok "--launchers bashrc: one block, once, the rest of the file kept" || { bad "bashrc"; cat "$home/.bashrc"; }

# 8. An agent of theirs already has a name of ours.
new_home() {
  home="$tmp/$1"; mkdir -p "$home"; own="$home/.config/assembly"
  base=(env -i HOME="$home" PATH="$tmp/bin:$tmp/sys" TERM=xterm LANG=C.UTF-8 SHELL=/bin/bash USER=ada TMUX_TMPDIR="$tmp/tmux" HEARD="$tmp/heard" MIADI_SESSION_DIR="$tmp/none")
}
new_home second; mkdir -p "$home/.claude/agents"
echo "I am the nyro of this house." > "$home/.claude/agents/nyro.md"
clean "$here/bin/assembly-install" --yes --lead Ada --launchers commands --create-folders < /dev/null > "$tmp/out" 2>&1
[ "$(clean asgo-teams agent A4)" = assembly-nyro ] && clean asgo A4 first --dry-run < /dev/null > "$tmp/out" 2>&1 && grep -q -- "--agent assembly-nyro" "$tmp/out" \
  && clean asgo-agents body assembly-nyro | grep -q "the Ritual Scribe" && [ "$(cat "$home/.claude/agents/nyro.md")" = "I am the nyro of this house." ] \
  && ok "an agent of theirs keeps its name, the seat takes another" || { bad "name collision"; cat "$tmp/out"; }

# 9. A host from before this version: the table and the words stay, and the report says what moved.
new_home third; mkdir -p "$own" "$home/studio-berceuse"
printf '%s\n' ASSEMBLY_LEAD_NAME=Lead ASSEMBLY_LEAD_ID=lead ASSEMBLY_EMOTION_RENDER_TOKEN=made-up > "$own/config"
sed 's#~/assembly/film#~/studio-berceuse#' "$here/teams/teams.example.json" > "$own/teams.json"
clean "$here/bin/assembly-install" < /dev/null > "$tmp/out" 2>&1; rc=$?
[ $rc = 0 ] && [ "$(clean asgo-teams home A6)" = "$home/studio-berceuse" ] && grep -q -- "--profile gmusic" "$tmp/out" && ! grep -q "made-up" "$tmp/out" \
  && grep -q "missing: ASSEMBLY_EMOTION_RENDER_URL$" "$tmp/out" && ok "an older host keeps its folders, and is told of the profile and the new key" || { bad "older host (exit $rc)"; cat "$tmp/out"; }

# 10. What the npm package carries.
if command -v npm >/dev/null; then
  (cd "$here" && npm pack --dry-run --json 2>/dev/null) | python3 -c '
import json, sys
d = json.load(sys.stdin); d = d[0] if isinstance(d, list) else next(iter(d.values()))
got = {f["path"] for f in d["files"]}
need = {"lib/assembly_config.py", "lib/assembly_setup.py", "lib/assembly_init.py", "bin/assembly-init", "npm/assembly-init.js",
        "shell/launcher", "integrations/emotion-render.md", "profiles/gmusic/profile.conf", "onboarding/PROMPT.md",
        "onboarding/example-proposal.json", "config.example", "teams/teams.example.json"}
assert not need - got, need - got
assert not [p for p in got if "__pycache__" in p or ".bak" in p or p.startswith("tests/")]' \
    && ok "the npm package carries every part" || bad "npm package"
fi
exit $fail
