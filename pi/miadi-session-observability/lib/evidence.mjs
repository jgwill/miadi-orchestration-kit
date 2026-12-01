import { constants } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { copyFile, mkdir, mkdtemp, open, readFile, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { appendJson, HOOKS, privateWrite, runHook, sanitize, sha256 } from './storage.mjs';

const credentialNames = new Set(['.netrc', '_netrc', '.pgpass', '.npmrc', '.pypirc', '.git-credentials',
  '.htpasswd', '.my.cnf', '.s3cfg', '.dockercfg', 'auth.json', 'kubeconfig', 'rclone.conf', 'wp-config.php']);
const credentialExtension = /\.(key|pem|p12|pfx|tfvars|tfstate(?:\.backup)?|ppk|jks|kdbx|keystore|asc|gpg|secrets?)$/;
const privateDir = /\/(?:\.ssh|\.aws|\.gnupg|\.kube|\.docker|\.config\/gcloud)\//;
function confidential(path) {
  const name = basename(path).toLowerCase();
  if (privateDir.test(path) || path.endsWith('/.config/gh/hosts.yml')) return true;
  if (name === '.env.example') return false;
  return credentialNames.has(name) || credentialExtension.test(name) || name.startsWith('.env') ||
    name.endsWith('.env') || /^(?:credentials|service-account|secrets\.|id_(rsa|dsa|ecdsa|ed25519))/.test(name) ||
    name.includes('credentials') && name.endsWith('.json');
}
const scanTool = name => name === 'bash' || name?.startsWith('mcp__') || name?.startsWith('mcp_');

export async function startScan(store, event) {
  if (!scanTool(event.toolName)) return;
  const dir = await mkdtemp(join(store.dir, '.pi-call-'));
  await writeFile(join(dir, 'start'), '', { mode: 0o600 });
  return dir;
}
export async function clearScan(dir) {
  if (dir) await rm(dir, { recursive: true, force: true });
}

async function storeWritten(store, path, text) {
  const relative = join('written', path.slice(1));
  const dest = join(store.dir, relative);
  const previous = await readFile(dest, 'utf8').catch(error => {
    if (error.code !== 'ENOENT') throw error;
  });
  if (previous === text) return relative;
  await mkdir(dirname(dest), { recursive: true, mode: 0o700 });
  if (previous && !text.startsWith(previous)) {
    for (let version = 1; ; version++) {
      try { await copyFile(dest, dest + '.~' + version + '~', constants.COPYFILE_EXCL); break; }
      catch (error) { if (error.code !== 'EEXIST') throw error; }
    }
  }
  const tmp = dest + '.' + randomUUID() + '.tmp';
  try { await privateWrite(tmp, text); await rename(tmp, dest); }
  finally { await rm(tmp, { force: true }); }
  return relative;
}

async function snapshotFile(store, entry, copy) {
  let file;
  try {
    // A path through a linked directory may actually be inside a credential directory.
    const path = await realpath(entry.path);
    if (path.startsWith(store.dir + '/')) entry.note = 'not copied: session capture';
    else if ([path, entry.path].some(confidential)) {
      entry.note = 'not copied: its name says it may hold credentials';
    } else if (!copy) {
      entry.note = 'not copied: per-call copy limit';
    } else {
      file = await open(entry.path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
      const info = await file.stat();
      entry.size = info.size;
      if (!info.isFile() || info.size > 256 * 1024) entry.note = 'not copied: not a regular file or exceeds 256 KiB';
      else {
        const buffer = Buffer.alloc(info.size + 1);
        const { bytesRead } = await file.read(buffer);
        const bytes = buffer.subarray(0, bytesRead);
        if (bytesRead !== info.size) entry.note = 'not copied: file changed during read';
        else if (bytes.includes(0)) entry.note = 'not copied: binary';
        else {
          const clean = await sanitize({ path: entry.path, content: bytes.toString('utf8') });
          entry.snapshot = await store.snapshot('written', clean);
          entry.copy = await storeWritten(store, clean.path, clean.content);
          entry.sha256 = sha256(bytes);
        }
      }
    }
  } catch { entry.note = 'not copied: unavailable'; }
  finally { await file?.close(); }
  await appendJson(join(store.dir, '_pi_files_written.jsonl'), await sanitize(entry));
}

export async function toolEvidence(store, call, event, ctx, duration) {
  if (!call) return;
  const ids = { session_id: store.id, tool_call_id: event.toolCallId, tool_use_id: event.toolCallId,
    tool_name: event.toolName, prompt_id: call.prompt_id, timestamp: new Date().toISOString() };
  const path = call.input?.path || call.input?.file_path;
  if (path && ['write', 'edit'].includes(event.toolName) && !event.isError) {
    await snapshotFile(store, { ...ids, path: resolve(ctx.cwd, path) }, true);
  }
  if (call.scan) {
    const end = join(call.scan, 'end');
    const result = await runHook(join(HOOKS, 'changed_files.sh'), [resolve(ctx.cwd), join(call.scan, 'start'),
      end, dirname(store.dir), ctx.sessionManager.getSessionFile() || ''], '');
    const paths = result.split('\0').filter(Boolean);
    // find emits absolute paths. A final bare status marks a partial traversal.
    const partial = paths.length && !paths.at(-1).startsWith('/') ? paths.pop() : undefined;
    for (const [i, path] of paths.slice(0, 200).entries()) {
      await snapshotFile(store, { ...ids, path, kind: 'observed_during_call' }, i < 40);
    }
    if (partial || paths.length > 200) await appendJson(join(store.dir, '_pi_files_written.jsonl'),
      await sanitize({ ...ids, note: partial || 'more than 200 files changed' }));
  }
  const command = call.input?.command;
  if (event.toolName === 'bash' && typeof command === 'string' && /\b(?:gh|git|npm|pnpm|yarn|inquiry-weave)\s/.test(command)) {
    const out = (event.content || []).filter(b => b.type === 'text').map(b => b.text).join('\n').slice(0, 65536);
    const rows = await runHook(join(HOOKS, 'publication_receipts.sh'), [store.id], JSON.stringify({
      tool_use_id: event.toolCallId, tool_name: 'Bash', prompt_id: call.prompt_id, cwd: ctx.cwd,
      command, duration_ms: duration, response: { out } }));
    for (const row of rows.split('\n').filter(Boolean)) {
      await appendJson(join(store.dir, '_pi_publications.jsonl'), await sanitize({ ...JSON.parse(row), tool_name: 'bash' }));
    }
  }
}

const imageTypes = new Map([['image/png', 'png'], ['image/jpeg', 'jpg'], ['image/webp', 'webp'], ['image/gif', 'gif']]);
export async function promptImages(store, input, images) {
  if (!Array.isArray(images)) return;
  for (const [i, image] of images.entries()) {
    const row = { session_id: store.id, prompt_id: input.event_id, message_uuid: input.event_id,
      prompt_text: input.payload.text.slice(0, 240), layout: 2, index: i + 1, count: images.length, position: i + 1, media_type: image?.mimeType, read_from: 'input' };
    const ext = imageTypes.get(image?.mimeType);
    if (process.env.MIADI_PI_CAPTURE_PROMPT_IMAGES !== '1') row.note = 'image bytes disabled';
    else if (!ext || image?.type !== 'image') row.note = 'unsupported image';
    else if (!image.data || typeof image.data !== 'string' || image.data.length > 4 * Math.ceil(16 * 1024 * 1024 / 3))
      row.note = 'empty or oversized image';
    else {
      const bytes = Buffer.from(image.data, 'base64');
      if (bytes.toString('base64') !== image.data || bytes.length > 16 * 1024 * 1024) row.note = 'invalid or oversized image';
      else {
        row.path = join('images', input.event_id, String(i + 1).padStart(2, '0') + '-image.' + ext);
        row.kept_from = 'input'; row.bytes = bytes.length; row.sha256 = sha256(bytes);
        await privateWrite(join(store.dir, row.path), bytes);
      }
    }
    await appendJson(join(store.dir, '_pi_images.jsonl'), await sanitize(row));
  }
}
