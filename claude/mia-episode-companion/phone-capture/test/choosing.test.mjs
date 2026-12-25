// Reaching a conversation from the top of the page (Episode 587, takes 261223173153 and 261223173532, jgwill/Miadi#1197).
// Guillaume searched for 598, touched it, and it did not stay chosen; the companion they had started in a ceremony stood
// under a title that said "Une". The real service answers here, on an invented chronicle, and the page runs in WebKit
// at an iPhone's size. Skipped without Playwright (PHONE_CAPTURE_PLAYWRIGHT).
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { CaptureService, ConcatSegmentJoiner, FileImportDriver, resolveConfig } from "@miadi/capture-service";
import { createApp, StudioRegistry } from "../server.mjs";
import { createConversation, placeKey } from "../../scripts/companion-place.mjs";

const listeners = mkdtempSync(join(tmpdir(), "phone-choosing-state-"));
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

const base = mkdtempSync(join(tmpdir(), "phone-choosing-"));
const chronicleRoot = join(base, "chronicle");
const QUIET = "2026-12-01-episode-904-a-garden-in-winter";
const ONE = "2026-12-22-episode-905-what-a-season-is-made-of";
const MANY = "2026-12-03-episode-906-the-long-table-and-the-many-people-who-sit-at-it-each-with-a-chair-of-their-own-and-a-story-to-bring";
const PIECE = "miadi-studio/aureon/ava900";
const DICTATED = "Une. Première conversation sur ce chapitre un peu surprenant, et un peu long, qui permet de relier les saisons entre elles et de dire ce que chacune apporte au jardin.";
const TITLE = "Une. Première conversation sur ce chapitre un peu surprenant, et un peu long, qui permet de relier les saisons entre…";

// A listener beats while it listens, and one that stops for 90 s has left.
const beating = new Set();
const beat = (place) => writeFileSync(join(listeners, `${placeKey(place)}.listening.json`), JSON.stringify({ state: "listening", pid: process.pid, at: new Date().toISOString(), takes: [] }));
const listen = (place) => { beating.add(place); beat(place); };
const leave = (place) => { beating.delete(place); writeFileSync(join(listeners, `${placeKey(place)}.listening.json`), "{}"); };
setInterval(() => beating.forEach(beat), 10_000).unref();

function episode(path) {
  mkdirSync(join(chronicleRoot, path), { recursive: true });
  writeFileSync(join(chronicleRoot, path, "episode.yaml"), `episode: ${Number(/episode-(\d+)/.exec(path)[1])}\n`);
}
function ceremony(path, id, { intention, circle, at, companion = "mia", person = "Ada", listening = true }) {
  const root = join(chronicleRoot, path);
  mkdirSync(join(root, "ceremonies", id), { recursive: true });
  writeFileSync(join(root, "ceremonies", id, "notes.md"), `# Ceremony ${id}\n\n**Opened:** ${at.toISOString()} by Ada through miadi:/api/circles/x/ceremonies\n**Circle:** ${circle} (<miadi-circle:circle:1:ab>)\n\n## Intention\n\n- ${intention}\n\n## Notes\n\n- More.\n`);
  const made = createConversation(root, { ceremony: id, companion, people: [{ name: person }], at });
  if (listening) listen(made.path);
  return made.path;
}

