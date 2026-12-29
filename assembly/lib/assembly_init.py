"""assembly-init: let an AI agent you already have help you set up your Assembly.

An Assembly is seven seats, A1 to A7. The seats stay. Who sits in them, what they are called, how
they speak and where they work is yours to choose. An agent can look at what you have, with your
yes for each place, ask you what matters, and write a proposal. You read it. Nothing is in force
before you approve it.

  assembly-init start            choose one of the agents on this computer and open the session
        --with claude|codex|antigravity|gemini
        --command "prog {prompt}"   any other agent: {prompt} becomes the first message
        --dry-run                print the command it would run
  assembly-init prompt           print the whole prompt, to paste in any agent
  assembly-init manual           the same setup by hand, without an agent

For the agent, and for you:
  assembly-init discover         say what each place would show. Nothing is looked at
  assembly-init discover --allow tools|agents|folders=DIR   (repeat --allow)
                                 look there, now. Names only: no file of yours is opened except the
                                 header of your Claude agents (their name and description). Hidden
                                 and private-looking names are left out and counted. The answer is
                                 printed: not saved, not sent
  assembly-init example          a proposal, complete, to start from
  assembly-init check FILE       what the proposal says, in words, and its fingerprint
  assembly-init apply FILE [--dry-run] [--launchers commands|bashrc|none] [--create-folders]
        [--approved FINGERPRINT] put it in force. In a terminal it shows the proposal and asks you.
                                 Without one it needs the fingerprint you approved

A proposal cannot hold a token, a permission, a command to run or a tool server: `check` refuses
it. What it replaces is kept beside it. Exit 0: done. 1: refused or failed. 2: a wrong option.
130: stopped, nothing written.
"""
import argparse
import glob
import hashlib
import json
import os
import re
import shlex
import shutil
import sys
import textwrap

sys.dont_write_bytecode = True   # a dry run writes nothing, not even a cache
sys.path.insert(0, os.path.dirname(os.path.realpath(__file__)))
import assembly_config as ac  # noqa: E402
import assembly_setup as setup  # noqa: E402

setup.NAME = "assembly-init"
HOME = setup.HOME
ONBOARDING = os.path.join(ac.REPO, "onboarding")
SEATS = ["A1", "A2", "A3", "A4", "A5", "A6", "A7"]
# (the name given to --with, the program, what a person calls it, its arguments)
AGENTS = [("claude", "claude", "Claude Code", ["{prompt}"]),
          ("codex", "codex", "Codex", ["--sandbox", "workspace-write", "{prompt}"]),
          ("antigravity", "agy", "Antigravity", ["-i", "{prompt}"]),
          ("gemini", "gemini", "Gemini CLI", ["-i", "{prompt}"])]
PROGRAMS = {
    "agents": "claude codex agy gemini hermes opencode aider goose ollama",
    "music": "mscore musescore abc2midi fluidsynth lilypond ardour reaper audacity ffmpeg jamai-mcp",
    "film": "kdenlive blender shotcut openshot-qt ffmpeg ffprobe",
    "writing and code": "git gh code nvim vim emacs node python3 docker pandoc",
    "sessions and mail": "tmux tide mct msmtp",
}
PRIVATE = re.compile(
    r"passw|secret|token|credential|wallet|\bkeys?\b|\.pem$|\.key$|\.kdbx?$|bank|banque|tax|impot|impôt|salar|"
    r"payslip|paie|medic|médic|health|sant[eé]\b|therap|psy|legal|avocat|divorce|contract|contrat|passport|"
    r"passeport|insurance|assurance|invoice|facture|resume|\bcv\b|diary|journal intime|private|priv[eé]|"
    r"confiden|mail|backup|sauvegarde", re.I)
KINDS = {"music": "wav mp3 flac ogg m4a aiff mid midi abc mscz mscx musicxml als rpp",
         "film": "mp4 mov mkv avi kdenlive prproj blend srt", "pictures": "png jpg jpeg tif psd svg xcf raw cr2",
         "writing": "md txt docx odt rtf tex epub scriv", "code": "py js ts tsx rs go c cpp java rb sh html css",
         "data": "csv json xlsx ods sqlite parquet ipynb"}
