// What the page does for a message without a recording, a sound file made elsewhere, and a recording that holds nothing
// (jgwill/miadi-orchestration-kit#390). The real page in WebKit against the real service, with an invented conversation
// of Mia's and one of Orpheus's. The browser is found as in safe-recording.test.mjs, and the tests are skipped without it
// or without ffmpeg. WRITTEN_SHOTS=<folder> keeps a picture of each state, on a phone and on a wide screen.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { CaptureService, ConcatSegmentJoiner, FileImportDriver, resolveConfig } from "@miadi/capture-service";
import { createApp, SoundCheckTranscriber } from "../server.mjs";
import { createConversation, placeKey } from "../../scripts/companion-place.mjs";
import { messageLines, takeMessage } from "../../scripts/take-message.mjs";

process.env.MIADI_DECISIONS_DIR = mkdtempSync(join(tmpdir(), "written-decisions-"));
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
const SHOTS = process.env.WRITTEN_SHOTS || "";
const EPISODE = "2026-12-28-episode-910-the-quiet-door", CEREMONY = "55555555-830b-4716-881f-000000000910";
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const pause = (ms) => new Promise((done) => setTimeout(done, ms));
const made = mkdtempSync(join(tmpdir(), "written-page-sounds-"));
const sound = (name, source) => {
  const path = join(made, name);
  if (!existsSync(path)) execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-f", "lavfi", "-i", source, "-ac", "1", path]);
  return readFileSync(path);
};
const TONE = "sine=frequency=330:sample_rate=44100:duration=3", NOTHING = "anullsrc=r=44100:cl=mono:d=7";

async function gaia() {
  const base = mkdtempSync(join(tmpdir(), "written-page-")), chronicleRoot = join(base, "chronicle"), root = join(chronicleRoot, EPISODE), listenerDir = join(base, "listeners"), uploadsDir = join(base, "uploads");
  mkdirSync(join(root, "ceremonies", CEREMONY), { recursive: true });
  mkdirSync(listenerDir);
  writeFileSync(join(root, "episode.yaml"), "episode: 910\n");
  const orpheus = createConversation(root, { ceremony: CEREMONY, companion: "orpheus", people: [{ name: "Ada" }], at: new Date(2026, 11, 28, 14, 0) }).path;
  const service = new CaptureService({
    config: resolveConfig({}, { port: 8799, host: "127.0.0.1", takesDir: join(base, "takes"), driver: "file-import", publicBaseUrl: "http://gaia.invalid", chronicleRoot, mwApiUrl: "http://wheel.invalid", language: "en" }),
    driver: new FileImportDriver(), joiner: new ConcatSegmentJoiner(), registryClient: { register: async (record) => ({ ok: true, id: record.id ?? "capture:stub" }) },
    transcriber: new SoundCheckTranscriber({ name: "stub", async transcribe() { return { transcription: "La la, the door.", translation: "La la, the door.", model: "stub", language: "en" }; } }),
  });
  const app = createApp({ service, chronicleRoot, uploadsDir, repliesDir: join(base, "replies"), listenerDir, recoverEveryMs: 0, defaultEpisode: EPISODE, askMiadi: async () => null, openCompanion: async ({ takes }) => ({ state: "starting", takes }), log: () => {} });
  let away = false; // the network between the phone and gaia
  const server = createServer((req, res) => { if (away) { req.socket.destroy(); return; } app(req, res); });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  for (const place of [EPISODE, orpheus]) writeFileSync(join(listenerDir, `${placeKey(place)}.listening.json`), JSON.stringify({ state: "listening", pid: process.pid, at: new Date().toISOString(), takes: [] }));
  const takesOf = (place = EPISODE) => { try { return readdirSync(join(chronicleRoot, place, "captures")).filter((name) => /^\d{12}$/.test(name)).sort(); } catch { return []; } };
  return {
    orpheus, takesOf, app, uploadsDir, url: `http://localhost:${server.address().port}`,
    leave: (yes) => { away = yes; if (yes) server.closeAllConnections(); },
    message: (take, place = EPISODE) => JSON.parse(readFileSync(join(chronicleRoot, place, "captures", take, "message.json"), "utf8")).payload,
    wake: (take, place = EPISODE) => messageLines(takeMessage(join(chronicleRoot, place), take), { hearsSound: place === orpheus }).join("\n"),
    has: (take, file, place = EPISODE) => existsSync(join(chronicleRoot, place, "captures", take, file)),
    told: () => {
      const lines = (name) => { try { return readFileSync(join(uploadsDir, name), "utf8"); } catch { return ""; } };
      return [...lines("diagnostics.jsonl").trim().split("\n").filter(Boolean).map((line) => JSON.parse(line)),
        ...(existsSync(uploadsDir) ? readdirSync(uploadsDir) : []).filter((name) => /^rec-.*\.json$/.test(name)).flatMap((name) => JSON.parse(lines(name)).diagnostics ?? [])].map((one) => JSON.parse(one.note));
    },
    uploads: () => (existsSync(uploadsDir) ? readdirSync(uploadsDir) : []).filter((name) => /^rec-.*\.json$/.test(name)).map((name) => JSON.parse(readFileSync(join(uploadsDir, name), "utf8"))),
    close: () => { server.close(); server.closeAllConnections(); },
  };
}

