# GitHub participation — 0.1.0 Return

- Baseline: [the initial RISE packet](./README.md) at `6cf7ad5ca951db3f226e7c10604b6686c7dc4ac5`.
- Artifact: [native plugin 0.1.0](../../hermes-agent/github-participation/README.md).
- Tested runtime: Linux, Python 3.14.9, Hermes 1.0.8 source `a6a705983d77`.
  Other Hermes/Python versions and OSes are unqualified. No production install,
  publication, registry entry, or migration is part of this Return.

## Contract changes for the first slice

The CLI accepts only an exact public GitHub.com issue-comment URL. The adapter
verifies repository ID, canonical issue and comment binding, current author and
open state against GitHub. It does not follow redirects, enroll from a model
response, or accept PRs. A direct mention and a verified earlier reply are the
implemented admission paths. The decision and sequence drawings still describe
the broader system, including assignment; 0.1.0 does not claim parity with
those paths.

A serial, profile-private ledger writes intent before starting a turn or POST.
Publication readback must agree on destination, numeric author and exact body.
The worker does not get GitHub credentials or setup history. A held or uncertain
turn blocks later turns on that issue until reconciled; it is not replaced
with a fresh session. Reconciliation has no POST path. An operator must supply a
fresh source after testing admission; enrollment is not a replay command.

## Gate status

| RISE gate | First-version evidence or remaining work |
| --- | --- |
| P1 · clean install | Hermes validation and runtime doctor passed. A pinned local Git snapshot installed disabled in a disposable home, then enabled and returned `unconfigured` from its native CLI. No public package pin or active-profile install. |
| P2–P3 · configuration/admission | Fixtures cover live local scope, malformed or missing lists, numeric actor and writer identity, first mention, comment/issue binding, PR/closed/old/unauthorized actors, and exact-source edits. Real deployment credentials and repository write access are unverified. |
| P4–P6 · independent invitation, continuity and assignment | Component tests and two actual Hermes CLI turns against a loopback model verify the exact resumed session and retained conversation. Real GitHub invitation/follow-up, unattended intake and assignments are open. |
| P7–P9 · replay, pause and interruption | Temporary SQLite and boundary fixtures cover duplicate deliveries, restart, source edits and revocation, emergency pause, generation uncertainty, and exact readback of an uncertain POST without resend. Repair for uncertain generation, cancellation and deleted sources is not shipped. |
| P10 · privacy and Markdown | The loopback fixture inspected effective model requests: no tool schemas and no seeded private instruction or memory text. Forced redaction is wired before egress. No GitHub HTML-rendering proof. |
| P11–P12 · ownership, resources, portability | Single nonblocking owner lock, a bounded receipt scan and adapter timeouts. No polling/backoff supervisor or upgrade/remove round trip. |
| X1–X2 · optional extensions | Not shipped. |

The next live gate is a fresh mention and a later unmentioned follow-up, from an
approved account in an operator-selected public playground. Inspect the exact
GitHub reply, rendered Markdown, and same stored session. Do not install a second
observer on the donor's namespace for that check. Unattended intake and
assignment are the next implementation slice after this boundary is verified.
