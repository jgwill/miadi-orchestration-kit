"""assembly_config: one host's Assembly settings, read in one place.

Four layers, from the most common to the most personal. A later one wins:

  1. defaults        written here, the same for everyone
  2. a profile       profiles/<name>/profile.conf, when ASSEMBLY_PROFILE names it
  3. the config      ~/.config/assembly/config, KEY=VALUE lines
  4. permissions     ~/.config/assembly/permissions/*.md, see permissions()

A profile may only set the keys of PROFILE_KEYS. It never names a person, an address or
a token, and it never holds a permission: a permission belongs to the person who gave it,
on the host where they gave it.

Used by asgo-agents, asgo-teams, asgo-studio, route-a-turn and assembly_setup. The files
are read, never written, and no value is printed: a missing or unusable key is named, its
value is not.
"""
import glob
import os
import re
import shutil
import socket

HERE = os.path.dirname(os.path.realpath(__file__))
REPO = os.path.dirname(HERE)
PERSONAL = os.environ.get("ASSEMBLY_PERSONAL_DIR") or os.path.expanduser("~/.config/assembly")
CONFIG = os.environ.get("ASSEMBLY_TEAMS_CONFIG") or os.path.join(PERSONAL, "config")
AGENTS = os.environ.get("ASSEMBLY_AGENTS_DIR") or os.path.join(REPO, "agents")
PERSONAL_AGENTS = os.path.join(PERSONAL, "agents")
PERMISSIONS = os.path.join(PERSONAL, "permissions")
INTEGRATIONS = os.path.join(REPO, "integrations")

DEFAULTS = {
    "ASSEMBLY_NAME": "Assembly",
    "ASSEMBLY_MESSENGER_NAME": "the agent that receives the emails",
}
# What a profile may set: how an Assembly is called and which tools it uses.
PROFILE_KEYS = {"ASSEMBLY_NAME", "ASSEMBLY_MESSENGER_NAME", "ASSEMBLY_JAMAI_MCP",
                "ASSEMBLY_SUNO", "ASSEMBLY_STUDIO_ROOT"}
# The values config.example carried in earlier versions. A copy that was never filled in
# is the same as no value.
UNFILLED = {"Your-Name", "your-name", "/path/to/studio-root", "notify-recipient@example.invalid"}
# A value that goes into an agent's header must not be able to end its quotes.
SHAPES = {
    "ASSEMBLY_LEAD_NAME": re.compile(r"^[^\"\\{}]{1,60}$"),
    "ASSEMBLY_LEAD_ID": re.compile(r"^[a-z0-9][a-z0-9_-]{0,59}$", re.I),
    "ASSEMBLY_OWNER_NAME": re.compile(r"^[^\"\\{}]{1,60}$"),
    "ASSEMBLY_NAME": re.compile(r"^[^\"\\{}]{1,60}$"),
    "ASSEMBLY_LANGUAGE": re.compile(r"^[A-Za-z][A-Za-z -]{1,30}$"),
    "ASSEMBLY_MESSENGER_NAME": re.compile(r"^[^\"\\{}]{1,60}$"),
    "ASSEMBLY_EMOTION_RENDER_URL": re.compile(r"^https?://[^\s\"'\\{}]+$"),
    "ASSEMBLY_EMOTION_RENDER_TOKEN": re.compile(r"^[^\s\"'\\{}]+$"),
    "ASSEMBLY_JAMAI_MCP": re.compile(r"^[^\s\"'\\{}]+$"),
}
YES = {"yes", "y", "1", "true", "on", "oui", "o"}


def parse(path):
    """KEY=VALUE lines; # starts a comment; quotes around a value are dropped."""
    conf = {}
    try:
        with open(path) as fh:
            for line in fh:
                line = line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                key, value = line.split("=", 1)
                value = value.strip()
                if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
                    value = value[1:-1]
                conf[key.strip()] = value
    except (FileNotFoundError, NotADirectoryError):
        pass
    return conf


def filled(value):
    """The value, or "" when it is empty or still the template's."""
    value = (value or "").strip()
    return "" if value in UNFILLED else value


def usable(key, value):
    shape = SHAPES.get(key)
    return bool(value) and (shape is None or bool(shape.match(value)))


def slug(name):
    """An id from a name: "Ada L." gives ada-l."""
    import unicodedata
    text = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-") or "lead"


def profile_dir(name):
    """A profile of the person's own first, then one of the repo; None when there is none."""
    if not re.match(r"^[a-z0-9][a-z0-9_-]*$", name):
        return None
    for root in (os.path.join(PERSONAL, "profiles"), os.path.join(REPO, "profiles")):
        if os.path.isdir(os.path.join(root, name)):
            return os.path.join(root, name)
    return None


def profile_names(conf=None):
    conf = parse(CONFIG) if conf is None else conf
    return [p for p in re.split(r"[,\s]+", conf.get("ASSEMBLY_PROFILE", "")) if p]


def profiles(conf=None):
    """[(name, folder)] of the profiles in force; one that does not exist is left out."""
    return [(n, d) for n, d in ((n, profile_dir(n)) for n in profile_names(conf)) if d]


