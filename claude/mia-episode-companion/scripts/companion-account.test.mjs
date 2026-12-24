// node --test claude/mia-episode-companion/scripts/companion-account.test.mjs
// Two accounts answer one invented episode, each with its own state: `daemon`, where the capture service runs, and
// `nobody`. Both are accounts of any host, and MIADI_COMPANION_ACCOUNT_FOR_TESTS lets this process be either.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { ACCOUNTS_FOLDER, accountPlace, accountsDir, announceService, answeredBy, isAccountName, runs, serviceElsewhere, writeMove } from "./companion-account.mjs";
import { loadRecord, saveRecord } from "./keep-posted.mjs";
import { findEpisode, writeWake } from "./mia-listen.mjs";

const SCRIPT = fileURLToPath(new URL("./mia-listen.mjs", import.meta.url));
const FOLDER = "2026-01-01-episode-900-fixture";
const [HOME, OTHER] = ["daemon", "nobody"];

function world({ service = HOME } = {}) {
  const base = mkdtempSync(join(tmpdir(), "companion-account-"));
  const root = join(base, "chronicle");
  mkdirSync(join(root, FOLDER), { recursive: true });
  writeFileSync(join(root, FOLDER, "episode.yaml"), "episode: 900\n");
  if (service) announceService(root, { account: service });
  return { base, root, episode: join(root, FOLDER) };
}

function take(w, id, words = `Take ${id}.`) {
  const dir = join(w.episode, "captures", id);
  const name = `transcription_${id}_EN.txt`;
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, name), words);
  writeFileSync(join(dir, "capture.json"), JSON.stringify({
    schema: "miadi.episode-capture.v1", episode: { path: FOLDER, number: 900 }, source: { filename: `${id}.m4a` },
    transcription: { timestamp: new Date().toISOString(), outputs: [{ language: "en", filename: name, relativePath: `captures/${id}/${name}`, bytes: Buffer.byteLength(words), sha256: createHash("sha256").update(words).digest("hex") }] },
  }));
}

// The listener as one account runs it. A port nobody serves: a reply that passes the account's own check is undelivered.
function as(account, w, args, { input = "", env = {} } = {}) {
  return new Promise((done) => {
    const child = execFile("node", [SCRIPT, ...args, "--episode", w.episode], {
      encoding: "utf8",
      env: {
        ...process.env, MIADI_COMPANION_ACCOUNT_FOR_TESTS: account, MIADI_MIA_COMPANION_STATE_DIR: join(w.base, `state-${account}`), MIADI_API_URL: "http://127.0.0.1:9",
        STATELOOM_BRIDGE_URL: "http://127.0.0.1:9", MIADI_PHONE_CAPTURE_PORT: "1", MIADI_MIA_DECIDE: "0", MIADI_KEEP_POSTED: "0", MIADI_SEAT_BOX: "0", ...env,
      },
    }, (error, stdout, stderr) => done({ code: error ? error.code : 0, out: stdout, err: stderr }));
    child.stdin.end(input);
  });
}
const listen = (account, w) => as(account, w, ["await", "--interval", "5", "--timeout", "8"]);
const heard = (run) => [...new Set(run.out.match(/\b2601010000\d\d\b/g) ?? [])];

test("a conversation nobody moved is answered where the capture service runs, and anywhere on a host that never said", () => {
  const w = world();
  const at = accountPlace(findEpisode(w.episode));
  assert.deepEqual(at, { dir: accountsDir(w.root), key: FOLDER });
  assert.equal(answeredBy(at, HOME), null);
  assert.deepEqual(answeredBy(at, OTHER), { account: HOME, since: "", moved: false });
  assert.deepEqual([serviceElsewhere(w.root, HOME), serviceElsewhere(w.root, OTHER)], ["", HOME]);
  const quiet = world({ service: "" });
  assert.equal(answeredBy(accountPlace(findEpisode(quiet.episode)), OTHER), null);
  assert.equal(existsSync(accountsDir(quiet.root)), false, "looking writes nothing");
});

test("a record of another host, or of no account, says nothing here", () => {
  const w = world({ service: "" });
  const at = accountPlace(findEpisode(w.episode));
  writeMove(at, { account: HOME, host: `${hostname()}-other` });
  assert.equal(answeredBy(at, OTHER), null);
  writeMove(at, { account: "../root", host: hostname() });
  assert.equal(answeredBy(at, OTHER), null);
  assert.deepEqual(["jgi", "", "a b", "x;y", undefined].map(isAccountName), [true, false, false, false, false]);
});

test("the shared folder keeps itself out of git, and its files are open to the group whatever the umask", () => {
  const before = process.umask(0o077);
  try {
    const w = world();
    const dir = accountsDir(w.root);
    assert.equal(dir, join(w.base, ACCOUNTS_FOLDER));
    assert.equal(readFileSync(join(dir, ".gitignore"), "utf8"), "*\n");
    assert.equal((statSync(dir).mode & 0o7777).toString(8), "2770");
    assert.equal((statSync(join(dir, "service.json")).mode & 0o777).toString(8), "660");
  } finally {
    process.umask(before);
  }
});

test("a process of another account runs, though this one may not signal it", { skip: process.getuid?.() === 0 }, () => {
  assert.equal(runs(1), true);
  assert.equal(runs(process.pid), true);
  assert.equal(runs(2 ** 22 + 1), false);
});

