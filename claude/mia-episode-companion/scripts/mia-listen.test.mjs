// node --test claude/mia-episode-companion/scripts/mia-listen.test.mjs
// Most of these tests run the listener as a person's terminal does and wait for its polls: the file takes 3 to 4
// minutes on a quiet host and up to 14 at a load of 30. A shorter time limit cuts it before its end.
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT = fileURLToPath(new URL("./mia-listen.mjs", import.meta.url));
// Node sends a test's result when the event loop turns, and a test that waits on a child process holds the loop. Without
// this turn the results of the last 20 tests all came at the end, and a run cut by a time limit read as stopped after 36.
beforeEach(() => new Promise((done) => setImmediate(done)));
// Hermetic: no child ever reaches a real Miadi when it looks for its participation (spec D2, D3).
process.env.MIADI_API_URL = "http://127.0.0.1:9";
delete process.env.MIADI_MIA_COMPANION_CEREMONY;
// No value of the host these tests run on names a companion's node.
process.env.MIADI_ETC = "/nonexistent";
delete process.env.MIADI_ORPHEUS_PERSON;
// The person's name is the host's (MIADI_MIA_COMPANION_PERSON_NAME), never the plugin's.
// Every test below runs as a host that set it; children inherit it.
process.env.MIADI_MIA_COMPANION_PERSON_NAME = "Ada";
process.env.MIADI_MIA_DECIDE = "0";
// The keep-posted model too: these takes are fixtures, and no run of theirs reaches the engine or the ledger.
process.env.MIADI_KEEP_POSTED = "0";
// Nor does a listener of theirs press Enter in the pane these tests run in.
process.env.MIADI_SEAT_BOX = "0";
// Nor does the factory commit what they write: the wake prints its command, and land-files.test.mjs holds the rest.
process.env.MIADI_LAND_FILES = "off";

test("the person's name comes from MIADI_MIA_COMPANION_PERSON_NAME, and is \"the person\" when unset", async () => {
  const { personName } = await import("./mia-listen.mjs");
  assert.equal(personName({ MIADI_MIA_COMPANION_PERSON_NAME: " Ada " }), "Ada");
  assert.equal(personName({}), "the person");
  assert.equal(personName({ MIADI_MIA_COMPANION_PERSON_NAME: "  " }), "the person");
});
// Hermetic: no child of these tests reads the live stateloom hub or posts to the live
// phone-capture. A test that needs either passes its own stub.
process.env.STATELOOM_BRIDGE_URL = "http://127.0.0.1:9";
delete process.env.SMCRAFT_BRIDGE_URL;
process.env.MIADI_PHONE_CAPTURE_PORT = "1";
const FOLDER = "2026-01-01-episode-900-fixture";

const sha = (text) => createHash("sha256").update(text).digest("hex");
const git = (cwd, ...args) => execFileSync("git", ["-C", cwd, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });

function writeTake(episodeRoot, takeId, english, { corruptHash = false, when = "2026-01-01T00:00:00.000Z", folder = FOLDER } = {}) {
  const dir = join(episodeRoot, "captures", takeId);
  mkdirSync(dir, { recursive: true });
  const enName = `transcription_${takeId}_EN.txt`;
  writeFileSync(join(dir, enName), english);
  writeFileSync(join(dir, "capture.json"), JSON.stringify({
    schema: "miadi.episode-capture.v1",
    episode: { path: folder, number: 900 },
    source: { filename: `${takeId}.m4a` },
    transcription: {
      timestamp: when,
      outputs: [{
        language: "en",
        filename: enName,
        relativePath: `captures/${takeId}/${enName}`,
        bytes: Buffer.byteLength(english),
        sha256: corruptHash ? "0".repeat(64) : sha(english),
      }],
    },
  }));
}

function fixture() {
  const base = mkdtempSync(join(tmpdir(), "mia-listen-"));
  const origin = join(base, "origin.git");
  execFileSync("git", ["init", "--quiet", "--bare", "--initial-branch=main", origin]);
  const clone = (name) => {
    const dir = join(base, name);
    execFileSync("git", ["clone", "--quiet", origin, dir], { stdio: "ignore" });
    git(dir, "config", "user.email", "fixture@example.invalid");
    git(dir, "config", "user.name", "fixture");
    return dir;
  };
  const seat = clone("gaia");
  const episodeRoot = join(seat, "miadi-chronicle", FOLDER);
  mkdirSync(episodeRoot, { recursive: true });
  writeFileSync(join(episodeRoot, "episode.yaml"), "episode: 900\n");
  writeTake(episodeRoot, "260101000001", "An earlier take.\n");
  git(seat, "add", "miadi-chronicle");
  git(seat, "commit", "--quiet", "-m", "vessel");
  git(seat, "push", "--quiet", "origin", "HEAD:main");
  git(seat, "branch", "--quiet", "--set-upstream-to=origin/main");
  const phone = clone("ilex");
  return { base, seat, phone, episodeRoot, state: join(base, "state") };
}

function run(fx, args, env = {}) {
  try {
    const stdout = execFileSync("node", [SCRIPT, ...args, "--episode", fx.episodeRoot], {
      encoding: "utf8",
      env: { ...process.env, MIADI_MIA_COMPANION_STATE_DIR: fx.state, ...env },
      stdio: ["ignore", "pipe", "pipe"],
    });
    return { code: 0, stdout };
  } catch (error) {
    return { code: error.status, stdout: String(error.stdout ?? ""), stderr: String(error.stderr ?? "") };
  }
}

test("one process scanning two episodes of one repo reads each episode's own takes from upstream", async () => {
  const fx = fixture();
  const OTHER = "2026-01-02-episode-901-fixture";
  const otherRoot = join(fx.seat, "miadi-chronicle", OTHER);
  mkdirSync(otherRoot, { recursive: true });
  writeFileSync(join(otherRoot, "episode.yaml"), "episode: 901\n");
  writeTake(otherRoot, "260102000001", "A take of the other episode.\n", { folder: OTHER });
  git(fx.seat, "add", "miadi-chronicle");
  git(fx.seat, "commit", "--quiet", "-m", "second episode");
  git(fx.seat, "push", "--quiet", "origin", "HEAD:main");
  git(fx.seat, "fetch", "--quiet", "origin");
  const { scanRemote } = await import("./mia-listen.mjs");
  const ctx = (folder) => ({ prefix: `miadi-chronicle/${folder}/`, upstream: "origin/main", remote: "origin", branch: "main" });
  const ids = (results) => results.map((take) => take.takeId);
  assert.deepEqual(ids(scanRemote(fx.episodeRoot, FOLDER, ctx(FOLDER))), ["260101000001"]);
  assert.deepEqual(ids(scanRemote(otherRoot, OTHER, ctx(OTHER))), ["260102000001"]);
  assert.deepEqual(ids(scanRemote(fx.episodeRoot, FOLDER, ctx(FOLDER))), ["260101000001"]);
});

test("a take the person started a seat for stays unheard, however old, unless a seat heard it", async () => {
  const fx = fixture();
  const before = process.env.MIADI_MIA_COMPANION_STATE_DIR;
  process.env.MIADI_MIA_COMPANION_STATE_DIR = fx.state;
  try {
    const { findEpisode, holdForSeat } = await import("./mia-listen.mjs");
    const held = holdForSeat(findEpisode(fx.episodeRoot), ["260101000001"]);
    assert.deepEqual(held, { created: true, held: ["260101000001"] });
  } finally {
    if (before === undefined) delete process.env.MIADI_MIA_COMPANION_STATE_DIR; else process.env.MIADI_MIA_COMPANION_STATE_DIR = before;
  }
  const status = run(fx, ["status"]);
  assert.doesNotMatch(status.stdout, /unheard: none/);
  assert.match(status.stdout, /260101000001/);
});

test("the first status takes a baseline, so earlier takes never wake the seat", () => {
  const fx = fixture();
  const status = run(fx, ["status"]);
  assert.equal(status.code, 0);
  assert.match(status.stdout, /new baseline taken now/);
  assert.match(status.stdout, /unheard: none/);
  const timeout = run(fx, ["await", "--timeout", "1", "--interval", "5"]);
  assert.equal(timeout.code, 4);
});

test("a take pushed from another checkout wakes await from origin without touching the worktree", async () => {
  const fx = fixture();
  run(fx, ["status"]);

  const waiter = spawn("node", [SCRIPT, "await", "--interval", "5", "--timeout", "60", "--episode", fx.episodeRoot], {
    env: { ...process.env, MIADI_MIA_COMPANION_STATE_DIR: fx.state },
  });
  let stdout = "";
  waiter.stdout.on("data", (chunk) => { stdout += chunk; });
  const exited = new Promise((done) => waiter.on("exit", done));

  const phoneEpisode = join(fx.phone, "miadi-chronicle", FOLDER);
  writeTake(phoneEpisode, "260101000002", "Mia, I recorded this on the phone.\n");
  git(fx.phone, "add", "miadi-chronicle");
  git(fx.phone, "commit", "--quiet", "-m", "take");
  git(fx.phone, "push", "--quiet", "origin", "HEAD:main");

  assert.equal(await exited, 0);
  assert.match(stdout, /take 260101000002 · .* read from origin\/main, not yet in this checkout/);
  assert.match(stdout, /Mia, I recorded this on the phone\./);
  assert.equal(existsSync(join(fx.episodeRoot, "captures", "260101000002")), false, "worktree was not merged into");

  const state = JSON.parse(readFileSync(join(fx.state, `${FOLDER}.json`), "utf8"));
  assert.equal(state.delivered.length, 1);
  assert.equal(run(fx, ["await", "--timeout", "1", "--interval", "5"]).code, 4, "a heard take never wakes twice");
});

test("a take whose receipt does not match waits and is named, never delivered", () => {
  const fx = fixture();
  run(fx, ["status"]);
  writeTake(fx.episodeRoot, "260101000003", "Half written.\n", { corruptHash: true });
  const status = run(fx, ["status", "--no-fetch"]);
  assert.match(status.stdout, /waiting: 260101000003@worktree: .*SHA-256 receipt does not match/);
  assert.equal(run(fx, ["await", "--no-fetch", "--timeout", "1", "--interval", "5"]).code, 4);
});

test("a worktree take is delivered once its signature holds across two polls", () => {
  const fx = fixture();
  run(fx, ["status"]);
  writeTake(fx.episodeRoot, "260101000004", "Recorded on this host.\n");
  const woke = run(fx, ["await", "--no-fetch", "--timeout", "30", "--interval", "5"]);
  assert.equal(woke.code, 0);
  assert.match(woke.stdout, /take 260101000004 · transcribed/);
  assert.doesNotMatch(woke.stdout, /not yet in this checkout/);
  assert.match(woke.stdout, /Committed: no\. Commit its textual records by name/);
  assert.match(woke.stdout, /add -- captures\/260101000004\/capture\.json captures\/260101000004\/transcription_260101000004_EN\.txt &&/);
  assert.match(woke.stdout, /Turn budget/);
  assert.match(woke.stdout, /jev-check\.mjs" check --episode ".*" --take 260101000004 --draft - /);
  assert.match(woke.stdout, /mia-listen\.mjs" reply 260101000004 --episode ".*" <<'MIA'/);
  assert.match(woke.stdout, /re-arm in the background: node ".*mia-listen\.mjs" await --episode/);

  // The wake leaves the room occupied: the seat is answering, not gone.
  const beat = JSON.parse(readFileSync(join(fx.state, `${FOLDER}.listening.json`), "utf8"));
  assert.equal(beat.state, "answering");
  assert.deepEqual(beat.takes, ["260101000004"]);
  assert.match(run(fx, ["status", "--no-fetch"]).stdout, /listening now: answering 260101000004/);
});

test("reply posts the return on stdin to phone-capture with this invocation's origin", async () => {
  const fx = fixture();
  const { createServer } = await import("node:http");
  const received = [];
  const server = createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    received.push({ url: req.url, body: JSON.parse(body) });
    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ success: true, id: "stub-id" }));
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  // Async: the stub server lives in this process and must answer while the child waits.
  const runReply = (env, input, take = ["260101000001"]) => new Promise((done) => {
    const child = spawn("node", [SCRIPT, "reply", ...take, "--episode", fx.episodeRoot], { env: { ...process.env, ...env } });
    let stdout = "", stderr = "";
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.on("exit", (status) => done({ status, stdout, stderr }));
    child.stdin.end(input);
  });
  mkdirSync(fx.state, { recursive: true });
  writeFileSync(join(fx.state, `${FOLDER}.listening.json`), JSON.stringify({ state: "answering", takes: ["260101000001"], at: new Date().toISOString() }));
  const posted = await runReply({ MIADI_PHONE_CAPTURE_PORT: String(server.address().port), TMUX_PANE: "%999", CLAUDE_CODE_SESSION_ID: "4ae4c17d", MIADI_MIA_COMPANION_STATE_DIR: fx.state }, "Ada, it arrived.\n");
  const answered = JSON.parse(readFileSync(join(fx.state, `${FOLDER}.listening.json`), "utf8"));
  assert.equal(answered.state, "answered", "a posted reply ends the answering; the re-arm comes next");
  assert.deepEqual(answered.takes, ["260101000001"]);
  // A message that answers no take goes through the same command, with the same origin.
  const untaken = await runReply({ MIADI_PHONE_CAPTURE_PORT: String(server.address().port), TMUX_PANE: "%999" }, "Ready when you are.\n", []);
  server.close();
  assert.equal(untaken.status, 0, untaken.stderr);
  assert.match(untaken.stdout, /reply delivered to the phone page \(stub-id\)/);
  assert.equal(received[1].body.take, undefined);
  assert.equal(received[1].body.origin.pane, "%999");
  assert.equal(posted.status, 0, posted.stderr);
  assert.match(posted.stdout, /delivered to the phone page \(stub-id\)/);
  assert.equal(received[0].url, "/api/replies");
  assert.equal(received[0].body.episode, FOLDER);
  assert.equal(received[0].body.take, "260101000001");
  assert.equal(received[0].body.text, "Ada, it arrived.");
  assert.equal(received[0].body.origin.pane, "%999");
  assert.equal(received[0].body.origin.multiplexer, "tmux");
  assert.equal(received[0].body.origin.occupantId, "4ae4c17d", "the Claude session id survives a reboot that renumbers the pane");
  assert.ok(Date.parse(received[0].body.origin.observedAt));

  const refused = await runReply({ MIADI_PHONE_CAPTURE_PORT: "1" }, "text");
  assert.equal(refused.status, 3);
  assert.match(refused.stderr, /stays in this conversation/);
});