for (let n = 590; n < 600; n += 1) episode(`2026-11-${n - 580}-episode-${n}-letters-kept-${n}`);
episode("2026-06-10-episode-059-the-first-letter");
[QUIET, ONE, MANY].forEach(episode);
const SEASON = ceremony(ONE, "2518beec-830b-4716-881f-000000000905", { intention: DICTATED, circle: "Seasons meet Weavers", at: new Date(2026, 11, 23, 17, 25) });
const TABLE = [
  ["11111111-830b-4716-881f-000000000906", { intention: "Grace talks with Mia in this episode.", person: "Grace", circle: "Episode 906 Root Circle", at: new Date(2026, 11, 20, 9, 0), listening: false }],
  ["22222222-830b-4716-881f-000000000906", { intention: "Compose the song each person hears when their chair is drawn, from the hum recorded on the first evening to the last verse.", companion: "orpheus", circle: "Episode 906 · Songs of the table", at: new Date(2026, 11, 21, 9, 0) }],
  ["33333333-830b-4716-881f-000000000906", { intention: "Diagrammes : dessiner la table et les chaises, puis raconter le dessin.", circle: "Drawings", at: new Date(2026, 11, 22, 9, 0) }],
].map(([id, what]) => ceremony(MANY, id, what));
mkdirSync(join(base, PIECE), { recursive: true });
writeFileSync(join(base, PIECE, "composition.json"), JSON.stringify({ title: "Ava 900", updated: "2026-12-16T00:00:00Z" }));
const ledger = join(base, "read-gate.jsonl");
writeFileSync(ledger, [1, 2, 3].map((n) => JSON.stringify({ kind: "decision", id: `rg-2026122309000000${n}-1`, at: `2026-12-23T09:0${n}:00Z`, mission: "Read the garden's notes", path: `/notes/garden-${n}.md`, verdict: "read", relevant: 0.8 })).join("\n") + "\n");

const config = resolveConfig({}, { port: 8799, host: "127.0.0.1", takesDir: join(base, "takes"), driver: "file-import", publicBaseUrl: "http://gaia.invalid", chronicleRoot, mwApiUrl: "http://wheel.invalid", language: "en" });
const parts = {
  driver: new FileImportDriver(), joiner: new ConcatSegmentJoiner(),
  transcriber: { name: "stub", async transcribe() { return { transcription: "Hello.", translation: "Hello.", model: "stub", language: "en" }; } },
  registryClient: new StudioRegistry({ register: async () => ({ ok: true, id: "capture:stub" }) }),
};
const server = createServer(createApp({
  service: new CaptureService({ config, ...parts }), studio: new CaptureService({ config: { ...config, chronicleRoot: base }, ...parts }),
  chronicleRoot, uploadsDir: join(base, "uploads"), repliesDir: join(base, "replies"), listenerDir: listeners, readGateLedger: ledger, recoverEveryMs: 0,
  openCompanion: async ({ takes }) => ({ state: "starting", takes }), newConversation: async () => { throw new Error("nothing is started here"); },
}));
let url = "", browser = null;
before(async () => {
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  url = `http://localhost:${server.address().port}`;
  if (pw) browser = await pw.webkit.launch();
});
after(async () => { await browser?.close(); server.close(); server.closeAllConnections(); });

function fakeRecorder() {
  Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia: async () => ({ getTracks: () => [{ stop() {} }], getAudioTracks: () => [] }) }, configurable: true });
  window.MediaRecorder = class {
    static isTypeSupported() { return true; }
    constructor() { this.mimeType = "audio/mp4"; this.state = "inactive"; }
    start() { this.state = "recording"; }
    stop() { this.state = "inactive"; setTimeout(() => this.onstop?.(), 10); }
  };
}

