// The talking circle in the page where a person speaks with their companion (Episode 587, take 261223173153,
// jgwill/Miadi#1197): the ways to the ceremony and its circle, and what Miadi says of them to a person it knows.
// The real service answers here on an invented chronicle, a stub stands for Miadi at another address of the same site,
// and the page runs in WebKit at an iPhone's size. Skipped without Playwright (PHONE_CAPTURE_PLAYWRIGHT).
import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { CaptureService, ConcatSegmentJoiner, FileImportDriver, resolveConfig } from "@miadi/capture-service";
import { createApp, StudioRegistry } from "../server.mjs";
import { createConversation, placeKey } from "../../scripts/companion-place.mjs";

const listeners = mkdtempSync(join(tmpdir(), "phone-circle-state-"));
process.env.MIADI_MIA_COMPANION_STATE_DIR = listeners;
process.env.MIADI_DECISIONS_DIR = join(listeners, "decisions");
process.env.MIADI_MIA_DECIDE = "0";
// No value of the host these tests run on names a companion's node.
process.env.MIADI_ETC = "/nonexistent";
delete process.env.MIADI_ORPHEUS_PERSON;
process.env.MIADI_KEEP_POSTED = "off";

function playwright() {
  for (const from of [process.env.PHONE_CAPTURE_PLAYWRIGHT, fileURLToPath(new URL("..", import.meta.url))].filter(Boolean)) {
    try { return createRequire(join(from, "package.json"))("@playwright/test"); } catch { /* next */ }
  }
  return null;
}
const pw = playwright();
const skip = pw ? false : "no Playwright: set PHONE_CAPTURE_PLAYWRIGHT";

const base = mkdtempSync(join(tmpdir(), "phone-circle-"));
const chronicleRoot = join(base, "chronicle");
const EPISODE = "2026-12-22-episode-905-what-a-season-is-made-of";
const PLAIN = "2026-12-01-episode-904-a-garden-in-winter";
const ROOT = "11111111-830b-4716-881f-000000000905";
const SEASON = "2518beec-830b-4716-881f-000000000905";
const UNNAMED = "33333333-830b-4716-881f-000000000905"; // its notes name a circle and not its id
const CIRCLE = "circle:1798000000000:season";
const INTENTION = `Une. Première conversation sur ce chapitre un peu surprenant, qui permet de relier les saisons entre elles.\n\n${"What each season brings to the garden is told by the person who worked in it, and the others listen until they are done. ".repeat(7).trim()}`;

const beat = (place) => writeFileSync(join(listeners, `${placeKey(place)}.listening.json`), JSON.stringify({ state: "listening", pid: process.pid, at: new Date().toISOString(), takes: [] }));
const beating = [];
setInterval(() => beating.forEach(beat), 10_000).unref();

for (const path of [EPISODE, PLAIN]) {
  mkdirSync(join(chronicleRoot, path), { recursive: true });
  writeFileSync(join(chronicleRoot, path, "episode.yaml"), `episode: ${Number(/episode-(\d+)/.exec(path)[1])}\n`);
}
function ceremony(id, { circle, intention, door = "miadi:/api/circles/x/ceremonies" }) {
  mkdirSync(join(chronicleRoot, EPISODE, "ceremonies", id), { recursive: true });
  writeFileSync(join(chronicleRoot, EPISODE, "ceremonies", id, "notes.md"), `# Ceremony ${id}\n\n**Opened:** 2026-12-23T17:25:00.000Z by Ada through ${door}\n**Circle:** ${circle}\n\n## Intention\n\n- ${intention}\n`);
}
function talks(id, at, companion = "mia") {
  const made = createConversation(join(chronicleRoot, EPISODE), { ceremony: id, companion, people: [{ name: "Ada" }], at });
  beating.push(made.path);
  beat(made.path);
  return made.path;
}
ceremony(ROOT, { circle: "Episode 905 Root Circle (<miadi-circle:circle:1797000000000:root05>)", intention: "What a season is made of.", door: `https://miadi.test/api/chronicle/episodes/${EPISODE}/circle` });
ceremony(SEASON, { circle: `Seasons meet Weavers (<miadi-circle:${CIRCLE}>)`, intention: INTENTION.replace(/\s+/g, " ") });
ceremony(UNNAMED, { circle: "The small table", intention: "Say what is left to plant before the frost." });
const TALK = talks(SEASON, new Date(2026, 11, 23, 17, 25));
const SMALL = talks(UNNAMED, new Date(2026, 11, 23, 18, 0), "orpheus");