// Episode 587, take 261214144354: Mia woke on take 261214143721 at 19:37:58Z and posted a note with no take
// id at 19:38:52Z, as keep-posted advises. The note ended the answering, the answered beat went stale two
// minutes later, and the phone page said the companion seat ran with no listener while she drafted the reply.
test("a note posted while the seat answers a take leaves it answering until the reply to that take lands", async () => {
  const fx = fixture();
  run(fx, ["status"]);
  writeTake(fx.episodeRoot, "260101000015", "Answer me after a short note.\n");
  const woke = run(fx, ["await", "--no-fetch", "--timeout", "30", "--interval", "5"]);
  assert.equal(woke.code, 0, woke.stderr);
  const beatFile = join(fx.state, `${FOLDER}.listening.json`);
  const minutesPass = (minutes) => {
    const beat = JSON.parse(readFileSync(beatFile, "utf8"));
    writeFileSync(beatFile, JSON.stringify({ ...beat, at: new Date(Date.parse(beat.at) - minutes * 60 * 1000).toISOString() }));
  };
  const capture = await stubCapture();
  const env = { MIADI_PHONE_CAPTURE_PORT: String(capture.port) };
  try {
    const note = await replyMark(fx, [], "Heard. The overview follows.\n", env);
    assert.equal(note.status, 0, note.stderr);
    minutesPass(3); // she drafts the reply
    assert.match(run(fx, ["status", "--no-fetch"]).stdout, /listening now: answering 260101000015\n/, "a note answers nothing the wake carried");
    assert.equal(JSON.parse(readFileSync(beatFile, "utf8")).state, "answering", "the phone page reads the same beat");

    const reply = await replyMark(fx, ["260101000015"], "Here is the answer.\n", env);
    assert.equal(reply.status, 0, reply.stderr);
    assert.match(run(fx, ["status", "--no-fetch"]).stdout, /listening now: answered, re-arm pending\n/);
    assert.deepEqual(capture.received.map((posted) => posted.take ?? null), [null, "260101000015"]);

    minutesPass(3); // answered and never re-armed: idle, with no listener
    assert.match(run(fx, ["status", "--no-fetch"]).stdout, /listening now: no\n/);
  } finally {
    capture.server.close();
  }
});

test("a reply ends the answering only for what it answers: one return for the wake's takes, a mark at a time, never a note", async () => {
  const { beatAfterReply } = await import("./mia-listen.mjs");
  const both = { state: "answering", takes: ["260101000016", "260101000017"], marks: ["m-1"], since: "s" };
  assert.equal(beatAfterReply(both, {}), null, "a note answers nothing");
  assert.equal(beatAfterReply(both, { take: "260101000099" }), null, "a reply to another take leaves this wake answering");
  assert.deepEqual(beatAfterReply(both, { mark: "m-1" }), { state: "answering", takes: ["260101000016", "260101000017"], since: "s" });
  assert.deepEqual(beatAfterReply(both, { take: "260101000017", reply: "r-1" }), { state: "answering", takes: [], marks: ["m-1"], since: "s" });
  assert.deepEqual(beatAfterReply({ state: "answering", takes: [], marks: ["m-1"], since: "s" }, { mark: "m-1", reply: "r-2" }),
    { state: "answered", takes: [], marks: ["m-1"], reply: "r-2" });
  assert.deepEqual(beatAfterReply({ state: "answering", takes: ["260101000016", "260101000017"], since: "s" }, { take: "260101000017", reply: "r-3" }),
    { state: "answered", takes: ["260101000016", "260101000017"], reply: "r-3" });
  assert.deepEqual(beatAfterReply({ state: "answering", takes: ["260101000016"], since: "s" }, { take: "260101000018", also: ["260101000016"], reply: "r-4" }),
    { state: "answered", takes: ["260101000016"], reply: "r-4" }, "named beside the take of the reply");
});

test("show prints a take without marking it heard", () => {
  const fx = fixture();
  run(fx, ["status"]);
  const shown = run(fx, ["show", "260101000001", "--no-fetch"]);
  assert.equal(shown.code, 0);
  assert.match(shown.stdout, /An earlier take\./);
  assert.doesNotMatch(shown.stdout, /re-arm/);
  const state = JSON.parse(readFileSync(join(fx.state, `${FOLDER}.json`), "utf8"));
  assert.equal(state.delivered.length, 0);
});

test("a take recorded minutes before the first listen is not swallowed by the baseline", () => {
  const fx = fixture();
  writeTake(fx.episodeRoot, "260101000005", "I recorded this, then started the session here.\n", { when: new Date().toISOString() });
  const status = run(fx, ["status", "--no-fetch"]);
  assert.match(status.stdout, /new baseline taken now/);
  assert.match(status.stdout, /unheard: 260101000005 \(worktree\)/);
  const woke = run(fx, ["await", "--no-fetch", "--timeout", "30", "--interval", "5"]);
  assert.equal(woke.code, 0);
  assert.match(woke.stdout, /I recorded this, then started the session here\./);
  assert.match(run(fx, ["status", "--no-fetch"]).stdout, /unheard: none/);
});

// Episode 339, 2026-10-08: a seat that posts while Ada records is told the reply waits.
test("reply says so when Ada is recording and the reply waits on their page", async () => {
  const fx = fixture();
  const { createServer } = await import("node:http");
  const server = createServer(async (req, res) => {
    for await (const _ of req) { /* drain */ }
    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ success: true, id: "stub-id", recording: true }));
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const out = await new Promise((done) => {
    const child = spawn("node", [SCRIPT, "reply", "--episode", fx.episodeRoot], { env: { ...process.env, MIADI_PHONE_CAPTURE_PORT: String(server.address().port), TMUX_PANE: "%999" } });
    let stdout = "", stderr = "";
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.on("exit", (status) => done({ status, stdout, stderr }));
    child.stdin.end("Ready.\n");
  });
  server.close();
  assert.equal(out.status, 0, out.stderr);
  assert.match(out.stdout, /Ada is recording right now\. The reply is on their page, silent/);
});

// jgwill/jgtsrc#190, 2026-10-09: a labelling note wakes the seat marked as such, and its
// purpose.json travels in the commit with the take's other textual records.
test("a labelling note is marked in the wake and committed with its purpose", () => {
  const fx = fixture();
  run(fx, ["status"]);
  writeTake(fx.episodeRoot, "260101000006", "This is where the trail should arm.\n");
  writeFileSync(join(fx.episodeRoot, "captures", "260101000006", "purpose.json"), JSON.stringify({ purpose: "labelling", at: "2026-10-09T00:00:00Z" }));
  const woke = run(fx, ["await", "--no-fetch", "--timeout", "30", "--interval", "5"]);
  assert.equal(woke.code, 0);
  assert.match(woke.stdout, /purpose: labelling\. A spoken note for a labelled example/);
  assert.match(woke.stdout, /captures\/260101000006\/purpose\.json/);
});

test("reply --related resolves a file of the episode, a review, an issue and a URL into cards", async () => {
  const { relatedCard } = await import("./mia-listen.mjs");
  const root = mkdtempSync(join(tmpdir(), "mia-related-"));
  mkdirSync(join(root, "branches", "marks"), { recursive: true });
  writeFileSync(join(root, "branches", "marks", "spec.md"), "spec\n");
  const episode = { root, folder: "2026-07-10-episode-120-fixture" };
  const env = { MIADI_URL_BASE_INTERNAL: "https://miadi.example/" };
  assert.deepEqual(relatedCard("Marks spec=branches/marks/spec.md", episode, env), {
    label: "Marks spec", kind: "file",
    href: "https://miadi.example/chronicle/2026-07-10-episode-120-fixture?file=branches%2Fmarks%2Fspec.md",
  });
  assert.equal(relatedCard("Review=miadi-review:e29a4fc3-302a-4309-8ad9-39085ee26283", episode, env).href,
    "https://miadi-review-service.vercel.app/review/e29a4fc3-302a-4309-8ad9-39085ee26283");
  assert.equal(relatedCard("Issue=jgwill/Miadi#706", episode, env).href, "https://github.com/jgwill/Miadi/issues/706");
  assert.equal(relatedCard("Page=https://claude.ai/artifact/x", episode, env).kind, "artifact");
  // A finished film or piece of music plays on the phone page (jgwill/Miadi#1430). A share link is given to one person.
  const door = "https://media.sanctuaireagentique.com", digest = "a".repeat(64);
  for (const address of [`${door}/587/how-do-they-know`, `${door}/587/how-do-they-know/v2`, `${door}/o/${digest}?raw=1`]) assert.deepEqual(relatedCard(`The film=${address}`, episode, env), { label: "The film", href: address, kind: "piece" });
  assert.deepEqual(relatedCard(`The film=miadi-media:${digest}`, episode, env), { label: "The film", href: `${door}/o/${digest}`, kind: "piece" });
  for (const other of [`${door}/m/abcdef`, `${door}.example/587/how`, "https://elsewhere.example/587/how"]) assert.equal(relatedCard(`Link=${other}`, episode, env).kind, "link", other);
  // The room gives a page as a download, so the phone page opens it (GET /api/replies/<id>/files/<n>), for a public episode too.
  writeFileSync(join(root, "branches", "marks", "layouts.html"), "<!doctype html>\n");
  assert.deepEqual(relatedCard("Layouts=branches/marks/layouts.html", episode, env), {
    label: "Layouts", kind: "file", file: "branches/marks/layouts.html",
    href: "https://miadi.example/chronicle/2026-07-10-episode-120-fixture?file=branches%2Fmarks%2Flayouts.html",
  });
  assert.equal(relatedCard("Layouts=branches/marks/layouts.html", episode, { ...env, MIADI_CHRONICLE_URL_BASE: "https://miadi.example.org/chronicle" }, { audience: "public" }).file, "branches/marks/layouts.html");
  assert.throws(() => relatedCard("Missing=branches/none.md", episode, env), /no such file/);
  assert.throws(() => relatedCard("Escape=../etc/passwd", episode, env), /no such file/);
  assert.throws(() => relatedCard("no-label-separator", episode, env), /<label>=<target>/);
});

// Episode 587: what a companion made in its conversation's folder is played and read on the phone page.
test("a card for a file of the conversation names it for the page, from the conversation's folder or the episode's", async () => {
  const { relatedCard } = await import("./mia-listen.mjs");
  const home = join(mkdtempSync(join(tmpdir(), "mia-made-")), "2026-12-03-episode-587-fixture");
  const inside = "ceremonies/7f0c1a52-0a37-4a5e-9a39-3d8a4a1f2b11/companion/2612161103-orpheus";
  mkdirSync(join(home, inside, "made/answer"), { recursive: true });
  for (const f of ["answer.mp3", "answer.abc"]) writeFileSync(join(home, inside, "made/answer", f), "x");
  writeFileSync(join(home, "theme.mp3"), "x");
  const place = { root: join(home, inside), home, folder: `2026-12-03-episode-587-fixture/${inside}` };
  const env = { MIADI_URL_BASE_INTERNAL: "https://miadi.example" };
  const sound = { label: "Answer", kind: "sound", file: `${inside}/made/answer/answer.mp3`,
    href: `https://miadi.example/chronicle/2026-12-03-episode-587-fixture?file=${encodeURIComponent(`${inside}/made/answer/answer.mp3`)}` };
  assert.deepEqual(relatedCard("Answer=made/answer/answer.mp3", place, env), sound);
  assert.deepEqual(relatedCard(`Answer=${inside}/made/answer/answer.mp3`, place, env), sound);
  assert.equal(relatedCard("Score=made/answer/answer.abc", place, env).file, `${inside}/made/answer/answer.abc`);
  assert.equal(relatedCard("Theme=theme.mp3", place, env).file, "theme.mp3");
  assert.throws(() => relatedCard("Up=../theme.mp3", place, env), /no such file/);
});

// jgwill/miadi-orchestration-kit#202: a drawing the board draws opens there, full screen.
test("a card for a drawing opens it on the episode's board with ?diagram=; other diagram files keep ?file=", async () => {
  const { relatedCard } = await import("./mia-listen.mjs");
  const root = mkdtempSync(join(tmpdir(), "mia-diagram-card-"));
  mkdirSync(join(root, "diagrams", "nested"), { recursive: true });
  for (const f of ["gate.smdf.json", "data.erdf.json", "walk.sqdf.json", "gate.dmdf.json", "map.svg", "nested/deep.smdf.json"]) writeFileSync(join(root, "diagrams", f), "{}\n");
  const episode = { root, folder: "2026-12-03-episode-587-fixture" };
  const env = { MIADI_URL_BASE_INTERNAL: "https://miadi.tail.example", MIADI_CHRONICLE_URL_BASE: "https://miadi.example.org/chronicle" };
  const base = "https://miadi.tail.example/chronicle/2026-12-03-episode-587-fixture";
  assert.deepEqual(relatedCard("The gate=diagrams/gate.smdf.json", episode, env), { label: "The gate", kind: "diagram", href: `${base}?diagram=gate.smdf.json` });
  assert.equal(relatedCard("Data=./diagrams/data.erdf.json", episode, env).href, `${base}?diagram=data.erdf.json`);
  assert.equal(relatedCard("Walk=diagrams/walk.sqdf.json", episode, env).href, `${base}?diagram=walk.sqdf.json`);
  assert.equal(relatedCard("Gate=diagrams/gate.smdf.json", episode, env, { audience: "public" }).href,
    "https://miadi.example.org/chronicle/2026-12-03-episode-587-fixture?diagram=gate.smdf.json", "a public episode's drawing opens on the public domain");
  assert.equal(relatedCard("Model=diagrams/gate.dmdf.json", episode, env).href, `${base}?file=diagrams%2Fgate.dmdf.json`, "the board does not draw a decision model");
  assert.equal(relatedCard("Map=diagrams/map.svg", episode, env).href, `${base}?file=diagrams%2Fmap.svg`);
  assert.equal(relatedCard("Deep=diagrams/nested/deep.smdf.json", episode, env).href, `${base}?file=diagrams%2Fnested%2Fdeep.smdf.json`, "the board draws diagrams/ itself, not its subfolders");
});

test("a reply's loop is read from the Jev ledger: its run, its flags, and whether the words changed after", async () => {
  const { loopOf } = await import("./mia-listen.mjs");
  const dir = mkdtempSync(join(tmpdir(), "mia-loop-"));
  const draft = "First words.";
  const sha = createHash("sha256").update(draft).digest("hex");
  writeFileSync(join(dir, "mia-return.jsonl"), [
    { kind: "mia-return", id: "older-record-0001", takes: ["261012155615"], draft_sha256: "x", answers: [], evidence: [] },
    { kind: "mia-return", id: "latest-record-0002", run_id: "run-2", decider: "jev-1.13.0", takes: ["261012155615"], draft_sha256: sha,
      answers: [{ id: "asks_answered", flag: true }, { id: "hands_back", flag: false }], evidence: ["committed 488fa03"] },
    { kind: "mia-return", id: "other-take-0003", takes: ["261012150000"], answers: [], evidence: [] },
  ].map((r) => JSON.stringify(r)).join("\n") + "\n");
  const env = { MIADI_DECISIONS_DIR: dir };
  assert.deepEqual(loopOf("261012155615", draft, env), {
    jev_record: "latest-record-0002", run_id: "run-2", decider: "jev-1.13.0",
    flags: ["asks_answered"], revised_after_check: false, facts: ["committed 488fa03"],
  });
  assert.equal(loopOf("261012155615", "Revised words.", env).revised_after_check, true);
  assert.equal(loopOf(undefined, draft, env), null, "a reply to no take has no loop");
});