let browser = null;
before(async () => { if (!skip) browser = await pw.webkit.launch(); });
after(async () => { await browser?.close(); });

// A phone whose microphone does what the test says: `gives` the bytes of a file, or fails in one of the ways a browser has.
async function phone(g, { place = EPISODE, mic = "sound", wide = false } = {}) {
  const context = await browser.newContext(wide ? { viewport: { width: 1280, height: 800 } } : { ...pw.devices["iPhone 13"] });
  const bytes = { sound: sound("said.m4a", TONE).toString("base64"), silent: sound("silent.m4a", NOTHING).toString("base64") };
  await context.addInitScript(({ mic, bytes }) => {
    const send = window.fetch.bind(window);
    window.__open = 0;
    window.__mic = mic;
    window.fetch = (url, options) => { window.__open += 1; const answer = send(url, options); const over = () => { window.__open -= 1; }; answer.then((said) => said.clone().arrayBuffer()).then(over, over); return answer; };
    const refusal = (name, message) => Object.assign(new Error(message), { name });
    window.__track = Object.assign(new EventTarget(), { readyState: "live", muted: false, stop() {} });
    const getUserMedia = async () => {
      if (window.__mic === "refused") throw refusal("NotAllowedError", "The request is not allowed by the user agent");
      if (window.__mic === "waits") return new Promise(() => {});
      window.__track.muted = window.__mic === "muted";
      return { getTracks: () => [window.__track], getAudioTracks: () => [window.__track] };
    };
    if (window.MediaDevices) MediaDevices.prototype.getUserMedia = getUserMedia;
    window.MediaRecorder = class {
      static isTypeSupported() { return true; }
      constructor() { if (window.__mic === "no-recorder") throw refusal("NotSupportedError", "mimeType is not supported"); this.mimeType = "audio/mp4"; this.state = "inactive"; }
      start() {
        if (window.__mic === "no-start") throw refusal("InvalidStateError", "The MediaRecorder cannot start");
        this.state = "recording";
        const from = bytes[window.__mic];
        this.timer = setTimeout(() => this.ondataavailable?.({ data: from ? new Blob([Uint8Array.from(atob(from), (c) => c.charCodeAt(0))], { type: "audio/mp4" }) : new Blob([]) }), 1000);
      }
      pause() { this.state = "paused"; }
      resume() { this.state = "recording"; }
      stop() { clearTimeout(this.timer); this.state = "inactive"; setTimeout(() => this.onstop?.(), 10); }
    };
  }, { mic, bytes });
  const page = await context.newPage(), broken = [];
  await page.clock.install();
  page.on("pageerror", (error) => broken.push(`${error.message}\n${error.stack}`));
  await page.goto(`${g.url}/?episode=${encodeURIComponent(place)}`);
  const settled = async () => { for (let waited = 0; waited < 3000 && await page.evaluate(() => window.__open).catch(() => 0); waited += 10) await pause(10); };
  const go = async (seconds) => { for (let gone = 0; gone < seconds; gone += 1) { await page.clock.runFor(1000); await pause(5); await settled(); } };
  const seen = () => page.evaluate(() => {
    const text = (one) => (one && !one.hidden && one.getClientRects().length ? one.innerText.trim() : "");
    return { says: text(document.querySelector("#says > [data-now]")), instead: text(document.getElementById("instead")), safe: [...document.querySelectorAll("#safe .recording")].map((one) => one.textContent).join("\n"), record: document.getElementById("record").textContent };
  });
  const until = async (is, what, seconds = 40) => {
    for (let gone = 0; gone <= seconds; gone += 1) { if (await is()) return; await go(1); }
    assert.fail(`${what}: not within ${seconds} s of the page's time. It shows ${JSON.stringify(await seen())}\n${broken.join("\n")}`);
  };
  const box = page.locator("companion-extras");
  await until(async () => (await seen()).record === "Record" && !(await page.isDisabled("#record")), "the page is ready");
  return {
    page, context, go, seen, until, broken,
    mic: (kind) => page.evaluate((kind) => { window.__mic = kind; }, kind),
    open: async () => { if (!(await box.locator(".panel").isVisible())) await box.locator(".plus").click(); },
    write: async (text) => { await box.locator("textarea").fill(text); await go(1); },
    picture: async (name) => { await box.locator("input.pictured").setInputFiles({ name, buffer: PNG, mimeType: "image/png" }); await go(1); },
    file: async (name, buffer, mimeType) => { await box.locator("input.heard").setInputFiles({ name, buffer, mimeType }); await box.locator(".sound .name", { hasText: name }).waitFor(); },
    sendNow: () => box.locator(".ways button", { hasText: "Send it now, as if I had just said it" }).click(),
    added: () => box.locator(".plus span").textContent(),
    note: () => box.locator(".note").textContent(),
    send: () => box.locator(".send").click(),
    typed: () => box.locator("textarea").inputValue(),
    answers: () => page.locator("#instead .acts button").allTextContents(),
    answer: (label) => page.locator("#instead .acts button", { hasText: label }).click(),
    record: () => page.click("#record"),
    live: () => until(async () => (await seen()).record === "Stop & send", "it records"),
    says: (pattern, seconds) => until(async () => { const { says, instead, safe } = await seen(); return pattern.test([says, instead, safe].join("\n")); }, `it says ${pattern}`, seconds),
    asks: (pattern, seconds) => until(async () => pattern.test((await seen()).instead), `it asks ${pattern}`, seconds),
    shot: async (name) => { if (SHOTS) await page.screenshot({ path: join(SHOTS, `${name}${wide ? "-wide" : ""}.png`) }); },
    // R1 and R3 of the page's rules, with whatever it shows now.
    stands: async () => {
      const at = await page.evaluate(() => {
        const box = (one) => one.getBoundingClientRect(), record = box(document.getElementById("record"));
        const over = document.elementFromPoint(record.x + record.width / 2, record.y + record.height / 2);
        const inBox = document.querySelector("companion-extras").shadowRoot, size = (one) => box(one).width * box(one).height;
        const larger = [...document.querySelectorAll("#instead button"), ...inBox.querySelectorAll("button")].filter((one) => size(one) >= size(document.getElementById("record"))).map((one) => one.textContent.trim());
        return { larger, record: [record.x, record.bottom - innerHeight], covered: !over?.closest("#record"), inside: record.bottom <= innerHeight && record.top >= 0, wide: document.documentElement.scrollWidth > innerWidth,
          small: [...document.querySelectorAll("#instead button")].filter((one) => box(one).height < 44 || box(one).width < 44).length, loose: [...document.querySelectorAll("#instead *")].filter((one) => box(one).right > innerWidth + 1).length };
      });
      assert.deepEqual([at.covered, at.inside, at.wide, at.small, at.loose, at.larger], [false, true, false, 0, 0, []], JSON.stringify(at));
      return at.record;
    },
    close: async () => { assert.deepEqual(broken, []); await context.close(); },
  };
}
const said = "The door opens without a sound.";

