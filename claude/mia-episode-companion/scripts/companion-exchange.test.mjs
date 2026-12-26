// node --test claude/mia-episode-companion/scripts/companion-exchange.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const base = mkdtempSync(join(tmpdir(), "companion-exchange-"));
process.env.MIADI_MIA_COMPANION_STATE_DIR = join(base, "state");
// The listeners these tests start wake on fixture takes: the keep-posted model stays off for them.
process.env.MIADI_KEEP_POSTED = "0";

const {
  cachedParticipation, exchangePath, importExchange, keepRecords, lineToRetract, markRecord, parseParticipation, participationLine, readExchange, rememberParticipation, replyRecord,
  retractRecord, seatParticipation, takeRecord, MAX_STEPS,
} = await import("./companion-exchange.mjs");
const { findEpisode, joinWhenKnown, scanWorktree } = await import("./mia-listen.mjs");

const LISTEN = fileURLToPath(new URL("./mia-listen.mjs", import.meta.url));
const FOLDER = "2026-01-01-episode-901-two-ceremonies";
const root = join(base, FOLDER);
mkdirSync(root, { recursive: true });
writeFileSync(join(root, "episode.yaml"), "episode: 901\n");
const episode = findEpisode(root);

// Two ceremonies in the vessel: the episode's root one, and one of another circle (Episode 339's room).
const ROOT = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
for (const id of [ROOT, OTHER]) {
  mkdirSync(join(root, "ceremonies", id), { recursive: true });
  writeFileSync(join(root, "ceremonies", id, "notes.md"), `# ${id}\n`);
}
const wheel = {
  main: { circle_id: "circle:1:root" },
  ceremonies: [
    { id: OTHER, circle_id: "circle:339:relationship", timestamp: "2025-12-01T10:00:00Z", source: "miadi:/api/circles/circle:339:relationship/ceremonies" },
    { id: ROOT, circle_id: "circle:1:root", timestamp: "2026-01-01T11:00:00Z", source: `miadi:/api/chronicle/episodes/${FOLDER}/circle` },
  ],
};
const SESSION = "sid-companion";
const held = {
  [ROOT]: [
    { id: `${ROOT}/p1`, role: "witness", session: { session_id: "sid-witness" } },
    { id: `${ROOT}/p2`, role: "companion", origin: "routed", session: { session_id: SESSION } },
  ],
  [OTHER]: [{ id: `${OTHER}/p1`, role: "companion", origin: "named", session: { session_id: SESSION } }],
};
function stubMiadi() {
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    const { pathname } = new URL(url);
    calls.push({ pathname, auth: init.headers?.authorization });
    const answer = (status, json) => ({ ok: status < 400, status, json: async () => json });
    if (pathname === "/api/chronicle/episodes/901/wheel") return answer(200, wheel);
    const m = pathname.match(/^\/api\/ceremony\/([^/]+)\/participations$/);
    if (m) return answer(200, { participations: held[m[1]] ?? [] });
    return answer(404, { error: "not found" });
  };
  return { fetchImpl, calls };
}
const seatEnv = { CLAUDE_CODE_SESSION_ID: SESSION, MIADI_ACCOUNT_TOKEN: "seat-token", MIADI_API_URL: "http://miadi.test" };
const companionTmux = { session: "episode-901-mia-companion" };

const sha = (text) => createHash("sha256").update(text).digest("hex");
function writeTake(takeId, english, storedAt) {
  const dir = join(root, "captures", takeId);
  mkdirSync(dir, { recursive: true });
  const name = `transcription_${takeId}_EN.txt`;
  writeFileSync(join(dir, name), english);
  writeFileSync(join(dir, "capture.json"), JSON.stringify({
    schema: "miadi.episode-capture.v1",
    episode: { path: FOLDER },
    source: { filename: `${takeId}.m4a` },
    storedAt,
    transcription: { timestamp: storedAt, outputs: [{ language: "en", filename: name, relativePath: `captures/${takeId}/${name}`, bytes: Buffer.byteLength(english), sha256: sha(english) }] },
  }));
}
writeTake("260101000001", "The first take.\n", "2026-01-01T12:00:00.000Z");
writeTake("260101000002", "The second take.\n", "2026-01-01T13:00:00.000Z");
writeFileSync(join(root, "captures", "260101000002", "canvas.json"), JSON.stringify({ doc: join(root, "diagrams", "a.smdf.json"), kind: "smdf", focus: "state:A" }));

