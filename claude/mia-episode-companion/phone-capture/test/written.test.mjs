// A message to a companion without a recording, a sound file made elsewhere, and a recording that holds no sound
// (jgwill/miadi-orchestration-kit#390). The service alone, with invented conversations: Mia's, and one with Orpheus, who
// hears music. The page is in written-page.test.mjs. Skipped where ffmpeg is missing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CaptureService, ConcatSegmentJoiner, FileImportDriver, resolveConfig } from "@miadi/capture-service";
import { createApp, SoundCheckTranscriber } from "../server.mjs";

process.env.MIADI_LAND_FILES = "off";
const EPISODE = "2026-12-28-episode-909-written-fixture";
const CEREMONY = "0a1b2c3d-0000-4000-8000-000000000909", TALK = "2612281400-orpheus";
const ORPHEUS = `${EPISODE}/ceremonies/${CEREMONY}/companion/${TALK}`;
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const skip = (() => { try { execFileSync("ffmpeg", ["-version"], { stdio: "ignore" }); return false; } catch { return "no ffmpeg"; } })();
const sounds = mkdtempSync(join(tmpdir(), "written-sounds-"));
const TONE = "sine=frequency=330:sample_rate=44100:duration=2", NOTHING = "anullsrc=r=44100:cl=mono:d=3";
const sound = (name, source = TONE) => {
  const path = join(sounds, name);
  if (!existsSync(path)) execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-f", "lavfi", "-i", source, "-ac", "1", ...(/webm$/.test(name) ? ["-c:a", "libopus"] : []), path]);
  return readFileSync(path);
};
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");

async function bridge({ hears = () => true, ...options } = {}) {
  const base = mkdtempSync(join(tmpdir(), "phone-written-")), chronicleRoot = join(base, "chronicle"), root = join(chronicleRoot, EPISODE);
  mkdirSync(join(root, "ceremonies", CEREMONY, "companion", TALK), { recursive: true });
  writeFileSync(join(root, "episode.yaml"), "episode: 909\n");
  writeFileSync(join(chronicleRoot, ORPHEUS, "conversation.json"), JSON.stringify({ schema: "miadi.companion-conversation.v1", id: TALK, companion: "orpheus", people: [{ name: "Test Person" }], ceremony: CEREMONY, episode: EPISODE, created_at: "2026-12-28T19:00:00.000Z" }));
  const config = resolveConfig({}, { port: 8799, host: "127.0.0.1", takesDir: join(base, "takes"), driver: "file-import", publicBaseUrl: "http://gaia.invalid", chronicleRoot, mwApiUrl: "http://wheel.invalid", language: "en" });
  const asked = [];
  const words = { name: "stub", async transcribe(path, name) { asked.push(name); if (!hears(name)) throw new Error("Groq is away"); return { transcription: `Words of ${name.replace(/^\d{12}/, "the take")}.`, translation: `Words of ${name.replace(/^\d{12}/, "the take")}.`, model: "stub", language: "en" }; } };
  const parts = { driver: new FileImportDriver(), joiner: new ConcatSegmentJoiner(), transcriber: new SoundCheckTranscriber(words), registryClient: { register: async (record) => ({ success: true, id: record.id ?? "capture:stub" }) } };
  const brought = [], lines = [], eventsFile = join(base, "events.jsonl"), uploadsDir = join(base, "uploads");
  const open = () => createApp({
    service: new CaptureService({ config, ...parts }), chronicleRoot, uploadsDir, repliesDir: join(base, "replies"), listenerDir: join(base, "listeners"),
    defaultEpisode: EPISODE, recoverEveryMs: 0, eventsFile, log: (line) => lines.push(line), openCompanion: async ({ folder, takes }) => { brought.push([folder, ...takes]); return { state: "starting", takes }; }, ...options,
  });
  let app = open();
  const server = createServer((req, res) => app(req, res));
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const url = `http://127.0.0.1:${server.address().port}`;
  const ask = async (path, init) => { const response = await fetch(`${url}/api/${path}`, init); return { status: response.status, ...(await response.json()) }; };
  return {
    base, root, chronicleRoot, uploadsDir, url, ask, asked, brought, lines, eventsFile, restart: () => { app = open(); }, recover: (more) => app.recoverParts(more),
    type: (id, text) => ask(`messages/${id}/text`, { method: "POST", body: JSON.stringify({ text }) }),
    attach: (id, kind, name, body) => ask(`messages/${id}/${kind}?name=${encodeURIComponent(name)}`, { method: "POST", body }),
    write: (rec, message, episode = EPISODE, more = "") => ask(`takes/written?episode=${episode}&rec=${rec}&message=${message}${more}`, { method: "POST" }),
    send: (rec, body, query = "", episode = EPISODE, type = "audio/mp4") => ask(`takes?episode=${episode}&rec=${rec}${query}`, { method: "POST", headers: { "content-type": type }, body }),
    where: (rec) => ask(`takes/part?rec=${rec}&episode=${EPISODE}`),
    captures: (place = EPISODE) => { try { return readdirSync(join(chronicleRoot, place, "captures")).sort(); } catch { return []; } },
    message: (take, place = EPISODE) => JSON.parse(readFileSync(join(chronicleRoot, place, "captures", take, "message.json"), "utf8")),
    thread: async (place = EPISODE) => (await ask(`thread?episode=${place}`)).items,
    events: () => (existsSync(eventsFile) ? readFileSync(eventsFile, "utf8").trim().split("\n").map((line) => JSON.parse(line)) : []),
    close: () => new Promise((done) => { server.close(done); server.closeAllConnections(); }),
  };
}

