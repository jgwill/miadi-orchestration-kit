// node --test test/account.test.mjs — a conversation answered from another account of this host
// (jgwill/miadi-orchestration-kit#291): the service opens no seat for it, reads that seat's heartbeat, and refuses
// an answer from any other account.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { hostname, tmpdir, userInfo } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { CaptureService, ConcatSegmentJoiner, FileImportDriver, resolveConfig } from "@miadi/capture-service";
import { accountsDir, announceService, writeMove } from "../../scripts/companion-account.mjs";
import { startCompanion } from "../companion-start.mjs";
import { createApp } from "../server.mjs";

const EPISODE = "2026-09-20-episode-901-phone-fixture";
const OTHER = "nobody";
const ME = userInfo().username;

async function service() {
  const base = mkdtempSync(join(tmpdir(), "phone-account-"));
  const chronicleRoot = join(base, "chronicle");
  mkdirSync(join(chronicleRoot, EPISODE), { recursive: true });
  writeFileSync(join(chronicleRoot, EPISODE, "episode.yaml"), "episode: 901\n");
  const opened = [];
  const config = resolveConfig({}, { port: 8799, host: "127.0.0.1", takesDir: join(base, "takes"), driver: "file-import", publicBaseUrl: "http://127.0.0.1", chronicleRoot, mwApiUrl: "http://wheel.invalid", language: "en" });
  const app = createApp({
    service: new CaptureService({
      config, driver: new FileImportDriver(), joiner: new ConcatSegmentJoiner(), registryClient: { register: async () => ({ success: true, id: "capture:stub" }) },
      transcriber: { name: "stub", transcribe: async () => ({ transcription: "Hello.", translation: "Hello.", model: "stub", language: "en" }) },
    }),
    chronicleRoot, uploadsDir: join(base, "uploads"), repliesDir: join(base, "replies"), listenerDir: join(base, "listeners"), defaultEpisode: EPISODE, recoverEveryMs: 0,
    openCompanion: async ({ folder, takes }) => { opened.push(folder); return { state: "starting", takes }; },
  });
  const server = createServer(app);
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const url = `http://127.0.0.1:${server.address().port}`;
  const shared = accountsDir(chronicleRoot);
  return {
    base, chronicleRoot, opened, shared, url, close: () => server.close(),
    move: (account) => writeMove({ dir: shared, key: EPISODE }, { account, host: hostname(), at: "2026-12-24T14:00:00.000Z" }),
    get: async (path) => (await fetch(`${url}${path}`)).json(),
    record: async () => (await fetch(`${url}/api/takes?episode=${EPISODE}`, { method: "POST", headers: { "content-type": "audio/mp4" }, body: Buffer.from(`bytes ${Math.random()}`) })).json(),
    reply: async (body) => { const r = await fetch(`${url}/api/replies`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ episode: EPISODE, text: "An answer.", ...body }) }); return { status: r.status, ...(await r.json()) }; },
  };
}

test("the page reads the heartbeat of the account that answers, and a take opens no second seat", async () => {
  const s = await service();
  try {
    s.move(OTHER);
    assert.deepEqual((await s.get(`/api/replies?episode=${EPISODE}`)).presence, { state: "away", account: OTHER, seat: true, companion: null, start: null, takeStarts: true });
    // The seat's process is another account's: pid 1 stands for it, which this one may not signal either.
    writeFileSync(join(s.shared, `${EPISODE}.listening.json`), JSON.stringify({ state: "listening", pid: 1, at: new Date().toISOString() }));
    assert.equal((await s.get(`/api/replies?episode=${EPISODE}`)).presence.state, "listening");
    writeFileSync(join(s.shared, `${EPISODE}.listening.json`), JSON.stringify({ state: "listening", pid: 1, at: "2026-12-24T14:00:00.000Z" }));
    const taken = await s.record();
    assert.deepEqual([taken.success, taken.presence.account, taken.companion, s.opened], [true, OTHER, undefined, []]);
    const asked = await startCompanion({ root: s.chronicleRoot, folder: EPISODE, takes: [taken.take], panes: [], hold: () => assert.fail("nothing is held here"), open: () => assert.fail("no seat opens here") });
    assert.deepEqual([asked.state, asked.detail], ["held", "this conversation is answered from the nobody account, and the take waits for the companion there"]);
    s.move(ME);
    await s.record();
    assert.deepEqual(s.opened, [EPISODE], "brought back, a take opens its seat again");
  } finally { s.close(); }
});

test("an answer is posted from the account the conversation is in, and refused from any other", async () => {
  const s = await service();
  const from = (user) => ({ user, host: "gaia", cwd: "/x", multiplexer: "tmux", session: "s" });
  try {
    announceService(s.chronicleRoot);
    assert.equal((await s.reply({ take: "261224100000", origin: from(ME) })).status, 200);
    const stray = await s.reply({ take: "261224100000", origin: from(OTHER) });
    assert.deepEqual([stray.status, stray.error], [409, `this conversation is answered from the ${ME} account, and this answer comes from the nobody account. It was not posted`]);
    s.move(OTHER);
    assert.equal((await s.reply({ take: "261224100100", origin: from(ME) })).status, 409);
    assert.equal((await s.reply({ mark: { id: "m-0mvg4iw5pd4sg", doc: "/x/a.smdf.json" }, origin: from(ME) })).status, 409);
    assert.match((await s.reply({ take: "261224100100" })).error, /a seat that does not name its account/);
    assert.equal((await s.reply({ origin: from(ME) })).status, 200, "a word that answers nothing may come from any account");
    assert.equal((await s.reply({ take: "261224100100", origin: from(OTHER) })).status, 200);
    const said = (await s.get(`/api/replies?episode=${EPISODE}`)).replies.map((reply) => [reply.take, reply.account]);
    assert.deepEqual(said, [["261224100100", OTHER], [null, undefined], ["261224100000", undefined]]);
  } finally { s.close(); }
});

test("a session of another account never starts the service or restarts it", async () => {
  const s = await service();
  const ensure = (port) => new Promise((done) => {
    execFile("bash", [fileURLToPath(new URL("../ensure.sh", import.meta.url))], {
      encoding: "utf8", cwd: s.base,
      env: { PATH: process.env.PATH, HOME: s.base, MIADI_CHRONICLE_ROOT: s.chronicleRoot, MIADI_PHONE_CAPTURE_PORT: String(port), MIADI_PHONE_CAPTURE_STATE_DIR: join(s.base, "state"), MIADI_COMPANION_ACCOUNT_FOR_TESTS: OTHER },
    }, (error, stdout) => done(stdout));
  });
  try {
    announceService(s.chronicleRoot);
    assert.match(await ensure(1), new RegExp(`runs in the ${ME} account, and is not started from this one`));
    assert.throws(() => readFileSync(join(s.base, "state", "service.log")), /ENOENT/);
  } finally { s.close(); }
});