test("a vessel with two ceremonies: the seat writes under its participation in its episode's root ceremony, remembered once", async () => {
  const miadi = stubMiadi();
  const found = await seatParticipation(episode, { env: seatEnv, fetchImpl: miadi.fetchImpl, tmux: companionTmux });
  assert.equal(found.from, "miadi");
  assert.equal(found.participation.participation_id, `${ROOT}/p2`, "its own session's companion participation, not the witness's, not Episode 339's ceremony");
  assert.equal(found.participation.circle_id, "circle:1:root");
  assert.ok(miadi.calls.every((c) => c.auth === "Bearer seat-token"));
  assert.equal(cachedParticipation(episode).participation_id, `${ROOT}/p2`);
  const again = await seatParticipation(episode, { env: seatEnv, fetchImpl: miadi.fetchImpl, tmux: companionTmux });
  assert.equal(again.from, "cache");
  assert.equal(miadi.calls.length, 2, "the second lookup reads what the first remembered");

  // A ceremony named at launch wins over the remembered root one.
  const named = await seatParticipation(episode, { env: { ...seatEnv, MIADI_MIA_COMPANION_CEREMONY: OTHER }, fetchImpl: miadi.fetchImpl, tmux: { session: "helper" } });
  assert.equal(named.participation.participation_id, `${OTHER}/p1`);
  assert.equal(named.participation.by, "launch");
});

test("a helper seat, or a process with no Claude session, holds no participation and asks nobody", async () => {
  const miadi = stubMiadi();
  const helper = await seatParticipation(episode, { env: { ...seatEnv, CLAUDE_CODE_SESSION_ID: "sid-helper" }, fetchImpl: miadi.fetchImpl, tmux: { session: "t8-mission-2601010000" } });
  assert.ok(helper.none && helper.quiet);
  const nobody = await seatParticipation(episode, { env: { MIADI_ACCOUNT_TOKEN: "seat-token" }, fetchImpl: miadi.fetchImpl, tmux: companionTmux });
  assert.ok(nobody.none && nobody.quiet);
  assert.equal(miadi.calls.length, 0);
  const stranger = await seatParticipation(episode, { env: { ...seatEnv, CLAUDE_CODE_SESSION_ID: "sid-stranger" }, fetchImpl: miadi.fetchImpl, tmux: companionTmux });
  assert.match(stranger.none, /holds no companion participation in ceremony 11111111/);
  assert.equal(stranger.quiet, undefined, "a companion seat that cannot write says so");
});

test("a reply lands in the participation's file with the reply's id, a walk keeps its steps inline, and nothing is written twice", () => {
  const p = { participation_id: `${ROOT}/p2`, session_id: SESSION };
  assert.equal(exchangePath(p.participation_id), `ceremonies/${ROOT}/companion/p2.jsonl`);
  assert.equal(parseParticipation("../p1"), null);
  const [take] = scanWorktree(root, FOLDER).filter((t) => t.takeId === "260101000002");
  const takeLine = takeRecord(root, take, p, { via: "heard" });
  assert.equal(takeLine.id, `${ROOT}/take:260101000002`);
  assert.equal(takeLine.at, "2026-01-01T13:00:00.000Z");
  assert.deepEqual(takeLine.transcript, { path: "captures/260101000002/transcription_260101000002_EN.txt", sha256: take.english.sha256, language: "en" });
  assert.deepEqual(takeLine.canvas, { doc: "diagrams/a.smdf.json", kind: "smdf", focus: "state:A" });
  assert.equal(takeLine.text, undefined, "a take line names the take; it never restates the person's words");

  const steps = Array.from({ length: 30 }, (_, i) => ({ say: `step ${i}`, doc: join(root, "diagrams", "a.smdf.json") }));
  const walk = replyRecord(root, { id: "aaaaaaaa-0000-4000-8000-000000000001", take: "260101000002", text: "", steps, origin: { occupantId: SESSION } }, p, { via: "reply" });
  assert.equal(walk.kind, "walk");
  assert.equal(walk.id, `${ROOT}/walk:aaaaaaaa-0000-4000-8000-000000000001`);
  assert.equal(walk.steps.length, MAX_STEPS);
  assert.equal(walk.steps[0].doc, "diagrams/a.smdf.json");
  assert.match(walk.text, /^step 0\n\nstep 1/);
  const mark = markRecord(root, { id: "m-1", doc: join(root, "diagrams", "a.smdf.json"), text: "Why here?", author: { id: "ada", name: "Ada", role: "person" }, at: "2026-01-01T13:30:00Z" }, walk.id, p, { via: "reply" });
  assert.equal(mark.drawing, "diagrams/a.smdf.json");
  assert.equal(mark.answered_by, walk.id);

  const first = keepRecords(root, p.participation_id, [takeLine, mark, walk]);
  assert.equal(first.written.length, 3);
  const second = keepRecords(root, p.participation_id, [takeLine, walk]);
  assert.deepEqual(second.written, []);
  assert.equal(readExchange(join(root, first.path)).length, 3);
  assert.equal(existsSync(join(root, "ceremonies", OTHER, "companion")), false, "the other ceremony's folder is untouched");
});

