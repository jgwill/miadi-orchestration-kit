// A card to a page (.html) of the episode opens it from the phone page (Episode 587, 2026-12-24): the episode's room gives
// such a file as a download only, so a person could not look at three layouts on the phone they were drawn for. The page
// runs with what it holds, in a sandbox: this address also holds a person's takes, and what records and answers for them.
// The last test runs WebKit; it needs Playwright, found from PHONE_CAPTURE_PLAYWRIGHT (a directory whose node_modules
// hold @playwright/test), and is skipped without it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { CaptureService, ConcatSegmentJoiner, FileImportDriver, resolveConfig } from "@miadi/capture-service";
import { createApp } from "../server.mjs";

const EPISODE = "2026-09-22-episode-905-what-a-season-is-made-of";

function playwright() {
  for (const from of [process.env.PHONE_CAPTURE_PLAYWRIGHT, fileURLToPath(new URL("..", import.meta.url))].filter(Boolean)) {
    try { return createRequire(join(from, "package.json"))("@playwright/test"); } catch { /* next */ }
  }
  return null;
}
const pw = playwright();
const skip = pw ? false : "no Playwright: set PHONE_CAPTURE_PLAYWRIGHT";

// A service on an invented chronicle, and a reply whose cards name the given files.
async function serve(files, link = {}) {
  const base = mkdtempSync(join(tmpdir(), "card-page-"));
  const chronicleRoot = join(base, "chronicle"), root = join(chronicleRoot, EPISODE);
  mkdirSync(root, { recursive: true });
  writeFileSync(join(root, "episode.yaml"), "episode: 905\n");
  for (const [name, text] of Object.entries(files)) writeFileSync(join(root, name), text);
  for (const [name, to] of Object.entries(link)) symlinkSync(join(root, to), join(root, name));
  const config = resolveConfig({}, { port: 8799, host: "127.0.0.1", takesDir: join(base, "takes"), driver: "file-import", publicBaseUrl: "https://gaia.example:8443", chronicleRoot, mwApiUrl: "http://wheel.invalid", language: "en" });
  const service = new CaptureService({
    config, driver: new FileImportDriver(), joiner: new ConcatSegmentJoiner(),
    transcriber: { name: "stub", async transcribe() { return { transcription: "", translation: "", model: "stub", language: "en" }; } },
    registryClient: { register: async (record) => ({ success: true, id: record.id ?? "capture:stub" }) },
  });
  const app = createApp({
    service, chronicleRoot, uploadsDir: join(base, "uploads"), repliesDir: join(base, "replies"), listenerDir: join(base, "listeners"), voice: null, defaultEpisode: EPISODE, recoverEveryMs: 0, log: () => {},
    decisionsLedger: join(base, "mia-return.jsonl"), readGateLedger: join(base, "read-gate.jsonl"), nextActLedger: join(base, "next-act.jsonl"), openCompanion: async ({ takes }) => ({ state: "starting", takes }),
  });
  const asked = [];
  const server = createServer((req, res) => { asked.push(`${req.method} ${req.url}`); app(req, res); });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const url = `http://127.0.0.1:${server.address().port}`;
  const names = [...Object.keys(files), ...Object.keys(link)];
  const { id } = await (await fetch(`${url}/api/replies`, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ episode: EPISODE, text: "Three layouts.", origin: { user: "mia", host: "gaia" }, related: names.map((file) => ({ label: file, kind: "file", href: "https://miadi.example/chronicle/ep?file=x", file })) }),
  })).json();
  return { url, id, asked, close: () => { server.closeAllConnections(); server.close(); } };
}