test("the wake says what Ada's stateloom canvas shows and the marks waiting on that drawing", async () => {
  const { createServer } = await import("node:http");
  const { canvasContext, formatWake } = await import("./mia-listen.mjs");
  const dir = mkdtempSync(join(tmpdir(), "mia-canvas-"));
  const doc = join(dir, "wave.smdf.json");
  writeFileSync(doc, "{}");
  writeFileSync(join(dir, "wave.smdf.marks.json"), JSON.stringify({
    doc: "wave.smdf.json",
    marks: [
      { id: "m-1", kind: "comment", elements: ["state:Reading"], text: "why does it stop\nhere?", author: { id: "g", name: "Ada", role: "person" }, status: "open" },
      { id: "m-2", kind: "question", elements: ["state:Published"], text: "mine", author: { id: "mia", name: "Mia", role: "agent" }, status: "open" },
      { id: "m-3", kind: "comment", text: "done", author: { id: "g", name: "Ada", role: "person" }, status: "resolved" },
    ],
  }));
  const server = createServer((req, res) => {
    if (req.url !== "/stage/trading") return res.writeHead(404).end();
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ stage: "trading", context: { stage: "trading", doc, kind: "machine", focus: "state:Reading", at: "now", tour: { title: "Walk", index: 1, count: 3, playing: false } } }));
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  try {
    const env = { STATELOOM_BRIDGE_URL: `http://127.0.0.1:${server.address().port}`, STATELOOM_STAGE: "trading" };
    const lines = await canvasContext(env);
    const text = lines.join("\n");
    assert.match(text, /On Ada's canvas \(stage 'trading', reported now\): wave\.smdf\.json \(machine\), state:Reading in hand, tour 'Walk' at step 2 of 3\./);
    assert.match(text, /mark m-1 · Ada on state:Reading: "why does it stop here\?"/);
    assert.doesNotMatch(text, /m-2|m-3/, "an agent's own question and a resolved mark are not waiting on Mia");
    assert.match(text, /mia-listen\.mjs" reply --mark <id> --doc ".*wave\.smdf\.json" <<'MIA'/);
    const forMarks = (await canvasContext(env, { marksOnly: true, episode: "/ep" })).join("\n");
    assert.doesNotMatch(forMarks, /show_step|stage show/, "a wake of marks alone points at the one act, not at a step left on the stage");
    assert.match(forMarks, /reply --mark <id> --doc ".*wave\.smdf\.json" --episode "\/ep" <<'MIA'/);
    assert.deepEqual(await canvasContext({}), [], "no hub configured: no canvas lines");
    assert.deepEqual(await canvasContext({ STATELOOM_BRIDGE_URL: "http://127.0.0.1:9" }), [], "an unreachable hub is a wake without the canvas");

    const episode = { root: dir, folder: "2026-10-18-episode-999-test", number: 999, git: null };
    const take = { takeId: "261018000000", source: "origin/main", key: "k", capturedAt: "t", outputs: [], sourceFilename: "a.m4a", english: { text: "look at this state" } };
    assert.match(formatWake(episode, [take], { rearm: false, canvas: lines }), /On Ada's canvas[\s\S]*This is Ada speaking/);
  } finally {
    server.close();
  }
});

test("reply --steps posts a walk through diagrams, docs resolved in the episode, and stdin may be empty", async () => {
  const fx = fixture();
  const { createServer } = await import("node:http");
  const received = [];
  const server = createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    received.push(JSON.parse(body));
    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ success: true, id: "stub-id", steps: 2 }));
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const stepsFile = join(fx.base, "steps.json");
  // The drawings the steps light exist and hold those names: the reply is checked against them.
  mkdirSync(join(fx.episodeRoot, "diagrams"), { recursive: true });
  writeFileSync(join(fx.episodeRoot, "diagrams", "wave.smdf.json"), JSON.stringify({ settings: { name: "W" }, events: [], state: { name: "Root", states: [{ name: "Reading" }] } }));
  const other = join(fx.base, "other.sqdf.json");
  writeFileSync(other, JSON.stringify({ participants: [{ name: "A" }], messages: Array.from({ length: 9 }, () => ({ from: "A", to: "A", label: "m" })) }));
  writeFileSync(stepsFile, JSON.stringify([
    { say: "This is where the count starts.", doc: "diagrams/wave.smdf.json", spotlight: ["state:Reading"] },
    { say: "And here it waits.", doc: other, focus: "message:9" },
  ]));
  const runReply = (args, input) => new Promise((done) => {
    const child = spawn("node", [SCRIPT, "reply", "260101000001", ...args, "--episode", fx.episodeRoot], {
      env: { ...process.env, MIADI_PHONE_CAPTURE_PORT: String(server.address().port), TMUX_PANE: "%999", MIADI_MIA_COMPANION_STATE_DIR: fx.state },
    });
    let stdout = "", stderr = "";
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.on("exit", (status) => done({ status, stdout, stderr }));
    child.stdin.end(input);
  });
  const posted = await runReply(["--steps", stepsFile], "");
  const empty = join(fx.base, "empty.json");
  writeFileSync(empty, JSON.stringify([{ say: "" }]));
  const refused = await runReply(["--steps", empty], "");
  server.close();
  assert.equal(posted.status, 0, posted.stderr);
  assert.match(posted.stdout, /with 2 steps for the canvas/);
  assert.equal(received[0].text, "");
  assert.equal(received[0].steps[0].doc, join(fx.episodeRoot, "diagrams/wave.smdf.json"));
  assert.equal(received[0].steps[1].doc, other);
  assert.deepEqual(received[0].steps[0].spotlight, ["state:Reading"]);
  assert.equal(refused.status, 2);
  assert.match(refused.stderr, /step 1 .* says nothing/);
});

test("a take spoken at the canvas says what the canvas showed, and the wake offers to answer in steps", () => {
  const fx = fixture();
  writeFileSync(join(fx.episodeRoot, "captures", "260101000001", "canvas.json"), JSON.stringify({
    stage: "default", doc: "/ep/diagrams/wave.smdf.json", kind: "machine", focus: "state:Reading", marks: ["m-1"],
  }));
  const shown = run(fx, ["show", "260101000001", "--no-fetch"]);
  assert.equal(shown.code, 0, shown.stderr);
  assert.match(shown.stdout, /spoken at their stateloom canvas, looking at wave\.smdf\.json \(machine\), state:Reading in hand, marks open: m-1/);
  assert.match(shown.stdout, /--steps <that file>/);
});

