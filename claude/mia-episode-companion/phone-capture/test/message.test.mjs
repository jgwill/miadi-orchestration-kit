// Pictures and typed words that go with a recording (Episode 587, take 261216055129). The first tests
// run the service alone. The last ones run the real page against the real service in WebKit, and are
// skipped without Playwright (PHONE_CAPTURE_PLAYWRIGHT, as in scrolled-stop.test.mjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { CaptureService, ConcatSegmentJoiner, FileImportDriver, resolveConfig } from "@miadi/capture-service";
import { createApp } from "../server.mjs";
import { commitLine, formatWake, scanWorktree } from "../../scripts/mia-listen.mjs";
import { readTake } from "../../scripts/jev-check.mjs";

process.env.MIADI_LAND_FILES = "off"; // the host's own command commits nothing of a fixture, and a wake prints its commit line
const EPISODE = "2026-12-16-episode-902-message-fixture";
const ID = "mfixture-0123456789";
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
// The smallest valid recording the service takes: 0.2 s of silence.
const WAV = (() => {
  const data = Buffer.alloc(3200);
  const head = Buffer.alloc(44);
  for (let at = 0; at < data.length; at += 2) data.writeInt16LE(Math.round(8000 * Math.sin(at / 4)), at); // a tone: without sound, the page asks first
  head.write("RIFF", 0); head.writeUInt32LE(36 + data.length, 4); head.write("WAVEfmt ", 8);
  head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22); head.writeUInt32LE(8000, 24);
  head.writeUInt32LE(16000, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34); head.write("data", 36); head.writeUInt32LE(data.length, 40);
  return Buffer.concat([head, data]);
})();

