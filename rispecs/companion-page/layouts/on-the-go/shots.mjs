// The three On-the-go pages in WebKit, at two sizes of an iPhone, in every state. Writes the pictures and one sheet a page
// and a size, measures the places, and walks through the touches a glove makes by mistake.
//   PLAYWRIGHT=<a folder with @playwright/test> node shots.mjs <folder for the pictures> [words the name holds…]
import { createRequire } from "node:module";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));
const { webkit } = createRequire(join(process.env.PLAYWRIGHT || here, "package.json"))("@playwright/test");
const out = process.argv[2], only = process.argv.slice(3);
mkdirSync(out, { recursive: true });
const pages = { o4: "o4-one-large-two-half", o5: "o5-three-bands", o6: "o6-the-whole-screen" };
const sizes = { 390: [390, 664], 430: [430, 800] };
const states = ["rest", "recording", "paused", "leaving", "sending", "waiting", "arrived", "playing", "held", "nonetwork", "kept", "silence", "call", "nosound", "words"];
// 20 mm on an iPhone of 460 pixels an inch, three of them to one of the page's.
const LARGE = 121;

const wanted = (name) => only.every((word) => name.includes(word));
const address = (file, search) => pathToFileURL(join(here, file + ".html")) + "?" + search;
const browser = await webkit.launch();
const said = [];
for (const [size, [width, height]] of Object.entries(sizes)) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  let name = "";
  page.on("pageerror", (error) => said.push(name + ": " + error.message));
  for (const [code, file] of Object.entries(pages)) {
    const taken = [], stand = {};
    for (const state of states) {
      if (state === "leaving" && code !== "o4") continue;       // only O4 waits before it sends
      name = code + "-" + size + "-" + state;
      if (!wanted(name)) continue;
      await page.goto(address(file, "still=1&state=" + state));
      await page.waitForSelector("html[data-ready]");
      (await page.evaluate(measure, LARGE)).forEach((line) => said.push(name + ": " + line));
      // On O4 and O5 a place stands in the same spot in every state. O6 changes its places, and that is its answer.
      if (code !== "o6") for (const [place, spot] of await page.evaluate(() => [...document.querySelectorAll(".place")].filter((el) => !el.hidden).map((el) => { const b = el.getBoundingClientRect(); return [el.dataset.place, [b.x, b.y, b.width, b.height].map(Math.round).join(" ")]; })))
        if ((stand[place] = stand[place] || spot) !== spot) said.push(name + ": the place " + place + " moved");
      const path = join(out, name + ".png");
      await page.screenshot({ path });
      taken.push([state, path]);
      // The same with the letters of the device set larger. It is measured, without a picture.
      await page.addStyleTag({ content: "html { font-size:22px !important; }" });
      (await page.evaluate(measure, LARGE)).forEach((line) => said.push(name + ", larger letters: " + line));
    }
    if (taken.length < 2) continue;
    // The sheet: every state of one page, with its name.
    const wide = Math.round(width * .62), columns = 5;
    const sheet = await browser.newPage({ viewport: { width: columns * (wide + 18) + 18, height: 400 }, deviceScaleFactor: 1.6 });
    await sheet.setContent('<style>body{margin:0;padding:18px;background:#2a2d2c;color:#fff;font:600 17px system-ui,sans-serif;display:grid;grid-template-columns:repeat(' + columns + "," + wide + 'px);gap:18px}figure{margin:0}figcaption{margin:0 0 6px}img{display:block;width:100%;border-radius:10px}</style>'
      + taken.map(([state, path]) => "<figure><figcaption>" + state + '</figcaption><img src="data:image/png;base64,' + readFileSync(path).toString("base64") + '"></figure>').join(""));
    await sheet.evaluate(() => Promise.all([...document.images].map((image) => image.decode())));
    await sheet.screenshot({ path: join(out, "sheet-" + code + "-" + size + ".png"), fullPage: true });
    await sheet.close();
  }
  await context.close();
}
// O4 on a phone on its side, on a small phone and on a tablet: measured in every state, and one picture of each size.
if (!only.length || only.includes("other")) for (const [width, height] of [[844, 342], [360, 600], [820, 1106]]) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }), page = await context.newPage();
  for (const state of states) {
    await page.goto(address(pages.o4, "still=1&state=" + state)); await page.waitForSelector("html[data-ready]");
    (await page.evaluate(measure, LARGE)).forEach((line) => said.push("o4-" + width + "-" + state + ": " + line));
    if (state === "playing") await page.screenshot({ path: join(out, "o4-" + width + "-" + state + ".png") });
  }
  await context.close();
}
if (!only.length || only.includes("walk")) for (const [code, file] of Object.entries(pages)) (await walk(code, file)).forEach((line) => said.push(code + ": " + line));
await browser.close();
console.log(said.length ? said.sort().join("\n") : "Every place is large, nothing is cut, and no wrong touch sends, loses or speaks over a recording.");
process.exitCode = said.length ? 1 : 0;

