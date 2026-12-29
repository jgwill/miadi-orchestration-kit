// The start in somebody's own account as they see it, on a real phone browser (jgwill/miadi-orchestration-kit#291).
// Skipped without Playwright (PHONE_CAPTURE_PLAYWRIGHT, as in scrolled-stop.test.mjs). gaia is played by the routes below.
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
const EPISODE = "2026-12-28-episode-907-x", TAKE = "261228220938";

const HEARD = [{ kind: "take", take: TAKE, at: "2026-12-29T03:09:38.000Z", text: "Hello Mia.", by: { name: "Gerico", you: true } }];

async function phone(presence, answer, items = HEARD, first = ".start-where button") {
  const browser = await pw.webkit.launch(), page = await (await browser.newContext({ ...pw.devices["iPhone 13"] })).newPage(), asked = [], sent = [];
  page.setDefaultTimeout(20_000);
  await page.addInitScript(() => {
    window.MediaRecorder = class {
      static isTypeSupported() { return true; }
      constructor() { this.state = "inactive"; this.mimeType = "audio/mp4"; }
      start() { this.state = "recording"; this.timer = setInterval(() => this.ondataavailable?.({ data: new Blob(["xxxx"], { type: "audio/mp4" }) }), 100); }
      stop() { clearInterval(this.timer); this.state = "inactive"; setTimeout(() => this.onstop?.(), 10); }
    };
    Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia: async () => ({ getTracks: () => [{ stop() {} }] }) } });
  });
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url()), json = (body, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (url.pathname === "/") return route.fulfill({ contentType: "text/html", body: readFileSync(join(HERE, "public/index.html"), "utf8") });
    if (url.pathname.startsWith("/lib/")) {
      const from = createRequire(join(HERE, "package.json")).resolve("@miadi/companion-message/package.json").replace("package.json", "");
      try { return route.fulfill({ contentType: "text/javascript", body: readFileSync(join(from, "dist", url.pathname.split("/").pop()), "utf8") }); } catch { return route.fulfill({ status: 404, body: "" }); }
    }
    if (url.pathname === "/api/episodes") return json({ success: true, defaultEpisode: "", episodes: [{ path: EPISODE, number: 907 }], compositions: [] });
    if (url.pathname === "/api/thread") return json({ success: true, episode: EPISODE, presence: { state: "away", takes: [TAKE], unheard: [TAKE], ...presence }, items });
    if (url.pathname === "/api/companion/start") { asked.push(JSON.parse(route.request().postData())); return json(...answer(asked.length)); }
    if (url.pathname === "/api/replies") return json({ success: true, episode: EPISODE, presence: { state: "away", takes: [], unheard: [], ...presence }, replies: [] });
    if (url.pathname === "/api/takes/part") return json({ success: true, bytes: Number(url.searchParams.get("offset") ?? 0) + (route.request().postDataBuffer() ?? "").length });
    if (url.pathname === "/api/takes" && route.request().method() === "POST") {
      sent.push(url.searchParams.get("start"));
      return json({ success: true, take: "261228221000", episode: EPISODE, words: { en: "And this." }, presence: { state: "away", takes: [], unheard: [], ...presence } });
    }
    return json({ success: true });
  });
  await page.goto(`http://phone.test/?episode=${EPISODE}`);
  await page.waitForSelector(first);
  const shot = (name) => (process.env.SAFE_SHOTS ? page.screenshot({ path: join(process.env.SAFE_SHOTS, `${name}.png`) }) : null);
  const say = async () => { await page.locator("#record").click(); await page.waitForTimeout(600); await page.locator("#record").click(); };
  return { page, asked, sent, say, shot, words: () => page.locator(".start-where p").textContent(), buttons: () => page.locator(".start-where button").allTextContents(), close: () => browser.close() };
}
const OWN = { account: "gerico", seat: true, companion: null, start: null, takeStarts: true, startsThere: true };

test("in their own account one touch starts her, with no question, and a refusal is said there", { skip }, async () => {
  const p = await phone(OWN, (n) => (n === 1 ? [{ success: false, error: "Touch it on your phone or your tablet. Mia was not started." }, 403] : [{ success: true, companion: { state: "starting", takes: [TAKE] } }]));
  try {
    assert.deepEqual(await p.buttons(), ["Start Mia"]);
    assert.equal(await p.words(), "She runs in your account gerico, and acts there without asking you each time.");
      assert.equal(await p.page.locator("#listening").textContent(), "Mia runs in your account gerico. A message you send starts her.");
    assert.equal(await p.page.locator("#startSeatRow").isVisible(), false);
    assert.ok((await p.page.locator(".start-where button").boundingBox()).height >= 44);
    await p.shot("own-account");
    await p.page.locator(".start-where button").click();
    await p.page.waitForFunction(() => /was not started/.test(document.querySelector(".start-where p").textContent));
    await p.page.locator(".start-where button").click();
    await p.page.waitForFunction(() => !document.querySelector(".start-where button"));
    assert.deepEqual(p.asked, [1, 2].map(() => ({ episode: EPISODE, take: TAKE })));
    await p.shot("own-account-starting");
  } finally { await p.close(); }
});

