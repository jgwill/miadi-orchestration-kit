# The portable Assembly — record

Date: 2026-12-29. By ♠️ Nyro (A4), session `A4-portable-assembly-261229`, on eury.

## Asked

Gerico1007, 2026-12-28 to 29: make the Assembly portable and installable on its own, by updating the draft jgwill/miadi-orchestration-kit#406. Keep the seven identities, take the personal projects, folders, devices, services and permissions out of the core, make the installer enough by itself, and offer a setup led by an AI agent the person already has. Nothing merged, nothing published, nothing installed on gaia.

## Source boundary

- Base: `3ba3bb11`, the head of jgwill/miadi-orchestration-kit#406. Everything here was written in this repository, on that base. Nothing was imported from another one.
- The maintainer's own configuration, table, agents and permissions on eury were read for their shape only, to know what an upgrade must keep. No value of them is in this repository.
- `Gerico1007/assembly-teams` does not have this change. It still runs on eury.

## What was decided, and why

| | decision | why |
|---|---|---|
| D1 | An agent is composed at each launch: core, ready integrations, profile, the person's lines, then the acts that need the lead's word | one agent file with placeholders could only be filled in or fail. A missing voice server stopped A3 |
| D2 | A permission is a file of the person's own, with who gave it, on which machine, and when. Another lead's id or another hostname, and it is left out aloud | a permission written in an agent's text reaches everyone who installs that text. The hostname is asked of the system, since a copied config would bring its label along |
| D3 | An integration is all or nothing | a token without an address, or half a header, is an error a newcomer cannot read |
| D4 | `ASSEMBLY_PROFILE` is empty by default, and a profile may set five keys only | the G.Music Assembly stays whole as an example, and gives no one its folders or its permissions |
| D5 | A missing workspace asks, or stops with exit 4 | creating it in silence hides a mistyped path. Failing inside `mct` does not say what to do |
| D6 | `assembly-init` prints one prompt for any agent, and only `apply`, after an approval of that exact text, writes | the agents differ, and none of them should hold the right to configure the others |
| D7 | `discover` looks at nothing until a place is named, opens no file of the person's except the header of their Claude agents, and leaves out and counts private-looking names | what it prints goes to the provider of the agent that reads it |
| D8 | The ids A1 to A7 stay, everything on them can change | sessions, records and side threads are bound to them |

## Changed

[`docs/PORTABILITY-AUDIT.md`](../PORTABILITY-AUDIT.md) has the whole list, before and after. In short: the seven agents rewritten, six integrations, one profile, the installer in Python behind the same command, `assembly-init` with its prompt, launchers as commands, workspaces, `asgox --dry-run`, the messenger's name, and the public page as a permission.

## Kept

The command names, the config keys, the table's fields, the registry, the bells and the session titles. A host configured before today keeps its files as they are. The G.Music habits come back with `assembly-install --profile gmusic`. A sentence-by-sentence comparison of the old agents with the new ones, composed with that profile and three permissions, was read by hand: each old rule is there, sometimes in other words.

## Verification record

[`TESTED.md`](../../TESTED.md), under 2026-12-29.

## Follow-up

- **F1, a release.** `@gmusicassembly/asgo` 0.1.0 and the Debian pin know nothing of this. A release needs a new version number, then the pin in `packages/miadi/deb/prep/miadi-assembly.packages` and the version in `miadi-assembly/DEBIAN/control`.
- **F2, jgwill/miadi-orchestration-kit#389.** Its six agents, its example table and its installer are the older ones. The list is in the description of jgwill/miadi-orchestration-kit#406.
- **F3, the older checkout.** `Gerico1007/assembly-teams` needs this change, or to stop being a second source.
- **F4, the language of the launchers.** `asgo`, `asgox`, `asgoh` and `asgo-studio` print in French.
- **F5, a first real session** on the new texts, on each engine.
