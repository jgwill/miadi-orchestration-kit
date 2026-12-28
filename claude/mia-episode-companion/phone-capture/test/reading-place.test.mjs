// What the person reads stays where it is on the screen (jgwill/miadi-orchestration-kit#280). On 2026-12-23
// (Episode 587, take 261223082828) Guillaume scrolled down to read earlier messages. The status lines above
// changed as a take was sent and heard, and the words moved a few lines. Then the reply arrived, and the page
// scrolled up to it. While they read further down, nothing they read moves, and a new message waits under a button.
// This runs the page in WebKit at an iPhone's size; it needs Playwright, found from
// PHONE_CAPTURE_PLAYWRIGHT (a directory whose node_modules hold @playwright/test), and is skipped without it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HTML = readFileSync(process.env.PHONE_CAPTURE_PAGE || fileURLToPath(new URL("../public/index.html", import.meta.url)), "utf8");
const LIB = dirname(fileURLToPath(import.meta.resolve("@miadi/companion-message")));
const EPISODE = "2026-09-22-episode-900-page-fixture";

function playwright() {
  for (const from of [process.env.PHONE_CAPTURE_PLAYWRIGHT, fileURLToPath(new URL("..", import.meta.url))].filter(Boolean)) {
    try { return createRequire(join(from, "package.json"))("@playwright/test"); } catch { /* next */ }
  }
  return null;
}

const pw = playwright();
const skip = pw ? false : "no Playwright: set PHONE_CAPTURE_PLAYWRIGHT";
const LONG = "She answers at length, so the person scrolls down to read. ".repeat(12);
const ago = (minutes) => new Date(Date.now() - minutes * 60_000).toISOString();

