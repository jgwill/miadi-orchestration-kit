// node --test claude/mia-episode-companion/scripts/companion-wake.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const base = mkdtempSync(join(tmpdir(), "companion-wake-"));
process.env.MIADI_MIA_COMPANION_STATE_DIR = join(base, "state");
const { companionFolders, companionSeats, wakeTick } = await import("./companion-wake.mjs");

const ROOT = join(base, "chronicle");
const FOLDER = "2026-01-01-episode-900-fixture";
mkdirSync(join(ROOT, FOLDER), { recursive: true });
writeFileSync(join(ROOT, FOLDER, "episode.yaml"), "episode: 900\n");
mkdirSync(process.env.MIADI_MIA_COMPANION_STATE_DIR, { recursive: true });
writeFileSync(join(process.env.MIADI_MIA_COMPANION_STATE_DIR, `${FOLDER}.json`), "{}");
writeFileSync(join(process.env.MIADI_MIA_COMPANION_STATE_DIR, `${FOLDER}.listening.json`), "{}");

const seat = (session, cwd, { argv = ["claude", "--plugin-dir", "/kit/claude/mia-episode-companion"], state = "running", kind = "claude" } = {}) =>
  ({ session, pane_id: `%${session}`, agent: { kind, state, session_id: `sid-${session}`, status: "idle", cwd, argv } });
const wakeFile = join(base, "wake.txt");

test("the companion episodes are the state files, not their heartbeats or wakes", () => {
  writeFileSync(join(process.env.MIADI_MIA_COMPANION_STATE_DIR, `${FOLDER}.wake.json`), "{}");
  assert.deepEqual([...companionFolders()], [FOLDER]);
});

test("a Mia seat is a running claude in an episode folder, launched with the plugin or named for it", () => {
  const folders = new Set([FOLDER]);
  const seats = companionSeats([
    seat("episode-900-mia-companion", join(ROOT, FOLDER)),
    seat("named-only", join(ROOT, FOLDER, "lanes"), { argv: ["claude"] }),
    seat("lane-in-a-worktree", "/a/ws/x", {}),
    seat("exited", join(ROOT, FOLDER), { state: "exited" }),
    seat("codex", join(ROOT, FOLDER), { kind: "codex" }),
    seat("other-episode", join(ROOT, "2026-01-02-episode-901"), {}),
  ], ROOT, folders);
  assert.deepEqual([...seats.keys()], [FOLDER]);
  assert.deepEqual(seats.get(FOLDER).map((s) => s.session), ["episode-900-mia-companion"]);
});

test("a ready wake goes to the seat's queue once, and waits while its job is open", async () => {
  const panes = [seat("episode-900-mia-companion", join(ROOT, FOLDER))];
  const scheduled = [];
  const statuses = { job1: "pending" };
  let composed = 0;
  const options = {
    root: ROOT, panes, folders: new Set([FOLDER]),
    compose: async () => { composed += 1; return { wake: { version: 1, state: "pending", file: wakeFile, takes: ["260101000010"], marks: [] } }; },
    schedule: (target, text) => { scheduled.push([target.session, target.pane, text]); return "job1"; },
    status: (job) => statuses[job],
  };
  const [first] = await wakeTick(options);
  assert.equal(first.handed, "job1");
  assert.equal(scheduled.length, 1);
  assert.deepEqual(scheduled[0].slice(0, 2), ["episode-900-mia-companion", "%episode-900-mia-companion"]);
  assert.match(scheduled[0][2], new RegExp(`^NEW TAKE FROM .* in episode 900, while no listener ran on it: .*${wakeFile}\\. Read that file whole`));
  assert.doesNotMatch(scheduled[0][2], /\n/, "one line: tide confirms it arrived");
  const handed = JSON.parse(readFileSync(join(process.env.MIADI_MIA_COMPANION_STATE_DIR, `${FOLDER}.wake.json`), "utf8"));
  assert.equal(handed.state, "handed");
  assert.equal(handed.sessionId, "sid-episode-900-mia-companion");

  const [second] = await wakeTick(options);
  assert.deepEqual([second.waiting, second.status, composed, scheduled.length], ["job1", "pending", 1, 1]);

  statuses.job1 = "submitted";
  options.compose = async () => { composed += 1; return { reason: "nothing unheard" }; };
  const [third] = await wakeTick(options);
  assert.equal(third.nothing, "nothing unheard");
  const closed = JSON.parse(readFileSync(join(process.env.MIADI_MIA_COMPANION_STATE_DIR, `${FOLDER}.wake.json`), "utf8"));
  assert.equal(closed.state, "submitted", "typed: the next take may wake the seat again");
});

