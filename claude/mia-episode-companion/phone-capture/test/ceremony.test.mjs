// The conversation read and recorded per ceremony (jgwill/miadi-orchestration-kit#54, part 3; jgwill/Miadi#1197).
import { test } from "node:test";
import assert from "node:assert/strict";
import { appendFileSync, chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CaptureService, ConcatSegmentJoiner, FileImportDriver, resolveConfig } from "@miadi/capture-service";
import { createApp } from "../server.mjs";
import { openSeat } from "../companion-start.mjs";

const stateDir = mkdtempSync(join(tmpdir(), "mia-ceremony-state-"));
process.env.MIADI_MIA_COMPANION_STATE_DIR = stateDir;
process.env.MIADI_DECISIONS_DIR = join(stateDir, "decisions");
const { createConversation, readCeremony } = await import("../../scripts/companion-place.mjs");
const { rememberParticipation } = await import("../../scripts/companion-exchange.mjs");

const EPISODE = "2026-12-22-episode-904-ceremony-fixture";
const ROOT = "3ebb6644-0000-4000-8000-a75b3831ccb3";
const EARLIER = "11111111-0000-4000-8000-a75b3831ccb3";
const OTHER = "7f0c1a52-0a37-4a5e-9a39-3d8a4a1f2b11";
const EMPTY = "55555555-0000-4000-8000-a75b3831ccb3";
const PART = `${ROOT}/p1`;
const opened = (at, door) => `# Opened\n\n**Opened:** ${at} by Ada through ${door}\n`;

async function bridge() {
  const base = mkdtempSync(join(tmpdir(), "phone-ceremony-"));
  const chronicleRoot = join(base, "chronicle");
  const root = join(chronicleRoot, EPISODE);
  for (const id of [ROOT, EARLIER, OTHER, EMPTY]) mkdirSync(join(root, "ceremonies", id), { recursive: true });
  writeFileSync(join(root, "episode.yaml"), "episode: 904\n");
  const door = "https://factory.example/api/chronicle/episodes/904/circle";
  writeFileSync(join(root, "ceremonies", EARLIER, "notes.md"), opened("2026-12-01T10:00:00.000Z", door));
  writeFileSync(join(root, "ceremonies", ROOT, "notes.md"), opened("2026-12-03T10:00:00.000Z", door));
  writeFileSync(join(root, "ceremonies", OTHER, "notes.md"), opened("2026-12-05T10:00:00.000Z", "https://factory.example/api/ceremonies"));
  const config = resolveConfig({}, {
    port: 8799, host: "127.0.0.1", takesDir: join(base, "takes"), driver: "file-import",
    publicBaseUrl: "http://gaia.invalid", chronicleRoot, mwApiUrl: "http://wheel.invalid", language: "en",
  });
  const service = new CaptureService({
    config, driver: new FileImportDriver(), joiner: new ConcatSegmentJoiner(),
    transcriber: { name: "stub", async transcribe() { return { transcription: "Hello.", translation: "Hello.", model: "stub", language: "en" }; } },
    registryClient: { register: async (record) => ({ success: true, id: record.id ?? "capture:stub" }) },
  });
  const started = [];
  const app = createApp({
    service, chronicleRoot, uploadsDir: join(base, "uploads"), repliesDir: join(base, "replies"), listenerDir: stateDir, recoverEveryMs: 0,
    openCompanion: async ({ folder, takes }) => { started.push({ folder, takes }); return { state: "starting", takes }; },
  });
  const server = createServer(app);
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const url = `http://localhost:${server.address().port}`;
  const json = async (path, init) => { const response = await fetch(url + path, init); return { status: response.status, ...(await response.json()) }; };
  return {
    base, root, started, json, app,
    capture: (take) => JSON.parse(readFileSync(join(root, "captures", take, "capture.json"), "utf8")),
    send: (query, body = "bytes") => json(`/api/takes?episode=${EPISODE}${query}`, { method: "POST", headers: { "content-type": "audio/wav" }, body }),
    reply: (body) => json("/api/replies", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
    thread: (query = "", episode = EPISODE) => json(`/api/thread?episode=${encodeURIComponent(episode)}${query}`),
    close: () => new Promise((done) => { server.close(done); server.closeAllConnections(); }),
  };
}

const old = (b, take, at, extra = {}) => {
  const folder = join(b.root, "captures", take);
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, "capture.json"), JSON.stringify({ schema: "miadi.episode-capture.v1", storedAt: at, ...extra }));
  writeFileSync(join(folder, `transcription_${take}_EN.txt`), `Take ${take}.`);
};
const lines = (b, ...records) => {
  const folder = join(b.root, "ceremonies", ROOT, "companion");
  mkdirSync(folder, { recursive: true });
  appendFileSync(join(folder, "p1.jsonl"), records.map((one) => `${JSON.stringify({ schema: "miadi.companion-exchange.v1", ceremony_id: ROOT, participation_id: PART, id: `${ROOT}/${one.kind}:${one.item_id ?? one.target}`, ...one })}\n`).join(""));
};
const said = (thread) => thread.items.map((one) => one.take && one.kind === "take" ? `take ${one.take}` : `${one.kind} ${one.id}`);

