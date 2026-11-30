// node --test claude/miadi-witness/scripts/inventory.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { promisify } from "node:util";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT = fileURLToPath(new URL("./inventory.mjs", import.meta.url));
const SEAT = "/fixture/seat";
const NEW = "aaaaaaaa-0000-4000-8000-000000000001";
const KEPT = "bbbbbbbb-0000-4000-8000-000000000002";
const OLD = "cccccccc-0000-4000-8000-000000000003";
const TRAP = "dddddddd-0000-4000-8000-000000000004";

function fixture() {
  const base = mkdtempSync(join(tmpdir(), "witness-inventory-"));
  const fx = {
    base,
    bindings: join(base, "sessiondata", "data", "terminal_bindings.jsonl"),
    sessiondata: join(base, "sessiondata"),
    inventory: join(base, "inventory"),
    projects: join(base, "projects"),
  };
  mkdirSync(join(fx.sessiondata, "data"), { recursive: true });
  mkdirSync(fx.inventory);
  const seatTranscripts = join(fx.projects, SEAT.replace(/[^A-Za-z0-9]/g, "-"));
  mkdirSync(seatTranscripts, { recursive: true });
  writeFileSync(join(base, "seats.json"), JSON.stringify({ seats: [{ id: "mino", folder: SEAT }] }));
  writeFileSync(fx.bindings, "");
  bind(fx, NEW, { name: "new-one", tmux: "tmux-new" });
  bind(fx, KEPT, { name: "kept-one", tmux: "tmux-kept" });
  mkdirSync(join(fx.sessiondata, NEW));
  writeFileSync(join(fx.sessiondata, NEW, "_claude_user_inputs.jsonl"), `${JSON.stringify({ prompt: "please build the loop" })}\n`);
  writeFileSync(join(fx.sessiondata, NEW, "_claude_PreToolUse.jsonl"), "{}\n{}\n");
  writeFileSync(join(fx.inventory, `ONGOING-tmux-kept.json`), JSON.stringify({
    version: "1.0.0", session_id: KEPT, tmux_session_name: "tmux-kept", status: "in_progress",
    mission: "an agent wrote this", work_completed: [{ title: "kept" }], observations: [{ at: "x", by: "witness", what: "seen" }],
  }));
  writeFileSync(join(fx.inventory, "ONGOING-no-id.json"), JSON.stringify({ tmux_session_name: "tmux-lost", session_id: "[PENDING]" }));
  // the seat read two panes before binding lines existed: "old-name" and, separately, a
  // longer name that starts with it
  const lines = [
    { type: "assistant", message: { content: [{ type: "tool_use", id: "t1", input: { command: "tmux send-keys -t 'old-name' '/exit' Enter; tmux capture-pane -t 'old-name' -p" } }] } },
    { type: "user", timestamp: "2026-09-27T08:50:18Z", message: { content: [{ type: "tool_result", tool_use_id: "t1", content: `Resume this session with: claude --resume ${OLD}` }] } },
    { type: "assistant", message: { content: [{ type: "tool_use", id: "t2", input: { command: "tmux capture-pane -t 'old-name-cont' -p" } }] } },
    { type: "user", timestamp: "2026-09-27T09:00:00Z", message: { content: [{ type: "tool_result", tool_use_id: "t2", content: `claude --resume ${TRAP}` }] } },
  ];
  writeFileSync(join(seatTranscripts, "seat.jsonl"), `${lines.map((l) => JSON.stringify(l)).join("\n")}\n`);
  return fx;
}

function bind(fx, id, { name, tmux, event = "session.start", source = "startup", argv = ["claude"] }) {
  appendFileSync(fx.bindings, `${JSON.stringify({
    at: "2026-09-29T10:00:00.000Z", event, source, agent: "claude", session_id: id, cwd: "/fixture/not-a-repo", argv,
    name: { name, former: [] }, tmux: { session: tmux, pane_id: "%9" }, team: { id: "T3", source: "folder" }, launch_alias: "claudeyolo",
  })}\n`);
}