test("a listener in the other account stops at once and says who answers", async () => {
  const w = world();
  take(w, "260101000001");
  const refused = await listen(OTHER, w);
  assert.equal(refused.code, 5);
  assert.match(refused.out, /Episode 900 is answered from the daemon account, where the capture service runs, not from nobody/);
  assert.deepEqual(heard(refused), [], "it gives no take");
  const reply = await as(OTHER, w, ["reply", "260101000001"], { input: "Mine." });
  assert.deepEqual([reply.code, /not posted/.test(reply.err)], [5, true]);
  const note = await as(OTHER, w, ["reply"], { input: "A word that answers no take." });
  assert.equal(note.code, 3, "a note may come from any account: it reached the page's port");
});

test("moved, a conversation is heard in the other account from where the first one left it, and comes back the same way", async () => {
  const w = world();
  take(w, "260101000001");
  assert.deepEqual(heard(await listen(HOME, w)), ["260101000001"]);
  const busy = await as(HOME, w, ["move", OTHER]);
  assert.deepEqual([busy.code, /260101000001 is being answered here now/.test(busy.err)], [3, true]);
  await as(HOME, w, ["heard", "260101000001"]);
  rmSync(join(w.base, `state-${HOME}`, `${FOLDER}.listening.json`)); // its reply is posted
  take(w, "260101000002");
  const moved = await as(HOME, w, ["move", OTHER]);
  assert.equal(moved.code, 0, moved.err);
  assert.match(moved.out, /unheard, and given with it: 260101000002/);
  assert.equal((await listen(HOME, w)).code, 5);
  assert.deepEqual(heard(await listen(OTHER, w)), ["260101000002"], "not the one already answered");

  // Heard there and never answered: it comes back unheard, and a late answer from there is not posted.
  const kept = await as(OTHER, w, ["move", HOME]);
  assert.equal(kept.code, 3);
  const back = await as(OTHER, w, ["move", HOME, "--now"]);
  assert.match(back.out, /unheard, and given with it: 260101000002/);
  assert.deepEqual(heard(await listen(HOME, w)), ["260101000002"]);
  assert.equal((await as(OTHER, w, ["reply", "260101000002"], { input: "Late." })).code, 5);
});

test("only the account that answers gives a conversation away, to an account that exists", async () => {
  const w = world();
  const taken = await as(OTHER, w, ["move", OTHER]);
  assert.equal(taken.code, 5);
  assert.match(taken.err, /answered from the daemon account, which gives it: sudo -n -u daemon -H bash -lc 'node .* move nobody --episode /);
  assert.equal((await as(HOME, w, ["move", "no-such-account-here"])).code, 2);
  assert.equal((await as(HOME, w, ["move", "nobody; id"])).code, 2);
  assert.match((await as(HOME, w, ["move", HOME])).out, /already answered from the daemon account/);
  assert.equal(existsSync(join(accountsDir(w.root), `${FOLDER}.json`)), false);
});

test("a wake tide still holds is withdrawn with the move, and one it is typing keeps the conversation here", async () => {
  const w = world();
  take(w, "260101000001");
  const bin = join(w.base, "bin");
  mkdirSync(bin);
  const env = { PATH: `${bin}:${process.env.PATH}` };
  const tide = (script) => writeFileSync(join(bin, "tide"), `#!/bin/sh\n${script}\n`, { mode: 0o755 });
  const wakeOf = () => JSON.parse(readFileSync(join(w.base, `state-${HOME}`, `${FOLDER}.wake.json`), "utf8"));
  const before = process.env.MIADI_MIA_COMPANION_STATE_DIR;
  process.env.MIADI_MIA_COMPANION_STATE_DIR = join(w.base, `state-${HOME}`);
  writeWake(findEpisode(w.episode), { version: 1, state: "handed", job: "0".repeat(32), takes: ["260101000001"], marks: [], keys: [] });
  if (before === undefined) delete process.env.MIADI_MIA_COMPANION_STATE_DIR; else process.env.MIADI_MIA_COMPANION_STATE_DIR = before;
  tide("echo 'job is dispatching' >&2; exit 1");
  const typing = await as(HOME, w, ["move", OTHER], { env });
  assert.deepEqual([typing.code, /is being typed into the seat here \(job is dispatching\)/.test(typing.err)], [3, true]);
  assert.equal(wakeOf().state, "handed");
  tide(`echo "$@" >> "${w.base}/tide.log"`);
  assert.match((await as(HOME, w, ["move", OTHER], { env })).out, /given with it: 260101000001/);
  assert.equal(wakeOf().state, "closed:moved");
  assert.match(readFileSync(join(w.base, "tide.log"), "utf8"), /^schedule cancel 0{32}$/m);
});

test("the seat that gave a take away is not asked at its turn's end to write about it", async () => {
  const w = world();
  take(w, "260101000001");
  const env = { ...process.env, MIADI_MIA_COMPANION_STATE_DIR: join(w.base, `state-${HOME}`) };
  await listen(HOME, w);
  saveRecord(env, { folder: FOLDER, episode_root: w.episode, session_id: "sid", takes: { "260101000001": { readings: [] } }, pending: { take: "260101000001" } });
  assert.equal((await as(HOME, w, ["move", OTHER, "--now"])).code, 0);
  const kept = loadRecord(env, FOLDER);
  assert.deepEqual([kept.session_id, kept.takes, kept.pending], ["sid", {}, undefined]);
});
