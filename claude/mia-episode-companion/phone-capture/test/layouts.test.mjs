// The page's parts stand where each screen wants them (jgwill/miadi-orchestration-kit#294, rispecs/companion-page/): on a
// phone the words have the height and the controls are under the thumb, on a tablet the controls are at the left and what
// a message names stands beside the words. Whatever opens, Record is in sight, in its place, and takes the touch.
// This runs the page in WebKit; it needs Playwright, found from PHONE_CAPTURE_PLAYWRIGHT (a directory whose node_modules
// hold @playwright/test), and is skipped without it. With LAYOUT_SHOTS, a folder, it keeps the pictures.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HTML = readFileSync(process.env.PHONE_CAPTURE_PAGE || fileURLToPath(new URL("../public/index.html", import.meta.url)), "utf8");
const LIB = dirname(fileURLToPath(import.meta.resolve("@miadi/companion-message")));
const EPISODE = "2026-09-22-episode-900-the-long-shore";
const FURTHER = `${EPISODE}/ceremonies/2518beec-830b-4716-881f-24a0450c4538/companion/p1`;
const SHOTS = process.env.LAYOUT_SHOTS || "";

function playwright() {
  for (const from of [process.env.PHONE_CAPTURE_PLAYWRIGHT, fileURLToPath(new URL("..", import.meta.url))].filter(Boolean)) {
    try { return createRequire(join(from, "package.json"))("@playwright/test"); } catch { /* next */ }
  }
  return null;
}
const pw = playwright();
const skip = pw ? false : "no Playwright: set PHONE_CAPTURE_PLAYWRIGHT";

const ago = (minutes) => new Date(Date.now() - minutes * 60_000).toISOString();
const id = (n) => `00000000-0000-4000-8000-00000000000${n}`;
const LONG = "The upper path stays dry all day, and the lower one is under water in the afternoon. ".repeat(6);
const ROOM = "https://miadi.example";
const ITEMS = [
  { kind: "take", take: "261225090000", at: ago(60), text: "Tell me what the tide table says about Thursday." },
  { kind: "reply", id: id(1), at: ago(58), take: "261225090000", text: LONG, related: [{ label: "The tide table", href: "https://github.com/ada/shore/issues/4", kind: "issue" }] },
  { kind: "take", take: "261225091000", at: ago(40), text: "Then show me how the walk is decided." },
  { kind: "reply", id: id(2), at: ago(38), take: "261225091000", text: LONG, related: [
    { label: "How the walk is decided", href: `${ROOM}/chronicle/${EPISODE}?diagram=walk.smdf.json`, kind: "diagram" },
    { label: "The walk in pictures", href: `${ROOM}/chronicle/${EPISODE}?file=made%2Fwalk.html`, kind: "file", open: `api/replies/${id(2)}/files/1` },
    { label: "The map to print", href: `${ROOM}/chronicle/${EPISODE}?file=made%2Fmap.pdf`, kind: "file", open: `api/replies/${id(2)}/files/2` }] },
  { kind: "take", take: "261225092000", at: ago(12), text: "Good. Write to the group." },
  { kind: "reply", id: id(3), at: ago(10), take: "261225092000", text: LONG },
];
const talk = (path, about, name, state) => ({ path, about, people: about ? ["Grace"] : [], companion: { id: "mia", name }, presence: { state }, circle: { id: "circle:1:a", name: "Shore keepers" }, ceremony: { id: "2518beec-830b-4716-881f-24a0450c4538" }, at: ago(900) });

// What the page can say in its one place: a short one, and its longest.
const LINES = [
  ["status", "This browser cannot record audio/mp4. Use Safari on the iPhone.", "status error"],
  ["link", "gaia has received nothing since 12:40 (35 s, no answer in 30 s). Keep talking: this phone keeps the whole recording and sends what gaia missed as soon as gaia answers.", "link"],
  ["link", "No sound has reached this recording in 20 seconds. If you are speaking, stop, end any call, take off the headset, and record again.", "link"],
  ["status", `The recording stopped by itself. ${"This phone keeps what was recorded until gaia has it. ".repeat(4)}`, "status error"],
];

// What each screen leaves to a page in Safari.
const SCREENS = [
  { name: "iPhone", width: 390, height: 664, kind: "phone" },
  { name: "large iPhone", width: 440, height: 760, kind: "phone" },
  { name: "iPhone on its side", width: 844, height: 342, kind: "side" },
  { name: "iPad upright", width: 820, height: 1106, kind: "tablet" },
  { name: "iPad on its side", width: 1180, height: 746, kind: "tablet" },
];