function run(fx, args) {
  const env = {
    ...process.env,
    WITNESS_BINDINGS: fx.bindings,
    MIADI_SESSIONDATA_ROOT: fx.sessiondata,
    WITNESS_INVENTORY_DIR: fx.inventory,
    WITNESS_CLAUDE_PROJECTS_DIR: fx.projects,
    WITNESS_SEATS_JSON: join(fx.base, "seats.json"),
  };
  try {
    return { code: 0, stdout: execFileSync("node", [SCRIPT, ...args], { encoding: "utf8", env, stdio: ["ignore", "pipe", "pipe"] }) };
  } catch (error) {
    return { code: error.status, stdout: String(error.stdout ?? ""), stderr: String(error.stderr ?? "") };
  }
}

// hold talks to a server in this process, so the script must not block the event loop
async function runAsync(fx, args, extra = {}) {
  const env = {
    ...process.env,
    WITNESS_BINDINGS: fx.bindings,
    MIADI_SESSIONDATA_ROOT: fx.sessiondata,
    WITNESS_INVENTORY_DIR: fx.inventory,
    WITNESS_CLAUDE_PROJECTS_DIR: fx.projects,
    WITNESS_SEATS_JSON: join(fx.base, "seats.json"),
    ...extra,
  };
  try {
    const { stdout } = await promisify(execFile)("node", [SCRIPT, ...args], { encoding: "utf8", env });
    return { code: 0, stdout };
  } catch (error) {
    return { code: error.code, stdout: String(error.stdout ?? ""), stderr: String(error.stderr ?? "") };
  }
}

const read = (fx, file) => JSON.parse(readFileSync(join(fx.inventory, file), "utf8"));

test("plan is a dry run: it lists what it would write and writes nothing", () => {
  const fx = fixture();
  const before = readdirSync(fx.inventory).sort();
  const plan = run(fx, ["plan"]);
  assert.equal(plan.code, 0);
  assert.match(plan.stdout, /plan \(dry run, nothing written\)/);
  assert.match(plan.stdout, new RegExp(`create    ${NEW}\\.json · new record`));
  assert.match(plan.stdout, /update    ONGOING-tmux-kept\.json · claude_session_name filled, cwd filled, team filled, binding added, hook_capture added/);
  assert.match(plan.stdout, /ONGOING-no-id\.json: session_id is "\[PENDING\]", not a session id/);
  assert.deepEqual(readdirSync(fx.inventory).sort(), before);
});

test("write creates a record keyed by session id from the binding line and the hook capture", () => {
  const fx = fixture();
  assert.equal(run(fx, ["write"]).code, 2, "write needs --session or --all");
  run(fx, ["write", "--session", NEW]);
  const record = read(fx, `${NEW}.json`);
  assert.equal(record.session_id, NEW);
  assert.equal(record.tmux_session_name, "tmux-new");
  assert.equal(record.status, "in_progress");
  assert.equal(record.binding.launch_alias, "claudeyolo");
  assert.deepEqual([record.hook_capture.user_inputs, record.hook_capture.tool_uses], [1, 2]);
  assert.equal(record.hook_capture.last_input, "please build the loop");
  assert.equal(existsSync(join(fx.inventory, "ONGOING-tmux-kept.json")) && read(fx, "ONGOING-tmux-kept.json").binding, undefined, "only the named session is written");
  assert.match(run(fx, ["plan", "--session", NEW]).stdout, /unchanged /);
});

test("an update adds facts in place and never touches what an agent wrote", () => {
  const fx = fixture();
  run(fx, ["write", "--session", KEPT]);
  const record = read(fx, "ONGOING-tmux-kept.json");
  assert.equal(record.mission, "an agent wrote this");
  assert.deepEqual(record.work_completed, [{ title: "kept" }]);
  assert.equal(record.status, "in_progress");
  assert.equal(record.binding.tmux.session, "tmux-kept");
  assert.equal(record.observations.length, 2);
  assert.match(record.observations[1].what, /Facts updated/);
  assert.equal(existsSync(join(fx.inventory, `${KEPT}.json`)), false, "no second file for the same session");
});

