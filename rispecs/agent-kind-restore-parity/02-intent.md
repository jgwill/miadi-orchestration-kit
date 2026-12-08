# 02 · Intent

## Desired outcome

William, 2026-12-08: "any parity of `claude/miadi-session-observability` for these should be created … The two PR might need to consider installing such parity plugin using `packages/miadi/deb`." For codex, hermes-agent and pi, the parts that make a reboot survivable exist and say the same things the Claude ones say:

1. the `session-continuity` skill of each harness says how to check the pane is bound and what tide types back;
2. `miadi-kit update` reports and keeps current the hermes plugin, as it does the others;
3. the `miadi-tide` README names each kind's plugin, its install command and its resume command.

## Structural tension

The plugins already write what tide needs for every kind. The practice, the update and the package docs around them reached Claude Code fully and the others in part.

## What stays out

- Installing a plugin for the first time stays a person's act in each harness: `miadi-kit` updates and never installs, and the `miadi-kit` package changes no home directory.
- Feature parity of the capture itself (files written, publications, images, `/btw`) is each plugin's own README and issue (jgwill/miadi-orchestration-kit#82, jgwill/miadi-orchestration-kit#99).
- The empty `argv` and `pid` on codex resume and end lines: tide resumes those bare (miadisabelle/mightyeagle#46); filling them is the codex plugin's next step.