async function bridge({ hears = () => true } = {}) {
  const base = mkdtempSync(join(tmpdir(), "phone-message-"));
  const chronicleRoot = join(base, "chronicle");
  mkdirSync(join(chronicleRoot, EPISODE), { recursive: true });
  writeFileSync(join(chronicleRoot, EPISODE, "episode.yaml"), "episode: 902\n");
  const config = resolveConfig({}, {
    port: 8799, host: "127.0.0.1", takesDir: join(base, "takes"), driver: "file-import",
    publicBaseUrl: "http://gaia.invalid", chronicleRoot, mwApiUrl: "http://wheel.invalid", language: "en",
  });
  const service = new CaptureService({
    config, driver: new FileImportDriver(), joiner: new ConcatSegmentJoiner(),
    transcriber: { name: "stub", async transcribe() { if (!hears()) throw new Error("Groq is away"); return { transcription: "Look at this.", translation: "Look at this.", model: "stub", language: "en" }; } },
    registryClient: { register: async (record) => ({ success: true, id: record.id ?? "capture:stub" }) },
  });
  const eventsFile = join(base, "events", "events.jsonl");
  const app = createApp({
    service, chronicleRoot, uploadsDir: join(base, "uploads"), repliesDir: join(base, "replies"), listenerDir: join(base, "listeners"),
    defaultEpisode: EPISODE, recoverEveryMs: 0, eventsFile, openCompanion: async ({ takes }) => ({ state: "starting", takes }),
  });
  const seen = [];
  let down = false;
  const server = createServer((req, res) => {
    seen.push(`${req.method} ${req.url}`);
    if (down && /^\/api\/(messages|takes)/.test(req.url)) { req.socket.destroy(); return; }
    app(req, res);
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const root = join(chronicleRoot, EPISODE);
  return {
    base, root, eventsFile, seen, recover: (options) => app.recoverParts(options), retry: (options) => app.retryTranscripts(options), setDown: (value) => { down = value; },
    url: `http://localhost:${server.address().port}`,
    events: () => (existsSync(eventsFile) ? readFileSync(eventsFile, "utf8").trim().split("\n").map((line) => JSON.parse(line)) : []),
    takes: () => (existsSync(join(root, "captures")) ? readdirSync(join(root, "captures")).sort() : []),
    close: () => new Promise((done) => { server.close(done); server.closeAllConnections(); }),
  };
}

test("a recording sent with words and a picture is one message: in the take, in the event, in the conversation and in the wake", async () => {
  const b = await bridge();
  try {
    await fetch(`${b.url}/api/messages/${ID}/text`, { method: "POST", body: JSON.stringify({ text: "The arrow on the left." }) });
    const added = await (await fetch(`${b.url}/api/messages/${ID}/pictures?name=shot.png`, { method: "POST", headers: { "content-type": "image/png" }, body: PNG })).json();
    assert.equal(added.success, true);
    const answer = await (await fetch(`${b.url}/api/takes?episode=${EPISODE}&message=${ID}`, { method: "POST", headers: { "content-type": "audio/wav" }, body: WAV })).json();
    assert.equal(answer.success, true, JSON.stringify(answer));
    assert.equal(answer.with, "1 picture and typed words");

    const folder = join(b.root, "captures", answer.take);
    assert.deepEqual(readFileSync(join(folder, "pictures", "1.png")), PNG);
    const mode = (file) => statSync(join(folder, file)).mode & 0o777;
    assert.equal(mode("pictures/1.png"), mode("message.json"), "whoever reads the take reads its picture");
    const [event] = b.events();
    assert.deepEqual(event, JSON.parse(readFileSync(join(folder, "message.json"), "utf8")));
    assert.deepEqual([event.event_type, event.payload.text, event.payload.voice.recording, event.payload.pictures.length], ["companion.message.sent", "The arrow on the left.", `${answer.take}.wav`, 1]);

    const thread = await (await fetch(`${b.url}/api/thread?episode=${EPISODE}`)).json();
    assert.deepEqual(thread.items[0].message, { text: "The arrow on the left.", pictures: [{ file: "1.png", type: "image/png", name: "shot.png" }] });
    const picture = await fetch(`${b.url}/api/takes/${answer.take}/pictures/1.png?episode=${EPISODE}`);
    assert.deepEqual([picture.status, picture.headers.get("content-type")], [200, "image/png"]);
    assert.equal((await fetch(`${b.url}/api/takes/${answer.take}/pictures/message.json?episode=${EPISODE}`)).status, 404);

    execFileSync("git", ["init", "-q", b.root]);
    const take = scanWorktree(b.root, EPISODE).find((found) => found.takeId === answer.take);
    assert.equal(take.ok, true, take.blocker);
    const episode = { root: b.root, folder: EPISODE, number: 902, git: { upstream: "origin/main" } };
    const wake = formatWake(episode, [take]);
    assert.match(wake, /Typed with the recording, exact contents:\nThe arrow on the left\./);
    assert.ok(wake.includes(join(folder, "pictures", "1.png")));
    assert.match(commitLine(episode, take), new RegExp(`captures/${answer.take}/message\\.json .*captures/${answer.take}/pictures/1\\.png`));
    assert.match(readTake(b.root, answer.take), /Look at this\.\n\n\[typed with the recording\]\nThe arrow on the left\.\n\n\[1 picture attached/);
  } finally { await b.close(); }
});

test("the message names the take's words, and it does once they arrive when the transcription failed", async () => {
  let up = true;
  const b = await bridge({ hears: () => up });
  try {
    const send = async (query = "") => (await (await fetch(`${b.url}/api/takes?episode=${EPISODE}${query}`, { method: "POST", headers: { "content-type": "audio/wav" }, body: WAV })).json()).take;
    const stored = (take) => JSON.parse(readFileSync(join(b.root, "captures", take, "message.json"), "utf8"));
    const words = (take) => {
      const path = `transcription_${take}_EN.txt`;
      return { path, language: "en", sha256: createHash("sha256").update(readFileSync(join(b.root, "captures", take, path))).digest("hex") };
    };
    const heard = await send();
    assert.equal(stored(heard).schema_version, "0.3.0");
    assert.deepEqual(stored(heard).payload.room, { kind: "episode", episode: EPISODE });
    assert.equal(stored(heard).payload.purpose, "message");
    assert.deepEqual(stored(heard).payload.voice.transcript, words(heard));
    assert.deepEqual(b.events()[0], stored(heard), "the event carries it too");

    await new Promise((done) => setTimeout(done, 1100)); // a take is named by its second
    up = false;
    const late = await send("&purpose=labelling");
    assert.deepEqual([stored(late).payload.voice, stored(late).payload.purpose], [{ recording: `${late}.wav` }, "material"]);
    up = true;
    await b.retry({ now: Date.now() + 61_000 });
    assert.deepEqual(stored(late).payload.voice.transcript, words(late));
  } finally { await b.close(); }
});

test("a recording alone stays what it was: no words, no pictures folder, one event", async () => {
  const b = await bridge();
  try {
    const answer = await (await fetch(`${b.url}/api/takes?episode=${EPISODE}`, { method: "POST", headers: { "content-type": "audio/wav" }, body: WAV })).json();
    assert.equal(answer.with, undefined);
    assert.equal(existsSync(join(b.root, "captures", answer.take, "pictures")), false);
    const thread = await (await fetch(`${b.url}/api/thread?episode=${EPISODE}`)).json();
    assert.equal(thread.items[0].message, undefined);
    assert.deepEqual(b.events().map((event) => event.payload.pictures), [[]]);
  } finally { await b.close(); }
});

test("a recording the phone never finished carries its words; paused, it is not taken for lost", async () => {
  const b = await bridge();
  try {
    await fetch(`${b.url}/api/messages/${ID}/text`, { method: "POST", body: JSON.stringify({ text: "Before it stopped." }) });
    const part = (query, body) => fetch(`${b.url}/api/takes/part?episode=${EPISODE}&rec=rec-fixture-1&message=${ID}&${query}`, { method: "POST", headers: { "content-type": "audio/wav" }, body });
    await part("offset=0", WAV);
    assert.equal((await (await part(`offset=${WAV.length}&paused=1`, Buffer.alloc(0))).json()).bytes, WAV.length);
    const later = (minutes) => b.recover({ now: Date.now() + minutes * 60_000 });
    assert.equal((await later(10)).length, 0, "ten minutes paused");
    await part(`offset=${WAV.length}`, Buffer.alloc(0));
    const [stored] = await later(10);
    assert.equal(stored.with, "typed words");
    const held = await (await fetch(`${b.url}/api/takes/part?rec=rec-fixture-1`)).json();
    assert.deepEqual([held.state, held.message], ["recovered", ID]);
  } finally { await b.close(); }
});

function playwright() {
  for (const from of [process.env.PHONE_CAPTURE_PLAYWRIGHT, fileURLToPath(new URL("..", import.meta.url))].filter(Boolean)) {
    try { return createRequire(join(from, "package.json"))("@playwright/test"); } catch { /* next */ }
  }
  return null;
}
const pw = playwright();
const skip = pw ? false : "no Playwright: set PHONE_CAPTURE_PLAYWRIGHT";

// The page with a recorder that gives a real WAV, slice by slice, and can pause.
async function open(b, act) {
  const browser = await pw.webkit.launch();
  try {
    const context = await browser.newContext({ ...pw.devices["iPhone 13"] });
    await context.addInitScript((wav) => {
      const bytes = Uint8Array.from(atob(wav), (c) => c.charCodeAt(0));
      const mic = async () => ({ getTracks: () => [{ stop() {} }], getAudioTracks: () => [] });
      Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia: mic }, configurable: true });
      window.MediaRecorder = class {
        static isTypeSupported() { return true; }
        constructor() { this.mimeType = "audio/wav"; this.state = "inactive"; this.at = 0; }
        give(size) { const piece = bytes.slice(this.at, this.at + size); this.at += size; if (piece.length) this.ondataavailable?.({ data: new Blob([piece], { type: "audio/wav" }) }); }
        start() { this.state = "recording"; this.timer = setInterval(() => { if (this.state === "recording") this.give(400); }, 100); }
        pause() { this.state = "paused"; }
        resume() { this.state = "recording"; }
        stop() { clearInterval(this.timer); this.give(bytes.length); this.state = "inactive"; setTimeout(() => this.onstop?.(), 10); }
      };
    }, WAV.toString("base64"));
    const page = await context.newPage();
    const errors = [];
    // WebKit reports a request the reload cut off as an access control error.
    page.on("pageerror", (error) => { if (!/due to access control checks/.test(error.message)) errors.push(error.message); });
    await page.goto(`${b.url}/?episode=${EPISODE}&play=0`);
    await page.waitForFunction(() => document.getElementById("record").textContent === "Record" && !document.getElementById("record").disabled);
    await act(page, context);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
}
const files = [{ name: "one.png", mimeType: "image/png", buffer: PNG }, { name: "two.png", mimeType: "image/png", buffer: Buffer.concat([PNG, Buffer.from([0])]) }];

test("on the phone: record, add words and two pictures, pause, resume, Stop & send", { skip }, async () => {
  const b = await bridge();
  try {
    await open(b, async (page) => {
      const pause = page.locator("#pause");
      assert.equal(await pause.isVisible(), false, "no pause before a recording");
      await page.locator("#record").tap();
      await page.waitForFunction(() => document.getElementById("record").textContent === "Stop & send");
      await page.getByRole("button", { name: /^Add words, pictures/ }).tap();
      // The box is as tall as its words: in take 261216063338 the first of four lines was cut off.
      const words = page.getByLabel("Words that go with your recording");
      const hidden = () => words.evaluate((box) => box.scrollHeight - box.clientHeight);
      await words.fill("A line long enough to take the whole width of the phone, and then some. ".repeat(3) + "\nt8-connector-steer");
      assert.ok((await hidden()) <= 0, `${await hidden()} px of the words cannot be seen`);
      const tall = await words.evaluate((box) => box.offsetHeight);
      await words.fill("Here is the arrow.");
      assert.ok((await words.evaluate((box) => box.offsetHeight)) < tall, "the box comes back to its size");
      await page.locator("companion-extras input.pictured").setInputFiles(files);
      assert.equal(await page.locator("companion-extras .thumb img").count(), 2);
      assert.equal(await page.locator("companion-extras .plus span").textContent(), "3 added");
      if (process.env.MESSAGE_SHOTS) await page.screenshot({ path: join(process.env.MESSAGE_SHOTS, "recording.png") });
      await pause.tap();
      assert.equal((await pause.innerText()).trim(), "Resume");
      const clock = await page.locator("#timer").innerText();
      await page.waitForTimeout(2100);
      assert.equal(await page.locator("#timer").innerText(), clock, "the clock stands while paused");
      if (process.env.MESSAGE_SHOTS) await page.screenshot({ path: join(process.env.MESSAGE_SHOTS, "paused.png") });
      await pause.tap();
      assert.equal((await pause.innerText()).trim(), "Pause");
      assert.equal(await page.locator("#record").innerText(), "Stop & send");
      await page.locator("#record").tap();
      await page.waitForFunction(() => /is in the episode/.test(document.getElementById("resultHead").textContent));
      assert.match(await page.locator("#resultHead").innerText(), /is in the episode, with 2 pictures and typed words\./);
      await page.locator(".entry.take .pictures img").nth(1).waitFor();
      assert.match(await page.locator(".entry.take .typed").innerText(), /Here is the arrow\./);
      assert.equal(await page.locator("companion-extras .plus span").textContent(), "Add", "the next recording starts empty");
      assert.equal(await pause.isVisible(), false);
      await page.waitForTimeout(300);
      if (process.env.MESSAGE_SHOTS) await page.screenshot({ path: join(process.env.MESSAGE_SHOTS, "sent.png") });
    });
    const [event] = b.events();
    assert.deepEqual([event.payload.text, event.payload.pictures.map((p) => p.name)], ["Here is the arrow.", ["one.png", "two.png"]]);
  } finally { await b.close(); }
});

test("a page that reloads while recording, with gaia unreachable, still sends the words and the pictures", { skip }, async () => {
  const b = await bridge();
  try {
    await open(b, async (page) => {
      b.setDown(true);
      await page.locator("#record").tap();
      await page.waitForFunction(() => document.getElementById("record").textContent === "Stop & send");
      await page.getByRole("button", { name: /^Add words, pictures/ }).tap();
      await page.getByLabel("Words that go with your recording").fill("Kept on the phone.");
      await page.locator("companion-extras input.pictured").setInputFiles(files.slice(0, 1));
      await page.getByText("Kept on this device. It goes with your recording.").waitFor();
      await page.waitForTimeout(500);
      b.setDown(false);
      await page.reload();
      await page.waitForFunction(() => /is in the episode/.test(document.getElementById("resultHead").textContent), null, { timeout: 15000 });
      assert.match(await page.locator("#resultHead").innerText(), /with 1 picture and typed words\./);
      assert.equal(await page.locator("companion-extras .plus span").textContent(), "Add");
    });
    assert.deepEqual([b.takes().length, b.events()[0].payload.text], [1, "Kept on the phone."]);
  } finally { await b.close(); }
});

test("Stop & send with gaia unreachable: the recording and its pictures go together once gaia answers", { skip }, async () => {
  const b = await bridge();
  try {
    await open(b, async (page) => {
      await page.getByRole("button", { name: /^Write, or add pictures/ }).tap();
      await page.getByLabel("Words that go with your recording").fill("Written before recording.");
      await page.waitForTimeout(1000);
      b.setDown(true);
      await page.locator("companion-extras input.pictured").setInputFiles(files.slice(0, 1));
      await page.locator("#record").tap();
      await page.waitForFunction(() => document.getElementById("record").textContent === "Stop & send");
      await page.locator("#record").tap();
      await page.waitForFunction(() => /Safe on this phone, whole\./.test(document.getElementById("safe").textContent));
      assert.deepEqual(b.takes(), []);
      b.setDown(false);
      await page.waitForFunction(() => /is in the episode/.test(document.getElementById("resultHead").textContent));
    });
    const [event] = b.events();
    assert.deepEqual([b.takes().length, event.payload.text, event.payload.pictures.length], [1, "Written before recording.", 1]);
  } finally { await b.close(); }
});
