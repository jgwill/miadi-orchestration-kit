// Nothing makes the page wider than the phone (Guillaume, 2026-12-24, Episode 587, take 261224100817): an address
// typed with a take, 606 characters without a space, made the page 793 px wide on a phone of 390, and a finger dragged
// it to the side. Every place that shows words is given a long one here, at each iPhone's width.
// This runs the page in WebKit; it needs Playwright, found from PHONE_CAPTURE_PLAYWRIGHT (a directory whose
// node_modules hold @playwright/test), and is skipped without it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HTML = readFileSync(process.env.PHONE_CAPTURE_PAGE || fileURLToPath(new URL("../public/index.html", import.meta.url)), "utf8");
const LIB = dirname(fileURLToPath(import.meta.resolve("@miadi/companion-message")));
// As long as the longest episode name of the chronicle, 110 characters.
const EPISODE = "2026-09-22-episode-900-two-people-walk-the-long-shore-and-talk-of-what-the-tide-brings-back-to-them-each-night";
const SHOTS = process.env.MESSAGE_SHOTS || "";

function playwright() {
  for (const from of [process.env.PHONE_CAPTURE_PLAYWRIGHT, fileURLToPath(new URL("..", import.meta.url))].filter(Boolean)) {
    try { return createRequire(join(from, "package.json"))("@playwright/test"); } catch { /* next */ }
  }
  return null;
}
const pw = playwright();
const skip = pw ? false : "no Playwright: set PHONE_CAPTURE_PLAYWRIGHT";

const WORD = "anticonstitutionnellement".repeat(5);
const ADDRESS = "https://tide.example/shore/" + "a-very-long-part-of-an-address_without_a_space%2F".repeat(12);
const at = (minute) => `2026-10-01T10:${String(minute).padStart(2, "0")}:00.000Z`;
const DRAWING = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="2400" height="300"><rect width="2400" height="300" fill="#477b65"/></svg>');
const ITEMS = [
  { kind: "take", take: "261001100000", at: at(0), text: `Look at ${ADDRESS} please.`, message: { text: ADDRESS, pictures: [{ file: "wide.svg", name: WORD }] }, transcriptError: { error: ADDRESS, attempts: 1 } },
  { kind: "reply", id: "words", at: at(1), take: "261001100000", text: `${WORD}\n${ADDRESS}`, related: [
    { label: "The wide drawing " + WORD, href: ADDRESS, kind: "file", open: "api/replies/words/files/0" },
    { label: WORD, href: ADDRESS, kind: "sound", open: "api/replies/words/files/1" }] },
  { kind: "reply", id: "steps", at: at(2), take: null, text: "steps", steps: [{ title: WORD, say: ADDRESS }, { say: "A short one." }], mark: { id: "m-1", doc: `/x/${EPISODE}/diagrams/${WORD}.smdf.json` } },
  { kind: "mark", id: "m-1", at: at(3), lastAt: at(3), doc: `/x/${EPISODE}/diagrams/${WORD}.smdf.json`, drawing: `${WORD}.smdf.json`, title: WORD, elements: [`state:${WORD}`], text: ADDRESS, author: { name: WORD, role: "person" }, status: "answered", replies: [{ author: { name: "Mia", role: "agent" }, text: ADDRESS, at: at(3) }] },
];

