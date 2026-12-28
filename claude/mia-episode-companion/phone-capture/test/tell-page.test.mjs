// The choice to be told by mail, as the page shows it, and the arrival by a mail's link (jgwill/miadi-orchestration-kit#337,
// rispecs/pin-and-tell/). Runs in WebKit, found from PHONE_CAPTURE_PLAYWRIGHT, and is skipped without it. With TELL_SHOTS, a
// folder, it keeps the pictures. gaia is played by the routes below, and no mail exists here.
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
const EPISODE = "2026-01-02-episode-907-tell-fixture";
const SCREENS = [{ name: "phone", width: 390, height: 664 }, { name: "tablet", width: 1180, height: 820 }];

const id = (n) => `00000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;
const at = (minutes) => new Date(Date.now() - minutes * 60_000).toISOString();
const reply = (n, more = {}) => ({ kind: "reply", id: id(n), at: at(200 - n * 10), text: `Answer ${n}. ${"The upper path stays dry all day, and the lower one is under water in the afternoon. ".repeat(3)}`, ...more });
const ITEMS = Array.from({ length: 10 }, (_, n) => reply(n));

async function open(screen, work, { tell = { on: false }, query = "", pinned = [], older = null } = {}) {
  const gaia = { items: [...ITEMS], tell, asked: [], here: 0, refuse: "", named: [] };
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
      if (path === "/api/episodes") return json({ success: true, defaultEpisode: "", episodes: [{ path: EPISODE, number: 907, title: "Tell" }], compositions: [] });
      if (path === "/api/thread") {
        gaia.here += url.searchParams.get("here") === "1" ? 1 : 0;
        const named = url.searchParams.get("message");
        gaia.named.push(named);
        return json({ success: true, episode: EPISODE, presence: { state: "listening" }, recorder: { recording: false }, ...(older && older.message === named ? { older } : {}), ...(gaia.tell ? { tell: gaia.tell } : {}), ...(pinned.length ? { pinned } : {}), items: gaia.items });
      }
      if (path === "/api/replies") return json({ success: true, presence: { state: "listening" }, replies: [...gaia.items].reverse() });
      if (path === "/api/links") return json({ success: true, loom: "", room: "" });
      if (path === "/api/tell") {
        const asked = route.request().postDataJSON();
        gaia.asked.push(asked);
        if (gaia.refuse) return json({ success: false, error: gaia.refuse }, 409);
        gaia.tell = { on: asked.on };
        return json({ success: true, on: asked.on });
      }
      return json({ success: true, rulings: [], conversations: [], companions: [] });
    });
    const page = await context.newPage();
    page.setDefaultTimeout(60_000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`http://localhost:8799/?episode=${EPISODE}&play=0${query}`, { waitUntil: "commit" });
    await page.waitForFunction((n) => document.querySelectorAll("#thread .entry").length === n && document.getElementById("replyControls").hidden === false, ITEMS.length);
    const box = (selector) => page.locator(selector).first().evaluate((node) => { const { left, top, right, bottom, height, width } = node.getBoundingClientRect(); return { left, top, right, bottom, height, width }; });
    const shot = async (name) => { if (process.env.TELL_SHOTS) await page.screenshot({ path: join(process.env.TELL_SHOTS, `${screen.width}-${name}.png`) }); };
    await work({ page, gaia, box, shot });
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
}

