"""assembly-install: put this Assembly in force for one person on one computer.

  assembly-install                    asks a few questions when nothing is configured yet and a
                                      person is at the terminal; otherwise asks nothing, keeps
                                      what is configured and completes what is missing
  assembly-install --interactive      ask the questions, whatever is there already
  assembly-install --configure        the same, and the optional parts too (voice, music, email)
  assembly-install --yes              ask nothing, take the defaults
  assembly-install --status           say what is in force and what is missing, change nothing

An AI agent you already have can do this with you: `assembly-init`.

Choices, for a run without questions (each one is also what a question would have set):
  --lead NAME            your name, in every agent's text. Default: git's user.name, else the account's
  --lead-id ID           the same as an id. Default: made from the name
  --assembly-name NAME   what this Assembly is called. Default: Assembly
  --language CODE        the language the agents answer in (en, fr, es…)
  --root DIR             where the seats' workspaces go. Default: ~/assembly. Only for a new team table
  --workspace A6=DIR     one seat's own folder; repeat it for each seat
  --create-folders       create the workspaces that are missing. Without it, a seat's first launch
                         asks before it creates one
  --profile NAME         add a profile's habits to the agents (profiles/README.md). "none" removes it
  --launchers commands   asgo, asgox, asgoh as commands in ~/.local/bin
              bashrc     the same as functions, from one marked block added to ~/.bashrc
              none       change nothing (the default without questions)
  --set KEY=VALUE        any other key of config.example, except a token or a password: those are
                         typed at the hidden prompt of --configure, or in the config file
  --dry-run              say what would be done, write nothing

What it does, in this order, each step once and again without harm:
  1. the config, ~/.config/assembly/config (mode 600): written when missing. When it exists,
     only the keys you give are changed, and the file as it was is kept beside it;
  2. the seven teams, ~/.config/assembly/teams.json and README.md: seeded when missing, never
     overwritten. ~ is written in full, as mct needs it. An agent of yours that already has the
     name of one of the Assembly's keeps it: the seat gets another name;
  3. the workspaces, only with --create-folders or your yes;
  4. links to the commands of bin/ in ~/.local/bin;
  5. the launchers, only as chosen;
  6. the two Hermes skills, only when Hermes is there;
  7. a report: each seat, what each optional part lacks, and the programs a launch needs.

No permission is ever written: pushing, publishing, spending and deleting stay with your word.
A file it replaces is kept beside itself as <name>.bak-<yymmddHHMM>.
Exit 0: done (or planned). 1: a step failed. 2: a wrong option. 130: stopped, nothing written.
"""
import argparse
import getpass
import json
import os
import re
import shutil
import subprocess
import sys
import time

sys.dont_write_bytecode = True   # a dry run writes nothing, not even a cache
sys.path.insert(0, os.path.dirname(os.path.realpath(__file__)))
import assembly_config as ac  # noqa: E402

REPO = ac.REPO
HOME = os.path.expanduser("~")
TABLE = os.environ.get("ASSEMBLY_TEAMS_TABLE") or os.path.join(HOME, ".config/assembly/teams.json")
WORDS = os.path.join(os.path.dirname(TABLE), "README.md")
BIN = os.path.join(HOME, ".local", "bin")
STATE = os.path.join(HOME, ".local", "state", "assembly-teams")
LIVE = os.path.join(HOME, ".claude", "agents")
STAMP = time.strftime("%y%m%d%H%M")
COMMANDS = ["asgo-notify", "asgo-watch", "asgo-trace", "asgo-studio", "asgo-teams", "asgo-agents",
            "asco-launch", "email-notify", "assembly-manifest", "assembly-launch", "asgo-hermes-mcp"]
OWN = ["assembly-install", "assembly-init"]
LAUNCHERS = ["asgo", "asgox", "asgoh", "asdraft", "asxdraft"]
SECRET = re.compile(r"TOKEN|PASSWORD|SECRET|_KEY$")
MARK = ("# >>> assembly launchers >>>", "# <<< assembly launchers <<<")
NAME = "assembly-install"


def say(text):
    print("%s: %s" % (NAME, text))


def fail(text, code=2):
    print("%s: %s" % (NAME, text), file=sys.stderr)
    raise SystemExit(code)


def expand(path):
    return os.path.abspath(os.path.expanduser(path.strip()))


def short(path):
    return "~" + path[len(HOME):] if path == HOME or path.startswith(HOME + "/") else path


