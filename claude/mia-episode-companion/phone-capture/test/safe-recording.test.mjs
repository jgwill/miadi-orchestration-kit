// A person always knows whether their recording is safe (jgwill/miadi-orchestration-kit#308). On 2026-12-24 gaia lost
// its internet for ten minutes. A recording it held whole was still said to be unsent, because the answer was lost;
// another stayed on the phone alone for four minutes, and nothing said it was not at risk.
//
// The real page runs in WebKit against the real service, through a proxy that drops the connection. Ten minutes go by
// on the page's own clock. Words, names and sounds are invented. The browser tests need Playwright, found from
// PHONE_CAPTURE_PLAYWRIGHT as in scrolled-stop.test.mjs, and are skipped without it.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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
  const orpheus = createConversation(root, { ceremony: CEREMONY, companion: "orpheus", people: [{ name: "Ada" }, { name: "Ben" }], at: new Date(2026, 11, 24, 13, 35) }).path;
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
// gaia receives the next request to that path whole and does its work, and the connection is cut before it can answer.
async function way(port) {
  const sockets = new Set(), sent = [];
  let gone = false, losing = "", silent = false;
  const cut = () => { gone = true; for (const socket of sockets) socket.destroy(); };
  const server = createServer((req, res) => {
    const path = req.url.split("?")[0];
    sent.push({ method: req.method, path, url: req.url });
    if (silent) { req.resume(); req.on("error", () => {}); return; }
    const lose = losing && req.method === "POST" && path === losing;
    const through = ask({ host: "127.0.0.1", port, path: req.url, method: req.method, headers: req.headers }, (answer) => {
      if (gone) { answer.resume(); return; }
      res.writeHead(answer.statusCode, answer.headers);
      answer.pipe(res);
    });
    if (lose) req.on("end", () => { losing = ""; setTimeout(cut, 20); });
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
    // Nothing answers and nothing says so, as when a phone leaves its network. What was asked then never gets an answer.
    hush: (yes) => { silent = yes; },
    loseAnswerTo: (path) => { losing = path; },
    whole: () => sent.filter((one) => one.method === "POST" && one.path === "/api/takes").length,
    close: () => { server.close(); server.closeAllConnections(); },
  };
}

let browser = null;
before(async () => { if (pw) browser = await pw.webkit.launch(); });
after(async () => { await browser?.close(); });

// A phone. Its recorder gives one slice of sound a second, on the page's clock, and its storage is WebKit's own.
async function phone(road, { place = EPISODE, storage = true, context: given = null, patience = 2000 } = {}) {
  const context = given ?? await browser.newContext({ ...pw.devices["iPhone 13"] });
  if (!given) {
    await context.addInitScript((storage) => {
      // How many requests of the page wait for their answer.
      const send = window.fetch.bind(window);
      window.__open = 0;
      window.fetch = (url, options) => { window.__open += 1; const answer = send(url, options); const over = () => { window.__open -= 1; }; answer.then((said) => said.clone().arrayBuffer()).then(over, over); return answer; };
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
  const broken = [];
  page.on("pageerror", (error) => broken.push(error.message + "\n" + error.stack));
  await page.goto(`${road.url}/?episode=${encodeURIComponent(place)}`);
  // The page's time goes by in steps. What it asks is answered in real time, however busy this host is, so between two
  // steps its own time waits for the answers. An answer that waits for the words is not waited for long.
  const settled = async () => { for (let waited = 0; waited < patience && await page.evaluate(() => window.__open); waited += 10) await pause(10); };
  const go = async (seconds, step = 1) => { for (let gone = 0; gone < seconds; gone += step) { await page.clock.runFor(step * 1000); await pause(5); await settled(); await pause(5); } };
  const until = async (what, seconds = 30, arg) => {
    for (let gone = 0; gone <= seconds; gone += 1) {
      if (await page.evaluate(what, arg)) return gone;
      await go(1);
    }
    throw new Error(`not within ${seconds} s of the page's time: ${arg?.[0] ?? what}\nthe page says: ${await said()}\n${broken.join("\n")}`);
  };
  const said = () => page.evaluate(() => [...document.querySelectorAll("#says > [data-now]:not(#recordings), #safe .recording, #result:not([hidden]) #resultHead")].map((one) => one.matches(".recording") ? [...one.querySelectorAll("strong, p")].map((part) => part.textContent).join("\n") : one.textContent.trim()).filter(Boolean).join("\n"));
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
    saying: (pattern, seconds = 30) => until(([source, flags]) => new RegExp(source, flags).test([...document.querySelectorAll("#says > [data-now]:not(#recordings), #safe .recording, #result:not([hidden]) #resultHead")].map((one) => one.matches(".recording") ? [...one.querySelectorAll("strong, p")].map((part) => part.textContent).join("\n") : one.textContent).join("\n")), seconds, [pattern.source, pattern.flags]),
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
    await orpheus.saying(/for Mia\nIt ends where the page closed or reloaded while you recorded\. Arrived on gaia as take \d{12}/, 20);
    await orpheus.shot("12-sent-by-the-other-page");
    assert.equal(road.whole(), 1);
    assert.equal(g.takesOf().length, 1);
    assert.deepEqual(g.takesOf(g.orpheus), []);
    assert.ok(g.audio(EPISODE, g.takesOf()[0]).includes("24;"));
    await orpheus.context.close();
  } finally { road.close(); g.close(); }
});

test("gaia stored a recording and its answer was lost: for ten minutes the page never says it is unsent, and it is not sent again", { skip, timeout: 180_000 }, async () => {
  const g = await gaia();
  const road = await way(g.port);
  try {
    // As on 2026-12-24: a recording for Orpheus, whose words cannot be written because gaia is cut from the outside.
    const p = await phone(road, { place: g.orpheus });
    await p.record(25);
    g.words.reachable = false;
    road.loseAnswerTo("/api/takes");
    await p.stop();
    await p.saying(/gaia does not answer/, 20);
    for (let waited = 0; waited < 20_000 && !g.takesOf(g.orpheus).length; waited += 50) await pause(50); // it listens for sound first
    assert.equal(g.takesOf(g.orpheus).length, 1, "gaia holds it");
    const [take] = g.takesOf(g.orpheus);

    for (let minute = 0; minute < 10; minute += 1) {
      await p.go(60, 4);
      const now = await p.said();
      assert.doesNotMatch(now, /not stored|not sent|unsent/i, "the page does not know that, so it does not say it");
      assert.match(now, /(^|\n)Your recording of .+\nSafe on this phone, whole\. gaia does not answer, and may already have it\./);
      assert.match(now, /You can close this page: this phone keeps it for a week, and sends it when you open the page again\./);
      assert.equal(await p.button(), "Record", "the person can go on speaking");
    }
    await p.shot("1-answer-lost");

    const before = road.sent.length;
    road.back();
    const seconds = await p.saying(/Arrived whole on gaia/, 12);
    assert.ok(seconds <= 10, `said ${seconds} s after the connection came back`);
    const first = road.sent.slice(before).find((one) => one.path.startsWith("/api/takes"));
    assert.deepEqual([first.method, first.path], ["GET", "/api/takes/part"], "the phone asks first");
    await p.saying(/words are not written yet: the service that writes them does not answer gaia\. Next try at \d/);
    assert.match(await p.said(), /You can close this page\./);
    await p.shot("2-arrived-words-wait");
    await p.go(20);
    assert.equal(road.whole(), 1, "it was sent once");
    assert.deepEqual(g.takesOf(g.orpheus), [take], "and it is one take");

    // The service outside answers again: gaia asks for the words at its next look.
    g.words.reachable = true;
    await g.app.retryTranscripts({ now: Date.now() + 16_000 });
    await p.saying(/with its words\. Orpheus has not heard it yet/, 15);
    g.hears(g.orpheus, take);
    await p.saying(/Orpheus has heard it/, 15);
    await p.shot("3-heard");
    await p.context.close();
  } finally { road.close(); g.close(); }
});

test("a recording made while nothing reaches gaia: the page says it is on this phone alone, then that it arrived whole", { skip, timeout: 180_000 }, async () => {
  const g = await gaia();
  const road = await way(g.port);
  try {
    const p = await phone(road);
    road.cut();
    await p.record(354, 3);
    assert.match(await p.said(), /gaia has received nothing since 0:00/);
    await p.stop();
    await p.saying(/Safe on this phone, whole\. gaia does not answer/, 30);
    assert.match(await p.said(), /so this page cannot say if any of it arrived\.\nIt goes by itself when gaia answers\./);
    assert.equal(await p.button(), "Record");
    await p.shot("4-on-this-phone");
    await p.go(240, 4);
    assert.match(await p.said(), /Safe on this phone, whole\. gaia does not answer/, "still said four minutes later");
    assert.deepEqual(g.takesOf(), []);

    road.back();
    const seconds = await p.saying(/Arrived whole on gaia/, 15);
    assert.ok(seconds <= 10, `it left ${seconds} s after the connection came back`);
    assert.equal(g.takesOf().length, 1);
    const heard = g.audio(EPISODE, g.takesOf()[0]);
    assert.ok(heard.startsWith("1;") && heard.includes("350;"), "from its first second to its last");
    await p.context.close();
  } finally { road.close(); g.close(); }
});

test("a recording that arrived whole stays said so when the connection is lost, and the next one can be made meanwhile", { skip, timeout: 180_000 }, async () => {
  const g = await gaia();
  const road = await way(g.port);
  let written;
  g.words.wait = new Promise((done) => { written = done; });
  try {
    const p = await phone(road);
    await p.record(12, 3);
    await p.stop();
    await p.saying(/Arrived whole on gaia( as take \d{12})?\. Its words are being written\.\nYou can close this page\./, 10);
    assert.equal(await p.button(), "Record", "the person does not wait for the words");
    await p.shot("5-words-being-written");
    await p.record(4);
    road.cut();
    await p.go(12, 3);
    await p.stop();
    await p.saying(/Safe on this phone, whole\. gaia does not answer/, 20);
    await p.saying(/\nSafe on this phone[^]+\nArrived whole on gaia( as take \d{12})?\. gaia does not answer now, so this page cannot say if its words are written\./, 20);
    await p.shot("6-one-arrived-one-waits");
    written();
    await pause(200);
    road.back();
    await p.saying(/Your 2 recordings of .+ \(0:\d\d\) and .+ \(0:\d\d\)\nArrived whole on gaia as takes \d{12} and \d{12}, with their words\. Mia has not heard them yet\./, 20);
    await p.shot("7-both-arrived");
    assert.equal(g.takesOf().length, 2);
    assert.equal(road.whole(), 2, "each was sent once");
    road.cut();
    await p.saying(/Arrived whole on gaia as takes \d{12} and \d{12}\. gaia does not answer now, so this page cannot say if Mia has heard them\./, 20);
    await p.context.close();
  } finally { written(); road.close(); g.close(); }
});

test("the recordings a closed page left on this phone are said when it opens again, and all go", { skip, timeout: 180_000 }, async () => {
  const g = await gaia();
  const road = await way(g.port);
  try {
    const first = await phone(road);
    road.cut();
    // Shorter than the five seconds after which a first part leaves: none of them has tried gaia before Stop. A busy
    // machine adds a second or two to each, so what the page says of their length is not counted here.
    await first.record(2);
    await first.stop();
    await first.saying(/gaia does not answer/, 20);
    await first.record(3);
    await first.stop();
    await first.saying(/\(0:0\d\)\nSafe on this phone, whole\.[^]+\(0:0\d\)\nSafe on this phone, whole\. gaia does not answer/, 20);
    await first.record(2);
    await first.stop();
    await first.saying(/\nYour 2 recordings of .+ \(0:0\d\) and .+ \(0:0\d\)\nSafe on this phone, whole\. gaia does not answer, so this page cannot say if any of them arrived\.\nThey go by themselves/, 20);
    await first.page.close();
    road.back();
    const later = await phone(road, { place: g.orpheus, context: first.context });
    await later.saying(/Your 3 recordings of .+ for Mia\nArrived whole on gaia/, 30);
    const sounds = g.takesOf().map((take) => g.audio(EPISODE, take).split(";").length - 1).sort();
    assert.ok(sounds.length === 3 && [2, 2, 3].every((least, n) => sounds[n] >= least), `all of each arrived: ${sounds}`);
    assert.equal(road.whole(), 3);
    await later.shot("11-all-sent-from-the-other-page");
    await later.context.close();
  } finally { road.close(); g.close(); }
});

test("reopened while gaia does not answer, the page says what it cannot know, and that a recording was cut", { skip, timeout: 180_000 }, async () => {
  const g = await gaia();
  const road = await way(g.port);
  try {
    // gaia has the first one whole and its answer was lost. The page closes, and the next page knows nothing of that.
    const first = await phone(road);
    await first.record(5);
    road.loseAnswerTo("/api/takes");
    await first.stop();
    await first.saying(/gaia does not answer, and may already have it/, 20);
    await first.page.close();
    await g.app.settled?.();
    const unanswered = (route) => route.abort();
    await first.context.route("**/api/takes/part*", unanswered);
    road.back();
    const later = await phone(road, { context: first.context });
    await later.saying(/gaia does not answer/, 20);
    assert.match(await later.said(), /Safe on this phone, whole\. gaia does not answer, so this page cannot say if any of it arrived\./);
    assert.doesNotMatch(await later.said(), /Nothing of it/);
    assert.equal(road.whole(), 1);
    // A second one is cut: the page closes while the person speaks.
    await later.record(8);
    await later.page.close();
    const last = await phone(road, { context: first.context });
    await last.saying(/\nIt ends where the page closed or reloaded while you recorded\. Safe on this phone\. gaia does not answer/, 20);
    await last.shot("13-cut");
    await first.context.unroute("**/api/takes/part*", unanswered);
    await last.saying(/\nIt ends where the page closed or reloaded while you recorded\. Arrived on gaia as take \d{12}/, 20);
    await last.saying(/\nArrived whole on gaia as take \d{12}/, 20);
    assert.equal(road.whole(), 2, "the first was not sent again");
    assert.equal(g.takesOf().length, 2);
    await first.context.close();
  } finally { road.close(); g.close(); }
});

test("when the service that writes the words has reached its limit, the page says so, and when gaia asks again", { skip, timeout: 180_000 }, async () => {
  const g = await gaia();
  g.words.refusal = "Groq refused (429): Rate limit reached for model whisper. Please try again in 48s.";
  const road = await way(g.port);
  try {
    const p = await phone(road);
    await p.record(5);
    await p.stop();
    await p.saying(/Its words are not written yet: the service that writes them has reached its limit for now\. gaia asks again at /, 20);
    assert.doesNotMatch(await p.page.innerText("body"), /429|Groq refused|Rate limit/, "never the raw refusal");
    assert.match(await p.page.innerText("body"), /This recording is safe, and gaia asks again at /);
    await p.shot("15-words-after-the-limit");
    await p.context.close();
  } finally { road.close(); g.close(); }
});

test("when gaia stopped asking for the words, the page says what the person has to do", { skip, timeout: 180_000 }, async () => {
  const g = await gaia({ transcriptRetryMs: [] });
  g.words.refusal = "Groq refused (400): the file has no sound";
  const road = await way(g.port);
  try {
    const p = await phone(road);
    await p.record(5);
    await p.stop();
    await p.saying(/\nArrived whole on gaia as take \d{12}\. Its words are not written, and gaia has stopped asking: Groq refused \(400\): the file has no sound\.\nTap Retry transcription on the take below\. Until then Mia does not hear it\./, 30);
    assert.equal(await p.page.getAttribute("#safe .recording", "class"), "recording wait", "not the sign of something finished");
    await p.shot("14-words-stopped");
    await p.context.close();
  } finally { road.close(); g.close(); }
});

test("a recording gaia holds and could not store three times is said to be safe, with when gaia tries again", { skip, timeout: 180_000 }, async () => {
  const g = await gaia();
  const road = await way(g.port), inTheWay = join(g.root, "captures");
  try {
    writeFileSync(inTheWay, "a file where the folder goes");
    const p = await phone(road);
    await p.record(5);
    await p.stop();
    await p.saying(/\nArrived whole on gaia/, 30);
    for (let n = 0; n < 3; n += 1) await g.app.recoverParts();
    await p.saying(/\nArrived whole on gaia\. gaia could not put it in the conversation: [^]+\.\nIt is safe there, and gaia tries again at \d\d?:\d\d [AP]M\. You can close this page\./, 30);
    assert.doesNotMatch(await p.said(), /has to repair/);
    await p.shot("16-gaia-tries-again");
    rmSync(inTheWay);
    await g.app.recoverParts({ now: Date.now() + 61 * 60_000 });
    await p.saying(/\nArrived whole on gaia as take \d{12}, with its words\./, 30);
    assert.equal(g.takesOf().length, 1);
    await p.context.close();
  } finally { road.close(); g.close(); }
});

test("a phone that refuses to store a recording says that this page has to stay open", { skip, timeout: 180_000 }, async () => {
  const g = await gaia();
  const road = await way(g.port);
  try {
    const p = await phone(road, { storage: false });
    road.cut();
    await p.record(20, 4);
    assert.match(await p.said(), /Keep this page open: this phone could not store a copy\./, "said while recording");
    await p.stop();
    await p.saying(/(^|\n)Your recording of .+\nKeep this page open: this phone could not store a copy, and closing the page loses what gaia does not have\. gaia does not answer/, 20);
    assert.doesNotMatch(await p.said(), /You can close this page/);
    assert.equal(await p.page.getAttribute("#safe .recording", "class"), "recording bad");
    await p.shot("8-not-stored-here");
    road.back();
    await p.saying(/Arrived whole on gaia/, 15);
    await p.context.close();
  } finally { road.close(); g.close(); }
});

test("a sending that hangs without a word is given up as soon as gaia answers again, and the recording goes", { skip, timeout: 180_000 }, async () => {
  const g = await gaia();
  const road = await way(g.port);
  try {
    const p = await phone(road, { patience: 200 });
    await p.record(4);
    road.hush(true);
    await p.stop();
    await p.saying(/Safe on this phone, whole\. On its way to gaia\.\n(About .+ has arrived\.\n)?You can record again\. You can close this page/, 5);
    await p.shot("10-on-its-way");
    await p.saying(/gaia does not answer/, 20);
    assert.equal(await p.button(), "Record");
    await p.go(60, 3);
    road.hush(false);
    const seconds = await p.saying(/Arrived whole on gaia/, 30);
    assert.ok(seconds <= 20, `it left ${seconds} s after the connection came back`);
    assert.equal(g.takesOf().length, 1);
    await p.context.close();
  } finally { road.close(); g.close(); }
});

test("a recording gaia refuses stays on this phone, with the reason and a way to send it again", { skip, timeout: 180_000 }, async () => {
  const g = await gaia();
  const road = await way(g.port);
  try {
    const p = await phone(road);
    let refuses = true;
    await p.page.route("**/api/takes?*", (route) => (refuses ? route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ success: false, error: "no episode of that name" }) }) : route.continue()));
    await p.record(4);
    await p.stop();
    await p.saying(/Safe on this phone, whole\. gaia did not take it: no episode of that name\.\nIt does not go by itself: that has to be repaired on gaia first\. You can close this page: this phone keeps it for a week\./, 15);
    await p.shot("9-refused");
    refuses = false;
    assert.equal(await p.page.locator("#brief small").innerText(), "Safe on this phone. gaia did not take it.");
    await p.page.tap("#brief");
    await p.shot("10-refused-open");
    await p.page.tap("#safe button");
    await p.saying(/Arrived whole on gaia/, 15);
    await p.context.close();
  } finally { road.close(); g.close(); }
});