// Miadi, as its door answers (jgwill/Miadi, app/api/ceremony/[id]/glance): by who is signed in, and readable from the
// phone page's own address only.
const seat = (name, being = "human", facilitates = false) => ({ name, being, facilitates });
const SEATED = [seat("Grace", "human", true), seat("Ada"), seat("Hedy"), seat("Mary"), ...["Mia", "Orpheus", "Ava", "Miette"].map((name) => seat(name, "agent"))];
const glanceOf = (id) => ({
  ceremony: { id, type: "talking_circle", direction: "east", opened: "2026-12-23T17:25:00.000Z", closed: false, intentions: [INTENTION] },
  circle: { id: CIRCLE, name: "Seasons meet Weavers" }, seated: SEATED, unnamed: 0, turns: { count: 3, last: { by: "Grace", at: "2026-12-23T19:40:00.000Z" } },
});
let url = "", room = "", browser = null, answer = glanceOf, asked = [], server = null, open = true;
const miadi = createServer((req, res) => {
  const at = new URL(req.url, "http://miadi");
  const named = /^\/api\/ceremony\/([^/]+)\/glance$/.exec(at.pathname);
  if (!named) { res.writeHead(200, { "content-type": "text/html" }).end(`<title>Miadi</title><h1>${at.pathname}</h1>`); return; }
  const who = /miadi_identity=(\w+)/.exec(req.headers.cookie ?? "")?.[1] ?? "";
  asked.push({ ceremony: named[1], who });
  if (!open) { req.socket.destroy(); return; }
  const say = (status, body) => res.writeHead(status, { "content-type": "application/json", vary: "origin", ...(req.headers.origin === url ? { "access-control-allow-origin": url, "access-control-allow-credentials": "true" } : {}) }).end(JSON.stringify(body));
  if (!who) return say(401, { error: "Sign in first" });
  if (who !== "ada") return say(403, { error: "This ceremony's circle is not open to you", reader: "Cleo" });
  say(200, answer(named[1]));
});

before(async () => {
  await new Promise((done) => miadi.listen(0, "127.0.0.1", done));
  room = `http://localhost:${miadi.address().port}`;
  const config = resolveConfig({}, { port: 8799, host: "127.0.0.1", takesDir: join(base, "takes"), driver: "file-import", publicBaseUrl: "https://gaia.invalid:8443", chronicleRoot, mwApiUrl: "http://wheel.invalid", language: "en" });
  const parts = {
    driver: new FileImportDriver(), joiner: new ConcatSegmentJoiner(),
    transcriber: { name: "stub", async transcribe() { return { transcription: "Hello.", translation: "Hello.", model: "stub", language: "en" }; } },
    registryClient: new StudioRegistry({ register: async () => ({ ok: true, id: "capture:stub" }) }),
  };
  server = createServer(createApp({
    service: new CaptureService({ config, ...parts }), studio: new CaptureService({ config: { ...config, chronicleRoot: base }, ...parts }), links: { room },
    chronicleRoot, uploadsDir: join(base, "uploads"), repliesDir: join(base, "replies"), listenerDir: listeners, readGateLedger: join(base, "none.jsonl"), recoverEveryMs: 0,
    askMiadi: async () => null, openCompanion: async ({ takes }) => ({ state: "starting", takes }), newConversation: async () => { throw new Error("nothing is started here"); },
  }));
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  url = `http://localhost:${server.address().port}`;
  if (pw) browser = await pw.webkit.launch();
});
beforeEach(() => { answer = glanceOf; asked = []; open = true; });
after(async () => { await browser?.close(); for (const one of [server, miadi]) { one.close(); one.closeAllConnections(); } });

function fakeRecorder() {
  Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia: async () => ({ getTracks: () => [{ stop() {} }], getAudioTracks: () => [] }) }, configurable: true });
  window.MediaRecorder = class {
    static isTypeSupported() { return true; }
    constructor() { this.mimeType = "audio/mp4"; this.state = "inactive"; }
    start() { this.state = "recording"; }
    stop() { this.state = "inactive"; setTimeout(() => this.onstop?.(), 10); }
    pause() { this.state = "paused"; }
    resume() { this.state = "recording"; }
  };
}