class Plan:
    """The writes of one run, in order. Nothing is written before run()."""

    def __init__(self):
        self.steps, self.notes = [], []

    def add(self, what, do):
        self.steps.append((what, do))

    def note(self, text):
        self.notes.append(text)

    def show(self):
        for text in self.notes:
            say(text)
        for what, _ in self.steps:
            say("would: " + what)

    def run(self):
        for text in self.notes:
            say(text)
        for what, do in self.steps:
            try:
                do()
            except OSError as exc:
                fail("%s: %s" % (what, exc), 1)
            say(what)


def write(path, text, mode=None):
    """Write a file whole or not at all, with its mode from the first byte."""
    os.makedirs(os.path.dirname(path), exist_ok=True)
    if mode is None:
        mode = os.stat(path).st_mode & 0o777 if os.path.exists(path) else 0o644
    tmp = "%s.tmp-%d" % (path, os.getpid())
    fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, mode)
    with os.fdopen(fd, "w") as fh:
        fh.write(text)
    os.chmod(tmp, mode)
    os.replace(tmp, os.path.realpath(path))


def keep(path):
    """Copy a file beside itself before it changes. Two changes in one minute keep both."""
    copy, n = "%s.bak-%s" % (path, STAMP), 1
    while os.path.exists(copy):
        n += 1
        copy = "%s.bak-%s-%d" % (path, STAMP, n)
    shutil.copy2(path, copy)
    return copy


# ── 1. The config ────────────────────────────────────────────────────────────────

def with_keys(text, values):
    """The config's text with these keys set, every other line as it was."""
    left, lines = dict(values), []
    for line in text.splitlines():
        m = re.match(r"^\s*([A-Z][A-Z0-9_]*)\s*=", line)
        if m and m.group(1) in left:
            line = "%s=%s" % (m.group(1), left.pop(m.group(1)))
        lines.append(line)
    return "\n".join(lines + ["%s=%s" % kv for kv in left.items()]) + "\n"


def guess_lead():
    """(a name, where it comes from): the most likely name of the person at this account."""
    git = shutil.which("git")
    if git:
        p = subprocess.run([git, "config", "--global", "user.name"], capture_output=True, text=True)
        if p.returncode == 0 and p.stdout.strip():
            return p.stdout.strip(), "git's user.name"
    try:
        import pwd
        entry = pwd.getpwuid(os.getuid())
        gecos = entry.pw_gecos.split(",")[0].strip()
        return (gecos, "this account's full name") if gecos else (entry.pw_name, "this account's name")
    except (ImportError, KeyError):
        return getpass.getuser(), "this account's name"


def check_value(key, value):
    if value and not ac.usable(key, value):
        fail("the value for %s cannot be used: a quote, a brace, a space or its length" % key)
    if "\n" in value:
        fail("the value for %s has a line break" % key)


def plan_config(plan, values):
    """values: {KEY: value} chosen in this run. A key that already has that value is not a change."""
    for key, value in values.items():
        check_value(key, value)
    old = ac.parse(ac.CONFIG)
    if not os.path.exists(ac.CONFIG):
        with open(os.path.join(REPO, "config.example")) as fh:
            text = with_keys(fh.read(), values)
        plan.add("config: written (%s)" % ac.CONFIG, lambda: write(ac.CONFIG, text, 0o600))
        return
    changed = {k: v for k, v in values.items() if old.get(k, "") != v}
    if not changed:
        plan.note("config: same (%s) [personal, kept]" % ac.CONFIG)
        return
    with open(ac.CONFIG) as fh:
        text = with_keys(fh.read(), changed)

    def do():
        keep(ac.CONFIG)
        write(ac.CONFIG, text, 0o600)
    plan.add("config: %s changed, the rest kept (%s)" % (", ".join(sorted(changed)), ac.CONFIG), do)


# ── 2. The seven teams and their words ───────────────────────────────────────────

def example():
    with open(os.path.join(REPO, "teams", "teams.example.json")) as fh:
        return json.load(fh)


def dump(doc):
    return json.dumps(doc, indent=1, ensure_ascii=False) + "\n"


def foreign(agent):
    """Whether ~/.claude/agents/<agent>.md is the person's own, never the Assembly's."""
    return (os.path.isfile(os.path.join(LIVE, agent + ".md"))
            and not os.path.isfile(os.path.join(STATE, "agents", agent + ".sha256")))


def rename(doc, old, new):
    for t in doc["teams"]:
        for seat in [t] + (t.get("studio") or []):
            if seat.get("agent") == old:
                seat["agent"] = new