test("two seats in one episode, or a queue that refuses, wake nobody and keep the wake", async () => {
  const two = [seat("episode-900-mia-companion", join(ROOT, FOLDER)), seat("ep900-mia-companion-2", join(ROOT, FOLDER))];
  const [skipped] = await wakeTick({ root: ROOT, panes: two, folders: new Set([FOLDER]), compose: async () => assert.fail("no wake for two seats") });
  assert.match(skipped.skipped, /2 Mia seats/);
  writeFileSync(join(process.env.MIADI_MIA_COMPANION_STATE_DIR, `${FOLDER}.wake.json`), "{}");
  const [held] = await wakeTick({
    root: ROOT, panes: two.slice(0, 1), folders: new Set([FOLDER]),
    compose: async () => ({ wake: { state: "pending", file: wakeFile, takes: ["t"], marks: [] } }),
    schedule: () => { throw new Error("Select one verified agent"); },
  });
  assert.match(held.held, /kept for the next pass: Select one verified agent/);
});

test("tide not answering is said once, not per episode", async () => {
  assert.deepEqual(await wakeTick({ root: ROOT, panes: { error: "tide is not on PATH" } }), [{ skipped: "tide could not list the panes: tide is not on PATH" }]);
});

test("the wake is scheduled after the usage limit, and without the flag on a tide that lacks it", async () => {
  const { scheduleWake } = await import("./companion-wake.mjs");
  const dir = mkdtempSync(join(tmpdir(), "companion-wake-tide-"));
  const log = join(dir, "args");
  const stub = (rejects) => {
    const path = join(dir, rejects ? "old-tide" : "tide");
    writeFileSync(path, `#!/bin/sh
echo "$@" >> ${log}
${rejects ? 'case "$*" in *--after-limit*) echo "Error: No such option: --after-limit" >&2; exit 2;; esac' : ""}
cat > /dev/null
echo "0123456789abcdef0123456789abcdef  s  now"
`);
    chmodSync(path, 0o755);
    return path;
  };
  const seat = { session: "s", pane: "%1" };
  assert.equal(scheduleWake(seat, "wake", { tide: stub(false) }), "0123456789abcdef0123456789abcdef");
  assert.match(readFileSync(log, "utf8"), /--file - --after-limit\n$/);
  writeFileSync(log, "");
  assert.equal(scheduleWake(seat, "wake", { tide: stub(true) }), "0123456789abcdef0123456789abcdef");
  const calls = readFileSync(log, "utf8").trim().split("\n");
  assert.equal(calls.length, 2);
  assert.match(calls[1], /--file -$/);
});

test("a seat the phone is starting is left to tide: no wake is typed into it meanwhile", async () => {
  const panes = [seat("episode-900-mia-companion", join(ROOT, FOLDER))];
  let composed = 0;
  const [record] = await wakeTick({
    root: ROOT, panes, folders: new Set([FOLDER]), starting: (folder) => folder === FOLDER,
    compose: async () => { composed += 1; return { wake: { takes: ["260101000010"], marks: [] } }; },
    schedule: () => { throw new Error("nothing is scheduled"); },
    status: () => "pending",
  });
  assert.equal(composed, 0);
  assert.match(record.nothing, /being started/);
});