// In the page: the controls a finger would miss, and the parts that hold more than their width.
function measured() {
  const small = [], wide = [];
  const walk = (root) => root.querySelectorAll("*").forEach((node) => {
    if (node.shadowRoot) walk(node.shadowRoot);
    if (!node.checkVisibility({ visibilityProperty: true })) return;
    const { width, height } = node.getBoundingClientRect();
    // The second line of the top is touched anywhere on the top, and a tick anywhere on its words.
    if (node.matches("button, a[href], select, textarea, input:not([type=checkbox])") && node.id !== "whereOpen" && (width < 43.9 || height < 43.9)) small.push(`${node.tagName} ${node.id || node.className || node.textContent}: ${Math.round(width)} x ${Math.round(height)}`);
  });
  walk(document);
  for (const part of ["body", "main", ".dock", "#words", "#shown", "#talksHere"]) {
    const node = document.querySelector(part);
    if (node.scrollWidth > node.clientWidth + 1) wide.push(`${part} holds ${node.scrollWidth} px in ${node.clientWidth}`);
  }
  return { small, wide };
}

// `records` false: a browser that has no audio/mp4, as WebKit on gaia. `late`: how long gaia takes to name the conversations.
async function open(screen, work, { records = true, late = 0 } = {}) {
  const json = (body) => ({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  const html = (body, headers = {}) => ({ status: 200, contentType: "text/html", headers, body: `<!doctype html><meta name="viewport" content="width=device-width"><p>${body}</p>` });
  const { width, height } = screen;
  const gaia = { items: ITEMS };
  const browser = await pw.webkit.launch();
  try {
    const context = await browser.newContext({ ...pw.devices["iPhone 13"], viewport: { width, height }, screen: { width, height } });
    await context.addInitScript((records) => {
      const every = window.setInterval; window.setInterval = (fn, ms) => every(fn, ms === 10000 ? 300 : ms); // the page asks gaia sooner
      const mic = async () => ({ getTracks: () => [{ stop() {} }], getAudioTracks: () => [] });
      if (window.MediaDevices) MediaDevices.prototype.getUserMedia = mic;
      window.MediaRecorder = class {
        static isTypeSupported() { return records; }
        constructor() { this.mimeType = "audio/mp4"; }
        start() { this.timer = setInterval(() => this.ondataavailable?.({ data: new Blob(["x"], { type: "audio/mp4" }) }), 500); }
        pause() {} resume() {} requestData() {}
        stop() { clearInterval(this.timer); setTimeout(() => { this.ondataavailable?.({ data: new Blob(["end"], { type: "audio/mp4" }) }); this.onstop?.(); }, 10); }
      };
    }, records);
    await context.route("**/*", async (route) => {
      const url = new URL(route.request().url()), path = url.pathname;
      if (url.origin === ROOM) return route.fulfill(html("The board of Miadi"));
      if (url.hostname === "github.com") return route.fulfill(html("An issue"));
      if (path === "/") return route.fulfill({ status: 200, contentType: "text/html", body: HTML });
      const lib = /^\/lib\/companion-message\/(\w+\.js)$/.exec(path);
      if (lib) return route.fulfill({ status: 200, contentType: "text/javascript", body: readFileSync(join(LIB, lib[1]), "utf8") });
      if (path === "/api/episodes") return route.fulfill(json({ success: true, episodes: [{ path: EPISODE, number: 900, title: "The long shore" }] }));
      if (path === "/api/thread") return route.fulfill(json({ success: true, items: gaia.items, presence: { state: "listening" }, recorder: { recording: false } }));
      if (path === "/api/replies") return route.fulfill(json({ success: true, presence: { state: "listening" }, replies: gaia.items.filter((one) => one.kind === "reply").reverse() }));
      if (late && path === "/api/conversations") await new Promise((done) => setTimeout(done, late));
      if (path === "/api/conversations") return route.fulfill(json({ success: true, episode: EPISODE, companions: [{ id: "mia", name: "Mia" }], conversations: [talk(EPISODE, "", "Mia", "listening"), talk(FURTHER, "Who carries the rope", "Orpheus", "away")] }));
      if (path === "/api/links") return route.fulfill(json({ success: true, loom: "", room: ROOM }));
      if (/\/files\/\d$/.test(path)) return route.fulfill(html("The walk in pictures"));
      if (path === "/api/takes/part") {
        gaia.bytes = Number(url.searchParams.get("offset")) + (route.request().postDataBuffer()?.length || 0);
        return route.fulfill(json({ success: true, bytes: gaia.bytes }));
      }
      return route.fulfill(json({ success: true, rulings: [], items: [], take: "261225100000", english: "Heard.", listening: true }));
    });
    const page = await context.newPage();
    page.setDefaultTimeout(60_000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`http://localhost:8799/?episode=${EPISODE}&play=0`, { waitUntil: "commit" });
    await page.waitForFunction(([n, records]) => document.querySelectorAll("#thread .entry").length === n && !document.getElementById("replyControls").hidden
      && document.getElementById("record").disabled === !records && document.getElementById("ways").children.length === 2, [ITEMS.length, records]);
    const box = (selector) => page.locator(selector).first().evaluate((node) => { const { left, top, right, bottom, width: w, height: h } = node.getBoundingClientRect(); return { left, top, right, bottom, width: w, height: h }; });
    const shot = async (name) => { if (SHOTS) await page.screenshot({ path: join(SHOTS, `${width}-${name}.png`) }); };
    // Record stands where it stood, and a touch on its middle reaches it.
    const place = await box("#record");
    const holds = async (when) => {
      assert.deepEqual(await page.evaluate(measured), { small: [], wide: [] }, `${screen.name}, ${when}`);
      assert.deepEqual(await box("#record"), place, `${screen.name}, ${when}: Record moved`);
      assert.equal(await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.id, [(place.left + place.right) / 2, place.top + 20]), "record", `${screen.name}, ${when}: something covers Record`);
      assert.ok(place.top >= 0 && place.bottom <= height, `${screen.name}: Record is on the screen`);
    };
    const record = async () => { await page.locator("#record").tap(); await page.waitForFunction(() => document.getElementById("record").textContent === "Stop & send" && document.getElementById("timer").textContent); };
    const stop = async () => { await page.locator("#record").tap(); await page.waitForFunction(() => document.getElementById("record").textContent === "Record"); };
    const card = page.getByRole("link", { name: /How the walk is decided/ });
    // How far under the words' first line something stands.
    const depth = (locator) => locator.evaluate((node) => node.getBoundingClientRect().top - document.getElementById("words").getBoundingClientRect().top);
    await work({ page, context, gaia, box, shot, holds, record, stop, card, depth });
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}

for (const screen of SCREENS) {
  const { width, height, kind } = screen;

  test(`${screen.name}: Record stays in place and in reach, every control is as large as a finger, and nothing is wider than its part`, { skip }, async () => {
    await open(screen, async ({ page, context, box, shot, holds, record, stop, card, depth }) => {
      const [words, dock, button] = [await box("#words"), await box(".dock"), await box("#record")];
      if (kind === "phone") {
        assert.ok(words.height >= height * 0.6, `the words have ${Math.round(words.height)} px of ${height}`);
        assert.deepEqual([Math.round(dock.bottom), Math.round(words.bottom)], [height, Math.round(dock.top)], "the controls are at the bottom, and the words end there");
        assert.ok(height - button.bottom < 40, "Record is under the thumb");
      } else {
        assert.ok(button.right <= words.left + 1 && Math.round(words.top) === 0 && Math.round(words.bottom) === height, "the controls are at the left, and the words have the height");
      }
      await holds("at rest");
      await shot("rest");
      await record();
      assert.equal(Math.round((await box(".dock")).height), Math.round(dock.height), "the controls are as high while recording");
      await holds("recording");
      await shot("recording");
      await page.locator("companion-menu .toggle").first().tap();
      await holds("recording, the menu open");
      await shot("recording-menu");
      await page.keyboard.press("Escape");
      await card.evaluate((node) => node.scrollIntoView({ block: "center" }));
      await page.waitForTimeout(150);
      const before = await depth(card);
      await card.tap();
      await page.waitForFunction(() => document.querySelector("#stage iframe") && !document.querySelector("#stage p"));
      assert.equal(context.pages().length, 1, "it opened here, so the microphone goes on");
      await holds("recording, a drawing open");
      await shot("recording-drawing");
      const [shown, beside] = [await box("#shown"), await box("#words")];
      if (kind === "tablet") {
        const over = Math.min(shown.right, beside.right) - Math.max(shown.left, beside.left) > 1 && Math.min(shown.bottom, beside.bottom) - Math.max(shown.top, beside.top) > 1;
        assert.equal(over, false, "the drawing hides no word");
        const now = await depth(card);
        assert.ok(now >= 0 && now < beside.height - 40, `the card they touched is ${Math.round(now)} px down the words, of ${Math.round(beside.height)}`);
        assert.ok(shown.width * shown.height > width * height * 0.45, "the drawing has about half of the screen");
      } else assert.deepEqual([shown.left, shown.top, shown.right, shown.bottom].map(Math.round), [beside.left, beside.top, beside.right, beside.bottom].map(Math.round), "the drawing takes the place of the words");
      await page.locator("#shownClose").tap();
      assert.equal(await page.locator("#shown").isVisible(), false);
      assert.equal(await page.locator("#stage iframe").count(), 0, "what played in it stops");
      if (kind !== "tablet") assert.ok(Math.abs(await depth(card) - before) < 1, "the words are where they were left");
      await stop();
      await holds("once it is sent");
      await page.locator("companion-extras .plus").tap();
      assert.deepEqual(await page.evaluate(measured), { small: [], wide: [] }, `${screen.name}, words and pictures to add`);
      await shot("add");
    });
  });
}

// What the page says now, the links it shares its place with, and whether every line of it can be read.
const said = (page) => page.evaluate(() => {
  const says = document.getElementById("says"), now = says.querySelector("[data-now]"), box = now.getBoundingClientRect();
  const over = [...document.querySelectorAll("#ways a, #record, companion-extras")].filter((node) => {
    if (!node.checkVisibility({ visibilityProperty: true })) return false;
    const text = document.createRange();
    text.selectNodeContents(now);
    const other = node.getBoundingClientRect();
    return [...text.getClientRects()].some((line) => line.top < box.bottom - 1 && line.left < other.right && line.right > other.left && line.top < other.bottom && line.bottom > other.top);
  }).map((node) => node.id || node.textContent || node.tagName);
  const middle = document.elementFromPoint((box.left + box.right) / 2, (box.top + box.bottom) / 2);
  return { whole: says.classList.contains("whole"), over, read: now.contains(middle), in: box.left >= 0 && box.top >= 0 && box.right <= innerWidth && box.bottom <= innerHeight,
    links: [...document.querySelectorAll("#ways a")].filter((node) => node.checkVisibility({ visibilityProperty: true })).length };
});

// Mia, on the live page, 2026-12-25: a red line ran over the two links beside it.
for (const screen of [SCREENS[0], SCREENS[2], SCREENS[4]]) {
  test(`${screen.name}: whatever the page says, whole or folded, is read with nothing over it, and Record is free`, { skip }, async () => {
    await open(screen, async ({ page, shot, holds }) => {
      const say = (id, text, className) => page.evaluate(([id, text, className]) => {
        for (const one of ["link", "status"]) document.getElementById(one).textContent = "";
        const node = document.getElementById(id);
        node.className = className; node.hidden = !text; node.textContent = text;
      }, [id, text, className]).then(() => page.waitForTimeout(100));
      for (const [id, text, className] of LINES) {
        await say(id, text, className);
        const seen = await said(page);
        assert.deepEqual([seen.over, seen.read, seen.in], [[], true, true], `${text.slice(0, 40)}… ${JSON.stringify(seen)}`);
        if (screen.kind !== "tablet") assert.equal(seen.links, seen.whole ? 0 : 2, "the links wait while a text is whole");
        await holds(text.slice(0, 40));
        await shot(`says-${text.length}`);
        if (!seen.whole) continue;
        await page.locator("#says [data-now]").tap();
        await page.waitForFunction(() => !document.getElementById("says").classList.contains("whole"));
        const folded = await said(page);
        assert.deepEqual([folded.over, folded.links], [[], 2], "a touch folds it, and the links are back beside it");
      }
      assert.ok((await said(page)).whole === false);
    });
  });
}

for (const screen of [SCREENS[0], SCREENS[2], SCREENS[4]]) {
  test(`${screen.name}: what is said while the page loads makes room for the links that come after it, and for a screen that turns`, { skip }, async () => {
    await open(screen, async ({ page, shot }) => {
      const clear = async (when) => {
        await page.waitForTimeout(300);
        const seen = await said(page);
        assert.deepEqual([seen.over, seen.read, seen.in], [[], true, true], `${when}: ${JSON.stringify(seen)}`);
      };
      assert.match(await page.locator("#says [data-now]").innerText(), /^This browser cannot record/);
      await clear("loaded");
      await shot("says-at-load");
      await page.setViewportSize({ width: screen.height, height: screen.width });
      await clear("turned");
      await page.setViewportSize({ width: screen.width, height: screen.height });
      await clear("turned back");
    }, { records: false, late: 700 });
  });
}

test("a card opens here when a frame can show it, with no microphone and no hold on this page, and in a tab of its own otherwise", { skip }, async () => {
  await open(SCREENS[0], async ({ page, context, card }) => {
    const frame = page.locator("#stage iframe"), steps = () => page.evaluate(() => history.length), before = await steps();
    await card.tap();
    await page.waitForFunction(() => getComputedStyle(document.querySelector("#stage iframe")).visibility === "visible");
    assert.equal(await frame.evaluate((node) => getComputedStyle(node).backgroundColor), "rgb(255, 255, 255)", "a page with no colours of its own can be read");
    assert.match(await frame.getAttribute("src"), /\?diagram=walk\.smdf\.json$/);
    assert.equal(await page.locator("#shownOut").getAttribute("href"), await frame.getAttribute("src"), "and it can still have a tab of its own");
    const kept = await frame.getAttribute("sandbox");
    assert.match(kept, /allow-same-origin/, "the person's sign-in on Miadi holds");
    assert.doesNotMatch(kept, /top-navigation/, "it cannot take the page elsewhere while they record");
    assert.doesNotMatch(await frame.getAttribute("allow"), /microphone/);
    await page.keyboard.press("Escape");
    assert.equal(await frame.count(), 0);
    await page.getByRole("link", { name: /The walk in pictures/ }).tap();
    assert.equal(await frame.getAttribute("sandbox"), "allow-scripts", "a page written in an episode reads nothing of this one");
    await page.locator("#shownClose").tap();
    assert.equal(await steps(), before, "the browser's Back has no step more");
    for (const name of [/The map to print/, /The tide table/]) {
      const [tab] = await Promise.all([context.waitForEvent("page"), page.getByRole("link", { name }).tap()]);
      assert.equal(await frame.count(), 0);
      await tab.close();
    }
  });
});

test("a new message shows as one bar over the words' first line, and it brings them there", { skip }, async () => {
  await open(SCREENS[0], async ({ page, gaia, box, shot }) => {
    await page.locator("#words").evaluate((words) => { words.dispatchEvent(new Event("touchstart")); words.scrollTop = 500; });
    await page.waitForTimeout(150);
    gaia.items = [...ITEMS, { kind: "reply", id: id(4), at: ago(0), take: null, text: "One more thing about the rope." }];
    await page.waitForSelector("#newer", { state: "visible" });
    await shot("new-message");
    const [bar, words] = [await box("#newer"), await box("#words")];
    assert.deepEqual([bar.left, bar.right].map(Math.round), [words.left, words.right].map(Math.round), "it leaves no half of a button beside it");
    await page.locator("#newer").tap();
    await page.waitForFunction((key) => { const top = document.querySelector(`[data-key="reply:${key}"]`).getBoundingClientRect().top - document.getElementById("words").getBoundingClientRect().top; return top >= 0 && top < 60; }, id(4));
    assert.equal(await page.locator("#newer").isVisible(), false);
  });
});

test("on a tablet the other conversations are one touch away, and they wait while a recording is in hand", { skip }, async () => {
  await open(SCREENS[4], async ({ page, record, stop }) => {
    const other = page.locator("#talksHere").getByRole("button", { name: /Who carries the rope/ });
    await record();
    assert.equal(await other.isDisabled(), true);
    await stop();
    await other.tap();
    await page.waitForFunction((path) => new URL(location.href).searchParams.get("episode") === path, FURTHER);
    // The list is drawn again once gaia has named the conversations, which comes after the address has changed.
    await page.locator('#talksHereList [aria-current="true"]', { hasText: "Who carries the rope" }).waitFor();
  }, { late: 700 });
});

test("while the keyboard is up, Record and the words that go with it stand above it", { skip }, async () => {
  await open(SCREENS[0], async ({ page, box, shot }) => {
    await page.locator("companion-extras .plus").tap();
    await page.locator("companion-extras textarea").focus();
    // Safari on an iPhone keeps the page's height, and moves what is seen down to the field.
    await page.evaluate(() => {
      for (const [name, value] of [["height", 364], ["offsetTop", 120]]) Object.defineProperty(visualViewport, name, { value, configurable: true });
      visualViewport.dispatchEvent(new Event("resize"));
    });
    await page.waitForFunction(() => document.documentElement.hasAttribute("data-typed"));
    await shot("keyboard");
    const [record, field] = [await box("#record"), await box("companion-extras textarea")];
    assert.ok(record.top >= 120 && record.bottom <= 484, `Record is at ${record.top} to ${record.bottom} px, of 120 to 484 seen`);
    assert.ok(field.top >= 120 && field.bottom <= 484, `the field is at ${field.top} to ${field.bottom} px`);
    await page.evaluate(() => { for (const [name, value] of [["height", innerHeight], ["offsetTop", 0]]) Object.defineProperty(visualViewport, name, { value, configurable: true }); visualViewport.dispatchEvent(new Event("resize")); });
    assert.equal(await page.evaluate(() => document.body.getBoundingClientRect().height), 664, "and the page is whole again once it is down");
  });
});