test("a line is withdrawn by the seat that wrote it: the line stays, one retract line names it, and nothing else can be named", () => {
  const p = { participation_id: `${ROOT}/p2`, session_id: SESSION };
  const file = join(root, exchangePath(p.participation_id));
  const before = readExchange(file);
  const reply = "aaaaaaaa-0000-4000-8000-000000000001";
  const target = `${ROOT}/walk:${reply}`;
  for (const named of [target, `walk:${reply}`, reply]) assert.equal(lineToRetract(root, p.participation_id, named), target);
  assert.throws(() => lineToRetract(root, p.participation_id, "no-such-line"), /holds no line no-such-line/);
  assert.throws(() => lineToRetract(root, p.participation_id, ""), /empty name/);
  // Another seat's file is not read, even for a line that exists in the ceremony.
  assert.throws(() => lineToRetract(root, `${ROOT}/p1`, target), /holds no line/);

  const line = retractRecord(target, p, { reason: " said by mistake ", askedBy: "Ada", via: "retract", now: new Date("2026-01-01T15:00:00Z") });
  assert.deepEqual(line, {
    schema: "miadi.companion-exchange.v1", id: `${ROOT}/retract:walk:${reply}`, ceremony_id: ROOT, participation_id: p.participation_id, kind: "retract",
    at: "2026-01-01T15:00:00.000Z", target, reason: "said by mistake", asked_by: "Ada", written_at: "2026-01-01T15:00:00.000Z", via: "retract",
  });
  assert.equal(keepRecords(root, p.participation_id, [line]).written.length, 1);
  assert.deepEqual(keepRecords(root, p.participation_id, [retractRecord(target, p, { reason: "again", askedBy: "Ada" })]).written, [], "a second ask changes nothing");
  assert.deepEqual(readExchange(file).slice(0, before.length), before, "every line stays as it was written");
  assert.throws(() => lineToRetract(root, p.participation_id, line.id), /holds no line/, "a retract line is not itself withdrawn");
});