def seeded_table(root, lead_id, plan):
    """The example's seven teams for this person, their folders under root."""
    doc = example()
    for t in doc["teams"]:
        t["human_lead"] = lead_id
        t["folders"] = [os.path.join(root, os.path.basename(f)) for f in t.get("folders") or []]
    for agent in dict.fromkeys(t["agent"] for t in doc["teams"]):
        if foreign(agent):
            new = "assembly-" + agent
            rename(doc, agent, new)
            path = os.path.join(ac.PERSONAL_AGENTS, new + ".md")
            if not os.path.exists(path):
                plan.add("agent: %s is an agent of yours and stays as it is; the Assembly's is called %s (%s)"
                         % (agent, new, path), lambda p=path, a=agent, n=new:
                         write(p, "---\nname: %s\nassembly-base: %s\n---\n" % (n, a)))
    return doc


def plan_teams(plan, choices, doc=None, words=None):
    """The table and the words. doc and words, when given, are a proposal's (assembly-init)."""
    chosen = {k: expand(v) for k, v in choices.get("workspaces", {}).items()}
    if os.path.isfile(TABLE) and doc is None:
        with open(TABLE) as fh:
            text = fh.read()
        try:
            doc = json.loads(text)
        except ValueError as exc:
            fail("%s is not valid JSON: %s" % (TABLE, exc), 1)
        for t in doc["teams"]:
            t["folders"] = [os.path.expanduser(f) for f in t.get("folders") or []]
            if t.get("id") in chosen:
                t["folders"] = [chosen[t["id"]]] + [f for f in t["folders"][1:] if f != chosen[t["id"]]]
        if dump(doc) == text or json.loads(text) == doc:
            plan.note("table: same (%s) [personal, kept]" % TABLE)
        else:
            what = "workspace of %s" % ", ".join(sorted(chosen)) if chosen else "folders written in full"
            plan.add("table: %s (%s) [personal values kept]" % (what, TABLE),
                     lambda: (keep(TABLE), write(TABLE, dump(doc))))
    else:
        if doc is None:
            doc = seeded_table(expand(choices.get("root") or "~/assembly"), choices["lead_id"], plan)
            what = "seeded from teams/teams.example.json"
        else:
            what = "written from the proposal"
        for t in doc["teams"]:
            if t["id"] in chosen:
                t["folders"] = [chosen[t["id"]]] + (t.get("folders") or [])[1:]
        old = os.path.isfile(TABLE)
        if old and json.loads(open(TABLE).read()) == doc:
            plan.note("table: same (%s)" % TABLE)
        else:
            plan.add("table: %s (%s)%s" % (what, TABLE, " [the one before is kept beside it]" if old else ""),
                     lambda: (keep(TABLE) if old else None, write(TABLE, dump(doc), 0o660)))
    if words is not None:
        same = os.path.isfile(WORDS) and open(WORDS).read() == words
        if not same:
            plan.add("words: written from the proposal (%s)" % WORDS,
                     lambda: (keep(WORDS) if os.path.isfile(WORDS) else None, write(WORDS, words)))
    elif os.path.islink(WORDS):
        # The words used to live in the repo behind this link; make them personal.
        def personal():
            with open(WORDS) as fh:
                text = fh.read()
            os.unlink(WORDS)
            write(WORDS, text)
        plan.add("words: made personal (%s)" % WORDS, personal)
    elif os.path.isfile(WORDS):
        plan.note("words: same (%s) [personal, kept]" % WORDS)
    else:
        def seed():
            with open(os.path.join(REPO, "teams", "README.example.md")) as fh:
                write(WORDS, fh.read())
        plan.add("words: seeded from teams/README.example.md (%s)" % WORDS, seed)
    return doc


def plan_folders(plan, doc, create):
    missing = [t["folders"][0] for t in doc["teams"] if t.get("folders") and not os.path.isdir(t["folders"][0])]
    for path in dict.fromkeys(missing):
        if create:
            plan.add("folder: created (%s)" % path, lambda p=path: os.makedirs(p, exist_ok=True))
    if missing and not create:
        plan.note("folders: %d of the seats' workspaces are not there yet. Each seat's first launch asks "
                  "before it creates its own (--create-folders creates them now)" % len(set(missing)))


# ── 4, 5, 6. Commands, launchers, Hermes ─────────────────────────────────────────

