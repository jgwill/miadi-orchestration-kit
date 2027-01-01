// The On-the-go mode in the page (rispecs/companion-page/on-the-go.spec.md, jgwill/miadi-orchestration-kit#390): the real
// page in WebKit against the real service, with an invented conversation of Mia's and one of Orpheus's. The player and the
// recorder are played by the test, on the page's own clock, so what is said while something records is seen (G7). The
// browser is found as in safe-recording.test.mjs, and the tests are skipped without it or without ffmpeg.
// ON_THE_GO_SHOTS=<folder> keeps pictures.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { CaptureService, ConcatSegmentJoiner, FileImportDriver, resolveConfig } from "@miadi/capture-service";
import { createApp, SoundCheckTranscriber } from "../server.mjs";
import { createConversation, placeKey } from "../../scripts/companion-place.mjs";

process.env.MIADI_DECISIONS_DIR = mkdtempSync(join(tmpdir(), "on-the-go-decisions-"));
Object.assign(process.env, { MIADI_MIA_DECIDE: "0", MIADI_KEEP_POSTED: "off", MIADI_ETC: "/nonexistent", MIADI_LAND_FILES: "off" });
delete process.env.MIADI_ORPHEUS_PERSON;

function playwright() {
  for (const from of [process.env.PHONE_CAPTURE_PLAYWRIGHT, fileURLToPath(new URL("..", import.meta.url))].filter(Boolean)) {
    try { return createRequire(join(from, "package.json"))("@playwright/test"); } catch { /* next */ }
  }
  return null;
}
const pw = playwright();
const ffmpeg = (() => { try { execFileSync("ffmpeg", ["-version"], { stdio: "ignore" }); return true; } catch { return false; } })();
const skip = !pw ? "no Playwright: set PHONE_CAPTURE_PLAYWRIGHT" : ffmpeg ? false : "no ffmpeg";
const SHOTS = process.env.ON_THE_GO_SHOTS || "";
const EPISODE = "2026-12-28-episode-910-the-quiet-door", CEREMONY = "55555555-830b-4716-881f-000000000910";
const pause = (ms) => new Promise((done) => setTimeout(done, ms));
const made = mkdtempSync(join(tmpdir(), "on-the-go-sounds-"));
const sound = (name, source) => {
  const path = join(made, name);
  if (!existsSync(path)) execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-f", "lavfi", "-i", source, "-ac", "1", path]);
  return readFileSync(path);
};
const TONE = "sine=frequency=330:sample_rate=44100:duration=3", NOTHING = "anullsrc=r=44100:cl=mono:d=7";