test("a page a card names is sent as a page, always in its sandbox", async () => {
  const b = await serve({ "layouts.html": "<!doctype html><title>Layouts</title>", "notes.txt": "<script>1</script>" }, { "also.html": "notes.txt" });
  try {
    const thread = await (await fetch(`${b.url}/api/thread?episode=${EPISODE}`)).json();
    assert.equal(thread.items.find((item) => item.id === b.id).related[0].open, `api/replies/${b.id}/files/0`);
    for (const method of ["GET", "HEAD"]) {
      const page = await fetch(`${b.url}/api/replies/${b.id}/files/0`, { method });
      assert.equal(page.status, 200);
      assert.equal(page.headers.get("content-type"), "text/html; charset=utf-8");
      assert.equal(page.headers.get("x-content-type-options"), "nosniff");
      const policy = page.headers.get("content-security-policy").split("; ");
      for (const part of ["default-src 'none'", "form-action 'none'", "sandbox allow-scripts"]) assert.ok(policy.includes(part), `${method}: ${part}`);
      assert.doesNotMatch(policy.join("; "), /https?:|\*|allow-same-origin/);
    }
    assert.equal((await fetch(`${b.url}/api/replies/${b.id}/files/1`)).headers.get("content-type"), "text/plain; charset=utf-8", "a text stays a text");
    const linked = await fetch(`${b.url}/api/replies/${b.id}/files/2`);
    assert.match(linked.headers.get("content-type"), /^text\/html/);
    assert.match(linked.headers.get("content-security-policy"), /sandbox allow-scripts/, "what is sent as a page is in the sandbox, whatever file is behind it");
  } finally {
    b.close();
  }
});

const PAGE = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Layouts</title><style>p { color:rgb(1, 2, 3) }</style>
<p>Said</p><img alt="" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='7' height='5'/%3E"><button>Try it</button><div id="in"></div>
<script>
  window.found = {};
  function tried(name, act) { try { act(); found[name] = "yes"; } catch (e) { found[name] = "refused"; } }
  tried("storage", function () { localStorage.setItem("a", "b"); });
  tried("cookie", function () { document.cookie = "a=b"; });
  fetch("/api/thread?episode=${EPISODE}").then(function () { found.asks = "yes"; }, function () { found.asks = "refused"; });
  fetch("/api/replies", { method:"POST", mode:"no-cors", body:"{}" }).then(function () { found.posts = "yes"; }, function () { found.posts = "refused"; });
  var out = new Image(); out.onload = function () { found.loads = "yes"; }; out.onerror = function () { found.loads = "refused"; }; out.src = "/lib/companion-message/index.js?picture";
  found.window = window.open("/") ? "yes" : "refused";
  document.querySelector("button").addEventListener("click", function () {
    var f = document.createElement("iframe");
    f.srcdoc = "<button onclick=\\"this.textContent='Tried'\\">Touch<\\/button>";
    document.getElementById("in").appendChild(f);
  });
</script>`;

test("in WebKit the page runs with what it holds, a page inside it too, and reaches nothing of the service", { skip, timeout: 60000 }, async () => {
  const b = await serve({ "layouts.html": PAGE });
  const browser = await pw.webkit.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    page.setDefaultTimeout(30000);
    b.asked.length = 0;
    await page.goto(`${b.url}/api/replies/${b.id}/files/0`);
    await page.waitForFunction(() => found.asks && found.posts && found.loads);
    assert.deepEqual(await page.evaluate(() => found), { storage: "refused", cookie: "refused", asks: "refused", posts: "refused", loads: "refused", window: "refused" });
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector("p")).color), "rgb(1, 2, 3)");
    assert.equal(await page.evaluate(() => document.querySelector("img").naturalWidth), 7, "its own picture shows");
    await page.tap("button");
    const inside = page.frameLocator("iframe").locator("button");
    await inside.tap();
    assert.equal(await inside.textContent(), "Tried");
    assert.deepEqual(b.asked.filter((line) => !/favicon/.test(line)), [`GET /api/replies/${b.id}/files/0`], "the service was asked for the page, and for nothing else");
  } finally {
    await browser.close();
    b.close();
  }
});
