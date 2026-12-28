// The page as a guest and as the host's person see it, on a real phone browser. Skipped without Playwright
// (PHONE_CAPTURE_PLAYWRIGHT, as in scrolled-stop.test.mjs). gaia is played by the routes below.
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
const EPISODE = "2026-12-25-episode-906-readers-fixture", PLACE = `${EPISODE}/ceremonies/102cc0f1-d313-461e-878f-ca67ee592513/companion/2612251335-orpheus`;
const CLOSED = "This conversation is private. Ask Ada to invite you.";
const orpheus = { id: "orpheus", name: "Orpheus", whom: "Orpheus", Her: "Orpheus's", her: "Orpheus's", talks: "in the ceremony" };

async function phone(answers, { silent = () => 0 } = {}) {
  const browser = await pw.webkit.launch();
  const context = await browser.newContext({ ...pw.devices["iPhone 13"] });
  await context.addInitScript(() => {
    window.MediaRecorder = class {
      static isTypeSupported() { return true; }
      constructor() { this.state = "inactive"; this.mimeType = "audio/mp4"; }
      start() { this.state = "recording"; this.timer = setInterval(() => this.ondataavailable?.({ data: new Blob(["xxxx"], { type: "audio/mp4" }) }), 100); }
      stop() { clearInterval(this.timer); this.state = "inactive"; setTimeout(() => this.onstop?.(), 10); }
    };
    Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia: async () => ({ getTracks: () => [{ stop() {} }] }) } });
    const later = window.setTimeout, every = window.setInterval;
    window.setTimeout = (fn, ms) => later(fn, ms === 5000 ? 300 : ms); // the first part
    window.setInterval = (fn, ms) => every(fn, ms === 10000 ? 500 : ms);
  });
  const page = await context.newPage();
  page.setDefaultTimeout(60_000);
  let bytes = 0;
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    const json = (body, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (url.pathname === "/") return route.fulfill({ contentType: "text/html", body: readFileSync(join(HERE, "public/index.html"), "utf8") });
    if (url.pathname.startsWith("/lib/")) {
      const file = createRequire(join(HERE, "package.json")).resolve("@miadi/companion-message/package.json").replace("package.json", "");
      try { return route.fulfill({ contentType: "text/javascript", body: readFileSync(join(file, "dist", url.pathname.split("/").pop()), "utf8") }); } catch { return route.fulfill({ status: 404, body: "" }); }
    }
    if (url.pathname === "/api/takes/part") { bytes += (route.request().postDataBuffer() ?? "").length; const quiet = silent(); return json({ success: true, bytes, ...(quiet ? { silent: quiet } : {}) }); }
    const made = answers(url);
    return made ? json(made[0], made[1]) : json({ success: true });
  });
  return { page, close: () => browser.close() };
}
const shown = (page, id) => page.locator("#" + id).textContent();

test("the page of somebody nobody invited says whom to ask, and offers no recording", { skip }, async () => {
  const p = await phone((url) => (url.pathname === "/api/episodes" ? [{ success: true, defaultEpisode: "", episodes: [], compositions: [], yours: [], closed: CLOSED }] : url.pathname === "/api/thread" ? [{ success: false, error: CLOSED }, 403] : null));
  try {
    await p.page.goto(`http://phone.test/?episode=${EPISODE}`);
    await p.page.waitForFunction((words) => document.getElementById("status").textContent === words, CLOSED);
    assert.equal(await p.page.locator("#record").isDisabled(), true);
  } finally { await p.close(); }
});