test("exchange retract, as a seat runs it: withdrawn under its own participation, refused with no reason or no participation", () => {
  const run = (args, session) => spawnSync(process.execPath, [LISTEN, "exchange", "retract", ...args, "--episode", root], {
    encoding: "utf8",
    env: { ...process.env, TMUX: "", TMUX_PANE: "", MIADI_API_URL: "http://127.0.0.1:9", MIADI_ACCOUNT_TOKEN: "seat-token", CLAUDE_CODE_SESSION_ID: session, MIADI_MIA_COMPANION_PERSON_NAME: "Ada" },
  });
  rememberParticipation(episode, { participation_id: `${ROOT}/p2`, ceremony_id: ROOT, session_id: SESSION });
  const file = join(root, exchangePath(`${ROOT}/p2`));
  const lines = readExchange(file).length;
  assert.notEqual(run(["m-1"], SESSION).status, 0, "a reason is asked for");
  assert.notEqual(run(["m-1", "--reason", "not mine"], "sid-another-seat").status, 0);
  assert.equal(readExchange(file).length, lines, "nothing was written");
  const dry = run(["m-1", "--reason", "answered elsewhere", "--dry-run"], SESSION);
  assert.match(dry.stdout, /would withdraw mark:m-1/);
  assert.equal(readExchange(file).length, lines);
  const done = run(["m-1", "--reason", "answered elsewhere"], SESSION);
  assert.equal(done.status, 0, done.stderr);
  const last = readExchange(file).at(-1);
  assert.deepEqual([last.kind, last.target, last.asked_by], ["retract", `${ROOT}/mark:m-1`, "Ada"]);
  assert.match(run(["m-1", "--reason", "again"], SESSION).stdout, /already withdrawn/);
});

test("import writes this session's replies and the takes heard, ordered by time, once; other sessions' replies are named and left out", () => {
  const p = { participation_id: `${ROOT}/p3`, session_id: SESSION };
  const replies = [
    { id: "bbbbbbbb-0000-4000-8000-000000000002", episode: FOLDER, take: "260101000001", text: "Heard you.", origin: { occupantId: SESSION }, at: "2026-01-01T12:05:00.000Z" },
    { id: "bbbbbbbb-0000-4000-8000-000000000003", episode: FOLDER, take: null, text: "A lane report.", origin: { occupantId: "sid-lane", session: "t8-lane" }, at: "2026-01-01T12:30:00.000Z" },
    { id: "bbbbbbbb-0000-4000-8000-000000000004", episode: FOLDER, take: null, text: "Ready.", origin: { occupantId: SESSION }, at: "2026-01-01T11:00:00.000Z" },
  ];
  const takes = scanWorktree(root, FOLDER);
  const first = importExchange(episode, p, { replies, takes, heard: ["260101000002", "260101009999"] });
  assert.equal(first.replies, 2);
  assert.equal(first.takes, 2);
  assert.deepEqual(first.missing, ["260101009999"]);
  assert.deepEqual(first.others.map((o) => o.id), ["bbbbbbbb-0000-4000-8000-000000000003"]);
  const lines = readExchange(join(root, first.path));
  assert.deepEqual(lines.map((l) => l.id.split("/").pop()), [
    "reply:bbbbbbbb-0000-4000-8000-000000000004", "take:260101000001", "reply:bbbbbbbb-0000-4000-8000-000000000002", "take:260101000002",
  ]);
  assert.ok(lines.every((l) => l.via === "import" && l.participation_id === p.participation_id && l.schema === "miadi.companion-exchange.v1"));
  const second = importExchange(episode, p, { replies, takes, heard: ["260101000002"] });
  assert.equal(second.written.length, 0);
  assert.equal(second.present.length, 4);
  assert.equal(readFileSync(join(root, first.path), "utf8").trim().split("\n").length, 4);
});

test("import keeps every take a reply answers, on the reply's line and as a take of its own", () => {
  const p = { participation_id: `${ROOT}/p5`, session_id: SESSION };
  const replies = [{ id: "bbbbbbbb-0000-4000-8000-000000000005", episode: FOLDER, take: "260101000002", also: ["260101000001"], text: "Both.", origin: { occupantId: SESSION }, at: "2026-01-01T12:05:00.000Z" }];
  const lines = readExchange(join(root, importExchange(episode, p, { replies, takes: scanWorktree(root, FOLDER) }).path));
  assert.deepEqual(lines.filter((l) => l.kind === "take").map((l) => l.item_id).sort(), ["260101000001", "260101000002"]);
  const reply = lines.find((l) => l.kind === "reply");
  assert.deepEqual([reply.answers, reply.also], ["260101000002", ["260101000001"]]);
});