test("the root ceremony is the latest one the episode's circle door opened; another ceremony is not it", async () => {
  const b = await bridge();
  try {
    assert.deepEqual(readCeremony(b.root, ROOT), { id: ROOT, root: true });
    assert.deepEqual(readCeremony(b.root, EARLIER), { id: EARLIER, root: false });
    assert.deepEqual(readCeremony(b.root, OTHER), { id: OTHER, root: false });
    for (const bad of ["99999999-0000-4000-8000-a75b3831ccb3", "../up", "", null]) assert.equal(readCeremony(b.root, bad), null);
  } finally { await b.close(); }
});

test("a take recorded for the root ceremony names it, stays in the episode's captures and wakes the episode's seat", async () => {
  const b = await bridge();
  try {
    const nextSecond = () => new Promise((done) => setTimeout(done, 1100)); // a take is named by its second
    const plain = await b.send("");
    assert.equal(b.capture(plain.take).ceremony, undefined, "a take that names no ceremony is stored as before");
    assert.equal(plain.ceremony, undefined);

    await nextSecond();
    const before = await b.send(`&ceremony=${ROOT}`);
    assert.equal(before.status, 200, JSON.stringify(before));
    assert.deepEqual(b.capture(before.take).ceremony, { id: ROOT }, "no seat holds a participation on this host yet");

    rememberParticipation({ folder: EPISODE }, { participation_id: PART, ceremony_id: ROOT, session_id: "s" });
    await nextSecond();
    const sent = await b.send(`&ceremony=${ROOT}`);
    assert.deepEqual([sent.episode ?? EPISODE, sent.ceremony], [EPISODE, ROOT]);
    assert.deepEqual(b.capture(sent.take).ceremony, { id: ROOT, participation_id: PART });
    // A take kept in the episode's captures names no ceremony in its message (@miadi/companion-message, `room`).
    const message = JSON.parse(readFileSync(join(b.root, "captures", sent.take, "message.json"), "utf8"));
    assert.equal(message.payload.room?.ceremony, undefined);
    assert.deepEqual(b.started.at(-1), { folder: EPISODE, takes: [sent.take] });

    // The phone page reads the whole episode, as before.
    assert.deepEqual(said(await b.thread()), [`take ${plain.take}`, `take ${before.take}`, `take ${sent.take}`]);
  } finally { await b.close(); }
});

test("a recording sent in parts keeps its ceremony, also when gaia recovers it", async () => {
  const b = await bridge();
  try {
    const rec = "rec-ceremony-0001";
    const part = await b.json(`/api/takes/part?rec=${rec}&offset=0&episode=${EPISODE}&ceremony=${ROOT}`, { method: "POST", headers: { "content-type": "audio/mp4" }, body: Buffer.alloc(4096, 1) });
    assert.equal(part.status, 200, JSON.stringify(part));
    const recovered = await b.app.recoverParts({ now: Date.now() + 24 * 3_600_000 });
    const take = (await b.thread()).items.at(-1)?.take;
    assert.ok(take, JSON.stringify(recovered));
    assert.equal(b.capture(take).ceremony.id, ROOT);
  } finally { await b.close(); }
});

