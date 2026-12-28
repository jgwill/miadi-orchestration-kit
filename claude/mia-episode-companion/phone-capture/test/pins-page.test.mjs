// A message pinned at the top of a conversation, as the page shows it (jgwill/miadi-orchestration-kit#337,
// rispecs/pin-and-tell/). Runs in WebKit, found from PHONE_CAPTURE_PLAYWRIGHT, and is skipped without it. With PIN_SHOTS, a
// folder, it keeps the pictures. gaia is played by the routes below.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

const HERE = join(import.meta.dirname, "..");
const pw = (() => {
  for (const from of [process.env.PHONE_CAPTURE_PLAYWRIGHT, HERE].filter(Boolean)) {
    try { return createRequire(join(from, "package.json"))("@playwright/test"); } catch { /* next */ }
  }
  return null;
})();
const skip = pw ? false : "no Playwright: set PHONE_CAPTURE_PLAYWRIGHT";
const LIB = createRequire(join(HERE, "package.json")).resolve("@miadi/companion-message/package.json").replace("package.json", "dist");
const EPISODE = "2026-12-25-episode-907-pins-fixture", ROOM = "https://miadi.example";
const SCREENS = [{ name: "phone", width: 390, height: 664 }, { name: "tablet", width: 1180, height: 820 }];

const id = (n) => `00000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;
const at = (minutes) => new Date(Date.now() - minutes * 60_000).toISOString();
const SAID = "The upper path stays dry all day, and the lower one is under water in the afternoon. ".repeat(3);
const THREE = { kind: "reply", id: id(50), at: at(300), take: "261225120000", text: "The three parts are ready. You can hear each one alone, and the sheet has them side by side.", to: { name: "Grace" }, related: [
  { label: "The first part", href: `${ROOM}/chronicle/x?file=one.mp3`, kind: "sound", open: `api/replies/${id(50)}/files/0` },
  { label: "The sheet", href: `${ROOM}/chronicle/x?file=made%2Fsheet.html`, kind: "file", open: `api/replies/${id(50)}/files/1` },
  { label: "The piece, on its own page in the episode", href: `${ROOM}/chronicle/x`, kind: "file" }] };
const ITEMS = Array.from({ length: 8 }, (_, n) => [
  { kind: "take", take: `2612251300${String(n).padStart(2, "0")}`, at: at(200 - n * 10), text: `Question ${n}. What does the table say?`, by: n % 2 ? { name: "Grace" } : { name: "Ada", you: true } },
  { kind: "reply", id: id(n), take: `2612251300${String(n).padStart(2, "0")}`, at: at(199 - n * 10), text: `Answer ${n}. ${SAID}`, to: n % 2 ? { name: "Grace" } : { name: "Ada", you: true } },
]).flat();

async function open(screen, work, { pinned = [], thread = {}, refuse = "" } = {}) {
  const gaia = { items: ITEMS, pins: new Map(pinned), asked: [] };
  const answer = () => {
    const all = [THREE, ...gaia.items].map((item) => { const pin = gaia.pins.get(item.kind === "reply" ? `reply:${item.id}` : `take:${item.take}`); return pin ? { ...item, pinned: pin } : item; });
    const top = all.filter((item) => item.pinned).sort((a, b) => (a.pinned.at < b.pinned.at ? 1 : -1));
    return { success: true, episode: EPISODE, several: true, presence: { state: "listening" }, recorder: { recording: false }, ...(top.length ? { pinned: top } : {}), items: all.filter((item) => item.id !== THREE.id), ...thread };
  };
  const browser = await pw.webkit.launch();
  try {
    const context = await browser.newContext({ ...pw.devices["iPhone 13"], viewport: { width: screen.width, height: screen.height }, screen: { width: screen.width, height: screen.height } });
    await context.addInitScript(() => {
      const every = window.setInterval; window.setInterval = (fn, ms) => every(fn, ms === 10000 ? 300 : ms); // the page asks gaia sooner
      window.MediaRecorder = class { static isTypeSupported() { return true; } };
    });
    await context.route("**/*", (route) => {
      const url = new URL(route.request().url()), path = url.pathname;
      const json = (body, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
      if (path === "/") return route.fulfill({ contentType: "text/html", body: readFileSync(join(HERE, "public/index.html"), "utf8") });
      if (path.startsWith("/lib/")) { try { return route.fulfill({ contentType: "text/javascript", body: readFileSync(join(LIB, path.split("/").pop()), "utf8") }); } catch { return route.fulfill({ status: 404, body: "" }); } }
      if (/\/files\/1$/.test(path)) return route.fulfill({ contentType: "text/html", body: "<!doctype html><p>The sheet" });
      if (path === "/api/episodes") return json({ success: true, defaultEpisode: "", episodes: [{ path: EPISODE, number: 907, title: "Pins" }], compositions: [] });
      if (path === "/api/thread") return json(answer());
      if (path === "/api/replies") return json({ success: true, presence: { state: "listening" }, replies: ITEMS.filter((one) => one.kind === "reply").reverse() });
      if (path === "/api/links") return json({ success: true, loom: "", room: ROOM });
      if (path === "/api/pins") {
        const asked = route.request().postDataJSON();
        gaia.asked.push(asked);
        if (refuse) return json({ success: false, error: refuse }, 403);
        if (asked.pinned) gaia.pins.set(asked.message, { by: "Ada", you: true, at: new Date().toISOString(), unpin: true }); else gaia.pins.delete(asked.message);
        return json({ success: true });
      }
      return json({ success: true, rulings: [], conversations: [], companions: [] });
    });
    const page = await context.newPage();
    page.setDefaultTimeout(60_000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`http://localhost:8799/?episode=${EPISODE}&play=0`, { waitUntil: "commit" });
    await page.waitForFunction((n) => document.querySelectorAll("#thread .entry").length === n && document.getElementById("replyControls").hidden === false, ITEMS.length);
    const box = (selector) => page.locator(selector).first().evaluate((node) => { const { left, top, right, bottom, height, width } = node.getBoundingClientRect(); return { left, top, right, bottom, height, width }; });
    const shot = async (name) => { if (process.env.PIN_SHOTS) await page.screenshot({ path: join(process.env.PIN_SHOTS, `${screen.width}-${name}.png`) }); };
    // Record is where it was and takes the touch, every control is as large as a finger, and nothing is wider than its part.
    const record = await box("#record");
    const holds = async (when) => {
      assert.deepEqual(await box("#record"), record, `${when}: Record moved`);
      assert.equal(await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.id, [(record.left + record.right) / 2, record.top + 20]), "record", `${when}: something covers Record`);
      assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll("#pins button, #pins a, #thread button")].filter((node) => node.checkVisibility()).filter((node) => { const { width, height } = node.getBoundingClientRect(); return width < 43.9 || height < 43.9; }).map((node) => node.outerHTML.slice(0, 80))), [], when);
      assert.deepEqual(await page.evaluate(() => ["body", "#words", "#pins", "#pinsList", ...[...document.querySelectorAll("#pins .entry, #thread .entry")]].map((one) => (typeof one === "string" ? document.querySelector(one) : one)).filter((node) => node.scrollWidth > node.clientWidth + 1).map((node) => node.id || node.dataset.key || node.tagName)), [], when);
    };
    await work({ page, gaia, box, shot, holds });
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
}
const ORPHEUS = [`reply:${THREE.id}`, { by: "Orpheus", at: at(290), unpin: true }];