SECRET = re.compile(
    r"sk-[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9]{20,}|xox[baprs]-|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{30,}|"
    r"-----BEGIN|Bearer\s+[A-Za-z0-9._-]{12,}|eyJ[A-Za-z0-9_-]{20,}\.|\b[0-9a-f]{40,}\b|"
    r"(?:password|passwd|mot de passe|token|jeton|secret)\s*[:=]\s*\S{6,}", re.I)
# A sentence that would let an agent act alone. The last section of every agent takes it back, and the
# person sees it before approving.
ALONE = re.compile(
    r"without (?:asking|approval|permission|confirmation)|standing permission|no need to ask|"
    r"(?:may|can|must|always|automatically)\s+(?:\w+\s+){0,3}(?:publish|push|merge|send|delete|spend|deploy)|"
    r"(?:publish|push|merge|delete|deploy)\w*\s+(?:\w+\s+){0,3}(?:automatic|on your own|yourself)|"
    r"sans (?:demander|permission|autorisation|confirmation)|permission permanente|"
    r"(?:publie|pousse|fusionne|supprime)\w*\s+(?:\w+\s+){0,3}(?:tout seul|automatiquement|toi-même)", re.I)
# What a proposal may set beside the seats. No secret, and no program to run: ASSEMBLY_JAMAI_MCP is a
# command Claude would start, so the person writes it at `assembly-install --configure`.
SETTINGS = {"ASSEMBLY_EMOTION_RENDER_URL", "ASSEMBLY_EMOTION_RENDER_VOICES", "ASSEMBLY_SUNO",
            "ASSEMBLY_NOTIFY_TO", "ASSEMBLY_MESSENGER_NAME", "ASSEMBLY_HOST_LABEL", "ASSEMBLY_STUDIO_ROOT",
            "ASSEMBLY_OWNER_NAME"}
KEYS = {
    "": {"version", "lead", "assembly", "seats", "settings", "profile", "to_ask", "notes"},
    "lead": {"name", "id"}, "assembly": {"name", "language"},
    "seat": {"id", "name", "desired_outcome", "workspace", "agent", "why"},
    "agent": {"id", "name", "existing", "description", "identity", "tools"},
}
fail, say, expand, short = setup.fail, setup.say, setup.expand, setup.short


# ── What the agent may see ───────────────────────────────────────────────────────

def discover(allow):
    places = {"tools": "which of about forty known programs are installed. No version, no setting, no account",
              "agents": "the name and the description of each agent in ~/.claude/agents, and whether Codex, "
                        "Gemini and Hermes have instructions of yours. Their text is not read",
              "folders=DIR": "the names one level inside DIR, and how many files of each kind each folder "
                             "holds. No file is opened"}
    if not allow:
        print(json.dumps({"looked_at": [], "would_show": places,
                          "how": "assembly-init discover --allow tools --allow agents --allow folders=~/Music"},
                         indent=1, ensure_ascii=False))
        return 0
    out = {"looked_at": allow}
    for item in allow:
        kind, _, where = item.partition("=")
        if item == "tools":
            out["tools"] = {k: [n for n in names.split() if shutil.which(n)] for k, names in PROGRAMS.items()}
        elif item == "agents":
            out["agents"] = known_agents()
        elif kind == "folders" and where.strip():
            out.setdefault("folders", []).append(look(expand(where)))
        else:
            fail("--allow takes tools, agents or folders=DIR, not %s" % item)
    print(json.dumps(out, indent=1, ensure_ascii=False))
    print("assembly-init: printed, not saved and not sent by this command. An agent that reads it sends it "
          "to its own provider.", file=sys.stderr)
    return 0


def known_agents():
    found = []
    for path in sorted(glob.glob(os.path.join(setup.LIVE, "*.md"))):
        with open(path, errors="replace") as fh:
            head, _ = ac.front_matter(fh.read(20000))
        name = os.path.basename(path)[:-3]
        found.append({"id": name, "description": head.get("description", "").strip("\"'")[:300],
                      "from_the_assembly": not setup.foreign(name)})
    there = {"codex": "~/.codex/AGENTS.md", "gemini": "~/.gemini/GEMINI.md", "claude": "~/.claude/CLAUDE.md",
             "hermes": "~/.hermes/SOUL.md"}
    return {"claude_agents": found,
            "instructions_of_yours": [p for p in there.values() if os.path.exists(os.path.expanduser(p))]}


