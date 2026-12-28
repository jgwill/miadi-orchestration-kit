// The six points and their one button on the companion's page, on a real phone browser (../public/index.html,
// jgwill/Miadi#1440). Skipped without Playwright (PHONE_CAPTURE_PLAYWRIGHT, as in scrolled-stop.test.mjs). gaia is
// played by the routes below. AGREEMENT_SHOTS names a folder for the pictures.
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

const HERE = join(import.meta.dirname, "..");
const pw = (() => {
  for (const from of [process.env.PHONE_CAPTURE_PLAYWRIGHT, HERE].filter(Boolean)) {
    try { return createRequire(join(from, "package.json"))("@playwright/test"); } catch { /* next */ }
  }
  return null;
})();
const skip = pw ? false : "no Playwright: set PHONE_CAPTURE_PLAYWRIGHT";
const SHOTS = process.env.AGREEMENT_SHOTS || "";
const EPISODE = "2026-12-25-episode-908-agreement-fixture", RIVER = "302cc0f1-d313-461e-878f-ca67ee592513", PLACE = `${EPISODE}/ceremonies/${RIVER}/companion/2612251335-orpheus`;
const orpheus = { id: "orpheus", name: "Orpheus", whom: "Orpheus", Her: "Orpheus's", her: "Orpheus's", talks: "in the ceremony" };
const long = (n) => `Point ${n}. What I sing, play, say, write or add here becomes part of a creation that we make together, and everyone who takes part may continue it.`;
const TEXT = { id: "shared-creation", version: 2, date: "2026-12-25", sha256: "a".repeat(64), title: { en: "We make this together", fr: "On crée ceci ensemble" }, points: { en: [1, 2, 3, 4, 5, 6].map(long), fr: ["Un.", "Deux.", "Trois.", "Quatre.", "Cinq.", "Six."] }, button: { en: "We make this together", fr: "On crée ceci ensemble" } };

let browser;
before(async () => { if (pw) browser = await pw.webkit.launch(); });
after(() => browser?.close());

