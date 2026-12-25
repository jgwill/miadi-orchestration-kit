// What the person has not heard plays when they come back, oldest first (Guillaume, 2026-12-24, Episode 587, take
// 261224093820): two messages came while they were away from the page, and only the last one played. And a message
// that comes while they listen, or while one is paused in the middle, waits for its end.
// This runs the page in WebKit at an iPhone's size, with a player that keeps the browser's own rules and is moved by
// the test: a real one took its time from the host. It needs Playwright, found from PHONE_CAPTURE_PLAYWRIGHT (a
// directory whose node_modules hold @playwright/test), and is skipped without it.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HTML = readFileSync(process.env.PHONE_CAPTURE_PAGE || fileURLToPath(new URL("../public/index.html", import.meta.url)), "utf8");
const LIB = dirname(fileURLToPath(import.meta.resolve("@miadi/companion-message")));
const EPISODE = "2026-09-22-episode-900-page-fixture";
const OTHER = "2026-09-23-episode-901-another-fixture";
const SHOTS = process.env.MESSAGE_SHOTS || "";

function playwright() {
  for (const from of [process.env.PHONE_CAPTURE_PLAYWRIGHT, fileURLToPath(new URL("..", import.meta.url))].filter(Boolean)) {
    try { return createRequire(join(from, "package.json"))("@playwright/test"); } catch { /* next */ }
  }
  return null;
}
const pw = playwright();
const skip = pw ? false : "no Playwright: set PHONE_CAPTURE_PLAYWRIGHT";

