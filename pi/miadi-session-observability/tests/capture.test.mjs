import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, appendFile, stat, rm, readdir, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { CaptureStore, archiveTranscript, sanitize, sha256, sessionPath, bounded, capRecord, runHook } from '../lib/storage.mjs';
import { registerObserver, usage, text } from '../lib/observer.mjs';
import { registerGuards } from '../lib/guards.mjs';
import { forwardOnce } from '../scripts/forward.mjs';
import { migratedSettings } from '../scripts/migrate-settings.mjs';

// No test reads this account's own decision ledgers.
process.env.MIADI_DECISIONS_DIR = '/nonexistent';
const secret = 'ghp_' + 'fakeTestCredentialValue0123456789';
const rows = async file => (await readFile(file, 'utf8')).trim().split('\n').filter(Boolean).map(line => JSON.parse(line));
function context(id = 'test-session', file) {
  return { cwd: '/test', model: { provider: 'fake-provider', id: 'fake-model' },
    sessionManager: { getSessionId: () => id, getSessionFile: () => file, getSessionName: () => 'capture test' } };
}
async function temporary(t) {
  const root = await mkdtemp(join(tmpdir(), 'miadi-pi-test-'));
  t.after(() => rm(root, { recursive: true, force: true })); return root;
}
async function harness(t) {
  const root = await mkdtemp(join(tmpdir(), 'miadi-pi-test-')), handlers = new Map(), warnings = [];
  let clock = 100;
  registerObserver({ on: (name, fn) => handlers.set(name, fn) }, { root, stateHome: join(root, 'state'), now: () => clock, warn: m => warnings.push(m) });
  const ctx = context();
  const send = async (name, extra = {}, expectNotice = false) => {
    const event = { type: name, ...extra }, original = structuredClone(event);
    const returned = await handlers.get(name)(event, ctx);
    if (expectNotice) assert.match(returned.message.content, /neighbour/);
    else assert.equal(returned, undefined, `${name} must not gate or transform`);
    assert.deepEqual(event, original, `${name} must not mutate events`);
  };
  await send('session_start', { reason: 'startup' });
  t.after(async () => {
    try { await send('session_shutdown', { reason: 'quit' }); }
    finally { await rm(root, { recursive: true, force: true }); }
  });
  return { root, dir: join(root, 'test-session'), send, warnings, ctx, setClock: n => clock = n };
}

test('sanitization protects nested payloads and database URLs', async () => {
  const clean = await sanitize({ input: { text: secret, content: 'postgres://user:password123@host/db' } });
  assert(!JSON.stringify(clean).includes(secret)); assert(!JSON.stringify(clean).includes('password123'));
});

test('large accumulated contexts sanitize completely without splitting secrets or changing message order', async () => {
  const messages = Array.from({ length: 160 }, (_, index) => ({ role: 'user', index,
    content: [{ type: 'text', text: `${'ordinary context '.repeat(500)} ${secret}` }],
    usage: { total_tokens: 12345678 + index } }));
  const value = { type: 'context_with_system', messages,
    credentials: { password: 'long-password-'.repeat(5000) },
    private_key: `-----BEGIN OPENSSH PRIVATE KEY-----\n${'private-material-'.repeat(5000)}\n-----END OPENSSH PRIVATE KEY-----` };
  const original = structuredClone(value);
  assert(Buffer.byteLength(JSON.stringify(value)) > 1024 * 1024);
  const clean = await sanitize(value);
  assert.deepEqual(value, original);
  assert.equal(clean.messages.length, messages.length);
  assert.deepEqual(clean.messages.map(m => m.index), messages.map(m => m.index));
  assert.equal(clean.messages.at(-1).usage.total_tokens, 12345837);
  assert(!JSON.stringify(clean).includes(secret));
  assert(!JSON.stringify(clean).includes('private-material'));
  assert.equal(clean.credentials.password, 'long-p***');
  assert.equal(clean.private_key, '-----BEGIN PRIVATE KEY-----***-----END PRIVATE KEY-----');
});