async function gaia() {
  const base = mkdtempSync(join(tmpdir(), "on-the-go-page-")), chronicleRoot = join(base, "chronicle"), root = join(chronicleRoot, EPISODE), listenerDir = join(base, "listeners"), uploadsDir = join(base, "uploads"), repliesDir = join(base, "replies");
  mkdirSync(join(root, "ceremonies", CEREMONY), { recursive: true });
  mkdirSync(listenerDir);
  writeFileSync(join(root, "episode.yaml"), "episode: 910\n");
  const orpheus = createConversation(root, { ceremony: CEREMONY, companion: "orpheus", people: [{ name: "Ada" }], at: new Date(2026, 11, 28, 14, 0) }).path;
  const service = new CaptureService({
    config: resolveConfig({}, { port: 8799, host: "127.0.0.1", takesDir: join(base, "takes"), driver: "file-import", publicBaseUrl: "http://gaia.invalid", chronicleRoot, mwApiUrl: "http://wheel.invalid", language: "en" }),
    driver: new FileImportDriver(), joiner: new ConcatSegmentJoiner(), registryClient: { register: async (record) => ({ ok: true, id: record.id ?? "capture:stub" }) },
    transcriber: new SoundCheckTranscriber({ name: "stub", async transcribe() { return { transcription: "The door is open.", translation: "The door is open.", model: "stub", language: "en" }; } }),
  });
  const app = createApp({ service, chronicleRoot, uploadsDir, repliesDir, listenerDir, recoverEveryMs: 0, defaultEpisode: EPISODE, askMiadi: async () => null, openCompanion: async ({ takes }) => ({ state: "starting", takes }), log: () => {} });
  let away = false; // the network between the phone and gaia
  const server = createServer((req, res) => { if (away) { req.socket.destroy(); return; } app(req, res); });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  for (const place of [EPISODE, orpheus]) writeFileSync(join(listenerDir, `${placeKey(place)}.listening.json`), JSON.stringify({ state: "listening", pid: process.pid, at: new Date().toISOString(), takes: [] }));
  return {
    orpheus, url: `http://localhost:${server.address().port}`,
    takesOf: (place = EPISODE) => { try { return readdirSync(join(chronicleRoot, place, "captures")).filter((name) => /^\d{12}$/.test(name)).sort(); } catch { return []; } },
    message: (take, place = EPISODE) => JSON.parse(readFileSync(join(chronicleRoot, place, "captures", take, "message.json"), "utf8")).payload,
    // What the page told gaia of the phone, in order.
    told: () => {
      const names = existsSync(uploadsDir) ? readdirSync(uploadsDir) : [], read = (name) => readFileSync(join(uploadsDir, name), "utf8");
      return [...names.filter((name) => name.endsWith(".json")).flatMap((name) => JSON.parse(read(name)).diagnostics ?? []), ...names.filter((name) => name === "diagnostics.jsonl").flatMap((name) => read(name).trim().split("\n").map((line) => JSON.parse(line)))].map((one) => JSON.parse(one.note));
    },
    leave: (yes) => { away = yes; if (yes) server.closeAllConnections(); },
    // An answer of the companion's, with its voice.
    answer: (text, { place = EPISODE, ...more } = {}) => {
      const id = randomUUID();
      mkdirSync(join(repliesDir, "audio"), { recursive: true });
      writeFileSync(join(repliesDir, "audio", `${id}.mp3`), "a voice");
      appendFileSync(join(repliesDir, `${placeKey(place)}.jsonl`), `${JSON.stringify({ id, episode: place, take: null, text, seat: "", origin: null, at: new Date().toISOString(), ...more })}\n`);
      return id;
    },
    close: () => { server.close(); server.closeAllConnections(); },
  };
}

let browser = null;
before(async () => { if (!skip) browser = await pw.webkit.launch(); });
after(async () => { await browser?.close(); });