// The page's player: play, pause and the end tell the page what a browser tells it. `touchFirst` refuses a sound that
// no touch asked for, as Safari does on a page just opened.
function player() {
  const at = new WeakMap();
  const of = (audio) => { if (!at.has(audio)) at.set(audio, { paused: true, ended: false, time: 0, src: null }); return at.get(audio); };
  const mine = (audio) => { // another source begins at its start, stopped
    const one = of(audio), src = audio.getAttribute("src");
    if (one.src !== src) Object.assign(one, { src, paused: true, ended: false, time: 0 });
    return one;
  };
  const media = HTMLMediaElement.prototype;
  Object.defineProperty(media, "paused", { get() { return mine(this).paused; } });
  Object.defineProperty(media, "ended", { get() { return mine(this).ended; } });
  Object.defineProperty(media, "currentTime", { get() { return mine(this).time; }, set(v) { mine(this).time = v; } });
  Object.defineProperty(media, "error", { get() { return null; } });
  const tell = (audio, name) => setTimeout(() => audio.dispatchEvent(new Event(name)), 0);
  window.MediaRecorder = Object.assign(class {}, { isTypeSupported: () => true }); // so the page says what it says on an iPhone
  window.played = [];
  window.touched = false;
  for (const name of ["touchend", "click"]) addEventListener(name, (event) => { if (event.isTrusted) window.touched = true; }, true);
  media.play = function () {
    const one = mine(this);
    if (sessionStorage.getItem("touchFirst") && !window.touched) return Promise.reject(new DOMException("a touch is needed", "NotAllowedError"));
    if (!one.paused) return Promise.resolve();
    if (one.ended) Object.assign(one, { ended: false, time: 0 });
    one.paused = false;
    if (/^api\/replies\//.test(one.src || "")) window.played.push(one.src.split("/")[2] + (one.time ? "+" : ""));
    tell(this, "play");
    tell(this, "playing");
    return Promise.resolve();
  };
  media.pause = function () { const one = mine(this); if (one.paused) return; one.paused = true; tell(this, "pause"); };
  const audio = () => document.getElementById("replyAudio");
  window.listen = (seconds) => { mine(audio()).time += seconds; audio().dispatchEvent(new Event("timeupdate")); };
  window.toTheEnd = () => { Object.assign(mine(audio()), { paused: true, ended: true }); audio().dispatchEvent(new Event("pause")); audio().dispatchEvent(new Event("ended")); };
  // The page leaves the screen, and comes back to it.
  let seen = "visible";
  Object.defineProperty(document, "visibilityState", { get: () => seen });
  window.leave = () => { seen = "hidden"; document.dispatchEvent(new Event("visibilitychange")); };
  window.comeBack = () => { seen = "visible"; document.dispatchEvent(new Event("visibilitychange")); };
}

const LATER = Date.now() + 3600_000; // after the browser began to remember
const said = (id, minutes, more = {}) => ({ kind: "reply", id, take: null, text: `The words of ${id}.`, at: new Date(LATER + minutes * 60_000).toISOString(), ...more });
const EARLIER = { kind: "reply", id: "before", take: null, text: "Said long ago.", at: "2026-10-01T10:00:00.000Z" };

let browser = null; // one for all the tests: each has its own context
after(() => browser?.close());

async function open(work, { query = "", history = [EARLIER] } = {}) {
  const { webkit, devices } = pw;
  const gaia = { said: { [EPISODE]: history, [OTHER]: [] }, silent: new Set() };
  const json = (body) => ({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  browser ??= await webkit.launch();
  const context = await browser.newContext({ ...devices["iPhone 13"] });
  try {
    await context.addInitScript(() => { const every = window.setInterval; window.setInterval = (fn, ms) => every(fn, ms === 10000 ? 100 : ms); });
    await context.addInitScript(player);
    let asked = 0;
    await context.route("http://localhost:8799/**", (route) => {
      const { pathname, searchParams } = new URL(route.request().url());
      const items = gaia.said[searchParams.get("episode")] || [];
      if (pathname === "/") return route.fulfill({ status: 200, contentType: "text/html", body: HTML });
      const lib = /^\/lib\/companion-message\/(\w+\.js)$/.exec(pathname);
      if (lib) return route.fulfill({ status: 200, contentType: "text/javascript", body: readFileSync(join(LIB, lib[1]), "utf8") });
      if (pathname === "/api/episodes") return route.fulfill(json({ success: true, episodes: [{ path: EPISODE, number: 900, title: "Page fixture" }, { path: OTHER, number: 901, title: "Another" }] }));
      if (pathname === "/api/thread") return route.fulfill(json({ success: true, items, presence: { state: "listening" }, recorder: { recording: false } }));
      if (pathname === "/api/replies") { asked += 1; return route.fulfill(json({ success: true, presence: { state: "listening" }, replies: [...items].reverse().slice(0, 10) })); }
      if (/\/voice$/.test(pathname)) return route.fulfill(json({ success: false, error: "no voice today" }));
      if (pathname === "/api/links") return route.fulfill(json({ success: true, loom: "", room: "" }));
      return route.fulfill(json({ success: true, rulings: [], conversations: [], companions: [] }));
    });
    const page = await context.newPage();
    page.setDefaultTimeout(120_000); // a busy host took twenty seconds to open it
    const go = async () => {
      await page.goto(`http://localhost:8799/?episode=${EPISODE}${query}`);
      await page.waitForFunction(() => document.querySelectorAll("#thread .entry").length && !document.getElementById("replyControls").hidden);
    };
    await go();
    await work({
      page, gaia, go,
      say: (...more) => { gaia.said[EPISODE] = [...gaia.said[EPISODE], ...more]; },
      played: (ids) => page.waitForFunction((n) => window.played.length >= n, ids.length).then(async () => assert.deepEqual(await page.evaluate(() => window.played), ids)),
      // The page has read gaia's replies three times more, so what it was going to play has started.
      settled: async () => { const from = asked; while (asked < from + 4) await page.waitForTimeout(20); },
      notice: (words) => page.waitForFunction((w) => document.getElementById("replyNotice").textContent === w, words).catch(async () => assert.equal(await page.locator("#replyNotice").textContent(), words)),
      hear: () => page.locator("#hearReply").tap(),
      row: (id) => page.locator(`[data-key="reply:${id}"] .who button`).first(),
      shot: async (name) => { if (SHOTS) await page.screenshot({ path: join(SHOTS, `${name}.png`) }); },
    });
  } finally {
    await context.close();
  }
}
const at = (minutes) => new Date(LATER + minutes * 60_000);
const clock = (page, minutes) => page.evaluate((ms) => new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }), at(minutes).getTime());

test("two messages came while they were away: back on the page, both play, oldest first, and never again", { skip }, () => open(async ({ page, say, go, played, settled, notice, row, shot }) => {
  assert.deepEqual(await page.evaluate(() => window.played), [], "what was there before stays silent");
  await notice("");
  await page.evaluate(() => window.leave());
  say(said("first", 1), said("second", 5));
  await page.evaluate(() => window.comeBack());
  await played(["first"]);
  await notice(`Mia's message of ${await clock(page, 5)} waits. It plays when this one ends.`);
  assert.match(await row("second").textContent(), /New/);
  await shot("1-back-on-the-page");
  await page.evaluate(() => { window.listen(9); window.toTheEnd(); });
  await played(["first", "second"]);
  await notice("");
  assert.doesNotMatch(await row("first").textContent(), /New/, "played to its end, it is heard");
  assert.match(await row("second").textContent(), /New/, "shown and started is not yet heard");
  await page.evaluate(() => { window.listen(9); window.toTheEnd(); });
  await page.evaluate(() => { window.leave(); window.comeBack(); });
  await settled();
  await played(["first", "second"]);
  await go();
  await settled();
  await played([]);
  await notice("");
}));

test("opened again, the page plays what came in between, and one the page closed on is played again", { skip }, () => open(async ({ page, say, go, played }) => {
  say(said("first", 1), said("second", 5));
  await played(["first"]);
  await page.evaluate(() => window.listen(4)); // not to its end
  await go();
  await played(["first"]);
  await page.evaluate(() => { window.listen(9); window.toTheEnd(); });
  await played(["first", "second"]);
}));

test("where Safari wants a touch, the page says how many wait, and one touch on Hear Mia plays them all", { skip }, () => open(async ({ page, say, go, played, settled, notice, hear, shot }) => {
  await page.evaluate(() => sessionStorage.setItem("touchFirst", "1"));
  say(said("first", 1), said("second", 5), said("third", 9));
  await go();
  await notice("3 messages you have not heard. Tap Hear Mia: they play one after the other, oldest first.");
  await settled();
  await played([]);
  assert.equal(await page.locator("#hearReply").textContent(), "Hear Mia");
  await shot("2-one-touch");
  await hear();
  await played(["first"]);
  await notice("2 more messages wait. They play when this one ends, oldest first.");
  await shot("3-two-more");
  await page.evaluate(() => { window.listen(9); window.toTheEnd(); });
  await played(["first", "second"]);
  await page.evaluate(() => { window.listen(9); window.toTheEnd(); });
  await played(["first", "second", "third"]);
}));

test("a message that comes while they play one by hand waits for its end", { skip }, () => open(async ({ page, say, played, settled, notice, row }) => {
  await row("before").tap();
  await played(["before"]);
  await page.evaluate(() => window.listen(3));
  say(said("first", 1));
  await notice(`Mia's message of ${await clock(page, 1)} waits. It plays when this one ends.`);
  await settled();
  await played(["before"]);
  assert.equal(await page.evaluate(() => document.getElementById("replyAudio").paused), false, "nothing interrupted it");
  await page.evaluate(() => { window.listen(9); window.toTheEnd(); });
  await played(["before", "first"]);
}));

test("a message that comes while one is paused in the middle waits too, and the paused one goes on where it stood", { skip }, () => open(async ({ page, say, played, settled, notice, hear, row }) => {
  say(said("first", 1));
  await played(["first"]);
  await page.evaluate(() => { window.listen(5); document.getElementById("replyAudio").pause(); });
  await page.waitForFunction(() => !/New/.test(document.querySelector('[data-key="reply:first"] .who button').textContent)); // stopped by them, it is heard
  say(said("second", 5));
  await notice(`Mia's message of ${await clock(page, 5)} waits. It plays when this one ends.`);
  await settled();
  await played(["first"]);
  assert.equal(await page.evaluate(() => document.getElementById("replyAudio").currentTime), 5, "its place is kept");
  await hear();
  await played(["first", "first+"]);
  await page.evaluate(() => { window.listen(9); window.toTheEnd(); });
  await played(["first", "first+", "second"]);
  assert.match(await row("second").textContent(), /New/);
}));

test("one the phone cut off while they were away goes on, and one they had paused gives way to the new one", { skip }, () => open(async ({ page, say, played }) => {
  say(said("first", 1));
  await played(["first"]);
  await page.evaluate(() => { window.listen(5); window.leave(); document.getElementById("replyAudio").pause(); });
  await page.waitForTimeout(600); // longer than the page waits to tell their pause from the phone's
  await page.evaluate(() => window.comeBack());
  await played(["first", "first+"]);
  await page.evaluate(() => { window.listen(2); document.getElementById("replyAudio").pause(); });
  await page.waitForFunction(() => !/New/.test(document.querySelector('[data-key="reply:first"] .who button').textContent));
  await page.evaluate(() => window.leave());
  say(said("second", 5));
  await page.evaluate(() => window.comeBack());
  await played(["first", "first+", "second"]);
}));

test("they start at a later one: it is followed by what comes after it, and the earlier ones wait for Hear Mia", { skip }, () => open(async ({ page, say, go, played, settled, notice, hear, row }) => {
  await page.evaluate(() => sessionStorage.setItem("touchFirst", "1"));
  say(said("first", 1), said("second", 5), said("third", 9));
  await go();
  await notice("3 messages you have not heard. Tap Hear Mia: they play one after the other, oldest first.");
  await row("second").tap();
  await played(["second"]);
  await page.evaluate(() => { window.listen(9); window.toTheEnd(); });
  await played(["second", "third"]);
  await notice("1 message you have not heard. Tap Hear Mia to hear it, after this one.");
  await page.evaluate(() => { window.listen(9); window.toTheEnd(); });
  await settled();
  await played(["second", "third"]);
  await notice("1 message you have not heard. Tap Hear Mia to hear it.");
  await hear();
  await played(["second", "third", "first"]);
}));

test("?play=0 stays silent and says how many wait; Hear Mia still goes through them all", { skip }, () => open(async ({ page, say, played, settled, notice, hear, row }) => {
  say(said("first", 1), said("second", 5));
  await notice("2 messages you have not heard. Tap Hear Mia: they play one after the other, oldest first.");
  await page.evaluate(() => { window.leave(); window.comeBack(); });
  await settled();
  await played([]);
  await row("before").tap(); // one they choose plays alone
  await played(["before"]);
  await page.evaluate(() => { window.listen(9); window.toTheEnd(); });
  await settled();
  await played(["before"]);
  await hear();
  await played(["before", "first"]);
  await page.evaluate(() => { window.listen(9); window.toTheEnd(); });
  await played(["before", "first", "second"]);
}, { query: "&play=0" }));

test("more than ten wait: the oldest is still the first", { skip }, () => open(async ({ page, say, played, notice }) => {
  await page.evaluate(() => window.leave());
  say(...Array.from({ length: 13 }, (_, i) => said(`m${i}`, i + 1)));
  await page.evaluate(() => window.comeBack());
  await played(["m0"]);
  await notice("12 more messages wait. They play when this one ends, oldest first.");
}));

test("more than ten came to a long conversation: its history stays silent", { skip }, () => open(async ({ page, say, played, notice }) => {
  await page.evaluate(() => window.leave());
  say(...Array.from({ length: 13 }, (_, i) => said(`m${i}`, i + 1)));
  await page.evaluate(() => window.comeBack());
  await played(["m0"]);
  await notice("12 more messages wait. They play when this one ends, oldest first.");
}, { history: Array.from({ length: 14 }, (_, i) => ({ ...EARLIER, id: `h${i}`, at: `2026-10-01T10:${10 + i}:00.000Z` })) }));

test("the phone stops a message, they come back at once, and Safari wants a touch: it is not heard yet", { skip }, () => open(async ({ page, say, played, settled, row }) => {
  say(said("first", 1));
  await played(["first"]);
  await page.evaluate(() => {
    sessionStorage.setItem("touchFirst", "1");
    window.listen(5);
    document.getElementById("replyAudio").pause();
    setTimeout(() => { window.leave(); window.comeBack(); }, 50);
  });
  await page.waitForTimeout(600); // longer than the page waits to tell their pause from the phone's
  await settled();
  assert.match(await row("first").textContent(), /New/);
}));

test("the first opening of this version plays what came since the take they were waiting on, and nothing older", { skip }, () => open(async ({ page, say, go, played }) => {
  const ago = (minutes) => new Date(Date.now() - minutes * 60_000).toISOString();
  say({ ...EARLIER, id: "older", at: ago(30) }, { ...EARLIER, id: "since", at: ago(5) });
  await page.evaluate(([episode, since]) => {
    localStorage.clear();
    localStorage.setItem("waiting", JSON.stringify({ episode, take: "261224093820", since }));
  }, [EPISODE, Date.now() - 10 * 60_000]);
  await go();
  await played(["since"]);
}));

test("a message that cannot be voiced is named, and the one after it plays", { skip }, () => open(async ({ page, say, played }) => {
  say(said("first", 1), said("second", 5));
  await played(["first"]);
  await page.evaluate(() => document.getElementById("replyAudio").dispatchEvent(new Event("error")));
  await played(["first", "second"]);
  await page.waitForFunction((w) => document.getElementById("replyStatus").textContent === w, `The message of ${await clock(page, 1)} could not be voiced: no voice today`);
}));

test("each conversation keeps what waits in it", { skip }, () => open(async ({ page, gaia, say, played, settled }) => {
  gaia.said[OTHER] = [said("there", 3)];
  say(said("first", 1));
  await played(["first"]);
  await page.evaluate(() => { window.listen(9); window.toTheEnd(); });
  await page.goto(`http://localhost:8799/?episode=${OTHER}`);
  await played(["there"]);
  await page.evaluate(() => { window.listen(9); window.toTheEnd(); });
  await page.goto(`http://localhost:8799/?episode=${EPISODE}`);
  await page.waitForFunction(() => document.querySelector('[data-key="reply:first"]'));
  await settled();
  await played([]);
}));