for (const screen of SCREENS) {
  test(`${screen.name}: what is pinned stands in one bar over the words, and unfolds with its cards`, { skip }, async () => {
    await open(screen, async ({ page, box, shot, holds }) => {
      const [words, bar, first] = [await box("#words"), await box("#pinsBar"), await box("#thread .entry")];
      assert.ok(Math.abs(bar.top - words.top) <= 2 && bar.right <= words.right + 1 && bar.left >= words.left - 1, "at the top of the words");
      assert.ok(first.top >= bar.bottom, "the newest message is under it, whole");
      assert.match(await page.locator("#pinsBar strong").textContent(), /^Pinned by Orpheus · 3 cards$/);
      assert.match(await page.locator("#pinsBar small").textContent(), /^The three parts are ready\./);
      await holds("folded");
      await shot("folded");

      await page.locator("#pinsBar").tap();
      assert.equal(await page.locator("#pinsList .entry").count(), 1);
      assert.equal(await page.locator("#pinsList .related > *").count(), 3, "its cards are with it");
      assert.deepEqual(await box("#thread .entry"), first, "the words stay where they were");
      await holds("unfolded");
      await shot("unfolded");

      await page.locator("#pinsList a", { hasText: "The sheet" }).tap();
      await page.waitForFunction(() => document.querySelector("#stage iframe") && !document.querySelector("#stage p"));
      const [shown, from] = [await box("#shown"), [(await box("#shownClose")).left + 20, (await box("#shownClose")).top + 20]];
      assert.equal(await page.evaluate(([x, y]) => Boolean(document.elementFromPoint(x, y)?.closest("#shownClose")), from), true, "what it opened is over it");
      assert.ok(shown.width * shown.height > screen.width * screen.height * 0.3);
      await holds("a card open");
      await shot("card");
      await page.locator("#shownClose").tap();
      assert.equal(await page.locator("#pinsList").isVisible(), true, "they are back in the pinned message");
      await page.locator("#pinsBar").tap();
      assert.equal(await page.locator("#pinsList").isVisible(), false);
      assert.deepEqual(await box("#thread .entry"), first);
    }, { pinned: [ORPHEUS] });
  });

  test(`${screen.name}: a pin that arrives moves nothing they read, and a touch pins and unpins`, { skip }, async () => {
    await open(screen, async ({ page, gaia, box, shot, holds }) => {
      assert.equal(await page.locator("#pins").isVisible(), false, "nothing is pinned, nothing is there");
      const reading = page.locator(`#thread [data-key="reply:${id(3)}"]`);
      await reading.evaluate((node) => { document.getElementById("words").scrollTop += node.getBoundingClientRect().top - document.getElementById("words").getBoundingClientRect().top - 120; });
      await page.waitForTimeout(150);
      const top = () => reading.evaluate((node) => node.getBoundingClientRect().top);
      const before = await top();
      gaia.pins.set(...ORPHEUS);
      await page.waitForSelector("#pinsBar:visible");
      assert.ok(Math.abs(await top() - before) < 1.5, `what they read moved ${await top() - before} px`);
      await holds("while they read");
      await shot("reading");

      const tack = page.locator(`#thread [data-key="reply:${id(3)}"] .tack`);
      assert.equal(await tack.getAttribute("aria-label"), "Pin this message for everybody here");
      await tack.tap();
      await page.waitForFunction(() => document.querySelector("#pinsBar strong").textContent === "2 pinned messages");
      assert.deepEqual(gaia.asked, [{ episode: EPISODE, message: `reply:${id(3)}`, pinned: true }]);
      assert.match(await page.locator("#pinsBar small").textContent(), /^Answer 3\./, "the one pinned last is said");
      assert.ok(Math.abs(await top() - before) < 1.5);
      assert.equal(await tack.getAttribute("aria-label"), "Unpin this message");
      await page.locator("#pinsBar").tap();
      assert.equal(await page.locator("#pinsList .entry").count(), 2);
      await holds("two pinned");
      await shot("two");
      await page.locator("#pinsList .tack").first().tap();
      await page.waitForFunction(() => document.querySelectorAll("#pinsList .entry").length === 1);
      await page.locator("#pinsList .tack").first().tap();
      await page.waitForFunction(() => document.getElementById("pins").hidden);
      assert.ok(Math.abs(await top() - before) < 1.5, `and when the last one goes: ${await top() - before} px`);
    });
  });
}

