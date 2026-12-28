// Once an episode is chosen, what the person chooses is one line with a menu: the choices took half of an iPhone's
// screen (Episode 587, take 261223095248, jgwill/miadi-orchestration-kit#282).
// The page runs in WebKit at an iPhone's size; it needs Playwright, found from PHONE_CAPTURE_PLAYWRIGHT
// (a directory whose node_modules hold @playwright/test), and is skipped without it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ceremonyAbout, ceremonyCircle } from "../../scripts/companion-place.mjs";

const HTML = readFileSync(fileURLToPath(new URL("../public/index.html", import.meta.url)), "utf8");
const LIB = dirname(fileURLToPath(import.meta.resolve("@miadi/companion-message")));
const EPISODE = "2026-12-23-episode-904-the-menu";
const OTHER = "2026-12-01-episode-905-another-one";
const CEREMONY = "4b8c4a50-3f0a-4a1a-9d57-1c55b9a1f0aa";
const FURTHER = `${EPISODE}/ceremonies/${CEREMONY}/companion/2612230742-mia`;
const ABOUT = "Ada and a second Mia companion settle where a conversation is kept";
const MIA = { id: "mia", name: "Mia" };

function playwright() {
  for (const from of [process.env.PHONE_CAPTURE_PLAYWRIGHT, fileURLToPath(new URL("..", import.meta.url))].filter(Boolean)) {
    try { return createRequire(join(from, "package.json"))("@playwright/test"); } catch { /* next */ }
  }
  return null;
}
const pw = playwright();
const skip = pw ? false : "no Playwright: set PHONE_CAPTURE_PLAYWRIGHT";