def plan_links(plan, what, links):
    """links: {name in ~/.local/bin: target}. A file that is there and is not the link is kept."""
    same = [n for n, target in links.items()
            if os.path.islink(os.path.join(BIN, n)) and os.path.realpath(os.path.join(BIN, n))
            == os.path.realpath(target)]
    new = [n for n in links if n not in same]
    kept = [n for n in new if os.path.lexists(os.path.join(BIN, n))]
    if same:
        plan.note("%s: %d the same in %s" % (what, len(same), short(BIN)))

    def do():
        os.makedirs(BIN, exist_ok=True)
        for name in new:
            path = os.path.join(BIN, name)
            if name in kept:
                os.replace(path, "%s.bak-%s" % (path, STAMP))
            os.symlink(links[name], path)
    if new:
        plan.add("%s: linked in %s -> %s: %s%s" % (
            what, short(BIN), short(os.path.dirname(links[new[0]])), ", ".join(new),
            " [kept as .bak-%s: %s]" % (STAMP, ", ".join(kept)) if kept else ""), do)


def elsewhere(command):
    """The command's path when something other than ~/.local/bin already provides it (npm, a Debian
    package): then no link is needed, and one would hide it."""
    dirs = [d for d in os.environ.get("PATH", "").split(os.pathsep)
            if d and os.path.realpath(d) not in (os.path.realpath(BIN), os.path.join(REPO, "bin"))]
    return shutil.which(command, path=os.pathsep.join(dirs))


def plan_commands(plan, conf):
    links = {name: name for name in COMMANDS + [n for n in OWN if not elsewhere(n)]}
    # The name email-notify had until 2026-11-29, for a host that used it.
    if os.path.lexists(os.path.join(BIN, "sugi-notify")) or "gmusic" in ac.profile_names(conf):
        links["sugi-notify"] = "email-notify"
    plan_links(plan, "commands", {n: os.path.join(REPO, "bin", target) for n, target in links.items()})
    if BIN not in os.environ.get("PATH", "").split(os.pathsep):
        plan.note("path: %s is not on this shell's PATH. Most systems add it at the next login; otherwise "
                  "add it in ~/.profile" % short(BIN))


def bashrc_sources():
    """The ~/.bashrc line that already loads an asgo.sh, or None."""
    try:
        with open(os.path.join(HOME, ".bashrc")) as fh:
            for line in fh:
                if "asgo.sh" in line and not line.lstrip().startswith("#"):
                    return line.strip()
    except OSError:
        pass
    return None


def plan_launchers(plan, how):
    loaded = bashrc_sources()
    if loaded:
        plan.note("launchers: ~/.bashrc already loads asgo.sh, left as it is (%s)" % loaded)
        return
    if how == "commands":
        there = [n for n in LAUNCHERS if elsewhere(n)]
        if there:
            plan.note("launchers: already commands (%s)" % ", ".join(elsewhere(n) for n in there))
        plan_links(plan, "launchers", {n: os.path.join(REPO, "shell", "launcher")
                                       for n in LAUNCHERS if n not in there})
    elif how == "bashrc":
        rc = os.path.join(HOME, ".bashrc")
        source = os.path.join(REPO, "shell", "asgo.sh").replace("'", "'\\''")
        block = "\n%s\n# Written by assembly-install --launchers bashrc. Delete these lines to undo it.\n" \
                "[ -r '%s' ] && . '%s'\n%s\n" % (MARK[0], source, source, MARK[1])

        def do():
            text = ""
            if os.path.exists(rc):
                keep(rc)
                with open(rc) as fh:
                    text = fh.read()
            write(rc, text + ("" if not text or text.endswith("\n") else "\n") + block)
        plan.add("launchers: one marked block added to ~/.bashrc, for the next terminals", do)
    elif not elsewhere("asgo") and not os.path.lexists(os.path.join(BIN, "asgo")):
        plan.note("launchers: asgo is not set up. Add `--launchers commands` (in ~/.local/bin) or "
                  "`--launchers bashrc`")


def plan_hermes(plan):
    """Copied, not linked: Hermes warns on a skill whose real path is outside its skills folder. A
    replaced copy is kept outside the skills tree, where Hermes would read it as a second skill."""
    home = os.environ.get("HERMES_HOME") or os.path.join(HOME, ".hermes")
    if not (os.environ.get("HERMES_HOME") or os.path.isdir(home) or shutil.which("hermes")):
        plan.note("hermes: not here, its two skills are not copied")
        return
    for name in ("assembly-hermes-seat", "email-notify"):
        source, copy = os.path.join(REPO, "skills", name), os.path.join(home, "skills", "assembly", name)
        if os.path.isdir(copy) and not os.path.islink(copy) and subprocess.run(
                ["diff", "-rq", source, copy], capture_output=True).returncode == 0:
            plan.note("skill: same (%s)" % copy)
            continue

        def do(source=source, copy=copy, name=name):
            if os.path.lexists(copy):
                old = os.path.join(STATE, "replaced")
                os.makedirs(old, exist_ok=True)
                shutil.move(copy, os.path.join(old, "%s.%s" % (name, time.strftime("%y%m%d%H%M%S"))))
            os.makedirs(os.path.dirname(copy), exist_ok=True)
            shutil.copytree(source, copy)
        plan.add("skill: copied (%s)" % copy, do)