// smcraft Spec 84: a reply's steps are checked against their drawings before it is sent,
// so Ada never hears a walk whose steps light nothing.
test("a reply's steps that name what their drawings do not hold are refused, with what is there", async () => {
  const { stepProblems } = await import("./mia-listen.mjs");
  const dir = mkdtempSync(join(tmpdir(), "mia-steps-"));
  const machine = join(dir, "wave.smdf.json");
  const scenario = join(dir, "walk.sqdf.json");
  const data = join(dir, "wave.erdf.json");
  writeFileSync(machine, JSON.stringify({ settings: { name: "M" }, events: [{ name: "G", events: [{ id: "Evaluate" }] }], state: { name: "Root", states: [{ name: "Reading", states: [{ name: "Labelled" }] }, { name: "Published" }] } }));
  writeFileSync(scenario, JSON.stringify({ participants: [{ name: "Chart" }], messages: [{ from: "Chart", to: "Chart", label: "a", event: "Publish" }], fragments: [{ kind: "alt", after: 1, messages: [{ from: "Chart", to: "Chart", label: "b" }] }] }));
  writeFileSync(data, JSON.stringify({ entities: [{ name: "WaveCount", attributes: [{ name: "id" }] }] }));
  assert.deepEqual(stepProblems([
    { say: "a", doc: machine, spotlight: ["state:Published", "state:Labelled", "event:Evaluate"] },
    { say: "b", focus: "state:Reading" },
    { say: "c", doc: scenario, spotlight: ["message:1", "message:f1.1", "participant:Chart", "event:Publish"] },
    { say: "d", doc: data, spotlight: ["entity:WaveCount", "attribute:WaveCount.id", "machine:Anything"] },
  ]), [], "names the drawings hold, a step that keeps the previous drawing, and a kind not checked");
  const problems = stepProblems([
    { say: "a", doc: machine, spotlight: ["state:Publshed"] },
    { say: "b", doc: scenario, focus: "message:2" },
    { say: "c", doc: join(dir, "absent.erdf.json"), spotlight: ["entity:X"] },
  ]);
  assert.equal(problems.length, 3, problems.join("\n"));
  assert.match(problems[0], /step 1: wave\.smdf\.json holds no state:Publshed \(its states: .*Published/);
  assert.match(problems[1], /step 2: walk\.sqdf\.json holds no message:2/);
  assert.match(problems[2], /step 3: no drawing at .*absent\.erdf\.json/);
});

// ---------- marks (smcraft Spec 83) ----------
// smcraft Spec 85: a decision model is a fourth kind of drawing. A walk names its inputs,
// decisions, knowledge, bars and groups, and a rule of a table as rule:<decision>.<n>.
test("a reply's steps on a decision model are checked against its elements and its rules", async () => {
  const { stepProblems, scanMarks } = await import("./mia-listen.mjs");
  const dir = mkdtempSync(join(tmpdir(), "mia-steps-dmd-"));
  const gate = join(dir, "gate.dmdf.json");
  writeFileSync(gate, JSON.stringify({
    settings: { namespace: "t", name: "Gate" },
    inputs: [{ name: "action" }],
    knowledge: [{ name: "Study", kind: "source" }],
    groups: [{ name: "gate", questions: ["deletes"] }],
    bars: [{ name: "owner_at", value: 0.5 }],
    decisions: [
      { name: "deletes", logic: { kind: "question", type: "noul" }, requires: ["action"] },
      { name: "band", logic: { kind: "table", hit: "first", rules: [{ if: "deletes.yes >= owner_at", then: "hold" }, { if: "otherwise", then: "go" }], failure: { then: "hold" } }, requires: ["deletes"] },
      { name: "ruling", logic: { kind: "person", who: "the person", outcomes: ["hold", "go"] }, requires: ["band"] },
    ],
  }));
  assert.deepEqual(stepProblems([
    { say: "a", doc: gate, focus: "group:gate", spotlight: ["input:action", "decision:deletes", "knowledge:Study"] },
    { say: "b", spotlight: ["rule:band.1", "rule:band.2", "rule:band.failure", "bar:owner_at", "decision:ruling"] },
  ]), [], "every kind of element a decision model holds");
  const problems = stepProblems([
    { say: "a", doc: gate, focus: "decision:bnad" },
    { say: "b", spotlight: ["rule:band.3", "rule:ruling.1", "bar:owner"] },
  ]);
  assert.equal(problems.length, 4, problems.join("\n"));
  assert.match(problems[0], /step 1: gate\.dmdf\.json holds no decision:bnad \(its decisions: deletes, band, ruling\)/);
  assert.match(problems[1], /step 2: gate\.dmdf\.json holds no rule:band\.3 \(its rules: band\.1, band\.2, band\.failure\)/);
  assert.match(problems[2], /step 2: gate\.dmdf\.json holds no rule:ruling\.1/, "a person's decision has no rule");
  assert.match(problems[3], /step 2: gate\.dmdf\.json holds no bar:owner /);

  // A model with no bar: a step that names one is told so, not passed.
  const bare = join(dir, "bare.dmdf.json");
  writeFileSync(bare, JSON.stringify({ settings: { name: "B" }, decisions: [{ name: "q", logic: { kind: "question", type: "noul" } }] }));
  assert.deepEqual(stepProblems([{ say: "a", doc: bare, focus: "bar:x" }]), ["step 1: bare.dmdf.json holds no bar:x (it has no bar)"]);

  // A mark on a decision model is found as a mark on the three other kinds is.
  const episodeRoot = mkdtempSync(join(tmpdir(), "mia-marks-dmd-"));
  mkdirSync(join(episodeRoot, "diagrams"), { recursive: true });
  writeFileSync(join(episodeRoot, "diagrams", "gate.dmdf.json"), readFileSync(gate, "utf8"));
  writeFileSync(join(episodeRoot, "diagrams", "gate.dmdf.marks.json"), JSON.stringify({ doc: "gate.dmdf.json", marks: [
    { id: "m-1", kind: "question", elements: ["rule:band.1", "bar:owner_at"], text: "Why 0.5?", author: { id: "p", name: "Ada", role: "person" }, at: "2026-12-03T22:00:00.000Z", status: "open" },
  ] }));
  const found = JSON.stringify(scanMarks(episodeRoot));
  assert.match(found, /Why 0\.5\?/);
  assert.match(found, /gate\.dmdf/);
});

// Episode 550, 2026-10-19: Ada marked a drawing and asked in the mark's thread "Are you
// replying to me here". No seat listened for marks. A mark waiting on an agent now wakes the
// episode's seat as a take does.

const PERSON = { id: "node:human:g", name: "Ada", role: "person" };
const MIA = { id: "mia", name: "Mia", role: "agent" };

function writeMarks(episodeRoot, drawing, marks) {
  const file = join(episodeRoot, "diagrams", drawing.replace(/\.json$/, ".marks.json"));
  mkdirSync(join(file, ".."), { recursive: true });
  writeFileSync(file, JSON.stringify({ doc: drawing, marks }, null, 2));
}

function drawing(episodeRoot) {
  mkdirSync(join(episodeRoot, "diagrams"), { recursive: true });
  writeFileSync(join(episodeRoot, "diagrams", "walk.smdf.json"), JSON.stringify({ settings: { name: "W" }, events: [], state: { name: "Root", states: [{ name: "Witnessing" }] } }));
  writeFileSync(join(episodeRoot, "diagrams", "walk.sysdf.json"), JSON.stringify({ settings: { name: "S" }, members: [{ path: "walk.smdf.json" }] }));
}

const personMark = (extra = {}) => ({
  id: "m-1", kind: "comment", elements: ["state:Witnessing"], level: "Root",
  text: "Wouldn't that be one more state machine in between?", author: PERSON, at: "2026-10-20T03:28:41.292Z", status: "open", ...extra,
});

const awaitOnce = (fx, seconds = 30) => run(fx, ["await", "--no-fetch", "--timeout", String(seconds), "--interval", "5"]);

test("a person's new mark on a drawing wakes await, with its thread and how to answer it", () => {
  const fx = fixture();
  run(fx, ["status", "--no-fetch"]);
  drawing(fx.episodeRoot);
  writeMarks(fx.episodeRoot, "walk.smdf.json", [personMark({ replies: [{ author: PERSON, text: "Are you replying to me here", at: "2026-10-20T03:29:46.215Z" }] })]);
  const woke = awaitOnce(fx);
  assert.equal(woke.code, 0, woke.stderr);
  assert.match(woke.stdout, /^NEW MARK FROM ADA · episode 900 \(2026-01-01-episode-900-fixture\)/);
  assert.match(woke.stdout, /mark m-1 · diagrams\/walk\.smdf\.json · comment by Ada, 2026-10-20T03:28:41\.292Z · Ada added to it/);
  assert.match(woke.stdout, /on state:Witnessing \(inside Root\)/);
  assert.match(woke.stdout, /"Wouldn't that be one more state machine in between\?"/);
  assert.match(woke.stdout, /thread:\n {4}Ada, 2026-10-20T03:29:46\.215Z: Are you replying to me here/);
  // One act per mark (review R3): the stop first, then reply --mark, nothing else to run.
  assert.match(woke.stdout, /clear any step left on the stage[^\n]*\n {2}smcx --bridge "\$STATELOOM_BRIDGE_URL" stage control stop\n {2}node ".*mia-listen\.mjs" reply --mark m-1 --doc ".*diagrams\/walk\.smdf\.json" --episode ".*" <<'MIA'\n {2}<your words for mark m-1>\n {2}MIA\n/);
  assert.match(woke.stdout, /add --steps <that file> to that mark's act/);
  assert.doesNotMatch(woke.stdout, /marks reply|stage show|show_step/, "the thread write and the canvas walk are inside reply --mark");
  assert.match(woke.stdout, /Turn budget/);
  assert.match(woke.stdout, /re-arm in the background: node ".*mia-listen\.mjs" await --episode/);
  assert.doesNotMatch(woke.stdout, /NEW TAKE/);

  const beat = JSON.parse(readFileSync(join(fx.state, `${FOLDER}.listening.json`), "utf8"));
  assert.equal(beat.state, "answering");
  assert.deepEqual(beat.marks, ["m-1"]);
  assert.equal(awaitOnce(fx, 1).code, 4, "a heard mark never wakes twice");
});

test("an agent's own open mark does not wake the seat", () => {
  const fx = fixture();
  run(fx, ["status", "--no-fetch"]);
  writeMarks(fx.episodeRoot, "walk.smdf.json", [{ id: "m-2", kind: "question", elements: ["state:Witnessing"], text: "Is this the step you meant?", author: MIA, status: "open" }]);
  assert.equal(awaitOnce(fx, 1).code, 4);
});

test("a person's reply to an answered mark wakes again, and so does a reopened one", () => {
  const fx = fixture();
  run(fx, ["status", "--no-fetch"]);
  const answer = { author: MIA, text: "Yes, the witness reads each session.", at: "2026-10-20T03:33:32Z" };
  writeMarks(fx.episodeRoot, "walk.smdf.json", [personMark()]);
  assert.equal(awaitOnce(fx).code, 0);

  writeMarks(fx.episodeRoot, "walk.smdf.json", [personMark({ status: "answered", replies: [answer] })]);
  assert.equal(awaitOnce(fx, 1).code, 4, "Mia's answer is not a wake");

  const followUp = { author: PERSON, text: "Then where does it live?", at: "2026-10-20T03:40:00Z" };
  writeMarks(fx.episodeRoot, "walk.smdf.json", [personMark({ status: "open", replies: [answer, followUp] })]);
  const again = awaitOnce(fx);
  assert.equal(again.code, 0, again.stderr);
  assert.match(again.stdout, /Ada added to it/);
  assert.match(again.stdout, /Mia \(agent\), 2026-10-20T03:33:32Z: Yes, the witness reads each session\.\n {4}Ada, 2026-10-20T03:40:00Z: Then where does it live\?/);

  writeMarks(fx.episodeRoot, "walk.smdf.json", [personMark({ status: "resolved", replies: [answer, followUp] })]);
  assert.equal(awaitOnce(fx, 1).code, 4, "a resolved mark waits on nobody");
  writeMarks(fx.episodeRoot, "walk.smdf.json", [personMark({ status: "open", replies: [answer, followUp] })]);
  assert.equal(awaitOnce(fx).code, 0, "reopened, it wakes again");

  // An agent's question that the person answered waits on the agent.
  writeMarks(fx.episodeRoot, "walk.smdf.json", [{ id: "m-3", text: "Is this the step?", author: MIA, status: "answered", replies: [{ author: PERSON, text: "Yes." }] }]);
  const asked = awaitOnce(fx);
  assert.equal(asked.code, 0, asked.stderr);
  assert.match(asked.stdout, /mark m-3 · .* · Ada answered a question Mia asked/);
});

test("a broken sidecar or a mark of unknown shape is skipped, never a reason to stop listening", () => {
  const fx = fixture();
  run(fx, ["status", "--no-fetch"]);
  mkdirSync(join(fx.episodeRoot, "diagrams", "nested"), { recursive: true });
  writeFileSync(join(fx.episodeRoot, "diagrams", "half.smdf.marks.json"), '{"marks": [{"id": "m-9", "te');
  writeFileSync(join(fx.episodeRoot, "diagrams", "odd.erdf.marks.json"), JSON.stringify({ marks: "not a list" }));
  writeMarks(fx.episodeRoot, "nested/data.erdf.json", [null, 7, { id: "m-x" }, { text: "no id" }, { id: "m-4", text: "this one", author: "a string", status: "weird", elements: [3, "entity:Session"] }]);
  const quiet = run(fx, ["status", "--no-fetch"]);
  assert.equal(quiet.code, 0, quiet.stderr);
  assert.match(quiet.stdout, /warning: diagrams\/half\.smdf\.marks\.json does not read/);
  const woke = awaitOnce(fx);
  assert.equal(woke.code, 0, woke.stderr);
  assert.match(woke.stdout, /mark m-4 · diagrams\/nested\/data\.erdf\.json · comment by someone · new/);
  assert.match(woke.stdout, /on entity:Session/);
  assert.doesNotMatch(woke.stdout, /m-9|m-x/);
  assert.equal(awaitOnce(fx, 1).code, 4, "only the broken sidecar is left, and it never wakes or crashes the listener");
});

test("status lists the marks waiting on an agent, heard or not", () => {
  const fx = fixture();
  assert.match(run(fx, ["status", "--no-fetch"]).stdout, /marks waiting on an agent: none/);
  writeMarks(fx.episodeRoot, "walk.smdf.json", [
    personMark(),
    { id: "m-5", text: "done", author: PERSON, status: "resolved" },
    { id: "m-6", text: "my question", author: MIA, status: "open" },
    { id: "m-7", text: "over here", author: PERSON, status: "open", region: { x: 10.4, y: 20.6, width: 30, height: 40 }, level: "Root" },
  ]);
  const status = run(fx, ["status", "--no-fetch"]);
  assert.match(status.stdout, /marks waiting on an agent: 2, 2 unheard/);
  assert.match(status.stdout, /m-1 · diagrams\/walk\.smdf\.json · Ada on state:Witnessing: "Wouldn't that be one more state machine in between\?" \(unheard\)/);
  assert.match(status.stdout, /m-7 · diagrams\/walk\.smdf\.json · Ada on the area 10,21 30×40 inside Root: "over here" \(unheard\)/);
  assert.doesNotMatch(status.stdout, /m-5|m-6/);
  assert.equal(awaitOnce(fx).code, 0);
  assert.match(run(fx, ["status", "--no-fetch"]).stdout, /marks waiting on an agent: 2, 0 unheard[\s\S]*\(heard\)/);
});

test("a take and a mark arriving together make one wake that carries both", () => {
  const fx = fixture();
  run(fx, ["status", "--no-fetch"]);
  writeTake(fx.episodeRoot, "260101000007", "Look at what I marked.\n");
  writeMarks(fx.episodeRoot, "walk.smdf.json", [personMark()]);
  const woke = awaitOnce(fx);
  assert.equal(woke.code, 0, woke.stderr);
  assert.match(woke.stdout, /^NEW TAKE FROM ADA[\s\S]*Look at what I marked\.[\s\S]*NEW MARK FROM ADA[\s\S]*mark m-1/);
  assert.match(woke.stdout, /--take 260101000007 --draft -/);
  assert.match(woke.stdout, /clears the stage, delivers the return \(below\), answers each mark with its one act/);
  assert.match(woke.stdout, /reply --mark m-1 --doc ".*walk\.smdf\.json"/);
  assert.match(woke.stdout, /stage control stop/);
  const beat = JSON.parse(readFileSync(join(fx.state, `${FOLDER}.listening.json`), "utf8"));
  assert.deepEqual(beat.takes, ["260101000007"]);
  assert.deepEqual(beat.marks, ["m-1"]);
  assert.match(run(fx, ["status", "--no-fetch"]).stdout, /listening now: answering 260101000007, mark m-1/);
});

// ---------- reply --mark (review R3) ----------
// 2026-10-20: a mark answered in its thread was silent and absent from the companion thread,
// and a voiced reply left the mark open. One act now does both.

function stubCapture() {
  return import("node:http").then(({ createServer }) => {
    const received = [];
    const server = createServer(async (req, res) => {
      let body = "";
      for await (const chunk of req) body += chunk;
      const parsed = JSON.parse(body);
      received.push(parsed);
      res.writeHead(200, { "content-type": "application/json" })
        .end(JSON.stringify({ success: true, id: `stub-${received.length}`, steps: parsed.steps?.length ?? 0, voiced: true, ...(parsed.mark ? { mark: parsed.mark } : {}) }));
    });
    return new Promise((done) => server.listen(0, "127.0.0.1", () => done({ server, received, port: server.address().port })));
  });
}

// Spawned by absolute path, so PATH says only where smcx is (or that it is nowhere).
function replyMark(fx, args, input, env) {
  return new Promise((done) => {
    const child = spawn(process.execPath, [SCRIPT, "reply", ...args, "--episode", fx.episodeRoot], {
      env: { HOME: process.env.HOME, MIADI_MIA_COMPANION_STATE_DIR: fx.state, MIADI_LAND_FILES: "off", ...env },
    });
    let stdout = "", stderr = "";
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.on("exit", (status) => done({ status, stdout, stderr }));
    child.stdin.end(input);
  });
}

const sidecarOf = (fx) => JSON.parse(readFileSync(join(fx.episodeRoot, "diagrams", "walk.smdf.marks.json"), "utf8"));

test("reply --mark posts a voiced reply carrying the mark and a step lighting it, and smcx answers the thread", async () => {
  const fx = fixture();
  drawing(fx.episodeRoot);
  writeMarks(fx.episodeRoot, "walk.smdf.json", [personMark(), personMark({ id: "m-2", elements: [], region: { x: 1, y: 2, width: 30, height: 40 }, text: "and here?" })]);
  // A stand-in for the global smcx that keeps the arguments it was given.
  const bin = join(fx.base, "bin");
  mkdirSync(bin, { recursive: true });
  const log = join(fx.base, "smcx.log");
  writeFileSync(join(bin, "smcx"), `#!/usr/bin/env node\nrequire("node:fs").appendFileSync(${JSON.stringify(log)}, JSON.stringify(process.argv.slice(2)) + "\\n");\nconsole.log("answered " + process.argv[process.argv.length - 3] + " on walk.smdf.json — not live: xhr poll error");\n`, { mode: 0o755 });
  mkdirSync(fx.state, { recursive: true });
  writeFileSync(join(fx.state, `${FOLDER}.listening.json`), JSON.stringify({ state: "answering", takes: [], marks: ["m-1", "m-2"], since: "s", at: new Date().toISOString() }));
  const { server, received, port } = await stubCapture();
  const env = { PATH: `${bin}:${join(process.execPath, "..")}`, MIADI_PHONE_CAPTURE_PORT: String(port), STATELOOM_BRIDGE_URL: "http://127.0.0.1:9", TMUX_PANE: "%999" };
  const first = await replyMark(fx, ["--mark", "m-1", "--doc", "diagrams/walk.smdf.json"], "-Yes: the witness reads each session.\n", env);
  const beat = JSON.parse(readFileSync(join(fx.state, `${FOLDER}.listening.json`), "utf8"));
  const second = await replyMark(fx, ["--mark", "m-2"], "That area is the hand-off.\n", env);
  server.close();

  assert.equal(first.status, 0, first.stderr);
  assert.equal(first.stdout, "mia-listen: reply stub-1 · voiced · answers mark m-1 on walk.smdf.json, in its thread (smcx: not live: xhr poll error) · 1 step for the canvas\n");
  const doc = join(fx.episodeRoot, "diagrams", "walk.smdf.json");
  assert.deepEqual(received[0].mark, { id: "m-1", doc });
  assert.equal(received[0].text, "-Yes: the witness reads each session.");
  assert.deepEqual(received[0].steps, [{ say: "-Yes: the witness reads each session.", doc, system: join(fx.episodeRoot, "diagrams", "walk.sysdf.json"), spotlight: ["state:Witnessing"] }]);
  assert.equal(received[0].origin.pane, "%999");
  const calls = readFileSync(log, "utf8").trim().split("\n").map((line) => JSON.parse(line));
  assert.deepEqual(calls[0], ["--bridge", "http://127.0.0.1:9", "--doc", doc, "--name", "Mia", "marks", "reply", "m-1", "--", "-Yes: the witness reads each session."]);
  assert.equal(sidecarOf(fx).marks[0].status, "open", "smcx writes the thread; mia-listen does not write it twice");

  assert.deepEqual(beat.marks, ["m-2"], "the page still sees the mark not yet answered");
  assert.equal(beat.state, "answering");
  assert.equal(second.status, 0, second.stderr);
  assert.deepEqual(received[1].steps[0].region, { x: 1, y: 2, width: 30, height: 40 }, "an area mark walks to its area");
  assert.equal(received[1].steps[0].spotlight, undefined);
  assert.equal(JSON.parse(readFileSync(join(fx.state, `${FOLDER}.listening.json`), "utf8")).state, "answered");
});

test("reply --mark writes the thread itself when smcx is not on PATH, and refuses what it cannot answer", async () => {
  const fx = fixture();
  drawing(fx.episodeRoot);
  writeMarks(fx.episodeRoot, "walk.smdf.json", [{ ...personMark(), extra: "kept" }, personMark({ id: "m-5", status: "resolved" })]);
  const empty = join(fx.base, "no-smcx");
  mkdirSync(empty, { recursive: true });
  const { server, received, port } = await stubCapture();
  const env = { PATH: empty, MIADI_PHONE_CAPTURE_PORT: String(port) };
  const steps = join(fx.base, "steps.json");
  writeFileSync(steps, JSON.stringify([{ say: "Here it starts.", spotlight: ["state:Witnessing"] }, { say: "And it ends here." }]));
  const answered = await replyMark(fx, ["--mark", "m-1", "--steps", steps], "", env);
  const kept = await replyMark(fx, ["--mark", "m-5"], "Still resolved.\n", env);
  const badId = await replyMark(fx, ["--mark", "M 1"], "x", env);
  const missing = await replyMark(fx, ["--mark", "m-404"], "x", env);
  writeFileSync(join(fx.episodeRoot, "diagrams", "torn.smdf.marks.json"), '{"marks": [{"id": "m-1"');
  const torn = await replyMark(fx, ["--mark", "m-1", "--doc", "diagrams/torn.smdf.json"], "x", env);
  server.close();

  assert.equal(answered.status, 0, answered.stderr);
  assert.match(answered.stdout, /^mia-listen: reply stub-1 · voiced · answers mark m-1 on walk\.smdf\.json, in its thread \(smcx is not on PATH, so the sidecar was written directly and the hub was not told: an open canvas shows it when it reloads\) · 2 steps for the canvas\n$/);
  assert.equal(received[0].steps[0].doc, join(fx.episodeRoot, "diagrams", "walk.smdf.json"), "a walk answering a mark starts on its drawing");
  const marks = sidecarOf(fx).marks;
  assert.equal(marks[0].status, "answered", "an agent's reply answers a person's mark");
  assert.equal(marks[0].extra, "kept", "the rest of the mark is left as it was");
  assert.deepEqual(marks[0].replies.map((r) => [r.author, r.text]), [[MIA, "Here it starts.\n\nAnd it ends here."]], "with stdin empty the thread gets the steps' words");
  assert.ok(Date.parse(marks[0].replies[0].at));
  assert.equal(kept.status, 0, kept.stderr);
  assert.equal(marks[1].status, "resolved", "a resolved mark stays resolved");
  assert.equal(marks[1].replies.at(-1).text, "Still resolved.");

  assert.equal(badId.status, 2);
  assert.match(badId.stderr, /--mark takes a mark id/);
  assert.equal(missing.status, 2);
  assert.match(missing.stderr, /no mark m-404 on the episode's drawings/);
  assert.equal(torn.status, 2);
  assert.match(torn.stderr, /torn\.smdf\.marks\.json does not parse, so it is left as it is/);
  assert.equal(received.length, 2, "nothing is posted for a mark that cannot be answered");
  assert.equal(readFileSync(join(fx.episodeRoot, "diagrams", "torn.smdf.marks.json"), "utf8"), '{"marks": [{"id": "m-1"');
});

test("reply --mark still answers in the thread when phone-capture is down, and says only that half landed", async () => {
  const fx = fixture();
  drawing(fx.episodeRoot);
  writeMarks(fx.episodeRoot, "walk.smdf.json", [personMark()]);
  const empty = join(fx.base, "no-smcx");
  mkdirSync(empty, { recursive: true });
  const out = await replyMark(fx, ["--mark", "m-1"], "Yes.\n", { PATH: empty, MIADI_PHONE_CAPTURE_PORT: "1" });
  assert.equal(out.status, 3);
  assert.match(out.stdout, /^mia-listen: reply not delivered to phone-capture \(.+\) · not voiced · answers mark m-1 on walk\.smdf\.json, in its thread/);
  assert.equal(sidecarOf(fx).marks[0].status, "answered");
});

test("the next-act decision is off with MIADI_MIA_DECIDE=0, and silent when smcx is not found", async () => {
  const { nextActLines } = await import("./mia-listen.mjs");
  const take = { takeId: "t1", english: { text: "Please start the next step." } };
  assert.deepEqual(await nextActLines({ root: "/nowhere" }, take, [], { MIADI_MIA_DECIDE: "0" }), []);
  assert.deepEqual(await nextActLines({ root: "/nowhere" }, take, [], { PATH: "/nonexistent", HOME: "/nonexistent" }), []);
});

// Episode 587, review A4 and A5: a run names its episode and the seat it decides for, and the
// situation it is given names the sessions running for the episode.
test("a next-act run names its episode and seat, and its situation names the sessions running for the episode", async () => {
  const { nextActLines } = await import("./mia-listen.mjs");
  const base = mkdtempSync(join(tmpdir(), "mia-next-act-"));
  const bin = join(base, "bin");
  mkdirSync(bin, { recursive: true });
  const log = join(base, "smcx.log");
  // A stand-in for smcx decide: keeps its arguments and the situation it was given, answers one run.
  writeFileSync(join(bin, "smcx"), `#!/usr/bin/env node
const fs = require("node:fs");
const args = process.argv.slice(2);
const at = args.find((a) => a.startsWith("situation=@"));
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify({ args, situation: at ? fs.readFileSync(at.slice(11), "utf8") : null }) + "\\n");
console.log(JSON.stringify({ line: { id: "cna-test-0001", definition: { version: "0.2.0" }, outcomes: { next_act: "steer_running_session" } } }));
`, { mode: 0o755 });
  const root = join(base, FOLDER);
  mkdirSync(root, { recursive: true });
  const episode = { root, folder: FOLDER, number: 900 };
  const take = { takeId: "261206010101", english: { text: "Ask the lane to finish its phase." } };
  const env = { PATH: `${bin}:${join(process.execPath, "..")}`, HOME: base, JEV_AI_API_KEY: "test" };
  const origin = { host: "gaia", session: "episode-900-mia-companion", occupantId: "sess-1" };
  const agent = (fields) => ({ kind: "claude", state: "running", status: "idle", ...fields });
  const panes = [
    { session: "episode-900-mia-companion", pane_id: "%1", agent: agent({ cwd: root }) },
    { session: "ep900-lane", pane_id: "%2", agent: agent({ cwd: "/a/ws/kit/lane", status: "busy" }) },
    { session: "ep900-lane", pane_id: "%3", agent: agent({ cwd: "/a/ws/kit/lane" }) },
    { session: "docs", pane_id: "%4", agent: agent({ cwd: join(root, "chapters") }) },
    { session: "ep9000-other", pane_id: "%5", agent: agent({ cwd: "/elsewhere" }) },
    { session: "episode-900-ended", pane_id: "%6", agent: agent({ state: "exited", cwd: root }) },
    { session: "shell", pane_id: "%7", agent: null },
  ];
  const lines = await nextActLines(episode, take, [], env, { origin, panes });
  const listed = await nextActLines(episode, take, [], env, { origin, panes: { error: "tide is not on PATH" } });
  const calls = readFileSync(log, "utf8").trim().split("\n").map((line) => JSON.parse(line));

  assert.match(lines[0], /^Next-act decision \(companion-next-act 0\.2\.0, cna-test-0001\): next_act=steer_running_session\.$/);
  const flag = (args, name) => args[args.indexOf(name) + 1];
  assert.equal(flag(calls[0].args, "--subject"), "take 261206010101 · episode 900");
  assert.equal(flag(calls[0].args, "--by"), "mia-listen gaia · tmux episode-900-mia-companion · claude sess-1");
  assert.match(calls[0].situation, /Sessions running for this episode besides this seat \(tide agents list\): 2\.\n- ep900-lane: claude, busy, named for episode 900, working in \/a\/ws\/kit\/lane\n- docs: claude, idle, in the episode folder\n/);
  assert.doesNotMatch(calls[0].situation, /episode-900-mia-companion|ep9000|ended/, "the seat itself, another number and an ended agent are not named");
  assert.match(calls[1].situation, /could not list the sessions \(tide is not on PATH\)/);
  assert.equal(listed.length, lines.length);
});

test("a reply carries its take's next-act run and what the seat did, which a ruling of the seat changes", async () => {
  const { nextActOf } = await import("./mia-listen.mjs");
  const dir = mkdtempSync(join(tmpdir(), "mia-next-act-of-"));
  writeFileSync(join(dir, "companion-next-act.jsonl"), [
    { kind: "decision", id: "cna-older-0001", subject: "take 261206010101", outcomes: { next_act: "reply_only" } },
    { kind: "decision", id: "cna-newer-0002", subject: "take 261206010101 · episode 900", outcomes: { next_act: "act_in_seat" } },
    { kind: "ruling", decision_id: "cna-newer-0002", outcome: "steer_running_session", decided_by: "seat", words: "a lane holds it", at: "2026-12-06T01:00:00Z" },
    { kind: "decision", id: "cna-other-0003", subject: "take 261206020202 · episode 900", outcomes: { next_act: "seat_decides" } },
    { kind: "decision", id: "cna-plain-0004", subject: "take 261206030303", outcomes: { next_act: "reply_only" } },
  ].map((r) => JSON.stringify(r)).join("\n") + "\n");
  const env = { MIADI_DECISIONS_DIR: dir };
  assert.deepEqual(nextActOf("261206010101", env), {
    model: "companion-next-act", decision_id: "cna-newer-0002", outcome: "act_in_seat", acted: "steer_running_session", seat_ruled: true,
  });
  assert.equal(nextActOf("261206020202", env).acted, null, "seat_decides is not an outcome a ruling may name");
  assert.deepEqual(nextActOf("261206030303", env), {
    model: "companion-next-act", decision_id: "cna-plain-0004", outcome: "reply_only", acted: "reply_only", seat_ruled: false,
  });
  assert.equal(nextActOf("261206040404", env), null, "a take with no run carries none");
  assert.equal(nextActOf(undefined, env), null);
});

// jgwill/miadi-orchestration-kit#188: a card to a public episode's file opens on the public domain.
test("a card to a file of a public episode opens on the public domain; a community episode's file, or one outside the room, keeps the tailnet", async () => {
  const { relatedCard, episodeAudience, inTheRoom, publicChronicleBase } = await import("./mia-listen.mjs");
  const root = mkdtempSync(join(tmpdir(), "mia-public-"));
  mkdirSync(join(root, "chapters"), { recursive: true });
  mkdirSync(join(root, "ceremonies", "c1"), { recursive: true });
  writeFileSync(join(root, "chapters", "07.md"), "chapter\n");
  writeFileSync(join(root, "ceremonies", "c1", "notes.md"), "notes\n");
  const episode = { root, folder: "2026-12-03-episode-587-fixture" };
  const env = { MIADI_URL_BASE_INTERNAL: "https://miadi.tail.example", MIADI_PUBLIC_URL: "https://miadi.example.org", MIADI_CHRONICLE_URL_BASE: "https://miadi.example.org/chronicle/" };
  const place = "2026-12-03-episode-587-fixture?file=chapters%2F07.md";
  assert.equal(relatedCard("Chapter 7=chapters/07.md", episode, env, { audience: "public" }).href, `https://miadi.example.org/chronicle/${place}`);
  assert.equal(relatedCard("Chapter 7=chapters/07.md", episode, env, { audience: "community" }).href, `https://miadi.tail.example/chronicle/${place}`);
  assert.equal(relatedCard("Chapter 7=chapters/07.md", episode, env).href, `https://miadi.tail.example/chronicle/${place}`, "an audience not known keeps the tailnet");
  assert.match(relatedCard("Notes=ceremonies/c1/notes.md", episode, env, { audience: "public" }).href, /^https:\/\/miadi\.tail\.example\//, "a ceremony's notes are not in the room");
  assert.equal(relatedCard("Chapter 7=chapters/07.md", episode, { MIADI_PUBLIC_URL: "https://miadi.example.org" }, { audience: "public" }).href,
    `https://miadi.example.org/chronicle/${place}`, "without MIADI_CHRONICLE_URL_BASE the public site's /chronicle is used");
  assert.equal(publicChronicleBase({ MIADI_PUBLIC_URL: "http://plain.example" }), "", "a public base is https");
  assert.deepEqual(["chapters/07.md", "captures/notebook-a/n.md", "captures/screenwalk-1/screenwalk.json", "captures/261206010101/x.txt", "desk/draft.md", ".pde/x.json", "ceremonies/c1/notes.md"].map(inTheRoom),
    [true, true, true, false, false, false, false]);

  const asked = [];
  const door = (status, body) => async (url, options) => { asked.push([url, options?.headers?.authorization]); return new Response(JSON.stringify(body), { status }); };
  assert.equal(await episodeAudience(episode, env, door(200, { identity: { name: episode.folder } })), "public");
  assert.equal(asked[0][0], "https://miadi.example.org/api/chronicle/episodes/587", "the door is asked by the episode's number");
  assert.equal(asked[0][1], undefined, "the door is asked as a visitor, with no credential");
  assert.equal(await episodeAudience(episode, env, door(404, { error: "episode_not_found" })), "community");
  assert.equal(await episodeAudience(episode, env, door(200, { identity: { name: "another-episode" } })), "", "a door naming another episode is not an answer");
  assert.equal(await episodeAudience(episode, env, door(502, {})), "");
  assert.equal(await episodeAudience(episode, env, async () => { throw new Error("offline"); }), "");
  assert.equal(await episodeAudience(episode, {}, door(200, { identity: { name: episode.folder } })), "", "no public base, no question");
  assert.equal(await episodeAudience({ root, folder: "notes-without-a-number" }, env, door(200, { identity: { name: "notes-without-a-number" } })), "public");
  assert.equal(asked.at(-1)[0], "https://miadi.example.org/api/chronicle/episodes/notes-without-a-number", "without a number the folder is the reference");
  assert.equal(asked.length, 5, "without a public base nothing was asked");
});

test("reply posts the take's next-act run beside its loop, and a card to a public episode's file on the public domain", async () => {
  const { createServer } = await import("node:http");
  const fx = fixture();
  mkdirSync(join(fx.episodeRoot, "chapters"), { recursive: true });
  writeFileSync(join(fx.episodeRoot, "chapters", "07.md"), "chapter\n");
  const decisions = join(fx.base, "decisions");
  mkdirSync(decisions, { recursive: true });
  writeFileSync(join(decisions, "companion-next-act.jsonl"), JSON.stringify({ kind: "decision", id: "cna-reply-0001", subject: "take 261206010101 · episode 900", outcomes: { next_act: "act_in_seat" } }) + "\n");
  const doorAsked = [];
  const door = createServer((req, res) => {
    doorAsked.push(req.url);
    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ identity: { name: FOLDER } }));
  });
  await new Promise((done) => door.listen(0, "127.0.0.1", done));
  const { server, received, port } = await stubCapture();
  const empty = join(fx.base, "no-smcx");
  mkdirSync(empty, { recursive: true });
  const out = await replyMark(fx, ["261206010101", "--related", "Chapter 7=chapters/07.md", "--related", "Issue=jgwill/miadi-orchestration-kit#188"], "The chapter is public.\n", {
    PATH: empty, MIADI_PHONE_CAPTURE_PORT: String(port), MIADI_DECISIONS_DIR: decisions,
    MIADI_PUBLIC_URL: `http://127.0.0.1:${door.address().port}`, MIADI_CHRONICLE_URL_BASE: "https://miadi.example.org/chronicle", MIADI_URL_BASE_INTERNAL: "https://miadi.tail.example",
  });
  server.close();
  door.close();

  assert.equal(out.status, 0, out.stderr);
  assert.deepEqual(received[0].next_act, { model: "companion-next-act", decision_id: "cna-reply-0001", outcome: "act_in_seat", acted: "act_in_seat", seat_ruled: false });
  assert.deepEqual(received[0].related.map((card) => card.href), [
    `https://miadi.example.org/chronicle/${FOLDER}?file=chapters%2F07.md`,
    "https://github.com/jgwill/miadi-orchestration-kit/issues/188",
  ]);
  assert.deepEqual(doorAsked, ["/api/chronicle/episodes/900"]);
});

test("the wake's re-arm line names the code mode start beside run_in_background", async () => {
  const { formatWake } = await import("./mia-listen.mjs");
  const wake = formatWake({ root: "/nowhere", folder: FOLDER, number: 900 }, [], { marks: [] });
  assert.match(wake, /re-arm in the background: node ".*mia-listen\.mjs" await --episode "\/nowhere"\n {2}With a Bash tool: run_in_background: true\. In code mode \(a REPL script\): await \$`…`\.timeout\(3000\)/);
  assert.match(wake, /its wake is in the output file the task notification names\. Never start a second one while one runs\./);
});


// The capture service's wake, for a seat that runs no listener (jgwill/miadi-orchestration-kit#193).
test("wake writes the wake await would print to a file, once, and leaves its takes unheard (take 261207130423)", () => {
  const fx = fixture();
  run(fx, ["status"]);
  assert.equal(run(fx, ["wake", "--no-fetch"]).code, 4, "nothing unheard: no wake");
  writeTake(fx.episodeRoot, "260101000010", "Mia, nobody was listening when I said this.\n");
  const first = run(fx, ["wake", "--no-fetch"]);
  assert.equal(first.code, 0, first.stderr);
  const wake = JSON.parse(first.stdout);
  assert.deepEqual(wake.takes, ["260101000010"]);
  assert.equal(wake.again, false);
  const text = readFileSync(wake.file, "utf8");
  assert.match(text, /^\(No listener ran here when this arrived/);
  assert.match(text, /NEW TAKE FROM ADA/);
  assert.match(text, /Mia, nobody was listening when I said this\./);
  assert.match(text, /re-arm in the background: node .*mia-listen\.mjs" await --episode/);
  const state = JSON.parse(readFileSync(join(fx.state, `${FOLDER}.json`), "utf8"));
  assert.equal(state.delivered.length, 0, "written is not heard: tide may hold it");
  const written = JSON.parse(readFileSync(join(fx.state, `${FOLDER}.wake.json`), "utf8"));
  assert.deepEqual([written.state, written.keys.length], ["pending", 1], "the wake keeps the keys its typing makes heard");
  const status = run(fx, ["status", "--no-fetch"]).stdout;
  assert.match(status, /unheard: 260101000010 \(worktree\)/);
  assert.match(status, /capture service wake: written, not handed · 260101000010/);
  const again = JSON.parse(run(fx, ["wake", "--no-fetch"]).stdout);
  assert.equal(again.file, wake.file, "a wake not yet handed is given again, never a second one");
  assert.equal(again.again, true);
});

test("a wake tide typed makes its takes heard, and the seat is answering", async () => {
  const fx = fixture();
  run(fx, ["status"]);
  writeTake(fx.episodeRoot, "260101000012", "Typed by tide.\n");
  assert.equal(run(fx, ["wake", "--no-fetch"]).code, 0);
  const before = process.env.MIADI_MIA_COMPANION_STATE_DIR;
  process.env.MIADI_MIA_COMPANION_STATE_DIR = fx.state;
  try {
    const { findEpisode, markWakeHeard, readWake } = await import("./mia-listen.mjs");
    const episode = findEpisode(fx.episodeRoot);
    markWakeHeard(episode, readWake(episode), { beat: true });
  } finally {
    if (before === undefined) delete process.env.MIADI_MIA_COMPANION_STATE_DIR; else process.env.MIADI_MIA_COMPANION_STATE_DIR = before;
  }
  const status = run(fx, ["status", "--no-fetch"]).stdout;
  assert.match(status, /unheard: none/);
  assert.match(status, /listening now: answering 260101000012/);
  assert.equal(run(fx, ["await", "--no-fetch", "--timeout", "1", "--interval", "5"]).code, 4, "a typed wake's take never wakes the listener");
});

test("a listener re-armed while tide holds the wake hears its take, and the wake is withdrawn", () => {
  const fx = fixture();
  run(fx, ["status"]);
  writeTake(fx.episodeRoot, "260101000013", "Said while the seat was at its usage limit.\n");
  assert.equal(run(fx, ["wake", "--no-fetch"]).code, 0);
  const wakeJson = join(fx.state, `${FOLDER}.wake.json`);
  writeFileSync(wakeJson, JSON.stringify({ ...JSON.parse(readFileSync(wakeJson, "utf8")), state: "handed", job: "job13" }));
  const bin = join(fx.base, "bin");
  mkdirSync(bin, { recursive: true });
  const calls = join(fx.base, "tide-calls");
  writeFileSync(join(bin, "tide"), `#!/bin/sh\necho "$*" >> "${calls}"\n`, { mode: 0o755 });
  const heard = run(fx, ["await", "--no-fetch", "--timeout", "20", "--interval", "5"], { PATH: `${bin}:${process.env.PATH}` });
  assert.equal(heard.code, 0, heard.stderr);
  assert.match(heard.stdout, /Said while the seat was at its usage limit\./);
  assert.equal(readFileSync(calls, "utf8").trim(), "schedule cancel job13", "tide's job is cancelled: one take, one reply");
  assert.equal(JSON.parse(readFileSync(wakeJson, "utf8")).state, "closed:listener");
});

test("a reply to a take marks it heard, so a held wake never brings it back", () => {
  const fx = fixture();
  run(fx, ["status"]);
  writeTake(fx.episodeRoot, "260101000014", "Answered in the seat's own turn.\n");
  assert.equal(run(fx, ["wake", "--no-fetch"]).code, 0);
  try {
    execFileSync("node", [SCRIPT, "reply", "260101000014", "--episode", fx.episodeRoot], {
      input: "Answered.", env: { ...process.env, MIADI_MIA_COMPANION_STATE_DIR: fx.state }, stdio: ["pipe", "ignore", "ignore"],
    });
  } catch { /* no phone-capture in tests: the reply is undelivered, and the take is heard all the same */ }
  assert.match(run(fx, ["status", "--no-fetch"]).stdout, /unheard: none/);
});

// A seat that stopped between hearing a take and answering it (jgwill/miadi-orchestration-kit#181).
const HOUR = 3600 * 1000;
async function giveBack(fx, options) {
  const before = process.env.MIADI_MIA_COMPANION_STATE_DIR;
  process.env.MIADI_MIA_COMPANION_STATE_DIR = fx.state;
  try {
    const { findEpisode, returnOwed } = await import("./mia-listen.mjs");
    return returnOwed(findEpisode(fx.episodeRoot), options);
  } finally {
    if (before === undefined) delete process.env.MIADI_MIA_COMPANION_STATE_DIR; else process.env.MIADI_MIA_COMPANION_STATE_DIR = before;
  }
}
const owedIn = (fx) => JSON.parse(readFileSync(join(fx.state, `${FOLDER}.json`), "utf8")).owed ?? [];

test("a take heard and never answered comes back once the seat has waited, and says it was heard before", async () => {
  const fx = fixture();
  run(fx, ["status"]);
  writeTake(fx.episodeRoot, "260101000020", "Can you hear me, after all this time?\n");
  const first = run(fx, ["await", "--no-fetch", "--timeout", "20", "--interval", "5"]);
  assert.match(first.stdout, /^NEW TAKE FROM ADA/);
  assert.doesNotMatch(first.stdout, /heard before/);
  assert.match(run(fx, ["status", "--no-fetch"]).stdout, /heard, no reply yet: 260101000020 \(heard \d{4}-\d\d-\d\d \d\d:\d\d UTC\)/);

  const now = Date.now();
  assert.deepEqual(await giveBack(fx, { quietSince: 0, now: now + 9 * HOUR }), [], "a seat at work is left alone");
  assert.deepEqual(await giveBack(fx, { quietSince: now, now: now + 60_000 }), [], "a turn that ended a minute ago may still be answering");
  assert.deepEqual(await giveBack(fx, { quietSince: now, now: now + 16 * 60_000, held: () => true }), [], "the usage limit holds: the seat goes on by itself at the reset");
  assert.deepEqual(await giveBack(fx, { quietSince: now, now: now + 16 * 60_000 }), ["260101000020"]);
  assert.deepEqual(await giveBack(fx, { quietSince: now, now: now + 9 * HOUR }), [], "given back and not heard yet: never twice");
  assert.match(run(fx, ["status", "--no-fetch"]).stdout, /unheard: 260101000020/);

  const again = run(fx, ["await", "--no-fetch", "--timeout", "20", "--interval", "5"]);
  assert.match(again.stdout, /^UNANSWERED TAKE FROM ADA/);
  assert.match(again.stdout, /heard before, on .* UTC, and no reply to it reached the phone page/);
  assert.match(again.stdout, /Can you hear me, after all this time\?/);
  assert.match(run(fx, ["status", "--no-fetch"]).stdout, /given back 1 time\)/);
  const later = Date.now();
  assert.deepEqual(await giveBack(fx, { quietSince: later, now: later + 16 * 60_000 }), [], "the second return waits twice as long");
  assert.deepEqual(await giveBack(fx, { quietSince: later, now: later + 31 * 60_000 }), ["260101000020"]);
  assert.equal(run(fx, ["heard", "260101000020", "--no-fetch"]).code, 0);
  assert.deepEqual(owedIn(fx), [], "marked heard by the seat: no reply is owed");
  assert.match(run(fx, ["status", "--no-fetch"]).stdout, /unheard: none/);
});

test("where no listener runs, the take given back is in the capture service's wake", async () => {
  const fx = fixture();
  run(fx, ["status"]);
  writeTake(fx.episodeRoot, "260101000021", "Said before the usage limit.\n");
  assert.equal(run(fx, ["await", "--no-fetch", "--timeout", "20", "--interval", "5"]).code, 0);
  const now = Date.now();
  assert.deepEqual(await giveBack(fx, { quietSince: now, now: now + HOUR }), ["260101000021"]);
  const beat = join(fx.state, `${FOLDER}.listening.json`);
  writeFileSync(beat, JSON.stringify({ ...JSON.parse(readFileSync(beat, "utf8")), at: new Date(now - HOUR).toISOString() }));
  const wake = JSON.parse(run(fx, ["wake", "--no-fetch"]).stdout);
  assert.deepEqual(wake.takes, ["260101000021"]);
  assert.deepEqual(JSON.parse(readFileSync(join(fx.state, `${FOLDER}.wake.json`), "utf8")).late, ["260101000021"]);
  assert.match(readFileSync(wake.file, "utf8"), /^\(Heard before and never answered[^\n]*\n\nUNANSWERED TAKE FROM ADA/);
});

test("a take with a reply is owed nothing, and a spoken label never was", async () => {
  const fx = fixture();
  run(fx, ["status"]);
  writeTake(fx.episodeRoot, "260101000022", "Answered on the page.\n");
  assert.equal(run(fx, ["await", "--no-fetch", "--timeout", "20", "--interval", "5"]).code, 0);
  const now = Date.now();
  assert.deepEqual(await giveBack(fx, { quietSince: now, now: now + HOUR, answered: (take) => take === "260101000022" }), []);
  assert.deepEqual(owedIn(fx), []);
  writeTake(fx.episodeRoot, "260101000023", "This is the third wave.\n");
  writeFileSync(join(fx.episodeRoot, "captures", "260101000023", "purpose.json"), JSON.stringify({ purpose: "labelling" }));
  assert.equal(run(fx, ["await", "--no-fetch", "--timeout", "20", "--interval", "5"]).code, 0);
  assert.deepEqual(owedIn(fx), []);
});

test("a wake phone-capture closed as answered leaves nothing to wake", () => {
  const fx = fixture();
  run(fx, ["status"]);
  writeTake(fx.episodeRoot, "260101000015", "Answered before tide typed it.\n");
  assert.equal(run(fx, ["wake", "--no-fetch"]).code, 0);
  const wakeJson = join(fx.state, `${FOLDER}.wake.json`);
  writeFileSync(wakeJson, JSON.stringify({ ...JSON.parse(readFileSync(wakeJson, "utf8")), state: "closed:answered" }));
  assert.equal(run(fx, ["wake", "--no-fetch"]).code, 4, "no second wake for an answered take");
  assert.ok(JSON.parse(readFileSync(wakeJson, "utf8")).heardAt);
});

test("wake leaves an episode alone while its listener runs or its seat is answering", () => {
  const fx = fixture();
  run(fx, ["status"]);
  writeTake(fx.episodeRoot, "260101000011", "Heard by the listener.\n");
  const beat = join(fx.state, `${FOLDER}.listening.json`);
  writeFileSync(beat, JSON.stringify({ state: "listening", pid: process.pid, at: new Date().toISOString() }));
  assert.equal(run(fx, ["wake", "--no-fetch"]).code, 4);
  writeFileSync(join(fx.state, `${FOLDER}.wake.json`), JSON.stringify({ version: 1, state: "pending", takes: ["260101000011"] }));
  assert.equal(run(fx, ["wake", "--no-fetch"]).code, 4);
  assert.equal(JSON.parse(readFileSync(join(fx.state, `${FOLDER}.wake.json`), "utf8")).state, "closed:listener", "the listener hears what a wake not handed carries");
  writeFileSync(beat, JSON.stringify({ state: "answering", takes: ["260101000001"], at: new Date().toISOString() }));
  assert.match(run(fx, ["wake", "--no-fetch"]).stdout, /answering/);
  writeFileSync(beat, JSON.stringify({ state: "listening", pid: 999999999, at: new Date().toISOString() }));
  assert.equal(run(fx, ["wake", "--no-fetch"]).code, 0, "a heartbeat from a process that died is not a listener");
});

// ---------- the exchange in the ceremony (spec companion-in-circle, part 2) ----------

const CEREMONY = "33333333-3333-4333-8333-333333333333";
function seatInCeremony(fx, session = "sid-companion") {
  mkdirSync(fx.state, { recursive: true });
  writeFileSync(join(fx.state, `${FOLDER}.participation.json`), JSON.stringify({
    session_id: session, participation_id: `${CEREMONY}/p2`, ceremony_id: CEREMONY, circle_id: "circle:900:root", origin: "routed", by: "circle-door", resolved_at: "2026-01-01T00:00:00.000Z",
  }));
  return join(fx.episodeRoot, "ceremonies", CEREMONY, "companion", "p2.jsonl");
}
const exchangeLines = (file) => (existsSync(file) ? readFileSync(file, "utf8").trim().split("\n").filter(Boolean).map((line) => JSON.parse(line)) : []);

// jgwill/miadi-orchestration-kit#337: a companion pins with its reply, or a message it gave before, each in one act.
test("reply --pin, pin and unpin ask the phone service, and each is a line of this seat's exchange", async () => {
  const fx = fixture();
  const file = seatInCeremony(fx);
  const REPLY = "00000000-0000-4000-8000-000000000001";
  const { createServer } = await import("node:http");
  const asked = [];
  let knows = true;
  const server = createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    asked.push([req.url, JSON.parse(body)]);
    const answer = req.url === "/api/replies" ? { id: REPLY, ...(knows ? { pinned: true, pin: "pin-1", pinned_at: "2026-01-01T10:00:00.000Z" } : {}) } : { pin: `pin-${asked.length}`, at: "2026-01-01T11:00:00.000Z" };
    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ success: true, ...answer }));
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const listen = (args, input = "") => new Promise((done) => {
    const child = spawn("node", [SCRIPT, ...args, "--episode", fx.episodeRoot], { env: { ...process.env, MIADI_MIA_COMPANION_STATE_DIR: fx.state, CLAUDE_CODE_SESSION_ID: "sid-companion", MIADI_PHONE_CAPTURE_PORT: String(server.address().port) } });
    let out = "";
    for (const stream of [child.stdout, child.stderr]) stream.on("data", (chunk) => { out += chunk; });
    child.on("exit", (status) => done({ status, out }));
    child.stdin.end(input);
  });
  try {
    const given = await listen(["reply", "--pin"], "The three parts are ready.\n");
    assert.deepEqual([given.status, asked[0][1].pin], [0, true], given.out);
    assert.match(given.out, /pinned at the top of the conversation/);
    const down = await listen(["unpin", REPLY]);
    assert.deepEqual([down.status, asked[1]], [0, ["/api/pins", { episode: FOLDER, message: `reply:${REPLY}`, pinned: false }]], down.out);
    assert.equal((await listen(["pin", "260101000001"])).status, 0);
    assert.deepEqual(asked[2][1], { episode: FOLDER, message: "take:260101000001", pinned: true });
    assert.deepEqual(exchangeLines(file).filter((line) => /pin$/.test(line.kind)).map((line) => [line.id, line.message, line.at]), [
      [`${CEREMONY}/pin:pin-1`, `reply:${REPLY}`, "2026-01-01T10:00:00.000Z"],
      [`${CEREMONY}/unpin:pin-2`, `reply:${REPLY}`, "2026-01-01T11:00:00.000Z"],
      [`${CEREMONY}/pin:pin-3`, "take:260101000001", "2026-01-01T11:00:00.000Z"],
    ]);
    assert.equal((await listen(["pin", "the last one"])).status, 2);
    knows = false;
    const older = await listen(["reply", "--pin"], "Another.\n");
    assert.match(older.out, /not pinned: the phone service that runs does not know pins yet/);
    assert.equal((await listen(["reply"], "Plain.\n")).out.includes("pin"), false);
  } finally { server.close(); }
});