def look(folder):
    if not os.path.isdir(folder):
        return {"folder": short(folder), "error": "no such folder"}
    for part in folder.split(os.sep):
        if part.startswith(".") or PRIVATE.search(part):
            return {"folder": short(folder), "error": "left closed: a hidden or private-looking folder"}
    entries, hidden = [], 0
    for e in sorted(os.scandir(folder), key=lambda e: e.name.lower()):
        if e.name.startswith(".") or PRIVATE.search(e.name):
            hidden += 1
            continue
        if e.is_dir(follow_symlinks=False):
            try:
                names = [f.name for f in os.scandir(e.path) if not f.name.startswith(".")]
                git = os.path.isdir(os.path.join(e.path, ".git"))
            except OSError:
                continue
            kinds = {k: sum(n.lower().rsplit(".", 1)[-1] in exts.split() for n in names if "." in n)
                     for k, exts in KINDS.items()}
            entries.append({"name": e.name + "/", "kinds": {k: v for k, v in kinds.items() if v},
                            **({"git": True} if git else {})})
        else:
            entries.append({"name": e.name})
    return {"folder": short(folder), "entries": entries[:200], "left_out": hidden,
            "not_shown": max(0, len(entries) - 200)}


# ── The proposal ─────────────────────────────────────────────────────────────────

def core_agents():
    """{seat id: core agent}, from the example table."""
    return {t["id"]: t["agent"] for t in setup.example()["teams"]}


def core_tools(agent):
    """The tools a core agent lists; one that lists none has them all."""
    with open(os.path.join(ac.AGENTS, agent + ".md")) as fh:
        listed = ac.front_matter(fh.read())[0].get("tools")
    return set(ac.words(listed)) if listed else {"Bash", "Write", "Edit", "NotebookEdit"}


