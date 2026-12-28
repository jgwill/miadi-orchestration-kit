// The messages before the last forty (jgwill/miadi-orchestration-kit#374). The service cuts them from what the reader is
// shown, and the page brings them one part at a time, without moving what is read. The page runs in WebKit against the
// service itself, on an invented conversation. Its tests are skipped without PHONE_CAPTURE_PLAYWRIGHT. With OLDER_SHOTS, a
// folder, they keep the pictures.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { appendFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CaptureService, ConcatSegmentJoiner, FileImportDriver, resolveConfig } from "@miadi/capture-service";
import { createApp } from "../server.mjs";
import { placeKey } from "../../scripts/companion-place.mjs";

const HERE = join(import.meta.dirname, "..");
const pw = (() => {
  for (const from of [process.env.PHONE_CAPTURE_PLAYWRIGHT, HERE].filter(Boolean)) {
    try { return createRequire(join(from, "package.json"))("@playwright/test"); } catch { /* next */ }
  }
  return null;
})();
const skip = pw ? false : "no Playwright: set PHONE_CAPTURE_PLAYWRIGHT";
const EPISODE = "2026-01-02-episode-909-older-fixture", ROOT = "302cc0f1-d313-461e-878f-ca67ee592513";
const bases = [];
after(() => bases.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

const BEGAN = Date.parse("2026-01-02T09:00:00.000Z");
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
/** The nth message, a minute after the one before: every third is a take, and the reply after it answers it. */
const takeId = (n) => `2601${String(10 + Math.floor(n / 1440)).padStart(2, "0")}${String(Math.floor(n / 60) % 24).padStart(2, "0")}${String(n % 60).padStart(2, "0")}00`;
const isTake = (n) => n % 3 === 0;
const at = (n) => new Date(BEGAN + n * 60_000).toISOString();
const keyOf = (n) => (isTake(n) ? `take:${takeId(n)}` : `reply:${id(n)}`);
const replyOf = (n) => ({ id: id(n), episode: EPISODE, take: takeId(n - (n % 3)), text: `Message ${n}. ${"The upper path stays dry all day. ".repeat(4)}`, seat: "", at: at(n), origin: null });

async function serve(count) {
  const base = mkdtempSync(join(tmpdir(), "older-"));
  bases.push(base);
  const chronicleRoot = join(base, "chronicle"), repliesDir = join(base, "replies"), root = join(chronicleRoot, EPISODE);
  mkdirSync(join(root, "captures"), { recursive: true });
  mkdirSync(repliesDir, { recursive: true });
  writeFileSync(join(root, "episode.yaml"), "episode: 909\n");
  const file = join(repliesDir, `${placeKey(EPISODE)}.jsonl`);
  const say = (n) => {
    if (!isTake(n)) { appendFileSync(file, `${JSON.stringify(replyOf(n))}\n`); return; }
    const folder = join(root, "captures", takeId(n));
    mkdirSync(folder);
    writeFileSync(join(folder, "capture.json"), JSON.stringify({ storedAt: at(n) }));
    writeFileSync(join(folder, `transcription_${takeId(n)}_EN.txt`), `Message ${n}, from Ada.`);
  };
  for (let n = 0; n < count; n += 1) say(n);
  const config = resolveConfig({}, { port: 8799, host: "127.0.0.1", takesDir: join(base, "takes"), driver: "file-import", publicBaseUrl: "http://page.invalid", chronicleRoot, mwApiUrl: "http://wheel.invalid", language: "en" });
  const service = new CaptureService({ config, driver: new FileImportDriver(), joiner: new ConcatSegmentJoiner(), transcriber: { name: "stub", transcribe: async () => ({}) }, registryClient: { register: async () => ({ ok: true }) } });
  const app = createApp({ service, chronicleRoot, repliesDir, uploadsDir: join(base, "uploads"), listenerDir: join(base, "listeners"), recoverEveryMs: 0, partStaleMs: 0, defaultEpisode: EPISODE, transcriptRetryMs: [1], tellTo: "0", log: () => {} });
  const asked = [];
  const server = createServer((req, res) => {
    if (req.url.startsWith("/api/thread")) asked.push(Object.fromEntries(new URL(req.url, "http://page").searchParams));
    app(req, res);
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const url = `http://localhost:${server.address().port}`;
  return {
    root, say, url, asked,
    thread: async (more = {}) => (await fetch(`${url}/api/thread?${new URLSearchParams({ episode: EPISODE, ...more })}`)).json(),
    withdraw: (kind, item) => {
      const folder = join(root, "ceremonies", ROOT, "companion");
      mkdirSync(folder, { recursive: true });
      appendFileSync(join(folder, "p1.jsonl"), `${JSON.stringify({ id: `${ROOT}/retract:${kind}:${item}`, kind: "retract", target: `${ROOT}/${kind}:${item}`, at: at(1) })}\n`);
    },
    close: () => new Promise((done) => { server.closeAllConnections(); server.close(done); }),
  };
}
const within = async (count, work) => { const gaia = await serve(count); try { await work(gaia); } finally { await gaia.close(); } };
const keys = (items) => items.map((item) => (item.kind === "take" ? `take:${item.take}` : `reply:${item.id}`));
const range = (from, to) => Array.from({ length: to - from }, (_, n) => keyOf(from + n));

test("the messages before the last forty come one part at a time, to the first one, each once", async () => {
  await within(105, async (gaia) => {
    const now = await gaia.thread();
    assert.deepEqual([keys(now.items), now.more, now.earlier], [range(65, 105), true, undefined]);
    let answer = await gaia.thread({ more: "1" });
    assert.deepEqual([keys([...answer.earlier.items, ...answer.items]), answer.more], [range(25, 105), true]);
    answer = await gaia.thread({ more: "1", from: answer.earlier.from, known: answer.earlier.hash });
    assert.deepEqual([keys([...answer.earlier.items, ...answer.items]), answer.more], [range(0, 105), undefined], "nothing is before the first");
  });
  await within(40, async (gaia) => assert.equal((await gaia.thread()).more, undefined, "all of a short conversation is there"));
});

test("an earlier part the page holds is not sent again until something in it changes, and a new message is not such a thing", async () => {
  await within(103, async (gaia) => {
    const { earlier } = await gaia.thread({ more: "1" });
    const same = { from: earlier.from, known: earlier.hash };
    assert.deepEqual((await gaia.thread(same)).earlier, { from: earlier.from, hash: earlier.hash });
    gaia.say(103);
    const later = await gaia.thread(same);
    assert.deepEqual([later.earlier, keys(later.items).at(-1)], [{ from: earlier.from, hash: earlier.hash }, keyOf(103)]);
    assert.deepEqual([...keys(earlier.items), ...keys(later.items)], range(23, 104), "and no message is missing between the two");
    gaia.withdraw("reply", id(25));
    const changed = await gaia.thread(same);
    assert.deepEqual([...keys(changed.earlier.items), ...keys(changed.items)], range(23, 104).filter((key) => key !== keyOf(25)));
  });
});

test("the message a link names comes with a few before it and all after it", async () => {
  await within(130, async (gaia) => {
    const answer = await gaia.thread({ message: keyOf(50) });
    assert.deepEqual([keys([...answer.earlier.items, ...answer.items]), answer.more], [range(40, 130), true]);
    assert.equal((await gaia.thread({ message: keyOf(100) })).earlier, undefined, "one among the last forty changes nothing");
    assert.equal((await gaia.thread({ message: keyOf(900) })).earlier, undefined, "nor does one that is not there");
  });
});

test("a line somebody withdrew is not among the messages, whichever part is asked for", async () => {
  await within(90, async (gaia) => {
    gaia.withdraw("reply", id(20));
    gaia.withdraw("take", takeId(21));
    gaia.withdraw("walk", id(80));
    const gone = [keyOf(20), keyOf(21), keyOf(80)];
    const { earlier, items, more } = await gaia.thread({ from: at(0) });
    assert.deepEqual([keys([...earlier.items, ...items]), more], [range(0, 90).filter((key) => !gone.includes(key)), undefined]);
    for (const message of gone) assert.equal((await gaia.thread({ message })).earlier, undefined, "nor by a link to it");
    gaia.withdraw("reply", id(89));
    const { replies } = await (await fetch(`${gaia.url}/api/replies?episode=${EPISODE}`)).json();
    assert.deepEqual([replies[0].id, replies.length], [id(88), 10], "nor is its voice the one that waits to be heard");
  });
});

// ---------- the page ----------

async function open(count, work, { query = "", screen = { width: 390, height: 664 } } = {}) {
  await within(count, async (gaia) => {
    const browser = await pw.webkit.launch();
    try {
      const context = await browser.newContext({ ...pw.devices["iPhone 13"], viewport: screen, screen });
      await context.addInitScript(() => {
        const every = window.setInterval; window.setInterval = (fn, ms) => every(fn, ms === 10000 ? 300 : ms); // the page asks gaia sooner
        const painted = () => new Promise((done) => requestAnimationFrame(() => { const after = new MessageChannel(); after.port1.onmessage = done; after.port2.postMessage(0); }));
        window.atRest = async () => { // the page stands still for ten frames
          for (let still = 0, last = null; still < 10; await painted()) {
            still = document.getElementById("words").scrollTop === last ? still + 1 : 0;
            last = document.getElementById("words").scrollTop;
          }
        };
        window.topOf = (key) => document.querySelector(`#thread [data-key="${key}"]`).getBoundingClientRect().top;
        // Where an entry stands at each scroll and each change of height, so that a jump which is put back is seen too.
        window.watch = (key) => {
          const note = () => window.places.push(window.topOf(key));
          window.places = [window.topOf(key)];
          new ResizeObserver(note).observe(document.querySelector(".column"));
          document.getElementById("words").addEventListener("scroll", note);
        };
        window.strayed = async () => { await window.atRest(); return Math.max(...window.places) - Math.min(...window.places); };
      });
      const page = await context.newPage();
      page.setDefaultTimeout(30_000);
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(`${gaia.url}/?episode=${EPISODE}&play=0${query}`);
      await page.locator("#thread .entry").first().waitFor();
      const shown = () => page.evaluate(() => [...document.querySelectorAll("#thread .entry")].map((one) => one.getAttribute("data-key")));
      const holds = (n) => page.waitForFunction((n) => document.querySelectorAll("#thread .entry").length === n, n);
      const shot = async (name) => { if (process.env.OLDER_SHOTS) await page.screenshot({ path: join(process.env.OLDER_SHOTS, `${screen.width}-${name}.png`) }); };
      await work({ page, gaia, shown, holds, shot });
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });
}

for (const [name, screen] of Object.entries({ phone: { width: 390, height: 664 }, tablet: { width: 1180, height: 820 } })) {
  test(`${name}: earlier messages come under the last one, and what is read does not move`, { skip }, async () => {
    await open(106, async ({ page, gaia, shown, holds, shot }) => {
      await holds(40);
      await page.evaluate(() => window.atRest());
      const more = page.locator("#earlier");
      await more.scrollIntoViewIfNeeded();
      await page.evaluate(async (key) => { await window.atRest(); window.watch(key); }, keyOf(66));
      await shot("before");
      const { height, width } = await more.boundingBox();
      assert.ok(height >= 44 && width >= 44, "a thumb reaches it");
      await more.tap();
      await holds(80);
      assert.deepEqual(await shown(), range(26, 106).reverse());
      assert.ok(await page.evaluate(() => window.strayed()) < 1, "the last message they had is where it was");
      await shot("after");
      // Their companion answers while they read far down.
      gaia.say(106);
      await holds(81);
      await page.locator("#newer").waitFor();
      assert.ok(await page.evaluate(() => window.strayed()) < 1, "and a new message does not move it either");
      const asked = gaia.asked.length;
      await more.scrollIntoViewIfNeeded();
      await more.tap();
      await holds(107);
      assert.equal(await more.isVisible(), false, "at the first message, nothing more is offered");
      assert.deepEqual(await shown(), range(0, 107).reverse());
      assert.ok(gaia.asked.slice(asked).every((one) => one.from && one.known), "the page says what it holds");
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
    }, { screen });
  });
}

test("phone: the link to an older message opens the conversation there, with the ones around it", { skip }, async () => {
  await open(130, async ({ page, gaia, shown, holds, shot }) => {
    await page.locator(`#thread .entry.linked[data-key="${keyOf(50)}"]`).waitFor();
    await page.evaluate(() => window.atRest());
    assert.deepEqual(await shown(), range(40, 130).reverse());
    const [stands, words] = await page.evaluate((key) => [window.topOf(key), document.getElementById("words").getBoundingClientRect()], keyOf(50));
    assert.ok(stands >= words.top && stands < words.top + 80, `it begins what is seen: ${stands}, from ${words.top}`);
    assert.match(await page.locator(".entry.linked .from").innerText(), /Jan 2, /, "with the day it was sent");
    await shot("linked");
    await page.evaluate((key) => window.watch(key), keyOf(50));
    gaia.say(130);
    await holds(91);
    assert.ok(await page.evaluate(() => window.strayed()) < 1, "a new message leaves them there");
    assert.ok(gaia.asked.slice(-1).every((one) => !one.message), "and gaia is not asked for the link again");
  }, { query: `&message=${keyOf(50)}` });
});

test("phone: when gaia does not answer, the touch says so, and the next one brings the messages", { skip }, async () => {
  await open(60, async ({ page, holds }) => {
    await holds(40);
    const further = (url) => url.pathname === "/api/thread" && url.searchParams.has("more");
    await page.route(further, (route) => route.abort());
    await page.locator("#earlier").tap();
    await page.locator("#earlier", { hasText: "gaia did not answer. Touch to ask again." }).waitFor();
    await page.unroute(further);
    await page.locator("#earlier").tap();
    await holds(60);
  });
});