# ── 7. The report ────────────────────────────────────────────────────────────────

def program(name):
    """Where a program a launch needs is, or None."""
    if name == "mct":
        pinned = os.path.join(REPO, "node_modules", ".bin", "mct")
        package = os.path.join(REPO, "..", "..", "@miadi", "chronicle-tui", "dist", "mct.js")
        return shutil.which("mct") or next((p for p in (pinned, package) if os.path.exists(p)), None)
    return shutil.which(name)


def report():
    """What is in force. Returns 1 when a seat cannot open for a reason this command can settle."""
    print()
    say("what is in force")
    conf = ac.settings()
    agents = os.path.join(REPO, "bin", "asgo-agents")
    wrong = 0
    if not conf.get("ASSEMBLY_LEAD_NAME"):
        print("  config   no ASSEMBLY_LEAD_NAME in %s: no seat can start. `assembly-install --interactive`"
              % ac.CONFIG)
        wrong = 1
    for name in ac.profile_names():
        print("  profile  %s%s" % (name, "" if ac.profile_dir(name) else ": there is no such profile"))
    try:
        with open(TABLE) as fh:
            teams = json.load(fh)["teams"]
    except (OSError, ValueError, KeyError):
        print("  teams    no table (%s)" % TABLE)
        return 1
    for t in teams:
        agent, folder = t.get("agent", ""), (t.get("folders") or [""])[0]
        known = subprocess.run([agents, "has", agent]).returncode == 0
        if known:
            p = subprocess.run([agents, "install", agent, "--dry-run"], capture_output=True, text=True)
            state = "ready" if p.returncode == 0 else p.stderr.strip().replace("asgo-agents: ", "")
        elif os.path.isfile(os.path.join(LIVE, agent + ".md")):
            state = "ready, an agent of yours"
        else:
            state = "no agent called %s here" % agent
        wrong |= not state.startswith("ready")
        where = short(os.path.expanduser(folder)) if folder else "chosen at the first launch"
        if folder and not os.path.isdir(os.path.expanduser(folder)):
            where += " (the first launch offers to create it)"
        print("  %-3s %-22s %-10s %s · %s" % (t["id"], t.get("name", ""), agent, where, state))
    print("  optional parts")
    for item in ac.integrations(conf):
        print("    %-20s %s" % (item["name"], "ready" if not item["missing"] else
                                "not set up, missing: " + ", ".join(item["missing"])))
    kept = sum(len(ac.permissions(a, conf)[0]) for a in {ac_base(t.get("agent", "")) for t in teams})
    print("  standing permissions: %s" % (kept or "none, each act waits for %s's word" % (
        conf.get("ASSEMBLY_LEAD_NAME") or "the lead")))
    print("  programs")
    for name, needed in (("tmux", "every launch"), ("mct", "every launch"), ("claude", "asgo"),
                         ("codex", "asgox"), ("hermes", "asgoh")):
        path = program(name)
        hint = ""
        if not path:
            hint = {"mct": " · (cd %s && npm ci)" % short(REPO)}.get(name, "")
        print("    %-7s %s" % (name, path or "not here, needed by %s%s" % (needed, hint)))
    if os.path.exists(ac.CONFIG) and "ASSEMBLY_PROFILE" not in ac.parse(ac.CONFIG):
        print("  This config is from before 2026-12-29, when the G.Music Assembly's own habits became a "
              "profile.\n  To keep them: assembly-install --profile gmusic. See \"Upgrading\" in %s"
              % short(os.path.join(REPO, "README.md")))
    return 1 if wrong else 0


def ac_base(agent):
    """The core agent an agent of this host descends from."""
    try:
        with open(os.path.join(ac.PERSONAL_AGENTS, agent + ".md")) as fh:
            return ac.front_matter(fh.read())[0].get("assembly-base") or agent
    except OSError:
        return agent


# ── The questions ────────────────────────────────────────────────────────────────

class Guided(Exception):
    """The person chose assembly-init."""


