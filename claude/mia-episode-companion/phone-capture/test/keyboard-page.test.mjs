// A keyboard in a conversation with a companion for music (jgwill/Miadi#1524, rispecs/companion-page/companion-page.spec.md,
// "The keyboard"). The real page against the real service, with invented notes: in WebKit on a phone, where a page gets no
// MIDI, and in Chrome on a wide screen, where a stand-in answers for the cable. Skipped without @miadi/orpheus-keyboard, and
// each browser where Playwright has none (PHONE_CAPTURE_PLAYWRIGHT, as in circle.test.mjs). KEYBOARD_SHOTS=<folder> keeps
// pictures.
import { after, describe, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { CaptureService, ConcatSegmentJoiner, FileImportDriver, resolveConfig } from "@miadi/capture-service";
import { createApp } from "../server.mjs";
import { createConversation } from "../../scripts/companion-place.mjs";
import { messageLines, takeMessage, withMessage } from "../../scripts/take-message.mjs";

Object.assign(process.env, { MIADI_DECISIONS_DIR: mkdtempSync(join(tmpdir(), "keyboard-decisions-")), MIADI_MIA_DECIDE: "0", MIADI_KEEP_POSTED: "off", MIADI_ETC: "/nonexistent", MIADI_LAND_FILES: "off" });
delete process.env.MIADI_ORPHEUS_PERSON;

const installed = (() => { try { return existsSync(fileURLToPath(import.meta.resolve("@miadi/orpheus-keyboard"))); } catch { return false; } })();
const pw = (() => {
  for (const from of [process.env.PHONE_CAPTURE_PLAYWRIGHT, fileURLToPath(new URL("..", import.meta.url))].filter(Boolean)) {
    try { return createRequire(join(from, "package.json"))("@playwright/test"); } catch { /* next */ }
  }
  return null;
})();
const none = installed ? false : "no @miadi/orpheus-keyboard here", SHOTS = process.env.KEYBOARD_SHOTS || "";
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const browsers = {
  webkit: none ? null : await pw?.webkit.launch().catch(() => null), chrome: none ? null : await pw?.chromium.launch({ channel: "chrome" }).catch(() => null),
};
after(async () => { for (const one of Object.values(browsers)) await one?.close(); });
const without = (name) => none || (browsers[name] ? false : `no ${name} for Playwright here`);

const EPISODE = "2027-01-01-episode-911-the-keyboard-room", CEREMONY = "55555555-830b-4716-881f-000000000911";
// An invented file with no note.
const MIDI = Buffer.from("4d546864000000060000000101e04d54726b0000000400ff2f00", "hex");

async function gaia(t) {
  const base = mkdtempSync(join(tmpdir(), "keyboard-page-")), chronicleRoot = join(base, "chronicle"), root = join(chronicleRoot, EPISODE), asked = [];
  mkdirSync(join(root, "ceremonies", CEREMONY), { recursive: true });
  mkdirSync(join(base, "listeners"));
  writeFileSync(join(root, "episode.yaml"), "episode: 911\n");
  const orpheus = createConversation(root, { ceremony: CEREMONY, companion: "orpheus", people: [{ name: "Ada" }], at: new Date(2027, 0, 1, 14, 0) }).path;
  const service = new CaptureService({
    config: resolveConfig({}, { port: 8799, host: "127.0.0.1", takesDir: join(base, "takes"), driver: "file-import", publicBaseUrl: "http://gaia.invalid", chronicleRoot, mwApiUrl: "http://wheel.invalid", language: "en" }),
    driver: new FileImportDriver(), joiner: new ConcatSegmentJoiner(), registryClient: { register: async (record) => ({ ok: true, id: record.id ?? "capture:stub" }) },
    transcriber: { name: "stub", async transcribe(path) { asked.push(path); return { transcription: "words", translation: "words", model: "stub", language: "en" }; } },
  });
  const app = createApp({ service, chronicleRoot, uploadsDir: join(base, "uploads"), repliesDir: join(base, "replies"), listenerDir: join(base, "listeners"), recoverEveryMs: 0, defaultEpisode: EPISODE, askMiadi: async () => null, openCompanion: async ({ takes }) => ({ state: "starting", takes }), log: () => {} });
  const server = createServer(app);
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  t.after(() => { server.close(); server.closeAllConnections(); });
  const captures = join(chronicleRoot, orpheus, "captures");
  return {
    orpheus, asked, captures, url: `http://localhost:${server.address().port}`,
    takes: () => (existsSync(captures) ? readdirSync(captures).filter((name) => /^\d{12}$/.test(name)).sort() : []),
    sent: (take) => takeMessage(join(chronicleRoot, orpheus), take),
  };
}
const thread = async (g, place) => (await fetch(`${g.url}/api/thread?episode=${encodeURIComponent(place)}`)).json();

test("without the keyboard's package the page is as it was, and offers none", { skip: installed && "the package is here" }, async (t) => {
  const g = await gaia(t);
  assert.equal("keyboard" in await thread(g, g.orpheus), false);
  assert.equal((await fetch(`${g.url}/lib/orpheus-keyboard/index.js`)).status, 404);
  assert.match(await (await fetch(`${g.url}/`)).text(), /id="playKeys" slot="add" type="button" hidden/);
});

test("the keyboard is offered with a companion for music, and its files are served and nothing beside them", { skip: none }, async (t) => {
  const g = await gaia(t);
  assert.deepEqual([(await thread(g, g.orpheus)).keyboard, "keyboard" in await thread(g, EPISODE)], [true, false]);
  const wanted = ["orpheus-keyboard/index.js"], seen = new Set();
  while (wanted.length) {
    const file = wanted.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    const answer = await fetch(`${g.url}/lib/${file}`);
    assert.deepEqual([file, answer.status, answer.headers.get("content-type")], [file, 200, "text/javascript; charset=utf-8"]);
    for (const [, from] of (await answer.text()).matchAll(/^(?:import|export)[^'"]*?from ['"]([^'"]+)['"]/gm)) {
      wanted.push(from === "@miadi/orpheus-core/played-take" ? "orpheus-core/played-take.js" : from.replace("./", `${file.split("/")[0]}/`));
    }
  }
  assert.ok(seen.has("orpheus-core/midi-events.js") && seen.size > 6, [...seen].join(" "));
  for (const path of ["orpheus-keyboard/package.json", "orpheus-core/..%2fpackage.json", "orpheus-core/nothing.js", "orpheus-core/index.d.ts"]) assert.equal((await fetch(`${g.url}/lib/${path}`)).status, 404, path);
});

test("a MIDI file is measured and transcribed by nobody, and is no spoken recording", { skip: none }, async (t) => {
  const g = await gaia(t), at = (path, init) => fetch(`${g.url}/api/${path}`, { method: "POST", ...init });
  const added = await (await at("messages/m1abcdef-0123456789/sounds?name=a.mid", { body: MIDI })).json();
  assert.deepEqual([added.success, added.sound?.type, "seconds" in (added.sound ?? {})], [true, "audio/midi", false]);
  const said = await at(`takes?episode=${encodeURIComponent(g.orpheus)}&file=a.mid`, { headers: { "content-type": "audio/midi" }, body: MIDI });
  assert.deepEqual([said.status, /add it to your message instead/.test(await said.text()), g.takes(), g.asked], [415, true, [], []]);
});

const SAYS = { phone: { viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true }, wide: { viewport: { width: 1280, height: 800 } } };
const CABLE = () => {
  const port = { id: "1", name: "Invented Keys 25", state: "connected" };
  navigator.requestMIDIAccess = async () => ({ inputs: new Map([["1", port]]), onstatechange: null });
  window.press = (...data) => port.onmidimessage?.({ data: Uint8Array.from(data), timeStamp: performance.now() });
};
// A microphone that gives nothing, and says when it is asked for what the keyboard did at that moment.
const MICROPHONE = () => {
  const track = Object.assign(new EventTarget(), { readyState: "live", muted: false, stop() {} });
  const getUserMedia = async () => { const keys = document.querySelector("orpheus-keyboard"); window.atMicrophone = keys && { paused: keys.hasAttribute("paused"), active: keys.active }; return { getTracks: () => [track], getAudioTracks: () => [track] }; };
  if (window.MediaDevices) MediaDevices.prototype.getUserMedia = getUserMedia;
  window.MediaRecorder = class { static isTypeSupported() { return true; } constructor() { this.mimeType = "audio/mp4"; this.state = "inactive"; } start() { this.state = "recording"; } stop() { this.state = "inactive"; setTimeout(() => this.onstop?.(), 10); } };
};
async function open(t, g, name, { screen = "phone", place = g.orpheus, before = null } = {}, again = 3) {
  const context = await browsers[name].newContext(SAYS[screen]), page = await context.newPage(), broken = [];
  page.setDefaultTimeout(60_000); // a busy host
  page.on("pageerror", (error) => broken.push(error.message));
  await context.addInitScript(MICROPHONE);
  if (before) await context.addInitScript(before);
  try { await page.goto(`${g.url}/?episode=${encodeURIComponent(place)}&play=0`); } catch (error) {
    await context.close();
    if (!again || !/Page crashed/.test(error.message)) throw error; // WebKit's graphics on a busy host, as in beat-page.test.mjs
    return open(t, g, name, { screen, place, before }, again - 1);
  }
  t.after(async () => { await context.close(); assert.deepEqual(broken, []); });
  await page.waitForFunction(() => document.getElementById("record").textContent === "Record" && !document.getElementById("record").disabled);
  const box = page.locator("companion-extras"), keys = page.locator("orpheus-keyboard"), touch = (one) => (screen === "phone" ? one.tap() : one.click());
  const button = (says, within = keys) => within.getByRole("button", { name: says, exact: true });
  return {
    page, box, keys, button, touch,
    plus: () => touch(box.locator(".plus")),
    keyboard: async () => { await touch(box.locator(".plus")); await touch(page.getByRole("button", { name: "Play a keyboard" })); await keys.locator(".key").first().waitFor(); },
    act: (says) => touch(button(says)),
    play: async (...notes) => { for (const note of notes) { await touch(keys.locator(`[data-note="${note}"]`)); await page.waitForTimeout(40); } },
    says: (words) => page.waitForFunction((words) => new RegExp(words).test(document.querySelector("orpheus-keyboard").shadowRoot.querySelector(".say").textContent), words),
    saySeen: () => page.evaluate(() => { const say = document.querySelector("orpheus-keyboard").shadowRoot.querySelector(".say").getBoundingClientRect(), stage = document.getElementById("stage").getBoundingClientRect(); return say.height > 0 && say.top >= stage.top && say.bottom <= stage.bottom; }),
    inSight: (selector) => page.evaluate((selector) => { const { top, bottom, left, right } = document.querySelector(selector).getBoundingClientRect(); return top >= 0 && left >= 0 && bottom <= innerHeight + 1 && right <= innerWidth + 1; }, selector),
    shot: (what) => SHOTS && page.screenshot({ path: join(SHOTS, `page-${name}-${screen}-${what}.png`) }),
  };
}

describe("on a phone, in a browser that gives no MIDI", { skip: without("webkit") }, () => {
  test("a person plays, adds the take to their words, and Orpheus is told of a MIDI file with the notes they played", async (t) => {
    const g = await gaia(t), p = await open(t, g, "webkit");
    await p.plus();
    await p.shot("1-in-the-box");
    await p.touch(p.page.getByRole("button", { name: "Play a keyboard" }));
    await p.keys.locator(".key").first().waitFor();
    assert.match(await p.keys.locator(".line.cable").innerText(), /gives a page no access to MIDI.*The keys on the screen play\./s);
    assert.deepEqual([await p.inSight("#record"), await p.inSight("orpheus-keyboard"), await p.box.locator(".panel").isVisible()], [true, true, false], "Record stays, and the box is out of the way");
    await p.shot("2-the-keyboard");
    await p.act("Start a take");
    await p.play(60, 64, 67, 72);
    await p.act("End the take");
    await p.says("4 notes");
    assert.equal(await p.saySeen(), true, "what the take waits for is read without scrolling");
    await p.shot("3-a-take");
    // Closed by mistake, the take is still there.
    await p.touch(p.page.locator("#shownClose"));
    assert.equal(await p.page.locator("#shown").isVisible(), false);
    await p.keyboard();
    await p.act("Add it to my message");
    await p.says("It is in your message");
    assert.equal(await p.saySeen(), true);
    await p.shot("4-added");
    assert.equal(await p.box.locator(".plus span").textContent(), "1 added");
    await p.touch(p.page.locator("#shownClose"));
    await p.plus();
    await p.box.locator("textarea").fill("This is the phrase for the second part.");
    await p.shot("5-with-words");
    await p.touch(p.box.locator(".send"));
    for (let i = 0; i < 200 && !g.takes().length; i += 1) await p.page.waitForTimeout(100);
    const [take] = g.takes(), message = g.sent(take), [midi] = message.sounds;
    assert.deepEqual([message.text, message.sounds.length, midi.midi, /^keyboard-take-\d{6}\.mid$/.test(midi.name)], ["This is the phrase for the second part.", 1, true, true]);
    assert.deepEqual(notesOn(readFileSync(midi.path)), [60, 64, 67, 72]);
    assert.deepEqual(g.asked, [], "nobody was asked to write its words");
    const wake = messageLines(message, { hearsSound: true }).join("\n");
    assert.match(wake, /^MIDI file sent with the message: keyboard-take-\d{6}\.mid\. It holds notes and no sound\./m);
    assert.ok(wake.includes(`notes (read every one with music.mjs notes, on this host only): ${midi.path}`), wake);
    assert.equal(withMessage("x", message), "x\n\n[MIDI file attached to the message]");
    const link = p.page.locator(`[data-key="take:${take}"] a.midi`);
    await link.waitFor();
    assert.equal(await p.page.locator(`[data-key="take:${take}"] audio`).count(), 0);
    const file = await fetch(new URL(await link.getAttribute("href"), `${g.url}/`));
    assert.deepEqual([file.status, file.headers.get("content-type"), Buffer.from(await file.arrayBuffer()).equals(readFileSync(midi.path))], [200, "audio/midi", true]);
    await p.shot("6-in-the-conversation");
    if (process.env.KEYBOARD_KEEP) writeFileSync(process.env.KEYBOARD_KEEP, readFileSync(midi.path));
  });

  test("while they record the keys wait, and the take they were playing is kept", async (t) => {
    const g = await gaia(t), p = await open(t, g, "webkit");
    await p.keyboard();
    await p.act("Start a take");
    await p.play(62);
    await p.touch(p.page.locator("#record"));
    await p.page.waitForFunction(() => document.getElementById("record").textContent === "Stop & send");
    assert.deepEqual(await p.page.evaluate(() => atMicrophone), { paused: true, active: false }, "silent before the microphone is asked for");
    await p.says("You are recording\\. The keys wait");
    await p.play(64);
    assert.deepEqual(await p.keys.evaluate((one) => [one.take.notes, one.taking, one.active]), [1, false, false]);
    await p.shot("7-recording");
  });

  test("with a companion that hears no music there is no keyboard", async (t) => {
    const g = await gaia(t), p = await open(t, g, "webkit", { place: EPISODE });
    await p.plus();
    assert.equal(await p.box.getByRole("button", { name: "Add a sound file" }).isVisible(), true);
    assert.equal(await p.page.locator("#playKeys").isVisible(), false);
  });
});

describe("on a computer, with a keyboard plugged in", { skip: without("chrome") }, () => {
  test("what is played by cable is heard, kept with how hard each key was pressed, and added", async (t) => {
    const g = await gaia(t), p = await open(t, g, "chrome", { screen: "wide", before: CABLE });
    await p.keyboard();
    await p.act("Connect a MIDI keyboard");
    await p.page.waitForFunction(() => /Invented Keys 25 is connected/.test(document.querySelector("orpheus-keyboard").shadowRoot.querySelector(".line").textContent));
    await p.act("Start a take");
    await p.page.evaluate(() => { press(0x90, 48, 50); press(0x90, 55, 70); press(0x90, 64, 120); });
    await p.shot("1-by-cable");
    await p.page.evaluate(() => { for (const note of [48, 55, 64]) press(0x80, note, 0); });
    await p.act("End the take");
    await p.act("Add it to my message");
    await p.says("It is in your message");
    assert.equal(await p.box.locator(".plus span").textContent(), "1 added");
    assert.equal(await p.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  });

  test("the On-the-go mode puts the keyboard away, where a cable would still sound, and keeps the take", async (t) => {
    const g = await gaia(t), p = await open(t, g, "chrome", { screen: "wide", before: CABLE });
    await p.keyboard();
    await p.act("Connect a MIDI keyboard");
    await p.page.waitForFunction(() => /is connected/.test(document.querySelector("orpheus-keyboard").shadowRoot.querySelector(".line").textContent));
    await p.act("Start a take");
    const played = await p.page.evaluate(() => { window.keys = document.querySelector("orpheus-keyboard"); press(0x90, 60, 80); press(0x80, 60, 0); document.getElementById("onTheGoOpen").click(); press(0x90, 62, 80); return [document.documentElement.getAttribute("mode"), keys.isConnected, keys.taking, keys.active, keys.take.notes]; });
    assert.deepEqual(played, ["on-the-go", false, false, false, 1]);
  });

  test("closed while a take is played, the keyboard comes back with that take, and offers no tab of its own", async (t) => {
    const g = await gaia(t), p = await open(t, g, "chrome", { screen: "wide" });
    await p.keyboard();
    await p.act("Start a take");
    await p.play(60);
    await p.page.keyboard.press("Escape");
    assert.deepEqual([await p.page.locator("#shown").isVisible(), await p.page.locator("orpheus-keyboard").count()], [false, 0]);
    await p.keyboard();
    await p.says("1 note\\.");
    assert.equal(await p.page.locator("#shownOut").isVisible(), false, "it has no tab of its own");
  });
});

/** The keys pressed in a file of one track with no running status, as the package writes it. */
function notesOn(bytes) {
  const notes = [];
  for (let at = 22; at < bytes.length;) {
    while (bytes[at] & 0x80) at += 1;
    at += 1;
    if (bytes[at] === 0xff) { let length = 0, i = at + 2; do length = (length << 7) | (bytes[i] & 0x7f); while (bytes[i++] & 0x80); at = i + length; continue; }
    if ((bytes[at] & 0xf0) === 0x90 && bytes[at + 2]) notes.push(bytes[at + 1]);
    at += 3;
  }
  return notes;
}