async function phone(search, work) {
  const context = await browser.newContext({ ...pw.devices["iPhone 13"] });
  try {
    await context.addInitScript(fakeRecorder);
    const page = await context.newPage();
    const errors = [], asked = [];
    page.on("pageerror", (error) => { if (!/due to access control checks/.test(error.message)) errors.push(error.message); });
    page.on("request", (request) => { const at = new URL(request.url()); if (/^\/api\/(thread|replies|takes|recorder)/.test(at.pathname)) asked.push(at.searchParams.get("episode")); });
    await page.goto(`${url}/${search}`);
    await page.locator("#record", { hasText: "Record" }).waitFor();
    await page.waitForFunction(() => document.getElementById("matches").hidden || document.querySelector(".match"));
    const at = () => new URL(page.url()).searchParams.get("episode");
    const field = page.getByRole("searchbox");
    await work({
      page, field, asked, at,
      menu: page.getByRole("button", { name: "Episode and conversations", exact: true }),
      isOpen: () => page.locator("companion-menu").evaluate((node) => node.hasAttribute("open")),
      found: page.locator("#matches .match"),
      talks: page.locator("#talk button"),
      elsewhere: page.locator("#elsewhere"),
      title: () => page.locator("#title").innerText(),
      shot: (name) => (process.env.MESSAGE_SHOTS ? page.screenshot({ path: join(process.env.MESSAGE_SHOTS, `top-${name}.png`) }) : null),
    });
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
}
const lines = async (locator) => (await locator.allInnerTexts()).map((text) => text.trim().replace(/\s*\n\s*/g, " | "));

test("an episode that is typed and touched stays chosen, and what is typed alone moves nothing", { skip }, async () => {
  await phone(`?episode=${QUIET}&play=0`, async ({ page, field, menu, found, talks, asked, at, title, isOpen, shot }) => {
    await menu.tap();
    asked.length = 0;
    await field.fill("905");
    assert.equal(await found.count(), 1);
    await shot("1-typed");
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); // the page reads its conversation again
    await page.waitForResponse(/api\/thread/);
    assert.deepEqual([await title(), at(), [...new Set(asked)]], ["Episode 904", QUIET, [QUIET]], "the page is still where it was");

    await found.getByRole("button", { name: /^Episode 905/ }).tap();
    assert.deepEqual([await title(), at(), await isOpen(), await field.inputValue()], ["Episode 905", ONE, true, ""]);
    assert.deepEqual((await lines(talks)).map((one) => one.split(" | ")[0]), ["The episode's own conversation", TITLE, "Start another conversation"]);
    await shot("2-chosen");
    await page.touchscreen.tap(195, 650); // beside the menu, choosing no companion
    assert.deepEqual([await isOpen(), await title(), at()], [false, "Episode 905", ONE]);
    await page.reload();
    await page.getByRole("heading", { name: "Episode 905" }).waitFor();
    assert.equal(at(), ONE, "and after a reload");
  });
});

test("Enter takes the only match, or the number typed; an episode with only its own conversation opens at once", { skip }, async () => {
  await phone("?play=0", async ({ page, field, menu, found, at, title, isOpen, shot }) => {
    assert.equal(await found.count(), 6, "with nothing chosen, the newest stand in the page");
    await page.getByRole("button", { name: /^Show all / }).waitFor();
    await shot("0-nothing-chosen");
    await field.fill("59");
    assert.equal((await lines(found))[0].split(" | ")[0], "Episode 59", "the number itself comes first");
    assert.equal(await found.count(), 11);
    await field.fill("5");
    await field.press("Enter");
    assert.equal(at(), null, "several match: nothing is taken");
    assert.equal(await field.evaluate((node) => document.activeElement === node), false, "and the keyboard goes");
    await field.fill("904");
    await field.press("Enter");
    assert.deepEqual([await title(), at(), await isOpen()], ["Episode 904", QUIET, false]);
    assert.equal((await page.locator("#menuNote").innerText()).trim(), "A garden in winter");
    await menu.tap();
    await field.fill("59");
    await field.press("Enter");
    assert.equal(await title(), "Episode 59");
    await page.waitForFunction(() => !document.getElementById("talkRow").hidden);
    await menu.tap();
    await shot("3-none");
  });
});