class Ask:
    """Questions at a terminal, in English or in French. Enter keeps what is shown."""

    def __init__(self, french):
        self.french = french

    def t(self, en, fr):
        return fr if self.french else en

    def line(self, en, fr, default="", good=None):
        """good(answer) says whether an answer makes sense; one that does not is asked again."""
        shown = " [%s]" % default if default else ""
        while True:
            try:
                answer = input("%s%s: " % (self.t(en, fr), shown)).strip() or default
            except (EOFError, KeyboardInterrupt):
                print()
                say(self.t("stopped, nothing was written", "arrêté, rien n'est écrit"))
                raise SystemExit(130)
            if good is None or good(answer):
                return answer
            print(self.t("  « %s » is not an answer this question takes.",
                         "  « %s » n'est pas une réponse à cette question.") % answer)

    def value(self, key, en, fr, default="", empty=False):
        """A value for the config, in the shape its key takes."""
        return self.line(en, fr, default, lambda a: (empty and not a) or ac.usable(key, a))

    def folder(self, en, fr, default):
        return self.line(en, fr, default, lambda a: re.match(r"^(~(/|$)|/.)", a))

    def yes(self, en, fr, default=False):
        mark = self.t("Y/n", "O/n") if default else self.t("y/N", "o/N")
        no = {"n", "no", "non", "0", "false", "off"}
        answer = self.line("%s (%s)" % (en, mark), "%s (%s)" % (fr, mark), "",
                           lambda a: not a or a.lower() in ac.YES | no)
        return default if not answer else ac.says_yes(answer)

    def secret(self, en, fr):
        try:
            return getpass.getpass("%s: " % self.t(en, fr)).strip()
        except (EOFError, KeyboardInterrupt):
            print()
            raise SystemExit(130)


def questions(args, choices, values, optional):
    conf = ac.settings()
    lang = (values.get("ASSEMBLY_LANGUAGE") or conf.get("ASSEMBLY_LANGUAGE")
            or (os.environ.get("LC_ALL") or os.environ.get("LANG") or "en")[:2]).lower()
    lang = lang if re.match(r"^[a-z]{2}", lang) else "en"
    ask = Ask(lang.startswith("fr"))
    print(ask.t("Seven seats, A1 to A7, for you on this computer. Enter keeps what is between brackets.\n"
                "Nothing is written before the last question. An AI agent can do this with you: assembly-init.\n",
                "Sept sièges, A1 à A7, pour toi sur cet ordinateur. Entrée garde ce qui est entre crochets.\n"
                "Rien n'est écrit avant la dernière question. Un agent IA peut le faire avec toi : assembly-init.\n"))
    if not optional and any(shutil.which(a) for a in ("claude", "codex", "agy", "gemini")):
        if ask.yes("Do it with an AI agent instead? It asks before it looks at anything, and you approve its "
                   "proposal", "Le faire plutôt avec un agent IA ? Il demande avant de regarder quoi que ce soit, "
                   "et tu approuves sa proposition"):
            raise Guided()
    language = ask.value("ASSEMBLY_LANGUAGE", "The language the agents answer in",
                         "La langue dans laquelle les agents répondent", lang)
    values["ASSEMBLY_LANGUAGE"] = language
    ask.french = language.lower().startswith("fr")
    lead = values.get("ASSEMBLY_LEAD_NAME") or conf.get("ASSEMBLY_LEAD_NAME") or guess_lead()[0]
    values["ASSEMBLY_LEAD_NAME"] = ask.value("ASSEMBLY_LEAD_NAME", "Your name, as the agents will say it",
                                             "Ton nom, comme les agents le diront", lead)
    if values["ASSEMBLY_LEAD_NAME"] != conf.get("ASSEMBLY_LEAD_NAME"):
        values.setdefault("ASSEMBLY_LEAD_ID", ac.slug(values["ASSEMBLY_LEAD_NAME"]))
    values["ASSEMBLY_NAME"] = ask.value("ASSEMBLY_NAME", "What this Assembly is called",
                                        "Le nom de cette Assemblée", values.get("ASSEMBLY_NAME") or conf["ASSEMBLY_NAME"])
    if os.path.isfile(TABLE):
        with open(TABLE) as fh:
            film = next((t.get("folders") or [""] for t in json.load(fh)["teams"] if t["id"] == "A6"), [""])[0]
    else:
        choices["root"] = ask.folder("The folder that holds the seats' workspaces",
                                   "Le dossier qui contient les espaces de travail des sièges",
                                   choices.get("root") or "~/assembly")
        film = os.path.join(choices["root"], "film")
    if "A6" not in choices["workspaces"]:
        where = ask.folder("A6, Film: the folder of your films", "A6, Film : le dossier de tes films", short(film))
        if expand(where) != os.path.expanduser(film):
            choices["workspaces"]["A6"] = where
    choices["create"] = choices["create"] or ask.yes(
        "Create the workspaces that are missing now?", "Créer maintenant les espaces de travail qui manquent ?", True)
    if not args.launchers and not bashrc_sources() and not elsewhere("asgo") \
            and not os.path.lexists(os.path.join(BIN, "asgo")):
        answer = ask.line("The launchers asgo, asgox, asgoh: 1 = commands in ~/.local/bin, "
                          "2 = a block in ~/.bashrc, 3 = not now",
                          "Les lanceurs asgo, asgox, asgoh : 1 = commandes dans ~/.local/bin, "
                          "2 = un bloc dans ~/.bashrc, 3 = pas maintenant", "1",
                          lambda a: a in ("1", "2", "3"))
        choices["launchers"] = {"1": "commands", "2": "bashrc"}.get(answer, "none")
    if optional or ask.yes("Set up the optional parts now (a voice, the music tools, emails)? "
                           "The seats work without them",
                           "Régler maintenant les parties optionnelles (une voix, les outils de musique, "
                           "les courriels) ? Les sièges marchent sans"):
        optional_parts(ask, conf, values)
    return ask


