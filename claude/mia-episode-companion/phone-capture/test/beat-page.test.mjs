// "Find the beat" in the page (rispecs/companion-page/companion-page.spec.md, jgwill/miadi-orchestration-kit#300): the real
// page in WebKit, on a phone and on a tablet, against the real service, which measures an invented tune and plays its clicks.
// A stand-in answers for jamai-core. Skipped without Playwright (PHONE_CAPTURE_PLAYWRIGHT, as in circle.test.mjs), without
// ffmpeg or without a built Miadi checkout. BEAT_SHOTS=<folder> keeps pictures.
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { CaptureService, ConcatSegmentJoiner, FileImportDriver, resolveConfig } from "@miadi/capture-service";
import { bare, dir, loose, none, notes, skip as noMusic, standIn } from "../../../orpheus-companion/music/stand-in.mjs";
import { createApp } from "../server.mjs";
import { invitePerson } from "../../scripts/companion-place.mjs";

const stateDir = mkdtempSync(join(tmpdir(), "beat-page-state-"));
Object.assign(process.env, { MIADI_MIA_COMPANION_STATE_DIR: stateDir, MIADI_MIA_COMPANION_PERSON_NAME: "Ada", MIADI_MIA_COMPANION_PERSON_LOGIN: "ada@tail.example" });
delete process.env.MIADI_ACCOUNT_TOKEN;

const pw = (() => {
  for (const from of [process.env.PHONE_CAPTURE_PLAYWRIGHT, fileURLToPath(new URL("..", import.meta.url))].filter(Boolean)) {
    try { return createRequire(join(from, "package.json"))("@playwright/test"); } catch { /* next */ }
  }
  return null;
})();
const skip = pw ? noMusic : "no Playwright: set PHONE_CAPTURE_PLAYWRIGHT";
const SHOTS = process.env.BEAT_SHOTS || "";
const PHONE = { viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true }, TABLET = { ...PHONE, viewport: { width: 820, height: 1106 } };
const EPISODE = "2026-12-25-episode-906-beat-fixture", CEREMONY = "102cc0f1-d313-461e-878f-ca67ee592513";
const PLACE = `${EPISODE}/ceremonies/${CEREMONY}/companion/2612251335-orpheus`, TAKE = "261225140100";
const who = (name) => ({ "tailscale-user-login": `${name}@tail.example`, "x-forwarded-for": "100.64.0.9", "x-forwarded-host": "gaia.example:8443" });

// Notes at 100 a minute for half a minute, so that a touch on a busy host is answered while they play.
const long = (file) => notes(file, Array.from({ length: 50 }, (_, i) => 1 + i * 0.6), 32);
const waltz = (after) => `(tool, { json_out }) => {
  const beats = [0, 1, 2, 3, 4, 5, 6].map((i) => i * 0.6 + 0.014);
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ${after});
  writeFileSync(json_out, JSON.stringify({ beats, downbeats: [beats[0], beats[3], beats[6]], bpm: 100, first_bar_s: 0, beats_per_bar_median: 3, warnings: [] }));
  return { content: [{ type: "text", text: "read" }] };
}`;