// What the phone has: a microphone that gives what the test says, a recorder, and a player. Each sound that plays is
// written down, with whether the recorder ran at that moment.
function thePhone({ mic, bytes, refuses }) {
  const send = window.fetch.bind(window), from = new WeakMap(), names = new Map(), url = URL.createObjectURL.bind(URL), blob = Response.prototype.blob;
  window.__open = 0;
  window.__mic = mic;
  window.fetch = (at, options) => { window.__open += 1; const answer = send(at, options); const over = () => { window.__open -= 1; }; answer.then((said) => said.clone().arrayBuffer()).then(over, over); return answer; };
  Response.prototype.blob = async function () { const one = await blob.call(this); from.set(one, this.url); return one; };
  URL.createObjectURL = (one) => { const made = url(one); names.set(made, from.get(one) || ""); return made; };

  window.__track = Object.assign(new EventTarget(), { readyState: "live", muted: false, stop() {} });
  window.__asked = []; // the last sound the page had played when it asked for the microphone
  const getUserMedia = async () => {
    window.__asked.push(window.__played.at(-1) ?? "");
    if (window.__mic === "refused") throw Object.assign(new Error("The request is not allowed by the user agent"), { name: "NotAllowedError" });
    window.__track.muted = window.__mic === "muted";
    return { getTracks: () => [window.__track], getAudioTracks: () => [window.__track] };
  };
  if (window.MediaDevices) MediaDevices.prototype.getUserMedia = getUserMedia;
  window.__recorders = [];
  window.MediaRecorder = class {
    static isTypeSupported() { return true; }
    constructor() { this.mimeType = "audio/mp4"; this.state = "inactive"; window.__recorders.push(this); }
    start() {
      this.state = "recording";
      const sound = bytes[window.__mic];
      this.timer = setTimeout(() => this.ondataavailable?.({ data: sound ? new Blob([Uint8Array.from(atob(sound), (c) => c.charCodeAt(0))], { type: "audio/mp4" }) : new Blob([]) }), 1000);
    }
    pause() { this.state = "paused"; }
    resume() { this.state = "recording"; }
    stop() { clearTimeout(this.timer); this.state = "inactive"; setTimeout(() => this.onstop?.(), 10); }
  };
  const records = () => window.__recorders.some((one) => one.state === "recording");

  const players = new WeakMap(), media = HTMLMediaElement.prototype;
  const mine = (audio) => {
    const src = audio.getAttribute("src");
    let one = players.get(audio);
    if (!one) players.set(audio, one = { src, paused: true, ended: false, time: 0 });
    if (one.src !== src) { clearInterval(one.beat); Object.assign(one, { src, paused: true, ended: false, time: 0 }); if (src) setTimeout(() => audio.dispatchEvent(new Event("loadedmetadata")), 0); }
    return one;
  };
  // A sentence of the page lasts one second, a note a third of one, and an answer forty.
  const what = (src) => {
    const name = names.get(src) ?? src ?? "";
    const said = /\/sounds\/(?:\w\w\/)?([\w.-]+)\.(?:mp3|wav)$/.exec(name);
    if (said) return { name: said[1], long: /^(up|down)$/.test(said[1]) ? .3 : 1 };
    const reply = /api\/replies\/([0-9a-f-]{36})\/audio/.exec(name);
    return reply ? { name: `reply ${reply[1]}`, long: 40 } : { name: "", long: Infinity };
  };
  window.__played = [];
  window.__wrong = [];
  window.__trouble = []; // what the phone does to the next answers, one each: a refusal by its name, "paused" or "not-loaded"
  Object.defineProperty(media, "paused", { get() { return mine(this).paused; } });
  Object.defineProperty(media, "ended", { get() { return mine(this).ended; } });
  Object.defineProperty(media, "currentTime", { get() { return mine(this).time; }, set(v) { mine(this).time = v; } });
  Object.defineProperty(media, "duration", { get() { return what(mine(this).src).long; } });
  Object.defineProperty(media, "error", { get() { return null; } });
  const tell = (audio, name) => setTimeout(() => audio.dispatchEvent(new Event(name)), 0);
  media.play = function () {
    const one = mine(this), { name, long } = what(one.src);
    if (refuses) return Promise.reject(new DOMException("a touch is needed", "NotAllowedError"));
    const trouble = name.startsWith("reply ") && one.paused ? window.__trouble.shift() : "";
    if (trouble === "not-loaded") { tell(this, "error"); return Promise.reject(new DOMException("it did not load", "NotSupportedError")); }
    if (trouble === "paused") setTimeout(() => this.pause(), 200);
    else if (trouble) return Promise.reject(new DOMException("the phone did it", trouble));
    if (!one.paused) return Promise.resolve();
    if (one.ended) Object.assign(one, { ended: false, time: 0 });
    one.paused = false;
    if (name) window.__played.push(name + (one.time ? ` from ${Math.round(one.time)}` : ""));
    if (name && records()) window.__wrong.push(`${name} began while something recorded`);
    one.beat = setInterval(() => {
      if (one.paused) return;
      one.time += .1;
      if (name && records()) window.__wrong.push(`${name} went on while something recorded`);
      if (one.time < long) return;
      clearInterval(one.beat);
      Object.assign(one, { paused: true, ended: true });
      tell(this, "pause");
      tell(this, "ended");
    }, 100);
    tell(this, "play");
    tell(this, "playing");
    return Promise.resolve();
  };
  media.pause = function () { const one = mine(this); if (one.paused) return; clearInterval(one.beat); one.paused = true; tell(this, "pause"); };

  let seen = "visible";
  Object.defineProperty(document, "visibilityState", { get: () => seen });
  Object.defineProperty(document, "hidden", { get: () => seen === "hidden" });
  window.__hide = (yes) => { seen = yes ? "hidden" : "visible"; document.dispatchEvent(new Event("visibilitychange")); };
}

