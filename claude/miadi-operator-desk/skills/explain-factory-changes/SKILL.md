---
name: explain-factory-changes
description: Tell a person what is new, changed or installed in the Miadi Factory's packages (apt packages, the npm releases inside them, the kit's plugins) and features, from the point of view that person needs - a technician, or a person with no technical ability. Works on a user's machine with no clone of any repository. Use for "what is new", "upgradable from", "what did the update bring", "what changed in miadi-...", "what do we install", "what is in this package", "can I do X now", "explain it for a non-technical user", "try another perspective".
---

# Explaining what changed in the factory

A person has a version number, or a question about a feature. Find what changed, check what it
needs on their machine, and write the answer from their point of view.

## Where to look

Start on the machine. Go to the public sources for what the machine does not hold.

| Question | Where |
|---|---|
| Which packages are installed or upgradable | `apt list --installed 2>/dev/null \| grep miadi`, `apt list --upgradable 2>/dev/null \| grep miadi`, `apt-cache policy <pkg>` |
| What a package is | `apt-cache show <pkg>` |
| What the installed version carries | `dpkg -L <pkg>` (files and commands). `miadi-chronicle-client` and `miadi-chronicle-server` list their npm releases in `/usr/share/<pkg>/SOURCE` |
| What a pending version carries | download it without installing it, below |
| Every package the factory ships | `packages/miadi/deb/README.md` in jgwill/miadi-orchestration-kit |
| Why a version moved | the history of `packages/miadi/deb/<pkg>` and `packages/miadi/deb/prep/<pkg>.*` in that repository. The commit messages name the issue |
| What an npm release changes | the old and the new release, below |
| What was asked | `gh issue view <n> --repo <owner/repo>` |
| Plugins and their pins | `claude plugin list`, the kit's `.claude-plugin/marketplace.json` and `claude/<plugin>/.mcp.json` |
| What a repository provides | its `.miadi/capabilities.jsonl`, and the skill `repository-capabilities` |

jgwill/miadi-orchestration-kit and jgwill/Miadi are public. Without a clone:

```bash
gh api "repos/jgwill/miadi-orchestration-kit/commits?path=packages/miadi/deb/<pkg>&per_page=10" \
  --jq '.[] | .commit.message'
```

apt publishes no changelog for these packages, so `apt-get changelog` fails.

### A pending version, without installing it

In a new empty folder. No root is needed.

```bash
apt-get download <pkg>=<version>
dpkg-deb -c ./<pkg>_*.deb                      # the files, so the new commands
dpkg-deb --fsys-tarfile ./<pkg>_*.deb | tar -xO ./usr/share/<pkg>/SOURCE   # its npm releases
```

### Two npm releases

`npm view <name> versions`, then `npm pack <name>@<version>` for the old and the new one, each
unpacked in its own folder. Read the difference between the two READMEs first, then
`diff -r -x '*.map' -x '*.d.ts'`. Read the files, do not run them. `miadi-node` carries no
`npm`: without one, the releases are at `https://registry.npmjs.org/<name>`.

### Three version numbers

The installed version, the candidate apt offers (as old as the last `apt update`), and the
`Version:` in `DEBIAN/control` on the kit's `main` can all differ. Answer for the versions the
person asked about. Say so when a newer one exists that apt does not offer yet.

## Before saying the person can do something

- A command or an MCP tool: an assistant that only calls MCP tools cannot run a command.
- Files that must be on the machine. `mkchapter` writes into a local chronicle folder
  (`MIADI_CHRONICLE_ROOT`).
- An account, a token or a service that must be set up.
- What the tool leaves undone. `mkchapter` writes the files and prints the git commands. It
  does not commit.

What has to be set up becomes item `R1`.

## Point of view

| The person | Write |
|---|---|
| shows terminal output or uses command names | the technician's view: versions, commands, flags, issue references |
| has no technical ability, or the install is for such a person | what they see, what they can say to their assistant, what stays the same, what someone must set up. No command names, flags, file names, version numbers or issue numbers |
| asks for another point of view | the whole answer again from it, not notes added to the previous one |

When the view is not the technician's, the first line names it: who the reader is and what
they do with the product.

The facts do not change between views. Neither do their codes.

## Format

1. The first line says the one change that matters most to this reader.
2. One `###` item per change, coded `F1`, `F2`, …, with a blank line between items, each under
   55 words or under the limit the person gives.
3. What is not in the update is its own item, only when the reader would expect it to be.
4. `R1`, what has to be set up first, comes last.
5. Say what was checked and what was not tried, in words the reader knows.

[The first case](example-chronicle-client-0.1.9.md) has both views of one update.

## In a desk session

With `MIADI_ORCHESTRATION_KIT_ROOT` set, record the question as `operator-desk` says. On a
user's machine there is no ledger: answer, and record nothing.