test("heard, reply and await keep the companion's lines in its ceremony; status and the wake name the ceremony", async () => {
  const fx = fixture();
  const file = seatInCeremony(fx);
  const seat = { CLAUDE_CODE_SESSION_ID: "sid-companion" };

  const heard = run(fx, ["heard", "260101000001", "--no-fetch"], seat);
  assert.equal(heard.code, 0, heard.stderr);
  assert.match(heard.stdout, new RegExp(`kept in the exchange ceremonies/${CEREMONY}/companion/p2\\.jsonl: take:260101000001`));
  assert.deepEqual(exchangeLines(file).map((l) => [l.kind, l.item_id, l.via]), [["take", "260101000001", "heard"]]);

  const capture = await stubCapture();
  const posted = await replyMark(fx, ["260101000001"], "Ada, I heard it.\n", { ...seat, MIADI_PHONE_CAPTURE_PORT: String(capture.port) });
  assert.equal(posted.status, 0, posted.stderr);
  assert.match(posted.stdout, /kept in the exchange .*: reply:stub-1/);
  const [, reply] = exchangeLines(file);
  assert.equal(reply.id, `${CEREMONY}/reply:stub-1`, "the reply's line carries the id phone-capture gave it");
  assert.equal(reply.answers, "260101000001");
  assert.equal(reply.text, "Ada, I heard it.");
  assert.equal(reply.participation_id, `${CEREMONY}/p2`);
  assert.equal(exchangeLines(file).length, 2, "the take's line is not written twice");

  // Another seat replying in the same episode (a mission lane) writes nothing and says nothing about it.
  const lane = await replyMark(fx, [], "A lane report.\n", { CLAUDE_CODE_SESSION_ID: "sid-lane", MIADI_PHONE_CAPTURE_PORT: String(capture.port) });
  capture.server.close();
  assert.equal(lane.status, 0, lane.stderr);
  assert.doesNotMatch(lane.stdout, /exchange/);
  assert.equal(exchangeLines(file).length, 2);

  const status = run(fx, ["status", "--no-fetch"], seat);
  assert.match(status.stdout, new RegExp(`\\nceremony ${CEREMONY} \\(Episode 900's root ceremony, circle circle:900:root\\) · participation ${CEREMONY}/p2 · exchange ceremonies/${CEREMONY}/companion/p2\\.jsonl \\(2 lines\\)`));
  const fromShell = run(fx, ["status", "--no-fetch"], { CLAUDE_CODE_SESSION_ID: "" });
  assert.match(fromShell.stdout, /ceremony: this process holds none \(no Claude session id in this process\); the episode's companion seat on this host, session sid-companion: ceremony 3333/);

  writeTake(fx.episodeRoot, "260101000002", "A new take at the threshold.\n");
  const woke = run(fx, ["await", "--no-fetch", "--timeout", "30", "--interval", "5"], seat);
  assert.equal(woke.code, 0, woke.stderr);
  assert.match(woke.stdout, new RegExp(`Ceremony: this seat takes part in ceremony ${CEREMONY} .* participation ${CEREMONY}/p2`));
  assert.match(woke.stdout, /Turns and diary entries from this seat go to that ceremony/);
  assert.match(woke.stdout, new RegExp(`add -- captures/260101000002/capture\\.json captures/260101000002/transcription_260101000002_EN\\.txt ceremonies/${CEREMONY}/companion/p2\\.jsonl &&`), "the exchange is committed by name with the take's records");
  assert.match(woke.stdout, /delivers the return \(below\), then runs the commit above/);
  assert.deepEqual(exchangeLines(file).map((l) => [l.kind, l.item_id, l.via]).at(-1), ["take", "260101000002", "listener"]);
});

test("where the factory commits, the listener hands over the take and the exchange, and the wake prints no commit", async () => {
  const fx = fixture();
  const exchange = seatInCeremony(fx);
  const calls = join(fx.base, "calls");
  const bin = join(fx.base, "inquiry-weave");
  writeFileSync(bin, `#!/bin/sh
if [ "$1" = "--help" ]; then echo "land-files --door <who>"; exit 0; fi
echo "$*" >> "${calls}"
`, { mode: 0o755 });
  const seat = { CLAUDE_CODE_SESSION_ID: "sid-companion", MIADI_LAND_FILES: bin };
  const handed = async (count) => {
    const read = () => (existsSync(calls) ? readFileSync(calls, "utf8").trim().split("\n") : []);
    for (let i = 0; i < 100 && read().length < count; i++) await new Promise((done) => setTimeout(done, 100));
    return read().map((line) => line.split(" -- "));
  };

  run(fx, ["status", "--no-fetch"], seat);
  writeTake(fx.episodeRoot, "260101000002", "A new take at the threshold.\n");
  writeFileSync(join(fx.episodeRoot, "captures", "260101000002", "260101000002.m4a"), "sound");
  const woke = run(fx, ["await", "--no-fetch", "--timeout", "30", "--interval", "5"], seat);
  assert.equal(woke.code, 0, woke.stderr);
  assert.match(woke.stdout, /Committed: by the factory, which commits this take's records and the exchange by itself/);
  assert.doesNotMatch(woke.stdout, /commit -q -m/);
  const here = (name) => join(fx.episodeRoot, name);
  const heard = await handed(2);
  assert.deepEqual(heard.map(([, files]) => files).sort(), [
    exchange,
    ["capture.json", "transcription_260101000002_EN.txt"].map((name) => here(`captures/260101000002/${name}`)).join(" "),
  ].sort(), "the exchange, and the take's records without its recording");
  assert.ok(heard.every(([asked]) => asked.startsWith(`land-files --chronicle-root ${fx.episodeRoot} --door mia-listen --subject `) && asked.includes("Episode 900")));

  const capture = await stubCapture();
  const posted = await replyMark(fx, ["260101000002"], "Ada, I heard it.\n", { ...seat, MIADI_PHONE_CAPTURE_PORT: String(capture.port) });
  capture.server.close();
  assert.equal(posted.status, 0, posted.stderr);
  const all = await handed(3);
  assert.equal(all.length, 3);
  assert.equal(all[2][1], exchange, "the reply's line goes at once, without the companion's own commit");
  assert.doesNotMatch(all.map(([asked]) => asked).join("\n"), /heard it|threshold/, "no word of a take is in a commit's subject");
});

// jgwill/miadi-orchestration-kit#328: two takes a few minutes apart, one reply, and the Stop hook at the turn's end. The
// record it reads is written here as the listener writes it: these tests run no keep-posted model.
async function twoTakesGiven() {
  const fx = fixture();
  const file = seatInCeremony(fx);
  run(fx, ["status"]);
  const [first, second] = ["260101000031", "260101000032"];
  const { onStop, saveRecord } = await import("./keep-posted.mjs");
  const env = { HOME: fx.base, MIADI_MIA_COMPANION_STATE_DIR: fx.state, MIADI_KEEP_POSTED: "on", MIADI_KEEP_POSTED_ACTS: join(fx.base, "acts.jsonl") };
  const takes = {};
  for (const [id, minutes] of [[first, 9], [second, 2]]) {
    writeTake(fx.episodeRoot, id, `Take ${id}.\n`);
    takes[id] = { heard_at: new Date(Date.now() - minutes * 60_000).toISOString(), readings: [] };
  }
  const { findEpisode } = await import("./mia-listen.mjs");
  const folder = findEpisode(fx.episodeRoot).folder;
  saveRecord(env, { folder, episode_root: fx.episodeRoot, exchange: file, session_id: "sid-companion", takes });
  const capture = await stubCapture();
  return {
    fx, file, first, second, capture,
    reply: (args, text = "Both of them.\n") => replyMark(fx, args, text, { CLAUDE_CODE_SESSION_ID: "sid-companion", MIADI_PHONE_CAPTURE_PORT: String(capture.port) }),
    // The take a note is advised about when the turn ends, or null.
    askedAbout: async () => {
      let subject = null;
      await onStop({ session_id: "sid-companion" }, { env, seat: () => ({ session: "episode-900-mia-companion" }), decide: async (asked) => { subject = asked.subject; return { outcome: "acknowledge", id: "kp-1", rule: 9, by: "engine" }; } });
      return subject?.match(/take (\d{12})/)?.[1] ?? null;
    },
  };
}

test("one reply answers two takes: its line names both, both are heard, and the turn's end asks about neither", async () => {
  const { fx, file, first, second, capture, reply, askedAbout } = await twoTakesGiven();
  try {
    const wrong = await reply([second, "--also", "260101009999"]);
    assert.deepEqual([wrong.status, capture.received.length], [2, 0], "a take that is not there, and nothing was posted");
    assert.match(wrong.stderr, /not posted\. --also names no validated take of .*: 260101009999/);
    for (const args of [["--also", first], [second, "--also", "the first one"], [second, "--also"]]) assert.equal((await reply(args)).status, 2, args.join(" "));
    assert.equal(capture.received.length, 0);

    const posted = await reply([second, "--also", first, "--also", second, "--also", first]);
    assert.equal(posted.status, 0, posted.stderr);
    assert.match(posted.stdout, new RegExp(`reply to ${second}, ${first} delivered`));
    assert.deepEqual([capture.received[0].take, capture.received[0].also], [second, [first]]);
    const lines = exchangeLines(file);
    assert.deepEqual(lines.filter((line) => line.kind === "take").map((line) => line.item_id).sort(), [first, second]);
    assert.deepEqual([lines.at(-1).answers, lines.at(-1).also], [second, [first]]);
    assert.match(run(fx, ["status", "--no-fetch"]).stdout, /unheard: none/);
    assert.equal(await askedAbout(), null);

    assert.equal((await reply([second], "Once more.\n")).status, 0);
    assert.deepEqual([capture.received[1].also, "also" in exchangeLines(file).at(-1)], [undefined, false], "a reply to one take reads as it did");
  } finally { capture.server.close(); }
});

test("a take marked heard beside the reply to a later one is not asked about at the turn's end", async () => {
  const { fx, first, second, capture, reply, askedAbout } = await twoTakesGiven();
  try {
    assert.equal((await reply([second])).status, 0);
    assert.equal(await askedAbout(), first, "its own reply never came, and the seat has not said that it needs none");
    assert.equal(run(fx, ["heard", first, "--no-fetch"], { CLAUDE_CODE_SESSION_ID: "sid-companion" }).code, 0);
    assert.equal(await askedAbout(), null);
  } finally { capture.server.close(); }
});

test("a wake with several takes gives the reply that names each of them", async () => {
  const { formatWake } = await import("./mia-listen.mjs");
  const fx = fixture();
  const take = (takeId) => ({ takeId, key: takeId, source: "worktree", capturedAt: "t", outputs: [], sourceFilename: "a.m4a", english: { text: "Words.", relativePath: `captures/${takeId}/t.txt` } });
  const wake = (...ids) => formatWake({ root: fx.episodeRoot, folder: FOLDER, number: 900 }, ids.map(take), { rearm: false });
  assert.match(wake("260101000041", "260101000042", "260101000043"), /reply 260101000043 --episode "[^"]+" --also 260101000041 --also 260101000042 <<'MIA'/);
  assert.doesNotMatch(wake("260101000041"), /--also/);
});

test("exchange import writes the seat's earlier replies and heard takes once, and leaves out other sessions' replies", () => {
  const fx = fixture();
  const file = seatInCeremony(fx);
  writeFileSync(join(fx.state, `${FOLDER}.json`), JSON.stringify({ version: 1, episode: FOLDER, createdAt: "2026-01-01T00:00:00.000Z", baseline: [], delivered: [`260101000001:${sha("An earlier take.\n")}`], marksHeard: [] }));
  const replies = join(fx.base, "replies.jsonl");
  writeFileSync(replies, [
    { id: "cccccccc-0000-4000-8000-000000000001", episode: FOLDER, take: "260101000001", text: "Heard.", origin: { occupantId: "sid-companion" }, at: "2026-01-01T00:05:00.000Z" },
    { id: "cccccccc-0000-4000-8000-000000000002", episode: FOLDER, take: null, text: "Lane.", origin: { occupantId: "sid-lane", session: "t8-lane" }, at: "2026-01-01T00:06:00.000Z" },
  ].map((r) => JSON.stringify(r)).join("\n") + "\n");
  const dry = run(fx, ["exchange", "import", "--replies", replies, "--dry-run"], { CLAUDE_CODE_SESSION_ID: "" });
  assert.equal(dry.code, 0, dry.stderr);
  assert.match(dry.stdout, /2 lines to write/);
  assert.equal(existsSync(file), false, "a dry run keeps nothing");
  const first = run(fx, ["exchange", "import", "--replies", replies], { CLAUDE_CODE_SESSION_ID: "" });
  assert.equal(first.code, 0, first.stderr);
  assert.match(first.stdout, /remembered for the episode's companion seat on this host/);
  assert.match(first.stdout, /2 lines written, 0 already there/);
  assert.match(first.stdout, /left out, posted by other sessions: cccccccc-0000-4000-8000-000000000002 \(t8-lane\)/);
  assert.deepEqual(exchangeLines(file).map((l) => l.id.split("/").pop()), ["take:260101000001", "reply:cccccccc-0000-4000-8000-000000000001"]);
  const second = run(fx, ["exchange", "import", "--replies", replies], { CLAUDE_CODE_SESSION_ID: "" });
  assert.match(second.stdout, /0 lines written, 2 already there/);
  assert.equal(exchangeLines(file).length, 2);
});

test("reply --mark keeps the mark, with the walk that answered it, in the companion's exchange", async () => {
  const fx = fixture();
  const file = seatInCeremony(fx);
  drawing(fx.episodeRoot);
  writeMarks(fx.episodeRoot, "walk.smdf.json", [personMark()]);
  const { server, port } = await stubCapture();
  const answered = await replyMark(fx, ["--mark", "m-1"], "It is the witness's state.\n", { CLAUDE_CODE_SESSION_ID: "sid-companion", MIADI_PHONE_CAPTURE_PORT: String(port), PATH: join(process.execPath, "..") });
  server.close();
  assert.equal(answered.status, 0, answered.stderr);
  assert.match(answered.stdout, /kept in the exchange .*: mark:m-1, walk:stub-1/);
  const [mark, walk] = exchangeLines(file);
  assert.deepEqual([mark.kind, mark.item_id, mark.drawing, mark.words, mark.answered_by], ["mark", "m-1", "diagrams/walk.smdf.json", personMark().text, `${CEREMONY}/walk:stub-1`]);
  assert.equal(mark.at, personMark().at, "a mark is placed at the time the person made it");
  assert.equal(walk.steps[0].doc, "diagrams/walk.smdf.json");
  assert.deepEqual(walk.mark, { id: "m-1", doc: "diagrams/walk.smdf.json" });
});


// Q1 (Episode 587, answered by Mia in lanes/phone-retry/PROGRESS.md, 2026-12-11): a take that held only the
// start of a recording whose whole take is validated is listed in one line, heard with the wake, and never
// repeated. Its records are committed once. Alone, it wakes nobody and rides with the next wake.
const recovery = (root, take, fields) => writeFileSync(join(root, "captures", take, "recovery.json"), JSON.stringify(fields));
const START = "261210215324";
const WHOLE = "261210230500";

test("a start whose whole take arrives in the same wake is one line, heard with it, and committed with it", () => {
  const fx = fixture();
  run(fx, ["status"]);
  writeTake(fx.episodeRoot, START, "Only the beginning.\n");
  recovery(fx.episodeRoot, START, { rec: "mxidsuon-ypbqsbfb", lastPartAt: "2026-12-11T02:50:19.900Z", supersededBy: WHOLE });
  writeTake(fx.episodeRoot, WHOLE, "Only the beginning, and then the end.\n");
  recovery(fx.episodeRoot, WHOLE, { rec: "mxidsuon-ypbqsbfb", supersedes: START });
  const woke = run(fx, ["await", "--no-fetch", "--timeout", "30", "--interval", "5"]);
  assert.equal(woke.code, 0);
  assert.match(woke.stdout, new RegExp(`^take ${START}: the start of take ${WHOLE}, not repeated\\.$`, "m"));
  assert.match(woke.stdout, new RegExp(`^take ${WHOLE} · transcribed`, "m"));
  assert.doesNotMatch(woke.stdout, new RegExp(`^take ${START} · `, "m"), "the start has no block of its own");
  assert.doesNotMatch(woke.stdout, /^Only the beginning\.$/m, "its text is not printed");
  assert.match(woke.stdout, /^NEW TAKE FROM ADA/m, "one take to answer");
  assert.match(woke.stdout, new RegExp(`add -- .*captures/${START}/capture\\.json.* commit -q -m "Store ${WHOLE} and ${START} in Episode 900"`), "one commit stores both");
  assert.equal(woke.stdout.match(/commit -q -m "Store /g).length, 1, "one commit line");
  assert.doesNotMatch(woke.stdout, new RegExp(`--take ${START}`), "jev-check reads the whole take only");
  const state = JSON.parse(readFileSync(join(fx.state, `${FOLDER}.json`), "utf8"));
  assert.equal(state.delivered.length, 2, "the start is heard with the wake");
  assert.equal(run(fx, ["await", "--no-fetch", "--timeout", "1", "--interval", "5"]).code, 4);
});

test("a start whose whole take was heard before wakes nobody alone, and rides with the next wake", () => {
  const fx = fixture();
  run(fx, ["status"]);
  writeTake(fx.episodeRoot, WHOLE, "Only the beginning, and then the end.\n");
  recovery(fx.episodeRoot, WHOLE, { rec: "mxidsuon-ypbqsbfb", supersedes: START });
  assert.equal(run(fx, ["await", "--no-fetch", "--timeout", "30", "--interval", "5"]).code, 0);

  // gaia's own retry transcribes the start after its whole was answered.
  writeTake(fx.episodeRoot, START, "Only the beginning.\n");
  recovery(fx.episodeRoot, START, { rec: "mxidsuon-ypbqsbfb", lastPartAt: "2026-12-11T02:50:19.900Z", supersededBy: WHOLE });
  assert.equal(run(fx, ["await", "--no-fetch", "--timeout", "7", "--interval", "5"]).code, 4, "alone, it wakes nobody");
  assert.match(run(fx, ["status", "--no-fetch"]).stdout, new RegExp(`unheard: ${START} \\(worktree; the start of take ${WHOLE}, rides with the next wake\\)`));

  writeTake(fx.episodeRoot, "261210231000", "Something new.\n");
  const woke = run(fx, ["await", "--no-fetch", "--timeout", "30", "--interval", "5"]);
  assert.equal(woke.code, 0);
  assert.match(woke.stdout, /^Something new\.$/m);
  assert.match(woke.stdout, new RegExp(`^take ${START}: the start of take ${WHOLE}, not repeated\\.$`, "m"));
  assert.doesNotMatch(woke.stdout, /^Only the beginning\.$/m);
  assert.match(woke.stdout, new RegExp(`commit -q -m "Store ${START} in Episode 900"`), "its records are committed once, here");
  assert.match(run(fx, ["status", "--no-fetch"]).stdout, /unheard: none/);
});

test("a start whose whole take has not arrived wakes Mia as any take, with its recovery lines", () => {
  const fx = fixture();
  run(fx, ["status"]);
  writeTake(fx.episodeRoot, START, "Only the beginning.\n");
  recovery(fx.episodeRoot, START, { rec: "mxidsuon-ypbqsbfb", lastPartAt: "2026-12-11T02:50:19.900Z", supersededBy: WHOLE });
  const woke = run(fx, ["await", "--no-fetch", "--timeout", "30", "--interval", "5"]);
  assert.equal(woke.code, 0);
  assert.match(woke.stdout, new RegExp(`^take ${START} · transcribed`, "m"));
  assert.match(woke.stdout, /^Only the beginning\.$/m);
  assert.match(woke.stdout, /recovered: gaia stored this take from the parts it had received/);
  assert.doesNotMatch(woke.stdout, /not repeated/);
});

test("the capture service's wake folds a start the same way, and a start alone composes no wake", () => {
  const fx = fixture();
  run(fx, ["status"]);
  writeTake(fx.episodeRoot, START, "Only the beginning.\n");
  recovery(fx.episodeRoot, START, { supersededBy: WHOLE });
  writeTake(fx.episodeRoot, WHOLE, "Only the beginning, and then the end.\n");
  recovery(fx.episodeRoot, WHOLE, { supersedes: START });
  const composed = run(fx, ["wake", "--no-fetch"]);
  assert.equal(composed.code, 0);
  const wake = JSON.parse(composed.stdout);
  assert.deepEqual(wake.takes, [WHOLE]);
  const text = readFileSync(wake.file, "utf8");
  assert.match(text, new RegExp(`^take ${START}: the start of take ${WHOLE}, not repeated\\.$`, "m"));
  assert.doesNotMatch(text, /^Only the beginning\.$/m);
  const written = JSON.parse(readFileSync(join(fx.state, `${FOLDER}.wake.json`), "utf8"));
  assert.equal(written.keys.length, 2, "the start is heard when the wake is typed");

  const alone = fixture();
  writeTake(alone.episodeRoot, WHOLE, "Only the beginning, and then the end.\n");
  run(alone, ["status"]);
  writeTake(alone.episodeRoot, START, "Only the beginning.\n");
  recovery(alone.episodeRoot, START, { supersededBy: WHOLE });
  const none = run(alone, ["wake", "--no-fetch"]);
  assert.equal(none.code, 4);
  assert.match(none.stdout, new RegExp(`only the start of a take already validated \\(${START}\\): it rides with the next wake`));
});

test("the wake says what became of a text left in the seat's input box", async () => {
  const { boxLines } = await import("./mia-listen.mjs");
  assert.deepEqual(boxLines(null), []);
  assert.match(boxLines({ state: "sent", text: "look at these" })[0], /^Ada had also typed in this seat's terminal\. The listener pressed Enter/);
  assert.match(boxLines({ state: "typing", text: "look at" })[0], /^Ada is typing in this seat's terminal now/);
  const held = boxLines({ state: "held", why: "it is a command", text: "/exit" });
  assert.match(held[0], /was not sent: it is a command\. It begins: \/exit/);
  assert.match(held[1], /mia-listen\.mjs" send --command$/);
  assert.doesNotMatch(boxLines({ state: "held", why: "the usage limit holds", text: "go on" })[1], /--command/);
});

test("send says when no text waits, in no episode folder either", () => {
  const out = spawnSync("node", [SCRIPT, "send"], { cwd: tmpdir(), encoding: "utf8", env: { ...process.env, TMUX_PANE: "" } });
  assert.deepEqual([out.status, out.stdout.trim()], [4, "mia-listen: no text waits in this seat's input box"]);
});

// The whole walk of jgwill/Miadi#1197: a companion crashed, its listener stayed, and every page said "listening".
test("a listener ends when the companion it runs under has crashed, and no longer says it listens", { skip: existsSync("/proc/self/stat") ? false : "no /proc" }, async () => {
  const fx = fixture();
  const claude = join(mkdtempSync(join(tmpdir(), "mia-seat-")), "claude"); // a process of that name
  symlinkSync("/bin/bash", claude);
  const seat = spawn(claude, ["-c", '"$0" "$@" & echo $!; wait', process.execPath, SCRIPT, "await", "--no-fetch", "--interval", "5", "--timeout", "60", "--episode", fx.episodeRoot], {
    env: { ...process.env, MIADI_MIA_COMPANION_STATE_DIR: fx.state }, stdio: ["ignore", "pipe", "ignore"],
  });
  const listener = Number(await new Promise((done) => seat.stdout.once("data", (text) => done(String(text).trim()))));
  const beat = join(fx.state, `${FOLDER}.listening.json`);
  const until = async (seconds, holds) => { for (let i = 0; i < seconds * 10 && !holds(); i += 1) await new Promise((done) => setTimeout(done, 100)); return holds(); };
  const runs = () => { try { process.kill(listener, 0); return true; } catch { return false; } };
  try {
    assert.ok(await until(30, () => existsSync(beat)), "it listens while its companion runs");
    seat.kill("SIGKILL");
    assert.ok(await until(20, () => !runs()), "it still runs 20 s after its companion crashed");
    assert.equal(existsSync(beat), false, "no page may read that somebody listens");
  } finally {
    try { process.kill(listener, "SIGKILL"); } catch { /* it ended */ }
  }
});

// jgwill/miadi-orchestration-kit#374: what the listener heard was written down before its wake was out, and came back fifteen
// minutes later. It is ended here while it asks the board what the canvas shows, in the middle of its wake.
test("a take whose listener ended before it gave it is not being answered, and the next listener gives it at once", async () => {
  let asked = () => {};
  const board = createServer(() => asked());
  await new Promise((done) => board.listen(0, "127.0.0.1", done));
  const slow = { STATELOOM_BRIDGE_URL: `http://127.0.0.1:${board.address().port}` };
  try {
    for (const signal of ["SIGKILL", "SIGTERM"]) {
      const fx = fixture(), TAKE = "260101000021", MARK = "m-21";
      const env = { ...process.env, MIADI_MIA_COMPANION_STATE_DIR: fx.state };
      const stateFile = join(fx.state, `${FOLDER}.json`), read = () => JSON.parse(readFileSync(stateFile, "utf8"));
      run(fx, ["status", "--no-fetch"]);
      writeTake(fx.episodeRoot, TAKE, "Who has this one?\n");
      mkdirSync(join(fx.episodeRoot, "diagrams"), { recursive: true });
      writeFileSync(join(fx.episodeRoot, "diagrams", "a.smdf.json"), "{}");
      writeFileSync(join(fx.episodeRoot, "diagrams", "a.smdf.marks.json"), JSON.stringify({ marks: [{ id: MARK, at: "2026-01-01T00:00:00.000Z", author: { id: "ada", name: "Ada", role: "human" }, kind: "question", text: "And this?", elements: ["state:A"], status: "open", replies: [] }] }));
      let listener = null;
      // The one that is killed is first held where it is, however busy this host is, to look at what is said meanwhile.
      const inTheMiddle = new Promise((done) => { asked = () => { listener.kill(signal === "SIGKILL" ? "SIGSTOP" : signal); done(); }; });
      listener = spawn("node", [SCRIPT, "await", "--no-fetch", "--interval", "5", "--timeout", "60", "--episode", fx.episodeRoot], { env: { ...env, ...slow }, stdio: ["ignore", "pipe", "ignore"] });
      let said = "";
      listener.stdout.on("data", (text) => { said += text; });
      const ended = new Promise((done) => listener.once("exit", done));
      await inTheMiddle;
      if (signal === "SIGKILL") {
        const meanwhile = run(fx, ["status", "--no-fetch"]).stdout;
        assert.match(meanwhile, new RegExp(`listening now: answering ${TAKE}`), "while it gives it, the page says so");
        assert.match(meanwhile, /unheard: none/, "and no other wake takes it");
        listener.kill(signal);
      }
      await ended;
      assert.equal(said, "", "its wake reached nobody");

      const status = run(fx, ["status", "--no-fetch"]).stdout;
      assert.match(status, /listening now: no\n/, `${signal}: nobody answers it`);
      assert.match(status, new RegExp(`unheard: ${TAKE} `));
      assert.doesNotMatch(status, /heard, no reply yet/);
      if (signal === "SIGTERM") continue; // a listener that starts again finds the same state
      const again = run(fx, ["await", "--no-fetch", "--timeout", "30", "--interval", "5"]);
      assert.equal(again.code, 0, again.stderr);
      assert.match(again.stdout, /Who has this one\?/);
      assert.match(again.stdout, /And this\?/, "the mark comes back too");
      assert.match(run(fx, ["status", "--no-fetch"]).stdout, new RegExp(`listening now: answering ${TAKE}[^]*unheard: none[^]*heard, no reply yet: ${TAKE}`), "given: the seat answers it, and no listener gives it a third time");
      assert.equal(read().giving, undefined);
    }
  } finally {
    board.closeAllConnections();
    board.close();
  }
});

test("a take answered while its listener was giving it does not come back when that listener ends", async () => {
  const fx = fixture(), TAKES = ["260101000022", "260101000023"];
  for (const take of TAKES) writeTake(fx.episodeRoot, take, `Take ${take}.\n`);
  run(fx, ["status", "--no-fetch"]);
  const stateFile = join(fx.state, `${FOLDER}.json`);
  const before = process.env.MIADI_MIA_COMPANION_STATE_DIR;
  process.env.MIADI_MIA_COMPANION_STATE_DIR = fx.state;
  try {
    const { findEpisode, holdForSeat } = await import("./mia-listen.mjs");
    holdForSeat(findEpisode(fx.episodeRoot), TAKES);
    const state = JSON.parse(readFileSync(stateFile, "utf8"));
    const scan = run(fx, ["status", "--no-fetch"]).stdout;
    assert.match(scan, /unheard: 260101000022 .*260101000023/);
    const { scanWorktree } = await import("./mia-listen.mjs");
    const keys = scanWorktree(fx.episodeRoot, FOLDER).filter((one) => TAKES.includes(one.takeId)).map((one) => one.key);
    const owedBefore = [{ takes: [TAKES[1]], keys: [keys[1]], at: "2026-01-01T00:00:00.000Z", first: "2026-01-01T00:00:00.000Z", returns: 2, back: "2026-01-01T01:00:00.000Z" }];
    writeFileSync(stateFile, JSON.stringify({ ...state, delivered: keys, owed: [{ takes: TAKES, keys, at: "2026-01-01T02:00:00.000Z", first: "2026-01-01T00:00:00.000Z", returns: 2 }], giving: { pid: process.pid, keys, marks: [], owed: owedBefore } }));
    const capture = await stubCapture();
    try {
      const reply = await replyMark(fx, [TAKES[0]], "Here is the answer.\n", { MIADI_PHONE_CAPTURE_PORT: String(capture.port) });
      assert.equal(reply.status, 0, reply.stderr);
    } finally { capture.server.close(); }
    const now = JSON.parse(readFileSync(stateFile, "utf8"));
    writeFileSync(stateFile, JSON.stringify({ ...now, giving: { ...now.giving, pid: 2147480000 } }));
    assert.match(run(fx, ["status", "--no-fetch"]).stdout, /unheard: 260101000023 \(worktree\)\n/, "the one it did not answer comes back, the other does not");
    assert.deepEqual(JSON.parse(readFileSync(stateFile, "utf8")).owed, owedBefore, "with what was known of it before");
  } finally {
    if (before === undefined) delete process.env.MIADI_MIA_COMPANION_STATE_DIR; else process.env.MIADI_MIA_COMPANION_STATE_DIR = before;
  }
});

// A restart of the phone service takes some seconds, and a reply posted then stayed in its seat (jgwill/miadi-orchestration-kit#374).
test("a reply waits for a phone service that restarts, and is sent once; one whose connection is lost is not sent again", async () => {
  const fx = fixture();
  const first = await stubCapture();
  const port = first.port;
  await new Promise((done) => first.server.close(done));
  const env = { MIADI_PHONE_CAPTURE_PORT: String(port) };

  const never = await replyMark(fx, ["260101000001"], "Nobody is there.\n", { ...env, MIADI_REPLY_WAIT_S: "1" });
  assert.equal(never.status, 3);
  assert.match(never.stderr, /reply not delivered to phone-capture: the phone service refuses connections\. It stays in this conversation/);

  const waiting = replyMark(fx, ["260101000001"], "It is answered.\n", env);
  await new Promise((done) => setTimeout(done, 3_000));
  const received = [];
  let lose = false;
  const back = createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    received.push(JSON.parse(body).text);
    if (lose) req.socket.destroy();
    else res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ success: true, id: "r-1", voiced: true }));
  });
  await new Promise((done) => back.listen(port, "127.0.0.1", done));
  try {
    const sent = await waiting;
    assert.equal(sent.status, 0, sent.stderr);
    assert.match(sent.stdout, /reply to 260101000001 delivered/);
    lose = true;
    const lost = await replyMark(fx, ["260101000001"], "It may have arrived.\n", env);
    assert.equal(lost.status, 3);
    assert.match(lost.stderr, /the connection was lost \(.+\), so it may be on the page\. Look there before you send it again/);
    assert.deepEqual(received, ["It is answered.", "It may have arrived."]);
  } finally {
    back.close();
  }
});