async function phone(g, { place = EPISODE, mic = "sound", query = "", refuses = false, size = null } = {}) {
  const context = await browser.newContext({ ...pw.devices["iPhone 13"], ...(size ? { viewport: size, screen: size } : {}) });
  const bytes = { sound: sound("said.m4a", TONE).toString("base64"), silent: sound("silent.m4a", NOTHING).toString("base64") };
  await context.addInitScript(thePhone, { mic, bytes, refuses });
  const page = await context.newPage(), broken = [];
  // A reload cuts what the page was asking gaia, and WebKit reports each as an error of the page.
  page.on("pageerror", (error) => { if (!/due to access control checks/.test(error.message)) broken.push(`${error.message}\n${error.stack}`); });
  page.setDefaultTimeout(60_000);
  await page.clock.install({ time: Date.now() - 60_000 });
  await page.goto(`${g.url}/?episode=${encodeURIComponent(place)}${query}`);
  await page.clock.pauseAt(Date.now() - 1000); // from here the page's time moves only when the test says so
  const settled = async () => { for (let waited = 0; waited < 3000 && await page.evaluate(() => window.__open > 0).catch(() => false); waited += 10) await pause(10); };
  const go = async (seconds) => { for (let gone = 0; gone < seconds; gone += .5) { await page.clock.runFor(500); await pause(3); await settled(); } };
  const seen = () => page.evaluate(() => {
    const mode = document.getElementById("onTheGo"), root = mode.shadowRoot, on = mode.hasAttribute("open");
    const text = (one) => [...one.querySelectorAll("b, small, p, time")].filter((part) => !part.hidden && part.textContent).map((part) => part.textContent).join(" · ").replaceAll("\u00a0", " ");
    return { on, at: on ? mode.state.at : "", strip: on ? text(root.querySelector(".strip")) : "", places: on ? [".big", ".left", ".right"].map((name) => (root.querySelector(name).getAttribute("aria-disabled") === "true" ? "" : text(root.querySelector(name)))) : [],
      recorder: window.__recorders.at(-1)?.state ?? "", record: document.getElementById("record").textContent, address: location.search };
  });
  const until = async (is, what, seconds = 40) => {
    for (let gone = 0; gone <= seconds; gone += .5) { if (await is()) return; await go(.5); }
    assert.fail(`${what}: not within ${seconds} s of the page's time. It shows ${JSON.stringify(await seen())}\n${broken.join("\n")}`);
  };
  const middle = (selector) => page.locator(selector).evaluate((one) => { const box = one.getBoundingClientRect(); return [box.x + box.width / 2, box.y + box.height / 2]; });
  const ready = () => until(async () => { const { record, on, at } = await seen(); return record === "Record" && (!on || at === "rest" || at === "arrived"); }, "the page is ready");
  await ready();
  return {
    page, context, go, seen, until, broken, ready,
    at: (state, seconds) => until(async () => (await seen()).at === state, `it is ${state}`, seconds),
    // A finger on one of the three places, a second or more after it changed.
    touch: async (name) => { await go(1.5); await page.touchscreen.tap(...await middle(`#onTheGo .${name}`)); await go(.5); },
    tap: async (selector) => { await page.touchscreen.tap(...await middle(selector)); await go(.5); },
    turnOn: async () => { await page.evaluate(() => document.getElementById("menu").removeAttribute("pinned")); await page.locator("#onTheGoOpen").evaluate((one) => one.click()); await go(.5); },
    played: () => page.evaluate(() => window.__played.splice(0)),
    mic: (kind) => page.evaluate((kind) => { window.__mic = kind; }, kind),
    track: (more) => page.evaluate((more) => { Object.assign(window.__track, more); window.__track.dispatchEvent(new Event(more.muted ? "mute" : "unmute")); }, more),
    hide: (yes) => page.evaluate((yes) => window.__hide(yes), yes),
    shot: async (name) => { if (SHOTS) await page.screenshot({ path: join(SHOTS, `${name}.png`) }); },
    close: async () => { assert.deepEqual([broken, await page.evaluate(() => [...new Set(window.__wrong)])], [[], []]); await context.close(); },
  };
}
async function trial(options, work) {
  const g = await gaia();
  let p = null;
  try {
    p = await phone(g, typeof options === "function" ? options(g) : options);
    await work(p, g);
    await p.close();
  } finally { await p?.context.close().catch(() => {}); g.close(); }
}
const ON = "&mode=on-the-go";
const options = { skip, timeout: 240_000 };

