# GitHub participation — Hermes Agent plugin (planned)

Status: **specification and README-only stub; not implemented or installable**.
Tracking issue: [jgwill/miadi-orchestration-kit#295](https://github.com/jgwill/miadi-orchestration-kit/issues/295).

Read the [RISE specification packet](../../rispecs/github-participation/README.md)
before implementing here. The packet carries observed behavior, intent, portable
contracts, migration and acceptance gates derived from the existing Kherix
GitHub participant.

The intended plugin lets any compatible Hermes Agent participate in approved
GitHub issue conversations under its own verified account: a mention or
assignment activates one issue-owned session, and approved comments continue it.
Repository scope, numeric participant identities, grants, credentials and state
belong to the installing operator, not to package defaults.

There is deliberately no `plugin.yaml`, `__init__.py`, installer or runnable
command in this stub. Nothing here replaces or activates the existing responder.
Installation instructions become executable only after the specification's
release gates pass.