/** The page, with what gaia says of the agreement in `gaia`, and what the page sent in `sent`. */
async function open(gaia, { width = 390, device = "iPhone 13", locale = "en-CA", hash = "" } = {}) {
  const context = await browser.newContext({ ...pw.devices[device], ...(width ? { viewport: { width, height: 760 } } : {}), locale });
  await context.addInitScript(() => { window.MediaRecorder = Object.assign(class {}, { isTypeSupported: () => true }); });
  const page = await context.newPage();
  page.setDefaultTimeout(20_000);
  const sent = [];
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    const json = (body, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (url.pathname === "/") return route.fulfill({ contentType: "text/html", body: readFileSync(join(HERE, "public/index.html"), "utf8") });
    if (url.pathname.startsWith("/lib/")) {
      const dir = createRequire(join(HERE, "package.json")).resolve("@miadi/companion-message/package.json").replace("package.json", "");
      return route.fulfill({ contentType: "text/javascript", body: readFileSync(join(dir, "dist", url.pathname.split("/").pop()), "utf8") });
    }
    if (url.pathname === "/api/agreement") {
      if (route.request().method() === "POST") {
        const body = route.request().postDataJSON();
        sent.push(body);
        if (gaia.refuses) return json({ success: false, error: gaia.refuses }, 403);
        const at = "2026-12-26T00:30:00.000Z";
        Object.assign(gaia.you, body.act === "accept" ? { holds: true, accepted: { at, version: 1, current: true }, stopped_at: null } : { holds: false, stopped_at: at });
        return json({ success: true, done: body.act === "accept" ? "accepted" : "stopped" });
      }
      return json(gaia.silent ? { success: true, ceremony: RIVER, silent: true } : { success: true, ceremony: RIVER, shared_creation: (gaia.held ?? ["Ada"]).length > 0 || !!gaia.you?.holds, text: TEXT, ...(gaia.unknown ? { unknown: gaia.unknown } : {}), earlier: gaia.earlier ?? [], people: [...(gaia.held ?? ["Ada"]).map((name) => ({ name, holds: true, accepted: { at: "2026-12-26T00:10:00.000Z", version: 1, current: true }, stopped_at: null })), ...(gaia.you ? [gaia.you] : [])], you: gaia.you, touch: gaia.touch ?? { ok: true } });
    }
    if (url.pathname === "/api/episodes") return json({ success: true, defaultEpisode: "", episodes: [{ path: EPISODE, number: 908, title: "Agreement fixture" }], compositions: [], yours: [PLACE] });
    if (url.pathname === "/api/thread") return json({ success: true, episode: PLACE, presence: { state: "listening" }, several: true, items: [1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ kind: "take", take: `26122514010${n}`, at: `2026-12-25T19:0${n}:00.000Z`, text: `Words number ${n}. `.repeat(12), by: { name: "Ada" } })) });
    if (url.pathname === "/api/conversations") return json({ success: true, companions: [orpheus], conversations: [{ path: PLACE, ceremony: RIVER, circle: { id: "circle:1", name: "The river circle" }, companion: orpheus, people: ["Ada", "Grace"], presence: { state: "listening" } }] });
    if (url.pathname.endsWith("/glance")) return json({ error: "Sign in" }, 401);
    if (url.pathname === "/api/links") return json({ success: true, room: "https://miadi.example" });
    return json({ success: true, items: [], replies: [], rulings: [] });
  });
  await page.goto(`http://phone.test/?episode=${encodeURIComponent(PLACE)}${hash}`);
  await page.locator("#thread > *").first().waitFor();
  return { page, sent, card: page.locator("#agreement"), shot: async (name) => { if (SHOTS) await page.screenshot({ path: join(SHOTS, `page-${name}.png`) }); }, close: () => context.close() };
}
const nobodyYet = () => ({ you: { name: "Grace", seat: true, holds: false, accepted: null, stopped_at: null } });
const button = (p, name) => p.card.getByRole("button", { name, exact: true });
/** The one closed line, whose touch opens the card. */
const line = (p, words = "We make this together · Ada accepted") => p.card.getByRole("button", { name: words, exact: true, expanded: false });
/** What the menu says of it, in "Where this conversation is held". */
const inMenu = async (p) => { await p.page.locator("#whereOpen").click(); return p.page.locator("#where > div").filter({ has: p.page.getByRole("heading", { name: /We make this together|On crée ceci ensemble/ }) }); };