test("the mode is one touch from the menu, shows one Record, is kept for the next visit, and one touch leaves it", options, () => trial({}, async (p) => {
  await p.tap("#menu .toggle");
  const row = await p.page.evaluate(() => { const row = document.getElementById("onTheGoOpen"), box = row.getBoundingClientRect(); return { first: [...document.querySelectorAll("#menu > :not([slot])")].find((one) => one.getClientRects().length)?.id, high: box.height, wide: box.width / innerWidth, seen: box.top > 0 && box.bottom < innerHeight, says: row.innerText }; });
  assert.deepEqual([row.first, row.seen, row.high >= 60, row.wide > .8], ["onTheGoOpen", true, true, true], JSON.stringify(row));
  assert.match(row.says, /^On the go\s/);
  await p.shot("menu-row");
  await p.tap("#onTheGoOpen");
  let now = await p.seen();
  assert.deepEqual([now.on, now.at, now.places[0]], [true, "rest", "Record"]);
  assert.match(now.address, /&mode=on-the-go/);
  assert.deepEqual(await p.played(), ["opening.mia"], "it says what it is, within that touch");
  // The page behind takes no touch and is not read: one Record is there.
  assert.deepEqual(await p.page.evaluate(() => { const at = document.getElementById("record").getBoundingClientRect(); return [document.getElementById("page").inert, document.elementFromPoint(at.x + at.width / 2, at.y + at.height / 2)?.id, document.documentElement.getAttribute("mode")]; }), [true, "onTheGo", "on-the-go"]);
  await p.shot("mode-ready");

  await p.page.evaluate(() => history.replaceState(null, "", location.pathname + location.search.replace("&mode=on-the-go", "")));
  await p.page.reload();
  await p.until(async () => (await p.seen()).on, "it is on at the next visit");
  await p.ready();
  // A finger's whole tap, with the click that the browser makes of it.
  const out = await p.page.locator("companion-on-the-go .whole").boundingBox();
  await p.page.evaluate(() => { window.clicks = []; document.addEventListener("click", (event) => window.clicks.push(event.target.id || event.target.tagName), true); });
  await p.page.touchscreen.tap(out.x + out.width / 2, out.y + out.height / 2);
  now = await p.seen();
  assert.deepEqual([now.on, /mode=/.test(now.address), await p.page.evaluate(() => document.getElementById("page").inert)], [false, false, false]);
  // Nor does that touch reach what was under it, which in a conversation with a circle opens the circle's panel.
  await p.go(1);
  assert.deepEqual(await p.page.evaluate(() => window.clicks), []);
  await p.page.reload();
  await p.ready();
  await p.go(5);
  assert.equal((await p.seen()).on, false, "the whole page is kept too");
}));

test("Stop holds the recording for five seconds, the same place goes on with it, and it leaves whole, once", options, () => trial({ query: ON }, async (p, g) => {
  await p.played();
  await p.touch("big");
  await p.at("recording");
  assert.deepEqual(await p.played(), ["up"], "two notes, which end before the recorder begins");
  await p.go(4);
  await p.touch("big");
  let now = await p.seen();
  assert.deepEqual([now.at, now.recorder, now.places[0]], ["leaving", "paused", "Go on recording"], "the real recording is held open");
  await p.shot("mode-leaving");
  await p.touch("big");
  await p.at("recording");
  now = await p.seen();
  assert.deepEqual([now.recorder, g.takesOf().length], ["recording", 0], "nothing left");
  assert.deepEqual((await p.played()).filter((one) => one !== "up"), ["down", "sending-first"]);
  await p.go(2);
  await p.touch("big");
  await p.at("sent", 60);
  assert.equal(g.takesOf().length, 1);
  assert.equal(await p.page.evaluate(() => window.__recorders.length), 1, "one recorder made all of it");
  await p.go(2);
  assert.deepEqual((await p.played()).filter((one) => one !== "up"), ["down", "sending", "sent"]);
}));