def optional_parts(ask, conf, values):
    def want(en, fr, ready):
        state = ask.t("set up", "réglé") if ready else ask.t("not set up", "pas réglé")
        return ask.yes("%s (%s). Set it up?" % (en, state), "%s (%s). Le régler ?" % (fr, state))
    if want("A3's voice, an Emotion Render server", "La voix de A3, un serveur Emotion Render",
            not ac.unmet("ASSEMBLY_EMOTION_RENDER_URL, ASSEMBLY_EMOTION_RENDER_TOKEN", conf)):
        values["ASSEMBLY_EMOTION_RENDER_URL"] = ask.value(
            "ASSEMBLY_EMOTION_RENDER_URL", "  its MCP address (https://…/mcp)", "  son adresse MCP (https://…/mcp)",
            conf.get("ASSEMBLY_EMOTION_RENDER_URL", ""), empty=True)
        token = ask.secret("  its token (hidden, Enter keeps the one there)",
                           "  son jeton (caché, Entrée garde celui qui est là)")
        if token:
            values["ASSEMBLY_EMOTION_RENDER_TOKEN"] = token
        values["ASSEMBLY_EMOTION_RENDER_VOICES"] = ask.line(
            "  the voices it may use, separated by commas (empty: it asks you)",
            "  les voix permises, séparées par des virgules (vide : il te demandera)",
            conf.get("ASSEMBLY_EMOTION_RENDER_VOICES", ""))
    found = conf.get("ASSEMBLY_JAMAI_MCP") or shutil.which("jamai-mcp") or ""
    if want("A1's listening and score tools, jamai-core", "Les outils d'écoute et de partition de A1, jamai-core",
            not ac.unmet("file:ASSEMBLY_JAMAI_MCP", conf)):
        values["ASSEMBLY_JAMAI_MCP"] = ask.value(
            "ASSEMBLY_JAMAI_MCP", "  the path of its jamai-mcp", "  le chemin de son jamai-mcp", found, empty=True)
    if want("A1's songs, your own Suno account", "Les chansons de A1, ton propre compte Suno",
            not ac.unmet("yes:ASSEMBLY_SUNO", conf)):
        values["ASSEMBLY_SUNO"] = "yes"
    if want("An agent that receives emails when a piece of work ends",
            "Un agent qui reçoit un courriel quand un travail finit", bool(conf.get("ASSEMBLY_NOTIFY_TO"))):
        values["ASSEMBLY_NOTIFY_TO"] = ask.line("  its address", "  son adresse", conf.get("ASSEMBLY_NOTIFY_TO", ""),
                                                lambda a: not a or re.match(r"^[^@\s]+@[^@\s]+$", a))
        values["ASSEMBLY_MESSENGER_NAME"] = ask.value(
            "ASSEMBLY_MESSENGER_NAME", "  its name", "  son nom", conf.get("ASSEMBLY_MESSENGER_NAME", ""), empty=True)
        print(ask.t("  The sender is msmtp's own account (~/.msmtprc).",
                    "  L'expéditeur est le compte de msmtp (~/.msmtprc)."))


# ── Together ─────────────────────────────────────────────────────────────────────

def build(plan, choices, values, doc=None, words=None):
    conf = dict(ac.parse(ac.CONFIG), **values)
    choices["lead_id"] = conf.get("ASSEMBLY_LEAD_ID") or ac.slug(conf.get("ASSEMBLY_LEAD_NAME", ""))
    plan_config(plan, values)
    doc = plan_teams(plan, choices, doc, words)
    plan_folders(plan, doc, choices["create"])
    plan_commands(plan, conf)
    plan_launchers(plan, choices["launchers"])
    plan_hermes(plan)