// Episode 587, 2026-12-11: a reboot left the exchange ending in 295 null bytes with no newline, where note 8841bd0a's
// line had been. The next note was appended onto that line, readExchange dropped both, and keep-posted counted no
// note since take 261210221644 (advisory kp-20261211051927617). The next record now starts on a line of its own.
test("a file whose tail is damaged (null bytes, no newline) costs only that line: the next record starts on its own line", () => {
  const p = { participation_id: `${ROOT}/p3`, session_id: SESSION };
  const file = join(root, exchangePath(p.participation_id));
  mkdirSync(join(file, ".."), { recursive: true });
  const kept = { kind: "take", id: `${ROOT}/take:261210221644`, at: "2026-12-11T03:16:44.000Z" };
  writeFileSync(file, Buffer.concat([Buffer.from(JSON.stringify(kept) + "\n"), Buffer.alloc(295)]));
  const note = { kind: "reply", id: `${ROOT}/reply:e744026b-0000-4000-8000-000000000001`, at: "2026-12-11T05:10:00.000Z", answers: null, text: "Heard your three takes." };
  assert.deepEqual(keepRecords(root, p.participation_id, [note]).written, [note.id]);
  assert.deepEqual(readExchange(file).map((r) => r.id), [kept.id, note.id], "the note is read; only the damaged line is lost");
  const bytes = readFileSync(file);
  assert.equal(bytes.subarray(-(JSON.stringify(note).length + 2), -(JSON.stringify(note).length + 1)).toString(), "\n", "the note starts on a new line after the null bytes");
  assert.equal(bytes.at(-1), 0x0a);

  // A last line that lost only its newline stays readable, and the next record goes under it.
  const q = { participation_id: `${ROOT}/p4`, session_id: SESSION };
  const other = join(root, exchangePath(q.participation_id));
  writeFileSync(other, JSON.stringify(kept));
  keepRecords(root, q.participation_id, [note]);
  assert.deepEqual(readExchange(other).map((r) => r.id), [kept.id, note.id]);
  assert.equal(readFileSync(other, "utf8"), JSON.stringify(kept) + "\n" + JSON.stringify(note) + "\n");

  // A file that ends with its newline gets none added.
  keepRecords(root, q.participation_id, [{ ...note, id: `${ROOT}/reply:third` }]);
  assert.equal(readFileSync(other, "utf8").includes("\n\n"), false);
});

// ---------- a companion with a node of its own (Orpheus), in a conversation ----------

const ORPHEUS = "node:agent:1767225600000:fixtur";
const orpheusTmux = { session: "episode-901-2601010900-orpheus-companion" };
const noHost = mkdtempSync(join(tmpdir(), "no-miadi-etc-"));

// A conversation with Orpheus in the root ceremony's folder, and a Miadi that holds these participations there.
function withOrpheus(stamp, { seats } = {}) {
  const id = `${stamp}-orpheus`;
  const dir = join(root, "ceremonies", ROOT, "companion", id);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "conversation.json"), JSON.stringify({ schema: "miadi.companion-conversation.v1", id, companion: "orpheus", room: { kind: "episode", episode: FOLDER, ceremony: ROOT }, people: [{ name: "Grace" }], at: "2026-01-01T09:00:00.000Z", ...(seats ? { seats } : {}) }));
  const held = [];
  const fetchImpl = async (url, init = {}) => {
    const { pathname } = new URL(url);
    const answer = (status, json) => ({ ok: status < 400, status, json: async () => json });
    if (pathname === "/api/identity/me") return answer(200, { person: { id: "node:agent:2:mia", name: "Mia", being: "agent" } });
    if (pathname === "/api/identity/people") return answer(200, { people: [{ id: ORPHEUS, name: "Orpheus", being: "agent", status: "active" }] });
    if (init.method !== "POST") return answer(200, { participations: held });
    held.push({ id: `${ROOT}/p${held.length + 7}`, ...JSON.parse(init.body) });
    return answer(201, { participation: held.at(-1) });
  };
  const env = (session, node = ORPHEUS) => ({ ...seatEnv, CLAUDE_CODE_SESSION_ID: session, MIADI_ETC: noHost, ...(node ? { MIADI_ORPHEUS_PERSON: node } : {}) });
  return { dir, id, held, fetchImpl, env, place: findEpisode(dir) };
}