test("a page that goes to the back sends what waited, at once", options, () => trial({ query: ON }, async (p, g) => {
  await p.touch("big");
  await p.at("recording");
  await p.go(3);
  await p.touch("big");
  assert.equal((await p.seen()).at, "leaving");
  await p.hide(true);
  await p.go(1);
  assert.equal((await p.seen()).recorder, "inactive", "the recorder closed before the five seconds were over");
  await p.until(() => g.takesOf().length === 1, "gaia has it");
  await p.hide(false);
  await p.go(1);
}));

test("an answer that comes while they record waits, is told after, then heard, and the whole page opens at it", options, () => trial({ query: ON }, async (p, g) => {
  await p.touch("big");
  await p.at("recording");
  await p.played();
  const id = g.answer("The door has two sides. I drew both. ".repeat(12), { related: [{ label: "The two sides", href: "https://miadi.example/chronicle/x?diagram=two.smdf.json", kind: "diagram" }] });
  await p.go(14);
  assert.deepEqual([(await p.seen()).at, await p.played()], ["recording", []], "nothing is said while the recorder runs");
  await p.touch("big");
  await p.at("playing", 60);
  const said = await p.played();
  assert.deepEqual(said.slice(-3), ["sent", "answered-drawing.mia", `reply ${id}`]);
  assert.match((await p.seen()).strip, /^Mia speaks · 0:\d\d · 0:40 long\. A drawing waits in the whole page\.$/);
  await p.shot("mode-an-answer-plays");
  await p.touch("left");
  assert.equal((await p.seen()).at, "held");
  await p.touch("whole");
  assert.equal(await p.page.evaluate((id) => { const box = document.querySelector(`[data-key="reply:${id}"]`).getBoundingClientRect(); return box.top < innerHeight && box.bottom > 0; }, id), true, "the page stands at that message");
}));

for (const [trouble, kind] of [["AbortError", "voice-stopped"], ["NotAllowedError", "voice-stopped"], ["paused", "voice-stopped"], ["not-loaded", "voice-not-loaded"]]) {
  test(`an answer that waited for the end of a recording plays by itself although the phone stops it once: ${trouble}`, options, () => trial({ query: ON }, async (p, g) => {
    await p.touch("big");
    await p.at("recording");
    const id = g.answer("It came while you spoke.");
    await p.go(12);
    await p.played();
    await p.page.evaluate((trouble) => window.__trouble.push(trouble), trouble);
    await p.touch("big");
    await p.at("playing", 60);
    await p.go(6);
    const plays = await p.page.evaluate(() => { const audio = document.getElementById("replyAudio"); return [audio.paused, audio.getAttribute("src")]; });
    assert.deepEqual([(await p.seen()).at, plays], ["playing", [false, `api/replies/${id}/audio`]]);
    assert.ok(g.told().some((note) => note.kind === kind && note.reply === id && note.tries === 0 && note.since_mic_ms >= 0), "gaia knows what the phone did");
  }));
}

test("a phone that keeps refusing is left alone, and one touch still plays the answer", options, () => trial({ query: ON }, async (p, g) => {
  await p.touch("big");
  await p.at("recording");
  const id = g.answer("It came while you spoke.");
  await p.go(12);
  await p.page.evaluate(() => window.__trouble.push("NotAllowedError", "NotAllowedError", "NotAllowedError", "NotAllowedError"));
  await p.touch("big");
  await p.at("playing", 60);
  await p.at("arrived", 30);
  await p.go(20);
  assert.equal((await p.seen()).at, "arrived");
  assert.equal(g.told().filter((note) => note.kind === "voice-stopped").length, 4);
  await p.played();
  await p.touch("right");
  await p.at("playing");
  assert.deepEqual(await p.played(), [`reply ${id}`]);
}));