async function open(work, { search = `?episode=${EPISODE}&play=0`, menu = true, conversations = 1 } = {}) {
  const at = new Date().toISOString();
  const reply = (id) => ({ kind: "reply", id, take: null, text: "She answers at length. ".repeat(20), at });
  const json = (body) => ({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  const browser = await pw.webkit.launch();
  try {
    const context = await browser.newContext({ ...pw.devices["iPhone 13"] });
    await context.route("http://localhost:8799/**", (route) => {
      const url = new URL(route.request().url());
      const lib = /^\/lib\/companion-message\/(\w+\.js)$/.exec(url.pathname);
      if (url.pathname === "/") return route.fulfill({ status: 200, contentType: "text/html", body: HTML });
      if (lib && (menu || lib[1] !== "menu.js")) return route.fulfill({ status: 200, contentType: "text/javascript", body: readFileSync(join(LIB, lib[1]), "utf8") });
      if (lib) return route.fulfill({ status: 404, body: "" });
      if (url.pathname === "/api/episodes") return route.fulfill(json({ success: true, episodes: [{ path: EPISODE, number: 904, title: "The menu" }, { path: OTHER, number: 905, title: "Another" }] }));
      if (url.pathname === "/api/thread") return route.fulfill(json({ success: true, items: Array.from({ length: 6 }, (_, i) => reply(`r${i}`)), presence: { state: "listening" } }));
      if (url.pathname === "/api/replies") return route.fulfill(json({ success: true, presence: { state: "listening" }, replies: [reply("r5")] }));
      if (url.pathname === "/api/links") return route.fulfill(json({ success: true, loom: "", room: "https://miadi.example" }));
      if (url.pathname === "/api/conversations") return route.fulfill(json({ success: true, companions: [MIA], conversations: [
        { path: EPISODE, people: [], companion: MIA, presence: { state: "listening" } },
        ...Array.from({ length: conversations }, (_, i) => ({ path: i ? FURTHER.replace("0742", String(1000 + i)) : FURTHER, ceremony: CEREMONY, at, about: ABOUT, people: ["Ada"], companion: MIA, presence: { state: "listening" } })),
      ] }));
      return route.fulfill(json({ success: true, rulings: [] }));
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => { if (!/due to access control checks/.test(error.message)) errors.push(error.message); });
    await page.goto(`http://localhost:8799/${search}`);
    const shot = (name) => (process.env.MESSAGE_SHOTS ? page.screenshot({ path: join(process.env.MESSAGE_SHOTS, `${name}.png`) }) : null);
    await work({ page, shot, button: page.getByRole("button", { name: "Episode and conversations", exact: true }), top: (selector) => page.locator(selector).first().evaluate((node) => node.getBoundingClientRect().top) });
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
}

// Guillaume circled the text under the time: it took two lines while recording and none otherwise (take 261223110718).
test("the page speaks in one place of one height, so nothing under it moves", { skip }, async () => {
  await open(async ({ page, shot, top }) => {
    await page.locator("#thread .entry").first().waitFor();
    const say = async (id, text, error) => {
      await page.evaluate(([id, text, error]) => {
        const node = document.getElementById(id);
        node.textContent = text;
        if (id === "status") node.className = "status" + (error ? " error" : "");
        if (id === "link") { node.hidden = !text; node.className = "link"; }
      }, [id, text, error]);
      return { top: await top("#hearReply"), shown: await page.locator("#says > *").evaluateAll((all) => all.filter((one) => one.getClientRects().length).map((one) => one.id)) };
    };
    await page.getByText("This browser cannot record").waitFor(); // this browser has no recorder for the iPhone's sound
    const place = await top("#hearReply");
    // The page reads who listens every 10 s, which would write over the texts below on a slow host.
    await page.evaluate(() => { for (let id = setInterval(() => {}, 1e6); id > 0; id -= 1) clearInterval(id); });
    await say("status", "");
    const long = "The recorder stopped with an error after 12:04 (UnknownError: The operation failed). What it captured is kept, and this page sends it.";
    assert.deepEqual(await say("replyStatus", "Waiting for Mia… 0:04"), { top: place, shown: ["replyStatus"] });
    assert.deepEqual(await say("status", "Recording for Episode 904."), { top: place, shown: ["status"] });
    assert.deepEqual(await say("replyNotice", "Mia replied at 11:24. Read it just below. Her voice waits until you have sent your take."), { top: place, shown: ["replyNotice"] });
    assert.deepEqual(await say("status", long, true), { top: place, shown: ["status"] }, "what went wrong comes first");
    const whole = () => page.locator("#says > [data-now]").evaluate((node) => node.scrollHeight <= node.clientHeight + 1);
    assert.equal(await whole(), true, "an error is read whole at once");
    await shot("says-error");
    await page.locator("#status").tap();
    assert.deepEqual([await whole(), await top("#hearReply")], [false, place], "a tap folds it to its two lines");
    assert.deepEqual(await say("link", "gaia has received nothing since 2:10 (15 s, no network). Keep talking: this phone keeps the whole recording and sends what gaia missed as soon as gaia answers."), { top: place, shown: ["link"] });
    assert.equal(await whole(), true);
    await say("link", ""); await say("status", ""); await say("replyNotice", "");
    assert.deepEqual(await say("replyStatus", ""), { top: place, shown: ["listening"] }, "with nothing else to say, it says who listens");
    await say("listening", "Mia's companion seat (episode-904-mia-companion) has not read take 261223110718 yet. It is typed to her when the seat is free: now the seat is in another turn.");
    assert.equal(await whole(), false, "a long text that is no error ends with an ellipsis");
    await page.locator("#listening").tap();
    assert.deepEqual([await whole(), await top("#hearReply")], [true, place], "and a tap reads it whole, over what is below");
    await shot("says-long");
  });
});

test("with an episode chosen, one line stands above Record, and the menu opens over the page", { skip }, async () => {
  await open(async ({ page, shot, button, top }) => {
    await page.locator("#thread .entry").first().waitFor();
    await page.locator("#menuState", { hasText: "Mia is listening" }).waitFor();
    assert.equal(await page.getByRole("heading", { name: "Episode 904" }).isVisible(), true);
    // The words have the height of the phone: the line above them, and Record under the thumb.
    const height = page.viewportSize().height;
    assert.ok(await top("#words") < 70, `the words start at ${await top("#words")} px`);
    assert.ok(await top("#record") > height - 100, `Record starts at ${await top("#record")} px of ${height}`);
    assert.equal(await page.locator("#filter").isVisible(), false);
    await shot("menu-closed");
    const before = [await top("#record"), await top("#thread .entry")];
    await button.tap();
    await page.locator("#talk").getByText(ABOUT).waitFor();
    await shot("menu-open");
    assert.deepEqual([await top("#record"), await top("#thread .entry")], before, "nothing under the menu moves");
    for (const name of ["Open the room", "Open the drawings"]) assert.equal(await page.getByRole("link", { name }).isVisible(), true);
    await page.touchscreen.tap(195, 655); // beside the menu
    assert.equal(await page.locator("#filter").isVisible(), false, "a tap beside it closes it");
    await button.tap();
    await page.keyboard.press("Escape");
    assert.equal(await page.locator("#filter").isVisible(), false, "Escape closes it");
  });
});

test("the menu goes to the conversation of another ceremony, to another episode, and the line says where the page is", { skip }, async () => {
  await open(async ({ page, shot, button }) => {
    await button.tap();
    await page.getByRole("button", { name: ABOUT }).tap();
    await page.waitForFunction((path) => new URL(location.href).searchParams.get("episode") === path, FURTHER);
    await page.locator("#menuNote", { hasText: ABOUT }).waitFor();
    assert.equal(await page.locator("companion-menu").getAttribute("open"), null, "a choice closes the menu");
    await shot("menu-further");
    await button.tap();
    assert.match((await page.locator('#talk [aria-current="true"]').innerText()).trim(), new RegExp(`^${ABOUT}\\s+Mia is listening · since .+$`));
    await page.locator("#filter").fill("905");
    await page.getByRole("button", { name: /^Episode 905/ }).tap();
    await page.getByRole("heading", { name: "Episode 905" }).waitFor();
    assert.equal((await page.locator("#menuNote").innerText()).trim(), "Another one", "the episode's name, under its number");
    assert.equal(await page.locator("#filter").isVisible(), false);
  });
});

test("a menu taller than the screen scrolls to its last choice", { skip }, async () => {
  await open(async ({ page, button }) => {
    await button.tap();
    await page.locator("#talk").getByText(ABOUT).nth(11).waitFor();
    const last = page.getByRole("button", { name: "Start another conversation" });
    await last.scrollIntoViewIfNeeded();
    const box = await last.boundingBox();
    assert.ok(box.y >= 0 && box.y + box.height <= page.viewportSize().height, JSON.stringify(box));
    assert.equal(await page.evaluate(() => document.getElementById("words").scrollTop), 0, "the page under it stays");
    assert.ok(await page.locator("#filter").evaluate((node) => node.getBoundingClientRect().top) > 0, "and the search stays at the top of the menu");
    // An iPhone's keyboard covers the page without making it smaller: the menu ends above it.
    await page.evaluate(() => { Object.defineProperty(visualViewport, "height", { value: 380, configurable: true }); visualViewport.dispatchEvent(new Event("resize")); });
    const end = await page.locator("companion-menu").evaluate((menu) => menu.shadowRoot.querySelector(".panel").getBoundingClientRect().bottom);
    assert.ok(end <= 380, `the menu ends at ${end} px`);
  }, { conversations: 12 });
});

test("with no episode chosen, the choices stand in the page as before, and also when the menu cannot load", { skip }, async () => {
  await open(async ({ page, shot, button }) => {
    await page.getByRole("heading", { name: "Speak to your companion" }).waitFor();
    assert.equal(await page.locator("#filter").isVisible(), true);
    assert.equal(await page.getByRole("button", { name: /^Episode 90[45]/ }).count(), 2);
    assert.equal(await button.isVisible(), false);
    await shot("menu-none");
    await page.getByRole("button", { name: /^Episode 904/ }).tap();
    await button.waitFor();
    assert.equal(await page.locator("#filter").isVisible(), false);
  }, { search: "?play=0" });
  await open(async ({ page }) => {
    await page.locator("#thread .entry").first().waitFor();
    await page.locator("#filter").fill("905");
    await page.getByRole("button", { name: /^Episode 905/ }).tap();
    await page.getByRole("heading", { name: "Episode 905" }).waitFor();
  }, { menu: false });
});

test("what a conversation is about is its ceremony's intention, in one line", () => {
  const root = mkdtempSync(join(tmpdir(), "about-"));
  const about = (intention) => {
    mkdirSync(join(root, "ceremonies", CEREMONY), { recursive: true });
    writeFileSync(join(root, "ceremonies", CEREMONY, "notes.md"), `# Ceremony\n\n**Opened:** 2026-12-23\n\n## Intention\n\n${intention}\n\n## Notes\n\n- More.\n`);
    return ceremonyAbout(root, CEREMONY);
  };
  assert.equal(about("- Ada and Mia settle where a conversation is kept: every take, every reply.\n- They decide here."), "Ada and Mia settle where a conversation is kept");
  assert.equal(about("- Grace talks with Mia in this episode."), "Grace talks with Mia in this episode");
  assert.equal(about("Read 0.2.0 again"), "Read 0.2.0 again");
  // Never one word cut at a period: take 261223173532 found a companion called "Une".
  assert.equal(about("- Une. Première discussion sur ce chapitre, qui permet de relier les séances. Bien sûr, il y a une suite."), "Une. Première discussion sur ce chapitre, qui permet de relier les séances");
  assert.equal(about("- Préserver la mémoire de l'atelier jusqu'en décembre : les faits, et les questions."), "Préserver la mémoire de l'atelier jusqu'en décembre");
  assert.equal(about("- Relire avec M. Tremblay ce qui fut dit. Puis écrire."), "Relire avec M. Tremblay ce qui fut dit");
  assert.equal(about("- Trial by Ada: a second person speaks, and is answered there."), "Trial by Ada: a second person speaks, and is answered there");
  assert.equal(about("- Comment relier ces saisons ? On cherche."), "Comment relier ces saisons ?");
  assert.equal(about("- Dessins\n- La table et les chaises de chacun.\n- La suite."), "Dessins. La table et les chaises de chacun");
  assert.equal(about("- Dessins"), "Dessins");
  const long = about(`- ${"many words ".repeat(30)}`);
  assert.ok(long.length <= 121 && long.endsWith("…"), long);
  assert.equal(ceremonyAbout(root, "none-of-this"), "");
  assert.equal(ceremonyAbout(root, "../.."), "");
  const circle = (line) => { writeFileSync(join(root, "ceremonies", CEREMONY, "notes.md"), `# Ceremony\n\n${line}\n`); return ceremonyCircle(root, CEREMONY); };
  assert.deepEqual(circle("**Circle:** Seasons (and rain) (<miadi-circle:circle:17:ab>)"), { id: "circle:17:ab", name: "Seasons (and rain)" });
  assert.deepEqual(circle("**Circle:** Seasons (<miadi-circle://circle:17:ab>)"), { id: "circle:17:ab", name: "Seasons" });
  assert.deepEqual(circle("**Circle:** Seasons (`circle:17:ab`)"), { id: "circle:17:ab", name: "Seasons" });
  assert.deepEqual(circle("**Circle:** Seasons"), { name: "Seasons" });
  assert.equal(circle("No circle."), null);
});
