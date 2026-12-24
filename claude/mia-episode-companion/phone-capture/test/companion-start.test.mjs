// node --test test/companion-start.test.mjs — phase 3 of jgwill/miadi-orchestration-kit#193.
import { test } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { forgetStarts, startCompanion, startDone, startState } from "../companion-start.mjs";

const FOLDER = "2026-12-06-episode-902-start-fixture";

function chronicle() {
  const root = join(mkdtempSync(join(tmpdir(), "companion-start-")), "chronicle");
  mkdirSync(join(root, FOLDER), { recursive: true });
  writeFileSync(join(root, FOLDER, "episode.yaml"), "episode: 902\n");
  return root;
}

const seatIn = (root) => [{
  session: "ep902-mia", pane_id: "%5",
  agent: { state: "running", kind: "claude", cwd: join(root, FOLDER), argv: ["claude", "--plugin-dir", "/k/mia-episode-companion"], session_id: "s1", status: "idle" },
}];

test("a seat already in the episode is used: no second seat, the take kept for it", async () => {
  forgetStarts();
  const root = chronicle();
  const held = [];
  let opened = 0;
  const answer = await startCompanion({ root, folder: FOLDER, takes: ["261206220000"], panes: seatIn(root),
    hold: (episode, takes) => held.push([episode.folder, ...takes]), open: async () => { opened += 1; return { ok: true }; } });
  assert.equal(answer.state, "used");
  assert.equal(answer.session, "ep902-mia");
  assert.equal(opened, 0);
  assert.deepEqual(held, [[FOLDER, "261206220000"]]);
});

test("helpers that are not the companion do not stand in for it: the companion is opened beside them", async () => {
  forgetStarts();
  const root = chronicle();
  const helper = (session, pane) => ({ ...seatIn(root)[0], session, pane_id: pane });
  let opened = 0;
  const open = async () => { opened += 1; return { ok: true, session: "episode-902-mia-companion" }; };
  const answer = await startCompanion({ root, folder: FOLDER, takes: ["261206220000"], panes: [helper("ep902-docs", "%5"), helper("ep902-film", "%6")], hold: () => {}, open });
  assert.equal(answer.state, "starting");
  await startDone(FOLDER);
  assert.equal(opened, 1);
  const beside = await startCompanion({ root, folder: FOLDER, takes: ["261206220100"], panes: [helper("ep902-docs", "%5"), helper("episode-902-mia-companion", "%6")], hold: () => {}, open });
  assert.deepEqual([beside.state, beside.session, opened], ["used", "episode-902-mia-companion", 1]);
});

test("with no seat, one is started once, however often the person asks while it starts", async () => {
  forgetStarts();
  const root = chronicle();
  let opened = 0;
  let finish;
  const open = () => { opened += 1; return new Promise((done) => { finish = done; }); };
  const hold = () => {};
  const first = await startCompanion({ root, folder: FOLDER, takes: ["261206220000"], panes: [], hold, open });
  const again = await startCompanion({ root, folder: FOLDER, takes: ["261206220100"], panes: [], hold, open });
  assert.equal(first.state, "starting");
  assert.deepEqual(again.takes, ["261206220000", "261206220100"]);
  assert.equal(opened, 1);
  finish({ ok: true, session: "episode-902-mia-companion" });
  const done = await startDone(FOLDER);
  assert.equal(done.state, "started");
  assert.equal(startState(FOLDER).session, "episode-902-mia-companion");
});

test("a seat that did not start says why", async () => {
  forgetStarts();
  const root = chronicle();
  await startCompanion({ root, folder: FOLDER, takes: ["261206220000"], panes: [], hold: () => {},
    open: async () => ({ ok: false, detail: "launcher miacompanionyolo not found" }) });
  const done = await startDone(FOLDER);
  assert.deepEqual([done.state, done.detail], ["failed", "launcher miacompanionyolo not found"]);
});

test("two takes sent at once, with a slow tide: one companion starts, and the phones are answered meanwhile", async () => {
  forgetStarts();
  const root = chronicle();
  const dir = mkdtempSync(join(tmpdir(), "companion-start-slow-"));
  writeFileSync(join(dir, "tide"), "#!/bin/sh\nsleep 0.6\n");
  chmodSync(join(dir, "tide"), 0o755);
  const path = process.env.PATH;
  process.env.PATH = `${dir}:${path}`;
  let opened = 0;
  const open = async () => { opened += 1; return { ok: true, session: "episode-902-mia-companion" }; };
  let longest = 0;
  let last = Date.now();
  const beat = setInterval(() => { longest = Math.max(longest, Date.now() - last); last = Date.now(); }, 20);
  try {
    const answers = await Promise.all(["261206220000", "261206220100"].map((take) => startCompanion({ root, folder: FOLDER, takes: [take], hold: () => {}, open })));
    longest = Math.max(longest, Date.now() - last);
    assert.deepEqual(answers.map((one) => one.state), ["starting", "starting"]);
  } finally {
    clearInterval(beat);
    process.env.PATH = path;
  }
  await startDone(FOLDER);
  assert.equal(opened, 1);
  assert.deepEqual(startState(FOLDER).takes, ["261206220000", "261206220100"]);
  assert.ok(longest < 500, `the process was held for ${longest} ms, and tide sleeps 600 ms`);
});