/** The page at `place`, on a phone signed in on Miadi as `who`, or as nobody. */
async function phone(place, work, { who = "ada", width = 0 } = {}) {
  const device = pw.devices["iPhone 13"];
  const context = await browser.newContext({ ...device, ...(width ? { viewport: { ...device.viewport, width } } : {}) });
  try {
    await context.addInitScript(fakeRecorder);
    const signIn = (name) => context.addCookies([{ name: "miadi_identity", value: name, url: room, sameSite: "Lax", httpOnly: true }]);
    if (who) await signIn(who);
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => { if (!/due to access control checks|Load failed/.test(error.message)) errors.push(error.message); });
    await page.goto(`${url}/?episode=${encodeURIComponent(place)}&play=0`);
    await page.locator("#menuState", { hasText: /listening/ }).waitFor();
    await work({
      page, context, signIn,
      line: page.locator("#whereOpen"), where: page.locator("#where"), ways: page.locator("#ways a"),
      top: (selector) => page.locator(selector).evaluate((node) => node.getBoundingClientRect().top),
      hrefs: (selector) => page.locator(selector).evaluateAll((all) => all.map((one) => [one.textContent.trim(), one.href])),
      shot: (name) => (process.env.MESSAGE_SHOTS ? page.screenshot({ path: join(process.env.MESSAGE_SHOTS, `${name}.png`) }) : null),
    });
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
}
const ceremonyAt = (id, more = "") => `${room}/ceremony/${id}${more}`;
const circleAt = (id) => `${room}/circles/${encodeURIComponent(id)}`;

test("from a ceremony's conversation one touch opens the ceremony, and one its circle", { skip }, async () => {
  await phone(TALK, async ({ page, context, ways, hrefs, shot }) => {
    await ways.nth(1).waitFor();
    assert.deepEqual(await hrefs("#ways a"), [["Ceremony", ceremonyAt(SEASON)], ["Circle", circleAt(CIRCLE)]]);
    await shot("1-one-touch");
    for (const [name, address] of [["Ceremony", ceremonyAt(SEASON)], ["Circle", circleAt(CIRCLE)]]) {
      const [opened] = await Promise.all([context.waitForEvent("page"), page.getByRole("link", { name, exact: true }).tap()]);
      await opened.waitForLoadState();
      assert.equal(opened.url(), address);
      await opened.close();
    }
    assert.equal(new URL(page.url()).searchParams.get("episode"), TALK, "this page stays where it is");
    await page.getByRole("button", { name: "Episode and conversations", exact: true }).tap();
    assert.deepEqual((await hrefs("#links a")).map(([words]) => words), ["Open the room", "Open this ceremony's drawings", "Open the episode's drawings"]);
    await page.locator("#links").scrollIntoViewIfNeeded();
    await shot("2-menu");
    assert.deepEqual(asked, [], "Miadi is asked nothing until the person opens it");
  });
});

test("a touch on the line at the top says the intention in full and who is seated, over the page", { skip }, async () => {
  await phone(TALK, async ({ page, line, where, top, hrefs, shot }) => {
    await line.waitFor();
    const record = await top("#record");
    await line.tap();
    await where.getByText("Who is seated").waitFor();
    assert.equal(await top("#record"), record, "nothing under it moves");
    const said = await where.innerText();
    assert.match(said, /Seasons meet Weavers/);
    assert.ok(said.includes(INTENTION.split("\n").at(-1)), "the intention is whole");
    assert.match(said, /Grace \(facilitates\) · Ada · Hedy · Mary/);
    assert.match(said, /Agents: Mia · Orpheus · Ava · Miette/);
    assert.match(said, /3 turns spoken, the last by Grace on Dec 23 at/);
    assert.deepEqual((await hrefs("#where a")).map(([, address]) => address), [ceremonyAt(SEASON), circleAt(CIRCLE), ceremonyAt(SEASON, "#turns")]);
    assert.equal(await page.locator("#filter").isVisible(), false, "it stands alone in the menu's place");
    await shot("3-where");
    const inSight = async (node) => { const box = await node.boundingBox(); return box.y >= 0 && box.y + box.height <= page.viewportSize().height; };
    assert.equal(await inSight(where.getByText(/3 turns/)), true, "who is seated and the turns are seen before a long intention");
    await page.locator("companion-menu").evaluate((menu) => { const panel = menu.shadowRoot.querySelector(".panel"); panel.scrollTop = panel.scrollHeight; });
    await shot("4-where-end");
    const end = await where.evaluate((node) => [node.lastElementChild.getBoundingClientRect().bottom, innerHeight]);
    assert.ok(end[0] <= end[1], `its last line ends at ${end[0]} px of ${end[1]}`);
    await page.getByRole("button", { name: "Close: Where this conversation is held" }).tap();
    assert.equal(await where.innerText(), "", "nothing Miadi said stays in the page");
    await page.getByRole("button", { name: "Episode and conversations", exact: true }).tap();
    assert.equal(await page.locator("#filter").isVisible(), true, "the menu is the menu again");
    await line.tap();
    await where.getByText("Who is seated").waitFor();
    await line.tap();
    assert.equal(await where.isVisible(), false, "a second touch closes it");
    // The whole line of the top answers, so a thumb needs not find the small words above Record.
    const bar = await page.locator("companion-menu").evaluate((menu) => { const box = menu.shadowRoot.querySelector(".bar").getBoundingClientRect(); return [box.right, box.top, box.bottom]; });
    assert.ok(bar[2] - bar[1] >= 44, `it is ${bar[2] - bar[1]} px high`);
    for (const y of [bar[1] + 2, bar[2] - 2]) {
      await page.touchscreen.tap(bar[0] - 20, y);
      await where.getByText("Who is seated").waitFor();
      await page.touchscreen.tap(bar[0] - 20, y);
      await where.waitFor({ state: "hidden" });
    }
  });
});