test("while Miadi does not answer, a guest's page says so and asks again, and an open one keeps what it shows", { skip }, async () => {
  const AWAY = "Miadi does not answer now, so gaia cannot tell yet if this is open to you.";
  let away = true, refused = 0;
  const p = await phone((url) => {
    if (away && ["/api/episodes", "/api/thread"].includes(url.pathname)) { refused += 1; return [{ success: false, error: AWAY }, 503]; }
    if (url.pathname === "/api/episodes") return [{ success: true, defaultEpisode: "", episodes: [{ path: EPISODE, number: 906 }], compositions: [], yours: [EPISODE], closed: CLOSED }];
    if (url.pathname === "/api/thread") return [{ success: true, episode: EPISODE, presence: { state: "listening" }, items: [{ kind: "take", take: "261225140100", at: "2026-12-25T19:01:00.000Z", text: "Hello.", by: { name: "Grace", you: true } }] }];
    return null;
  });
  const record = () => p.page.locator("#record");
  try {
    await p.page.goto(`http://phone.test/?episode=${EPISODE}`);
    await p.page.waitForFunction((words) => document.getElementById("status").textContent === words, `${AWAY} Trying again in 10 s.`);
    assert.equal(await record().isDisabled(), true);
    away = false;
    await p.page.waitForSelector("#thread .entry");
    assert.deepEqual([await record().isDisabled(), await shown(p.page, "status")], [false, ""]);
    // The app is built again while the page is open.
    away = true;
    refused = 0;
    while (refused < 2) await p.page.waitForTimeout(100);
    assert.deepEqual([await p.page.locator("#thread .entry").count(), await record().isDisabled()], [1, false]);
  } finally { await p.close(); }
});

test("an episode's address brings a guest to the conversation that is theirs there", { skip }, async () => {
  const asked = [];
  let quiet = 6;
  const p = await phone((url) => {
    if (url.pathname === "/api/episodes") return [{ success: true, defaultEpisode: "", episodes: [{ path: EPISODE, number: 906 }], compositions: [], yours: [PLACE], closed: CLOSED }];
    if (url.pathname === "/api/thread") {
      asked.push(url.searchParams.get("episode"));
      return [{ success: true, episode: PLACE, presence: { state: "listening" }, several: true, items: [
        { kind: "take", take: "261225140100", at: "2026-12-25T19:01:00.000Z", text: "Hello Grace.", by: { name: "Ada" } },
        { kind: "reply", id: "a", take: "261225140100", at: "2026-12-25T19:01:30.000Z", text: "Hello Ada.", seat: "orpheus", audio: null, to: { name: "Ada" } },
        { kind: "take", take: "261225140200", at: "2026-12-25T19:02:00.000Z", text: "Hello.", by: { name: "Grace", you: true } },
        { kind: "reply", id: "b", take: "261225140200", at: "2026-12-25T19:02:30.000Z", text: "Hello Grace.", seat: "orpheus", audio: null, to: { name: "Grace", you: true } },
      ] }];
    }
    if (url.pathname === "/api/conversations") return [{ success: true, companions: [orpheus], conversations: [{ path: PLACE, companion: orpheus, people: ["Ada", "Grace"], presence: { state: "listening" } }] }];
    return null;
  }, { silent: () => quiet });
  try {
    await p.page.goto(`http://phone.test/?episode=${EPISODE}`);
    await p.page.waitForSelector("#thread .entry.mia");
    assert.deepEqual([...new Set(asked)], [PLACE]);
    assert.deepEqual(await p.page.locator("#thread .entry.mia .who .to").allTextContents(), ["to you", "to Ada"]);
    if (process.env.SAFE_SHOTS) await p.page.screenshot({ path: join(process.env.SAFE_SHOTS, "guest-thread.png"), fullPage: true });

    // While they record, a microphone that gives nothing is said, and taken back when sound comes.
    await p.page.locator("#record").click();
    await p.page.waitForFunction(() => /^No sound has reached this recording in 6 seconds/.test(document.getElementById("link").textContent));
    if (process.env.SAFE_SHOTS) await p.page.screenshot({ path: join(process.env.SAFE_SHOTS, "no-sound.png") });
    quiet = 0;
    await p.page.waitForFunction(() => document.getElementById("link").textContent === "Sound comes in now.");
    assert.equal(await shown(p.page, "record"), "Stop & send", "the recording goes on");
  } finally { await p.close(); }
});