test('context capture records consecutive snapshots and keeps later tool capture active', async t => {
  const h = await harness(t);
  const messages = Array.from({ length: 90 }, (_, index) => ({ role: 'user', content: `${index}: ${'context '.repeat(500)}${secret}` }));
  for (let turnIndex = 0; turnIndex < 2; turnIndex++) {
    await h.send('turn_start', { turnIndex });
    await h.send('context_with_system', { messages });
  }
  await h.send('tool_call', { toolName: 'read', toolCallId: 'after-context', input: { path: '/test' } });
  const events = await rows(join(h.dir, '_pi_observability.jsonl'));
  const contexts = events.filter(e => e.payload.custom_type === 'context_snapshot');
  assert.deepEqual(contexts.map(e => e.payload.data.request_index), [0, 1]);
  assert.deepEqual(contexts.map(e => e.payload.data.turn_index), [0, 1]);
  const snapshot = JSON.parse(await readFile(join(h.dir, contexts[0].payload.data.snapshot.path), 'utf8'));
  assert.equal(snapshot.messages.length, messages.length);
  assert(!JSON.stringify(snapshot).includes(secret));
  assert.equal(events.at(-1).type, 'tool_call');
  assert.equal(h.warnings.length, 0);
});

test('helper failures carry a safe reason rather than leaking paths or stderr', async t => {
  const root = await temporary(t), script = join(root, 'failing.sh');
  await writeFile(script, `#!/bin/bash\nprintf '%s' '${secret}' >&2\nexit 1\n`);
  await assert.rejects(runHook(script, [], ''), error => {
    assert.equal(error.captureCode, 'helper_exit');
    assert(!JSON.stringify(error).includes(secret));
    assert(!error.message.includes(root));
    return true;
  });
});

test('legacy files, canonical telemetry, timing, errors and snapshot contracts', async t => {
  const h = await harness(t);
  await h.send('input', { text: `hello ${secret}`, source: 'interactive' });
  await h.send('before_agent_start', { prompt: 'hi', systemPrompt: `rules ${secret}`, systemPromptOptions: { selectedTools: ['read'], contextFiles: [{ path: '/AGENTS.md', content: secret }] } });
  await h.send('agent_start'); await h.send('turn_start', { turnIndex: 0 });
  await h.send('context_with_system', { messages: [{ role: 'user', content: secret }] });
  h.setClock(200); await h.send('message_update', { assistantMessageEvent: { type: 'text_delta', delta: 'Hi' } });
  h.setClock(400);
  const message = { role: 'assistant', provider: 'routed', model: 'other-model', content: [{ type: 'text', text: 'Hello' }],
    usage: { input: 2, output: 20, totalTokens: 22, cost: { total: 0.1 } }, stopReason: 'stop' };
  await h.send('message_end', { message });
  await h.send('tool_call', { toolCallId: 'tool-1', toolName: 'bash', input: { command: `echo ${secret}` } });
  h.setClock(450); await h.send('tool_result', { toolCallId: 'tool-1', toolName: 'bash', content: [{ type: 'text', text: 'failed' }], isError: true });
  await h.send('turn_end', { turnIndex: 0, message });
  await h.send('model_select', { model: { provider: 'new-provider', id: 'new-model' }, source: 'set' });
  await h.send('agent_end', { messages: [message] });
  const events = await rows(join(h.dir, '_pi_observability.jsonl'));
  assert.deepEqual(events.map(e => e.seq), events.map((_, i) => i));
  assert.equal(events.filter(e => e.type === 'agent_start').length, 1);
  const assistant = events.find(e => e.type === 'assistant_message');
  assert.equal(assistant.provider, 'routed'); assert.equal(assistant.model, 'other-model');
  assert.equal(assistant.payload.latency_ms, 300); assert.equal(assistant.payload.prefill_ms, 100);
  assert.equal(assistant.payload.generation_ms, 200); assert.equal(assistant.payload.output_tps, 100);
  assert.equal(assistant.payload.usage.cost_total, 0.1);
  assert.equal(events.find(e => e.type === 'tool_result').payload.duration_ms, 50);
  assert.equal(events.filter(e => e.type === 'error').length, 1);
  assert.equal(events.find(e => e.type === 'model_change').model, 'new-model');
  const start = events.find(e => e.type === 'agent_start');
  assert.equal(start.payload.system_prompt_sha256, sha256(start.payload.system_prompt));
  for (const file of await readdir(join(h.dir, '_pi_snapshots'))) {
    const contents = await readFile(join(h.dir, '_pi_snapshots', file), 'utf8');
    assert(!contents.includes(secret)); assert.equal(sha256(contents.trimEnd()), file.match(/-([a-f0-9]{64})\.json$/)[1]);
  }
  assert(!JSON.stringify(events).includes(secret));
  assert(!(await readFile(join(h.dir, '_pi_hooks_all.jsonl'), 'utf8')).includes(secret));
  assert.equal((await stat(join(h.dir, '_pi_observability.jsonl'))).mode & 0o777, 0o600);
  assert.equal((await stat(h.dir)).mode & 0o777, 0o700);
  assert.equal(h.warnings.length, 0);
});

