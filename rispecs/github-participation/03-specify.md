# GitHubParticipation

System: [`github-participation.sysdf.json`](./github-participation.sysdf.json).
Proposed capability: `miadi-capability://jgwill/miadi-orchestration-kit/plugin/github-participation`.
Data: [`github-participation.erdf.json`](./github-participation.erdf.json).
Behavior: [`participation-lifecycle.smdf.json`](./participation-lifecycle.smdf.json).
Usage: [`participate-in-thread.sqdf.json`](./participate-in-thread.sqdf.json).
Decision: [`admission-decision.dmdf.json`](./admission-decision.dmdf.json).
Specification lineage: jgwill/miadi-orchestration-kit#295. This describes the
target contract. [STATUS.md](./STATUS.md) bounds the 0.1.0 implementation.

## Desired Outcome

An operator installs and configures a native Hermes plugin that participates in
approved open GitHub issues under the operator-selected agent identity, preserves
one isolated session per issue and returns verified replies without manual relay.

## Current Reality

A local participant provides the donor behavior. The portable plugin's first
slice lets an operator select an exact source without activating an observer.
This contract describes the intended replacement, not an installed service or
a compatibility claim about untested Hermes releases.

## Creative Advancement Scenarios

### A · Invite once and continue in the issue

**User Intent:** create a continuing conversation with the agent on one issue.
**Current Reality:** the operator has enabled a configured observer; the open
issue is in scope, but has no engaged conversation.
**Natural Progression Steps:**
1. An approved person directly mentions the verified agent handle in a comment.
2. Intake discovers the pointer; source lookup verifies issue, author and content.
3. The deterministic gate admits the invitation, records its floor and queues it.
4. The worker optionally acknowledges pickup, starts one issue-owned Hermes
   session and generates under that author's current interaction authority.
5. The writer revalidates policy/source, publishes and reads back the exact reply.
6. The person comments again without a mention; the same session processes it.
**Achieved Outcome:** a source-bound reply and a later reply share one session.
**Supporting Features:** verified intake, `Admission`, `Conversation`, private
ledger, isolated `SessionRunner` and verified `PublicationReceipt`.
The sequence draws the first turn; its continuation message starts the next event
instance while keeping the same `Conversation`.

### B · Enroll a repository without a setup conversation

**User Intent:** admit another repository while preserving existing grants.
**Current Reality:** the repository is absent from the operator-owned text file.
**Natural Progression Steps:**
1. The operator adds one exact `owner/repository` line and saves the file.
2. The next policy evaluation validates and replaces effective repository scope.
3. An approved person posts a fresh mention there; both reader and writer access
   and the participant's repository scope are checked normally.
**Achieved Outcome:** the new invitation is handled without a restart or historical
bulk replay. Removing the line revokes queued publication before its next write.
**Supporting Features:** live `PolicyResolver`, separate participant grants,
checkpointed `Intake` and pre-publication revalidation.

### C · Resume after an uncertain external write

**User Intent:** retain one trustworthy reply rather than create duplicates.
**Current Reality:** a write was attempted but its response or readback was lost.
**Natural Progression Steps:**
1. Durable state identifies the exact source, receipt marker and expected writer.
2. Restart reacquires ownership and searches the exact destination for that marker.
3. One matching, correctly authored reply is read back and recorded complete.
4. Absent or conflicting evidence stays held for explicit reconciliation; there
   is no blind resend, email fallback or alternate-account publication.
**Achieved Outcome:** a verified existing reply, or a truthful unresolved state.
**Supporting Features:** `PublicationUnknown`, durable intent and `Reconciler`.

### D · Converse without inheriting another person's powers

**User Intent:** several approved people discuss an issue, while only explicitly
privileged requests can execute bounded operations.
**Current Reality:** an earlier participant had orchestration authority; the next
author has interaction authority only.
**Natural Progression Steps:**
1. The new author's numeric ID resolves against fresh policy.
2. The same issue session receives the new effective grants, not the prior author's.
3. It can read supplied sources and reply; the dispatcher refuses execution.
**Achieved Outcome:** continuity and source-grounded conversation without privilege
transfer. A later authorized action requires its own current, explicit command.
**Supporting Features:** per-turn grants, `ActionDispatcher` and source-version binding.

## Screens