test("typed words go without a recording, with their picture, and Record stays the largest control in its place", { skip, timeout: 240_000 }, async () => {
  const g = await gaia();
  const p = await phone(g);
  try {
    await p.open();
    await p.picture("door.png");
    assert.equal(await p.page.locator(".send").isDisabled(), true, "a picture with no words does not go alone");
    await p.write(said);
    await p.stands();
    await p.shot("1-a-message-to-send");
    await p.send();
    await p.until(() => g.takesOf().length === 1, "gaia has it");
    const [take] = g.takesOf();
    assert.deepEqual([g.message(take).text, g.message(take).pictures.length, "voice" in g.message(take)], [said, 1, false]);
    await p.says(new RegExp(`Your message of .*Arrived whole on gaia as take ${take}\\. Mia has not read it yet`));
    assert.equal((await p.seen()).record, "Record");
    assert.equal(await p.typed(), "");
    const card = p.page.locator(`[data-key="take:${take}"]`);
    await p.until(async () => await card.count() === 1, "it is in the conversation");
    assert.match(await card.textContent(), new RegExp(`written ${take}.*${said}`));
    assert.equal((await card.textContent()).split(said).length, 2, "its words stand once");
    assert.doesNotMatch(await card.textContent(), /Typed with it|no transcript/);
    await p.shot("2-a-message-in-the-conversation");
    await p.close();
  } finally { g.close(); }
});

