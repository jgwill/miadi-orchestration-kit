#!/usr/bin/env bash
# guard-mkdir-in-chronicle.sh — PreToolUse(Bash) guard: episode vessels are born by
# mkepisode, never by mkdir.
#
# WHY THIS IS A HOOK AND NOT A SENTENCE
#   Measured on the Chronicle side (jgwill/miadi-orchestration-kit#41): 63 of 172 episode
#   directories carry no episode.yaml. They were born by hand. Lineage cannot be authored
#   on them and /chronicle cannot render them — both read the manifest — while the medicine
#   wheel derives a card from the directory NAME alone and reports them healthy. Guidance
#   forbidding this has been in place for months and the count rose. A hook does not need
#   to be read.
#
# WHAT IT BLOCKS, precisely
#   A command that would bring a NEW DIRECT CHILD of $MIADI_CHRONICLE_ROOT into existence:
#     mkdir / mkdir -p / install -d   with a target under the root
#     >  or  >>                       redirecting into a path whose missing ancestor is a
#                                     direct child of the root
#   The test is the TOPMOST MISSING ANCESTOR of the target. If that ancestor's parent is
#   the chronicle root, the command is minting an episode vessel by hand: blocked.
#
# WHAT IT DELIBERATELY ALLOWS
#   mkdir inside an episode that ALREADY EXISTS (rooms/, assets/, passages/ … ) — that is
#   ordinary work inside a vessel that already has a manifest, and blocking it would make
#   the guard something people switch off.
#   Everything outside $MIADI_CHRONICLE_ROOT. Every non-Bash tool. Every read.
#   Creating the chronicle root itself (bootstrapping a host is not minting an episode).
#   A target read in the shell context the command builds before it (#177): a variable
#   the command assigns (D=/tmp/x && mkdir -p $D) and the directory a cd moved to
#   (cd /tmp && mkdir -p newdir) are followed, so neither is judged against the
#   session's working directory. A target the guard cannot resolve (a variable set
#   nowhere it can see, a relative path after cd -) is not judged, and stderr says so.
#   The body of a heredoc is text, not a command: it is never read for targets (#177,
#   the false refusal kit#165 records).
#
# ENVIRONMENT
#   MIADI_CHRONICLE_ROOT   the chronicle. Read from the environment, never a literal —
#                          it is /srv/miadi/episodes/miadi-chronicle on Gaia and
#                          /data/data/com.termux/files/srv/miadi/episodes/miadi-chronicle
#                          on Ilex. UNSET means this host has no chronicle: the guard says
#                          so on stderr and gets out of the way. A guard that blocks when
#                          it cannot see is a guard people disable.
#   MIADI_CHRONICLE_MW_URL the wheel, quoted back in the refusal so the repair is complete.
#
# INPUT   PreToolUse hook JSON on stdin: {"tool_name":"Bash","tool_input":{"command":...},
#         "cwd":...}. Contract source: Claude Code hook documentation (plugin-dev
#         hook-development skill, read 2026-09-04) and claude/miette/hooks/hooks.json,
#         the working hook already in this repo.
#
# EXIT CODES — branch on these, never on "it printed something":
#   0  allow    — no opinion. Not Bash, no chronicle root, nothing under it, or the
#                 directory being created lives inside an episode that already exists.
#   2  BLOCK    — refusal text on stderr, fed back to the model by Claude Code.
#   0  (also)   — every internal failure: unparseable JSON, no python3. A guard that
#                 cannot parse must not become a guard that cannot be worked around.
#
# SELFTEST   ./hooks/selftest.sh — four fixtures, one per branch above.

set -uo pipefail

PAYLOAD="$(cat)"

ROOT="${MIADI_CHRONICLE_ROOT:-}"
if [ -z "$ROOT" ]; then
  echo "guard-mkdir-in-chronicle: MIADI_CHRONICLE_ROOT is unset — this host declares no" >&2
  echo "  chronicle, so there is nothing to guard. Not blocking. Export it if this host" >&2
  echo "  does hold one; the guard reads the variable and never a literal path." >&2
  exit 0
fi
ROOT="${ROOT%/}"

command -v python3 >/dev/null 2>&1 || {
  echo "guard-mkdir-in-chronicle: python3 not found; cannot parse the hook payload. Not blocking." >&2
  exit 0
}