test("words typed without a recording are a message of their own: kept like a take, once, and the companion is brought", { skip }, async () => {
  const b = await bridge();
  try {
    await b.type("mwritten-01", "Look at the arrow.");
    await b.attach("mwritten-01", "pictures", "arrow.png", PNG);
    const answer = await b.write("rec-written-01", "mwritten-01");
    assert.deepEqual([answer.status, answer.success, answer.written, answer.with, answer.already], [200, true, true, "1 picture", undefined], JSON.stringify(answer));
    assert.match(answer.take, /^\d{12}$/);
    const folder = join(b.root, "captures", answer.take);
    assert.deepEqual(readdirSync(folder).sort(), ["message.json", "pictures"], "no recording and no record of one");
    const message = b.message(answer.take);
    assert.deepEqual([message.schema_version, "voice" in message.payload, message.payload.text, message.payload.purpose], ["0.3.0", false, "Look at the arrow.", "message"]);
    assert.deepEqual(b.events(), [message]);
    assert.deepEqual(b.brought, [[EPISODE, answer.take]], "nobody listens there: its companion is started, as for a take");

    // The page asks where it is before it sends it again, and sent again it is the same one.
    const where = await b.where("rec-written-01");
    assert.deepEqual([where.state, where.take, where.written, where.words.state, where.heard], ["stored", answer.take, true, "here", false]);
    const again = await b.write("rec-written-01", "mwritten-01");
    assert.deepEqual([again.take, again.already], [answer.take, "stored"]);
    assert.deepEqual([b.captures().length, b.events().length], [1, 1]);

    const [item] = await b.thread();
    assert.deepEqual([item.kind, item.written, item.text, item.message, item.at], ["take", true, "Look at the arrow.", { text: "", pictures: [{ file: "1.png", type: "image/png", name: "arrow.png" }] }, message.occurred_at]);
    assert.equal((await fetch(`${b.url}/api/takes/${answer.take}/pictures/1.png?episode=${EPISODE}`)).status, 200);
  } finally { await b.close(); }
});

test("a picture with no words is no message, and nothing is kept of it", { skip }, async () => {
  const b = await bridge();
  try {
    await b.attach("mpicture-01", "pictures", "arrow.png", PNG);
    const answer = await b.write("rec-picture-01", "mpicture-01");
    assert.deepEqual([answer.status, answer.error], [422, "a message without a recording needs words"]);
    assert.deepEqual([(await b.where("rec-picture-01")).state, b.captures()], ["none", []]);
    assert.equal((await b.ask(`takes/written?episode=${EPISODE}&rec=rec-picture-01`, { method: "POST" })).status, 400);
  } finally { await b.close(); }
});