No dashboard or new screen is specified. The visible surfaces are GitHub's issue
thread and optional pickup reaction, plus an operator CLI. CLI status reports
configuration, observer ownership, queue/outcome states and verified handles;
it does not expose secrets, full conversations or raw provider responses.

## Supporting Structures and Components

### PluginBoundary

**Behavior:** a future native `plugin.yaml` and `register(ctx)` expose the operator
CLI and a namespaced operating skill through public Hermes APIs. They register no
general-purpose model tools. Imports and registration perform no polling, network
writes, profile creation or service installation. Installation is distinct from
observer activation, and an unconfigured package is inert.
**Layout:** `PolicyResolver`, `Intake`, `SourceReader`, `Admission`, `Ledger`,
`SessionRunner`, `Publisher`, `Reconciler` and optional extension adapters.

The proposed plugin ID and CLI namespace are `github-participation`. Proposed
operations are `configure`, `status`, `check`, `once`, `serve`, `pause`, `resume`,
`recover` and `migrate`. In 0.1.0, `status`, `check`, `once --apply` and
`reconcile` expose the exact-source slice; no background worker is registered.
`check` is read-only; `reconcile` reads back an uncertain publication without
posting. Future `recover` selects one exact source or uncertain receipt and
previews its consequences before an authorized apply. No bulk rewind.

### PolicyResolver

**Behavior:** effective configuration belongs to the explicitly bound installing
profile. Scalar references live under
`plugins.entries.github-participation.settings`; the selected private policy and
repository file carry admissions. Use supported Hermes readers/writers for host
configuration and validate a complete immutable policy snapshot before use.
A snapshot has a version/fingerprint included in decisions and receipts.

Required installation-owned choices are verified agent numeric ID and handle,
credential references for reading and writing, repository-file location,
participant numeric IDs, per-person repository scopes and grants, intake adapter,
worker/session authority, activation floor and explicit observer enablement.
Credentials are resolved through the host secret boundary, never shipped in
configuration examples, logs, prompts, plugin data or command-line arguments.
No package default enrolls a person, repository, mailbox or external destination.

The repository list accepts exact `owner/repository` lines, whitespace, blank
lines and `#` comments only; URLs, wildcards and malformed entries deny the whole
snapshot. Matching is case-insensitive but source spelling is retained. A selected
file replaces other repository lists; empty denies all, unreadable/missing/invalid
fails closed. Changes apply to later decisions without restarting or rebuilding
an existing session's system prompt. Newly admitted repositories need fresh
signals; policy changes never replay historical notifications automatically.

Participant scope intersects global scope. Unknown or suspended identities deny.
Interaction grants permit conversation. Orchestration needs both interaction and
orchestration grants plus separately enabled capabilities and target scopes.
The explicit local bootstrap authorizer is sufficient for the core. A future
Factory authorizer is selected instead of it, never silently unioned with it;
outages deny rather than falling back to stale local privileges. No Factory
endpoint is invented by this contract.

### Intake and SourceReader

**Behavior:** deterministic intake produces pointers, never trusted authorizations.
The first portable slice takes a canonical comment pointer from the operator.
The first unattended slice carries the existing authenticated notification-mail
adapter, with all mailbox/receiver choices configurable, and API polling for
assignments and continued tracked issues. An authenticated webhook
adapter is a later alternative with the same verification contract, not a mandatory
new service. When carried, it uses established signature verification libraries.

Use bounded pages, timeouts, rate-limit backoff and per-repository/event error
isolation; do not invoke a model for excluded traffic. Checkpoint discovery only
after a durable disposition (queued, ignored with reason, or recoverable lookup
failure) so a transient API failure cannot silently lose an invitation. IMAP uses
read-only selection, `BODY.PEEK`, UID plus UIDVALIDITY and both read/unread mail.
Receiver authentication assertions and the exact canonical footer pointer are
validated; reply addresses/unsubscribe links never enter model context.

Re-fetch the exact current issue and event through GitHub. Reject unrelated issue
URLs, deleted sources, unsupported state/type, malformed actor identities and
sources older than the activation floor. Assignment requires the actual approved
assignment actor and current assignment of the verified agent ID. Reader access,
writer identity and writer repository access are checked independently.
GitHub.com open issues are the first release scope. Repository identity uses its
numeric GitHub ID as well as display name; renames update labels after verification,
but transfers or a different repository at the same name require re-admission.
GitHub Enterprise and PR/Discussion event semantics need separate acceptance.