// Together, in one browser: each has a page of its own.
describe("the agreement on the page", { concurrency: 4 }, () => {
test("a person reads the six points, then touches the one button, once", { skip }, async () => {
  const p = await open(nobodyYet());
  try {
    await line(p).waitFor();
    const { height } = await p.card.boundingBox();
    assert.ok(height >= 44 && height < 56, `one row, ${height} px`);
    assert.equal(await button(p, "We make this together").count(), 0, "the button is not there before the words are");
    await p.shot("1-met-390");
    await line(p).click();
    assert.equal(await p.card.locator("li").count(), 6);
    assert.equal(await p.card.getByRole("button", { name: "Close: We make this together", expanded: true }).evaluate((node) => node === document.activeElement), true);
    await button(p, "We make this together").scrollIntoViewIfNeeded();
    await p.shot("2-read-390");
    await button(p, "Lire en français").click();
    assert.equal(await p.card.locator("li").first().textContent(), "Un.");
    assert.equal(await p.card.getAttribute("lang"), "fr");
    await p.shot("3-french-390");
    await button(p, "On crée ceci ensemble").click();
    await p.card.getByText("Vous avez accepté").waitFor();
    assert.deepEqual(p.sent, [{ act: "accept", ceremony: RIVER, version: 2, sha256: TEXT.sha256, lang: "fr" }]);
    await p.shot("4-accepted-390");
    await button(p, "Fermer").click();
    assert.equal(await p.card.isHidden(), true, "it leaves the words");
  } finally { await p.close(); }
});

test("once accepted it is found where the conversation says where it is held, with the way to stop", { skip }, async () => {
  const gaia = { you: { name: "Grace", seat: true, holds: true, accepted: { at: "2026-12-26T00:10:00.000Z", version: 1, current: true }, stopped_at: null } };
  const p = await open(gaia);
  try {
    assert.equal(await p.card.isHidden(), true);
    await p.page.locator("#whereOpen").click();
    await p.page.locator("#where").getByText("You accepted").waitFor();
    await p.shot("5-where-390");
    await p.page.locator("#where").getByRole("button", { name: "Read the six points" }).click();
    await p.card.waitFor();
    await button(p, "How to stop").click();
    assert.equal(p.sent.length, 0, "it says first what stopping does");
    await p.card.getByText("What we already made stays shared.").waitFor();
    await button(p, "Stop for what comes after").scrollIntoViewIfNeeded();
    await p.shot("6-stop-390");
    await button(p, "Stop for what comes after").click();
    await p.card.getByText("You stopped").waitFor();
    assert.deepEqual(p.sent.map((one) => one.act), ["stop"]);
  } finally { await p.close(); }
});

test("a new version waits, and the words accepted before are one touch away", { skip }, async () => {
  const older = { ...TEXT, date: "2026-12-20", version: 1, sha256: "b".repeat(64), points: { en: ["The older words."], fr: ["Les anciens mots."] } };
  const p = await open({ earlier: [older], you: { name: "Grace", seat: true, holds: true, accepted: { at: "2026-12-20T00:10:00.000Z", version: 1, sha256: older.sha256, current: false }, stopped_at: null } });
  try {
    await line(p, "We make this together · a new version to read").click();
    await p.card.getByText("A new version of the text waits for you.").waitFor();
    await p.card.getByText("It takes the place of version 1.").first().waitFor();
    await button(p, "Read version 1, which you accepted").click();
    assert.deepEqual(await p.card.locator("li").allTextContents(), ["The older words."]);
    assert.equal(await button(p, "We make this together").count(), 0, "nobody accepts the new words while they read the old ones");
    await button(p, "Back to the new version").scrollIntoViewIfNeeded();
    await p.shot("10-older-390");
    await button(p, "Back to the new version").click();
    assert.equal(await p.card.locator("li").count(), 6);
    assert.equal(await button(p, "We make this together").count(), 1);
  } finally { await p.close(); }
});

test("a device that cannot say who they are is told where to touch, and a refusal is said on the card", { skip }, async () => {
  const why = "Agents work on this kind of computer, so it cannot say that it is you. Touch it on your phone or your tablet.";
  const p = await open({ ...nobodyYet(), touch: { ok: false, code: "device", why } });
  try {
    await line(p).click();
    await p.card.getByText(why).waitFor();
    assert.equal(await button(p, "We make this together").count(), 0);
    await p.shot("7-elsewhere-390");
    await button(p, "Lire en français").click();
    await p.card.getByText("Des agents travaillent sur ce genre d'ordinateur").waitFor();
  } finally { await p.close(); }
  const q = await open({ ...nobodyYet(), refuses: "Miadi did not answer, so nothing was kept. Touch it again in a moment." });
  try {
    await line(q).click();
    await button(q, "We make this together").click();
    await q.card.getByRole("alert").waitFor();
    assert.equal(await button(q, "We make this together").isEnabled(), true);
    await q.shot("8-refused-390");
  } finally { await q.close(); }
});

test("where nobody holds it nothing stands among the words, and the menu keeps the way to accept", { skip }, async () => {
  const p = await open({ ...nobodyYet(), held: [] });
  try {
    await p.page.waitForTimeout(300);
    assert.equal(await p.card.isHidden(), true);
    await p.shot("11-nobody-390");
    const said = await inMenu(p);
    await said.getByText("You have not accepted it yet.").waitFor();
    await p.shot("12-nobody-menu-390");
    await said.getByRole("button", { name: "Read the six points" }).click();
    assert.equal(await p.card.locator("li").count(), 6);
    await button(p, "Close").click();
    assert.equal(await p.card.isHidden(), true, "closed, it leaves the words again");
    await (await inMenu(p)).getByRole("button", { name: "Read the six points" }).click();
    await button(p, "We make this together").click();
    await p.card.getByText("You accepted").waitFor();
  } finally { await p.close(); }
});

test("the line opens and closes where it stands, and an address that ends in #agreement opens it", { skip }, async () => {
  const p = await open({ ...nobodyYet(), held: ["Ada", "Dov", "Eve", "Ori"] });
  try {
    const words = "We make this together · Ada and 3 others accepted";
    await line(p, words).focus();
    await p.page.keyboard.press("Enter");
    await button(p, "We make this together").waitFor();
    await p.card.getByText("Accepted by Ada, Dov, Eve, Ori.").waitFor();
    await button(p, "Close").click();
    assert.equal(await line(p, words).evaluate((node) => node === document.activeElement), true, "the focus is on the line again");
    assert.equal(await p.card.locator("li").count(), 0);
  } finally { await p.close(); }
  const q = await open({ ...nobodyYet(), held: [] }, { hash: "#agreement" });
  try { await button(q, "We make this together").waitFor(); } finally { await q.close(); }
});

test("somebody Miadi cannot tell reads why in the menu, in their language, and nothing among the words", { skip }, async () => {
  for (const [code, lang, said, words] of [["unknown", "en", "Miadi does not know the login of this device.", /^Miadi does not know the login of this device\.$/], ["unknown", "fr", "In English.", /^Miadi ne connaît pas le compte de cet appareil/], ["guest", "en", "This host does not ask.", /^This host does not ask\.$/]]) {
    const p = await open({ you: null, unknown: { code, why: said } }, { width: 320, locale: `${lang}-CA` });
    try {
      const said = await inMenu(p);
      await said.waitFor();
      assert.equal(await p.card.isHidden(), true);
      assert.match((await said.locator("p").innerText()).trim(), words);
      assert.equal(await said.getByRole("button").count(), 0);
      assert.equal(await said.evaluate((node) => node.lang), lang);
      assert.equal(await said.evaluate((node) => node.scrollWidth > node.clientWidth), false);
      await p.shot(`10-${code}-${lang}`);
    } finally { await p.close(); }
  }
});

test("nothing shows to somebody without a seat, nor when Miadi is away, and nothing widens the page", { skip }, async () => {
  for (const gaia of [{ you: null }, { you: { name: "Grace", seat: false, holds: false, accepted: null, stopped_at: null } }, { silent: true }]) {
    const p = await open(gaia);
    try { await p.page.waitForTimeout(300); assert.equal(await p.card.isHidden(), true); } finally { await p.close(); }
  }
  for (const [width, device] of [[320, "iPhone 13"], [820, "iPad Mini"]]) {
    const p = await open(nobodyYet(), { width, device });
    try {
      const shut = await p.card.boundingBox();
      assert.ok(shut.height >= 44 && shut.height < 56, `one row, ${shut.height} px`);
      await line(p).click();
      const { wide, small } = await p.page.evaluate(() => ({ wide: [...document.querySelectorAll("#agreement, #agreement *")].some((node) => node.getBoundingClientRect().right > document.getElementById("words").getBoundingClientRect().right + 0.5), small: [...document.querySelectorAll("#agreement button")].filter((node) => node.getBoundingClientRect().height < 44).length }));
      assert.deepEqual([wide, small], [false, 0], String(width));
      await p.shot(`9-read-${width}`);
    } finally { await p.close(); }
  }
});
});