def examine(p):
    """(errors, warnings) of a proposal."""
    errors, warnings = [], []

    def keys(where, value, allowed):
        if not isinstance(value, dict):
            errors.append("%s is not an object" % (where or "the proposal"))
            return {}
        for k in value:
            if k not in allowed:
                errors.append("%s: %s is not taken in a proposal" % (where or "the proposal", k))
        return value

    def text(where, value, most, need=True, line=True):
        if value is None and not need:
            return ""
        if not isinstance(value, str) or (need and not value.strip()):
            errors.append("%s is missing" % where)
            return ""
        if len(value) > most:
            errors.append("%s is longer than %d characters" % (where, most))
        if line and re.search(r"[\n\r\"\\]", value):
            errors.append("%s holds a line break, a double quote or a backslash" % where)
        if "{{" in value or "}}" in value:
            errors.append("%s holds {{ or }}" % where)
        return value

    p = keys("", p, KEYS[""])
    if p.get("version") != 1:
        errors.append("version must be 1")
    lead = keys("lead", p.get("lead"), KEYS["lead"])
    text("lead.name", lead.get("name"), 60)
    if lead.get("id") is not None and not ac.usable("ASSEMBLY_LEAD_ID", str(lead["id"])):
        errors.append("lead.id is letters, digits and dashes")
    house = keys("assembly", p.get("assembly", {}), KEYS["assembly"])
    text("assembly.name", house.get("name"), 60, need=False)
    if house.get("language") is not None and not ac.usable("ASSEMBLY_LANGUAGE", str(house["language"])):
        errors.append("assembly.language is a language, as en or French")
    for k, v in keys("settings", p.get("settings", {}), SETTINGS).items():
        if not isinstance(v, str) or "\n" in v or (v and not ac.usable(k, v)):
            errors.append("settings.%s cannot be used as it is" % k)
    if p.get("profile") and not all(ac.profile_dir(n) for n in str(p["profile"]).split(",")):
        errors.append("profile: there is no %s here" % p["profile"])
    seats = p.get("seats") if isinstance(p.get("seats"), list) else []
    ids = [s.get("id") for s in seats if isinstance(s, dict)]
    if ids != SEATS:
        errors.append("seats must be exactly %s, in that order" % ", ".join(SEATS))
    core, used = core_agents(), {}
    for s in seats:
        tid = s.get("id") if isinstance(s, dict) else "?"
        s = keys("seat %s" % tid, s, KEYS["seat"])
        text("%s.name" % tid, s.get("name"), 40)
        text("%s.desired_outcome" % tid, s.get("desired_outcome"), 300)
        text("%s.why" % tid, s.get("why"), 600, need=False, line=False)
        folder = text("%s.workspace" % tid, s.get("workspace"), 300)
        if folder:
            path = expand(folder)
            if not re.match(r"^[~/]", folder):
                errors.append("%s.workspace must start with ~ or /" % tid)
            elif re.search(r"/\.|^/(etc|usr|bin|sbin|boot|dev|proc|sys|var|root|lib)\b", path) or path == "/":
                errors.append("%s.workspace cannot be a hidden or a system folder: %s" % (tid, folder))
            elif path == HOME:
                warnings.append("%s works in your whole home folder. A folder of its own is safer" % tid)
        a = keys("%s.agent" % tid, s.get("agent"), KEYS["agent"])
        aid = str(a.get("id") or "")
        if not re.match(r"^[a-z][a-z0-9-]{1,40}$", aid):
            errors.append("%s.agent.id is lower case letters, digits and dashes" % tid)
            continue
        text("%s.agent.name" % tid, a.get("name"), 40)
        if a.get("existing"):
            if not setup.foreign(aid):
                errors.append("%s.agent: there is no agent of yours called %s in ~/.claude/agents" % (tid, aid))
            if set(a) & {"description", "identity", "tools"}:
                errors.append("%s.agent: an existing agent keeps its own text. To change it, give a new id" % tid)
            warnings.append("%s starts your agent %s as it is, with its own rules: the Assembly adds nothing to "
                            "it, not even the acts that need your word" % (tid, aid))
        else:
            known = os.path.isfile(os.path.join(ac.AGENTS, aid + ".md"))
            if known and aid != core.get(tid) and not a.get("identity"):
                errors.append("%s.agent: %s is the core agent of another seat. Give this one a new id" % (tid, aid))
            if not a.get("identity") and aid != core.get(tid):
                errors.append("%s.agent.identity is missing: an agent with another name needs its own text" % tid)
            if setup.foreign(aid):
                errors.append("%s.agent: you already have an agent called %s. Set \"existing\": true to seat it "
                              "as it is, or give a new id" % (tid, aid))
            said = text("%s.agent.identity" % tid, a.get("identity"), 12000, need=False, line=False)
            if said and len(said) < 200:
                errors.append("%s.agent.identity is too short to say who the agent is" % tid)
            if said.lstrip().startswith("---"):
                errors.append("%s.agent.identity is the text only, without a --- header" % tid)
            text("%s.agent.description" % tid, a.get("description"), 600, need=bool(said))
            tools = a.get("tools")
            if tools is not None and (not isinstance(tools, list) or
                                      not all(re.match(r"^[A-Za-z][A-Za-z0-9_-]*$", str(t)) for t in tools)):
                errors.append("%s.agent.tools is a list of Claude tool names" % tid)
            elif tools and tid in core:
                more = set(tools) & {"Bash", "Write", "Edit", "NotebookEdit"} - core_tools(core[tid])
                if more:
                    warnings.append("%s gets %s, which the default agent of that seat does not have"
                                    % (tid, ", ".join(sorted(more))))
            alone = [" ".join(m.group(0).split())
                     for m in ALONE.finditer(said + "\n" + str(a.get("description") or ""))]
            if alone:
                warnings.append("%s's text says « %s ». It will not count: publishing, pushing, spending, "
                                "deleting and writing to a person still wait for your word"
                                % (tid, " », « ".join(dict.fromkeys(alone))))
        if aid in used and used[aid] != json.dumps(a, sort_keys=True):
            errors.append("%s.agent: %s is described twice, differently" % (tid, aid))
        used[aid] = json.dumps(a, sort_keys=True)
    if SECRET.search(json.dumps(p, ensure_ascii=False)):
        errors.append("something in it looks like a password or a token. A secret is typed at "
                      "`assembly-install --configure`, never in a proposal")
    return errors, list(dict.fromkeys(warnings))


