---
description: In a Miette seat, wait for the next version of the plan, the person's answer, or something they ask of you
argument-hint: "[status | stop]"
---

Run the miette-plan-insight listener for this seat. Arguments: `$ARGUMENTS`

1. `status`: run `node "${CLAUDE_PLUGIN_ROOT}/scripts/miette-plan-insight.mjs" status` and report it in one or two lines.
2. `stop`: stop the running background `miette-plan-insight.mjs listen` task with TaskStop, then say so.
3. No argument: start the listener in the background. Never start a second one while one runs.

   - With a Bash tool, `run_in_background: true`. The wake is the task's result:

     ```bash
     node "${CLAUDE_PLUGIN_ROOT}/scripts/miette-plan-insight.mjs" listen
     ```

   - In code mode, in a REPL script, with a short timeout. It moves to the background, and the wake
     is in the output file its notification names (`listener.running.outputPath`):

     ```js
     const listener = await $`node "${CLAUDE_PLUGIN_ROOT}/scripts/miette-plan-insight.mjs" listen`.timeout(3000).nothrow();
     ```

   Exit 5 means another listener already waits for this seat: say which one. Exit 3 means this
   pane is not a Miette seat: say so.

When the background task exits with a `MIETTE WAKE`, follow the miette-plan-insight skill's turn
for what it names: a new plan version, the person's answer, or a request from the plan's page. One
wake can hold several. Then re-arm with `/miette-listen`. The listener has no deadline, so it ends
only when one of these arrives. Exit 4 comes only from a `--timeout`
someone gave it: re-arm without writing to William, and without `--timeout`.