test("a conversation that was already open takes its place on the wheel, and its exchange goes on in the same file", async () => {
  const c = withOrpheus("2601010900");
  const before = await seatParticipation(c.place, { env: c.env("s-1", ""), fetchImpl: c.fetchImpl, tmux: orpheusTmux });
  assert.equal(before.participation.participation_id, `${c.id}/p1`);
  keepRecords(c.dir, before.participation.participation_id, [replyRecord(c.dir, { id: "r-1", text: "First." }, before.participation, { via: "test" })]);

  const joined = await joinWhenKnown(c.place, { env: c.env("s-1"), fetchImpl: c.fetchImpl, tmux: orpheusTmux });
  assert.deepEqual([joined.state, c.held.length, c.held[0].speaks_as], ["written", 1, ORPHEUS]);
  const after = await seatParticipation(c.place, { env: c.env("s-1"), fetchImpl: c.fetchImpl, tmux: orpheusTmux });
  assert.deepEqual([after.from, after.participation.participation_id, after.participation.wheel_participation_id, after.participation.ceremony_id], ["cache", `${c.id}/p1`, `${ROOT}/p7`, ROOT]);
  keepRecords(c.dir, after.participation.participation_id, [replyRecord(c.dir, { id: "r-2", text: "Second." }, after.participation, { via: "test" })]);
  assert.deepEqual(readExchange(join(c.dir, "p1.jsonl")).map((line) => [line.text, line.participation_id]), [["First.", `${c.id}/p1`], ["Second.", `${c.id}/p1`]]);
  assert.equal(existsSync(join(c.dir, "p7.jsonl")), false);
  assert.match(participationLine(after, c.place), new RegExp(`ceremony ${ROOT} .* participation ${ROOT}/p7 · exchange p1\\.jsonl`));
  assert.equal(await joinWhenKnown(c.place, { env: c.env("s-1"), fetchImpl: c.fetchImpl, tmux: orpheusTmux }), null, "listening again asks nothing");
  // A second seat of the same conversation takes the next number, and a participation of its own.
  await joinWhenKnown(c.place, { env: c.env("s-2"), fetchImpl: c.fetchImpl, tmux: orpheusTmux });
  assert.equal((await seatParticipation(c.place, { env: c.env("s-2"), fetchImpl: c.fetchImpl, tmux: orpheusTmux })).participation.participation_id, `${c.id}/p2`);
});

test("a new conversation keeps its exchange under its participation, as Mia's does", async () => {
  const c = withOrpheus("2601011000");
  await joinWhenKnown(c.place, { env: c.env("s-3"), fetchImpl: c.fetchImpl, tmux: orpheusTmux });
  const found = await seatParticipation(c.place, { env: c.env("s-3"), fetchImpl: c.fetchImpl, tmux: orpheusTmux });
  assert.deepEqual([found.participation.participation_id, found.participation.wheel_participation_id], [`${ROOT}/p7`, undefined]);
  assert.equal(JSON.parse(readFileSync(join(c.dir, "conversation.json"), "utf8")).seats, undefined);
});

test("when Miadi refuses the participation, what is said is still kept in the conversation's folder", async () => {
  const c = withOrpheus("2601011100");
  const refusing = async () => ({ ok: false, status: 503, json: async () => ({ error: "away" }) });
  assert.equal((await joinWhenKnown(c.place, { env: c.env("s-4"), fetchImpl: refusing, tmux: orpheusTmux })).state, "refused");
  const found = await seatParticipation(c.place, { env: c.env("s-4"), fetchImpl: refusing, tmux: orpheusTmux });
  assert.equal(found.participation.participation_id, `${c.id}/p1`);
  assert.match(found.participation.why, /Miadi did not say.*503: away/);
});

test("only the conversation's own seat takes its place when it listens", async () => {
  const c = withOrpheus("2601011200");
  for (const [session, tmux, node] of [["s-5", { session: "t8-helper" }, ORPHEUS], ["s-5", { session: "episode-901-mia-companion" }, ORPHEUS], ["", orpheusTmux, ORPHEUS], ["s-5", orpheusTmux, ""]]) {
    assert.equal(await joinWhenKnown(c.place, { env: c.env(session, node), fetchImpl: c.fetchImpl, tmux }), null);
  }
  assert.equal(c.held.length, 0);
});