test("a message sent while gaia is away waits on the phone, outlives a reload, and goes once", { skip, timeout: 240_000 }, async () => {
  const g = await gaia();
  const p = await phone(g);
  try {
    await p.open();
    await p.write(said);
    g.leave(true);
    await p.send();
    await p.says(/Your message of .*Safe on this phone, whole\. gaia does not answer/);
    await p.shot("3-a-message-waits");
    g.leave(false);
    await p.page.reload();
    await p.until(() => g.takesOf().length === 1, "gaia has it");
    await p.go(8);
    assert.deepEqual([g.takesOf().length, g.message(g.takesOf()[0]).text], [1, said]);
    await p.close();
  } finally { g.close(); }
});

test("a recording without sound is said at once, and the person says what goes instead", { skip, timeout: 240_000 }, async () => {
  const g = await gaia();
  const p = await phone(g, { mic: "silent" });
  try {
    const place = await p.stands();
    await p.open();
    await p.write(said);
    await p.picture("door.png");
    await p.record();
    await p.live();
    await p.go(3);
    await p.record();
    await p.asks(/^No sound\. Your recording of .* holds 7 seconds without sound\. Perhaps a call took the microphone\.\s+Shall what you wrote go without it\? If you do nothing, gaia puts the recording in the conversation in a few minutes\./);
    assert.deepEqual(await p.answers(), ["Send what I wrote", "Record again", "Leave it in the box"]);
    assert.deepEqual([g.takesOf(), await p.typed()], [[], said], "nothing goes by itself, and the words are in the box again");
    assert.deepEqual(await p.stands(), place, "Record stands where it was");
    await p.shot("4-no-sound-asks");

    // The question is there again after a reload, and leaving it keeps the words.
    await p.page.reload();
    await p.asks(/holds 7 seconds without sound/);
    await p.answer("Leave it in the box");
    await p.until(() => g.uploads()[0]?.state === "aside", "gaia puts the sound aside");
    assert.deepEqual([(await p.seen()).instead, await p.typed(), g.takesOf()], ["", said, []]);

    // Recorded again, the words go with the new one. Without sound again, they go alone when the person says so.
    await p.record();
    await p.live();
    await p.go(2);
    await p.record();
    await p.asks(/without sound/);
    await p.answer("Send what I wrote");
    await p.until(() => g.takesOf().length === 1, "gaia has the words");
    const sent = g.message(g.takesOf()[0]);
    assert.deepEqual([sent.text, sent.pictures.length, "voice" in sent], [said, 1, false]);
    await p.until(() => g.uploads().filter((one) => one.state === "aside").length === 2, "and neither silent recording is a take");
    assert.deepEqual([(await p.seen()).instead, await p.typed()], ["", ""]);
    await p.close();
  } finally { g.close(); }
});