test("verify-names: a headless -p child bound in the same pane is not the pane's session", () => {
  const fx = fixture();
  const CHILD = "eeeeeeee-0000-4000-8000-000000000005";
  bind(fx, CHILD, { name: "scratchpad-57", tmux: "tmux-new", argv: ["claude", "-p", "--plugin-dir", "x"] });
  bind(fx, CHILD, { name: "scratchpad-57", tmux: "tmux-new", event: "session.end", argv: ["claude", "-p", "--plugin-dir", "x"] });
  const [bound] = JSON.parse(run(fx, ["verify-names", "tmux-new", "--json"]).stdout);
  assert.deepEqual([bound.verified, bound.session_id], [true, NEW]);
});

test("verify-names: a binding line, an exact pane reading, or unverified", () => {
  const fx = fixture();
  const out = run(fx, ["verify-names", "tmux-new", "old-name", "never-seen", "--json"]);
  const [bound, read_, unknown] = JSON.parse(out.stdout);
  assert.equal(out.code, 1, "one unverified name makes the exit 1");
  assert.deepEqual([bound.verified, bound.session_id], [true, NEW]);
  assert.match(bound.basis, /binding line/);
  assert.deepEqual([read_.verified, read_.session_id], [true, OLD], "the reading of old-name-cont is not a reading of old-name");
  assert.match(read_.basis, /pane reading at 2026-09-27T08:50:18Z/);
  assert.equal(unknown.verified, false);
  assert.equal(unknown.session_id, undefined);
});

// ---------- the five links (P2, 2026-10-05) ----------

test("a new record carries the five links, and the question is filled from the first input", () => {
  const fx = fixture();
  run(fx, ["write", "--session", NEW]);
  const record = read(fx, `${NEW}.json`);
  assert.deepEqual(Object.keys(record.links), ["question", "trace", "evidence", "criteria", "judgment"]);
  assert.equal(record.links.question.length, 1);
  assert.equal(record.links.question[0].note, "please build the loop");
  assert.match(record.links.question[0].ref, /^file:.*_claude_user_inputs\.jsonl#1$/);
  assert.deepEqual(record.links.criteria, [], "an empty link stays, empty");
});

test("link adds a reference once; an unknown kind is refused", () => {
  const fx = fixture();
  run(fx, ["write", "--session", NEW]);
  assert.match(run(fx, ["link", "--session", NEW, "--kind", "trace", "--ref", "acme/tools@abcdef1"]).stdout, /linked .* trace link: acme\/tools@abcdef1/);
  assert.match(run(fx, ["link", "--session", NEW, "--kind", "trace", "--ref", "acme/tools@abcdef1"]).stdout, /already holds/);
  assert.equal(run(fx, ["link", "--session", NEW, "--kind", "vibes", "--ref", "x"]).code, 2);
  run(fx, ["link", "--session", NEW, "--kind", "derived_from", "--ref", KEPT]);
  const record = read(fx, `${NEW}.json`);
  assert.equal(record.links.trace.length, 1);
  assert.equal(record.derived_from, KEPT);
});

test("links --check verifies a commit only in a tree whose origin names the repository", () => {
  const fx = fixture();
  const repos = join(fx.base, "repos");
  const tree = join(repos, "acme", "tools");
  mkdirSync(tree, { recursive: true });
  const git = (...a) => execFileSync("git", ["-C", tree, ...a], { encoding: "utf8" }).trim();
  git("init", "-q");
  git("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "--allow-empty", "-m", "one");
  const sha = git("rev-parse", "HEAD");
  git("remote", "add", "origin", "git@example.com:acme/tools.git");
  run(fx, ["write", "--session", NEW]);
  run(fx, ["link", "--session", NEW, "--kind", "trace", "--ref", `acme/tools@${sha.slice(0, 7)}`]);
  const env = { WITNESS_REPOS_ROOT: repos };
  const ok = runEnv(fx, ["links", "--session", NEW, "--check"], env);
  assert.equal(ok.code, 0, ok.stdout);
  assert.match(ok.stdout, /trace\s+checked acme\/tools@/);
  run(fx, ["link", "--session", NEW, "--kind", "trace", "--ref", "acme/tools@0000000"]);
  const bad = runEnv(fx, ["links", "--session", NEW, "--check"], env);
  assert.equal(bad.code, 1);
  assert.match(bad.stdout, /FAILED acme\/tools@0000000/);
  git("remote", "set-url", "origin", "git@example.com:someone/else.git");
  const elsewhere = runEnv(fx, ["links", "--session", NEW, "--check"], env);
  assert.match(elsewhere.stdout, /unchecked acme\/tools@.*no local tree of acme\/tools whose origin names it/);
});

function runEnv(fx, args, extra) {
  const saved = {};
  for (const [k, v] of Object.entries(extra)) { saved[k] = process.env[k]; process.env[k] = v; }
  try { return run(fx, args); } finally { for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } }
}

test("the question skips messages between sessions, and an origin must name the repository after / or :", async () => {
  const { firstInput, originNames } = await import("./links-lib.mjs");
  const fx = fixture();
  const dir = join(fx.sessiondata, TRAP);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "_claude_user_inputs.jsonl"), [
    JSON.stringify({ prompt: "<cross-session-message from=\"x\">hello</cross-session-message>" }),
    JSON.stringify({ prompt: "what William actually asked" }),
  ].join("\n") + "\n");
  const first = firstInput(fx.sessiondata, TRAP);
  assert.equal(first.text, "what William actually asked");
  assert.match(first.ref, /#2$/);
  assert.equal(originNames("git@github.com:jgwill/Miadi.git", "jgwill/Miadi"), true);
  assert.equal(originNames("https://github.com/jgwill/Miadi", "will/Miadi"), false);
  assert.equal(originNames("ssh://mia@gaia:/srv/git/jgwill/episodes.git", "jgwill/episodes"), true);
});