test("what another person pinned is said, and is not theirs to take down; a refusal is said", { skip }, async () => {
  await open(SCREENS[0], async ({ page, gaia }) => {
    const theirs = page.locator(`#thread [data-key="reply:${id(7)}"] .tack`);
    assert.equal(await theirs.isDisabled(), true);
    assert.match(await theirs.getAttribute("aria-label"), /^Pinned by Grace /);
    await page.locator(`#thread [data-key="take:261225130007"] .tack`).tap();
    await page.waitForFunction(() => document.getElementById("status").textContent === "Not pinned. Ask Ada.");
    assert.equal(gaia.asked.length, 1);
    await page.waitForFunction(() => !document.querySelector('#thread [data-key="take:261225130007"] .tack').disabled); // and can be touched again
    assert.equal(await page.locator("#pinsBar strong").textContent().then((words) => /^Pinned by Grace/.test(words)), true);
  }, { pinned: [[`reply:${id(7)}`, { by: "Grace", at: at(2) }]], refuse: "Ask Ada." });
});

test("who only reads is offered no pin", { skip }, async () => {
  await open(SCREENS[0], async ({ page }) => {
    assert.equal(await page.locator("#thread .tack").count(), 0);
    assert.equal(await page.locator("#pinsBar").isVisible(), true);
  }, { pinned: [[`reply:${THREE.id}`, { by: "Orpheus", at: at(290) }]], thread: { talk: false, why: "You read this." } });
});