test("a person Miadi does not know reads the way to sign in, and the rest once they come back", { skip }, async () => {
  await phone(TALK, async ({ page, context, line, where, signIn, hrefs, shot }) => {
    await line.tap();
    const door = where.getByRole("link", { name: "Sign in on Miadi" });
    await door.waitFor();
    assert.equal(await door.getAttribute("href"), `${room}/me?next=${encodeURIComponent(`/ceremony/${SEASON}`)}`);
    const said = await where.innerText();
    assert.match(said, /Seasons meet Weavers[\s\S]*Why this ceremony, in its first words/);
    assert.doesNotMatch(said, /Grace|Hedy|until they are done/);
    assert.equal((await hrefs("#where a")).length, 1, "the way in is the one way");
    await shot("5-sign-in");
    const [opened] = await Promise.all([context.waitForEvent("page"), door.tap()]);
    await signIn("ada");
    await opened.close();
    assert.equal(await where.isVisible(), true, "it stays open while they sign in");
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await where.getByText(/Grace \(facilitates\)/).waitFor();
    // Signed in as somebody else since: what was read goes.
    await signIn("cleo");
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await where.getByText("You are signed in on Miadi as Cleo, and this circle is not open to you. If you were given an invitation code, enter it on the circle's page. You can still speak with Mia here.").waitFor();
    assert.deepEqual((await hrefs("#where a")).map(([, address]) => address), [circleAt(CIRCLE)], "the ceremony would refuse them, and the circle's page takes a code");
    assert.doesNotMatch(await where.innerText(), /Grace|Hedy|until they are done/);
    await shot("6-outside");
  }, { who: "" });
});

test("when Miadi does not answer, the page says so, keeps the ways there and what was read, and asks again on a touch", { skip }, async () => {
  open = false;
  await phone(TALK, async ({ page, line, where, hrefs, shot }) => {
    await line.tap();
    await where.getByText("Miadi did not answer. It has the whole intention and who is seated.").waitFor();
    assert.deepEqual((await hrefs("#where a")).map(([, address]) => address), [ceremonyAt(SEASON), circleAt(CIRCLE)]);
    await shot("7-silent");
    open = true;
    await where.getByRole("button", { name: "Ask again" }).tap();
    await where.getByText(/Grace \(facilitates\)/).waitFor();
    open = false; // they unlock the phone where the signal is weak
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await where.getByText(/^Miadi did not answer now\. This is what it said at /).waitFor();
    assert.match(await where.innerText(), /Grace \(facilitates\)/, "what they read stays");
  });
});