test("nobody answers: the recording without sound becomes a take, and what was typed stays in the box", { skip, timeout: 240_000 }, async () => {
  const g = await gaia();
  const p = await phone(g, { mic: "silent" });
  try {
    await p.open();
    await p.write(said);
    await p.record();
    await p.live();
    await p.go(2);
    await p.record();
    await p.asks(/without sound/);
    await g.app.recoverParts({ now: Date.now() + 3_600_000 });
    assert.equal(g.takesOf().length, 1);
    await p.until(async () => !(await p.seen()).instead, "the question ends", 40);
    assert.equal(await p.typed(), said);
    assert.equal(g.message(g.takesOf()[0]).text, "");
    await p.close();
  } finally { g.close(); }
});

test("a recording without sound and with no words offers no picture alone; with Orpheus the sound itself can go", { skip, timeout: 240_000 }, async () => {
  const g = await gaia();
  const p = await phone(g, { mic: "silent" });
  try {
    await p.open();
    await p.picture("door.png");
    await p.record();
    await p.live();
    await p.go(2);
    await p.record();
    await p.asks(/without sound.*\s+What you added is still in the box\. If you do nothing/);
    assert.deepEqual(await p.answers(), ["Record again"]);
    await p.mic("sound");
    await p.answer("Record again");
    await p.live();
    assert.equal((await p.seen()).instead, "");
    await p.go(2);
    await p.record();
    await p.until(() => g.takesOf().length === 1, "the new one is a take");
    assert.equal(g.message(g.takesOf()[0]).pictures.length, 1, "with the picture");
    await p.close();

    const o = await phone(g, { place: g.orpheus, mic: "silent" });
    await o.open();
    await o.write(said);
    await o.record();
    await o.live();
    await o.go(2);
    await o.record();
    await o.asks(/without sound/);
    assert.deepEqual(await o.answers(), ["Send what I wrote", "Send the sound as it is", "Record again", "Leave it in the box"]);
    await o.stands();
    await o.shot("5-orpheus-no-sound");
    await o.answer("Send the sound as it is");
    await o.until(() => g.takesOf(g.orpheus).length === 1, "Orpheus has it");
    const [take] = g.takesOf(g.orpheus);
    assert.deepEqual([g.has(take, `${take}.m4a`, g.orpheus), g.message(take, g.orpheus).text], [true, said]);
    await o.close();
  } finally { g.close(); }
});

