// node --test test/companion-start.test.mjs — phase 3 of jgwill/miadi-orchestration-kit#193.
import { test } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { forgetStarts, openSeat, startCompanion, startDone, startState } from "../companion-start.mjs";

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
  // This tide ends only when a timer of this process lets it: a process held by its call never does.
  writeFileSync(join(dir, "tide"), `#!/bin/sh\nfor i in $(seq 100); do [ -e "${dir}/go" ] && exit 0; sleep 0.05; done\ntouch "${dir}/held"\n`);
  chmodSync(join(dir, "tide"), 0o755);
  const path = process.env.PATH;
  process.env.PATH = `${dir}:${path}`;
  let opened = 0;
  const open = async () => { opened += 1; return { ok: true, session: "episode-902-mia-companion" }; };
  const phone = setTimeout(() => writeFileSync(join(dir, "go"), ""), 50);
  try {
    const answers = await Promise.all(["261206220000", "261206220100"].map((take) => startCompanion({ root, folder: FOLDER, takes: [take], hold: () => {}, open })));
    assert.deepEqual(answers.map((one) => one.state), ["starting", "starting"]);
  } finally {
    clearTimeout(phone);
    process.env.PATH = path;
  }
  await startDone(FOLDER);
  assert.equal(opened, 1);
  assert.deepEqual(startState(FOLDER).takes, ["261206220000", "261206220100"]);
  assert.equal(existsSync(join(dir, "held")), false, "the phones waited for tide");
});

// The whole walk of jgwill/Miadi#1197: the page got the end of tide's instructions, "Or omit --run to get a dry-run…".
test("a tide in observer mode is said as such, with the command that changes it", async () => {
  const tide = join(mkdtempSync(join(tmpdir(), "companion-start-")), "tide");
  writeFileSync(tide, `#!/bin/sh
echo "  From your local terminal run:"
echo "    tide mode controller"
echo "  Or omit --run to get a dry-run with the exact tmux commands to run yourself."
echo "⚠ Opening a companion seat requires ACTIVE_CONTROLLER mode."
exit 2
`);
  chmodSync(tide, 0o755);
  const answer = await openSeat("/c/2026-12-06-episode-902-start-fixture", { tide });
  assert.deepEqual([answer.ok, answer.detail], [false, "tide is in observer mode in this account. In a terminal there, run: tide mode controller"]);
});