test("a conversation where nothing waits has the button by itself, and what a refusal says stays", { skip }, async () => {
  const reply = { kind: "reply", id: "05bf5ce9-6f86-4e03-a412-4ddda6411b8f", at: "2026-12-29T03:12:00.000Z", text: "Hello.", audio: false };
  for (const items of [[], [...HEARD, reply]]) {
    const p = await phone(OWN, (n) => (n === 1 ? [{ success: false, error: "Mia was not started." }, 403] : [{ success: true, companion: { state: "starting", takes: [] } }]), items);
    try {
      assert.deepEqual([await p.buttons(), await p.page.locator("#startHere button").count()], [["Start Mia"], 1]);
      assert.match(await p.page.locator("body").innerText(), /Your message starts Mia/);
      assert.doesNotMatch(await p.page.locator("body").innerText(), /Nobody is listening/);
      if (!items.length) await p.shot("nothing-said-yet");
      await p.page.locator(".start-where button").click();
      await p.page.waitForFunction(() => /was not started/.test(document.querySelector(".start-where p").textContent));
      await p.page.evaluate(() => window.dispatchEvent(new Event("online"))); // the page reads the conversation again
      await p.page.waitForTimeout(400);
      assert.equal(await p.words(), "Mia was not started.");
      await p.page.locator(".start-where button").click();
      await p.page.waitForFunction(() => !document.querySelector(".start-where button"));
      assert.deepEqual(p.asked, [{ episode: EPISODE }, { episode: EPISODE }]);
    } finally { await p.close(); }
  }
});

test("whoever cannot start her there is told who does", { skip }, async () => {
  const p = await phone({ ...OWN, startsThere: undefined, startedBy: "Jerry" }, () => assert.fail("nothing is asked"), HEARD, "#listening:not(:empty)");
  try {
    assert.equal(await p.page.locator("#listening").textContent(), "Mia answers here from the gerico account, and is not listening right now. Jerry starts her, from their own phone or tablet. A take you record waits for her.".replace("answers here", await p.page.evaluate(() => /answers (.*?) from/.exec(document.getElementById("listening").textContent)[0].replace(/ from$/, ""))));
    assert.equal(await p.page.locator(".start-where, .start-companion").count(), 0);
  } finally { await p.close(); }
});

test("in the account of this service they are asked first, and No starts nothing", { skip }, async () => {
  const p = await phone({ seat: false, companion: null, start: null, takeStarts: true, confirms: "mia" }, () => [{ success: true, companion: { state: "starting", takes: [TAKE] } }]);
  const touch = (words) => p.page.getByRole("button", { name: words, exact: true }).click();
  try {
    assert.deepEqual(await p.buttons(), ["Start Mia in the mia account"]);
    assert.equal(await p.page.locator("#startSeat").isChecked(), false, "a message does not start her there unless they tick it");
    await touch("Start Mia in the mia account");
    assert.equal(await p.words(), "This starts Mia in the mia account, not in yours. Start her there?");
    await p.shot("other-account");
    await touch("No");
    assert.deepEqual([await p.buttons(), p.asked], [["Start Mia in the mia account"], []]);
    await touch("Start Mia in the mia account");
    await touch("Yes, in the mia account");
    await p.page.waitForFunction(() => !document.querySelector(".start-where button"));
    assert.deepEqual(p.asked, [{ episode: EPISODE, take: TAKE, confirmed: true }]);
  } finally { await p.close(); }
});

test("a message starts her in their own account by itself, and in another one only with the box ticked", { skip }, async () => {
  const started = () => [{ success: true, companion: { state: "starting", takes: [] } }];
  const own = await phone(OWN, started);
  try {
    await own.say();
    await own.page.waitForFunction(() => /seat/.test(document.getElementById("result").textContent) && !/No session is listening/.test(document.getElementById("result").textContent));
    assert.deepEqual(own.asked, [{ episode: EPISODE, take: "261228221000" }]);
  } finally { await own.close(); }
  const other = await phone({ seat: false, companion: null, start: null, takeStarts: true, confirms: "mia" }, started);
  try {
    await other.say();
    await other.page.waitForFunction(() => /No session is listening yet/.test(document.getElementById("result").textContent));
    await other.page.evaluate(() => { const box = document.getElementById("startSeat"); box.checked = true; });
    await other.page.waitForFunction(() => document.getElementById("record").textContent.trim() === "Record" || !document.getElementById("record").disabled);
    await other.say();
    await other.page.waitForTimeout(1500);
    assert.deepEqual([other.sent, other.asked], [["0", "1"], []]);
  } finally { await other.close(); }
});
