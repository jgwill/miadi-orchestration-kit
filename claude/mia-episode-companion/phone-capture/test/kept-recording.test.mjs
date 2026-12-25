// A recording survives the page closing or reloading (jgwill/miadi-orchestration-kit#232). Episode 587,
// take 261210220958: Guillaume left the recording page on his iPhone for about 15 s, came back, and
// Stop & send could not reach gaia. A page iOS reloads or closes loses what it held in memory, so the
// page keeps every slice in its own storage (IndexedDB) until gaia has stored the take. This runs the
// page in WebKit with its real storage. It needs Playwright, found from PHONE_CAPTURE_PLAYWRIGHT as in
// scrolled-stop.test.mjs, and is skipped without it.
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

test("a recording the page lost to a reload is sent from what the phone kept, once, under its own recording id", { skip: pw ? false : "no Playwright: set PHONE_CAPTURE_PLAYWRIGHT" }, async () => {
  const { webkit, devices } = pw;
  const json = (body) => ({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  let gaiaAnswers = false;
  const asked = [];
  const takes = [];
  const browser = await webkit.launch();
  try {
    const context = await browser.newContext({ ...devices["iPhone 13"] });
    await context.addInitScript(() => {
      // What the page sends as a take, read here: Playwright does not show a Blob body to the route.
      const send = window.fetch.bind(window);
      window.__takes = [];
      window.fetch = async (url, options) => {
        if (String(url).startsWith("api/takes?") && options?.body?.text) window.__takes.push(await options.body.text());
        return send(url, options);
      };
      const mic = async () => ({ getTracks: () => [{ stop() {} }], getAudioTracks: () => [] });
      if (window.MediaDevices) MediaDevices.prototype.getUserMedia = mic;
      window.MediaRecorder = class {
        static isTypeSupported() { return true; }
        constructor() { this.mimeType = "audio/mp4"; this.state = "inactive"; }
        start() { this.state = "recording"; this.timer = setInterval(() => this.ondataavailable?.({ data: new Blob(["x"], { type: "audio/mp4" }) }), 100); }
        stop() { clearInterval(this.timer); this.state = "inactive"; setTimeout(() => this.onstop?.(), 10); }
      };
    });
    await context.route("http://localhost:8798/**", (route) => {
      const request = route.request();
      const url = new URL(request.url());
      const path = url.pathname;
      if (path === "/") return route.fulfill({ status: 200, contentType: "text/html", body: HTML });
      if (path === "/api/episodes") return route.fulfill(json({ success: true, episodes: [{ path: EPISODE, number: 900, title: "Page fixture" }] }));
      if (path === "/api/thread") return route.fulfill(json({ success: true, episode: EPISODE, items: [], presence: { state: "listening" }, recorder: { recording: false } }));
      if (path === "/api/replies") return route.fulfill(json({ success: true, replies: [] }));
      if (path === "/api/links") return route.fulfill(json({ success: true, loom: "", room: "" }));
      if (path === "/api/rulings") return route.fulfill(json({ success: true, rulings: [] }));
      if (path === "/api/recorder" || path === "/api/takes/diagnostic") return route.fulfill(json({ success: true }));
      if (path === "/api/takes/part" && request.method() === "GET") {
        asked.push(url.searchParams.get("rec"));
        return route.fulfill(json({ success: true, rec: url.searchParams.get("rec"), state: "none", bytes: 0, take: null }));
      }
      // While gaia cannot be reached, no part and no take arrives.
      if (!gaiaAnswers) return route.abort("connectionrefused");
      if (path === "/api/takes") {
        takes.push({ rec: url.searchParams.get("rec") });
        return route.fulfill(json({ success: true, episode: EPISODE, take: "261210230000", english: "Heard.", listening: true }));
      }
      return route.fulfill(json({ success: true, bytes: 0 }));
    });
    const page = await context.newPage();
    await page.goto(`http://localhost:8798/?episode=${EPISODE}`);
    await page.waitForFunction(() => !document.getElementById("record").disabled && document.getElementById("record").textContent === "Record");
    await page.tap("#record");
    await page.waitForFunction(() => document.getElementById("record").textContent === "Stop & send");
    await page.waitForTimeout(900);

    // iOS reloads the page while it records. gaia answers again by the time it is back.
    gaiaAnswers = true;
    await page.reload();
    await page.waitForFunction(() => document.getElementById("resultHead").textContent.includes("this phone kept"), null, { timeout: 10000 });
    assert.equal(takes.length, 1, "the kept recording was sent once");
    assert.match((await page.evaluate(() => window.__takes))[0] ?? "", /^x{5,}$/, "it holds the slices recorded before the reload");
    assert.equal(asked[0], takes[0].rec, "gaia was asked what it holds of that recording, under the same id");
    assert.equal(await page.textContent("#record"), "Record");

    // Stored, it is no longer kept: the next opening sends nothing.
    await page.reload();
    await page.waitForFunction(() => document.getElementById("record").textContent === "Record");
    await page.waitForTimeout(800);
    assert.equal(takes.length, 1, "a take gaia stored is not sent again");
  } finally {
    await browser.close();
  }
});

test("Stop & send that cannot reach gaia is kept, sent when the phone is back online, then forgotten", { skip: pw ? false : "no Playwright: set PHONE_CAPTURE_PLAYWRIGHT" }, async () => {
  const { webkit, devices } = pw;
  const json = (body) => ({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  let gaiaAnswers = false;
  const takes = [];
  const browser = await webkit.launch();
  try {
    const context = await browser.newContext({ ...devices["iPhone 13"] });
    await context.addInitScript(() => {
      const mic = async () => ({ getTracks: () => [{ stop() {} }], getAudioTracks: () => [] });
      if (window.MediaDevices) MediaDevices.prototype.getUserMedia = mic;
      window.MediaRecorder = class {
        static isTypeSupported() { return true; }
        constructor() { this.mimeType = "audio/mp4"; this.state = "inactive"; }
        start() { this.state = "recording"; this.timer = setInterval(() => this.ondataavailable?.({ data: new Blob(["x"], { type: "audio/mp4" }) }), 100); }
        stop() { clearInterval(this.timer); this.state = "inactive"; setTimeout(() => this.onstop?.(), 10); }
      };
    });
    await context.route("http://localhost:8796/**", (route) => {
      const request = route.request();
      const url = new URL(request.url());
      const path = url.pathname;
      if (path === "/") return route.fulfill({ status: 200, contentType: "text/html", body: HTML });
      if (path === "/api/episodes") return route.fulfill(json({ success: true, episodes: [{ path: EPISODE, number: 900, title: "Page fixture" }] }));
      if (path === "/api/thread") return route.fulfill(json({ success: true, episode: EPISODE, items: [], presence: { state: "listening" }, recorder: { recording: false } }));
      if (path === "/api/replies") return route.fulfill(json({ success: true, replies: [] }));
      if (path === "/api/links") return route.fulfill(json({ success: true, loom: "", room: "" }));
      if (path === "/api/rulings") return route.fulfill(json({ success: true, rulings: [] }));
      if (path === "/api/recorder" || path === "/api/takes/diagnostic") return route.fulfill(json({ success: true }));
      if (path === "/api/takes/part" && request.method() === "GET") return route.fulfill(json({ success: true, state: "none", bytes: 0, take: null }));
      if (!gaiaAnswers) return route.abort("connectionrefused");
      if (path === "/api/takes") {
        takes.push(url.searchParams.get("rec"));
        return route.fulfill(json({ success: true, episode: EPISODE, take: "261210230100", english: "Heard.", listening: true }));
      }
      return route.fulfill(json({ success: true, bytes: 0 }));
    });
    const page = await context.newPage();
    await page.goto(`http://localhost:8796/?episode=${EPISODE}`);
    await page.waitForFunction(() => !document.getElementById("record").disabled && document.getElementById("record").textContent === "Record");
    await page.tap("#record");
    await page.waitForFunction(() => document.getElementById("record").textContent === "Stop & send");
    await page.waitForTimeout(500);
    await page.tap("#record");
    await page.waitForFunction(() => /Safe on this phone(, whole)?\. gaia does not answer/.test(document.getElementById("safe").textContent));
    assert.equal(await page.textContent("#record"), "Record", "the next recording waits for nothing");

    gaiaAnswers = true;
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await page.waitForFunction(() => /Arrived whole on gaia/.test(document.getElementById("safe").textContent));
    assert.equal(takes.length, 1, "sent when the phone is back online");

    await page.reload();
    await page.waitForFunction(() => document.getElementById("record").textContent === "Record");
    await page.waitForTimeout(800);
    assert.equal(takes.length, 1, "a take gaia stored is no longer kept on the phone");
  } finally {
    await browser.close();
  }
});
