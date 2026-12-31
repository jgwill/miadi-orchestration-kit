`copilot/AGENTS.md` is for copilot plugins

`claude/AGENTS.md` is for Claude Code plugins (one lane since 2026-09-05; `claude-code/` was folded into it on William's word)

`gemini/AGENTS.md` is for Gemini CLI extensions (Gemini calls them extensions, not plugins).

`antigravity/AGENTS.md` is for antigravity plugins

## jgwill/binscripts is not a source for hooks or plan insight

Guillaume, 2026-12-31: "we should only rely on jgwill/Miadi and jgwill/miadi-orchestration-kit".
`/opt/binscripts` (jgwill/binscripts) held an old generation of the agent hooks and of the plan
perspective scripts. This holds for every agent, Claude Code, Codex, Gemini, Copilot, pi, Hermes or
any other: no hook, plugin, launcher, specification or issue of the Factory runs, sources, reads,
compares against, carries a change to or cites its `hooks/` and `plan-insight/` folders, and none
of its issues is a design to follow.

| what | where it lives |
|---|---|
| session capture, the git guard, the binding line | `<agent>/miadi-session-observability` in this kit |
| the sanitizer | `claude/miadi-session-observability/hooks/secret_capture_sanitizer.sh` |
| Miette's reading of a plan | `claude/miette-plan-insight`, `hermes-agent/miette-plan-insight` |
| carrying a reading to the wheel, and the page that shows it | `@miadi/plan-insight` and `/plans` in jgwill/Miadi |
| the launchers | `scripts/fn_miadi.sh` in jgwill/Miadi |

A change to the sanitizer is copied as it is to `codex/miadi-session-observability`,
`pi/miadi-session-observability` and `claude/miadi-session-issue`, and its patterns to
`hermes-agent/miadi-session-observability/redaction.py` and to the two alerts
(`secret_exposure_alert.sh`, `exposure_alert.sh`).

## The Factory's installed CLIs

A script, timer or skill calls the CLI the packaging installs, on the PATH a service gets: `/usr/bin/tide` runs tide from its own venv, `/usr/lib/miadi-tide/tide-runtime`, built by the `miadi-tide` package (`packages/miadi/deb/README.md`). A shell may find another copy first (on gaia, jgi's anaconda). Never point a script at it and never install a second copy. A new tide arrives through the package (Guillaume, 2026-11-04).

## Agent ownership of repo state

If an agent creates or changes files in this repository, it must inspect, validate, stage, and commit its scoped work unless the operator explicitly says not to. Do not leave humans with generic "repo is dirty" cleanup. Classify dirty files, preserve tracked STC/Coaia telemetry when safe, redact secrets if found, and commit coherent changes with a clear message.

Every meaningful repo change must be associated with a GitHub issue or PR. If no suitable issue exists, create one first or immediately after discovery, then reference it in commits/comments. Current hygiene anchor: https://github.com/jgwill/miadi-orchestration-kit/issues/31

Reports to the operator should stay compact: 55 words or less per aspect, surfacing only attention-needed items.

## Issues: the agent decides, and opens the issue

This holds for every agent, Claude Code, Codex, Gemini, Copilot, pi or any other (Guillaume, 2026-11-25, jgwill/etc-claude-code#27). When work may need a GitHub issue, or a commit needs an issue reference the agent does not have, the agent runs the issue-decision model and acts on its answer: `open_new`, `update_existing` (it names the issue) or `none`. It never drafts an issue and hands it back to a person, and never writes that an issue waits on someone's "word".

The rule, its skill and its decision model are host law, in jgwill/etc-claude-code: `/etc/claude-code/skills/structural-issue-authoring/` (`SKILL.md`, `decision-model/issue-decision.mjs`). Claude Code loads the skill from there. Codex, Gemini and the generic agent layer read it through `~/.agents/skills/structural-issue-authoring`, a link to that folder:

```sh
ln -s /etc/claude-code/skills/structural-issue-authoring ~/.agents/skills/structural-issue-authoring
node /etc/claude-code/skills/structural-issue-authoring/decision-model/issue-decision.mjs --work "<what was asked or found>" --repository <owner/repo> [--asked-by "<person>"] [--commit-needs-reference]
```