test("whether new messages play is chosen in the menu, and kept", { skip }, async () => {
  const p = await phone((url) => (url.pathname === "/api/episodes" ? [{ success: true, defaultEpisode: "", episodes: [{ path: EPISODE, number: 906 }], compositions: [] }]
    : url.pathname === "/api/thread" ? [{ success: true, episode: EPISODE, presence: { state: "listening" }, items: [] }] : null));
  try {
    await p.page.goto(`http://phone.test/?episode=${EPISODE}`);
    await p.page.waitForFunction(() => document.getElementById("record").disabled === false);
    const box = p.page.locator("companion-menu #autoplay");
    assert.equal(await box.count(), 1);
    assert.equal(await box.isChecked(), true);
    assert.equal(await box.isVisible(), false, "the menu is closed");
    await p.page.evaluate(() => document.getElementById("menu").setAttribute("open", ""));
    await box.waitFor({ state: "visible" });
    const size = await p.page.locator("label.in-menu:has(#autoplay)").boundingBox();
    assert.ok(size.height >= 44, String(size.height));
    if (process.env.SAFE_SHOTS) { await box.scrollIntoViewIfNeeded(); await p.page.screenshot({ path: join(process.env.SAFE_SHOTS, "menu-play.png") }); }
    await box.uncheck();
    await p.page.goto(`http://phone.test/?episode=${EPISODE}`);
    await p.page.waitForFunction(() => document.getElementById("record").disabled === false);
    assert.equal(await p.page.locator("#autoplay").isChecked(), false);
  } finally { await p.close(); }
});

// jgwill/Miadi#1427: a seat in the circle reads, and Miadi's permissions say whether they answer and whom they may start.
const seated = ({ thread, companions = [] }) => (url) => {
  if (url.pathname === "/api/episodes") return [{ success: true, defaultEpisode: "", episodes: [{ path: EPISODE, number: 906 }], compositions: [], yours: [EPISODE, PLACE], closed: CLOSED }];
  if (url.pathname === "/api/thread") return [{ success: true, episode: PLACE, several: true, items: [
    { kind: "take", take: "261225140100", at: "2026-12-25T19:01:00.000Z", text: "Hello.", by: { name: "Ada" } },
    { kind: "reply", id: "a", take: "261225140100", at: "2026-12-25T19:01:30.000Z", text: "Hello Ada.", seat: "orpheus", audio: null },
    { kind: "take", take: "261225140200", at: "2026-12-25T19:02:00.000Z", text: "Are you there?", by: { name: "Ada" } },
  ], ...thread }];
  if (url.pathname === "/api/conversations") return [{ success: true, companions, conversations: [{ path: PLACE, companion: orpheus, people: ["Ada"], presence: { state: "away" } }] }];
  return null;
};
const away = { state: "away", seat: false, takeStarts: false, start: null };

test("who only reads finds the words, and why they may not answer, in place of a recording", { skip }, async () => {
  const why = 'You read this, and may not answer. Ask Ada for "Talk with Orpheus".';
  const p = await phone(seated({ thread: { presence: away, talk: false, why } }));
  try {
    await p.page.goto(`http://phone.test/?episode=${encodeURIComponent(PLACE)}`);
    await p.page.waitForSelector("#thread .entry.mia");
    await p.page.waitForFunction((words) => document.getElementById("listening").textContent === words, why);
    assert.equal(await p.page.locator("#record").isDisabled(), true);
    assert.equal(await p.page.locator("#thread .thumbs, #thread .start-companion").count(), 0);
    assert.equal(await p.page.locator("#extras").isVisible(), false);
    assert.equal(await p.page.locator("#listening").evaluate((line) => line.scrollHeight - line.clientHeight <= 1), true, "the whole reason shows");
    assert.equal(await p.page.locator("#startSeatRow").isVisible(), false);
    await p.page.waitForFunction(() => document.querySelectorAll("#talk button, #talk a").length > 0);
    assert.equal(await p.page.locator("#talk .start-one").count(), 0, "they may start no companion");
    if (process.env.SAFE_SHOTS) await p.page.screenshot({ path: join(process.env.SAFE_SHOTS, "seat-reads.png") });
  } finally { await p.close(); }
});

test("who may answer and not start is told that their take waits", { skip }, async () => {
  const p = await phone(seated({ thread: { presence: away } }));
  try {
    await p.page.goto(`http://phone.test/?episode=${encodeURIComponent(PLACE)}`);
    await p.page.waitForFunction(() => /A take you record waits here until one starts\.$/.test(document.getElementById("listening").textContent));
    assert.equal(await p.page.locator("#record").isDisabled(), false);
    assert.equal(await p.page.locator("#startSeatRow").isVisible(), false);
    assert.equal(await p.page.locator("#thread .start-companion").count(), 0);
    assert.equal(await p.page.locator("#thread .thumbs").count(), 1);
    if (process.env.SAFE_SHOTS) await p.page.screenshot({ path: join(process.env.SAFE_SHOTS, "seat-talks.png") });
  } finally { await p.close(); }
});
