// Stop answers wherever the page is scrolled (jgwill/miadi-orchestration-kit#208). On iPhone Safari,
// 2026-12-07 (Episode 587, take 261207195859): while recording, scrolled down to read a reply, a tap on
// Stop in the controls that stay at the top did nothing until Guillaume scrolled back up. When the
// document scrolls, Safari shrinks its toolbar, and taps near the top of the viewport go astray. So the
// page scrolls inside body and the document never does: the toolbar stays and Stop takes the first tap.
// This runs the page in WebKit at an iPhone's size; it needs Playwright, found from
// PHONE_CAPTURE_PLAYWRIGHT (a directory whose node_modules hold @playwright/test), and is skipped without it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const HTML = readFileSync(fileURLToPath(new URL("../public/index.html", import.meta.url)), "utf8");
const EPISODE = "2026-09-22-episode-900-page-fixture";

function playwright() {
  for (const from of [process.env.PHONE_CAPTURE_PLAYWRIGHT, fileURLToPath(new URL("..", import.meta.url))].filter(Boolean)) {
    try { return createRequire(join(from, "package.json"))("@playwright/test"); } catch { /* next */ }
  }
  return null;
}

const pw = playwright();

test("Stop answers while the page is scrolled to the last reply, and the document itself never scrolls", { skip: pw ? false : "no Playwright: set PHONE_CAPTURE_PLAYWRIGHT" }, async () => {
  const { webkit, devices } = pw;
  const long = "She answers at length, so the person scrolls down to read. ".repeat(12);
  const items = [];
  for (let i = 0; i < 12; i += 1) {
    const take = `2612071${String(90000 + i)}`;
    items.push({ kind: "take", take, at: new Date(Date.now() - (30 - i) * 60_000).toISOString() });
    items.push({ kind: "reply", id: `r${i}`, take, text: long, at: new Date(Date.now() - (29 - i) * 60_000).toISOString() });
  }
  const json = (body) => ({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  const posted = [];
  const browser = await webkit.launch();
  try {
    const context = await browser.newContext({ ...devices["iPhone 13"] });
    await context.addInitScript(() => {
      const mic = async () => ({ getTracks: () => [{ stop() {} }], getAudioTracks: () => [] });
      if (window.MediaDevices) MediaDevices.prototype.getUserMedia = mic;
      window.MediaRecorder = class {
        static isTypeSupported() { return true; }
        constructor() { this.mimeType = "audio/mp4"; }
        start() { this.timer = setInterval(() => this.ondataavailable?.({ data: new Blob(["x"], { type: "audio/mp4" }) }), 500); }
        // Like the real one: a last chunk, then stop.
        stop() { clearInterval(this.timer); setTimeout(() => { this.ondataavailable?.({ data: new Blob(["end"], { type: "audio/mp4" }) }); this.onstop?.(); }, 10); }
      };
    });
    await context.route("http://localhost:8799/**", (route) => {
      const { pathname } = new URL(route.request().url());
      if (pathname === "/") return route.fulfill({ status: 200, contentType: "text/html", body: HTML });
      if (pathname === "/api/episodes") return route.fulfill(json({ success: true, episodes: [{ path: EPISODE, number: 900, title: "Page fixture" }] }));
      if (pathname === "/api/thread") return route.fulfill(json({ success: true, episode: EPISODE, items, presence: { state: "listening" }, recorder: { recording: false } }));
      if (pathname === "/api/replies") return route.fulfill(json({ success: true, replies: [] }));
      if (pathname === "/api/links") return route.fulfill(json({ success: true, loom: "", room: "" }));
      if (pathname === "/api/rulings") return route.fulfill(json({ success: true, rulings: [] }));
      if (pathname === "/api/takes") posted.push(pathname);
      return route.fulfill(json({ success: true, take: "261207200000", english: "Heard.", listening: true }));
    });
    const page = await context.newPage();
    await page.goto(`http://localhost:8799/?episode=${EPISODE}`);
    await page.waitForFunction(() => !document.getElementById("record").disabled && document.querySelectorAll("#thread .entry").length === 24);
    await page.tap("#record");
    await page.waitForFunction(() => document.getElementById("record").textContent === "Stop & send");

    // He scrolls down to read the oldest reply while still recording.
    await page.evaluate(() => document.querySelector("#thread .entry:last-child").scrollIntoView({ block: "end" }));
    await page.waitForTimeout(300);
    const seen = await page.evaluate(() => {
      const stop = document.getElementById("record").getBoundingClientRect();
      const dock = document.getElementById("record").parentNode.getBoundingClientRect();
      const last = document.querySelector("#thread .entry:last-child").getBoundingClientRect();
      const x = stop.left + stop.width / 2;
      const y = stop.top + stop.height / 2;
      return { documentScrolled: window.scrollY, lastInView: last.bottom <= window.innerHeight + 1 && last.top < window.innerHeight,
        stopInView: stop.top >= 0 && stop.bottom <= window.innerHeight, dockEnd: Math.round(window.innerHeight - dock.bottom), words: Math.round(document.getElementById("words").getBoundingClientRect().bottom - dock.top), hit: document.elementFromPoint(x, y)?.id, x, y };
    });
    assert.equal(seen.documentScrolled, 0, "the document never scrolls, so Safari keeps its toolbar");
    assert.ok(seen.lastInView, "the last reply was scrolled into view");
    assert.ok(seen.stopInView, "Stop stays under the thumb while he reads");
    assert.deepEqual([seen.dockEnd, seen.words], [0, 0], "the controls stand at the bottom edge, and the words end where they begin");
    assert.equal(seen.hit, "record", "nothing covers Stop");

    await page.touchscreen.tap(seen.x, seen.y);
    await page.waitForFunction(() => document.getElementById("record").textContent === "Record");
    assert.deepEqual(posted, ["/api/takes"], "one tap stopped the recording and sent the take");
  } finally {
    await browser.close();
  }
});