test("a service that stops before a written message is stored stores it once when it is back", { skip }, async () => {
  const b = await bridge();
  try {
    await b.type("mstopped-01", "Before the stop.");
    const record = { rec: "rec-stopped-01", episode: EPISODE, ceremony: "", message: "mstopped-01", written: true, state: "open", bytes: 0, start: "0", from: {}, startedAt: "2026-12-28T19:00:00.000Z", updatedAt: "2026-12-28T19:00:00.000Z", diagnostics: [] };
    const path = join(b.uploadsDir, "rec-rec-stopped-01.json");
    mkdirSync(b.uploadsDir, { recursive: true });
    writeFileSync(path, JSON.stringify(record));
    b.restart();
    const [stored] = await b.recover();
    assert.equal(b.message(stored.take).payload.text, "Before the stop.");
    // It stopped after the message was in its folder and before its record said so: the same one is finished.
    writeFileSync(path, JSON.stringify({ ...record, storing: { tlid: stored.take } }));
    b.restart();
    assert.equal((await b.recover())[0].take, stored.take);
    assert.deepEqual([b.captures(), b.brought], [[stored.take], []], "sent with start=0, it starts nobody");
  } finally { await b.close(); }
});

test("a sound file goes with a message as it was given, with its own words, and is played by ranges", { skip }, async () => {
  const b = await bridge();
  try {
    await b.type("msound-0001", "Transcribe this for me.");
    const mp3 = sound("walk.mp3");
    const got = await b.attach("msound-0001", "sounds", "a walk.mp3", mp3);
    assert.deepEqual([got.sound.type, got.sound.name, Math.round(got.sound.seconds)], ["audio/mpeg", "a walk.mp3", 2]);
    const answer = await b.write("rec-sound-0001", "msound-0001");
    assert.equal(answer.with, "1 sound file", JSON.stringify(answer));
    const [kept] = b.message(answer.take).payload.sounds, folder = join(b.root, "captures", answer.take);
    assert.deepEqual([kept.path, kept.sha256, sha(readFileSync(join(folder, kept.path)))], ["sounds/1.mp3", sha(mp3), sha(mp3)], "the same bytes");
    assert.equal(readFileSync(join(folder, kept.transcript.path), "utf8"), "Words of sound-1.mp3.\n");
    assert.equal((await b.thread())[0].message.sounds[0].words, "Words of sound-1.mp3.");
    const range = await fetch(`${b.url}/api/takes/${answer.take}/sounds/1.mp3?episode=${EPISODE}`, { headers: { range: "bytes=0-9" } });
    assert.deepEqual([range.status, range.headers.get("content-type"), (await range.arrayBuffer()).byteLength], [206, "audio/mpeg", 10]);
    assert.equal((await fetch(`${b.url}/api/takes/${answer.take}/sounds/1_EN.txt?episode=${EPISODE}`)).status, 404);
  } finally { await b.close(); }
});

test("a sound file goes with a recording too, and one whose words are missing says why", { skip }, async () => {
  const b = await bridge({ hears: (name) => !name.startsWith("sound-") });
  try {
    await b.type("msound-0002", "What do you hear in it?");
    await b.attach("msound-0002", "sounds", "bird.ogg", sound("bird.ogg"));
    const answer = await b.send("rec-sound-0002", sound("said.m4a"), "&message=msound-0002");
    assert.equal(answer.with, "1 sound file and typed words", JSON.stringify(answer));
    const { voice, sounds: [bird] } = b.message(answer.take).payload;
    assert.deepEqual([voice.recording, bird.path, bird.transcript, bird.transcript_error], [`${answer.take}.m4a`, "sounds/1.ogg", undefined, "Groq is away"]);
    assert.equal((await b.thread())[0].message.sounds[0].error, "Groq is away");
  } finally { await b.close(); }
});

