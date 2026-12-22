# Assembly into the Miadi Orchestration Kit — integration record

Date: 2026-12-22

## Decision

The G.Music Assembly is now carried as one complete `assembly/` subtree in the Miadi Orchestration Kit. The kit is the reusable container; personal host state remains outside it.

**Invariant:** the repository holds behavior and templates; a host holds recipients, credentials, private paths, team folders, and conversation bindings.

## Source boundary

- Authoritative source: `Gerico1007/assembly-teams`, remote `origin/main`.
- Imported source revision: `19cf4ba8ca07f2539346275a588e934e29a9411e`.
- The source checkout had later local agent-template edits. They were not read into, copied into, staged in, or changed by this import.
- A file-and-mode comparison proved that all 64 objects at the source revision were imported intact before the kit-specific documentation was added.
- `assembly/package.json` and `assembly/package-lock.json` pin `@miadi/chronicle-tui` to `0.28.1`.

The imported layer includes the A-team catalog, agent templates, `asgo` / `asgox` / `asgoh` launchers, personal team-table examples, notification and trace commands, Hermes seat contract, Sugi boundary, questions-and-answers service, tests, package wrapper, and prior Assembly documentation.

## Sanitization boundary

No host credentials, recipient values, private folders, machine-private host names, personal inbox data, or conversation identifiers are tracked by this integration. Configuration examples use placeholders; tests use disposable data and temporary homes. Loopback endpoints, public package metadata, and generic examples are interface descriptions, not credentials.

Tracked ignores prevent dependency directories, local configuration, state, logs, and generated artifacts from entering the subtree.

## Operator path

`docs/KIT-INTEGRATION.md` gives the host-neutral path:

1. install the package or the checkout;
2. run `assembly-install` to seed personal templates and host links;
3. add the shell entry deliberately;
4. configure local values outside the repository;
5. dry-run the intended launcher;
6. follow the ASGO trace from ask through archive.

The executable command surface remains `asgo`, `asgox`, `asgoh`, `asgo-trace`, `asgo-notify`, `asgo-watch`, `email-notify`, and `assembly-install`.

## Verification record

The import was compared to the authoritative source before kit-specific documentation was introduced. Validation for the final branch must include the Assembly shell test suite, the questions-and-answers Python test, package installation in an isolated prefix, and the package command smoke tests. The final receipt records those results.

## Deferred decisions

- **D1 — visual mapping:** no Assembly diagram, frame, or layout was imported. A later visual-mapping owner may add one after confirming the desired audience and media boundary.
- **D2 — Sugi artifacts:** `sugi/README.md` names the expected artifact classes only. Sugi owns any future sanitized import of her actual tools. Her configuration, state, recipients, and archive records remain outside this repository.

No upstream main branch was changed, no existing pull request was closed, and no public documentation or package was published by this integration.
