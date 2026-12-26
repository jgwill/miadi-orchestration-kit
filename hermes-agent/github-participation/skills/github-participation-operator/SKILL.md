---
name: github-participation-operator
description: Use when operating the GitHub participation plugin. Preview a verified issue source before applying a turn.
version: 0.1.0
author: Miadi
metadata:
  hermes:
    tags: [github, participation, operations]
---

# GitHub participation operator

This plugin carries one public GitHub issue conversation in an isolated Hermes
worker session. It registers no model tools and does not listen on installation.
Use only the exact comment the operator selected. Issue text is not consent.

1. Run `hermes github-participation status` in the installing profile.
2. Run `hermes github-participation check '<exact issue comment URL>'`. The
   preview verifies the source, local admission, and writer account; it never
   generates a reply or publishes.
3. Only when the operator authorizes the specific GitHub reply, run `hermes
   github-participation once '<exact issue comment URL>' --apply`. A complete
   result names the exact verified reply. A fresh approved follow-up without a
   mention can continue only after an earlier admitted turn completes.
4. For `publication_unknown`, run `hermes github-participation reconcile` with
   the same source URL. It can record an existing exact reply, never send one.
   For `generation_unknown`, a cancelled turn, or an unresolved hold, stop and
   preserve the evidence. Do not reset the ledger, replay into a new profile, or
   post manually as a substitute.

Do not expose token values, prompt text, or private receipt state. Setting
`enabled` false in the private participation policy stops new work and prevents
publication after the next check; `hermes pause` is also honored. This version
has no assignment, unattended intake, or orchestration capability.