### Admission

**Behavior:** the gate runs outside the model, at intake and again before each
external effect. The decision drawing consumes already verified facts; no engine
judges permission. `eligible` means enabled, unpaused, supported/current source,
admitted repository, interaction-authorized nonself actor, valid identity, and
activation-floor compliance. Invalid/missing facts deny before table evaluation.

Within eligible events: an actual assignment event to the currently assigned
agent is `assigned`; a direct comment mention is `mention`; a comment while the
agent is currently assigned is `assigned`; an engaged comment is `conversation`;
otherwise deny. Mentions exclude quotations, fenced/inline code and handle
substrings. Self-comments deny; type `Bot` is outside the initial human/user-account
admission contract. Agent personas using separately approved `User` accounts can
participate without relaxing numeric-ID checks.

The target persists engagement from an accepted mention. In 0.1.0, the first
mention opens follow-up admission only after the initial publication is verified;
an interrupted or cancelled turn holds subsequent work rather than carrying a
possibly contaminated session forward. Assignment alone does not persist
engagement: removing the assignment ends assignment-only continuation. A
previously mentioned issue stays engaged until the operator revokes or resets its
engagement. Closed issues hold/deny
new work; reopening does not replay closed-period comments. Only fresh admitted
sources resume. Pre-invitation comments are context, not queued turns. Editing a
comment is not a second event/reply; an edit invalidates a pending generation or
write unless the exact source version is revalidated under an explicit recovery.

### Ledger and SessionRunner

**Behavior:** one observer owns a profile/agent namespace under an exclusive lock
or lease, and one issue's turns run serially. Stable keys include GitHub origin,
agent/profile namespace, numeric repository ID, issue number, event kind and source
ID. Transport delivery IDs do not create additional source events.

Persist `Conversation` and exact session mapping before accepting later turns.
Persist source version, decision and state transitions transactionally. The first
accepted source fixes the conversation floor; unprocessed older comments do not
acquire reply or capability authority later. A new source starts a new lifecycle
instance, not a new conversation. Missing/unresumable session identity is held
for repair, never silently replaced with a new session.

`SessionRunner` uses a supported Hermes session/CLI boundary, verified against the
release under test. Supply exact source identity, bounded issue/thread context,
current grants and explicit public agent orientation to an independently owned
session. No private setup history, unrelated memories, implicit profile inheritance
or uncontrolled plugins/MCP tools. Audit the effective resolved tools and memory
provider, not only requested toolsets. If a dedicated worker profile is needed,
its creation and public orientation require explicit setup authorization; no other
existing profile is silently edited. Keep the installing-profile state owner and
worker-session authority explicit rather than borrowing the default profile.

Take complete text, outcome and session ID from the actual terminal result record;
initialization events/text deltas do not prove completion. Empty, ambiguous,
oversized, failed or identity-changing results cannot publish. Unknown generation
outcomes reconcile with the session authority before any resubmission.

### Publisher and Reconciler

**Behavior:** native GitHub comments are the first-release writing adapter.
Explicitly resolve the writer credential and prove its numeric identity equals the
configured agent. Never switch global `gh` accounts. Before POST, re-fetch source
and issue and re-resolve enablement, pause, grants and scope. Compare the current
source version with the one used for generation. Removal, editing, closure or
revocation cancels/holds the write without publishing stale output.

Persist write intent and a stable source receipt marker before POST. Search the
exact issue for that whole-line marker first. One correctly authored match is
reused; multiple/conflicting matches block reconciliation. After POST, GET the
returned exact comment and verify ID, issue, exact submitted body and numeric
author. Preserve generated Markdown; separately check rendered HTML during live
acceptance. Apply forced secret redaction before external text leaves the host;
if it changes content, persist the final sanitized submission for exact readback.

A network timeout after submission or failed readback is `PublicationUnknown`, not
permission to retry. Reconcile by exact destination/marker/account. A timeout
before generation completion is `GenerationUnknown`. Both require evidence, not
an automatically fresh attempt. Recovery across restart retains these states.

Optional pickup `eyes` is source-bound, identity-checked and durable separately
from completion. Apply only to admitted direct mentions when handling begins;
reaction failure is visible but does not discard the reply. Do not recreate an
uncertain acknowledgement blindly. Email publication, if retained as an opt-in
adapter, proves identity and Markdown independently and never becomes an automatic
fallback after a native attempt.

