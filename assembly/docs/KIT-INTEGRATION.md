# G.Music Assembly team layer in this kit

`assembly/` is the canonical, portable home of the G.Music Assembly team layer in this repository. It carries the launchers, team and agent templates, notification and trace tools, Hermes seat contract, Sugi handoff boundary, questions-and-answers service, and the ASGO flow documentation.

## Invariant

**A personal host supplies identity, paths, credentials, permissions and recipients. The repository supplies reusable behavior.**

The agents in `agents/` name no person, folder, device or service. `config.example` and `teams/*.example.*` are what a new home starts from. Local configuration stays outside the checkout. Do not put a recipient address, credential, personal folder, private host, standing permission or conversation identifier into a tracked file. [`PORTABILITY-AUDIT.md`](PORTABILITY-AUDIT.md) lists what was personal until 2026-12-29 and where each thing went.

## Install

Requirements: Node.js 22 or newer, npm, Bash, tmux, Python 3 and one engine (Claude Code, Codex or Hermes). A Miadi setup is not needed.

From a checkout of this kit, the way that has the seven seats today:

```bash
npm install -g --install-links ./assembly
assembly-install
```

`--install-links` makes npm install the pinned `mct` too. Without it npm only links the folder.

`assembly-install` asks a few questions on a new home (`--yes` takes the defaults), writes `~/.config/assembly/`, links the commands in `~/.local/bin`, and says for each seat whether it is ready. It never edits a shell startup file unless `--launchers bashrc` is given, keeps what is configured, and keeps a copy of any file it replaces. `assembly-init` does the same setup with an AI agent the person already has: it asks before it looks, proposes, and waits for an approval. Both are described in the [README](../README.md#install).

The published package, `npm install -g @gmusicassembly/asgo`, is still 0.1.0: the seats A1 to A6, with the earlier agents.

On a Miadi host, the optional Debian package `miadi-assembly` (`packages/miadi/deb/`) carries that same release with the kit's private Node (`miadi-node`), so the host needs no Node or npm of its own:

```bash
sudo apt install miadi-assembly
assembly-install
```

It does not carry the questions-and-answers service or the tests. Until the maintainers publish it to the apt repository, build it with `bash packages/miadi/deb/build.sh miadi-assembly`. When a release carries this version, the pin in `packages/miadi/deb/prep/miadi-assembly.packages` moves to it, and the package gains `/usr/bin/assembly-init` with no other change: the wrappers come from the npm package's `bin`.

The command family is stable:

| command | runner | session title form |
|---|---|---|
| `asgo` | Claude Code | `<team>-<session>` |
| `asgox` | Codex | `<team>X-<session>` |
| `asgoh` | Hermes | `<team>H-<session>` |
| `asgo-studio` | the A7 studio, called by `asgo A7` | `A7-<session>-<seat>` |
| `asgo-trace` | inspection | reads the session trace; it does not launch a seat |
| `assembly-install`, `assembly-init` | setup | they open no seat |

Use the runner that the human authorized. A dry run is the first check for a new host:

```bash
asgo A4 example --dry-run
```

`asgox` and `asgoh` take `--dry-run` too. None of them writes a file or opens a session with it.

For the A7 studio, `asgo A7 example --dry-run` prints the five sessions it would open. The seats call the lead by `ASSEMBLY_LEAD_NAME`, and with no such name in the local configuration nothing opens.

The team catalog stays personal, not repository-global. `assembly-install --workspace A6=DIR` or `asgo-teams set-folder A6 DIR` chooses a seat's folder. A seat whose folder is not there asks at its first launch.

## One session: ask to archive

The lifecycle is intentionally a trace, not a chain of opaque launches:

1. **Ask.** Preserve the human's words in the primer or mission brief, including the origin-prompt section when one exists.
2. **Launch.** `asgo`, `asgox`, or `asgoh` opens the named team seat in its configured working folder and records the runner handle.
3. **tmux.** The named tmux session is the machine-visible seat. It is the object a host checks before it claims a seat is alive.
4. **Bell.** `asgo-notify` records the seat and sends the notification when a recipient is configured; `asgo-watch` is the safety check.
5. **Side chat.** On a host with a messenger (`ASSEMBLY_NOTIFY_TO`, `ASSEMBLY_MESSENGER_NAME`; Sugi for the G.Music Assembly), it binds one conversation to the session name. The opening carries the seat handle and the human's origin prompt, not a paraphrase.
6. **Picture and voice.** The responsible agent's identity and, where consented, its audio introduction accompany the side chat. Voice configuration and credentials remain local.
7. **Follow-up.** The designated watcher verifies the live seat and writes evidence into the same conversation at the agreed cadence.
8. **Report.** The seat writes its report under the mission brief folder. `email-notify` sends the verified completion receipt to the messenger; it does not publish or merge work.
9. **Archive.** The archive holds the conversation export, trace, report hash, and origin-prompt record. A public page, if any, is a later view of that record and needs separate human authorization.

`docs/ASGO-FLOW.md` is the detailed evidence model. The session name is its binding key: registry line, primer, runner handle, side chat, report, and archive must all name the same seat.

## Verification

Run the Assembly test suite from this directory before changing launch behavior:

```bash
for test in tests/test_*.sh; do bash "$test"; done
python3 questions-reponses/tests/test_questions_reponses.py
```

The tests use made-up recipients and temporary homes. They must not require a real mailbox, a real team folder, an external launch, or credentials.

## Integration report

The source snapshot, import boundary, validation commands, and deferred decisions for this import are recorded in [`reports/2026-12-22-assembly-into-kit.md`](reports/2026-12-22-assembly-into-kit.md), those of the A7 studio in [`reports/2026-12-28-a7-into-kit.md`](reports/2026-12-28-a7-into-kit.md), and those of the portable core in [`reports/2026-12-29-portable-assembly.md`](reports/2026-12-29-portable-assembly.md). Keep later changes in this subtree, with the same personal-data boundary, rather than recreating a parallel Assembly repository.
