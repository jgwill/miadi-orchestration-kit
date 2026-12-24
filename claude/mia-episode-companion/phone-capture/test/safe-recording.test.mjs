// A person always knows whether their recording is safe (jgwill/miadi-orchestration-kit#308). On 2026-12-24 gaia lost
// its internet for ten minutes. A recording it held whole was still said to be unsent, because the answer was lost;
// another stayed on the phone alone for four minutes, and nothing said it was not at risk.
//
// The real page runs in WebKit against the real service, through a proxy that drops the connection. Ten minutes go by
// on the page's own clock. Words, names and sounds are invented. The browser tests need Playwright, found from
// PHONE_CAPTURE_PLAYWRIGHT as in scrolled-stop.test.mjs, and are skipped without it.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer, request as ask } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { CaptureService, ConcatSegmentJoiner, FileImportDriver, resolveConfig } from "@miadi/capture-service";
import { createApp } from "../server.mjs";
import { createConversation, placeKey } from "../../scripts/companion-place.mjs";

process.env.MIADI_DECISIONS_DIR = mkdtempSync(join(tmpdir(), "safe-decisions-"));
process.env.MIADI_MIA_DECIDE = "0";
process.env.MIADI_KEEP_POSTED = "off";
process.env.MIADI_ETC = "/nonexistent";
delete process.env.MIADI_ORPHEUS_PERSON;

function playwright() {
  for (const from of [process.env.PHONE_CAPTURE_PLAYWRIGHT, fileURLToPath(new URL("..", import.meta.url))].filter(Boolean)) {
    try { return createRequire(join(from, "package.json"))("@playwright/test"); } catch { /* next */ }
  }
  return null;
}
const pw = playwright();
const skip = pw ? false : "no Playwright: set PHONE_CAPTURE_PLAYWRIGHT";
const SHOTS = process.env.SAFE_SHOTS || "";

const EPISODE = "2026-12-24-episode-906-a-lamp-in-the-window";
const CEREMONY = "44444444-830b-4716-881f-000000000906";
const pause = (ms) => new Promise((done) => setTimeout(done, ms));

// gaia: the service on an invented chronicle, and the service outside it that writes the words.
async function gaia({ transcriptRetryMs } = {}) {
  const base = mkdtempSync(join(tmpdir(), "safe-recording-"));
  const chronicleRoot = join(base, "chronicle"), root = join(chronicleRoot, EPISODE), listenerDir = join(base, "listeners");
  mkdirSync(join(root, "ceremonies", CEREMONY), { recursive: true });
  mkdirSync(listenerDir);
  writeFileSync(join(root, "episode.yaml"), "episode: 906\n");
  writeFileSync(join(root, "ceremonies", CEREMONY, "notes.md"), `# Ceremony ${CEREMONY}\n\n**Opened:** 2026-12-24T10:00:00.000Z by Ada through miadi:/api/circles/x/ceremonies\n**Circle:** The lamp keepers (<miadi-circle:circle:1798000000000:lamp06>)\n\n## Intention\n\n- Who lights the lamp.\n`);
  const orpheus = createConversation(root, { ceremony: CEREMONY, companion: "orpheus", people: [{ name: "Ada" }], at: new Date(2026, 11, 24, 13, 35) }).path;
  const words = { reachable: true, refusal: "", asked: 0, looks: 0, wait: null };
  const service = new CaptureService({
    config: resolveConfig({}, { port: 8799, host: "127.0.0.1", takesDir: join(base, "takes"), driver: "file-import", publicBaseUrl: "http://gaia.invalid", chronicleRoot, mwApiUrl: "http://wheel.invalid", language: "en" }),
    driver: new FileImportDriver(), joiner: new ConcatSegmentJoiner(),
    transcriber: {
      name: "stub",
      async transcribe() {
        words.asked += 1;
        await words.wait;
        if (words.refusal) throw new Error(words.refusal);
        if (!words.reachable) throw new TypeError("fetch failed");
        return { transcription: "The lamp is lit.", translation: "The lamp is lit.", model: "stub", language: "en" };
      },
    },
    registryClient: { register: async (record) => ({ ok: true, id: record.id ?? "capture:stub" }) },
  });
  const logged = [];
  const app = createApp({
    service, chronicleRoot, uploadsDir: join(base, "uploads"), repliesDir: join(base, "replies"), listenerDir, recoverEveryMs: 0, defaultEpisode: EPISODE,
    askMiadi: async () => null, openCompanion: async ({ takes }) => ({ state: "starting", takes }), log: (line) => logged.push(line),
    wordsServiceAnswers: async () => { words.looks += 1; return words.reachable; }, ...(transcriptRetryMs ? { transcriptRetryMs } : {}),
  });
  const server = createServer(app);
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const url = `http://127.0.0.1:${server.address().port}`;
  const beat = (place) => writeFileSync(join(listenerDir, `${placeKey(place)}.listening.json`), JSON.stringify({ state: "listening", pid: process.pid, at: new Date().toISOString(), takes: [] }));
  for (const place of [EPISODE, orpheus]) beat(place);
  const takesOf = (place = EPISODE) => { try { return readdirSync(join(chronicleRoot, place, "captures")).filter((name) => /^\d{12}$/.test(name)); } catch { return []; } };
  return {
    base, root, url, app, words, logged, orpheus, takesOf, beat, port: server.address().port,
    captures: (place) => join(chronicleRoot, place, "captures"),
    audio: (place, take) => readFileSync(join(base, "takes", JSON.parse(readFileSync(join(chronicleRoot, place, "captures", take, "capture.json"), "utf8")).audio.filename), "utf8"),
    hears: (place, take) => writeFileSync(join(listenerDir, `${placeKey(place)}.json`), JSON.stringify({ version: 1, baseline: [], delivered: [`${take}:abc`] })),
    close: () => { server.close(); server.closeAllConnections(); },
  };
}

