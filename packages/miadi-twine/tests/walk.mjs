#!/usr/bin/env node
// Walks a built book in one browser, without the network: the film opened at a scene, the way back, the kept place, each
// scene pressed once by mouse and by finger, a newer book at the same address, a storage with no room left, a long word,
// a fade the browser drops, the keyboard after a page turns, and the same story in the frame of a companion's page, under
// that frame's policy (I2 to I6 of the Film Companion family).
//   node tests/walk.mjs <book.html> [--browser chromium|firefox|webkit] [--shots <folder>] [--width 400]
// Playwright is a tool of the test and not of the package: PLAYWRIGHT_CORE names its folder when Node does not find it.
import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { decide } from "../lib/decision.mjs";
import { readStory } from "../lib/parity.mjs";

const { values: o, positionals: [file] } = parseArgs({ allowPositionals: true, options: { browser: { type: "string", default: "chromium" }, shots: { type: "string" }, width: { type: "string", default: "400" } } });
const playwright = createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE || "playwright-core");
const launch = { chromium: { ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}) }, firefox: process.env.FIREFOX ? { channel: "moz-firefox", executablePath: process.env.FIREFOX } : {}, webkit: {} }[o.browser];
const html = readFileSync(file, "utf8"), story = readStory(html), data = JSON.parse(story.passages.find((p) => p.name === "companion-data").text);
const POLICY = "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'";
const framed = html.replace("<head>", `<head><meta http-equiv="Content-Security-Policy" content="${POLICY}">`);
const attribute = framed.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
const pages = {
  "/book.html": html, "/empty.html": "<title>nothing</title>",
  "/page.html": `<!doctype html><meta charset="utf-8"><title>page</title><style>iframe{width:100%;height:1500px;border:0}</style><script>window.got=[];addEventListener("message",e=>{if(e.source===document.querySelector("iframe").contentWindow)got.push(e.data)})</script><iframe sandbox="allow-scripts" srcdoc="${attribute}"></iframe>`,
};
// The same book, told otherwise: `change` is given what the inserts read, and `inPages` the text of the pages.
const storyAt = html.lastIndexOf("<tw-storydata"), asText = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const told = (change, inPages = (part) => part) => {
  const form = structuredClone(data); change(form);
  return html.slice(0, storyAt) + inPages(html.slice(storyAt)).replace(/(<tw-passagedata[^>]*name="companion-data"[^>]*>)[\s\S]*?(?=<\/tw-passagedata>)/, (_, tag) => tag + asText(JSON.stringify(form)));
};
const server = createServer((q, r) => { const body = pages[q.url.split("?")[0]]; r.writeHead(body ? 200 : 404, { "content-type": "text/html; charset=utf-8" }); r.end(body ?? ""); });
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const origin = `http://127.0.0.1:${server.address().port}`, film = /^https:/.test(data.film.media_ref) ? data.film.media_ref : null;