test("a review the session is named after or handed becomes an evidence link, once", () => {
  const fx = fixture();
  const REVIEWED = "eeeeeeee-0000-4000-8000-000000000005";
  const A = "a425d070-fc40-43a1-8a26-024a290e8c95";
  const B = "09de3362-2418-4172-8250-fdcd913c0aa0";
  bind(fx, REVIEWED, { name: `review-261019-${A}`, tmux: `review-261019-${A}` });
  mkdirSync(join(fx.sessiondata, REVIEWED));
  writeFileSync(join(fx.sessiondata, REVIEWED, "_claude_user_inputs.jsonl"), [
    { prompt: `${"x".repeat(900)} from : https://miadi-review-service.vercel.app/review/${A} and miadi-review://${B}` },
    { prompt: `<cross-session-message from="x">miadi-review://ffffffff-0000-4000-8000-000000000006</cross-session-message>` },
  ].map((l) => JSON.stringify(l)).join("\n") + "\n");
  assert.equal(run(fx, ["write", "--session", REVIEWED]).code, 0);
  const evidence = read(fx, `${REVIEWED}.json`).links.evidence;
  assert.deepEqual(evidence.map((e) => e.ref), [
    `https://miadi-review-service.vercel.app/review/${A}`,
    `https://miadi-review-service.vercel.app/review/${B}`,
  ]);
  assert.match(evidence[0].note, /session name review-261019-/);
  assert.match(run(fx, ["plan", "--session", REVIEWED]).stdout, new RegExp(`unchanged\\s+${REVIEWED}`));
});

test("repo keeps owner/repo, and repo_remote keeps the host it lives on", async () => {
  const { repoFromRemote } = await import("./inventory.mjs");
  assert.equal(repoFromRemote("ssh://mia@gaia:/srv/git/jgwill/episodes.git"), "jgwill/episodes");
  assert.equal(repoFromRemote("git@github.com:jgwill/StorytellingPlatformBlueprint2510.git"), "jgwill/StorytellingPlatformBlueprint2510");
  assert.equal(repoFromRemote(null), null);
});