for (const screen of SCREENS) {
  test(`${screen.name}: a person chooses in the menu to be told by mail, and stops it there`, { skip }, async () => {
    await open(screen, async ({ page, gaia, box, shot }) => {
      assert.ok(gaia.here > 0, "a page in front of somebody says so");
      const record = await box("#record");
      await page.locator("#menu").evaluate((menu) => menu.setAttribute("open", ""));
      const row = page.locator("#tellRow"), says = page.locator("#tellSays"), tick = page.locator("#tell");
      await row.waitFor();
      assert.equal(await tick.isChecked(), false, "off until they choose it");
      assert.match(await says.innerText(), /^A mail comes when something is there for you and you are not on this page\. It says from whom/);
      assert.ok((await box("#tellRow")).height >= 44);
      await row.scrollIntoViewIfNeeded();
      await shot("tell-off");
      await row.tap();
      await page.waitForFunction(() => /Then no other, until you come back/.test(document.getElementById("tellSays").textContent));
      assert.deepEqual(gaia.asked, [{ episode: EPISODE, on: true }]);
      assert.equal(await tick.isChecked(), true);
      await shot("tell-on");
      assert.equal(await page.locator("companion-menu").evaluate((node) => [...node.querySelectorAll("#tellRow, #tellSays")].filter((one) => one.scrollWidth > one.clientWidth + 1).length), 0, "nothing is wider than its part");
      assert.doesNotMatch(await page.evaluate(() => document.body.innerText), /@/, "no address is on the page");
      await row.tap();
      await page.waitForFunction(() => !document.getElementById("tell").checked && /It says from whom/.test(document.getElementById("tellSays").textContent));
      assert.deepEqual(gaia.asked.at(-1), { episode: EPISODE, on: false });
      gaia.refuse = "Miadi holds no mail address for you. Ask Ada to add it.";
      await row.tap();
      await page.locator("#tellSays", { hasText: gaia.refuse }).waitFor();
      const before = gaia.here;
      while (gaia.here < before + 3) await page.waitForTimeout(100);
      assert.equal(await says.innerText(), gaia.refuse, "a refusal stays to be read");
      assert.equal(await tick.isChecked(), false);
      await shot("tell-refused");
      await page.locator("#menu").evaluate((menu) => menu.removeAttribute("open"));
      assert.deepEqual(await box("#record"), record, "Record is where it was");
    });
  });

  test(`${screen.name}: the link of a mail brings its message into sight, and something newer does not move it`, { skip }, async () => {
    await open(screen, async ({ page, gaia, box, shot }) => {
      const linked = `#thread .entry[data-key="reply:${id(4)}"]`;
      await page.locator(`${linked}.linked`).waitFor();
      const words = await box("#words"), stands = await box(linked);
      assert.ok(stands.top >= words.top && stands.top <= words.top + 80, `it begins the words: ${stands.top} in ${words.top}`);
      await page.locator("#newer").waitFor();
      assert.ok(stands.top >= (await box("#newer")).bottom, "the button for what is newer does not stand over it");
      await shot("linked");
      gaia.items = [...gaia.items, reply(11, { at: at(0) })];
      await page.waitForFunction((n) => document.querySelectorAll("#thread .entry").length === n, ITEMS.length + 1);
      await page.waitForTimeout(700);
      assert.ok(Math.abs((await box(linked)).top - stands.top) <= 1.5, "what they came for stays where it is");
      assert.doesNotMatch(page.url(), /message=/, "a reload does not bring them back to it");
    }, { query: `&message=reply:${id(4)}`, tell: null });
  });
}

test("phone: a linked message further back than the conversation shows is opened among the pinned ones, and nothing is offered where the host offers nothing", { skip }, async () => {
  const old = reply(60, { at: at(90_000), pinned: { by: "Ada", at: at(1) } });
  await open(SCREENS[0], async ({ page, shot }) => {
    await page.locator(`#pinsList .entry.linked[data-key="pin:reply:${id(60)}"]`).waitFor();
    assert.equal(await page.locator("#pinsList").isVisible(), true);
    const [list, stands] = await page.evaluate(() => ["#pinsList", "#pinsList .linked"].map((one) => document.querySelector(one).getBoundingClientRect().top));
    assert.ok(stands >= list, "it is whole at its top");
    await shot("linked-pin");
    assert.equal(await page.locator("#tellRow").isHidden(), true);
    assert.equal(await page.locator("#tellSays").isHidden(), true);
  }, { query: `&message=reply:${id(60)}`, tell: null, pinned: [old] });
});

for (const screen of SCREENS) {
  test(`${screen.name}: a linked message that is older than what the page shows is said to be, and stays said`, { skip }, async () => {
    const message = `reply:${id(61)}`;
    await open(screen, async ({ page, gaia, box, shot }) => {
      const says = page.locator("#older");
      await says.waitFor();
      assert.match(await says.innerText(), /^The message of this link was sent on .+ at .+\. It is older than what this page shows\.$/);
      const words = await box("#words"), line = await box("#older"), first = await box("#thread .entry");
      assert.ok(line.top >= words.top && line.bottom <= first.top, "it stands over the newest message, in sight");
      assert.equal(await page.locator(".entry.linked").count(), 0);
      await shot("linked-older");
      const asked = gaia.named.length;
      gaia.items = [...gaia.items, reply(11, { at: at(0) })];
      await page.waitForFunction((n) => document.querySelectorAll("#thread .entry").length === n, ITEMS.length + 1);
      assert.equal(await says.isVisible(), true);
      assert.deepEqual([gaia.named[0], gaia.named.slice(asked).filter(Boolean)], [message, []], "gaia is asked about it once, when they arrive");
    }, { query: `&message=${message}`, tell: null, older: { message, at: at(90_000) } });
  });
}

test("phone: a linked message that is nowhere in the conversation says nothing", { skip }, async () => {
  await open(SCREENS[0], async ({ page }) => {
    assert.equal(await page.locator("#older").isHidden(), true);
  }, { query: `&message=reply:${id(62)}`, tell: null });
});