def settings(conf=None):
    """{key: value} after the first three layers. A key with no value is absent."""
    conf = parse(CONFIG) if conf is None else conf
    out = dict(DEFAULTS)
    for _, folder in profiles(conf):
        for key, value in parse(os.path.join(folder, "profile.conf")).items():
            if key in PROFILE_KEYS and filled(value):
                out[key] = filled(value)
    for key, value in conf.items():
        if filled(value):
            out[key] = filled(value)
    for key in ("ASSEMBLY_JAMAI_MCP", "ASSEMBLY_STUDIO_ROOT"):
        if out.get(key):
            out[key] = os.path.expanduser(out[key])
    lead = out.get("ASSEMBLY_LEAD_NAME")
    if lead:
        out.setdefault("ASSEMBLY_LEAD_ID", slug(lead))
        out.setdefault("ASSEMBLY_OWNER_NAME", lead)
    return out


def host(conf=None):
    return (settings() if conf is None else conf).get("ASSEMBLY_HOST_LABEL") or socket.gethostname()


def says_yes(value):
    return (value or "").strip().lower() in YES


def front_matter(text):
    """({key: value}, body) of a Markdown file with a --- header. A value that spans
    lines (a YAML block, as mcpServers) keeps them, without the key's own line."""
    if not text.startswith("---\n"):
        return {}, text
    end = text.find("\n---\n", 3)
    if end == -1:
        return {}, text
    head, key = {}, None
    for line in text[4:end + 1].splitlines():
        m = re.match(r"^([A-Za-z][A-Za-z0-9_-]*):\s?(.*)$", line)
        if m:
            key = m.group(1)
            head[key] = m.group(2).strip()
        elif key:
            head[key] = (head[key] + "\n" + line).lstrip("\n")
    return head, text[end + 5:].lstrip("\n")


def words(value):
    return [w.strip() for w in (value or "").split(",") if w.strip()]


def unmet(requires, conf):
    """What is missing of a "requires" list, in words a person can act on.

      KEY              the key has a usable value
      yes:KEY          the key says yes
      file:KEY         the key names a file that exists
      glob:PATTERN     a file matches (~ is the home)
      command:NAME     the command is on PATH
    """
    missing = []
    for item in words(requires):
        kind, _, what = item.rpartition(":")
        value = conf.get(what, "")
        if kind == "":
            if not usable(what, value):
                missing.append(what + (" (its value cannot be used as it is)" if value else ""))
        elif kind == "yes":
            if not says_yes(value):
                missing.append(what + "=yes")
        elif kind == "file":
            if not usable(what, value) or not os.path.exists(os.path.expanduser(value)):
                missing.append(what + (" (it names a file that is not there)" if value else ""))
        elif kind == "glob":
            if not glob.glob(os.path.expanduser(what)):
                missing.append("a file at " + what)
        elif kind == "command":
            if not shutil.which(what):
                missing.append("the command " + what)
        else:
            missing.append(item)
    return missing


def integrations(conf=None):
    """[{name, label, agents, missing, without, head, body}] of integrations/*.md."""
    conf = settings() if conf is None else conf
    out = []
    for path in sorted(glob.glob(os.path.join(INTEGRATIONS, "*.md")), key=lambda p: p[:-3]):
        name = os.path.basename(path)[:-3]
        if name == "README":
            continue
        with open(path) as fh:
            head, body = front_matter(fh.read())
        out.append({"name": name, "label": head.get("label", name), "head": head, "body": body,
                    "agents": words(head.get("agents")), "without": head.get("without", ""),
                    "missing": unmet(head.get("requires"), conf)})
    return out


def permissions(agent, conf=None):
    """(kept, refused): the standing permissions that count for an agent on this host.

    A permission is a file ~/.config/assembly/permissions/<agent>.<topic>.md with a header
    that says who gave it, on which host and when:

      ---
      granted-by: <ASSEMBLY_LEAD_ID of this host>
      host: <this machine's hostname>
      date: 2026-12-18
      ---
      the permission, in the words the agent reads

    It counts only when both are this host's own, so a folder copied from another machine
    grants nothing here, the same person's included. The hostname is asked of the system, not
    read in the config: a copied config would bring its label along. Nothing in the repo, in a
    profile or in a proposal can hold one. kept is [(topic, head, body)], refused is [(file, reason)].
    """
    conf = settings() if conf is None else conf
    kept, refused = [], []
    for path in sorted(glob.glob(os.path.join(PERMISSIONS, "*.md"))):
        stem = os.path.basename(path)[:-3]
        who, _, topic = stem.partition(".")
        if who != agent:
            continue
        with open(path) as fh:
            head, body = front_matter(fh.read())
        lead = conf.get("ASSEMBLY_LEAD_ID", "")
        reason = None
        if not lead or head.get("granted-by") != lead:
            reason = "granted-by is not this host's lead"
        elif head.get("host") != socket.gethostname():
            reason = "it was given on another host"
        elif not head.get("date"):
            reason = "it has no date"
        elif not body.strip():
            reason = "it says nothing"
        if reason:
            refused.append((path, reason))
        else:
            kept.append((topic or "general", head, body.strip()))
    return kept, refused