test("nothing scrolls sideways at any iPhone's width, whatever the words", { skip }, async () => {
  const { webkit, devices } = pw;
  const json = (body) => ({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  const browser = await webkit.launch();
  try {
    const context = await browser.newContext({ ...devices["iPhone 13"] });
    await context.addInitScript(() => { window.MediaRecorder = Object.assign(class {}, { isTypeSupported: () => true }); });
    await context.route("http://localhost:8799/**", (route) => {
      const { pathname } = new URL(route.request().url());
      if (pathname === "/") return route.fulfill({ status: 200, contentType: "text/html", body: HTML });
      const lib = /^\/lib\/companion-message\/(\w+\.js)$/.exec(pathname);
      if (lib) return route.fulfill({ status: 200, contentType: "text/javascript", body: readFileSync(join(LIB, lib[1]), "utf8") });
      if (/\/pictures\//.test(pathname)) return route.fulfill({ status: 200, contentType: "image/svg+xml", body: decodeURIComponent(DRAWING.split(",")[1]) });
      if (pathname === "/api/episodes") return route.fulfill(json({ success: true, episodes: [{ path: EPISODE, number: 900, title: EPISODE.slice(23).replaceAll("-", " ") }, { path: `2026-09-23-episode-901-${WORD}`, number: 901, title: WORD }] }));
      if (pathname === "/api/thread") return route.fulfill(json({ success: true, items: ITEMS, presence: { state: "waking", session: WORD, takes: ["261001100000"], why: ADDRESS }, recorder: { recording: false } }));
      if (pathname === "/api/replies") return route.fulfill(json({ success: true, presence: { state: "waking", session: WORD, takes: ["261001100000"], why: ADDRESS }, replies: ITEMS.filter((item) => item.kind === "reply").reverse() }));
      if (pathname === "/api/conversations") return route.fulfill(json({ success: true, episode: EPISODE, companions: [{ id: "mia", name: "Mia" }], conversations: [{ path: EPISODE, people: [], companion: { id: "mia", name: "Mia" } }, { path: `${EPISODE}/conversations/${WORD}`, people: [WORD], about: ADDRESS, companion: { id: "mia", name: "Mia" } }] }));
      if (pathname === "/api/links") return route.fulfill(json({ success: true, loom: "https://loom.example", room: "https://miadi.example" }));
      return route.fulfill(json({ success: true, rulings: [], items: [] }));
    });
    const page = await context.newPage();
    page.setDefaultTimeout(120_000); // a busy host took twenty seconds to open it
    await page.goto(`http://localhost:8799/?episode=${EPISODE}&play=0`, { waitUntil: "commit" });
    await page.waitForFunction(() => document.querySelectorAll("#thread .entry").length === 4 && !document.getElementById("replyControls").hidden);
    // What a take that failed says, in the lines the page writes itself.
    await page.evaluate((address) => {
      document.getElementById("resultHead").textContent = "Take 261001100000 is in: " + address;
      document.getElementById("transcript").textContent = address;
      document.getElementById("result").hidden = false;
    }, ADDRESS);
    const past = () => page.evaluate(() => {
      // Each piece of text, cut by the boxes that clip it, and each box itself.
      const out = [];
      const clip = (node, right) => { for (let at = node; at && at !== document.body; at = at.assignedSlot || at.parentElement || at.getRootNode().host) if (getComputedStyle(at).overflowX !== "visible") right = Math.min(right, at.getBoundingClientRect().right); return right; };
      const look = (root) => {
        const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        while (walk.nextNode()) {
          const range = document.createRange();
          range.selectNodeContents(walk.currentNode);
          const right = clip(walk.currentNode.parentElement, range.getBoundingClientRect().right);
          if (right > innerWidth + 0.5) out.push(`${walk.currentNode.parentElement.tagName}.${walk.currentNode.parentElement.className}: ${Math.round(right)}`);
        }
        root.querySelectorAll("*").forEach((node) => { if (node.shadowRoot) look(node.shadowRoot); });
      };
      look(document.body);
      const all = [document.body, document.getElementById("page"), document.getElementById("words")];
      const moved = Math.max(...all.map((one) => { one.scrollLeft = 50; const at = one.scrollLeft; one.scrollLeft = 0; return at; })); // a page that can move to the side does
      // The words and the page clip what is too wide for them, so each is asked whether it holds more than it shows.
      out.push(...[...all, document.querySelector(".dock"), document.querySelector(".head")].filter((one) => one.scrollWidth > one.clientWidth).map((one) => `${one.id || one.className} holds ${one.scrollWidth} px in ${one.clientWidth}`));
      return { body: document.body.scrollWidth, html: document.documentElement.scrollWidth, moved, out };
    });
    for (const width of [320, 375, 390, 430, 440]) {
      await page.setViewportSize({ width, height: 800 });
      for (const open of [false, true]) {
        await page.locator("companion-menu").evaluate((menu, now) => menu.toggleAttribute("open", now), open);
        assert.deepEqual(await past(), { body: width, html: width, moved: 0, out: [] }, `at ${width} px, the menu ${open ? "open" : "closed"}`);
        if (SHOTS && (width === 320 || width === 390)) await page.screenshot({ path: join(SHOTS, `width-${width}-${open ? "menu" : "page"}.png`) });
      }
      await page.locator("companion-menu").evaluate((menu) => menu.removeAttribute("open"));
      // The title is cut inside its own box, on one line.
      assert.deepEqual(await page.locator("companion-menu").evaluate((menu) => {
        const note = menu.shadowRoot.querySelector(".note").getBoundingClientRect();
        return [note.right <= innerWidth, note.height < 30];
      }), [true, true]);
      if (SHOTS && width === 390) {
        await page.locator('[data-key="take:261001100000"]').scrollIntoViewIfNeeded();
        await page.screenshot({ path: join(SHOTS, "width-390-words.png") });
      }
    }
  } finally {
    await browser.close();
  }
});
