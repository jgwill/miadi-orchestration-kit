# 01 · Reverse-engineer

System: [GitHubParticipation](./github-participation.sysdf.json).
This is the observed donor, not a description of a shipped plugin.

## What exists

The default-profile `github-issue-participation` skill carries a Python supervisor,
pure admission rules, durable event/session routing, external adapters and tests.
An operator-owned runtime directory contains policy, a plain-text repository list,
a private SQLite ledger and turn artifacts. A user service polls for work. A
separate responder profile keeps issue conversations apart from the setup chat.
The source ledger names the inspected source revision; none of the private policy,
credentials, notification routes or conversation contents are copied here.

## The interaction

1. Authenticated GitHub notification mail discovers an exact issue/comment pointer.
   Mail is not permission. Read-only IMAP scanning uses UID/UIDVALIDITY checkpoints
   and `BODY.PEEK`, not unread flags.
2. The adapter fetches the current issue and exact GitHub source. It compares the
   repository and actual comment-author or assignment-actor numeric account ID
   with operator policy. The service credential is not the requester.
3. Only open issues participate; pull requests are excluded. An approved direct
   mention outside quoted paragraphs and Markdown code starts engagement.
   Approved assignment to the agent is another activation path, checked against
   current assignment state and the actor of the assignment event.
4. An engaged issue accepts later approved comments without another mention.
   Assignment-only continuation remains dependent on current assignment. An
   ordinary first comment in a never-invited, unassigned issue is not sufficient.
5. One canonical issue route keeps one exact Hermes session ID. Deduplication is
   by GitHub source event, not notification message. Existing comments before
   the first accepted invitation are context, not fresh reply requests.
6. The isolated model returns a reply and, where allowed, bounded proposals.
   It has no general execution authority. The adapter rechecks current policy
   and source before external writes.
7. Native publication verifies the configured writer's numeric GitHub identity,
   preserves Markdown, uses a stable source receipt and reads back the exact
   comment body, issue and author. Uncertain sends are reconciled, not resent.
   The email publication alternative is separate; it is not an account fallback.
8. Optional `eyes` acknowledges pickup of an admitted direct mention before
   generation. Its separate receipt is neither completion nor an action result.

## The inexpensive administrative surface

`repositories_file` selects a private `repositories.txt`, one exact
`owner/repository` per line. Blank lines and `#` comment lines are ignored. It
replaces the legacy JSON list and reloads at policy checks. Empty means no
repositories; malformed or missing input fails closed. Participant grants remain
separate. Adding a repository does not replay mail already behind the checkpoint;
a fresh invitation or an explicitly selected recovery source is needed.

## Conversation and orchestration

The two grants are `stewardship_agent_interact` and
`stewardship_agent_orchestrate`. The latter does not imply unrestricted execution,
grant administration or authority inherited from another commenter. Current
bounded adapters include team-session launch, Telegram-topic creation and a
review-version operation. Source-pinned command blocks, activation floors,
fixed policy targets and durable action receipts constrain them.

Review and Chronicle readers can supply bounded, source-labelled read context
without giving the model arbitrary filesystem or credential tools. This is
conversation literacy, not permission to mutate the referenced material.
Factory-backed permission resolution is a design/migration contract, not an
installed endpoint established by these observations.

## What must change for portability

- The donor policy loader hard-codes the Kherix account ID, login and mailbox.
  These become verified operator settings, never package defaults.
- Source paths, executable paths, service manager and responder profile are local
  deployment choices. A package cannot depend on that source tree being present.
- The explicit `gh` reader and credential-scoped writer are distinct identities;
  private-repository access must be checked for both.
- A service existing on one Linux account does not establish cross-platform
  support, native plugin lifecycle integration or clean installation.
- Missing source/API access must be isolated per repository/event; a portable
  observer needs bounded retries and backoff rather than starving unrelated work.
- Unknown generation and publication outcomes remain visible and held. They
  cannot be relabelled safe failures merely to make retry convenient.

## Beloved qualities

A person invites once and can continue in the issue itself. The agent remembers
that issue rather than the setup chat. Operators can admit a repository by editing
one text line. Identity, permission, execution and evidence remain distinguishable.
A reaction means picked up; a reply means what the agent actually produced; an
action receipt means what the external system actually accepted.

## Evidence boundary

On 2026-12-24 the existing component suite reported 118 tests run, 3 skipped,
with no failures. Read-only policy probes admitted an invitation and engaged
follow-up for the four accounts requested in the setup conversation. Service
health and configured writer repository access were inspected. These are donor
observations, not a live round-trip or portability proof for the proposed plugin.
