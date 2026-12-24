# 04 · Export and the future Return

System: [GitHubParticipation](./github-participation.sysdf.json).
Proposed capability: `miadi-capability://jgwill/miadi-orchestration-kit/plugin/github-participation`.
Issue: jgwill/miadi-orchestration-kit#295. This file commissions no implementation
or runtime migration; it leaves an implementation-ready sequence and its gates.

## Custody and distribution

Canonical implementation home: `hermes-agent/github-participation/` in
`jgwill/miadi-orchestration-kit`. Canonical specification home: this topic folder.
The installed donor remains operational until a separately authorized cutover.
Its runtime signpost points here; no private state is exported with this packet.

The future implementation is a native Hermes plugin: manifest, registration,
namespaced operating skill, portable modules and tests. All required source/data
must be inside its installable subtree or declared dependencies; a Git subdirectory
install does not carry sibling kit skills or the donor's private checkout. Bundle
maintained operating guidance rather than importing mutable private skill paths.
No generic core tool or unconditional Miadi platform dependency is needed.

The inspected Hermes installer supports repository subdirectories, immutable
`--ref` and disabled staging. The eventual installation shape is:

    hermes plugins install jgwill/miadi-orchestration-kit/hermes-agent/github-participation --ref <release-commit-sha> --no-enable

This is a **future recipe, not a command to run against the stub**. The placeholder
must become a verified immutable release SHA. After implementation, use the host's
supported plugin configuration/enable commands and documented operator setup;
verify help on the selected Hermes version. Enabling the package does not itself
consent to repository enrollment or observer activation.

Current public surfaces inspected: `ctx.register_cli_command`,
`ctx.register_skill`, `ctx.get_config`/`set_config`, `plugin_data_dir`/`plugin_db`,
`ctx.on_unload`, `ctx.spawn_task` and `agent.estop.check_paused`. Use only documented
surfaces and verify profile binding in callbacks, background jobs and subprocesses.
The minimum supported Hermes release, Python floor and OS matrix are set by real
tests, not copied from neighboring plugins. Native validation/doctor are future
release gates, not a test the README-only stub can pass.

## Ordered implementation slices

1. **Portable policy and ledger:** remove donor identity/mailbox/path constants;
   retain text-file enrollment, numeric-ID grants, event floors, stable source
   keys and the exact session mapping. Implement the drawn admission contract
   once; replay parity cases against it, rather than maintaining a second policy.
2. **Smallest real interaction:** verified notification pointer, current source,
   isolated session and native publication/readback in one operator-selected
   low-stakes issue. Prove writing identity before building broader automation.
3. **Unattended operation and recovery:** explicit `serve`, ownership/locking,
   supervision, checkpoint durability, pause, backoff and reconciliation. Prove
   follow-up and assignment separately, then restart/replay behavior.
4. **Native package:** registration stays inert; operator CLI and skill use the
   same engine. Install into an empty profile from a pinned package source and
   exercise update/remove without state loss. Document lifecycle and OS limits.
5. **Optional extensions:** carry separately enabled context readers and bounded
   action adapters with current-author authority, source-version binding and
   verified external receipts. Factory authorization is a separately inspected
   provider, not a hard-coded endpoint or fallback privilege source.

## Acceptance gates for a release

| Gate | Evidence that closes it |
|---|---|
| P1 · clean install | Pinned native package installs disabled in an empty test profile; public API validation and doctor pass; no donor paths or hard-coded people |
| P2 · configuration | Independently verified installation identity, numeric participant grants and text-file scope; empty/missing/malformed lists deny; another profile is unchanged |
| P3 · deterministic policy | Positive and negative fixtures for each admission rule, quoted/code/substrings, self/unapproved/bot actors, closed/PR sources, stale floors, deleted/edited comments and assignment actor/current-state checks |
| P4 · real invitation | A real approved account's fresh mention is consumed unattended, generating a distinct issue session and one exact verified agent-authored GitHub reply |
| P5 · real continuity | A real later unmentioned comment resumes that same session; another approved author gets their own effective grants, not inherited privileges |
| P6 · real assignment | Actual approved assignment actor and current assignee state activate the same issue mapping; unassignment stops assignment-only continuation |
| P7 · replay/restart | Duplicate transport deliveries and restarts produce no duplicate turn, reply, eyes or action; old sources remain context |
| P8 · pause/revocation | Remove repository/participant/grant or pause during generation; later publication and actions make no external write; emergency pause also holds new work |
| P9 · interruption | Inject generation uncertainty and POST/readback uncertainty; reconcile with exact session/source/marker and never blind-retry or switch accounts/transports |
| P10 · privacy/Markdown | Effective tools and memory audited; no setup context or credentials leak; native body and rendered paragraphs/lists/code checked on exact readback |
| P11 · resources | Per-issue serialization and single observer; bounded pages/timeouts, repository-error isolation, rate-limit/backoff and safe stop/unload |
| P12 · upgrades/portability | Plugin update/remove retain private ledger and roster; owning profiles stay isolated; each advertised OS and minimum Hermes version exercised |
| X1 · optional actions | Interaction-only denial; privileged current-source execution returns verified destination/session/version handles; uncertain effects and revoked grants do not retry |
| X2 · optional readers | Actual bounded source/version retrieval, missing-source labels and public/private export restrictions; no action authority from reading |

Synthetic fixtures close deterministic boundary cases, not real-human gates.
Never manufacture a person's comment to claim P4/P5/P6. A reply does not prove a
team launch, and a grant configured does not prove execution enabled. Record
configured, component-tested, installed, live-verified and human-accepted states
separately. Release only the extension/host capabilities whose gates passed.

## Migration of an existing deployment (future authorization required)

1. Inventory the exact policy/roster, scope file, checkpoints, pending/unknown
   events, issue/session IDs, receipts, credential references and owning worker
   profile. Keep contents private. Preview a schema-versioned import map.
2. Snapshot the legacy private state with its schema/version and permissions.
   Pause intake/publication, then drain or explicitly reconcile in-flight turns
   and external writes. Stopping a process is not cancellation evidence.
3. Stop the old observer and prove its lock is released. Import a consistent
   ledger transaction, preserving exact sessions, source deduplication, activation
   floors, reply/action markers and uncertain states. Map repository numeric IDs
   through verified API reads; never replay historical sources to fill a field.
4. Stage the new package disabled, select its explicit state owner and session
   authority, run read-only preflight and compare counts/mappings/receipts with
   the snapshot. Never activate two observers against the same logical namespace.
5. With explicit operator approval activate only the new observer; use a fresh
   real event for live acceptance. Verify its exact reply and same prior session.
   Keep the old service disabled, not deleted, until rollback is proven.

Rollback stops/holds the new observer, reconciles any effects accepted since
cutover, and migrates that delta back before the old observer resumes. Restoring
an old database snapshot without newer receipt reconciliation can duplicate work
and is not rollback. No silent destruction or resetting of another profile.

## Validation and the Return

This documentation delivery validates JSON, relative links, the drawn system,
scenario replay, admission-table simulation and the state machine. The existing
repository layout warnings are baselined separately from new-topic findings.
No plugin runtime test can run yet because this scope contains no runtime.

On first implementation add `STATUS.md`: spec revision, installed package pin,
Hermes/OS compatibility, gate receipts and open items. Each later Return checks
code against prose and drawings, reviews the kin file, replays policy cases before
rule changes, and updates capability registration once it is deliberately stated.
Do not infer an episode association or settle RISE's open 3.0 binding decisions.