const browser = await playwright[o.browser].launch(launch), did = [];
const step = async (name, run) => { try { const more = await run(); did.push(`ok   ${name}${more ? `: ${more}` : ""}`); } catch (e) { did.push(`FAIL ${name}: ${e.message.split("\n").slice(0, 14).join(" ")}`); process.exitCode = 1; } };
try {
  const context = await browser.newContext({ viewport: { width: Number(o.width), height: 780 } }), asked = [], wrong = [];
  // Nothing reaches the network. The film's host is answered here by a page that says it is the film.
  const answered = (context) => context.route((url) => url.origin !== origin, (route) => { asked.push(route.request().url()); return film && route.request().url().startsWith(film) ? route.fulfill({ contentType: "text/html", body: "<title>film</title>film" }) : route.abort(); });
  await answered(context);
  const patience = Number(process.env.PATIENCE ?? 9000); // a loaded host needs more
  context.setDefaultTimeout(patience);
  const watch = (page) => { page.on("pageerror", (e) => wrong.push(e.message)); page.on("console", (m) => m.type() === "error" && wrong.push(m.text())); return page; };
  const shot = async (page, name) => { if (o.shots) { mkdirSync(o.shots, { recursive: true }); await page.screenshot({ path: join(o.shots, `${o.browser}-${o.width}-${name}.png`), fullPage: true }); } };
  const label = (id) => data.concepts.find((c) => c.passage === id).label, start = story.passages.find((p) => p.pid === story.startnode).name;
  await context.newPage(); // stays open: a browser may end when its last page closes
  const page = watch(await context.newPage());
  await page.goto(`${origin}/book.html`);
  const heading = page.locator("#page .miadi-label");
  await step("the first page is drawn", async () => { await heading.waitFor(); assert.equal(await heading.innerText(), label(start)); await shot(page, "1-first"); });
  await step("each page draws, shows no code and is not wider than the window", async () => {
    for (const p of data.passages) {
      await page.evaluate((id) => window.go(id), p.id);
      await page.waitForFunction((want) => document.querySelector("#page .miadi-label")?.textContent === want, label(p.id));
      for (let left = await page.locator("#page details:not([open]) > summary").count(); left > 0; left--) await page.locator("#page details:not([open]) > summary").first().click();
      const flat = (t) => t.replace(/\s+/g, " ").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').trim(); // Chapbook curves quotes
      // The label is drawn before the text, which comes with the transition.
      await page.waitForFunction((want) => document.querySelector("#page").innerText.replace(/\s+/g, " ").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').includes(want), flat(p.text), { timeout: Number(process.env.PATIENCE ?? 9000) }).catch(() => assert.fail(`${p.id}: its words`));
      // What the manifest says may look like code, and is drawn as text. Nothing else may.
      const own = [p.text, ...data.concepts.map((c) => c.label), ...data.phrases.map((x) => x.text)].map(flat).sort((a, b) => b.length - a.length);
      assert.doesNotMatch(own.reduce((t, words) => t.replaceAll(words, ""), flat(await page.locator("#page").innerText())), /\{miadi|\[\[|&#\d/, p.id);
      assert.ok((await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0, `${p.id} is wider`);
    }
    await shot(page, "2-last-open");
    return `${data.passages.length} pages`;
  });
  await step("every link and button is at least 34 px high, or is in a line of text", async () => {
    const small = await page.evaluate(() => [...document.querySelectorAll("#page a, #page button, #page summary")].filter((e) => e.getClientRects().length && e.getBoundingClientRect().height < 34).map((e) => e.textContent));
    assert.deepEqual(small, []);
  });
  await step("a link in a line of text takes a finger 24 px high or more, on each page", async () => {
    const low = [];
    for (const p of data.passages) {
      await page.evaluate((id) => window.go(id), p.id); await page.locator("#page .miadi-label", { hasText: label(p.id) }).waitFor(); await page.waitForTimeout(250);
      low.push(...await page.evaluate(() => [...document.querySelectorAll("#page article .link")].flatMap((e) => [...e.getClientRects()].map((r) => [e.textContent, r.height])).filter(([, high]) => high < 24)));
    }
    assert.deepEqual(low, []);
  });
  const second = data.passages[Math.min(3, data.passages.length - 1)].id;
  await page.evaluate((id) => window.go(id), second);
  if (film) {
    await step("the film's button keeps its size under the pointer", async () => {
      const button = page.locator("a.miadi-film"), size = async () => { const { width, height } = await button.boundingBox(); return [Math.round(width), Math.round(height)]; };
      await button.waitFor(); await page.mouse.move(0, 0); await page.waitForTimeout(600); // the fade has ended
      const before = await size(), box = await button.boundingBox(); await page.mouse.move(box.x + 20, box.y + box.height / 2); await page.waitForTimeout(300);
      assert.ok(await button.evaluate((e) => e.matches(":hover")), "the pointer is on it"); assert.deepEqual(await size(), before);
      return `${before.join(" by ")} px`;
    });
    await step("the film opens in another tab, at the scene", async () => {
      const [tab] = await Promise.all([context.waitForEvent("page"), page.locator("a.miadi-film").click()]);
      await tab.waitForLoadState();
      const at = Number(/#t=(\d+)$/.exec(tab.url())?.[1]), phrase = data.phrases.find((p) => p.id === data.concepts.find((c) => c.passage === second).cues[0]), w = data.windows.find((x) => x.start_s <= phrase.start_s && phrase.start_s < x.end_s);
      assert.ok(tab.url().startsWith(film) && at <= phrase.start_s && at > phrase.start_s - 1.5 && at >= Math.floor(w.start_s), tab.url());
      await tab.close(); await page.bringToFront();
      return tab.url();
    });
    await step("back in the book: the same page, and it says so", async () => { await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); assert.equal(await heading.innerText(), label(second)); assert.match(await page.locator(".miadi-back").innerText(), /\d:\d\d/); await shot(page, "3-back"); });
  }
  const table = data.passages.find((p) => p.decision);
  if (table) {
    await step("a decision: another fact gives another answer, the rule that answers is marked, and the day comes back", async () => {
      const turn = async (id) => { if ((await heading.innerText()) !== label(id)) await page.evaluate((to) => window.go(to), id); await heading.filter({ hasText: label(id) }).waitFor(); };
      await heading.filter({ hasText: label(second) }).waitFor(); // the page asked for just above
      await turn(table.id);
      const answer = page.locator(".miadi-answer b"), { decision } = table, day = decision.facts.map((f) => f.on_the_day), seen = new Set();
      const words = (choices) => decision.outcomes.find((x) => x.name === decide(decision, choices).then).label;
      await answer.waitFor(); assert.equal(await answer.innerText(), words(day)); await shot(page, "3-decision");
      for (let i = 0; i < day.length; i++) for (let n = 0; n < decision.facts[i].choices.length; n++) {
        const now = day.with(i, n); seen.add(words(now));
        if (n === day[i]) continue;
        await page.locator(`[data-miadi-fact="${i}"][value="${n}"]`).check();
        assert.equal(await answer.innerText(), words(now)); assert.equal(await page.locator(".miadi-rule-answers").count(), 1);
        assert.equal(await page.evaluate(() => document.activeElement.dataset.miadiFact), String(i), "the focus stays on the choice");
        await page.locator(`[data-miadi-fact="${i}"][value="${day[i]}"]`).check();
      }
      await page.locator(`[data-miadi-fact="0"][value="${day[0] ? 0 : 1}"]`).check(); await page.locator("[data-miadi-day]").click();
      assert.equal(await answer.innerText(), words(day)); assert.ok(await page.locator("[data-miadi-day]").isDisabled());
      await turn(second);
      return [...seen].join(", ");
    });
  }
  await step("the place is kept when the book is opened again", async () => {
    await page.reload(); await heading.waitFor(); assert.equal(await heading.innerText(), label(second));
    const again = watch(await context.newPage()); await page.close(); await again.goto(`${origin}/book.html`); await again.locator("#page .miadi-label").waitFor();
    assert.equal(await again.locator("#page .miadi-label").innerText(), label(second));
    await again.locator(".miadi-scenes > summary").click(); await again.locator("restart-link").click();
    await again.waitForFunction((want) => document.querySelector("#page .miadi-label")?.textContent === want, label(start)); await again.close();
    return "and Start again goes to the first page";
  });
  // A press goes to a point, as a hand does it: Playwright's own click looks for the link again and would hide a miss.
  for (const [how, width] of [["mouse", 400], ["mouse", 1280], ["finger", 400]]) await step(`"All the scenes" at ${width} px, with a ${how}: every link opens its page at the first press`, async () => {
    const hand = await browser.newContext({ viewport: { width, height: 780 }, hasTouch: how === "finger" }), list = watch(await hand.newPage()), missed = [];
    const faded = () => list.waitForFunction(() => !document.getAnimations().length); // the fade covers the page, and a press on it is not a press on a link
    const drawn = () => list.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    await answered(hand); hand.setDefaultTimeout(patience);
    try {
      await list.goto(`${origin}/book.html`); await list.locator("#page .miadi-label").waitFor();
      const links = list.locator(".miadi-scenes passage-link"), count = await links.count();
      await list.evaluate((id) => window.go(id), data.passages.at(-1).id); await list.locator("#page .miadi-label", { hasText: label(data.passages.at(-1).id) }).waitFor();
      for (let i = 0; i < count; i++) {
        if (!(await list.locator(".miadi-scenes").evaluate((box) => box.open))) await list.locator(".miadi-scenes > summary").click();
        await list.mouse.move(0, 0); await faded();
        const link = links.nth(i), to = await link.getAttribute("to"), from = await list.locator("#page .miadi-label").innerText();
        await link.evaluate((e) => e.scrollIntoView({ block: "center", behavior: "instant" })); await drawn();
        const box = await link.boundingBox(), at = [box.x + box.width * .8, box.y + box.height / 2];
        if (how === "mouse") { await list.mouse.move(box.x + 6, at[1]); await drawn(); const under = await link.boundingBox(); if (Math.abs(under.width - box.width) > .5) missed.push(`${to} is ${box.width.toFixed(1)} px wide, and ${under.width.toFixed(1)} under the pointer`); await list.mouse.move(...at); await list.mouse.down(); await list.mouse.up(); }
        else await list.touchscreen.tap(...at);
        if (label(to) === from) continue; // the page we are on
        await list.waitForFunction((was) => document.querySelector("#page .miadi-label")?.textContent !== was, from, { timeout: patience / 3 }).catch(() => {});
        const got = await list.locator("#page .miadi-label").innerText();
        if (got !== label(to)) { missed.push(`${to} opened ${got === from ? "nothing" : got}`); await list.evaluate((id) => window.go(id), to); await list.locator("#page .miadi-label", { hasText: label(to) }).waitFor(); }
      }
      assert.deepEqual(missed, []);
      return `${count} links`;
    } finally { await hand.close(); }
  });
  // Each in a browser of its own, so nothing it keeps reaches another step.
  const apart = async (run) => {
    const own = await browser.newContext({ viewport: { width: Number(o.width), height: 780 } });
    await answered(own); own.setDefaultTimeout(patience);
    try {
      const at = watch(await own.newPage()), box = at.getByText("An unexpected error has occurred");
      const shows = async (id) => { await at.locator("#page .miadi-label", { hasText: label(id) }).or(box).first().waitFor(); assert.equal(await box.count(), 0, "an error covers the page"); assert.equal(await at.locator("#page .miadi-label").innerText(), label(id)); };
      const turn = async (id) => { await at.evaluate((to) => window.go(to), id); await shows(id); };
      return await run(at, shows, turn);
    } finally { await own.close(); }
  };
  const other = data.passages.find((p) => p.id !== start && p.id !== second).id;
  await step("a newer book at the same address, where the page they stopped at has another name: it opens on its first page, and so does a reload", () => apart(async (late, shows, turn) => {
    await late.goto(`${origin}/book.html`); await shows(start); await turn(other); await turn(second);
    const named = new RegExp(`(?<![\\w-])${second}(?![\\w-])`, "g");
    pages["/book.html"] = html.slice(0, storyAt) + html.slice(storyAt).replace(named, `${second}-again`);
    try {
      for (let time = 0; time < 2; time++) { await late.reload(); await shows(start); }
      await late.locator(".miadi-scenes > summary").click();
      assert.equal(await late.locator(`.miadi-scenes li:has(> passage-link[to="${other}"]) .miadi-read`).count(), 1, "what they read and is still there stays read");
      await turn(other); await late.reload(); await shows(other);
    } finally { pages["/book.html"] = html; }
  }));
  // The storage of this address is really filled. With a little room left, a short write passes and the reader's place does not.
  for (const room of [0, 60]) await step(`a storage with ${room ? `${room} characters` : "nothing"} left: the book opens and plays, with no word about an error`, () => apart(async (full, shows, turn) => {
    await full.goto(`${origin}/empty.html`);
    await full.evaluate((room) => {
      let n = 1 << 22, i = 0;
      while (n) try { localStorage.setItem(`f${i}`, "x".repeat(n)); i += 1; } catch { n >>= 1; }
      if (room) localStorage.setItem("f0", localStorage.getItem("f0").slice(room));
    }, room);
    await full.goto(`${origin}/book.html`); await shows(start); await turn(other); await turn(second); await full.reload();
    await full.locator("#page .miadi-label").waitFor(); await turn(other);
    await full.locator(".miadi-scenes > summary").click(); await full.locator("restart-link").click(); await shows(start);
  }));
  await step("a long word: no page is wider than the window", () => apart(async (wide) => {
    const word = "Anticonstitutionnellement", put = (list, key) => { for (const one of list) if (one[key]) one[key] = `${word} ${one[key]}`; };
    pages["/long.html"] = told((m) => { put(m.concepts, "label"); put(m.windows, "title"); put(m.sources, "title"); put(m.passages, "next_inquiry"); for (const { decision: d } of m.passages) if (d) { put([d], "asks"); put(d.facts, "label"); put(d.outcomes, "label"); for (const f of d.facts) put(f.choices, "label"); } },
      (part) => data.passages.reduce((all, p) => all.replace(new RegExp(`<tw-passagedata[^>]*name="${p.id}"[^>]*>`), (tag) => `${tag}${word} `), part));
    await wide.goto(`${origin}/long.html`); await wide.locator("#page .miadi-label", { hasText: word }).waitFor();
    for (const p of data.passages) {
      await wide.evaluate((to) => window.go(to), p.id);
      await wide.locator("#page .miadi-label", { hasText: `${word} ${label(p.id)}` }).waitFor();
      for (let left = await wide.locator("#page details:not([open]) > summary").count(); left > 0; left--) await wide.locator("#page details:not([open]) > summary").first().click();
      const over = await wide.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      assert.ok(over <= 0, `${p.id} is ${over} px wider`);
    }
    await shot(wide, "5-long-word");
  }));
  await step("a page whose words come after the last scene's end is in the list of scenes, under the last one", () => apart(async (tail, shows) => {
    const last = data.concepts.at(-1), end = data.windows.at(-1).end_s - .4;
    pages["/tail.html"] = told((m) => { m.windows.at(-1).end_s = end; for (const p of m.phrases) if (last.cues.includes(p.id)) Object.assign(p, { start_s: end + .1, end_s: end + .3 }); });
    await tail.goto(`${origin}/tail.html`); await shows(start); await tail.locator(".miadi-scenes > summary").click();
    assert.equal(await tail.locator(`.miadi-scenes > ol > li:last-child passage-link[to="${last.passage}"]`).count(), 1);
  }));
  await step("a browser that drops every fade: the next page is there, with no word about an error", async () => {
    const quick = watch(await context.newPage()), next = data.passages.find((p) => p.id !== start).id;
    await quick.addInitScript(() => { const fade = Document.prototype.startViewTransition; window.dropped = 0; if (fade) Document.prototype.startViewTransition = function (...a) { const one = fade.apply(this, a); one.skipTransition(); window.dropped += 1; return one; }; });
    await quick.goto(`${origin}/book.html`); await quick.locator("#page .miadi-label").waitFor(); await quick.evaluate((id) => window.go(id), next);
    await quick.locator("#page .miadi-label", { hasText: label(next) }).waitFor(); await quick.waitForTimeout(600);
    const dropped = await quick.evaluate(() => window.dropped), said = await quick.getByText("An unexpected error has occurred").count(); await quick.close();
    assert.equal(said, 0); return dropped ? `${dropped} dropped` : "this browser has no fade";
  });
  await step("a true error is still shown", async () => {
    const broken = await context.newPage(); // not watched: its error is made on purpose
    await broken.goto(`${origin}/book.html`); await broken.locator("#page .miadi-label").waitFor();
    await broken.evaluate(() => { setTimeout(() => Promise.reject(new Error("made by the test"))); });
    await broken.getByText("An unexpected error has occurred").waitFor(); await broken.close();
  });
  await step("by keyboard alone: a link is reached and followed", async () => {
    const keys = watch(await context.newPage()); await keys.goto(`${origin}/book.html`); await keys.locator("#page .miadi-label").waitFor();
    const from = await keys.locator("#page .miadi-label").innerText(), next = o.browser === "webkit" ? "Alt+Tab" : "Tab";
    for (let i = 0; i < 12; i++) { await keys.keyboard.press(next); if (await keys.evaluate(() => document.activeElement?.localName === "passage-link")) break; }
    assert.equal(await keys.evaluate(() => document.activeElement.localName), "passage-link");
    await keys.keyboard.press("Enter"); await keys.waitForFunction((was) => document.querySelector("#page .miadi-label")?.textContent !== was, from); await keys.close();
  });
  const Tab = o.browser === "webkit" ? "Alt+Tab" : "Tab";
  const reaches = (at) => at.evaluate(() => { // the first control of the page a Tab can reach, and whether the focus is on it
    const first = [...document.querySelectorAll("#page a[href], #page button, #page summary, #page input, #page [tabindex='0']")].find((e) => e.getClientRects().length && !e.disabled);
    return { on: document.activeElement.textContent.trim().slice(0, 60), first: first.textContent.trim().slice(0, 60), same: document.activeElement === first || (first.type === "radio" && document.activeElement.name === first.name) };
  });
  /** Opens, by keyboard, a page of the list at the foot. `at` is the book, `keyboard` the page it is in. */
  const fromTheFoot = async (at, keyboard) => {
    const from = await at.locator("#page .miadi-label").innerText(), to = data.passages.findLast((p) => label(p.id) !== from).id;
    if (!(await at.locator(".miadi-scenes").evaluate((box) => box.open))) await at.locator(".miadi-scenes > summary").click();
    await at.locator(`.miadi-scenes passage-link[to="${to}"]`).first().focus(); await keyboard.press("Enter");
    await at.locator("#page .miadi-label", { hasText: label(to) }).waitFor();
    await at.waitForFunction(() => document.activeElement.matches(".miadi-label")).catch(() => assert.fail(`the focus is not on the page's name: ${to}`));
    assert.equal(await at.evaluate(() => scrollY), 0, "the page is shown from its top");
    await keyboard.press(Tab);
    const got = await reaches(at); assert.ok(got.same, `the next Tab reaches "${got.on}", and the page begins with "${got.first}"`);
    return `${label(to)}, then ${got.on}`;
  };
  await step("by keyboard, a page opened from the list at the foot: the next Tab is at its beginning", () => apart(async (keys) => {
    await keys.goto(`${origin}/book.html`); await keys.locator("#page .miadi-label").waitFor();
    return fromTheFoot(keys.mainFrame(), keys.keyboard);
  }));
  await step("with a mouse, no box is drawn around the page's name", () => apart(async (mouse, shows) => {
    await mouse.goto(`${origin}/book.html`); await shows(start);
    const link = mouse.locator("#page article passage-link").first(), to = await link.getAttribute("to"); await link.click(); await shows(to);
    await mouse.waitForFunction(() => document.activeElement.matches(".miadi-label"));
    assert.equal(await mouse.evaluate(() => document.activeElement.matches(":focus-visible")), false);
  }));
  await step("nothing was asked of the network but the film, by a press", async () => assert.deepEqual(asked.filter((u) => !film || !u.startsWith(film)), []));
  await step("no error in the book", async () => assert.deepEqual(wrong.splice(0), []));

  const host = watch(await context.newPage()); await host.goto(`${origin}/page.html`);
  const frame = host.frameLocator("iframe");
  await step("in the frame, under its policy: the first page is drawn with our inserts", async () => { await frame.locator(".miadi-label").waitFor(); assert.equal(await frame.locator(".miadi-label").innerText(), label(start)); assert.equal(await frame.locator(".miadi-sources").count(), 1); });
  await step("in the frame: the page's message opens a passage and shows the flag and the return", async () => {
    await host.evaluate((message) => document.querySelector("iframe").contentWindow.postMessage(message, "*"), { version: 1, type: "companion.state", companion: data.companion_version, passage: second, kept: [second] });
    await frame.locator(".miadi-label", { hasText: label(second) }).waitFor();
    assert.equal(await frame.locator("body").evaluate(() => document.activeElement === document.body), true, "the page opened it, so the keyboard stays where the reader is");
    assert.equal(await frame.locator("a.miadi-film:visible").count(), 0);
    assert.equal(await frame.locator("[data-miadi-flag]").getAttribute("aria-pressed"), "true");
    await frame.locator("[data-miadi-flag]").click(); await frame.locator("[data-miadi-return]").click();
    await frame.locator(".miadi-sources > summary").click(); await frame.locator("[data-miadi-source]").first().click();
    const types = ["passage.opened", "flag.asked", "return.asked", "source.asked"]; // a message arrives when the host lets it
    await host.waitForFunction((types) => types.every((type) => window.got.some((m) => m.type === type)), types).catch(() => {});
    const got = await host.evaluate(() => window.got.map((m) => m.type));
    for (const type of types) assert.ok(got.includes(type), `${type} in ${got}`);
    await shot(host, "4-in-the-page");
    return got.join(", ");
  });
  await step("in a frame, by keyboard, a page opened from the list at the foot: the next Tab stays in the book", () => apart(async (site) => {
    await site.goto(`${origin}/page.html`); const inside = await (await site.locator("iframe").elementHandle()).contentFrame();
    await inside.locator("#page .miadi-label").waitFor();
    return fromTheFoot(inside, site.keyboard);
  }));
  await step("in the frame: no error, nothing refused by the policy", async () => assert.deepEqual(wrong, []));
} finally {
  console.log(`${o.browser} ${browser.version()}, ${o.width} px`); console.log(did.join("\n"));
  await browser.close(); server.close();
}