// The way between the phone and gaia. `cut()`: every request in flight is lost and no other arrives. `loseAnswerTo(path)`:
// gaia receives the next request to that path whole and does its work, and the connection is cut when it answers.
async function way(port) {
  const sockets = new Set(), sent = [];
  let gone = false, losing = "", open = 0;
  const cut = () => { gone = true; for (const socket of sockets) socket.destroy(); };
  const server = createServer((req, res) => {
    const path = req.url.split("?")[0];
    sent.push({ method: req.method, path, url: req.url });
    open += 1;
    res.on("close", () => { open -= 1; });
    const lose = losing && req.method === "POST" && path === losing;
    const through = ask({ host: "127.0.0.1", port, path: req.url, method: req.method, headers: req.headers }, (answer) => {
      if (lose) { losing = ""; answer.resume(); cut(); return; }
      if (gone) { answer.resume(); return; }
      res.writeHead(answer.statusCode, answer.headers);
      answer.pipe(res);
    });
    through.on("error", () => res.destroy());
    req.pipe(through);
  });
  server.on("connection", (socket) => {
    if (gone) { socket.destroy(); return; }
    sockets.add(socket);
    socket.on("error", () => {});
    socket.on("close", () => sockets.delete(socket));
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  return {
    url: `http://localhost:${server.address().port}`, sent, cut,
    back: () => { gone = false; },
    loseAnswerTo: (path) => { losing = path; },
    // What the page asked is answered in real time, however busy this host is, and its own time waits for it.
    settled: async () => { for (let waited = 0; open && waited < 5000; waited += 10) await pause(10); },
    whole: () => sent.filter((one) => one.method === "POST" && one.path === "/api/takes").length,
    close: () => { server.close(); server.closeAllConnections(); },
  };
}

let browser = null;
before(async () => { if (pw) browser = await pw.webkit.launch(); });
after(async () => { await browser?.close(); });

// A phone. Its recorder gives one slice of sound a second, on the page's clock, and its storage is WebKit's own.
async function phone(road, { place = EPISODE, storage = true, context: given = null } = {}) {
  const context = given ?? await browser.newContext({ ...pw.devices["iPhone 13"] });
  if (!given) {
    await context.addInitScript((storage) => {
      if (!storage) Object.defineProperty(window, "indexedDB", { value: undefined });
      const mic = async () => ({ getTracks: () => [{ stop() {} }], getAudioTracks: () => [] });
      if (window.MediaDevices) MediaDevices.prototype.getUserMedia = mic;
      window.MediaRecorder = class {
        static isTypeSupported() { return true; }
        constructor() { this.mimeType = "audio/mp4"; this.state = "inactive"; this.slice = 0; }
        start() {
          this.state = "recording";
          this.timer = setInterval(() => { this.slice += 1; this.ondataavailable?.({ data: new Blob([`${this.slice};`.padEnd(1500, ".")], { type: "audio/mp4" }) }); }, 1000);
        }
        stop() { clearInterval(this.timer); this.state = "inactive"; setTimeout(() => this.onstop?.(), 10); }
      };
    }, storage);
  }
  const page = await context.newPage();
  await page.clock.install();
  await page.goto(`${road.url}/?episode=${encodeURIComponent(place)}`);
  // The page's time goes by in steps, and between two of them what it asked comes back.
  const go = async (seconds, step = 1) => { for (let gone = 0; gone < seconds; gone += step) { await page.clock.runFor(step * 1000); await pause(15); await road.settled(); } };
  const until = async (what, seconds = 30, arg) => {
    for (let gone = 0; gone <= seconds; gone += 1) {
      if (await page.evaluate(what, arg)) return gone;
      await go(1);
    }
    throw new Error(`not within ${seconds} s of the page's time: ${what}\nthe page says: ${await said()}`);
  };
  const said = () => page.evaluate(() => [...document.querySelectorAll("#says > [data-now], #safe, #resultHead")].filter((one) => one.getClientRects().length).map((one) => one.innerText.trim()).filter(Boolean).join("\n"));
  const button = () => page.textContent("#record");
  await until(() => document.getElementById("record").textContent === "Record" && !document.getElementById("record").disabled);
  return {
    page, context, go, until, said, button,
    shot: async (name) => { if (SHOTS) await page.screenshot({ path: join(SHOTS, `${name}.png`) }); },
    record: async (seconds, step = 1) => {
      await page.tap("#record");
      await until(() => document.getElementById("record").textContent === "Stop & send");
      await go(seconds, step);
    },
    stop: () => page.tap("#record"),
    saying: (pattern, seconds = 30) => until(([source, flags]) => new RegExp(source, flags).test([...document.querySelectorAll("#says > [data-now], #safe, #resultHead")].filter((one) => one.getClientRects().length).map((one) => one.innerText).join("\n")), seconds, [pattern.source, pattern.flags]),
  };
}

test("a second page open on the same phone, the other companion's, leaves a recording to the page that still makes it", { skip, timeout: 180_000 }, async () => {
  const g = await gaia();
  const road = await way(g.port);
  try {
    const mia = await phone(road);
    await mia.record(24, 2);
    const orpheus = await phone(road, { place: g.orpheus, context: mia.context });
    await orpheus.go(12, 2);
    assert.equal(road.whole(), 0, "nothing was sent for it");
    assert.equal(await orpheus.button(), "Record");
    await mia.go(20, 2);
    await mia.stop();
    await mia.until(() => document.getElementById("record").textContent === "Record");
    await orpheus.go(12, 2);
    assert.equal(road.whole(), 1, "it was sent once, by the page that made it");
    assert.deepEqual(g.takesOf(g.orpheus), []);
    assert.equal(g.takesOf().length, 1);
    const heard = g.audio(EPISODE, g.takesOf()[0]);
    assert.ok(heard.startsWith("1;") && heard.includes("44;"), "with its end");
    await mia.context.close();
  } finally { road.close(); g.close(); }
});

test("when the page that made a recording is closed, the other open page sends it, where it was recorded", { skip, timeout: 180_000 }, async () => {
  const g = await gaia();
  const road = await way(g.port);
  try {
    const mia = await phone(road);
    await mia.record(24, 2);
    const orpheus = await phone(road, { place: g.orpheus, context: mia.context });
    await orpheus.go(6, 2);
    assert.equal(road.whole(), 0);
    await mia.page.close();
    await orpheus.until(() => /is in the episode/.test(document.getElementById("resultHead").textContent), 20);
    assert.equal(road.whole(), 1);
    assert.equal(g.takesOf().length, 1);
    assert.deepEqual(g.takesOf(g.orpheus), []);
    assert.ok(g.audio(EPISODE, g.takesOf()[0]).includes("24;"));
    await orpheus.context.close();
  } finally { road.close(); g.close(); }
});
