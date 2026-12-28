# GitHub participation — Hermes Agent plugin 0.1.0

First slice: an operator selects one comment on a public GitHub.com issue. An
approved author's direct mention starts a conversation. Once its first reply is
verified, later approved comments can continue the same Hermes session without
another mention. Installing or enabling the package does not start a listener,
enroll anyone, post a comment, or replace an existing responder.

See the [RISE packet](../../rispecs/github-participation/README.md) and
[gate status](../../rispecs/github-participation/STATUS.md). Specification
lineage: [jgwill/miadi-orchestration-kit#295](https://github.com/jgwill/miadi-orchestration-kit/issues/295).

## Configure a separate playground profile

This is a native package for Linux/Hermes 1.0.8 (see the gate status for exact
evidence). Stage it disabled from a pinned source containing this version. Use
the [export recipe](../../rispecs/github-participation/04-export.md) for a Git
subdirectory install; do not point it at a revision that still contains the stub.
Enable only in the selected playground profile, separate from any active observer.

Use the selected profile's `hermes plugins config github-participation` to set
the absolute `policy_file`, `worker_provider`, `worker_model`, and, only if
needed, `worker_base_url`. Configure reader and writer separately through the
profile's secret mechanism (`GITHUB_PARTICIPATION_READER_TOKEN`,
`GITHUB_PARTICIPATION_WRITER_TOKEN`). Never put credentials in the policy or CLI
arguments. The writer must authenticate as the configured user and have Issues
write access to the repository; a successful preview checks its identity and
read access, not token write capability.

Create `policy.json` and `repositories.txt` together, owned by the operator with
mode `0600`. The following is a schema example, not an enrollment. Set both UTC
activation floors to the intended deployment/enrollment time. Verify repository
IDs and participant IDs with GitHub before editing. Participation grants come
only from the explicit numeric-ID-to-repository mapping in `participants`.

```json
{
  "enabled": false,
  "agent_id": 10001,
  "agent_login": "example-agent",
  "activated_at": "2030-01-01T00:00:00Z",
  "repositories": {
    "example/playground": {"id": 20001, "activated_at": "2030-01-01T00:00:00Z"}
  },
  "participants": {"30001": ["example/playground"]}
}
```

The text file contains one `owner/repository` per line; blank lines and full-line
`#` comments are ignored. It replaces effective repository scope. An empty list
admits none; absent or invalid files fail closed. Add metadata and the scoped
person separately before adding a fresh repository line; use a fresh mention,
not historical replay. Revoking an entry or disabling the policy takes effect at
the next gate check. Hermes's emergency pause is also checked.

The isolated worker home is `<profile-home>/plugin-data/github-participation/private/worker`.
Provision only the worker model credential there using Hermes's provider setup
for that home; do not clone a personal profile or copy GitHub credentials, plugins,
memory, or instructions into it. The worker is launched in safe mode with an
empty tool selection and an isolated home and working directory. Operator policy
and SQLite receipts are outside the replaceable plugin directory. Keep the
worker home and ledger together; never remove the ledger to retry a source.

## First verified turn

```sh
hermes github-participation status
hermes github-participation check '<exact-issue-comment-url>'
hermes github-participation once '<exact-issue-comment-url>' --apply
hermes github-participation reconcile '<same-source-url>'
```

`check` and `once` without `--apply` do not generate or post. `once --apply`
returns the exact reply URL only after verifying the comment ID, issue, body,
and numeric author. Receipt markers are hidden Markdown comments. The same
source ID never generates a second reply, including after an edit or restart.
Select entries in source order; comments older than the last handled turn
cannot trigger a new one. Retain the same ledger and worker home on upgrade.

`reconcile` verifies an existing matching reply for an uncertain publication;
it never sends. It requires a resolvable source and an in-scope destination.
Uncertain generation, cancellation after generation, or incomplete evidence
stays held for operator review. The scan caps at 500 comments and fails closed
if it cannot prove uniqueness. This version has no reset, migration, bulk
replay, assignment handling, unattended transport, optional reactions, or
orchestration. Pull requests, private repositories, and GitHub Enterprise are
not supported by this slice.

## Verify locally

From the kit root, with `markdown-it-py` installed:

```sh
python3 -B -m unittest discover -s hermes-agent/github-participation/tests -v
GITHUB_PARTICIPATION_HERMES_SMOKE=1 python3 -B -m unittest discover -s hermes-agent/github-participation/tests -p test_hermes_smoke.py -v
```

The opt-in smoke uses the installed Hermes Python and a loopback model fixture;
it never contacts GitHub or a hosted model.