function measure(LARGE) {
  const found = [], text = (el) => el.textContent.trim().slice(0, 40);
  if (document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight) found.push("the page is larger than its screen");
  const page = document.getElementById("page");
  const seen = [...page.querySelectorAll(".head, .strip, .place")].filter((el) => !el.hidden);
  for (const el of seen) {
    const box = el.getBoundingClientRect();
    if (box.left < 0 || box.top < 0 || box.right > innerWidth + .5 || box.bottom > innerHeight + .5) found.push(text(el) + " leaves the screen");
    if (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1) found.push(text(el) + " is cut");
    for (const other of seen) if (other !== el) { const b = other.getBoundingClientRect(); if (box.left < b.right - .5 && b.left < box.right - .5 && box.top < b.bottom - .5 && b.top < box.bottom - .5) found.push(text(el) + " covers " + text(other)); }
  }
  for (const el of page.querySelectorAll(".strip b, .strip p, .place b, .place small")) if (el.clientWidth && el.scrollWidth > el.clientWidth + 1) found.push(text(el) + " is wider than its part");
  const places = seen.filter((el) => el.matches(".place"));
  for (const el of places) { const box = el.getBoundingClientRect(); if (box.width < LARGE || box.height < LARGE) found.push(text(el) + " is " + Math.round(box.width) + " by " + Math.round(box.height)); }
  if (places.length > 3) found.push(places.length + " places");
  const whole = page.querySelector(".whole").getBoundingClientRect();
  if (whole.height < 44 || whole.width < 44) found.push("Whole page is too small");
  return [...new Set(found)];
}

// The touches a glove makes by mistake, on the page's own clock. Each line that comes back is a fault.
async function walk(code, file) {
  const context = await browser.newContext({ viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true });
  const page = await context.newPage(), wrong = [];
  const at = () => page.evaluate(() => window.OTG.at);
  const middle = async (words) => { const box = await page.locator(".place:visible", { hasText: words }).boundingBox(); return [box.x + box.width / 2, box.y + box.height / 2, box]; };
  const touch = async (words) => { const [x, y] = await middle(words); await page.touchscreen.tap(x, y); };
  const twice = async (words) => { const [x, y] = await middle(words); await page.touchscreen.tap(x, y); await page.waitForTimeout(140); await page.touchscreen.tap(x, y); };
  const is = async (what, ...wanted) => { const now = await at(); if (!wanted.includes(now)) wrong.push(what + " left the page at " + now); };
  await page.goto(address(file, "mute=1"));
  await page.waitForSelector("html[data-ready]");

  await twice("Record"); await is("two touches on Record", "recording");
  await page.waitForTimeout(1300);
  if (code === "o6") { await twice("Recording"); await is("two touches while recording", "paused"); await page.waitForTimeout(1100); await twice("Send"); }
  else if (code === "o5") await twice("Send");
  else {
    await twice("Stop and send"); await is("two touches on Stop", "leaving");
    await page.waitForTimeout(1200); await touch("Pause"); await is("Pause, during the wait", "paused");
    await page.waitForTimeout(1200); await touch("Go on"); await is("Go on, after a pause", "recording");
    await page.waitForTimeout(1200); await touch("Stop and send"); await page.waitForTimeout(1200); await touch("Go on recording"); await is("Go on, during the wait", "recording");
    const secs = await page.evaluate(() => window.OTG.secs); if (secs < 1) wrong.push("the recording began again instead of going on");
    await page.waitForTimeout(1200); await touch("Stop and send"); await page.waitForTimeout(5400);
  }
  await is("Send", "sending", "sent"); await page.waitForTimeout(1700); await is("a sent recording", "sent", "waiting");

  // A finger that slips inside its place counts. One that leaves it does nothing. Two fingers do nothing.
  await page.waitForTimeout(1100);
  let [x, y, box] = await middle("Record");
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(box.x + box.width / 2 + 300, y - 400, { steps: 4 }); await page.mouse.up();
  if (await at() === "recording") wrong.push("a touch that left Record began a recording");
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 60, y + 30, { steps: 4 }); await page.mouse.up();
  await is("a touch that slipped inside Record", "recording");
  // The whole page, and back: the recording goes on.
  await page.locator(".whole").tap(); await page.waitForTimeout(400);
  if (!/goes on/.test(await page.locator(".goes").textContent())) wrong.push("the whole page does not say that the recording goes on");
  await page.locator(".stand-in button").tap(); await is("the whole page and back", "recording");
  // An answer that arrives now waits: it came about nine seconds after the first was sent.
  await page.waitForTimeout(8000); await is("an answer that arrived while recording", "recording");
  if (!await page.evaluate(() => window.OTG.unheard)) wrong.push("the answer that arrived while recording is lost");
  if (code === "o4") {
    // No network: the recording is kept, and leaves when there is one. The phone put away during the wait: it leaves at once.
    await page.evaluate(() => { window.OTG.network = false; });
    await page.waitForTimeout(1200); await touch("Stop and send"); await page.waitForTimeout(5400); await is("no network", "kept");
    await page.waitForTimeout(8700); await is("the network is back", "sent", "arrived", "playing");
    await page.waitForTimeout(3000); await is("the answer that waited", "arrived", "playing");
    await page.waitForTimeout(3600); await touch("Record"); await is("Record, while the companion speaks", "recording");
    await page.waitForTimeout(1200); await touch("Stop and send");
    await page.evaluate(() => { Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true }); document.dispatchEvent(new Event("visibilitychange")); });
    await is("the phone put away during the wait", "sending");
  }
  const aloud = await page.evaluate(() => window.SAID);
  if (!aloud.some((s) => s.words === "Sent.")) wrong.push("Sent was not said");
  aloud.filter((s) => s.words && s.at === "recording").forEach((s) => wrong.push("said over a recording: " + s.words));
  await context.close();
  return wrong;
}
