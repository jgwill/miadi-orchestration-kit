// node --test claude/mia-episode-companion/scripts/companion-wake.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const base = mkdtempSync(join(tmpdir(), "companion-wake-"));
process.env.MIADI_MIA_COMPANION_STATE_DIR = join(base, "state");
// Wakes composed here are of fixture takes: the keep-posted model stays off for them.
process.env.MIADI_KEEP_POSTED = "0";
// No pass of these tests looks at a real pane's input box; the one about it passes its own.
process.env.MIADI_SEAT_BOX = "0";
const { companionFolders, companionSeats, companionSeen, wakeAnswered, wakeLogger, wakePrompt, wakeTarget, wakeTick } = await import("./companion-wake.mjs");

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
  assert.match(scheduled[0][2], new RegExp(`^NEW TAKE FROM .* in episode 900\\. .* recorded a take on the phone page for the companion of episode 900\\. No listener ran on the episode, so the capture service woke this seat\\. The wake your listener would have given is in ${wakeFile}\\. Read that file whole`));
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

test("two seats with no companion among them, or a queue that refuses, wake nobody and keep the wake", async () => {
  const two = [seat("episode-900-mia-companion", join(ROOT, FOLDER)), seat("ep900-mia-companion-2", join(ROOT, FOLDER))];
  const plain = [seat("ep900-docs-pass", join(ROOT, FOLDER)), seat("ep900-review", join(ROOT, FOLDER))];
  const [skipped] = await wakeTick({ root: ROOT, panes: plain, folders: new Set([FOLDER]), compose: async () => assert.fail("no wake for two seats") });
  assert.match(skipped.skipped, /2 Mia seats run in this episode and no session among them is named/);
  assert.deepEqual(companionSeen(FOLDER), { session: "", wakes: false, why: skipped.skipped });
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
  assert.equal(await scheduleWake(seat, "wake", { tide: stub(false) }), "0123456789abcdef0123456789abcdef");
  assert.match(readFileSync(log, "utf8"), /--file - --after-limit\n$/);
  writeFileSync(log, "");
  assert.equal(await scheduleWake(seat, "wake", { tide: stub(true) }), "0123456789abcdef0123456789abcdef");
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

const TWO = "2026-01-02-episode-902-two-seats";
mkdirSync(join(ROOT, TWO), { recursive: true });
writeFileSync(join(ROOT, TWO, "episode.yaml"), "episode: 902\n");

test("among several Mia seats, the wake goes to the one session named *-mia-companion (Episode 587, take 261207120501)", async () => {
  const panes = [seat("ep902-docs-pass", join(ROOT, TWO)), seat("episode-902-mia-companion", join(ROOT, TWO))];
  const scheduled = [];
  const [record] = await wakeTick({
    root: ROOT, panes, folders: new Set([TWO]),
    compose: async () => ({ wake: { takes: ["261207120501"], marks: [], file: wakeFile } }),
    schedule: (target) => { scheduled.push(target.session); return "job2"; },
    status: () => "pending",
  });
  assert.deepEqual([record.handed, record.seat, scheduled], ["job2", "episode-902-mia-companion", ["episode-902-mia-companion"]]);
  assert.deepEqual(companionSeen(TWO), { session: "episode-902-mia-companion", wakes: true });
});

test("several Mia seats and not exactly one companion among them: the wake is held, and the record says why", () => {
  const two = (a, b) => [{ session: a }, { session: b }];
  assert.match(wakeTarget(two("ep902-docs-pass", "ep902-review")).why, /no session among them is named \*-mia-companion \(ep902-docs-pass, ep902-review\)/);
  assert.match(wakeTarget(two("episode-902-mia-companion", "old-mia-companion")).why, /2 sessions named \*-mia-companion/);
  assert.equal(wakeTarget([{ session: "ep902-lane" }]).seat.session, "ep902-lane", "a seat alone is woken whatever its name");
});

test("the journal gets a skip once, when it begins or changes, and the pass that ends it", () => {
  const lines = [];
  const record = wakeLogger((line) => lines.push(line));
  const held = { folder: TWO, skipped: "2 Mia seats run in this episode and no session among them is named *-mia-companion (a, b), so none is woken" };
  record([held]);
  record([held]);
  record([held]);
  assert.equal(lines.length, 1, "not every 30 s");
  record([{ ...held, skipped: "2 sessions named *-mia-companion run in this episode (a-mia-companion, b-mia-companion), so none is woken" }]);
  assert.equal(lines.length, 2, "a changed reason is logged");
  record([{ folder: TWO, seat: "episode-902-mia-companion", nothing: "nothing unheard" }]);
  assert.equal(lines.length, 3, "the pass that ends it is logged");
  record([{ folder: TWO, seat: "episode-902-mia-companion", nothing: "nothing unheard" }]);
  record([{ skipped: "tide could not list the panes: spawnSync tide ETIMEDOUT" }]);
  record([{ skipped: "tide could not list the panes: spawnSync tide ETIMEDOUT" }]);
  record([]);
  assert.deepEqual(lines.slice(3).map((line) => line.replace(/^\[companion-wake\] /, "")),
    ['{"skipped":"tide could not list the panes: spawnSync tide ETIMEDOUT"}', "tide lists the panes again"]);
  record([{ folder: TWO, seat: "s", handed: "job3", takes: ["1"] }]);
  assert.equal(lines.length, 6, "every wake handed is logged");
});

test("the typed line names the person, the phone page, the missing listener and the capture service, on one line", () => {
  const before = process.env.MIADI_MIA_COMPANION_PERSON_NAME;
  process.env.MIADI_MIA_COMPANION_PERSON_NAME = "Guillaume";
  try {
    const line = wakePrompt({ takes: ["261207120501"], marks: [], file: "/s/wake.txt" }, { folder: TWO, number: 902 });
    assert.equal(line, "NEW TAKE FROM GUILLAUME in episode 902. Guillaume recorded a take on the phone page for the companion of episode 902. "
      + "No listener ran on the episode, so the capture service woke this seat. The wake your listener would have given is in /s/wake.txt. "
      + "Read that file whole, answer it as you answer a listener's wake, then re-arm the listener.");
    assert.match(wakePrompt({ takes: [], marks: ["m-1", "m-2"], file: "/s/w" }, { folder: TWO, number: 902 }), /^NEW MARKS FROM GUILLAUME in episode 902\. Guillaume left 2 marks on the phone page/);
  } finally {
    if (before === undefined) delete process.env.MIADI_MIA_COMPANION_PERSON_NAME; else process.env.MIADI_MIA_COMPANION_PERSON_NAME = before;
  }
});

const HELD = "2026-01-03-episode-903-held-wake";
mkdirSync(join(ROOT, HELD), { recursive: true });
writeFileSync(join(ROOT, HELD, "episode.yaml"), "episode: 903\n");
const heldWake = (fields = {}) => writeFileSync(join(process.env.MIADI_MIA_COMPANION_STATE_DIR, `${HELD}.wake.json`),
  JSON.stringify({ version: 1, state: "handed", job: "job9", file: wakeFile, takes: ["261207124555"], marks: [], seat: "episode-903-mia-companion", ...fields }));
const readHeld = () => JSON.parse(readFileSync(join(process.env.MIADI_MIA_COMPANION_STATE_DIR, `${HELD}.wake.json`), "utf8"));

test("while tide holds a wake, the wake records why, for the phone page", async () => {
  heldWake();
  const panes = [seat("episode-903-mia-companion", join(ROOT, HELD))];
  const [record] = await wakeTick({ root: ROOT, panes, folders: new Set([HELD]), status: () => ({ status: "pending", reason: "composing" }),
    compose: async () => assert.fail("no second wake while one is held"), cancel: () => assert.fail("not answered") });
  assert.deepEqual([record.waiting, record.status, record.reason], ["job9", "pending", "composing"]);
  assert.deepEqual([readHeld().state, readHeld().jobStatus, readHeld().jobReason], ["handed", "pending", "composing"]);
});

test("a held wake whose takes the seat answered in its own turn is cancelled, never typed (take 261207124555, job dfebdbf4)", async () => {
  heldWake();
  const panes = [seat("episode-903-mia-companion", join(ROOT, HELD))];
  const cancelled = [];
  const [record] = await wakeTick({ root: ROOT, panes, folders: new Set([HELD]), status: () => ({ status: "pending", reason: "busy" }),
    answered: (folder, wake) => folder === HELD && wake.takes.includes("261207124555"), cancel: (job) => cancelled.push(job),
    compose: async () => assert.fail("nothing is composed in the pass that cancels") });
  assert.deepEqual([record.cancelled, cancelled], ["job9", ["job9"]]);
  assert.equal(readHeld().state, "closed:answered");
  const lines = [];
  wakeLogger((line) => lines.push(line))([record]);
  assert.equal(lines.length, 1, "a cancel is logged");
});

test("a seat the usage limit stopped is left to go on by itself at the reset (jgwill/Miadi#850)", async () => {
  const { limitHolds } = await import("./companion-wake.mjs");
  const dir = mkdtempSync(join(tmpdir(), "companion-wake-usage-"));
  const now = Date.parse("2026-01-01T12:00:00.000Z");
  const tide = (name, watched, used, resets) => {
    const path = join(dir, name);
    const answer = JSON.stringify({ subscriptions: [{ program: "codex", windows: [{ name: "5h", used_percent: 100, resets_at: "2026-01-02T00:00:00+00:00" }] }, { program: "claude", windows: [{ name: "5h", used_percent: used, resets_at: resets }, { name: "week (Opus)", used_percent: 100, resets_at: "2026-01-03T00:00:00+00:00" }] }] });
    writeFileSync(path, `#!/bin/sh\nif [ "$2" = continue ]; then printf 'on\\n${watched}\\n'; else echo '${answer}'; fi\n`);
    chmodSync(path, 0o755);
    return path;
  };
  const one = { session: "episode-900-mia-companion" };
  const soon = "2026-01-01T14:00:00+00:00";
  assert.equal(await limitHolds(one, { now, tide: tide("free", "another-seat  pending  ", 40, soon) }), false);
  assert.equal(await limitHolds(one, { now, tide: tide("watched", "episode-900-mia-companion  pending  waiting", 40, soon) }), true);
  assert.equal(await limitHolds(one, { now, tide: tide("done", "episode-900-mia-companion  settled  ", 40, soon) }), false);
  assert.equal(await limitHolds(one, { now, tide: tide("used", "", 100, soon) }), true);
  assert.equal(await limitHolds(one, { now, tide: tide("reset", "", 100, "2026-01-01T11:00:00+00:00") }), false);
  assert.equal(await limitHolds(one, { now, tide: join(dir, "absent") }), false, "a tide without usage holds nothing");
});

test("a pass gives back what the seat heard and never answered, for a seat waiting at its prompt", async () => {
  const asked = [];
  const since = Date.parse("2026-01-01T00:00:00.000Z");
  const pane = (status) => { const one = seat("episode-900-mia-companion", join(ROOT, FOLDER)); return { ...one, agent: { ...one.agent, status, updated_at: since } }; };
  writeFileSync(join(process.env.MIADI_MIA_COMPANION_STATE_DIR, `${FOLDER}.wake.json`), "{}");
  const scheduled = [];
  const options = {
    root: ROOT, folders: new Set([FOLDER]),
    giveBack: (episode, { quietSince, answered }) => { asked.push([quietSince, answered("260101000030"), answered("260101000031")]); return quietSince ? ["260101000030"] : []; },
    answered: (folder, wake) => wake.takes.includes("260101000031"),
    compose: async () => ({ wake: { version: 1, state: "pending", file: wakeFile, takes: ["260101000030"], marks: [], late: ["260101000030"] } }),
    schedule: (target, text) => { scheduled.push(text); return "job30"; },
    status: () => "pending",
  };
  const [back, handed] = await wakeTick({ ...options, panes: [pane("shell")] });
  assert.deepEqual([back.back, handed.handed], [["260101000030"], "job30"]);
  assert.match(scheduled[0], /^UNANSWERED TAKE FROM .* in episode 900\. .* no reply reached the page, so the capture service gives it back\. The wake is in /);
  assert.doesNotMatch(scheduled[0], /\n|No listener ran/);
  writeFileSync(join(process.env.MIADI_MIA_COMPANION_STATE_DIR, `${FOLDER}.wake.json`), "{}");
  await wakeTick({ ...options, panes: [pane("busy")], compose: async () => ({ reason: "nothing unheard" }) });
  assert.deepEqual(asked, [[since, false, true], [0, false, true]], "the seat's quiet time is tide's, and a seat at work has none");
  const lines = [];
  wakeLogger((line) => lines.push(line))([{ folder: FOLDER, back: ["260101000030"] }]);
  assert.equal(lines.length, 1, "the journal says it");
});

test("a wake is answered when every take and mark it carries has a reply", () => {
  const wake = { takes: ["261207124555", "261207124700"], marks: ["m-1"] };
  assert.equal(wakeAnswered(wake, [{ take: "261207124555" }]), false);
  assert.equal(wakeAnswered(wake, [{ take: "261207124555" }, { take: "261207124700" }, { take: null, mark: { id: "m-1" } }]), true);
  assert.equal(wakeAnswered(wake, [{ take: "261207124700", also: ["261207124555"], mark: { id: "m-1" } }]), true, "one reply that names both takes");
  assert.equal(wakeAnswered({ takes: [], marks: [] }, [{ take: "1" }]), false, "an empty wake is not answered");
  assert.equal(wakeAnswered(wake, [{ take: null, text: "a typed message" }]), false);
});

test("a wake written but never handed is closed when the seat answers its takes meanwhile", async () => {
  heldWake({ state: "pending", job: undefined });
  const panes = [seat("episode-903-mia-companion", join(ROOT, HELD))];
  const [record] = await wakeTick({ root: ROOT, panes, folders: new Set([HELD]),
    compose: async () => ({ wake: readHeld(), again: true }), answered: () => true,
    schedule: () => assert.fail("an answered wake is never handed") });
  assert.match(record.nothing, /answered before it was handed/);
  assert.equal(readHeld().state, "closed:answered");
});

test("a refused hand-off is logged with tide's own words, once", async () => {
  heldWake({ state: "pending", job: undefined });
  const panes = [seat("episode-903-mia-companion", join(ROOT, HELD))];
  const refuse = () => { const error = new Error("Command failed: tide schedule add --at " + Date.now()); error.stderr = "Error: Select one verified agent in episode-903-mia-companion: no matching live binding\n"; throw error; };
  const options = { root: ROOT, panes, folders: new Set([HELD]), compose: async () => ({ wake: readHeld(), again: true }), schedule: refuse };
  const lines = [];
  const record = wakeLogger((line) => lines.push(line));
  record(await wakeTick(options));
  await new Promise((done) => setTimeout(done, 5));
  record(await wakeTick(options));
  assert.equal(lines.length, 1);
  assert.match(lines[0], /not handed, kept for the next pass: Error: Select one verified agent in episode-903-mia-companion: no matching live binding/);
  assert.deepEqual([readHeld().state, readHeld().heldReason, readHeld().seat], ["pending", "Error: Select one verified agent in episode-903-mia-companion: no matching live binding", "episode-903-mia-companion"]);
});

// Take 261207130423: written is not heard. The pass marks a wake's takes heard when tide typed it, and leaves
// them unheard when nothing was typed.
test("a wake tide typed makes its takes heard and says Mia answers; a cancelled one is written again", async () => {
  const panes = [seat("episode-903-mia-companion", join(ROOT, HELD))];
  const heard = [];
  const scheduled = [];
  const options = { root: ROOT, panes, folders: new Set([HELD]), heard: (episode, wake, { beat = false } = {}) => { heard.push([wake.job, beat]); return "t"; },
    compose: async () => ({ wake: { version: 1, state: "pending", file: wakeFile, takes: ["261207130423"], marks: [] } }),
    schedule: () => { scheduled.push(1); return "job10"; } };
  heldWake();
  await wakeTick({ ...options, status: () => ({ status: "submitted", reason: "" }) });
  assert.deepEqual(heard, [["job9", true]], "typed and not answered: heard, and the page says Mia answers");
  heldWake();
  heard.length = 0;
  await wakeTick({ ...options, status: () => ({ status: "submitted", reason: "" }), answered: (folder, wake) => wake.job === "job9" });
  assert.deepEqual(heard, [["job9", false]], "typed after the seat answered: heard, no answering beat");
  heldWake();
  heard.length = 0;
  scheduled.length = 0;
  const [rewritten] = await wakeTick({ ...options, status: () => ({ status: "cancelled", reason: "" }) });
  assert.deepEqual([heard.length, scheduled.length, rewritten.handed], [0, 1, "job10"], "cancelled by hand, nothing typed: still unheard, handed again");
});

test("a job tide cannot be asked about keeps its wake waiting, never a second job", async () => {
  heldWake();
  const panes = [seat("episode-903-mia-companion", join(ROOT, HELD))];
  const [record] = await wakeTick({ root: ROOT, panes, folders: new Set([HELD]), status: () => ({ status: "unreachable", reason: "ETIMEDOUT" }),
    compose: async () => assert.fail("no wake composed while the job may still type"), heard: () => assert.fail("nothing typed") });
  assert.deepEqual([record.waiting, record.status, readHeld().state], ["job9", "unreachable", "handed"]);
});

test("a listener re-armed while tide holds the wake cancels the job: the listener hears the take", async () => {
  heldWake();
  const panes = [seat("episode-903-mia-companion", join(ROOT, HELD))];
  const cancelled = [];
  const [record] = await wakeTick({ root: ROOT, panes, folders: new Set([HELD]), status: () => ({ status: "pending", reason: "busy" }),
    listening: () => true, cancel: (job) => cancelled.push(job), heard: () => assert.fail("the listener marks what it hears"),
    compose: async () => assert.fail("nothing is composed in the pass that cancels") });
  assert.deepEqual([record.cancelled, cancelled, readHeld().state], ["job9", ["job9"], "closed:listener"]);
});

test("a pass sends the text left in the companion's input box, listener or not, and the journal never holds its words", async () => {
  const panes = [seat("episode-900-mia-companion", join(ROOT, FOLDER))];
  const boxes = new Map();
  const looked = [];
  const pass = (box) => wakeTick({
    root: ROOT, panes, folders: new Set([FOLDER]), boxes, compose: async () => ({ reason: "a listener runs on this episode" }),
    sendBox: async ({ pane, memory }) => { looked.push([pane, memory === boxes]); return box; },
  });
  const logged = [];
  const record = wakeLogger((line) => logged.push(line));
  record(await pass({ state: "typing", text: "my private words" }));
  record(await pass({ state: "sent", text: "my private words", partial: false }));
  record(await pass({ state: "sent", text: "my private words", partial: true }));
  for (let i = 0; i < 3; i += 1) record(await pass({ state: "stuck", text: "my private words", why: "Enter was pressed and the text is still there" }));
  assert.deepEqual(looked[0], ["%episode-900-mia-companion", true]);
  assert.equal(logged.length, 3, "a text that is not sent is said once");
  assert.match(logged[0], /a text of 16 characters left in the input box, sent with Enter/);
  assert.match(logged[1], /a text longer than its box/);
  assert.match(logged[2], /is not sent: Enter was pressed and the text is still there/);
  assert.doesNotMatch(logged.join("\n"), /private/);
});

test("a seat whose conversation is answered from another account is never woken, and is not the one a take wakes", async () => {
  const { accountsDir, writeMove } = await import("./companion-account.mjs");
  const { hostname } = await import("node:os");
  const at = { dir: accountsDir(ROOT), key: FOLDER };
  const panes = [seat("episode-900-mia-companion", join(ROOT, FOLDER))];
  let composed = 0;
  const options = {
    root: ROOT, panes, folders: new Set([FOLDER]), schedule: () => "job9", status: () => "pending", listening: () => false,
    giveBack: () => { composed += 1; return []; }, compose: async () => { composed += 1; return { reason: "nothing unheard" }; },
  };
  writeMove(at, { account: "nobody", host: hostname() });
  try {
    const [moved] = await wakeTick(options);
    assert.deepEqual([moved.nothing, composed], ["answered from the nobody account", 0]);
    assert.deepEqual(companionSeen(FOLDER), { session: "", wakes: false, why: "it is answered from the nobody account" });
  } finally {
    rmSync(at.dir, { recursive: true });
  }
  await wakeTick(options);
  assert.ok(composed > 0, "brought back, it is looked after again");
  assert.equal(companionSeen(FOLDER).wakes, true);
});

// The capture service runs these passes in the process that answers the phones: while tide thought for 3 to 20 s, every
// page waited, 11 s in the walk of jgwill/Miadi#1197.
test("a pass that waits for a slow tide lets the phones be answered meanwhile", async () => {
  const dir = mkdtempSync(join(tmpdir(), "companion-wake-slow-"));
  const pane = JSON.stringify(seat("episode-900-mia-companion", join(ROOT, FOLDER)));
  // This tide answers only when a timer of this process lets it: a process held by its call never does.
  writeFileSync(join(dir, "tide"), `#!/bin/sh\ntouch "${dir}/ask.$$"\nfor i in $(seq 60); do [ -e "${dir}/go.$$" ] && break; [ $i = 60 ] && touch "${dir}/held"; sleep 0.05; done\ncase "$1 $2" in "agents list") echo '${pane}';; "schedule show") echo '{"status":"pending","reason":"busy"}';; esac\n`);
  chmodSync(join(dir, "tide"), 0o755);
  writeFileSync(join(process.env.MIADI_MIA_COMPANION_STATE_DIR, `${FOLDER}.wake.json`), JSON.stringify({ state: "handed", job: "job900", takes: ["260101000040"], marks: [] }));
  const path = process.env.PATH;
  process.env.PATH = `${dir}:${path}`;
  const phones = setInterval(() => { for (const one of readdirSync(dir)) if (one.startsWith("ask.")) writeFileSync(join(dir, one.replace("ask", "go")), ""); }, 20);
  try {
    const [record] = await wakeTick({ root: ROOT, folders: new Set([FOLDER]) });
    assert.deepEqual([record.waiting, record.status, record.reason], ["job900", "pending", "busy"], "both questions reached tide");
  } finally {
    clearInterval(phones);
    process.env.PATH = path;
  }
  assert.equal(existsSync(join(dir, "held")), false, "the phones waited for tide");
});

test("a wake closed by a reply while tide was asked about it stays closed", async () => {
  const file = join(process.env.MIADI_MIA_COMPANION_STATE_DIR, `${FOLDER}.wake.json`);
  writeFileSync(file, JSON.stringify({ state: "handed", job: "job901", takes: ["260101000041"], marks: [] }));
  const [record] = await wakeTick({
    root: ROOT, panes: [seat("episode-900-mia-companion", join(ROOT, FOLDER))], folders: new Set([FOLDER]), listening: () => false,
    status: async () => { writeFileSync(file, JSON.stringify({ state: "closed:answered", job: "job901", takes: ["260101000041"], marks: [] })); return { status: "pending", reason: "busy" }; },
  });
  assert.match(record.nothing, /closed while tide was asked/);
  assert.equal(JSON.parse(readFileSync(file, "utf8")).state, "closed:answered");
});

test("a take answered while tide took its wake is not typed again", async () => {
  const file = join(process.env.MIADI_MIA_COMPANION_STATE_DIR, `${FOLDER}.wake.json`);
  writeFileSync(file, "{}");
  let replied = false;
  const cancelled = [];
  await wakeTick({
    root: ROOT, panes: [seat("episode-900-mia-companion", join(ROOT, FOLDER))], folders: new Set([FOLDER]), giveBack: () => [], heard: () => "2026-01-01T00:00:00.000Z",
    compose: async () => ({ wake: { version: 1, state: "pending", file: wakeFile, takes: ["260101000042"], marks: [] } }),
    schedule: async () => { replied = true; return "job902"; }, answered: () => replied, cancel: async (job) => { cancelled.push(job); },
  });
  assert.deepEqual(cancelled, ["job902"]);
  assert.equal(JSON.parse(readFileSync(file, "utf8")).state, "closed:answered");
});

test("a recording the capture service holds and cannot store is one line to the seat, once, whether or not a listener runs", async () => {
  const waiting = new Map([["rec-a", "A RECORDING WAITS ON GAIA, the first."], ["rec-b", "A RECORDING WAITS ON GAIA, the second."]]);
  const typed = [];
  let refuses = true;
  const options = {
    root: ROOT, panes: [seat("episode-900-mia-companion", join(ROOT, FOLDER))], folders: new Set([FOLDER]),
    compose: async () => ({ reason: "a listener runs on this episode" }), listening: () => true,
    untold: (folder) => (folder === FOLDER ? [...waiting].map(([rec, line]) => ({ rec, line })) : []), told: (rec) => waiting.delete(rec),
    schedule: (target, text) => {
      if (refuses && text.includes("second")) throw new Error("no matching live binding");
      typed.push([target.session, text]);
      return `job-${typed.length}`;
    },
  };
  const lines = [];
  const record = wakeLogger((line) => lines.push(line));
  const pass = async () => { const records = await wakeTick(options); record(records); return records; };
  const [first, second] = await pass();
  assert.deepEqual([first.told, second.held], ["job-1", "the seat is not told yet: no matching live binding"]);
  await pass();
  refuses = false;
  await pass();
  await pass();
  assert.deepEqual(typed, [["episode-900-mia-companion", "A RECORDING WAITS ON GAIA, the first."], ["episode-900-mia-companion", "A RECORDING WAITS ON GAIA, the second."]]);
  assert.equal(lines.length, 3, "the journal names each line once, and its hold once");
});