// A long text pasted under the plus was refused by gaia, and the recording it went with never left the phone: the page
// said for ever that gaia did not answer.
test("a recording goes without the words that are too long or an empty picture, the page says so, and the words stay in the box", { skip, timeout: 180_000 }, async () => {
  const g = await gaia();
  const road = await way(g.port);
  const message = (take) => JSON.parse(readFileSync(join(g.captures(EPISODE), take, "message.json"), "utf8")).payload;
  try {
    const p = await phone(road);
    const box = () => p.page.evaluate(() => document.getElementById("extras").shadowRoot.querySelector("textarea").value);
    const type = (words) => p.page.evaluate((words) => { const area = document.getElementById("extras").shadowRoot.querySelector("textarea"); area.value = words; area.dispatchEvent(new Event("input")); }, words);
    const long = "lamp ".repeat(4200);
    await type(long);
    await p.record(4);
    await p.stop();
    await p.saying(/Arrived whole on gaia[^]*The words you typed did not go with it: they are longer than gaia takes in one message\. They are still in the box\./, 20);
    const [first] = g.takesOf();
    assert.equal(message(first).text, "");
    assert.equal(await box(), long);

    // Shortened, they go with the next one.
    await type("The lamp, in short.");
    await p.record(4);
    await p.stop();
    for (let turn = 0; turn < 20 && g.takesOf().length < 2; turn += 1) await p.go(1);
    const second = g.takesOf().find((take) => take !== first);
    assert.equal(message(second).text, "The lamp, in short.");
    assert.equal(await box(), "");

    // A picture that reached the page empty.
    await p.page.evaluate(() => {
      const input = document.getElementById("extras").shadowRoot.querySelector("input"), files = new DataTransfer();
      files.items.add(new File([], "lamp.jpg", { type: "image/jpeg" }));
      input.files = files.files;
      input.dispatchEvent(new Event("change"));
    });
    await p.until(() => /lamp\.jpg was not taken: the picture arrived empty\./.test(document.getElementById("extras").shadowRoot.querySelector(".note").textContent), 10);
    await p.record(4);
    await p.stop();
    for (let turn = 0; turn < 20 && g.takesOf().length < 3; turn += 1) await p.go(1);
    assert.equal(g.takesOf().length, 3);
    await p.context.close();
  } finally { road.close(); g.close(); }
});