def options(argv):
    p = argparse.ArgumentParser(prog=NAME, add_help=False, allow_abbrev=False)
    for flag in ("--dry-run", "--interactive", "--configure", "--yes", "--status", "--create-folders"):
        p.add_argument(flag, action="store_true")
    for flag in ("--lead", "--lead-id", "--assembly-name", "--language", "--root", "--profile"):
        p.add_argument(flag)
    p.add_argument("--launchers", choices=["commands", "bashrc", "none"])
    p.add_argument("--workspace", action="append", default=[])
    p.add_argument("--set", action="append", default=[], dest="keys")
    return p.parse_args(argv)


def main(argv):
    if set(argv) & {"-h", "--help"}:
        print(__doc__.strip())
        return 0
    args = options(argv)
    if args.status:
        return report()
    tty = sys.stdin.isatty() and sys.stdout.isatty()
    if (args.interactive or args.configure) and (args.yes or not tty):
        fail("--interactive and --configure ask questions: run them in a terminal, without --yes")
    if hasattr(os, "geteuid") and os.geteuid() == 0 and os.environ.get("SUDO_USER"):
        fail("run it as yourself, not with sudo: it sets up the account that runs it")
    values = {}
    for flag, key in (("lead", "ASSEMBLY_LEAD_NAME"), ("lead_id", "ASSEMBLY_LEAD_ID"),
                      ("assembly_name", "ASSEMBLY_NAME"), ("language", "ASSEMBLY_LANGUAGE")):
        if getattr(args, flag):
            values[key] = getattr(args, flag).strip()
    if args.profile:
        for name in [] if args.profile == "none" else args.profile.split(","):
            if not ac.profile_dir(name):
                fail("no profile %s: there is none in %s or in ~/.config/assembly/profiles"
                     % (name, short(os.path.join(REPO, "profiles"))))
        values["ASSEMBLY_PROFILE"] = "" if args.profile == "none" else args.profile
    for pair in args.keys:
        key, eq, value = pair.partition("=")
        if not eq or not re.match(r"^[A-Z][A-Z0-9_]*$", key):
            fail("--set takes KEY=VALUE")
        if SECRET.search(key):
            fail("%s is not taken on a command line, where others can read it. Type it at `assembly-install "
                 "--configure`, or in %s" % (key, ac.CONFIG))
        values[key] = value.strip()
    choices = {"workspaces": {}, "root": args.root, "create": args.create_folders, "launchers": args.launchers}
    ids = [t["id"] for t in example()["teams"]]
    for pair in args.workspace:
        tid, eq, path = pair.partition("=")
        if not eq or tid.upper() not in ids or not path.strip():
            fail("--workspace takes a seat and a folder: --workspace A6=~/films")
        choices["workspaces"][tid.upper()] = path
    had = ac.settings()
    ask = None
    if args.interactive or args.configure or (tty and not args.yes and not args.dry_run
                                              and not had.get("ASSEMBLY_LEAD_NAME")
                                              and "ASSEMBLY_LEAD_NAME" not in values):
        try:
            ask = questions(args, choices, values, args.configure)
        except Guided:
            os.execv(sys.executable, [sys.executable, os.path.join(os.path.dirname(os.path.realpath(__file__)),
                                                                   "assembly_init.py"), "start"])
    elif not had.get("ASSEMBLY_LEAD_NAME") and "ASSEMBLY_LEAD_NAME" not in values:
        name, source = guess_lead()
        if not ac.usable("ASSEMBLY_LEAD_NAME", name):
            name = getpass.getuser()
        values["ASSEMBLY_LEAD_NAME"] = name
        say("lead: %s, from %s (--lead changes it)" % (name, source))
    if "ASSEMBLY_LEAD_NAME" in values and values["ASSEMBLY_LEAD_NAME"] != had.get("ASSEMBLY_LEAD_NAME"):
        values.setdefault("ASSEMBLY_LEAD_ID", ac.slug(values["ASSEMBLY_LEAD_NAME"]))
    plan = Plan()
    build(plan, choices, values)
    if args.dry_run:
        plan.show()
        say("dry run: nothing was written")
        return 0
    if ask:
        print()
        plan.show()
        if not ask.yes("\nDo this?", "\nFaire tout ça ?", True):
            say(ask.t("stopped, nothing was written", "arrêté, rien n'est écrit"))
            return 130
        plan.notes = []
    plan.run()
    report()
    start = "asgo A4 first-session"
    print()
    say("to begin: %s" % start if program("tmux") and program("mct") and program("claude") else
        "to begin, install the programs marked \"not here\" that you want, then: %s" % start)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
