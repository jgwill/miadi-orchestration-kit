---
name: decision-models
description: Load when a decision repeats (the companion's next act, who settles an open question, who does a job, where a session goes after a crash, whether to open an issue) or when it is uncertain whether a file is relevant. Lists the Weaverbird decision models in use on the factory's hosts and the rule for using them with Jev, the read gate first.
---

> Moved on 2026-12-12 from the "Capabilities" section of `/etc/claude-code/CLAUDE.md` (jgwill/etc-claude-code at `a4165c5`) for jgwill/etc-claude-code#28. The models run host scripts with the host's Jev key, so they belong to the server agent's plugin, `miadi-chronicle-episode-kit`, which links this copy. `/etc/claude-code/CLAUDE.md` keeps the capability's name and points here. The text below is as it stood there, except its first sentence, which said "the capability this file asks every agent to use".

# Decision models in use

The capability is `capability:executable-decision-model`, codenamed Weaverbird (RISE 2.4.0, `llms-rise-framework.txt` § Weaverbird). It is provided by jgwill/smcraft (`skill/stateloom-decision`, `package/@miadi/stateloom-protocol`). Its models in use:

| model | what it decides | where |
|---|---|---|
| `read-gate` | read a file, a section of it, or nothing | Episode 587 (miadi-chronicle://587) `diagrams/`. Run it with the skill `miadi-witness:jev-read-gate` |
| `companion-next-act`, `open-question`, `who-does-the-job` | the companion's next act, who settles an open question, who does a job | Episode 587 `diagrams/` |
| `returning-tide-place` | where a session goes after a crash | `miadi-capability://jgwill/Miadi/decision/returning-tide-place`, Episode 588 (miadi-chronicle://588) |
| `issue-decision` | open an issue, update one, or none | skill `structural-issue-authoring` |
| `commit-follow-up` | what a statement in a commit of the wheel's data needs (nothing, a person's word, a direction kept, an issue, an issue with its specification) and in which repository. The answer stays on the commit as a git note | `claude/mia-episode-companion/scripts/commit-follow-up.mjs`, jgwill/miadi-orchestration-kit#415 |
| `session-mode` | what is done with a charted session: restructure what remains, or finish and revise what it changed. Counts only, no engine | skill `chart-from-session` |

`mw-repomap capabilities scan` does not read a `.dmdf.json` yet (N3 of Episode 587's `handoffs/decision-models-next-phases-261203.md`), so a decision row is stated by hand.

Guillaume, 2026-12-04: "We're not trying to save tokens with Jev. It should help you decide. We're trying to save token with you." So:

- When it is uncertain whether a file is relevant, run the read gate on it and read only what the gate says. The file's content goes to Jev, not into your context.
- Run an existing model before reasoning a repeated decision again. Write a new model when none fits, run it on real cases, and keep the runs in the episode.
- Score a proposal's cards with Jev and revise from its readings before handing the proposal over.
