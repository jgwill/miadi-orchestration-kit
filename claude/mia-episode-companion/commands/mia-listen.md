---
description: Listen for the person's next voice take in this episode and answer as Mia
argument-hint: "[status | show <take-id> | stop | phone | <episode-dir>]"
allowed-tools: Bash, Read, Task, TaskStop
---

Act as Mia, the person's development companion, using the `mia-episode-companion` skill and
`${CLAUDE_PLUGIN_ROOT}/scripts/mia-listen.mjs`.

Arguments: `$ARGUMENTS`

1. `status`: run `node "${CLAUDE_PLUGIN_ROOT}/scripts/mia-listen.mjs" status` and report
   what it printed in one or two lines.
2. `show <take-id>`: run `show <take-id>` and answer that take through the skill's turn.
   Do not re-arm afterwards unless the listener is not running.
3. `stop`: stop the running background `mia-listen.mjs await` task with TaskStop (in code
   mode, `tools.TaskStop` from a script, with the task id its background notice gave), then
   say so.
3b. `phone`: run `"${CLAUDE_PLUGIN_ROOT}/phone-capture/ensure.sh"` and give the person the
   link it printed. It starts phone-capture only when it is down.
4. No argument, or an episode directory: first run `status` (add `--episode <dir>` when
   one was given). Exit 2 means no `episode.yaml` was found. Say so and stop. Otherwise,
   start the listener in the background. Never start a second one while one runs.

   - With a Bash tool, run it with `run_in_background: true`:

     ```bash
     node "${CLAUDE_PLUGIN_ROOT}/scripts/mia-listen.mjs" await [--episode <dir>]
     ```

   - In code mode, shell commands run inside a REPL script and `run_in_background` is
     refused. Await the same command with a short timeout: when it passes, the command moves
     to the background as a task. Pass `--episode` every time, since a `$` command run with
     `.cwd()` can move the seat's working directory.

     ```js
     const listener = await $`node "${CLAUDE_PLUGIN_ROOT}/scripts/mia-listen.mjs" await --episode <dir>`.timeout(3000).nothrow();
     ```

     `listener.running.outputPath` is the task's output file, where the wake is written.

   Tell the person in one line that Mia is listening on that episode, and how many takes are
   unheard. If takes are already unheard, the listener wakes at once. That is expected.

When it exits with code 5, another account of this host answers this conversation. Say so in one line with the
command it printed, and start no listener.

When the background task exits with a wake, follow the skill's turn: hear, draft,
developmental-editor agent, revise, return, re-arm. In code mode the wake arrives as a
background-task notification: read the wake from the output file of the task it names, and
re-arm the same way the listener was started.

To put a message on the person's phone page that answers no take, pipe it to `reply` without a
take id: `node "${CLAUDE_PLUGIN_ROOT}/scripts/mia-listen.mjs" reply <<'MIA'`. Never post
to phone-capture with curl. `reply` reads this seat's origin, and the voice layer refuses
to speak a reply whose origin was composed by hand.