test("hold puts a session on an episode, its main circle and ceremony, both read from the episode door with the seat's token", async () => {
  const fx = fixture();
  run(fx, ["write", "--session", NEW]);
  const seen = [];
  // as the door answers since 2026-11: an unsigned read of an episode is a 404
  const server = createServer((req, res) => {
    seen.push(`${req.url} ${req.headers.authorization ?? "-"}`);
    const signed = /^Bearer \S+/.test(req.headers.authorization ?? "");
    if (req.url === "/api/chronicle/episodes/568" && signed) {
      res.end(JSON.stringify({ episode: "2026-11-01-episode-568-what-each", manifest: { episode: 568, title: "What each", status: "vessel" } }));
    } else if (req.url === "/api/chronicle/episodes/568/circle" && req.headers.authorization === "Bearer seat-token") {
      res.end(JSON.stringify({ main: { circle: { id: "circle:1:x", name: "Episode 568 Root Circle" }, ceremony: { id: "cer-1" } } }));
    } else {
      res.statusCode = req.url.endsWith("/circle") ? 401 : 404;
      res.end("{}");
    }
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const url = `http://127.0.0.1:${server.address().port}`;
  const noFile = join(fx.base, "no.env");
  const envFile = join(fx.base, "seat.env");
  writeFileSync(envFile, "OTHER=1\nexport MIADI_MINO_TOKEN='seat-token'\n");
  try {
    const held = await runAsync(fx, ["hold", "--session", NEW, "--episode", "568", "--how", "minted here"], { WITNESS_MIADI_API_URL: url, WITNESS_MIADI_TOKEN: "seat-token", WITNESS_ENV_FILE: noFile });
    assert.equal(held.code, 0, held.stderr);
    assert.match(held.stdout, /held .* episode miadi-chronicle:\/\/568, circle circle:1:x, ceremony cer-1/);
    const record = read(fx, `${NEW}.json`);
    assert.deepEqual(record.episode, { number: 568, title: "What each", dated_path: "2026-11-01-episode-568-what-each", chronicle_uri: "miadi-chronicle://568", status: "vessel", how: "minted here" });
    assert.equal(record.circle.id, "circle:1:x");
    assert.equal(record.ceremony.id, "cer-1");
    assert.match(record.observations.at(-1).what, /Held by episode miadi-chronicle:\/\/568/);
    assert.ok(seen.includes("/api/chronicle/episodes/568 Bearer seat-token"), "the episode itself is read signed");

    seen.length = 0;
    const fromFile = await runAsync(fx, ["hold", "--session", NEW, "--episode", "568"], { WITNESS_MIADI_API_URL: url, WITNESS_MIADI_TOKEN: "", MIADI_MINO_TOKEN: "", WITNESS_ENV_FILE: envFile });
    assert.equal(fromFile.code, 0, fromFile.stderr);
    assert.match(fromFile.stdout, /circle circle:1:x, ceremony cer-1/, "an environment without the token reads it from the env file");
    assert.ok(seen.every((line) => line.endsWith("Bearer seat-token")));
    assert.ok(!`${fromFile.stdout}${fromFile.stderr}`.includes("seat-token"), "the token is never printed");

    const owed = await runAsync(fx, ["hold", "--session", NEW, "--episode", "568"], { WITNESS_MIADI_API_URL: url, WITNESS_MIADI_TOKEN: "another-seat", WITNESS_ENV_FILE: noFile });
    assert.equal(owed.code, 0, owed.stderr);
    assert.match(owed.stdout, /circle owed: \/api\/chronicle\/episodes\/568\/circle answered 401/);

    seen.length = 0;
    const unsigned = await runAsync(fx, ["hold", "--session", NEW, "--episode", "568"], { WITNESS_MIADI_API_URL: url, WITNESS_MIADI_TOKEN: "", MIADI_MINO_TOKEN: "", WITNESS_ENV_FILE: noFile });
    assert.equal(unsigned.code, 1);
    assert.match(unsigned.stderr, /answered 404; the read was unsigned: .*MIADI_MINO_TOKEN/);
    assert.ok(!seen.some((line) => line.includes("/circle")), "no circle read is sent without the seat's token");

    assert.equal((await runAsync(fx, ["hold", "--session", NEW, "--episode", "9"], { WITNESS_MIADI_API_URL: url, WITNESS_MIADI_TOKEN: "seat-token", WITNESS_ENV_FILE: noFile })).code, 1);
    assert.equal((await runAsync(fx, ["hold", "--session", OLD, "--episode", "568"], { WITNESS_MIADI_API_URL: url, WITNESS_ENV_FILE: noFile })).code, 2);
  } finally {
    server.close();
  }
});

test("capabilities holds the record's addressed capabilities in its episode with the writer token, adding the session as evidence", async () => {
  const fx = fixture();
  run(fx, ["write", "--session", NEW]);
  const file = join(fx.inventory, `${NEW}.json`);
  const record = JSON.parse(readFileSync(file, "utf8"));
  record.episode = { number: 568, dated_path: "2026-11-01-episode-568-what-each", chronicle_uri: "miadi-chronicle://568" };
  record.capabilities = [
    { capability: "miadi-capability:acme/tools/package/@acme/x", relation: "revises", version: "1.2.3", evidence: ["acme/tools#9"] },
    { capability: "a-deb-the-registry-does-not-read", relation: "revises", version: "0.4.1" },
  ];
  writeFileSync(file, JSON.stringify(record));
  const bodies = [];
  const server = createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => { raw += c; });
    req.on("end", () => {
      bodies.push({ url: req.url, auth: req.headers.authorization, body: JSON.parse(raw || "{}") });
      res.end(JSON.stringify({ ok: true, entry: { capability: "x" } }));
    });
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const url = `http://127.0.0.1:${server.address().port}`;
  try {
    const out = await runAsync(fx, ["capabilities", "--session", NEW], { WITNESS_MIADI_API_URL: url, WITNESS_MIADI_WRITER_TOKEN: "writer" });
    assert.equal(out.code, 0, out.stderr);
    assert.match(out.stdout, /held +miadi-capability:acme\/tools\/package\/@acme\/x revises 1\.2\.3 · episode 568/);
    assert.match(out.stdout, /skipped +1 capability without a miadi-capability address/);
    assert.equal(bodies.length, 1);
    assert.equal(bodies[0].url, "/api/chronicle/episodes/568/capabilities");
    assert.equal(bodies[0].auth, "Bearer writer");
    assert.deepEqual(bodies[0].body.evidence, ["acme/tools#9", `session:${NEW}`]);
    const none = await runAsync(fx, ["capabilities", "--session", NEW], { WITNESS_MIADI_API_URL: url, WITNESS_MIADI_WRITER_TOKEN: "", MIADI_API_TOKEN_WRITER: "" });
    assert.equal(none.code, 2);
  } finally {
    server.close();
  }
});

test("a mission handed to a session lands in that session's missions[], once", async () => {
  const { missionsBySession, fillMissions } = await import("./inventory.mjs");
  const dir = mkdtempSync(join(tmpdir(), "missions-"));
  const sid = "11111111-2222-4333-8444-555555555555";
  mkdirSync(join(dir, "miadiRun-2611030000-seat-a-mission.v1"));
  writeFileSync(join(dir, "miadiRun-2611030000-seat-a-mission.v1", "mission.json"), JSON.stringify({ id: "miadiRun-2611030000-seat-a-mission.v1", episode: { ref: "044" }, launch: { at: "2026-11-03T00:00:00Z", session: "seat-a", claude_session_id: sid } }));
  mkdirSync(join(dir, "miadiRun-2611030001-tmux-only.v1"));
  writeFileSync(join(dir, "miadiRun-2611030001-tmux-only.v1", "mission.json"), JSON.stringify({ id: "miadiRun-2611030001-tmux-only.v1", launch: { session: "seat-a" } }));
  const index = missionsBySession(dir);
  assert.equal(index.size, 1);
  assert.equal(index.get(sid)[0].episode, "miadi-chronicle://44");
  const record = {};
  const changes = [];
  fillMissions(record, { missions: index.get(sid) }, "2026-11-03T01:00:00Z", changes);
  fillMissions(record, { missions: index.get(sid) }, "2026-11-03T02:00:00Z", changes);
  assert.equal(record.missions.length, 1);
  assert.equal(record.missions[0].how, "received");
  assert.equal(changes.length, 1);
});

test("a session the factory runner started carries its connector record, once", async () => {
  const { factoryBySession, fillFactory } = await import("./inventory.mjs");
  const dir = mkdtempSync(join(tmpdir(), "factory-"));
  const sid = "22222222-3333-4444-8555-666666666666";
  const ledger = join(dir, "delivered.jsonl");
  writeFileSync(ledger, [
    JSON.stringify({ at: "2026-11-04T02:24:43Z", sent: true, session_id: sid, record: "run_request:d037a90f", type: "connector-run", brief: "/srv/miadi/factory/briefs/brief-x.md", to: "new:seat-b", remote_control: { url: "https://claude.ai/code/session_x" } }),
    JSON.stringify({ at: "2026-11-04T03:00:00Z", sent: false, session_id: sid, record: "run_request:held" }),
    "not json",
  ].join("\n"));
  const index = factoryBySession(ledger);
  assert.equal(index.get(sid).length, 1);
  const record = {};
  const changes = [];
  fillFactory(record, { factory: index.get(sid) }, "2026-11-04T04:00:00Z", changes);
  fillFactory(record, { factory: index.get(sid) }, "2026-11-04T05:00:00Z", changes);
  assert.equal(record.factory.length, 1);
  assert.equal(record.factory[0].remote_control, "https://claude.ai/code/session_x");
  assert.equal(changes.length, 1);
});

test("trace and related.issues are filled from the session's commits and pushes, and an agent's links stay", () => {
  const fx = fixture();
  const repos = join(fx.base, "repos");
  const tree = join(repos, "acme", "tools");
  mkdirSync(tree, { recursive: true });
  const git = (env, ...a) => execFileSync("git", ["-C", tree, ...a], { encoding: "utf8", env: { ...process.env, ...env } }).trim();
  const commit = (at, message) => {
    git({ GIT_AUTHOR_DATE: at, GIT_COMMITTER_DATE: at }, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "--allow-empty", "-m", message);
    return git({}, "rev-parse", "HEAD");
  };
  git({}, "init", "-q");
  git({}, "remote", "add", "origin", "git@example.com:acme/tools.git");
  const base = commit("2026-09-29T08:00:00Z", "the base");
  commit("2026-09-29T09:59:00Z", "made before the session began #7"); // pushed by it, not made by it
  const made = commit("2026-09-29T10:05:00Z", "the loop runs, see other/lib#3 and &#39; #0123 #12");
  const pushed = commit("2026-09-29T10:06:00Z", "the loop stops #12\n\nCloses #13");
  const short = (sha) => git({}, "rev-parse", "--short", sha);
  writeFileSync(join(fx.sessiondata, NEW, "_claude_publications.jsonl"), [
    { kind: "commit", sha: made, dir: tree, repo: "acme/tools", subject: "the loop runs", verified: true },
    { kind: "push", from: short(base), to: short(pushed), repo: "acme/tools", url: `https://github.com/acme/tools/compare/${short(base)}...${short(pushed)}` },
    { kind: "push", from: "aaaaaaa", to: "bbbbbbb", repo: "acme/elsewhere" },
  ].map((l) => JSON.stringify(l)).join("\n") + "\n");
  writeFileSync(join(fx.inventory, `${NEW}.json`), JSON.stringify({
    version: "1.0.0", session_id: NEW, tmux_session_name: "tmux-new",
    links: { question: [], trace: [{ ref: `acme/tools@${pushed}`, note: "an agent wrote this", added_by: "witness" }], evidence: [], criteria: [], judgment: [] },
    related: { issues: ["acme/tools#13", "kept/by#1"] },
  }));
  const written = runEnv(fx, ["write", "--session", NEW], { WITNESS_REPOS_ROOT: repos });
  assert.match(written.stdout, /trace owed: push acme\/elsewhere aaaaaaa\.\.\.bbbbbbb: no local tree/);
  const record = read(fx, `${NEW}.json`);
  assert.deepEqual(record.links.trace.map((e) => e.ref), [`acme/tools@${pushed}`, `acme/tools@${short(made)}`]);
  assert.equal(record.links.trace[0].note, "an agent wrote this");
  assert.equal(record.links.trace[1].note, "the loop runs, see other/lib#3 and &#39; #0123 #12");
  assert.deepEqual(record.related.issues, ["acme/tools#13", "kept/by#1", "other/lib#3", "acme/tools#12"]);
  assert.match(runEnv(fx, ["plan", "--session", NEW], { WITNESS_REPOS_ROOT: repos }).stdout, /unchanged /);
});

test("relate: an episode's ceremonies, a ceremony the session named, and a circle named without one", async () => {
  const { buildRelations, namedIn, namedInRecord } = await import("./inventory.mjs");
  const record = { episode: { number: 583 }, cwd: "/srv/miadi/episodes/miadi-chronicle/2026-11-28-episode-583-sessions-take-their-place-in-a-ceremony", related: { circles: ["circle:1795000000000:abcd12"] } };
  const fromRecord = namedInRecord(record);
  assert.deepEqual([...fromRecord.episodes], [583]);
  const fromWords = namedIn("spoke in miadi-ceremony://11111111-2222-3333-4444-555555555555 and https://x/ceremony/66666666-7777-8888-9999-000000000000, see miadi-chronicle://564");
  assert.equal(fromWords.ceremonies.size, 2);
  assert.deepEqual([...fromWords.episodes], [564]);
  const episodes = new Map([[583, { dated: "2026-11-28-episode-583-sessions-take-their-place-in-a-ceremony", circles: { "circle:1795908446329:jzzduv": { name: "Episode 583 Root Circle" } }, ceremonies: [
    { id: "11111111-2222-3333-4444-555555555555", type: "talking_circle", circle_id: "circle:1795908446329:jzzduv", timestamp: "2026-11-28T23:27:25.973Z", episode_path: "2026-11-28-episode-583-sessions-take-their-place-in-a-ceremony" },
    { id: "aaaaaaaa-2222-3333-4444-555555555555", type: "talking_circle", circle_id: "circle:1795908446329:jzzduv", timestamp: "2026-12-01T00:00:00.000Z" },
  ] }]]);
  const lookedUp = new Map([["66666666-7777-8888-9999-000000000000", { ceremony: { id: "66666666-7777-8888-9999-000000000000", type: "opening", circle_id: "circle:1794000000000:zzzz99", timestamp: "2026-11-02T00:00:00.000Z" }, number: 564, dated: "2026-11-02-episode-564-x" }]]);
  const out = buildRelations({ fromRecord, fromWords, episodes, lookedUp, window: { last_at: "2026-11-29T00:00:00.000Z" }, now: "2026-11-29T00:00:00.000Z" });
  const by = (ref) => out.find((e) => e.ceremony === ref || e.circle === ref);
  assert.equal(by("miadi-ceremony://11111111-2222-3333-4444-555555555555").relation, "named-by-session");
  assert.equal(by("miadi-ceremony://11111111-2222-3333-4444-555555555555").circle_name, "Episode 583 Root Circle");
  assert.equal(by("miadi-ceremony://aaaaaaaa-2222-3333-4444-555555555555").relation, "held-by-episode");
  assert.equal(by("miadi-ceremony://aaaaaaaa-2222-3333-4444-555555555555").during_session, false);
  assert.equal(by("miadi-ceremony://66666666-7777-8888-9999-000000000000").episode, "miadi-chronicle://564");
  assert.equal(by("miadi-circle://circle:1795000000000:abcd12").relation, "recorded");
  assert.equal(out.length, 4);
  episodes.get(583).circleList = [{ id: "circle:1795908446329:jzzduv", name: "Episode 583 Root Circle" }, { id: "circle:1795999999999:quiet1", name: "Episode 583 talking circle" }];
  const withCircles = buildRelations({ fromRecord, fromWords, episodes, lookedUp, window: {}, now: "2026-11-29T00:00:00.000Z" });
  assert.equal(withCircles.length, 5);
  assert.equal(withCircles.find((e) => e.circle === "miadi-circle://circle:1795999999999:quiet1").relation, "held-by-episode");
});

test("chart relates a session to an action step once, and refuses an unknown relation", () => {
  const dir = mkdtempSync(join(tmpdir(), "inv-chart-"));
  const id = "12345678-1234-1234-1234-123456789abc";
  writeFileSync(join(dir, `${id}.json`), JSON.stringify({ session_id: id }));
  const env = { ...process.env, WITNESS_INVENTORY_DIR: dir };
  const run = (...a) => execFileSync("node", [SCRIPT, "chart", "--session", id, ...a], { env, encoding: "utf8" });
  run("--chart", "chart_1", "--step", "chart_1_action_1", "--relation", "worked-on", "--store", "/s.jsonl");
  assert.match(run("--chart", "chart_1", "--step", "chart_1_action_1", "--relation", "worked-on"), /unchanged/);
  const rec = JSON.parse(readFileSync(join(dir, `${id}.json`), "utf8"));
  assert.equal(rec.chart_steps.length, 1);
  assert.equal(rec.chart_steps[0].store, "/s.jsonl");
  assert.throws(() => run("--chart", "chart_1", "--relation", "liked"));
});