test("the microphone is asked for within the touch, before the note, so a phone does not ask the person again", options, () => trial({ query: ON }, async (p) => {
  await p.played();
  for (let times = 0; times < 2; times += 1) {
    await p.touch("big");
    await p.at("recording");
    await p.go(3);
    assert.deepEqual(await p.played(), ["up"]);
    await p.touch("big");
    await p.at("rest", 60);
    await p.played();
  }
  assert.deepEqual(await p.page.evaluate(() => window.__asked), ["", ""]);
}));

test("an answer the person pauses as it begins stays paused", options, () => trial({ query: ON }, async (p, g) => {
  g.answer("A long answer about the door.");
  await p.at("playing", 60);
  await p.touch("left");
  await p.go(10);
  assert.equal((await p.seen()).at, "held");
  assert.deepEqual(g.told(), []);
}));

test("Record stops the companion's voice, which stays new and goes on from there", options, () => trial({ query: ON }, async (p, g) => {
  const id = g.answer("A long answer about the door.");
  await p.at("playing", 60);
  assert.deepEqual((await p.played()).slice(-2), ["answered.mia", `reply ${id}`]);
  await p.go(9);
  await p.touch("right");
  await p.go(6);
  await p.touch("big");
  await p.at("recording");
  assert.deepEqual(await p.played(), ["up"]);
  await p.go(2);
  await p.touch("left");
  assert.equal((await p.seen()).at, "paused");
  await p.touch("big");
  await p.at("playing", 60);
  const heard = (await p.played()).at(-1);
  assert.match(heard, new RegExp(`^reply ${id}`));
  assert.ok(await p.page.evaluate(() => document.getElementById("replyAudio").currentTime) > 3, "not from its beginning");
}));

test("a microphone that gives no sound is held first and said then, and the same recording goes on", options, () => trial({ query: ON }, async (p, g) => {
  await p.touch("big");
  await p.at("recording");
  await p.go(4);
  await p.played();
  await p.track({ muted: true });
  await p.at("paused");
  await p.go(2);
  const now = await p.seen();
  assert.deepEqual([now.recorder, await p.played()], ["paused", ["down", "no-sound"]]);
  assert.match(now.strip, /^Mic is taken/);
  await p.go(31);
  assert.deepEqual(await p.played(), ["still-no-sound"], "said again, because nobody may be looking");
  await p.track({ muted: false });
  await p.touch("left");
  await p.at("recording");
  await p.go(3);
  assert.equal((await p.seen()).at, "recording");
  await p.touch("big");
  await p.at("sent", 60);
  assert.deepEqual([g.takesOf().length, await p.page.evaluate(() => window.__recorders.length)], [1, 1]);
}));

test("a recording that held nothing is said, and the words that waited can go alone", options, () => trial({ query: ON, mic: "nothing" }, async (p, g) => {
  await p.touch("big");
  await p.at("nosound", 30);
  await p.go(2);
  assert.deepEqual([(await p.seen()).places, (await p.played()).at(-1)], [["Record again", "", ""], "nothing"]);
  await p.touch("whole");
  await p.page.evaluate(() => { const box = document.querySelector("companion-extras").shadowRoot; box.querySelector(".plus").click(); const text = box.querySelector("textarea"); text.value = "The door opens without a sound."; text.dispatchEvent(new Event("input", { bubbles: true, composed: true })); });
  await p.go(1);
  await p.turnOn();
  await p.touch("big");
  await p.at("nosound", 30);
  await p.go(2);
  const now = await p.seen();
  assert.deepEqual([now.places.slice(0, 2), (await p.played()).at(-1)], [["Record again", "Send my words"], "words-wait"]);
  await p.shot("mode-words-wait");
  await p.touch("left");
  await p.until(() => g.takesOf().length === 1, "gaia has the words");
  assert.equal(g.message(g.takesOf()[0]).text, "The door opens without a sound.");
}));