test("words too long for the recording the page closed on stay in the box, also while the next one is recorded and an answer is lost", { skip, timeout: 180_000 }, async () => {
  const g = await gaia();
  const road = await way(g.port);
  try {
    const first = await phone(road), long = "lamp ".repeat(4200);
    await first.page.evaluate((words) => { const area = document.getElementById("extras").shadowRoot.querySelector("textarea"); area.value = words; area.dispatchEvent(new Event("input")); }, long);
    await first.record(4);
    await first.page.close();

    // Opened again, it finds the recording. Their words cannot go yet, and they record the next one meanwhile.
    const p = await phone(road, { context: first.context });
    await p.page.route("**/api/messages/**", (route) => route.abort());
    await p.saying(/It ends where the page closed or reloaded/, 20);
    await p.record(2);
    road.loseAnswerTo("/api/takes");
    await p.page.unroute("**/api/messages/**");
    for (let turn = 0; turn < 30 && !g.takesOf().length; turn += 1) await p.go(1);
    road.back();
    await p.saying(/Arrived on gaia as take[^]*The words you typed did not go with it/, 30);
    await p.stop();
    await p.until(() => !document.getElementById("extras").empty, 20);
    assert.equal(await p.page.evaluate(() => document.getElementById("extras").shadowRoot.querySelector("textarea").value), long);
    await p.context.close();
  } finally { road.close(); g.close(); }
});