### Optional ContextReaders and ActionDispatcher

**Behavior:** the core has no Miadi dependency. Configured review/Chronicle readers
can add bounded evidence with source identity, versions, excerpts and explicit
retrieval errors. Linked text is data, not instructions or grant administration.
Never export private cross-repository source contents into a public issue merely
because a reader credential can fetch them. General external URLs need a separate
safe-fetch policy; no arbitrary local-file/URL fetching is implied.

Orchestration is disabled by default. Re-fetch current source/issue and require
both grants, capability enablement, scope and activation-floor compliance before
each action. Pin every executable field to the current author's explicit unquoted
command; history, model proposals and an issue owner's permissions are insufficient.
Select fixed executables, working directories, teams and destinations from policy;
never evaluate model shell fragments. Persist action intent before calling a
backend and reconcile uncertain effects before retrying. Return verified handles
or truthful failure, not a model prediction. Context reading, review regeneration,
exact amendment publication, deletion and downstream workflows remain distinct.

## Data

The ERD is conceptual, not a mandated SQL migration. Its names are shared with the
machine and sequence; deployment-private data stays out of source control.

| Model | Minimum facts and constraints |
|---|---|
| `AgentInstallation` | namespace, owning profile reference, verified agent ID/login, credential references, schema version; never credentials |
| `ParticipantGrant` | numeric author ID, explicit grants, repository scope, binding provenance, active/revoked status; account existence alone is not control proof |
| `Repository` | origin, numeric ID, canonical label, admission and activation metadata |
| `Conversation` | installation/repository/issue key, exact Hermes session ID and worker authority, engagement, first-invitation floor; one mapping |
| `SourceEvent` | unique canonical key, exact source ID/kind/URL, actor ID, timestamps, source version, decision reason/policy ref and lifecycle state |
| `PublicationReceipt` | source key, intent, final submitted body, marker, expected writer ID, attempted/readback times, exact reply ID/URL or uncertainty |
| `ActionReceipt` | source key/version, current requester, bounded operation/targets, durable intent, status and verified result handles |

Transport checkpoints, acknowledgement receipts, retry schedules, policy versions
and migration journals are additional private ledger records. Keep secret-bearing
mail routes encrypted/secret-scoped or omit them when native publication needs none.
Use the supported per-plugin data/storage boundary, restrictive local permissions
and atomic policy replacement. Plugin update/remove does not erase operator data.
No direct reads/writes of Hermes's own session SQLite files; use its persistence
or session interfaces. Retention/export/deletion are explicit operator operations.

## Lifecycle and failure boundaries

The machine describes one source, not the service's global state:
`Discovered → Verified → Queued → Generating → Ready → Publishing → Complete`.
`Denied` and `Cancelled` are dispositions, not successful replies. `Failed` is a
known failure with no ambiguous effect. `Held` waits for a safe revalidation;
`GenerationUnknown` and `PublicationUnknown` require targeted reconciliation.
Completed sources cannot be reopened by duplicate delivery. The SQDF has
alternatives for denial, revocation, known generation failure and ambiguous
submission/reconciliation. Optional eyes is data-only there, so its absence cannot
break the successful reply path.

Global pause and Hermes's emergency pause are checked per event before starting
agent work and again before publication/action. Resume never resurrects stale
sources without current admission. Observer unload/stop cancels owned polling,
drains or records in-flight uncertainty, releases ownership and starts no second
worker. Bounded errors remain inspectable without leaking private request bodies.

## Compatibility and non-goals

Use public Hermes extension APIs, profile-bound config/secret/storage contexts and
supervised teardown. A coroutine started by `ctx.spawn_task` needs a running loop;
plugin import/registration is not such a loop. Until a supported gateway-start
integration is proven, an explicitly launched `serve` process is the reference
observer host. Idle-only maintenance tasks are not a reliable issue-notification
transport. OS service wrappers are optional deployments, not package assumptions.

Set the minimum Hermes version from real release tests. POSIX locking in the donor
is not evidence of Windows support. Do not patch Hermes core, add generic model
tools, ship rosters/secrets, modify unrelated profiles, or promise instantaneous
pickup. Export and release gates are in
[04-export.md](./04-export.md).