test("the root ceremony's thread is what its exchange holds, and what its seat has not read yet", async () => {
  const b = await bridge();
  try {
    old(b, "261202100000", "2026-12-02T10:00:00.000Z"); // before the seat took its place
    old(b, "261204100000", "2026-12-04T10:00:00.000Z");
    old(b, "261204110000", "2026-12-04T11:00:00.000Z");
    old(b, "261206100000", "2026-12-06T10:00:00.000Z"); // the seat has not read it
    old(b, "261206110000", "2026-12-06T11:00:00.000Z", { ceremony: { id: OTHER } });
    const answer = await b.reply({ episode: EPISODE, take: "261204100000", text: "I read it." });
    const outside = await b.reply({ episode: EPISODE, take: "261202100000", text: "Before the ceremony." });
    lines(b,
      { kind: "take", item_id: "261204100000", at: "2026-12-04T10:00:00.000Z", text: "Take one." },
      { kind: "take", item_id: "261204110000", at: "2026-12-04T11:00:00.000Z", text: "Not for this circle." },
      { kind: "reply", item_id: answer.id, at: "2026-12-04T10:01:00.000Z", answers: "261204100000", text: "I read it." },
      { kind: "reply", item_id: "20261204T100200Z-elsewhere", at: "2026-12-04T10:02:00.000Z", answers: "261204100000", also: ["261206100000"], text: "Said from another host." },
      { kind: "retract", target: `${ROOT}/take:261204110000`, at: "2026-12-05T10:00:00.000Z", reason: "asked", asked_by: "Ada" },
    );
    const thread = await b.thread(`&ceremony=${ROOT}`);
    assert.deepEqual([thread.status, thread.episode, thread.ceremony, thread.place], [200, EPISODE, ROOT, EPISODE]);
    assert.deepEqual(new Set(said(thread)), new Set(["take 261204100000", "take 261206100000", `reply ${answer.id}`, "reply 20261204T100200Z-elsewhere"]));
    const elsewhere = thread.items.find((one) => one.id === "20261204T100200Z-elsewhere");
    assert.deepEqual([elsewhere.audio, elsewhere.take, elsewhere.also, elsewhere.text], [null, "261204100000", ["261206100000"], "Said from another host."]);
    assert.match(elsewhere.unvoiced, /another host/);
    assert.equal((await b.thread()).items.length, 6, "the episode's own thread holds everything on this host but the line that was withdrawn");
    assert.ok(!said(await b.thread()).includes("take 261204110000"));
    assert.ok(said(await b.thread()).includes(`reply ${outside.id}`));
  } finally { await b.close(); }
});

test("a take for another ceremony goes to the conversation open there, and none open is said before anything is stored", async () => {
  const b = await bridge();
  try {
    const refused = await b.send(`&ceremony=${EMPTY}`);
    assert.equal(refused.status, 409);
    assert.match(refused.error ?? refused.message, /no conversation with a companion is open in this ceremony/);
    const part = await b.json(`/api/takes/part?rec=rec-ceremony-0002&offset=0&episode=${EPISODE}&ceremony=${EMPTY}`, { method: "POST", headers: { "content-type": "audio/mp4" }, body: "x" });
    assert.equal(part.status, 409);
    assert.equal(existsSync(join(b.root, "captures")), false);
    assert.deepEqual((await b.thread(`&ceremony=${EMPTY}`)).items, []);
    assert.equal((await b.send("&ceremony=99999999-0000-4000-8000-a75b3831ccb3")).status, 404);

    const one = createConversation(b.root, { ceremony: OTHER, people: [{ name: "Grace" }], at: new Date(2026, 11, 22, 10, 0) });
    const sent = await b.send(`&ceremony=${OTHER}`);
    assert.equal(sent.status, 200, JSON.stringify(sent));
    assert.deepEqual(b.started.at(-1), { folder: one.path, takes: [sent.take] }, "that ceremony's seat is woken");
    const capture = JSON.parse(readFileSync(join(b.root, "..", one.path, "captures", sent.take, "capture.json"), "utf8"));
    assert.equal(capture.ceremony.id, OTHER);
    assert.equal(existsSync(join(b.root, "captures")), false);
    const thread = await b.thread(`&ceremony=${OTHER}`);
    assert.deepEqual([said(thread), thread.items[0].episode, thread.place], [[`take ${sent.take}`], one.path, one.path]);

    createConversation(b.root, { ceremony: OTHER, people: [{ name: "Linus" }], at: new Date(2026, 11, 22, 11, 0) });
    const between = await b.send(`&ceremony=${OTHER}`);
    assert.equal(between.status, 409);
    assert.match(between.error ?? between.message, /2 conversations are open/);
  } finally { await b.close(); }
});

test("tide's reason for opening no seat reaches the page as it is", async () => {
  const dir = mkdtempSync(join(tmpdir(), "tide-refuses-"));
  const tide = join(dir, "tide");
  writeFileSync(tide, `#!/bin/sh\necho '{"state":"refused: the episode has no root ceremony","refusal":"Episode 904 has no root ceremony.","commands":[]}'\nexit 4\n`);
  chmodSync(tide, 0o755);
  const answer = await openSeat(join(dir, EPISODE), { tide });
  assert.deepEqual([answer.ok, answer.refused, answer.detail], [false, true, "Episode 904 has no root ceremony."]);
});
