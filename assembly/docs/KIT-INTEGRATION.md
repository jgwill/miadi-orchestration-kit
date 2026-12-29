# G.Music Assembly team layer in this kit

`assembly/` is the canonical, portable home of the G.Music Assembly team layer in this repository. It carries the launchers, team and agent templates, notification and trace tools, Hermes seat contract, Sugi handoff boundary, questions-and-answers service, and the ASGO flow documentation.

## Load-bearing invariant

**A personal host supplies identity, paths, credentials, and recipients; the repository supplies reusable behavior.**

`config.example` and `teams/*.example.*` are templates only. Keep local configuration outside the checkout. Do not put a recipient address, credential, personal folder, private host, or conversation identifier into a tracked file.

## Install

Requirements: Node.js 22 or newer, npm, Bash, tmux, and a personal `mct`/Miadi setup appropriate to the host.

For the published command package:

```bash
npm install -g @gmusicassembly/asgo
assembly-install
```

For a checkout of this kit, install the `assembly/` package globally instead:

```bash
npm install -g ./assembly
assembly-install
```

On a Miadi host, the optional Debian package `miadi-assembly` (`packages/miadi/deb/`) carries the published release 0.1.0 with the kit's private Node (`miadi-node`), so the host needs no Node or npm of its own:

```bash
sudo apt install miadi-assembly
assembly-install
```

That release has the seats A1 to A6. The A7 studio is in this folder only, until a release carries it: a host that wants A7 installs the checkout. The package does not carry the questions-and-answers service or the tests. Its commands are in `/usr/bin` already, so the `source` line below is for the two npm installs only. Until the maintainers publish it to the apt repository, build it with `bash packages/miadi/deb/build.sh miadi-assembly`.

`assembly-install` seeds missing personal templates, links the host commands, and copies the two Hermes skills. It preserves existing personal configuration and never edits shell startup files. Add this once to the shell configuration yourself, then start a new shell:

```bash
source "$(npm root -g)/@gmusicassembly/asgo/shell/asgo.sh"
```

Copy `config.example` to the local Assembly configuration location named by `assembly-install`, fill only the values required by the agents you use, and keep that local file untracked. Review the generated personal team table before a real launch.

The command family is stable:

| command | runner | session title form |
|---|---|---|
| `asgo` | Claude Code | `<team>-<session>` |
| `asgox` | Codex | `<team>X-<session>` |
| `asgoh` | Hermes | `<team>H-<session>` |
| `asgo-studio` | the A7 studio, called by `asgo A7` | `A7-<session>-<seat>` |
| `asgo-trace` | inspection | reads the session trace; it does not launch a seat |

Use the runner that the human authorized. A dry run is the first check for a new host:

```bash
asgoh A4 example --dry-run
```

For the A7 studio, `asgo A7 example --dry-run` prints the five sessions it would open. The seats call the lead by `ASSEMBLY_LEAD_NAME`, and with no such name in the local configuration nothing opens.

The team catalog stays personal, not repository-global. See `teams/README.example.md` before replacing its example folders with the host's own folders.

## One session: ask to archive

The lifecycle is intentionally a trace, not a chain of opaque launches:

1. **Ask.** Preserve the human's words in the primer or mission brief, including the origin-prompt section when one exists.
2. **Launch.** `asgo`, `asgox`, or `asgoh` opens the named team seat in its configured working folder and records the runner handle.
3. **tmux.** The named tmux session is the machine-visible seat. It is the object a host checks before it claims a seat is alive.
4. **Bell.** `asgo-notify` records the seat and sends the notification when a recipient is configured; `asgo-watch` is the safety check.
5. **Side chat.** Sugi binds one conversation to the session name. The opening carries the seat handle and the human's origin prompt, not a paraphrase.
6. **Picture and voice.** The responsible agent's identity and, where consented, its audio introduction accompany the side chat. Voice configuration and credentials remain local.
7. **Follow-up.** The designated watcher verifies the live seat and writes evidence into the same conversation at the agreed cadence.
8. **Report.** The seat writes its report under the mission brief folder. `email-notify` sends the verified completion receipt to Sugi; it does not publish or merge work.
9. **Archive.** The archive holds the conversation export, trace, report hash, and origin-prompt record. A public page, if any, is a later view of that record and needs separate human authorization.

`docs/ASGO-FLOW.md` is the detailed evidence model. The session name is its binding key: registry line, primer, runner handle, side chat, report, and archive must all name the same seat.

## Verification

Run the Assembly test suite from this directory before changing launch behavior:

```bash
for test in tests/*.sh; do bash "$test"; done
python3 questions-reponses/tests/test_questions_reponses.py
```

The tests use made-up recipients and temporary homes. They must not require a real mailbox, a real team folder, an external launch, or credentials.

## Integration report

The source snapshot, import boundary, validation commands, and deferred decisions for this import are recorded in [`reports/2026-12-22-assembly-into-kit.md`](reports/2026-12-22-assembly-into-kit.md), and those of the A7 studio in [`reports/2026-12-28-a7-into-kit.md`](reports/2026-12-28-a7-into-kit.md). Keep later changes in this subtree, with the same personal-data boundary, rather than recreating a parallel Assembly repository.
