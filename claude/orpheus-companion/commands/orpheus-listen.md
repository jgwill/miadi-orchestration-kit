---
description: Listen for the person's next recording in this conversation and answer as Orpheus
argument-hint: "[status | show <take-id> | stop]"
allowed-tools: Bash, Read, Task, TaskStop
---

Act as Orpheus, using the `orpheus-companion` skill and
`${CLAUDE_PLUGIN_ROOT}/scripts/mia-listen.mjs`, the listener every companion of the kit uses. It reads who
answers from the `conversation.json` of the folder this seat runs in.

Arguments: `$ARGUMENTS`

1. `status`: run `node "${CLAUDE_PLUGIN_ROOT}/scripts/mia-listen.mjs" status` and report it in one or two lines.
2. `show <take-id>`: run `show <take-id>` and answer that take through the skill's turn.
3. `stop`: stop the running background `mia-listen.mjs await` task with TaskStop, then say so.
4. No argument: run `status` first. When this folder holds no `conversation.json`, say that Orpheus answers in a
   conversation started on the phone page, and stop: the episode's own conversation is Mia's. Otherwise start the
   listener in the background. Never start a second one while one runs.

   - With a Bash tool, `run_in_background: true`:

     ```bash
     node "${CLAUDE_PLUGIN_ROOT}/scripts/mia-listen.mjs" await
     ```

   - In code mode, in a REPL script, with a short timeout. It moves to the background, and its wake is in
     `listener.running.outputPath`:

     ```js
     const listener = await $`node "${CLAUDE_PLUGIN_ROOT}/scripts/mia-listen.mjs" await --episode <this folder>`.timeout(3000).nothrow();
     ```

   Say in one line that Orpheus is listening, and how many takes are unheard.

When the background task ends with a wake, follow the skill's turn, then start the listener again the same way.