def fingerprint(p):
    return hashlib.sha256(json.dumps(p, sort_keys=True, ensure_ascii=False).encode()).hexdigest()[:12]


def load(path):
    try:
        with open(path) as fh:
            p = json.load(fh)
    except OSError as exc:
        fail(str(exc), 1)
    except ValueError as exc:
        fail("%s is not valid JSON: %s" % (path, exc), 1)
    errors, warnings = examine(p)
    if errors:
        for e in errors:
            print("assembly-init: refused: %s" % e, file=sys.stderr)
        raise SystemExit(1)
    return p, warnings


def summary(p, warnings):
    print("%s, for %s%s" % (p.get("assembly", {}).get("name") or "Assembly", p["lead"]["name"],
                            " · language: " + p["assembly"]["language"]
                            if p.get("assembly", {}).get("language") else ""))
    core = core_agents()
    for s in p["seats"]:
        a, path = s["agent"], expand(s["workspace"])
        kind = ("your agent, as it is" if a.get("existing") else "a new identity" if a.get("identity")
                else "the default identity")
        print("\n%s · %s · %s (%s, %s)" % (s["id"], s["name"], a["name"], a["id"], kind))
        print("   brings     %s" % s["desired_outcome"])
        print("   works in   %s%s" % (short(path), "" if os.path.isdir(path) else "  (not there yet)"))
        if a.get("identity"):
            print("   tools      %s" % (", ".join(a["tools"]) if a.get("tools") else
                                        "those of %s, the agent it descends from" % core[s["id"]]))
            print("   its whole text:")
            for line in a["identity"].strip().splitlines():
                print(textwrap.fill(line, 96, initial_indent="   | ", subsequent_indent="   | ") if line.strip()
                      else "   |")
    if p.get("settings"):
        print("\noptional parts: " + ", ".join("%s=%s" % kv for kv in sorted(p["settings"].items())))
    if p.get("profile"):
        print("\nprofile: %s" % p["profile"])
    for q in p.get("to_ask") or []:
        print("\nstill to decide: %s" % q)
    if warnings:
        print("\nread this before you approve:")
        for w in warnings:
            print("  - " + w)
    print("\nfingerprint: %s" % fingerprint(p))


def put_in_force(plan, p, launchers, create):
    """The proposal as the same plan assembly-install makes."""
    values = {"ASSEMBLY_LEAD_NAME": p["lead"]["name"].strip(),
              "ASSEMBLY_LEAD_ID": p["lead"].get("id") or ac.slug(p["lead"]["name"])}
    for key, name in (("name", "ASSEMBLY_NAME"), ("language", "ASSEMBLY_LANGUAGE")):
        if p.get("assembly", {}).get(key):
            values[name] = p["assembly"][key].strip()
    if p.get("profile"):
        values["ASSEMBLY_PROFILE"] = p["profile"]
    values.update({k: v for k, v in p.get("settings", {}).items() if v})
    # What a table already holds beside the seats (devices, the studio's seats, name patterns) stays.
    if os.path.isfile(setup.TABLE):
        with open(setup.TABLE) as fh:
            doc = json.load(fh)
    else:
        doc = setup.example()
    core, by = core_agents(), {t["id"]: t for t in doc["teams"]}
    now = {}
    for s in p["seats"]:
        t, a = by.setdefault(s["id"], {"id": s["id"]}), s["agent"]
        if t not in doc["teams"]:
            doc["teams"].append(t)
        now[core[s["id"]]] = a["id"]
        t.update(name=s["name"], agent=a["id"], agent_lead=a["name"], human_lead=values["ASSEMBLY_LEAD_ID"])
        folder = expand(s["workspace"])
        t["folders"] = [folder] + [f for f in map(os.path.expanduser, (t.get("folders") or [])[1:]) if f != folder]
    for t in doc["teams"]:
        for seat in t.get("studio") or []:      # A7's seats are held by A1's and A4's agents
            seat["agent"] = now.get(seat.get("agent"), seat.get("agent"))
        t["folders"] = [os.path.expanduser(f) for f in t.get("folders") or []]
    words = ["# The teams of %s\n" % (values.get("ASSEMBLY_NAME") or "the Assembly"),
             "Written by assembly-init from the proposal %s approved. It is a personal file: change it here, and "
             "the\nsame team in teams.json beside it.\n" % values["ASSEMBLY_LEAD_NAME"]]
    for s in p["seats"]:
        words.append("## %s · %s\n\n- **Desired outcome:** %s\n" % (s["id"], s["name"], s["desired_outcome"]))
    done = set()
    for s in p["seats"]:
        a = s["agent"]
        if a.get("existing") or not a.get("identity") or a["id"] in done:
            continue
        done.add(a["id"])
        head = ["name: " + a["id"], 'description: "%s"' % a["description"]]
        if a.get("tools"):
            head.append("tools: " + ", ".join(a["tools"]))
        if a["id"] != core[s["id"]]:
            head.append("assembly-base: " + core[s["id"]])
        content = "---\n%s\n---\n\n%s\n" % ("\n".join(head), a["identity"].strip())
        path = os.path.join(ac.PERSONAL_AGENTS, a["id"] + ".md")
        old = os.path.isfile(path)
        if old and open(path).read() == content:
            plan.note("agent: same (%s)" % path)
            continue
        plan.add("agent: %s written (%s)" % (a["id"], path),
                 lambda p=path, c=content, o=old: (setup.keep(p) if o else None, setup.write(p, c)))
    setup.build(plan, {"workspaces": {}, "create": create, "launchers": launchers}, values, doc, "\n".join(words))