test("the episode's own conversation shows the circle of its root ceremony, and one with none shows nothing new", { skip }, async () => {
  beating.push(EPISODE, PLAIN); beat(EPISODE); beat(PLAIN);
  let withCircle = 0;
  await phone(EPISODE, async ({ page, line, ways, hrefs, top, shot }) => {
    await ways.nth(1).waitFor();
    assert.deepEqual(await hrefs("#ways a"), [["Ceremony", ceremonyAt(ROOT)], ["Circle", circleAt("circle:1797000000000:root05")]]);
    assert.equal((await line.innerText()).trim(), "Root Circle · What a season is made of", "its circle first, as the other conversations say theirs");
    assert.deepEqual((await hrefs("#links a")).map(([words]) => words), ["Open the room", "Open the drawings"]);
    withCircle = await top("#record");
    await page.locator("#says").waitFor();
    await shot("8-root");
  });
  await phone(PLAIN, async ({ page, line, ways, top }) => {
    await page.locator("#noteText", { hasText: "A garden in winter" }).waitFor();
    assert.deepEqual([await line.isVisible(), await ways.count()], [false, 0]);
    assert.equal(await top("#record"), withCircle, "the top is as small with a circle as without");
  });
});

test("while a take is in hand no way out stands beside Stop, and the intention can still be read", { skip }, async () => {
  await phone(TALK, async ({ page, line, where, ways, shot }) => {
    await ways.first().waitFor();
    await page.locator("#record").tap();
    await page.locator("#record", { hasText: "Stop & send" }).waitFor();
    assert.equal(await page.locator("#ways").isVisible(), false);
    await page.getByRole("button", { name: "Pause" }).waitFor();
    await shot("9-recording");
    await line.tap();
    await where.getByText("Who is seated").waitFor();
    // What it covers is said at the top: that the take goes on, and its time.
    await page.locator("#menuState", { hasText: /^Recording 0:0[1-9]$/ }).waitFor();
    await shot("9-recording-where");
    assert.deepEqual(await page.locator("#where a, #links a").evaluateAll((all) => [...new Set(all.map((one) => getComputedStyle(one).pointerEvents))]), ["none"]);
    await line.tap();
    assert.equal(await page.locator("#record").innerText(), "Stop & send");
    assert.equal((await page.locator("#menuState").innerText()).trim(), "Mia is listening", "with Stop in sight again, the top says who listens");
  });
});

test("on the smallest phone the ways stand clear of the plus, and a circle named without its id has no link", { skip }, async () => {
  await phone(SMALL, async ({ page, line, where, hrefs, shot }) => {
    await page.locator("#ways a").first().waitFor();
    assert.deepEqual(await hrefs("#ways a"), [["Ceremony", ceremonyAt(UNNAMED)]]);
    answer = (id) => ({ ceremony: { id, type: "talking_circle", direction: "east", opened: "2026-12-23T18:00:00.000Z", closed: true, intentions: [] }, circle: null, seated: [], unnamed: 2, turns: { count: 0, last: null } });
    await line.tap();
    await where.getByText("2 seats without a name.").waitFor();
    assert.match(await where.innerText(), /The small table\s+This ceremony is closed\.[\s\S]*Nobody has spoken in the ceremony itself\.[\s\S]*No intention was written when it was opened\./);
    await shot("10-small-phone");
  }, { width: 320 });
  await phone(TALK, async ({ page, ways }) => {
    await ways.nth(1).waitFor();
    const plus = await page.locator("companion-extras").evaluate((node) => node.shadowRoot.querySelector(".plus").getBoundingClientRect().right);
    const first = await ways.first().boundingBox();
    assert.ok(first.x >= plus, `the first way starts at ${first.x}, the plus ends at ${plus}`);
    for (const one of [first, await ways.nth(1).boundingBox()]) assert.ok(one.height >= 44 && one.x + one.width <= 320, JSON.stringify(one));
  }, { width: 320 });
});

test("the service names the ceremony of each conversation, and its own address only when a phone reaches it", async () => {
  const { conversations } = await (await fetch(`${url}/api/conversations?episode=${EPISODE}`)).json();
  assert.deepEqual(conversations.map((one) => [one.path, one.ceremony, one.circle]), [
    [EPISODE, ROOT, { id: "circle:1797000000000:root05", name: "Episode 905 Root Circle" }],
    [TALK, SEASON, { id: CIRCLE, name: "Seasons meet Weavers" }],
    [SMALL, UNNAMED, { name: "The small table" }],
  ]);
  const [plain] = (await (await fetch(`${url}/api/conversations?episode=${PLAIN}`)).json()).conversations;
  assert.deepEqual([plain.path, "ceremony" in plain, "circle" in plain], [PLAIN, false, false]);
  assert.deepEqual(await (await fetch(`${url}/api/links`)).json(), { success: true, loom: "", room, page: "https://gaia.invalid:8443" });
});
