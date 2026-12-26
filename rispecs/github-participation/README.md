# GitHub participation — RISE packet

System: [`github-participation.sysdf.json`](./github-participation.sysdf.json).
Proposed capability: `miadi-capability://jgwill/miadi-orchestration-kit/plugin/github-participation`.
Issue: [jgwill/miadi-orchestration-kit#295](https://github.com/jgwill/miadi-orchestration-kit/issues/295).

Status: the initial [native plugin](../../hermes-agent/github-participation/README.md)
implements operator-selected public issue comments. See [STATUS.md](./STATUS.md)
for the exact evidence and remaining gates. Scheduled intake, assignments, and
migration are not in 0.1.0; the existing participant continues independently.

## Desired outcome

An operator installs a native Hermes Agent plugin, configures their own GitHub
identity, repositories and approved participants, and receives autonomous,
continuing issue conversations with verified replies. A direct mention or
assignment invites the agent; later approved comments continue the same isolated
issue session. Conversation and optional bounded orchestration have separate grants.

## Reading order

| File | Phase | Purpose |
|---|---|---|
| [01-reverse-engineer.md](./01-reverse-engineer.md) | R | Observed local participant and the qualities to preserve |
| [02-intent.md](./02-intent.md) | I | Outcome, current reality, structural tension and boundaries |
| [github-participation.kin.md](./github-participation.kin.md) | I | Relationships and the decisions others hold |
| [03-specify.md](./03-specify.md) | S | Portable participation contract and Creative Advancement Scenarios |
| [github-participation.erdf.json](./github-participation.erdf.json) | S | Operator, participant, conversation, source and receipt data |
| [participation-lifecycle.smdf.json](./participation-lifecycle.smdf.json) | S | One source event's lifecycle, including uncertain outcomes |
| [admission-decision.dmdf.json](./admission-decision.dmdf.json) | S | Deterministic admission from already verified facts; no model judgment |
| [participate-in-thread.sqdf.json](./participate-in-thread.sqdf.json) | S | Invitation, reply, continuation and failure alternatives |
| [04-export.md](./04-export.md) | E | Future packaging, migration, rollback and release gates |
| [05-source-ledger.md](./05-source-ledger.md) | Evidence | Sources, confidence, known limits and promotion status |

The system joins the drawings with relative member paths. They model proposed
behavior; they are not running the installed responder. This packet follows
RISE 2.5.1 and its already-effective “Toward 3.0” drawing rules, not a claimed
finalized 3.x binding standard. No episode or capability-registry entry is created
by this documentation delivery; the capability address above is proposed.

## Acceptance of the original specification delivery

- R, I, S and E distinguish observation from the portable contract.
- The kin file and data, behavior, usage and decision drawings accompany the prose.
- Local links, system checks, scenario replay and machine validation are exercised.
- The stub links here and explicitly refuses an installation claim.
- A private signpost points from the existing runtime to this packet and the issue.
- Scoped documentation is committed and pushed on `main`; unrelated work is retained.

## Acceptance of the full plugin

The release gates in [04-export.md](./04-export.md) require a clean-profile
installation, independent identity and configuration, real mention and assignment
activation, a real unmentioned follow-up in the same session, denial/revocation,
restart/replay safety and verified publication. Passing document checks or the
legacy component suite does not establish any of those plugin outcomes.