# Emit one "KIND<TAB>ABSOLUTE-PATH" line per directory-creating target in the command.
# shlex handles the quoting; expandvars/expanduser resolve $MIADI_CHRONICLE_ROOT and ~
# without ever handing the string to a shell.
CANDIDATES="$(printf '%s' "$PAYLOAD" | python3 -c '
import json, os, re, shlex, sys

try:
    p = json.load(sys.stdin)
except Exception:
    sys.exit(0)
if p.get("tool_name") != "Bash":
    sys.exit(0)
cmd = (p.get("tool_input") or {}).get("command") or ""
cwd = p.get("cwd") or os.getcwd()

# The body of a heredoc is text, not a command (#177, kit#165): drop every line between
# a line that opens one (<<WORD, quoted or not, or <<-WORD, never a <<< here-string)
# and its closing WORD.
# No single quote may appear in this python: the shell quotes it with single quotes.
HEREDOC = re.compile(r"(?<!<)<<(?!<)(-?)\s*([\x27\"]?)([A-Za-z_][A-Za-z0-9_]*)\2")
kept, closing = [], []
for line in cmd.split("\n"):
    if closing:
        dash, word = closing[0]
        if (line.lstrip("\t") if dash else line) == word:
            closing.pop(0)
        continue
    kept.append(line)
    closing.extend((m.group(1) == "-", m.group(3)) for m in HEREDOC.finditer(line))
cmd = "\n".join(kept)

try:
    toks = shlex.split(cmd, comments=True)
except ValueError:
    toks = cmd.split()

BREAK = {"&&", "||", ";", "|", "&", "(", ")", "{", "}"}
NAME = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")
VAR = re.compile(r"\$(?:\{([A-Za-z_][A-Za-z0-9_]*)\}|([A-Za-z_][A-Za-z0-9_]*))")

# A trailing ";" stays glued to its word in shlex.split ("cd /tmp;"). Split it off so
# the next word is read as a new command (jgwill/miadi-orchestration-kit#177).
split = []
for t in toks:
    if len(t) > 1 and t.endswith(";"):
        split.extend([t[:-1], ";"])
    else:
        split.append(t)
toks = split

# The shell context the command builds before each target (#177): the variables it
# assigns, over the environment of the hook itself, and the directory its cd moved to. None
# means the directory is unknown from here (cd -, or a cd to a path not resolvable).
env = dict(os.environ)
cur = cwd
stack = []

def expand(raw):
    def sub(m):
        name = m.group(1) or m.group(2)
        return env[name] if name in env else m.group(0)
    q = VAR.sub(sub, raw)
    if q.startswith("~"):
        home = env.get("HOME") or os.path.expanduser("~")
        if q == "~" or q.startswith("~/"):
            q = home + q[1:]
    return q

def absolutise(raw):
    """(absolute path, None) when judged, (None, reason) when not."""
    q = expand(raw)
    if not q:
        return None, None
    if "$" in q:
        return None, "holds a variable the guard cannot see"
    if os.path.isabs(q):
        return os.path.normpath(q), None
    if cur is None:
        return None, "is relative to a directory the guard cannot follow"
    return os.path.normpath(os.path.join(cur, q)), None

out = []
unjudged = []
i = 0
at_start = True
while i < len(toks):
    t = toks[i]
    if t in BREAK:
        if t == "(":
            stack.append(cur)
        elif t == ")" and stack:
            cur = stack.pop()
        at_start = True
        i += 1
        continue
    if at_start and t in ("export", "readonly", "declare", "local"):
        i += 1
        continue
    if at_start and "=" in t and NAME.match(t.split("=", 1)[0]):
        name, value = t.split("=", 1)
        env[name] = expand(value)
        i += 1
        continue
    if at_start and t == "cd":
        j = i + 1
        while j < len(toks) and toks[j] in ("-P", "-L", "-e", "-@"):
            j += 1
        if j >= len(toks) or toks[j] in BREAK:
            cur = env.get("HOME") or os.path.expanduser("~")
        elif toks[j] == "-":
            cur = None
            j += 1
        else:
            q = expand(toks[j])
            if "$" in q:
                cur = None
            elif os.path.isabs(q):
                cur = os.path.normpath(q)
            elif cur is not None:
                cur = os.path.normpath(os.path.join(cur, q))
            j += 1
        i = j
        at_start = False
        continue
    at_start = False
    base = os.path.basename(t)
    if base in ("mkdir", "install"):
        makes_dir = base == "mkdir"
        j = i + 1
        while j < len(toks):
            a = toks[j]
            if a in BREAK:
                break
            if a.startswith("-"):
                if base == "install" and ("d" in a.lstrip("-") or a == "--directory"):
                    makes_dir = True
                j += 1
                continue
            if a.startswith(">"):
                break
            if makes_dir:
                out.append(("mkdir" if base == "mkdir" else "install -d", a, cur, dict(env)))
            j += 1
        i = j
        continue
    if t.startswith(">"):
        tail = t.lstrip(">")
        if tail:
            out.append(("redirect", tail, cur, dict(env)))
        elif i + 1 < len(toks) and toks[i + 1] not in BREAK:
            out.append(("redirect", toks[i + 1], cur, dict(env)))
            i += 1
    i += 1