test("with no network a recording is kept on the phone, which says so, and leaves by itself", options, () => trial({ query: ON }, async (p, g) => {
  await p.touch("big");
  await p.at("recording");
  await p.go(3);
  g.leave(true);
  await p.touch("big");
  await p.at("kept", 90);
  await p.go(2);
  const now = await p.seen();
  assert.match(now.strip, /^Kept on this phone · No network\. It leaves by itself\.$/);
  assert.equal((await p.played()).at(-1), "no-network", "the sentence plays from the phone's memory");
  assert.equal(now.places[0], "Record");
  g.leave(false);
  await p.until(() => g.takesOf().length === 1, "it left by itself", 120);
  await p.at("sent", 30);
}));

test("in and out while it records: what runs goes on, and the whole page shows it", options, () => trial({}, async (p, g) => {
  await p.tap("#record");
  await p.until(async () => (await p.seen()).record === "Stop & send", "it records");
  await p.go(3);
  await p.turnOn();
  let now = await p.seen();
  assert.deepEqual([now.at, now.recorder, await p.played()], ["recording", "recording", []], "nothing is said over it");
  await p.touch("whole");
  now = await p.seen();
  assert.deepEqual([now.on, now.recorder, now.record], [false, "recording", "Stop & send"]);
  await p.tap("#record");
  await p.until(() => g.takesOf().length === 1, "gaia has it");
}));

test("the mode is the same with Orpheus, in French, and in a low window", options, () => trial((g) => ({ place: g.orpheus, query: `${ON}&lang=fr`, size: { width: 390, height: 480 } }), async (p, g) => {
  let now = await p.seen();
  assert.deepEqual([now.places[0], now.strip.split(" · ")[0]], ["Enregistrer", "Prêt"]);
  assert.equal(await p.page.locator("#onTheGo .head small").textContent(), "Épisode 910");
  assert.match(now.address, /&lang=fr/);
  await p.touch("big");
  await p.at("recording");
  await p.go(3);
  await p.touch("left");
  await p.go(2);
  assert.deepEqual([(await p.seen()).at, (await p.played()).slice(-2)], ["paused", ["down", "paused"]]);
  await p.shot("mode-orpheus-paused");
  await p.touch("big");
  await p.at("sent", 60);
  const [take] = g.takesOf(g.orpheus);
  assert.equal(g.message(take, g.orpheus).companion?.id ?? "orpheus", "orpheus");
  g.answer("The melody goes through the door.", { place: g.orpheus, take });
  await p.at("playing", 60);
  assert.ok((await p.played()).includes("answered.orpheus"));
  now = await p.seen();
  assert.deepEqual([now.strip.split(" · ")[0], now.places], ["Orpheus parle", ["Enregistrer", "Pause", "Reculer 10 s"]]);
  await p.shot("mode-orpheus-speaks");
}));

test("a browser that gives no sound does not keep them from recording", options, () => trial({ query: ON, refuses: true }, async (p, g) => {
  await p.touch("big");
  await p.at("recording", 5);
  await p.go(3);
  await p.touch("big");
  await p.at("sent", 60);
  assert.equal(g.takesOf().length, 1);
}));

test("the sounds of the mode are given from the package, by ranges, and nothing else of it is", async () => {
  const g = await gaia();
  try {
    const at = `${g.url}/lib/companion-message`;
    for (const [path, type] of [["on-the-go.js", "text/javascript"], ["on-the-go-state.js", "text/javascript"], ["sounds/en/opening.mia.mp3", "audio/mpeg"], ["sounds/fr/paused.mp3", "audio/mpeg"], ["sounds/up.wav", "audio/wav"]]) {
      const answer = await fetch(`${at}/${path}`);
      assert.equal(answer.status, 200, path);
      assert.match(answer.headers.get("content-type"), new RegExp(`^${type}`), path);
      assert.ok((await answer.arrayBuffer()).byteLength > 500, path);
    }
    const part = await fetch(`${at}/sounds/en/paused.mp3`, { headers: { range: "bytes=0-1" } });
    assert.deepEqual([part.status, (await part.arrayBuffer()).byteLength], [206, 2], "Safari asks for a sound by ranges");
    for (const path of ["sounds/en/unknown.mp3", "sounds/sounds.json", "sounds/en/..%2f..%2fpackage.json", "sounds/de/paused.mp3"]) assert.equal((await fetch(`${at}/${path}`)).status, 404, path);
  } finally { g.close(); }
});