test("a file that holds no sound is refused at once, attached or sent as a take", { skip }, async () => {
  const b = await bridge();
  try {
    const refused = await b.attach("mrefused-01", "sounds", "nothing.mp3", sound("nothing.mp3", NOTHING));
    assert.deepEqual([refused.status, refused.error], [422, "this file holds 3 seconds without sound"]);
    assert.equal((await b.attach("mrefused-01", "sounds", "words.mp3", "no sound at all")).status, 415);
    const film = join(sounds, "film.mp4");
    execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-f", "lavfi", "-i", "color=s=32x32:d=1", "-pix_fmt", "yuv420p", film]);
    assert.deepEqual([(await b.attach("mrefused-01", "sounds", "film.m4a", readFileSync(film))).error], ["gaia finds no sound it can read in this file"]);
    const take = await b.send("rec-refused-1", sound("nothing.mp3", NOTHING), "&file=nothing.mp3", EPISODE, "audio/mpeg");
    assert.deepEqual([take.status, take.error, b.captures(), (await b.where("rec-refused-1")).state], [422, "this file holds 3 seconds without sound", [], "none"]);
    assert.equal((await b.send("rec-refused-2", "no sound at all", "&file=words.mp3")).status, 415);
  } finally { await b.close(); }
});

test("a sound file sent as if it had just been said is a take, in each format, with its bytes and its name", { skip }, async () => {
  const b = await bridge();
  try {
    for (const [index, name] of ["said.m4a", "walk.mp3", "tone.wav", "bird.ogg", "note.webm"].entries()) {
      const bytes = sound(name), extension = name.split(".")[1];
      const answer = await b.send(`rec-file-000${index}`, bytes, `&file=${encodeURIComponent(`folder/My ${name}`)}`, EPISODE, "application/octet-stream");
      assert.equal(answer.success, true, `${name}: ${JSON.stringify(answer)}`);
      const folder = join(b.root, "captures", answer.take);
      assert.equal(sha(readFileSync(join(folder, `${answer.take}.${extension}`))), sha(bytes), `${name}: the same bytes`);
      assert.deepEqual(b.message(answer.take).payload.voice.file, { name: `My ${name}` });
      assert.equal(readFileSync(join(folder, `transcription_${answer.take}_EN.txt`), "utf8").trim(), `Words of the take.${extension}.`);
      assert.equal((await fetch(`${b.url}/api/captures/audio/${answer.take}.${extension}`)).status, 200);
    }
    const items = await b.thread();
    assert.equal(items.length, 5);
    assert.ok(items.every((item) => /^My /.test(item.file) && !item.written));
    // Held whole and not stored yet, when the service stops: gaia keeps it as it was given, without making it anew.
    const mp3 = sound("walk.mp3");
    writeFileSync(join(b.uploadsDir, "rec-rec-file-stop.part"), mp3);
    writeFileSync(join(b.uploadsDir, "rec-rec-file-stop.json"), JSON.stringify({ rec: "rec-file-stop", episode: EPISODE, type: "audio/mpeg", extension: "mp3", file: "walk.mp3", state: "open", whole: true, bytes: mp3.length, startedAt: new Date().toISOString(), updatedAt: new Date().toISOString(), diagnostics: [] }));
    b.restart();
    const [stored] = await b.recover();
    assert.equal(sha(readFileSync(join(b.root, "captures", stored.take, `${stored.take}.mp3`))), sha(mp3));
  } finally { await b.close(); }
});