async function gaia(t, name, { make = long, after = 0, server = true } = {}) {
  const base = join(dir, `page-${name}`), chronicleRoot = join(base, "chronicle"), root = join(chronicleRoot, PLACE), folder = join(root, "captures", TAKE);
  mkdirSync(folder, { recursive: true }); mkdirSync(join(base, "tmp"));
  writeFileSync(join(chronicleRoot, EPISODE, "episode.yaml"), "episode: 906\n");
  writeFileSync(join(chronicleRoot, EPISODE, "ceremonies", CEREMONY, "notes.md"), "**Participants:** Ada\n");
  writeFileSync(join(root, "conversation.json"), JSON.stringify({ schema: "miadi.companion-conversation.v1", id: "2612251335-orpheus", companion: "orpheus", people: [{ name: "Ada" }], at: "2026-12-24T10:00:00.000Z", host: "gaia" }));
  invitePerson(root, { login: "grace@tail.example", name: "Grace", since: "2026-12-25T18:00:00.000Z" });
  writeFileSync(join(folder, "capture.json"), JSON.stringify({ storedAt: "2026-12-25T19:01:00.000Z", audio: { filename: `${TAKE}.wav` } }));
  writeFileSync(join(folder, "transcript.md"), "A tune.\n");
  make(join(folder, `${TAKE}.wav`));
  const config = resolveConfig({}, { port: 8799, host: "127.0.0.1", takesDir: join(base, "takes"), driver: "file-import", publicBaseUrl: "http://gaia.invalid", chronicleRoot, mwApiUrl: "http://wheel.invalid", language: "en" });
  const service = new CaptureService({ config, driver: new FileImportDriver(), joiner: new ConcatSegmentJoiner(), transcriber: null, registryClient: { register: async () => ({ ok: true, id: "capture:stub" }) } });
  const app = createApp({
    service, chronicleRoot, repliesDir: join(base, "replies"), uploadsDir: join(base, "uploads"), listenerDir: stateDir, recoverEveryMs: 0, defaultEpisode: EPISODE, log: () => {},
    askMiadi: async () => null, askAccess: async () => null, land: () => true, landAfterMs: 10, openCompanion: async ({ takes }) => ({ state: "starting", takes }),
    beatOptions: { tellAfterMs: 0, env: { ...none, TMPDIR: join(base, "tmp"), MIADI_BEAT_THIS_LOCK: `${none.MIADI_BEAT_THIS_LOCK}-page-${name}`, PATH: server ? `${bare}:${standIn(`page-${name}`, waltz(after)).root}` : bare } },
  });
  const http = createServer(app), asked = [];
  http.prependListener("request", (req) => { if (/\/beat/.test(req.url)) asked.push(`${req.method} ${req.url.split("?")[0].split("/").slice(4).join("/")}`); });
  await new Promise((done) => http.listen(0, "127.0.0.1", done));
  t.after(() => new Promise((done) => { http.close(done); http.closeAllConnections(); }));
  const url = `http://127.0.0.1:${http.address().port}`;
  for (let i = 0; server && i < 200; i += 1) { if ((await (await fetch(`${url}/api/thread?episode=${encodeURIComponent(PLACE)}`, { headers: who("ada") })).json()).findBeat) break; await new Promise((ok) => setTimeout(ok, 100)); }
  return { url, asked };
}

let browser = null;
before(async () => { if (!skip) browser = await pw.webkit.launch(); });
after(() => browser?.close());

async function open(t, b, { screen = PHONE, name = "ada", records = false, again = 2 } = {}) {
  const context = await browser.newContext({ ...screen, extraHTTPHeaders: who(name) }), page = await context.newPage(), errors = [];
  t.after(() => context.close().catch(() => {}));
  if (records) await context.addInitScript(() => { window.MediaRecorder = Object.assign(class {}, { isTypeSupported: () => true }); });
  page.setDefaultTimeout(60_000); // a busy host
  page.on("pageerror", (error) => errors.push(error.message));
  try { await page.goto(`${b.url}/?episode=${encodeURIComponent(PLACE)}&play=0`); } catch (error) {
    // WebKit's software graphics end now and then on a busy host, with any page: segfaults in swrast_dri.so in the kernel's log
    if (!again || !/Page crashed/.test(error.message)) throw error;
    return open(t, b, { screen, name, records, again: again - 1 });
  }
  await page.locator("#thread .entry").first().waitFor();
  const card = page.locator("#thread .beat"), touch = (says) => card.getByRole("button", { name: says, exact: true }).tap();
  const player = (what) => card.locator("audio").evaluate((one, what) => (what === "file" ? one.getAttribute("src").split("/").at(-1).split("?")[0] : one[what]), what);
  const says = (words) => page.waitForFunction((words) => new RegExp(words).test(document.querySelector("#thread .beat")?.innerText), words);
  const plays = async () => {
    const now = () => { const one = document.querySelector("#thread .beat audio"); return !one.paused && one.currentTime > 0.1; };
    try { await page.waitForFunction(now); } catch { assert.fail(`it does not play: ${await card.evaluate((box) => { const one = box.querySelector("audio"); return JSON.stringify({ at: one.currentTime, of: one.duration, paused: one.paused, ready: one.readyState, network: one.networkState, error: one.error?.code, src: one.src.slice(-60), says: box.innerText }); })}`); }
  };
  const past = (second) => page.waitForFunction((second) => document.querySelector("#thread .beat audio").currentTime > second, second);
  const players = () => page.evaluate(() => [...document.querySelectorAll("audio, video")].filter((one) => !one.paused).length);
  const shot = async (file) => { if (!SHOTS) return; await card.scrollIntoViewIfNeeded(); await page.screenshot({ path: join(SHOTS, `${file}.png`) }); };
  // Runs what a person does, and gives how far each of the four buttons was from its place meanwhile, in every frame.
  const moved = async (act, where = "center") => {
    await card.locator(".touches").evaluate((four, where) => {
      four.scrollIntoView({ block: "center" });
      if (where === "end") { const words = document.getElementById("words"); words.scrollTop = words.scrollHeight; }
      const tops = () => [...four.children].map((one) => Math.round(one.getBoundingClientRect().top)), first = tops(), far = first.map(() => 0);
      window.__far = far;
      (function look() { if (window.__far !== far) return; tops().forEach((top, i) => { far[i] = Math.max(far[i], Math.abs(top - first[i])); }); requestAnimationFrame(look); })();
    }, where);
    await act();
    return page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => { const far = window.__far; window.__far = null; done(far); }))));
  };
  const measure = () => page.evaluate(() => {
    const seen = [...document.querySelectorAll("#thread .beat button")].filter((one) => one.offsetParent);
    return {
      small: seen.filter((one) => one.getBoundingClientRect().height < 44 || one.getBoundingClientRect().width < 44).map((one) => one.innerText),
      bare: seen.filter((one) => !one.querySelector("svg") && !one.closest(".spans")).map((one) => one.innerText),
      wide: [document.documentElement, document.getElementById("words"), document.querySelector("#thread .beat")].filter((one) => one.scrollWidth > one.clientWidth).length,
      out: [...document.querySelectorAll("#thread .beat *")].filter((one) => one.getBoundingClientRect().right > innerWidth + 0.5).length,
    };
  });
  return { page, card, touch, player, says, plays, past, players, shot, moved, measure, errors, close: () => context.close() };
}
const STILL = [0, 0, 0, 0]; // where each of the four stood, in px
const FITS = { small: [], bare: [], wide: 0, out: 0 };