test('reload preserves metadata and sequence without false terminal start/end bindings', async t => {
  const h = await harness(t);
  const original = await rows(join(h.dir, '_terminal_binding.jsonl'));
  await h.send('session_shutdown', { reason: 'reload' });
  await h.send('session_start', { reason: 'reload' });
  const binding = await rows(join(h.dir, '_terminal_binding.jsonl'));
  assert.deepEqual(binding, original);
  const journal = await rows(join(h.dir, '_pi_observability.jsonl'));
  assert.deepEqual(journal.map(e => e.seq), [0, 1, 2]);
  assert.deepEqual(journal.at(-1).payload.miadi.team, original[0].team);
  assert.equal(h.warnings.length, 0);
});

test('a decision model run in the session is one line in its capture, without its inputs', async t => {
  const h = await harness(t), ledgers = join(h.root, 'ledgers');
  await mkdir(ledgers);
  await writeFile(join(ledgers, 'desk.jsonl'), JSON.stringify({ id: 'd-1', ran_in: { agent: 'pi', session: 'test-session' },
    definition: { name: 'Desk', version: '1.0.0', sha256: 'a'.repeat(64) }, outcomes: { move: 'go' }, inputs: { text: 'private' } }) + '\n');
  process.env.MIADI_DECISIONS_DIR = ledgers;
  t.after(() => { process.env.MIADI_DECISIONS_DIR = '/nonexistent'; });
  await h.send('tool_result', { toolCallId: 'x', toolName: 'bash', content: [{ type: 'text', text: 'ok' }], isError: false });
  const file = join(h.dir, '_decisions.jsonl');
  for (let i = 0; i < 100 && !(await stat(join(h.dir, '.decisions.state')).catch(() => null)); i++) await new Promise(r => setTimeout(r, 100));
  const [line, ...more] = await rows(file);
  assert.deepEqual([line.event, line.agent, line.session_id, line.decision.id, line.decision.model.name, line.decision.outcomes, more.length],
    ['session.decision', 'pi', 'test-session', 'd-1', 'Desk', { move: 'go' }, 0]);
  assert.doesNotMatch(await readFile(file, 'utf8'), /private/);
  assert.equal(h.warnings.length, 0);
});

test('model failures, compaction reason and branch navigation map without fabricated lifecycle', async t => {
  const h = await harness(t);
  await h.send('message_end', { message: { role: 'assistant', content: [], stopReason: 'error', errorMessage: 'Synthetic model failure' } });
  await h.send('session_compact', { reason: 'threshold', fromExtension: false, compactionEntry: { tokensBefore: 100, firstKeptEntryId: 'keep', summary: 'Summary' } });
  await h.send('session_compact_failed', { reason: 'overflow', errorMessage: 'Synthetic compaction failure' });
  await h.send('session_tree', { oldLeafId: 'old', newLeafId: 'new', summaryEntry: { summary: 'Branch' } });
  const events = await rows(join(h.dir, '_pi_observability.jsonl'));
  assert.equal(events.filter(e => e.type === 'error').length, 2);
  assert.equal(events.find(e => e.type === 'compaction').payload.reason, 'auto');
  assert.equal(events.find(e => e.type === 'compaction').payload.trigger, 'threshold');
  assert.equal(events.find(e => e.type === 'branch_nav').payload.to_id, 'new');
  assert.equal(h.warnings.length, 0);
});

test('numeric token metadata remains valid JSON while numeric passwords are redacted', async () => {
  const clean = await sanitize({ total_tokens: 12345678, password: 12345678, api_key: 12345678 });
  assert.equal(clean.total_tokens, 12345678); assert.equal(clean.password, '[redacted]'); assert.equal(clean.api_key, '[redacted]');
});