test("a microphone that is refused, gives nothing, or is cut is said on the page within seconds, and leaves a line on gaia", { skip, timeout: 240_000 }, async () => {
  const g = await gaia();
  const p = await phone(g, { mic: "refused" });
  const kinds = () => g.told().map((one) => one.kind);
  try {
    await p.record();
    await p.says(/Nothing was recorded\. This phone refused the microphone \(NotAllowedError: The request is not allowed by the user agent\)\. Perhaps a call took it/);
    await p.until(() => kinds().includes("microphone-refused"), "gaia is told");
    assert.equal((await p.seen()).instead, "", "with nothing typed, there is nothing to ask");

    // With words in the box, the same sentence asks, and gaia learns of it once the network is back.
    await p.open();
    await p.write(said);
    await p.mic("no-recorder");
    g.leave(true);
    await p.record();
    await p.asks(/^Nothing was recorded\. This browser refused to record \(NotSupportedError: mimeType is not supported\)\.\s+Shall what you wrote go without it\?$/m);
    assert.deepEqual(await p.answers(), ["Send what I wrote", "Record again", "Leave it in the box"]);
    await p.stands();
    await p.shot("6-refused-asks");
    await p.open();
    await p.stands();
    await p.shot("6-refused-asks-box-open");
    assert.ok(!kinds().includes("recorder-refused"));
    g.leave(false);
    await p.page.evaluate(() => window.dispatchEvent(new Event("online")));
    await p.until(() => kinds().includes("recorder-refused"), "the line kept on the phone arrives");

    await p.mic("no-start");
    await p.answer("Record again");
    await p.asks(/The recorder did not start \(InvalidStateError/);
    await p.answer("Leave it in the box");
    assert.deepEqual([(await p.seen()).instead, await p.typed()], ["", said]);

    // The recorder runs and gives no byte, as on December 28.
    await p.mic("nothing");
    await p.record();
    await p.live();
    await p.says(/No sound\. Nothing has come from the microphone in \d seconds\. Perhaps a call took it/, 8);
    await p.shot("7-nothing-comes");
    await p.until(() => kinds().includes("no-bytes"), "gaia is told while it runs");
    await p.record();
    await p.asks(/Nothing was recorded\. In 0:\d+ the microphone gave this page nothing\. Perhaps a call took it\./);
    await p.until(() => kinds().includes("empty-at-stop"), "gaia is told at Stop too");
    await p.answer("Leave it in the box");

    // The track is muted while the call holds it, and comes back.
    await p.mic("muted");
    await p.record();
    await p.live();
    await p.says(/Mic is taken\. Perhaps a call took it/, 3);
    await p.page.evaluate(() => { window.__track.muted = false; window.__track.dispatchEvent(new Event("unmute")); });
    await p.until(async () => !/Mic is taken/.test((await p.seen()).says), "it is taken back");
    assert.ok(kinds().includes("track-muted"));
    await p.record();
    await p.asks(/Nothing was recorded/);
    assert.deepEqual(g.takesOf(), []);
    await p.close();
  } finally { g.close(); }
});

test("a phone that never answers for the microphone does not hold the page: it says so, and Record is there again", { skip, timeout: 240_000 }, async () => {
  const g = await gaia();
  const p = await phone(g, { mic: "waits" });
  try {
    await p.record();
    await p.says(/This phone has not given the microphone yet/, 12);
    await p.says(/Nothing was recorded\. This phone did not give the microphone/, 50);
    assert.equal((await p.seen()).record, "Record");
    await p.until(() => g.told().some((one) => one.kind === "microphone-silent"), "gaia is told");
    await p.mic("sound");
    await p.record();
    await p.live();
    await p.go(2);
    await p.record();
    await p.until(() => g.takesOf().length === 1, "the next one is a take");
    await p.close();
  } finally { g.close(); }
});

// What happened on a phone on December 28: the file had stayed in the box, and nothing said so.
test("a sound file is chosen, a recording is made and sent: the file goes with it, to Mia and to Orpheus", { skip, timeout: 240_000 }, async () => {
  const g = await gaia(), file = sound("said.m4a", TONE);
  try {
    for (const place of [EPISODE, g.orpheus]) {
      const p = await phone(g, { place }), name = place === EPISODE ? "Mia" : "Orpheus";
      await p.open();
      await p.file("the melody.m4a", file, "audio/mp4");
      assert.equal(await p.added(), "1 added");
      await p.stands();
      await p.shot(`10-a-file-in-the-box-${name}`);
      // The page is closed and opened again before the recording.
      await p.go(2);
      await p.page.reload();
      await p.until(async () => (await p.seen()).record === "Record" && await p.added() === "1 added", "the file is still in the box");
      await p.record();
      await p.live();
      await p.go(2);
      await p.record();
      await p.until(() => g.takesOf(place).length === 1, "the recording is a take");
      const [take] = g.takesOf(place), kept = g.message(take, place);
      assert.deepEqual([kept.sounds.map((one) => [one.path, one.name]), g.has(take, `${take}.m4a`, place), g.has(take, "sounds/1.m4a", place)], [[["sounds/1.m4a", "the melody.m4a"]], true, true]);
      assert.match(g.wake(take, place), /the melody\.m4a/);
      assert.match(g.wake(take, place), /sounds\/1\.m4a/);
      assert.equal(await p.added(), "Add", "nothing of it stays in the box");
      await p.until(async () => /is in the (?:episode|conversation), with 1 sound file\./.test(await p.page.locator("#resultHead").textContent()), "the page says that the file went with it");
      const card = p.page.locator(`[data-key="take:${take}"]`);
      await p.until(async () => /♪ the melody\.m4a.*Heard in this file/s.test(await card.textContent().catch(() => "")), "their message shows the file");
      await p.shot(`11-a-file-with-a-recording-${name}`);
      await p.close();
    }
  } finally { g.close(); }
});

test("a sound file goes as if it had just been said, or with the message, to Mia and to Orpheus", { skip, timeout: 240_000 }, async () => {
  const g = await gaia(), song = sound("A song.mp3", TONE), memo = sound("memo.wav", TONE);
  try {
    for (const place of [EPISODE, g.orpheus]) {
      const p = await phone(g, { place }), name = place === EPISODE ? "Mia" : "Orpheus";
      await p.open();
      await p.file("A song.mp3", song, "audio/mpeg");
      await p.shot(`8-a-file-${name}`);
      await p.go(2); // gaia has it with the message by now, and it must not go twice
      await p.sendNow();
      await p.until(() => g.takesOf(place).length === 1, "it is a take");
      const [take] = g.takesOf(place);
      assert.deepEqual([g.message(take, place).sounds ?? [], g.has(take, "sounds", place), await p.added()], [[], false, "Add"]);
      assert.deepEqual([g.has(take, `${take}.mp3`, place), g.has(take, `transcription_${take}_EN.txt`, place), g.message(take, place).voice.file.name], [true, true, "A song.mp3"]);
      await p.says(new RegExp(`Your sound file A song\\.mp3.*${name} has not heard it yet`));

      await p.open();
      await p.file("memo.wav", memo, "audio/wav");
      await p.write("Is it the same melody?");
      await p.send();
      await p.until(() => g.takesOf(place).length === 2, "the message is there");
      const second = g.takesOf(place)[1], kept = g.message(second, place);
      assert.deepEqual([kept.text, "voice" in kept, kept.sounds[0].name, g.has(second, "sounds/1.wav", place)], ["Is it the same melody?", false, "memo.wav", true]);
      const card = p.page.locator(`[data-key="take:${second}"]`);
      await p.until(async () => /Heard in this file/.test(await card.textContent().catch(() => "")), "its words are on the card, apart");
      assert.match(await card.textContent(), /Is it the same melody\?.*♪ memo\.wav.*Heard in this fileLa la, the door\./s);
      assert.match(await p.page.locator(`[data-key="take:${take}"]`).textContent(), /from the sound file A song\.mp3/);
      await p.shot(`9-sound-files-${name}`);
      await p.close();
    }
  } finally { g.close(); }
});

test("a file without sound is refused in words, and what was typed is in the box again", { skip, timeout: 240_000 }, async () => {
  const g = await gaia();
  const p = await phone(g);
  try {
    await p.open();
    await p.write(said);
    await p.file("empty.m4a", sound("silent.m4a", NOTHING), "audio/mp4");
    await p.until(async () => /^empty\.m4a was not taken: this file holds 7 seconds without sound\.$/.test(await p.note()), "the box says why");
    assert.deepEqual([g.takesOf(), await p.typed(), await p.added()], [[], said, "1 added"]);
    // Sent now, before gaia could look at it.
    g.leave(true);
    await p.file("empty.m4a", sound("silent.m4a", NOTHING), "audio/mp4");
    await p.sendNow();
    g.leave(false);
    await p.says(/empty\.m4a was not sent: this file holds 7 seconds without sound\. What you wrote is in the box again\./);
    assert.deepEqual([g.takesOf(), await p.typed()], [[], said]);
    await p.close();
  } finally { g.close(); }
});

test("on a wide screen the question stands with the controls, and nothing is wider than its part", { skip, timeout: 240_000 }, async () => {
  const g = await gaia();
  const p = await phone(g, { mic: "silent", wide: true });
  try {
    const place = await p.stands();
    await p.open();
    await p.write(said);
    await p.stands();
    await p.shot("1-a-message-to-send");
    await p.record();
    await p.live();
    await p.go(2);
    await p.record();
    await p.asks(/without sound/);
    assert.deepEqual(await p.stands(), place);
    await p.shot("4-no-sound-asks");
    await p.close();
  } finally { g.close(); }
});