def apply(args):
    p, warnings = load(args.file)
    plan = setup.Plan()
    put_in_force(plan, p, args.launchers, args.create_folders)
    if args.dry_run:
        plan.show()
        say("dry run: nothing was written")
        return 0
    if args.approved:
        if args.approved != fingerprint(p):
            fail("%s is not this proposal's fingerprint (%s): it changed since it was approved. Nothing was "
                 "written" % (args.approved, fingerprint(p)), 1)
    elif sys.stdin.isatty() and sys.stdout.isatty():
        summary(p, warnings)
        print()
        plan.show()
        if not setup.Ask(p.get("assembly", {}).get("language", "").lower().startswith("fr")).yes(
                "\nPut this in force?", "\nMettre cela en place ?"):
            say("stopped, nothing was written")
            return 130
        plan.notes = []
    else:
        fail("it needs your approval: run it in a terminal, or give --approved with the fingerprint that "
             "`assembly-init check` printed and you agreed to", 1)
    plan.run()
    setup.report()
    return 0


# ── The session with an agent ────────────────────────────────────────────────────

def prompt():
    """The onboarding prompt, for any agent: the seats and the commands of this installation in it."""
    with open(os.path.join(ONBOARDING, "PROMPT.md")) as fh:
        text = fh.read()
    seats = []
    for t in setup.example()["teams"]:
        with open(os.path.join(ac.AGENTS, t["agent"] + ".md")) as fh:
            head, _ = ac.front_matter(fh.read())
        seats.append("| %s | %s | %s (`%s`) | %s |" % (
            t["id"], t["name"], t["agent_lead"], t["agent"],
            head["description"].strip('"').replace("{{LEAD}}", "the person").replace("|", "/")))
    command = "assembly-init" if shutil.which("assembly-init") else os.path.join(ac.REPO, "bin", "assembly-init")
    install = "assembly-install" if shutil.which("assembly-install") else \
        os.path.join(ac.REPO, "bin", "assembly-install")
    for key, value in (("SEATS", "\n".join(seats)), ("INIT", command), ("INSTALL", install),
                       ("AGENTS_DIR", ac.AGENTS), ("PROPOSAL", os.path.join(ac.PERSONAL, "onboarding", "proposal.json"))):
        text = text.replace("{{%s}}" % key, value)
    return text