test('resume ordering, partial-journal recovery and duplicate-writer protection', async t => {
  const root = await temporary(t), ctx = context();
  const a = await new CaptureStore(root, 'test-session').init();
  t.after(() => a.close());
  await a.emit('session_start', {}, ctx);
  const duplicate = new CaptureStore(root, 'test-session');
  await assert.rejects(duplicate.init(), /Another capture writer/);
  await a.close();
  await appendFile(join(a.dir, '_pi_observability.jsonl'), '{partial');
  const b = await new CaptureStore(root, 'test-session').init(); t.after(() => b.close());
  await b.emit('session_start', { reason: 'resume' }, ctx);
  assert.deepEqual((await rows(join(b.dir, '_pi_observability.jsonl'))).map(e => e.seq), [0, 1]);
});

test('transcript archive is incremental, sanitized, partial-line safe, and detects rewrites', async t => {
  const root = await temporary(t), source = join(root, 'source.jsonl');
  const store = await new CaptureStore(root, 'archive-test').init(); t.after(() => store.close());
  await writeFile(source, JSON.stringify({ type: 'message', value: secret }) + '\n');
  await archiveTranscript(store, source); await archiveTranscript(store, source);
  const file = join(store.dir, '_transcript_final.jsonl');
  assert.equal((await rows(file)).length, 1); assert(!(await readFile(file, 'utf8')).includes(secret));
  await appendFile(source, '{"partial":'); await archiveTranscript(store, source);
  assert.equal((await rows(file)).length, 1);
  await appendFile(source, 'true}\n'); await archiveTranscript(store, source);
  assert.equal((await rows(file)).length, 2);
  await writeFile(source, '{"replacement":true}\n'); await archiveTranscript(store, source);
  assert.deepEqual(await rows(file), [{ replacement: true }]);
  await appendFile(file, '{"interrupted":true}\n'); await archiveTranscript(store, source);
  assert.deepEqual(await rows(file), [{ replacement: true }]);
});

test('direct file capture lists credentials without copying them', async t => {
  const h = await harness(t), path = join(h.root, '.env');
  await writeFile(path, 'PASSWORD=notforcapture');
  await h.send('tool_call', { toolCallId: 'write-env', toolName: 'write', input: { path, content: secret } });
  await h.send('tool_result', { toolCallId: 'write-env', toolName: 'write', content: [], isError: false });
  const entries = await rows(join(h.dir, '_pi_files_written.jsonl'));
  assert(entries[0].note.includes('credentials')); assert.equal(entries[0].snapshot, undefined);
  const regular = join(h.root, 'output.md'); await writeFile(regular, `safe ${secret}`);
  await h.send('tool_call', { toolCallId: 'write-md', toolName: 'edit', input: { path: regular } });
  await h.send('tool_result', { toolCallId: 'write-md', toolName: 'edit', content: [], isError: false });
  const copied = (await rows(join(h.dir, '_pi_files_written.jsonl')))[1];
  assert(copied.snapshot); assert(!(await readFile(join(h.dir, copied.snapshot.path), 'utf8')).includes(secret));
});

test('capture failures never block tools or disclose exception payloads', async t => {
  const root = await temporary(t), warnings = [], handlers = new Map();
  await writeFile(join(root, 'not-a-dir'), 'x');
  registerObserver({ on: (n, fn) => handlers.set(n, fn) }, { root: join(root, 'not-a-dir'), warn: m => warnings.push(m) });
  assert.equal(await handlers.get('session_start')({ reason: 'startup' }, context()), undefined);
  assert.equal(await handlers.get('tool_call')({ input: { command: secret } }, context()), undefined);
  assert.equal(warnings.length, 1); assert(!warnings.join('').includes(secret));
});

test('a corrupt native transcript never disables capture or loses the shutdown binding', async t => {
  const h = await harness(t), source = join(h.root, 'corrupt.jsonl');
  await writeFile(source, `not-json-${secret}\n`);
  h.ctx.sessionManager.getSessionFile = () => source;
  await h.send('agent_end', { messages: [] });
  await h.send('tool_call', { toolCallId: 'after-corruption', toolName: 'read', input: { path: '/test' } });
  await h.send('session_shutdown', { reason: 'quit' });
  const journal = await rows(join(h.dir, '_pi_observability.jsonl'));
  assert(journal.some(e => e.type === 'tool_call')); assert.equal(journal.at(-1).type, 'session_shutdown');
  assert.equal((await rows(join(h.dir, '_terminal_binding.jsonl'))).at(-1).event, 'session.end');
  assert.equal(h.warnings.length, 2); assert(!h.warnings.join('').includes(secret));
});