test("a recording without sound is held while the page asks, and the typed words stay with the person", { skip }, async () => {
  const b = await bridge();
  try {
    await b.type("mquiet-0001", "What I typed.");
    const silent = sound("silent.m4a", NOTHING);
    const held = await b.send("rec-quiet-001", silent, "&quiet=ask&message=mquiet-0001");
    assert.deepEqual([held.success, held.held, held.quiet, held.take], [true, true, { seconds: 3, asked: true }, undefined], JSON.stringify(held));
    assert.deepEqual([b.captures(), b.brought, await b.recover()], [[], [], []], "it is no take, and wakes nobody while the page asks");
    assert.deepEqual((await b.where("rec-quiet-001")).quiet, { seconds: 3, asked: true });

    // Put aside: no take, and its sound is still on gaia.
    const aside = await b.ask(`takes/quiet?episode=${EPISODE}&rec=rec-quiet-001&do=aside`, { method: "POST" });
    assert.deepEqual([aside.aside, (await b.where("rec-quiet-001")).state], [true, "aside"]);
    assert.deepEqual(await b.recover({ now: Date.now() + 3600_000 }), []);
    assert.equal(sha(readFileSync(join(b.uploadsDir, "rec-rec-quiet-001.part"))), sha(silent));
    assert.equal((await b.send("rec-quiet-001", silent, "&quiet=ask")).aside, true, "sent again after a lost answer, it stays aside");
    // And the words go without it.
    assert.equal(b.message((await b.write("rec-quiet-w01", "mquiet-0001")).take).payload.text, "What I typed.");

    // Nobody answered: it becomes a take, which says it holds no sound, without the words the person typed.
    await b.type("mquiet-0002", "Not sent by itself.");
    await b.send("rec-quiet-002", silent, "&quiet=ask&message=mquiet-0002");
    const [stored] = await b.recover({ now: Date.now() + 4 * 60_000 });
    assert.match(stored.english, /^\(3 seconds without sound/);
    assert.deepEqual([b.message(stored.take).payload.text, b.brought.length], ["", 2]);
    assert.deepEqual((await b.where("rec-quiet-002")).quiet, { seconds: 3, asked: false });

    // A page from before the question sends no quiet=ask, and a recording with sound is never held.
    assert.match((await b.send("rec-quiet-old", silent)).english, /^\(3 seconds without sound/);
    assert.ok((await b.send("rec-quiet-aud", sound("said.m4a"), "&quiet=ask")).take);
  } finally { await b.close(); }
});

test("the sound of a silent recording goes to Orpheus when the person says so, with what they typed", { skip }, async () => {
  const b = await bridge();
  try {
    await b.type("morpheus-01", "It is very soft.");
    const held = await b.send("rec-soft-0001", sound("silent.m4a", NOTHING), "&quiet=ask&message=morpheus-01", ORPHEUS);
    assert.deepEqual(held.quiet, { seconds: 3, asked: true, sound: true }, "he listens to the sound, so it can go as it is");
    const answer = await b.ask(`takes/quiet?episode=${ORPHEUS}&rec=rec-soft-0001&do=send&message=morpheus-01`, { method: "POST" });
    assert.match(answer.take, /^\d{12}$/, JSON.stringify(answer));
    const { payload } = b.message(answer.take, ORPHEUS);
    assert.deepEqual([payload.text, payload.companion.id, payload.voice.recording], ["It is very soft.", "orpheus", `${answer.take}.m4a`]);
    assert.ok(existsSync(join(b.chronicleRoot, ORPHEUS, "captures", answer.take, `${answer.take}.m4a`)));
    assert.equal((await b.ask(`takes/quiet?episode=${ORPHEUS}&rec=rec-soft-0001&do=aside`, { method: "POST" })).take, answer.take, "answered twice, it stays the take it is");
  } finally { await b.close(); }
});

test("Orpheus gets a written message and a sound file in his own conversation", { skip }, async () => {
  const b = await bridge();
  try {
    await b.type("morpheus-02", "Is this in tune?");
    await b.attach("morpheus-02", "sounds", "take five.wav", sound("tone.wav"));
    const answer = await b.write("rec-orpheus-01", "morpheus-02", ORPHEUS);
    const { payload } = b.message(answer.take, ORPHEUS);
    assert.deepEqual([payload.companion, payload.room, payload.sounds[0].path], [{ id: "orpheus", conversation: TALK }, { kind: "episode", episode: EPISODE, ceremony: CEREMONY }, "sounds/1.wav"]);
    assert.deepEqual([b.captures(), b.brought], [[], [[ORPHEUS, answer.take]]]);
    assert.equal((await b.thread(ORPHEUS))[0].text, "Is this in tune?");
  } finally { await b.close(); }
});

test("what went wrong leaves a line on gaia though no part of the recording came, and once", { skip }, async () => {
  const b = await bridge();
  try {
    const note = { rec: "rec-lost-0001", id: "note-0123456789", kind: "microphone-refused", name: "NotAllowedError" };
    const tell = () => b.ask("takes/diagnostic", { method: "POST", body: JSON.stringify(note) });
    assert.deepEqual([(await tell()).state, (await tell()).state], ["none", "none"]);
    const lines = readFileSync(join(b.uploadsDir, "diagnostics.jsonl"), "utf8").trim().split("\n").map((line) => JSON.parse(line));
    assert.deepEqual([lines.length, lines[0].rec, JSON.parse(lines[0].note).kind], [1, "rec-lost-0001", "microphone-refused"]);
    assert.equal(b.lines.filter((line) => line.includes("microphone-refused")).length, 1);
  } finally { await b.close(); }
});
