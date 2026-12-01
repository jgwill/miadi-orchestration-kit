import { join } from 'node:path';
import { HOOKS, runHook } from './storage.mjs';

const tools = new Map(Object.entries({ bash: 'Bash', read: 'Read', grep: 'Grep', edit: 'Edit', write: 'Write' }));
const refusals = {
  git_command_validator: 'Stage and commit the specific files this session changed.',
  session_lookup_guard: 'Use tide agents list or miadi-hooks-interpret digest for session lookup.',
  tmux_server_guard: 'This command would stop the shared tmux server.',
  secret_print_guard: 'This tool would print a credential. Inspect names or masked values.',
  workspace_clone_guard: 'Use the working checkout mapped in stc-workspaces.json.',
};
export function registerGuards(pi) {
  pi.on('tool_call', async (event, ctx) => {
    const tool = tools.get(event.toolName);
    if (!tool) return;
    const args = event.input || {};
    const input = { cwd: ctx.cwd, tool_name: tool, tool_input: {
      command: args.command, file_path: args.path, path: args.path, pattern: args.pattern, output_mode: 'content' } };
    const guard = await runHook(join(HOOKS, 'tool_guards.sh'), [tool], JSON.stringify(input)).catch(() => '');
    if (Object.hasOwn(refusals, guard)) return { block: true, reason: refusals[guard] };
  });
}