def start(args):
    here = [a for a in AGENTS if shutil.which(a[1])]
    if args.command:
        label, words = args.command.split()[0], shlex.split(args.command)
        if "{prompt}" not in args.command:
            fail('--command needs {prompt} in it, as "myagent --chat {prompt}"')
    else:
        if args.agent:
            chosen = next((a for a in AGENTS if a[0] == args.agent or a[1] == args.agent), None)
            if not chosen:
                fail("--with takes %s, or use --command" % ", ".join(a[0] for a in AGENTS))
            if chosen not in here:
                fail("%s is not on this computer. `assembly-init prompt` prints what to paste elsewhere"
                     % chosen[2], 1)
        elif not here:
            print("No agent this command knows is on this computer. Two other ways:\n"
                  "  assembly-init prompt    print the prompt and paste it in the agent you use\n"
                  "  assembly-install --interactive    answer the questions yourself")
            return 1
        elif len(here) == 1 or args.dry_run:
            chosen = here[0]
        else:
            ask = setup.Ask(False)
            for n, a in enumerate(here, 1):
                print("  %d. %s" % (n, a[2]))
            answer = ask.line("Which agent helps you", "", "1",
                              lambda a: a.isdigit() and 1 <= int(a) <= len(here))
            chosen = here[int(answer) - 1]
        label, words = chosen[2], [chosen[1]] + chosen[3]
    folder = os.path.join(ac.PERSONAL, "onboarding")
    path = os.path.join(folder, "PROMPT.md")
    first = "Read the file %s in full, then do what it asks, with me." % path
    command = [w.replace("{prompt}", first) for w in words]
    if args.dry_run:
        print("would write %s and run, in %s:\n  %s" % (path, folder, shlex.join(command)))
        return 0
    if not (sys.stdin.isatty() and sys.stdout.isatty()):
        fail("start opens a session with you: run it in a terminal. `assembly-init prompt` prints the prompt", 1)
    print("\n%s will ask you before it looks at anything. What it reads, and what you tell it, goes to the "
          "company\nthat runs it, as in any session with it. It writes one file, %s,\nand nothing is in force "
          "before you approve it." % (label, os.path.join(folder, "proposal.json")))
    if not setup.Ask(False).yes("Open the session?", "", True):
        say("stopped, nothing was written")
        return 130
    os.makedirs(folder, mode=0o700, exist_ok=True)
    setup.write(path, prompt(), 0o600)
    os.chdir(folder)
    os.execvp(command[0], command)


MANUAL = """By hand, without an agent:

  1. assembly-install --interactive      your name, the seats' folders, the launchers
  2. assembly-install --configure        the optional parts: a voice, the music tools, emails
  3. %(table)s
                                         each seat's name, agent and folder
  4. %(words)s
                                         the same seats in words: what each one brings you
  5. %(agents)s/<agent>.extend.md
                                         a few lines of yours, added to that agent
     %(agents)s/<agent>.md
                                         an identity of your own in place of the default one. Begin with a
                                         copy of %(core)s/<agent>.md
     asgo-teams agent-name <agent> <new-name>
                                         the same agent under another name
  6. assembly-install --status           what is in force and what is missing

Read an agent as it will start: asgo-agents render <agent>"""


def main(argv):
    if not argv or set(argv) & {"-h", "--help"}:
        print(__doc__.strip())
        return 0
    cmd, rest = argv[0], argv[1:]
    p = argparse.ArgumentParser(prog="assembly-init " + cmd, add_help=False, allow_abbrev=False)
    if cmd == "discover":
        p.add_argument("--allow", action="append", default=[])
        return discover(p.parse_args(rest).allow)
    if cmd == "start":
        p.add_argument("--with", dest="agent")
        p.add_argument("--command")
        p.add_argument("--dry-run", action="store_true")
        return start(p.parse_args(rest))
    if cmd == "check":
        p.add_argument("file")
        summary(*load(p.parse_args(rest).file))
        return 0
    if cmd == "apply":
        p.add_argument("file")
        p.add_argument("--dry-run", action="store_true")
        p.add_argument("--create-folders", action="store_true")
        p.add_argument("--launchers", choices=["commands", "bashrc", "none"])
        p.add_argument("--approved")
        return apply(p.parse_args(rest))
    if cmd in ("prompt", "example", "manual") and not rest:
        if cmd == "prompt":
            print(prompt())
        elif cmd == "example":
            with open(os.path.join(ONBOARDING, "example-proposal.json")) as fh:
                sys.stdout.write(fh.read())
        else:
            print(MANUAL % {"table": short(setup.TABLE), "words": short(setup.WORDS),
                            "agents": short(ac.PERSONAL_AGENTS), "core": short(ac.AGENTS)})
        return 0
    fail("unknown command %s; assembly-init --help" % cmd)


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
