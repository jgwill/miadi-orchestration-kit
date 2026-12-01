#!/usr/bin/env python3
"""Count held credentials in selected local JSONL transcripts. --apply masks their bytes in place.

Pass the native session file or a capture directory as --root. Supply --env-file
to include credentials outside the current environment. Counts and variable names
are printed. Images, configuration, and content-addressed snapshots remain intact.
"""
import argparse
from collections import Counter
from pathlib import Path
import json
import math
import os
import re
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "hooks"))
sys.dont_write_bytecode = True
from secret_print_guard import LINE, is_credential_file, is_credential_name  # noqa: E402

PASSWORD_IN_URL = re.compile(r"://[^/\s:@]*:([^/\s@]+)@")
PLACEHOLDER = re.compile(r"test|fake|example|dummy|sample|fixture|placeholder|redacted|changeme|your[-_]", re.I)


def looks_secret(value, shortest=12):
    if len(value) < shortest or re.search(r"\s", value) or value[0] in "/~.$<{" or "://" in value:
        return False
    if re.fullmatch(r"[a-z]+(?:[-_.][a-z]+)*", value) or re.fullmatch(r"[\d.:]+", value) or PLACEHOLDER.search(value):
        return False
    counts = {c: value.count(c) for c in set(value)}
    return -sum(n / len(value) * math.log2(n / len(value)) for n in counts.values()) >= 3.0


def collect(name, value, held):
    value = value.strip().strip("\"'")
    for m in PASSWORD_IN_URL.finditer(value):
        if looks_secret(m[1], shortest=8):  # postgres://postgres:postgres@ must not blank the word.
            held.setdefault(m[1], name)
    if is_credential_name(name) and looks_secret(value):
        held.setdefault(value, name)


def held_values(env_files):
    held = {}
    for name, value in os.environ.items():
        collect(name, value, held)
    for path in env_files:
        try:
            with open(path, errors="replace") as fh:
                for line in fh:
                    m = LINE.match(line.rstrip("\n"))
                    if m:
                        collect(m[2], m[4], held)
        except OSError:
            pass
    return held


def transcripts(roots):
    for root in map(Path, roots):
        if root.is_symlink():
            continue
        paths = root.rglob("*.jsonl") if root.is_dir() else [root]
        for path in paths:
            if path.suffix == ".jsonl" and path.is_file() and not path.is_symlink() and not is_credential_file(str(path)):
                yield path


def scrub(path, pattern, names, apply):
    counts = Counter()
    with open(path, "r+b" if apply else "rb") as stream:
        before = os.fstat(stream.fileno())
        # Leave a pending partial entry for a later pass. Appends beyond this
        # snapshot belong to the running agent and keep their newer timestamp.
        while stream.tell() < before.st_size:
            start = stream.tell()
            line = stream.readline(before.st_size - start)
            if not line.endswith(b"\n"):
                break
            hits = list(pattern.finditer(line))
            if not hits:
                continue
            masked = pattern.sub(lambda match: b"*" * len(match[0]), line)
            try:
                json.loads(masked)
            except (ValueError, UnicodeError):
                continue
            if apply:
                stream.seek(start)
                if stream.read(len(line)) != line:
                    continue
                stream.seek(start)
                stream.write(masked)
                stream.flush()
            counts.update(names[m[0]] for m in hits)
        if apply and counts and os.fstat(stream.fileno()).st_size == before.st_size:
            os.utime(stream.fileno(), ns=(before.st_atime_ns, before.st_mtime_ns))
    return counts


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply", action="store_true", help="mask matching bytes in place")
    parser.add_argument("--root", action="append", required=True, help="session JSONL file or capture directory")
    parser.add_argument("--env-file", action="append", default=[], help="file containing NAME=value credentials")
    args = parser.parse_args()
    names = {form.encode(): name for value, name in held_values(args.env_file).items()
             for form in (value, json.dumps(value)[1:-1])}
    if not names:
        print("No held credentials to check.")
        return
    pattern = re.compile(b"|".join(map(re.escape, sorted(names, key=len, reverse=True))))
    counts = Counter()
    for path in dict.fromkeys(transcripts(args.root)):
        counts.update(scrub(path, pattern, names, args.apply))
    print("Masked" if args.apply else "Found", sum(counts.values()), "occurrences")
    for name, count in sorted(counts.items()):
        print(name, count)


if __name__ == "__main__":
    main()
