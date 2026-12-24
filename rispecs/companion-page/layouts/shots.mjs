// The three layouts in WebKit at four sizes, in the states a person meets. Writes the pictures, and measures what a layout
// may never do: a page wider than its screen, a control smaller than a finger, a text cut at the side.
//   PLAYWRIGHT=<a folder with @playwright/test> node shots.mjs <folder for the pictures> [words the name holds…]
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));
const { webkit } = createRequire(join(process.env.PLAYWRIGHT || here, "package.json"))("@playwright/test");
const out = process.argv[2], only = process.argv.slice(3);
mkdirSync(out, { recursive: true });
const layouts = { o1: "o1-the-drawing-beside", o2: "o2-the-conversations-beside", o3: "o3-the-controls-under-the-thumb" };
// What Safari leaves under its own bars.
const sizes = { "phone-390": [390, 664], "phone-440": [440, 776], "tablet-upright-820": [820, 1106], "tablet-side-1180": [1180, 746] };
const states = { talk: "", drawing: "open=drawing&state=playing", recording: "open=drawing&state=recording", words: "open=none&state=playing", reading: "open=none&state=reading", list: "open=list" };

const wanted = (name) => only.every((word) => name.includes(word));
const browser = await webkit.launch();
const said = [];
// One page a size, one size after the other: this machine is shared, and four at once wait for each other when it is busy.
for (const [size, [width, height]] of Object.entries(sizes)) {
  const jobs = Object.entries(layouts).flatMap(([layout, file]) => Object.entries(states).map(([state, search]) => ({ name: `${layout}-${size}-${state}`, file, search }))).filter((job) => wanted(job.name));
  if (!jobs.length) continue;
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: Number(process.env.SCALE || 2), isMobile: true, hasTouch: true });
  const page = await context.newPage();
  let name = "";
  page.on("pageerror", (error) => said.push(`${name}: ${error.message}`));
  for (const job of jobs) {
    name = job.name;
    await page.goto(`${pathToFileURL(join(here, `${job.file}.html`))}${job.search ? `?${job.search}` : ""}`);
    await page.waitForSelector("html[data-ready]");
    (await page.evaluate(measure)).forEach((line) => said.push(`${name}: ${line}`));
    await page.screenshot({ path: join(out, `${name}.png`), timeout: 120000 });
  }
  await context.close();
}
await browser.close();
console.log(said.length ? said.sort().join("\n") : "Nothing wider than its screen, nothing smaller than a finger.");
process.exitCode = said.length ? 1 : 0;

function measure() {
  const found = [];
  const width = innerWidth;
  const page = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth);
  if (page > width) found.push(`the page is ${page} wide in ${width}`);
  // A row of names that is meant to be moved with the finger, inside itself, is not a page that slides.
  for (const el of document.querySelectorAll("#page > *:not(.tabs), .column")) if (el.clientWidth && el.scrollWidth > el.clientWidth + 1) found.push(`${el.className} is ${el.scrollWidth} wide in ${el.clientWidth}`);
  for (const el of document.querySelectorAll("button, input, textarea")) {
    const box = el.getBoundingClientRect();
    if (!box.width || getComputedStyle(el).visibility === "hidden") continue;
    if (box.height < 43.5 || box.width < 43.5) found.push(`${el.getAttribute("aria-label") || el.textContent} is ${Math.round(box.width)} by ${Math.round(box.height)}`);
  }
  return [...new Set(found)];
}