test("one touch in what was found opens a ceremony's companion, under a title a person recognizes", { skip }, async () => {
  await phone(`?episode=${QUIET}&play=0`, async ({ page, field, menu, found, talks, at, isOpen, shot }) => {
    await menu.tap();
    await field.fill("905");
    const [own, season] = [found.locator(".talks button").nth(0), found.locator(".talks button").nth(1)];
    assert.match((await lines(own))[0], /^The episode's own conversation \| with Mia · nobody is listening$/);
    assert.match((await lines(season))[0], /^Une\. Première conversation .+…? \| Mia is listening · Seasons meet Weavers · since /);
    await season.tap();
    assert.deepEqual([at(), await isOpen()], [SEASON, false]);
    await page.getByText("Mia is listening", { exact: true }).waitFor();
    assert.equal((await page.locator("#menuNote").innerText()).trim(), `Seasons meet Weavers · ${TITLE}`);
    await shot("4-in-the-ceremony");
    // Also by what it is about, or its circle, as a person would say it.
    for (const said of ["weavers", "premiere conversation", "episode 905", "What a Season"]) {
      await menu.tap();
      await field.fill(said);
      assert.deepEqual((await lines(found)).map((one) => one.split(" | ")[0]), ["Episode 905"], said);
      await page.keyboard.press("Escape");
      await page.locator("#matches").waitFor({ state: "hidden" });
    }
    await menu.tap();
    assert.equal(await talks.nth(1).getAttribute("aria-current"), "true");
  });
});

test("three companions, long names: each is told from the others, the one started last first", { skip }, async () => {
  await phone(`?episode=${QUIET}&play=0`, async ({ page, field, menu, found, talks, at, title, shot }) => {
    await menu.tap();
    await field.fill("table");
    await shot("5-three-found");
    assert.deepEqual((await lines(found.locator(".talks button"))).map((one) => one.replace(/ · since .*/, "")), [
      "The episode's own conversation | with Mia · nobody is listening",
      "Diagrammes : dessiner la table et les chaises, puis raconter le dessin | Mia is listening · Drawings",
      "Compose the song each person hears when their chair is drawn, from the hum recorded on the first evening to the last… | Orpheus is listening · Songs of the table",
      "Grace talks with Mia in this episode | with Mia · nobody is listening · Root Circle",
    ]);
    await found.getByRole("button", { name: /^Episode 906/ }).tap();
    assert.equal(await title(), "Episode 906");
    await shot("6-three-chosen");
    await talks.filter({ hasText: "Compose the song" }).tap();
    assert.equal(at(), TABLE[1]);
    await page.getByText("Orpheus is listening", { exact: true }).waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, "nothing is wider than the phone");
  });
});

test("where nobody listens and a companion does in a ceremony, the page says so and opens it, and goes nowhere by itself", { skip }, async () => {
  await phone(`?episode=${ONE}&play=0`, async ({ page, elsewhere, at, shot }) => {
    await elsewhere.waitFor();
    assert.equal((await lines(elsewhere.locator("p")))[0], "Nobody is listening at the root of Episode 905. Mia is in this one:");
    assert.equal(await page.locator("#menuState").innerText(), "Nobody is listening here");
    assert.equal(at(), ONE);
    await shot("7-root-says-where");
    await elsewhere.getByRole("button").tap();
    assert.equal(at(), SEASON);
    await elsewhere.waitFor({ state: "hidden" });
  });
  await phone(`?episode=${MANY}&play=0`, async ({ page, elsewhere, isOpen, shot }) => {
    await elsewhere.waitFor();
    assert.equal(await elsewhere.getByRole("button").count(), 2);
    await shot("8-root-three");
    listen(MANY);
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await elsewhere.waitFor({ state: "hidden" });
    assert.equal(await isOpen(), false);
    leave(MANY);
  });
  await phone(`?episode=${QUIET}&play=0`, async ({ page, elsewhere }) => {
    await page.getByText("Nobody is listening", { exact: true }).waitFor();
    assert.equal(await elsewhere.isVisible(), false, "with no other companion there is nothing to say");
  });
});

test("while a recording is in hand nothing at the top moves the page, and it can again once the recording is over", { skip }, async () => {
  await phone(`?episode=${ONE}&play=0`, async ({ page, menu, field, elsewhere, talks, at }) => {
    await elsewhere.waitFor();
    await page.locator("#record").tap();
    await page.locator("#record", { hasText: "Stop & send" }).waitFor();
    assert.equal(await elsewhere.getByRole("button").isDisabled(), true);
    await elsewhere.getByRole("button").tap({ force: true });
    await menu.tap();
    assert.deepEqual([await field.isDisabled(), await talks.nth(1).isDisabled()], [true, true]);
    await page.keyboard.press("Escape");
    assert.equal(at(), ONE);
    assert.equal(await page.locator("#record").innerText(), "Stop & send");
    await page.locator("#record").tap();
    await page.locator("#record", { hasText: "Record" }).waitFor();
    assert.equal(await elsewhere.getByRole("button").isDisabled(), false);
  });
});