test('transport retries stable events, rejects collisions, and checkpoints only acknowledged records', async t => {
  const root = await temporary(t), store = await new CaptureStore(root, 'forward-test').init(); t.after(() => store.close());
  const event = await store.emit('session_start', {}, context('forward-test'));
  const config = { root, id: 'forward-test', url: 'http://127.0.0.1:12345', token: 'fake' };
  await assert.rejects(forwardOnce({ ...config, fetchImpl: async () => { throw Error('offline'); } }));
  let sent;
  assert.equal(await forwardOnce({ ...config, fetchImpl: async (_url, opts) => {
    sent = JSON.parse(opts.body); return Response.json({ ingested: 1, rejected: [] });
  } }), 1);
  assert.equal(sent[0].event_id, event.event_id);
  assert.equal(await forwardOnce({ ...config, fetchImpl: async () => { throw Error('must not call'); } }), 0);
  const second = await store.emit('agent_start', {}, context('forward-test'));
  await assert.rejects(forwardOnce({ ...config, fetchImpl: async url => url.endsWith('/events') ?
    Response.json({ ingested: 0, rejected: [second.event_id] }) : Response.json({ events: [{ event_id: 'conflict' }] }) }), /sequence conflict/);
  assert.equal(await forwardOnce({ ...config, fetchImpl: async url => url.endsWith('/events') ?
    Response.json({ ingested: 0, rejected: [second.event_id] }) : Response.json({ events: [second] }) }), 1);
});

test('settings migration is scoped, additive, idempotent, and preserves unrelated config', () => {
  const original = { theme: 'dark', packages: [{ source: '/other', skills: [] }], extensions: [
    '/opt/binscripts/hooks/pi_hooks/event_capture.ts', '/other/extension.ts', '-builtin:mcp'] };
  const next = migratedSettings(original, '/kit/pi/miadi-session-observability');
  assert.deepEqual(next.extensions, ['/other/extension.ts', '-builtin:mcp']);
  assert.deepEqual(next.packages, [...original.packages, '/kit/pi/miadi-session-observability']);
  assert.equal(original.extensions.length, 3); assert.equal(next.theme, 'dark');
  assert.deepEqual(migratedSettings(next, '/kit/pi/miadi-session-observability'), next);
});

test('limits, invalid paths, and missing costs are explicit', () => {
  for (const id of ['../escape', '.', '..', '/absolute', '']) assert.throws(() => sessionPath('/root', id));
  assert.equal(text('ordinary assistant text', 'thinking'), '');
  assert.equal(usage(undefined).cost_reported, false); assert.equal(usage({ cost: { total: 0 } }).cost_reported, true);
  assert.match(bounded('x'.repeat(100), 10), /truncated/);
  assert.equal(capRecord({ text: 'large' }, 2).omitted, 'record size limit');
  assert.deepEqual(bounded({ type: 'image', data: secret }), { type: 'image', omitted: 'binary payload' });
});