async function open(work) {
  const { webkit, devices } = pw;
  const items = [];
  for (let i = 0; i < 12; i += 1) {
    items.push({ kind: "take", take: `2612071${90000 + i}`, text: "A take.", at: ago(30 - i) });
    items.push({ kind: "reply", id: `r${i}`, take: `2612071${90000 + i}`, text: LONG, at: ago(29 - i) });
  }
  const gaia = { items, presence: { state: "listening" } };
  const json = (body) => ({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  const browser = await webkit.launch();
  try {
    const context = await browser.newContext({ ...devices["iPhone 13"] });
    // The page asks gaia every ten seconds. The test asks sooner.
    await context.addInitScript(() => { const every = window.setInterval; window.setInterval = (fn, ms) => every(fn, ms === 10000 ? 200 : ms); });
    await context.route("http://localhost:8799/**", (route) => {
      const { pathname } = new URL(route.request().url());
      if (pathname === "/") return route.fulfill({ status: 200, contentType: "text/html", body: HTML });
      const lib = /^\/lib\/companion-message\/(\w+\.js)$/.exec(pathname);
      if (lib) return route.fulfill({ status: 200, contentType: "text/javascript", body: readFileSync(join(LIB, lib[1]), "utf8") });
      if (pathname === "/api/episodes") return route.fulfill(json({ success: true, episodes: [{ path: EPISODE, number: 900, title: "Page fixture" }] }));
      if (pathname === "/api/thread") return route.fulfill(json({ success: true, episode: EPISODE, items: gaia.items, presence: gaia.presence, recorder: { recording: false }, ...gaia.more }));
      if (pathname === "/api/replies") return route.fulfill(json({ success: true, presence: gaia.presence, replies: gaia.items.filter((i) => i.kind === "reply").reverse() }));
      if (pathname === "/api/links") return route.fulfill(json({ success: true, loom: "", room: "" }));
      return route.fulfill(json({ success: true, rulings: [], conversations: [], companions: [] }));
    });
    // Nothing here waits a fixed time: on a busy host, WebKit drew its first frame more than a second after a change,
    // and a test that looked after 400 ms saw the page before it had put the words back.
    await context.addInitScript(() => {
      // One frame as the person sees it: what the page does before it paints (scroll events, resizes) is done.
      const painted = window.painted = () => new Promise((done) => requestAnimationFrame(() => {
        const after = new MessageChannel();
        after.port1.onmessage = done;
        after.port2.postMessage(0);
      }));
      window.atRest = async () => { // the page stands still for ten frames
        for (let still = 0, last = null; still < 10; await painted()) {
          still = document.getElementById("words").scrollTop === last ? still + 1 : 0;
          last = document.getElementById("words").scrollTop;
        }
      };
      window.topOf = (key) => document.querySelector(`[data-key="${key}"]`).getBoundingClientRect().top;
      // Their finger comes down, and the page scrolls to where they read reply r6.
      window.theyScroll = () => {
        const words = document.getElementById("words");
        words.dispatchEvent(new Event("touchstart", { bubbles: true }));
        words.scrollTop += document.querySelector('[data-key="reply:r6"]').getBoundingClientRect().top - 320;
      };
      window.linesGrow = () => { // the lines above, when a take is stored
        const line = document.createElement("p");
        line.textContent = "Stored. ".repeat(20);
        document.getElementById("thread").before(line);
      };
      // Where an entry stands in each of the next frames.
      window.framesOf = async (key, count = 10) => {
        const seen = [];
        while (seen.length < count) { await painted(); seen.push(window.topOf(key)); }
        return seen;
      };
    });
    const page = await context.newPage();
    await page.goto(`http://localhost:8799/?episode=${EPISODE}`);
    await page.waitForFunction(() => document.querySelectorAll("#thread .entry").length === 24 && !document.getElementById("replyControls").hidden);
    await page.evaluate(() => window.atRest()); // the page brings the newest reply into view when it opens
    // Where the entry being read stands is noted just before each paint that follows a change of height, and at
    // each scroll, so a jump that is put back later is seen too.
    const read = (key) => page.evaluate((k) => {
      const at = () => window.topOf(k);
      window.places = [at()];
      const note = () => window.places.push(at());
      window.watching = new ResizeObserver(note); // made after the page's own, so it is told after it
      window.watching.observe(document.querySelector(".column"));
      document.getElementById("words").addEventListener("scroll", note);
      return at();
    }, key);
    const strayed = () => page.evaluate(async () => { await window.atRest(); return Math.max(...window.places) - Math.min(...window.places); });
    const arrive = async (id) => {
      gaia.items = [...gaia.items, { kind: "take", take: "261207200000", text: "One more.", at: ago(1) }, { kind: "reply", id, take: "261207200000", text: LONG, at: ago(0) }];
      await page.waitForFunction((k) => document.querySelector(`[data-key="reply:${k}"]`), id);
    };
    await work({ page, gaia, read, strayed, arrive });
  } finally {
    await browser.close();
  }
}

test("a status line that changes and a reply that arrives move nothing of what is read further down", { skip }, async () => {
  await open(async ({ page, gaia, read, strayed, arrive }) => {
    await page.evaluate(async () => { window.theyScroll(); await window.atRest(); });
    const before = await read("reply:r6");
    assert.ok(before > 0 && before < 664, "the entry is on the screen");

    // The lines above grow, as they do when a take is sent and waits to be heard.
    gaia.presence = { state: "waking", session: "episode-900-mia-companion", takes: ["261207200000"], why: "the seat is at work" };
    await page.waitForFunction(() => /has not read/.test(document.getElementById("listening").textContent));
    await page.evaluate(() => { document.getElementById("replyStatus").textContent = "Waiting for the companion seat to be free… 0:04 ".repeat(3); });
    await page.evaluate(() => window.linesGrow());
    assert.ok(await strayed() < 1, `the words moved by ${await strayed()} px when the lines above changed`);

    gaia.presence = { state: "answering", takes: ["261207200000"] };
    await arrive("new1");
    await page.waitForSelector("#newer", { state: "visible" }); // a button says that a new message is there
    assert.ok(await strayed() < 1, `the words moved by ${await strayed()} px when the reply arrived`);

    await page.tap("#newer");
    await page.waitForFunction(() => window.topOf("reply:new1") < 664);
    await page.evaluate(() => window.atRest());
    const top = await page.evaluate(() => ({ entry: document.querySelector('[data-key="reply:new1"]').getBoundingClientRect().top,
      words: document.getElementById("words").getBoundingClientRect() }));
    assert.ok(top.entry >= top.words.top - 1 && top.entry < top.words.bottom, "the button brings the new message to the top of the words");
    assert.equal(await page.isVisible("#newer"), false);
  });
});

test("a change above that comes together with their scroll moves what they read by their scroll alone", { skip }, async () => {
  await open(async ({ page }) => {
    const { from, seen } = await page.evaluate(async () => {
      window.theyScroll();
      await window.atRest();
      const from = window.topOf("reply:r6");
      document.getElementById("words").scrollTop += 40;
      window.linesGrow();
      return { from, seen: await window.framesOf("reply:r6") };
    });
    const moved = seen.map((top) => from - top);
    assert.ok(moved.every((px) => Math.abs(px - 40) < 1), `they scrolled by 40 px and the words moved by ${moved.join(", ")} px, frame by frame`);
  });
});

// On a busy phone the browser tells the page of a scroll late. A line above that grew before that moved the words by its
// height for good, in 3 of 14 runs at a load of 38 (Episode 587, Mission X).
test("a change above that lands before the browser has told the page of their first scroll moves nothing of what they read", { skip }, async () => {
  await open(async ({ page }) => {
    const { from, seen } = await page.evaluate(async () => {
      window.theyScroll();
      const from = window.topOf("reply:r6"); // no scroll event has reached the page yet
      window.linesGrow();
      return { from, seen: await window.framesOf("reply:r6") };
    });
    const moved = seen.map((top) => from - top);
    assert.ok(moved.every((px) => Math.abs(px) < 1), `the words moved by ${moved.join(", ")} px, frame by frame`);
  });
});

test("someone who has not scrolled still sees a reply brought into view when it arrives", { skip }, async () => {
  await open(async ({ page, arrive }) => {
    await arrive("new2");
    await page.waitForFunction(() => { const top = window.topOf("reply:new2"); return top >= 0 && top < window.innerHeight; });
    await page.evaluate(() => window.atRest());
    const seen = await page.evaluate(() => ({ entry: document.querySelector('[data-key="reply:new2"]').getBoundingClientRect().top, height: window.innerHeight }));
    assert.ok(seen.entry >= 0 && seen.entry < seen.height, "the new reply is on the screen");
    assert.equal(await page.isVisible("#newer"), false);
  });
});

// A new message drew the whole conversation again: with 488 in it, the page took no touch for about five seconds on a busy
// host (jgwill/miadi-orchestration-kit#374). What did not change stays, and the page is what it would be drawn from nothing.
test("a new message leaves the others as they stand, and each change draws again the messages it is on", { skip }, async () => {
  await open(async ({ page, gaia }) => {
    const all = 'document.querySelectorAll("#thread .entry")';
    const changes = async (what, change, seen, anew) => {
      await page.evaluate(`${all}.forEach((entry) => { entry.stood = true; })`);
      change();
      await page.waitForFunction(seen);
      const drawn = await page.evaluate(() => [...document.querySelectorAll("#thread .entry")].filter((entry) => !entry.stood).map((entry) => entry.dataset.key));
      if (anew) assert.deepEqual(drawn, anew, `${what}: these are drawn, and no other`);
      const [kept, session] = [await page.evaluate(() => document.getElementById("thread").innerHTML), `s${Math.random()}`];
      const presence = gaia.presence;
      await page.evaluate(() => { document.getElementById("thread").textContent = ""; });
      gaia.presence = { ...presence, start: { state: session } }; // it is asked to draw, and shows nothing of this
      await page.waitForFunction(() => document.querySelectorAll("#thread .entry").length > 0);
      assert.equal(await page.evaluate(() => document.getElementById("thread").innerHTML), kept, `${what}: the page is what it is when all of it is drawn`);
    };
    const put = (id, more) => { gaia.items = gaia.items.map((item) => ((item.id ?? item.take) === id ? { ...item, ...more } : item)); };
    const take = { kind: "take", take: "261207200000", text: "", at: ago(1) }, mark = { kind: "mark", id: "m1", doc: "a.smdf.json", title: "The path", text: "Here?", at: ago(0.5), status: "open", author: { role: "person" }, elements: [] };
    const there = (key) => `document.querySelector('[data-key="${key}"]')`;

    await changes("a take and a reply", () => { gaia.items = [...gaia.items, take, { kind: "reply", id: "new", take: take.take, text: LONG, at: ago(0.8) }]; }, there("reply:new"), ["reply:new", "take:261207200000"]);
    await changes("the words of a take, and a thumb", () => { put(take.take, { text: "Its words." }); put("r3", { feedback: "up" }); }, `/Its words/.test(${there("take:261207200000")}.textContent)`, ["take:261207200000", "reply:r3"]);
    await changes("a pin", () => put("r5", { pinned: { by: "Ada", you: true, at: ago(0), unpin: true } }), `${there("reply:r5")}.querySelector(".tack.on")`, ["reply:r5"]);
    await changes("a mark, and the reply to it", () => { gaia.items = [...gaia.items, mark, { kind: "reply", id: "to-mark", take: null, text: "There.", at: ago(0.3), mark: { id: "m1", doc: mark.doc } }]; }, there("reply:to-mark"), ["reply:to-mark", "mark:m1"]);
    await changes("a mark is resolved, and its drawing has another name", () => put("m1", { title: "The bridge", status: "resolved" }), `/The bridge/.test(${there("mark:m1")}.textContent)`, ["reply:to-mark", "mark:m1"]);
    await changes("a message withdrawn", () => { gaia.items = gaia.items.filter((item) => item.id !== "r8"); }, `!${there("reply:r8")}`, []);
    await changes("one that comes before them all", () => { gaia.items = [{ kind: "take", take: "261207180000", text: "The first.", at: ago(60) }, ...gaia.items]; }, there("take:261207180000"), ["take:261207180000"]);
    await changes("a take nobody hears", () => { gaia.items = [...gaia.items, { ...take, take: "261207210000", text: "Anyone?", at: ago(0.1) }]; gaia.presence = { state: "away" }; }, '/Start companion/.test(document.getElementById("thread").textContent)', ["take:261207210000"]);
    await changes("a seat that came", () => { gaia.presence = { state: "listening" }; }, '!/Start companion/.test(document.getElementById("thread").textContent)', ["take:261207210000"]);
    await changes("one they have not heard", () => { gaia.items = [...gaia.items, { kind: "reply", id: "late", take: null, text: "Late.", at: ago(-0.05) }]; }, `${there("reply:late")}?.matches(".unheard")`, ["reply:late"]);
    await page.evaluate(() => { const heard = JSON.parse(localStorage.getItem("heard")); heard.ids.late = new Date().toISOString(); localStorage.setItem("heard", JSON.stringify(heard)); });
    await changes("another tab played it", () => page.evaluate(() => { document.dispatchEvent(new Event("visibilitychange")); }), `!${there("reply:late")}.matches(".unheard")`, ["reply:late"]);
    await changes("somebody else speaks here", () => { gaia.more = { several: true }; }, '/Not named/.test(document.getElementById("thread").textContent)');
    await changes("this reader may only read", () => { gaia.more = { several: true, talk: false, why: "You read this one." }; }, '!document.querySelector("#thread .thumbs .thumb:not(.tack)")');
  });
});