test("a companion that arrives elsewhere while a recording runs is said once it is over: Stop does not move", { skip }, async () => {
  leave(SEASON);
  try {
    await phone(`?episode=${ONE}&play=0`, async ({ page, elsewhere }) => {
      const record = page.locator("#record");
      const top = async () => Math.round((await record.boundingBox()).y);
      const readAgain = () => Promise.all([page.waitForResponse(/api\/conversations\?/), page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")))]);
      await page.getByText("Nobody is listening", { exact: true }).first().waitFor();
      await record.tap();
      await page.locator("#record", { hasText: "Stop & send" }).waitFor();
      const before = await top();
      listen(SEASON);
      await readAgain();
      await page.waitForTimeout(300);
      assert.deepEqual([await elsewhere.isVisible(), await top()], [false, before]);
      await record.tap();
      await page.locator("#record", { hasText: "Record" }).waitFor();
      await elsewhere.waitFor(); // by itself, with the next reading
    });
  } finally { listen(SEASON); }
});

test("Record is ready before the conversations of the other episodes are read", { skip }, async () => {
  await phone(`?episode=${QUIET}&play=0`, async ({ page, field, menu, found }) => {
    let go;
    const held = new Promise((done) => { go = done; });
    await page.route("**/api/conversations/open", async (route) => { await held; await route.continue(); });
    await page.reload();
    await page.waitForFunction(() => !document.getElementById("record").disabled);
    go();
    await menu.tap();
    await field.fill("weavers");
    await found.getByText("Seasons meet Weavers").waitFor();
  });
});

test("an address gaia does not hold chooses nothing, an episode opened since is found, and a composition too", { skip }, async () => {
  await phone("?episode=2026-01-01-episode-777-gone&play=0", async ({ page, field, menu, found, title, shot }) => {
    assert.equal(await title(), "Speak to your companion");
    await page.getByText("gaia holds no episode at this address. Choose one above.").waitFor();
    assert.equal(await page.locator("#record").isDisabled(), true);
    await field.fill("ava 9");
    await found.getByRole("button", { name: /^Ava 900/ }).tap();
    await page.getByRole("heading", { name: "No conversation about this composition yet" }).waitFor();
    await shot("9-composition");
    await page.keyboard.press("Escape");
    episode("2026-12-23-episode-907-opened-since");
    await menu.tap();
    await field.fill("907");
    await found.getByRole("button", { name: /^Episode 907/ }).tap();
    assert.equal(await title(), "Episode 907");
    await menu.tap();
    await field.fill("zzz");
    await page.getByText("No episode and no composition matches zzz.").waitFor();
  });
});

test("the conversations of every episode are at a door of their own: the list of episodes says nothing of a ceremony", async () => {
  const answer = async (path) => { const response = await fetch(url + path); return { status: response.status, ...(await response.json()) }; };
  const { homes } = await answer("/api/conversations/open");
  assert.deepEqual(Object.keys(homes).sort(), [MANY, ONE]);
  assert.deepEqual(homes[ONE], (await answer(`/api/conversations?episode=${ONE}`)).conversations);
  const [own, season] = homes[ONE];
  assert.deepEqual([own.path, own.presence.state, "about" in own], [ONE, "away", false]);
  assert.deepEqual([season.path, season.about, season.circle, season.companion, season.people, season.presence.state],
    [SEASON, TITLE, { id: "circle:1:ab", name: "Seasons meet Weavers" }, { id: "mia", name: "Mia" }, ["Ada"], "listening"]);
  const listed = await answer("/api/episodes");
  assert.deepEqual(Object.keys(listed.episodes.find((one) => one.path === ONE)).sort(), ["number", "path"]);
  assert.doesNotMatch(JSON.stringify(listed), /Weavers|Ada/);
});

test("the read gate's verdicts are one line that opens", { skip }, async () => {
  await phone(`?episode=${QUIET}&play=0`, async ({ page, shot }) => {
    const line = page.locator("#rulings summary");
    await line.waitFor();
    assert.equal((await line.innerText()).trim(), "Read gate: 3 verdicts wait for your ruling");
    assert.ok((await page.locator("#rulings").boundingBox()).height < 60);
    await shot("10-read-gate-closed");
    await line.tap();
    await page.getByRole("button", { name: "Read it" }).first().tap();
    await page.locator("#rulings summary", { hasText: "2 verdicts wait" }).waitFor();
    assert.equal(await page.getByRole("button", { name: "Skip it" }).count(), 2, "it stays open");
    assert.equal(readFileSync(ledger, "utf8").trim().split("\n").length, 4);
  });
});