test('one prompt joins images, failed shell writes, publication evidence and the exit handoff', async t => {
  const h = await harness(t);
  const project = await temporary(t);
  h.ctx.cwd = project;
  const data = Buffer.from('attached bytes').toString('base64');
  const image = { type: 'image', mimeType: 'image/png', data };
  t.mock.method(h.ctx.sessionManager, 'getSessionName', () => 'receipt fixture');
  const old = process.env.MIADI_PI_CAPTURE_PROMPT_IMAGES;
  t.after(() => { if (old === undefined) delete process.env.MIADI_PI_CAPTURE_PROMPT_IMAGES;
    else process.env.MIADI_PI_CAPTURE_PROMPT_IMAGES = old; });
  delete process.env.MIADI_PI_CAPTURE_PROMPT_IMAGES;
  await h.send('input', { text: 'one', images: [image] });
  process.env.MIADI_PI_CAPTURE_PROMPT_IMAGES = '1';
  await h.send('input', { text: 'two', images: [image, { ...image, data: 'broken!' }] });
  const [off, kept, bad] = await rows(join(h.dir, '_pi_images.jsonl'));
  assert.match(off.note, /disabled/); assert.match(bad.note, /invalid/);
  assert.equal((await readFile(join(h.dir, kept.path))).toString('base64'), data);
  assert(!(await readFile(join(h.dir, '_pi_hooks_all.jsonl'), 'utf8')).includes(data));
  const markers = join(h.root, 'state/miadi/working');
  await mkdir(markers, { recursive: true });
  await writeFile(join(markers, 'neighbour.json'), JSON.stringify({ session_id: 'neighbour', cwd: project,
    started_at: new Date().toISOString(), harness: 'codex', agent_pid: process.pid, prompt: 'neighbour request' }));
  await h.send('before_agent_start', { prompt: 'two' }, true);
  const marker = join(markers, 'test-session.json');
  assert.equal(JSON.parse(await readFile(marker)).turn_id, kept.prompt_id);
  await h.send('tool_call', { toolName: 'bash', toolCallId: 'opaque|call', input: { command: 'gh issue create && false' } });
  await writeFile(join(project, 'work.md'), 'work ' + secret);
  await writeFile(join(project, '.env'), 'private');
  await h.send('input', { text: 'later steering' });
  await h.send('tool_result', { toolName: 'bash', toolCallId: 'opaque|call', isError: true,
    content: [{ type: 'text', text: 'https://github.com/example/demo/issues/12' }, image] });
  const files = await rows(join(h.dir, '_pi_files_written.jsonl'));
  const doc = files.find(f => f.path.endsWith('work.md'));
  assert.equal(doc.prompt_id, kept.prompt_id);
  assert(!(await readFile(join(h.dir, doc.copy), 'utf8')).includes(secret));
  assert.match(files.find(f => f.path.endsWith('/.env')).note, /credentials/);
  const [publication] = await rows(join(h.dir, '_pi_publications.jsonl'));
  assert.equal(publication.number, 12); assert.equal(publication.prompt_id, kept.prompt_id);
  assert.equal(publication.tool_use_id, doc.tool_use_id);
  await h.send('tool_call', { toolName: 'edit', toolCallId: 'edit', input: { path: 'work.md' } });
  await writeFile(join(project, 'work.md'), 'replaced');
  await h.send('tool_result', { toolName: 'edit', toolCallId: 'edit', content: [] });
  assert.match(await readFile(join(h.dir, doc.copy + '.~1~'), 'utf8'), /^work /);
  await h.send('agent_end', { messages: [] });
  await assert.rejects(stat(marker), { code: 'ENOENT' });
  await h.send('session_shutdown', { reason: 'quit' });
  const report = JSON.parse(await readFile(join(h.dir, '_session_inventory.json')));
  assert.equal(report.images.count, 3); assert.equal(report.publications.count, 1);
  assert.equal(report.last_prompt, 'later steering'); assert.equal(report.binding.event, 'session.end');
  assert.deepEqual(h.warnings, []);
});

test('Pi guard adapter blocks only an explicit refusal and gives an actionable reason', async () => {
  let check;
  registerGuards({ on: (_, fn) => { check = fn; } });
  const call = (command) => check({ toolName: 'bash', input: { command } }, { cwd: '/test' });
  assert.match((await call('tmux kill-server')).reason, /shared tmux server/);
  assert.equal(await call('tmux list-sessions'), undefined);
  assert.equal((await call('git add -A')).block, true);
});

test('mission and former name survive later Pi bindings', async t => {
  const h = await harness(t);
  const dir = join(h.root, 'mission with space', 'demo.v2');
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, 'mission.json'), JSON.stringify({ schema: 'miadi-run/mission@1', id: 'demo.v2',
    prompt: { reference: 'example', version: 2 }, trace: { reference: 'trace' } }));
  await h.send('input', { text: 'Read ' + join(dir, 'prompt.md') + ' whole first' });
  h.ctx.sessionManager.getSessionName = () => 'renamed';
  await h.send('session_info_changed', { name: 'renamed' });
  await h.send('session_shutdown', { reason: 'quit' });
  const bindings = await rows(join(h.dir, '_terminal_binding.jsonl'));
  assert.equal(bindings.filter(b => b.event === 'session.mission').length, 1);
  assert.equal(bindings.at(-1).mission.version, 2);
  assert(bindings.at(-1).name.former.includes('capture test'));
});