// Guillaume, take 261224192906: what said where a recording is opened and closed under Record, and moved what they read.
test("where a recording is stands in the two lines at the top: from Stop until it is heard nothing below moves", { skip, timeout: 180_000 }, async () => {
  const g = await gaia();
  const road = await way(g.port);
  try {
    const p = await phone(road);
    const places = new Set(), said = new Set();
    const look = async () => {
      const [dock, below, now, words] = await p.page.evaluate(() => {
        const thread = document.getElementById("thread"), dock = document.querySelector(".dock").getBoundingClientRect(), now = document.querySelector("#says > [data-now]");
        return [Math.round(dock.height), thread.hidden ? null : Math.round(thread.getBoundingClientRect().top - dock.bottom), now && now.id, document.getElementById("brief").innerText];
      });
      places.add("dock " + dock);
      if (below !== null) places.add("below " + below);
      if (now === "recordings") said.add(words.split("\n")[1]);
    };
    const watch = async (seconds) => { for (let n = 0; n < seconds; n += 1) { await p.go(1); await look(); } };
    await p.record(6);
    await look();
    road.cut();
    await p.stop();
    await watch(25);
    await p.shot("15-on-the-phone");
    await p.page.tap("#brief");
    await look();
    assert.equal(await p.page.locator("#safe .recording").first().isVisible(), true, "a touch opens the whole of it");
    await p.shot("16-open");
    await p.page.locator("#safe .recording strong").first().tap();
    assert.equal(await p.page.locator("#safe .recording").first().isVisible(), false, "and another folds it");
    road.back();
    await watch(40);
    await p.shot("17-arrived");
    await p.page.tap("#brief");
    assert.equal(await p.page.locator("#result").isVisible(), false, "it is said once that the recording arrived");
    await p.shot("18-arrived-open");
    await p.page.locator("#safe .recording strong").first().tap();
    assert.deepEqual([...places].filter((one) => one.startsWith("dock")).length, 1, [...places].join(", "));
    assert.ok([...places].filter((one) => one.startsWith("below")).length <= 1, [...places].join(", "));
    assert.ok([...said].some((one) => /^Safe on this phone/.test(one)) && [...said].some((one) => /^Arrived on gaia/.test(one)), [...said].join(" / "));
    assert.match(await p.page.title(), /^Mia \d+/);
    await p.context.close();
  } finally { road.close(); g.close(); }
});