describe("find the beat, in the page", { skip, concurrency: 2 }, () => {
  test("on a phone, one touch plays the clicks over the recording, and one touch corrects them from the same place", { timeout: 280_000 }, async (t) => {
    const b = await gaia(t, "phone"), p = await open(t, b);
    assert.deepEqual([(await p.card.innerText()).trim(), await p.card.locator("audio").isVisible()], ["Find the beat", false]);
    await p.shot("phone-1-button");
    await p.touch("Find the beat");
    await p.says("I am looking for the beat of your recording");
    await p.shot("phone-2-looking");
    await p.plays();
    await p.says("100 beats a minute");
    assert.equal(await p.players(), 1);
    assert.deepEqual(await p.measure(), FITS);
    await p.shot("phone-3-beat");

    const before = await p.player("file"), at = await p.player("currentTime");
    assert.deepEqual(await p.moved(async () => { await p.touch("Half as fast"); await p.says("50 beats a minute[\\s\\S]*Set by Ada"); await p.plays(); }), STILL);
    assert.notEqual(await p.player("file"), before);
    assert.ok(await p.player("currentTime") > at, "it goes on, and not from its beginning");
    assert.equal(await p.players(), 1);
    // the recording comes to its end before gaia answers: the clicks play from its beginning
    await p.card.locator("audio").evaluate((one) => { one.currentTime = one.duration - 0.3; });
    assert.deepEqual(await p.moved(async () => { await p.touch("Twice as fast"); await p.says("100 beats a minute[\\s\\S]*Set by Ada"); await p.plays(); }, "end"), STILL, "with the words at their end");
    assert.ok(await p.player("currentTime") < 20);
    await p.shot("phone-4-set");
    for (const width of [320, 1280]) {
      await p.page.setViewportSize({ width, height: 800 });
      assert.deepEqual(await p.measure(), FITS, `at ${width} px`);
      await p.shot(`width-${width}`);
    }
    await p.page.setViewportSize(PHONE.viewport);

    // paused, a touch on "This is one" says nothing of a place: it plays
    await p.card.locator("audio").evaluate((one) => { one.pause(); one.currentTime = 4; });
    const sent = b.asked.length;
    await p.touch("This is one");
    await p.says("Touch it again on a “one”, while it plays");
    await p.past(5);
    assert.equal(b.asked.filter((line) => line === "POST beat").length, b.asked.slice(0, sent).filter((line) => line === "POST beat").length);
    assert.deepEqual(await p.moved(async () => { await p.touch("This is one"); await p.says("Set by Ada[\\s\\S]*bars of 4 beats"); await p.plays(); }), STILL);
    assert.equal(await p.players(), 1);
    assert.deepEqual(p.errors, []);
  });

  test("touched on two \"ones\" in a row, it gives the length of the bar", { timeout: 280_000 }, async (t) => {
    const b = await gaia(t, "bars"), p = await open(t, b);
    await p.touch("Find the beat");
    await p.plays();
    const lead = await p.page.evaluate(async (place) => (await (await fetch(`api/thread?episode=${encodeURIComponent(place)}`)).json()).items.find((one) => one.beat).beat.parts[0].click.lead, PLACE);
    // the finger comes down at 2.2 s of the recording and at 4.0 s: three beats of the tune
    for (const second of [2.2, 4]) await p.page.evaluate(([second, lead]) => {
      const one = document.querySelector("#thread .beat audio"), button = document.querySelector("#thread .beat .one");
      one.currentTime = second + lead;
      button.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
      button.click();
    }, [second, lead]);
    await p.says("Set by Ada[\\s\\S]*bars of 3 beats");
    assert.deepEqual(p.errors, []);
  });

  test("on a tablet, an unsure beat plays while another is looked for, and what comes does not cut it", { timeout: 280_000 }, async (t) => {
    const b = await gaia(t, "tablet", { make: loose, after: 9000 }), p = await open(t, b, { screen: TABLET, name: "grace" });
    await p.touch("Find the beat");
    await p.plays();
    await p.says("I am not sure of this beat\\.[\\s\\S]*I am looking for another one, it takes a few minutes\\.");
    assert.ok(await p.card.getByRole("button", { name: "Stop looking" }).isVisible());
    assert.deepEqual(await p.measure(), FITS);
    await p.shot("tablet-1-unsure");
    const first = await p.player("file");
    await p.card.locator("audio").evaluate((one) => { one.loop = true; });
    assert.deepEqual(await p.moved(() => p.says("Another beat is here\\.[\\s\\S]*Hear the other beat[\\s\\S]*I am not sure of the one that plays"), "end"), STILL, "another beat comes");
    assert.deepEqual([await p.player("file"), await p.player("paused")], [first, false], "what they hear goes on");
    await p.shot("tablet-2-another");
    assert.deepEqual(await p.moved(async () => { await p.touch("Hear the other beat"); await p.says("100 beats a minute[\\s\\S]*bars? of 3 beats"); await p.plays(); }), STILL);
    assert.notEqual(await p.player("file"), first);
    assert.equal(await p.players(), 1);
    // both are there: the other one plays at once, and touched again there, Orpheus is told
    assert.deepEqual(await p.moved(async () => {
      await p.touch("It is something else");
      await p.says("The other beat I heard");
      await p.plays();
      await p.touch("It is something else");
      await p.says("I have no other beat to give[\\s\\S]*clap it alone");
    }), STILL);
    assert.deepEqual(await p.measure(), FITS);
    await p.shot("tablet-3-asked");
    assert.deepEqual(p.errors, []);
  });

  test("a person stops the look, and a second device shows the same card", { timeout: 280_000 }, async (t) => {
    const b = await gaia(t, "stop", { make: loose, after: 60_000 }), p = await open(t, b);
    await p.touch("Find the beat");
    await p.says("I am looking for another one");
    const other = await open(t, b, { name: "grace" });
    await other.says("I am looking for another one");
    assert.equal(await other.player("paused"), true, "nothing plays by itself on it");
    await other.close();
    // settled meanwhile, the card still says what "Stop looking" stops
    assert.deepEqual(await p.moved(async () => { await p.touch("Half as fast"); await p.says("Set by Ada[\\s\\S]*I am still looking for another beat. It will not replace this one"); }), STILL);
    await p.shot("phone-5-settled-looking");
    await p.touch("Stop looking");
    await p.page.waitForFunction(() => !/looking/.test(document.querySelector("#thread .beat").innerText));
    assert.deepEqual(p.errors, []);
  });

  test("the On-the-go mode stops the clicks when it opens, and its voice is alone", { timeout: 280_000 }, async (t) => {
    const b = await gaia(t, "mode"), p = await open(t, b, { records: true });
    await p.touch("Find the beat");
    await p.plays();
    await p.page.waitForFunction(() => !document.getElementById("onTheGoOpen").hidden);
    await p.page.evaluate(() => document.getElementById("onTheGoOpen").click());
    assert.deepEqual([await p.page.evaluate(() => document.documentElement.getAttribute("mode")), await p.player("paused")], ["on-the-go", true]);
    assert.ok(await p.players() <= 1);
    await p.page.locator("companion-on-the-go .whole").tap();
    await p.page.waitForFunction(() => !document.documentElement.hasAttribute("mode"));
    assert.equal(await p.player("paused"), true, "nor do they begin again by themselves");
    assert.deepEqual(p.errors, []);
  });

  test("where the host cannot look, there is no button", { timeout: 90_000 }, async (t) => {
    const b = await gaia(t, "none", { server: false }), p = await open(t, b);
    assert.equal(await p.card.count(), 0);
  });
});
