#!/usr/bin/env python3
"""Store the version of a film that was checked, and write its address in the film's record.

    store_version.py WORKSPACE [--version vN] [--file RENDER] [--by WHO] [--dry-run]

WORKSPACE is film/<folder>/ of an episode, with its film.json (schema miadi.film.v1). Without --version, the
version in force. The step after a version is checked, and before its episode is said to hold it:

  1. the film's name can be an address, the version is in film.json, its state is "checked", and it is not stored yet
  2. the render's sha256 is the one film.json holds for it under made[]
  3. `miadi-media put --nature rendering` stores the file (its host is the one that keeps the media door: gaia)
  4. versions[].media in film.json takes the miadi-media: address, and nothing else in the file changes

film.json is the one place a film's address is written: a film has no entry under media: in episode.yaml.
Prints the address a person signed in to Miadi opens. Commits nothing: it prints the command.
Exit 0 stored, or already stored. Exit 1 refused, with the reason. Stdlib only, Python 3.8.
"""
import argparse
import hashlib
import json
import os
import re
import subprocess
import sys
import unicodedata

DOOR = "https://media.sanctuaireagentique.com"
# What the media door, the site and the connector read as a name in an address (PIECE_NAME in jgwill/Miadi).
NAME = re.compile(r"[a-z0-9][a-z0-9-]{0,79}")


class Refused(Exception):
    pass


def written(record):
    """film.json as film.py writes it."""
    return json.dumps(record, ensure_ascii=False, indent=1) + "\n"


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for block in iter(lambda: f.read(1 << 20), b""):
            h.update(block)
    return h.hexdigest()


def plain(name):
    """The nearest name an address can hold, or an empty text when nothing of it can."""
    letters = unicodedata.normalize("NFD", name.lower().replace("œ", "oe").replace("æ", "ae"))
    letters = "".join(c for c in letters if not unicodedata.combining(c))
    return re.sub("[^a-z0-9]+", "-", letters).strip("-")[:80].rstrip("-")


def store(args):
    workspace = os.path.realpath(args.workspace)
    record_path = os.path.join(workspace, "film.json")
    if not os.path.isfile(record_path):
        raise Refused(f"{workspace} has no film.json. WORKSPACE is film/<folder>/ of the episode.")
    with open(record_path, encoding="utf-8") as f:
        before = f.read()
    film = json.loads(before)
    if film.get("schema") != "miadi.film.v1":
        raise Refused(f"film.json names the schema {film.get('schema')}, and this script writes miadi.film.v1.")
    if written(film) != before:
        raise Refused("film.json is not laid out as film.py writes it, so writing it would change more than one line. Nothing was stored.")
    episode = os.path.basename(os.path.dirname(os.path.dirname(workspace)))
    number = re.search(r"episode-(\d+)", episode)
    if not number:
        raise Refused(f"{workspace} is not film/<folder>/ of an episode.")

    if not NAME.fullmatch(film["name"]):
        nearest = plain(film["name"])
        raise Refused(f'film.json names this film "{film["name"]}", and an address cannot hold that name. It holds lowercase letters without accents, digits and hyphens, 80 at most. '
                      + (f'Write "name": "{nearest}" there' if nearest else "Give it such a name there") + ", then run this again. Nothing was stored.")

    name = args.version or (film.get("in_force") or {}).get("version")
    version = next((v for v in film.get("versions", []) if v.get("version") == name), None)
    if not version:
        raise Refused(f"film.json has no version {name}. It has {', '.join(v['version'] for v in film.get('versions', [])) or 'none'}.")
    opens = f"{os.environ.get('MIADI_MEDIA_DOOR_URL', DOOR).rstrip('/')}/{int(number.group(1))}/{film['name']}/{name}"
    if version.get("media"):
        print(f"already stored: {version['media']}\nopens at {opens}")
        return
    if version.get("state") != "checked":
        raise Refused(f"{name} is {version.get('state')}, not checked. Only a checked version is stored.")

    render = version.get("render")
    made = next((m for m in reversed(film.get("made", [])) if render and m.get("path") == render), None)
    if not made or not made.get("sha256"):
        raise Refused(f"film.json holds no sha256 for the render of {name}, so nothing says which file was checked.")
    path = os.path.realpath(args.file) if args.file else os.path.join(workspace, render)
    if not os.path.isfile(path):
        raise Refused(f"{path} is not on this host. It was made on {made.get('host', 'a host film.json does not name')}. Copy it here and give it with --file: its sha256 is {made['sha256']}.")
    digest = sha256(path)
    if digest != made["sha256"]:
        raise Refused(f"{path} is not the render of {name} that was checked: its sha256 is {digest}, and film.json holds {made['sha256']}.")

    title = f"{film.get('title', film['name'])}, {name}"
    command = ["miadi-media", "put", path, "--nature", "rendering", "--stage", "distributed", "--episode", episode,
               "--production", film.get("title", film["name"]), "--title", title, "--json"]
    if args.by:
        command += ["--by", args.by]
    if args.dry_run:
        print(f"would store {path} ({os.path.getsize(path)} bytes) as miadi-media:{digest}\nwould open at {opens}")
        return
    try:
        done = subprocess.run(command, stdout=subprocess.PIPE, stderr=subprocess.PIPE, universal_newlines=True)
    except FileNotFoundError:
        raise Refused("miadi-media is not on this host. It is on gaia, which keeps the media door.")
    if done.returncode:
        raise Refused(f"miadi-media did not store it: {done.stderr.strip()}")
    stored = json.loads(done.stdout)
    if stored.get("address") != f"miadi-media:{digest}" or not stored.get("custodies"):
        raise Refused(f"miadi-media answered {stored.get('address')} with {len(stored.get('custodies') or [])} copies. film.json is unchanged.")

    after = {}
    for key, value in version.items():
        after[key] = value
        if key == "render":
            after["media"] = stored["address"]
    version.clear()
    version.update(after)
    with open(record_path, encoding="utf-8") as f:
        if f.read() != before:
            raise Refused(f"film.json changed while the file was stored. Run this again: {stored['address']} is kept, and storing it twice keeps one object.")
    with open(record_path, "w", encoding="utf-8") as f:
        f.write(written(film))
    print(f"stored {stored['address']}\nopens at {opens}")
    print(f"commit it: git commit -m \"ep{int(number.group(1))}: {film['name']} {name} is stored\" -- '{record_path}'")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("workspace")
    p.add_argument("--version")
    p.add_argument("--file", help="the render, when it is not at the path film.json names")
    p.add_argument("--by", help="who stores it")
    p.add_argument("--dry-run", action="store_true")
    try:
        store(p.parse_args())
    except Refused as reason:
        print(f"refused: {reason}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