for kind, raw, cur, env in out:
    a, why = absolutise(raw)
    if a:
        print(kind + "\t" + a)
    elif why:
        print("unjudged\t" + raw + " " + why)
' 2>/dev/null)" || CANDIDATES=""

[ -n "$CANDIDATES" ] || exit 0

# The topmost ancestor of PATH that does not yet exist. Empty when the path exists.
topmost_missing() {
  local p="${1%/}" last=""
  while [ -n "$p" ] && [ "$p" != "/" ]; do
    if [ -e "$p" ]; then break; fi
    last="$p"
    p="$(dirname "$p")"
  done
  printf '%s' "$last"
}

HITS=""
while IFS=$'\t' read -r KIND TARGET; do
  [ -n "${TARGET:-}" ] || continue
  # A target the guard cannot resolve is not judged, and says so (#177). Refusing what
  # it cannot see is how a guard refuses work its rule never named.
  if [ "$KIND" = "unjudged" ]; then
    echo "guard-mkdir-in-chronicle: not judged: ${TARGET}" >&2
    continue
  fi
  # A redirect creates a file; the directory it needs is its parent.
  DIRTARGET="$TARGET"
  [ "$KIND" = "redirect" ] && DIRTARGET="$(dirname "$TARGET")"
  case "$DIRTARGET" in
    "$ROOT"/*) ;;
    *) continue ;;
  esac
  MISSING="$(topmost_missing "$DIRTARGET")"
  [ -n "$MISSING" ] || continue                      # already exists: ordinary work
  [ "$(dirname "$MISSING")" = "$ROOT" ] || continue  # deeper inside an existing vessel
  HITS="${HITS}    ${KIND}  ->  ${MISSING}"$'\n'
done <<< "$CANDIDATES"

[ -n "$HITS" ] || exit 0

MW="${MIADI_CHRONICLE_MW_URL:-${MW_API_URL:-http://127.0.0.1:8040}}"

{
  echo "Refused: episode vessels are born by mkepisode, never mkdir."
  echo
  echo "  This command would create a new episode directory directly under"
  echo "  MIADI_CHRONICLE_ROOT=${ROOT}:"
  echo
  printf '%s' "$HITS"
  echo "  A directory born this way resolves by number but carries no episode.yaml."
  echo "  Lineage cannot be authored on it and /chronicle cannot render it — both read"
  echo "  the manifest. The medicine wheel does NOT: it derives a card from the directory"
  echo "  name alone, so a hand-made vessel registers, returns 200, and looks healthy"
  echo "  while staying unreadable to everything else. 63 of 172 episodes are in that"
  echo "  state already."
  echo
  echo "  Mint it instead:"
  echo
  echo "    mkepisode -n <N> -t \"<title>\" -g \"<goal>\" -r \"owner/repo#N\" \\"
  echo "      --register \"\${MIADI_CHRONICLE_MW_URL:-${MW}}\""
  echo
  echo "  If the directory already holds work and only the manifest is missing, adopt it"
  echo "  rather than starting over — adoption keeps the directory's own date, number and"
  echo "  slug and changes nothing already there:"
  echo
  echo "    mkepisode --adopt -n <N> -t \"<title>\" -g \"<goal>\" -r \"owner/repo#N\" \\"
  echo "      --status \"<what the work actually is>\" --register \"\${MIADI_CHRONICLE_MW_URL:-${MW}}\""
  echo
  echo "  Creating directories INSIDE an episode that already exists is not blocked."
} >&2

exit 2
