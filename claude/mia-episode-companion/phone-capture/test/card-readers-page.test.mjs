// Under a card with a file, its person reads who does not have it, and gives it or keeps it with a touch
// (../public/index.html, jgwill/Miadi#1440). On a real phone browser, skipped without Playwright
// (PHONE_CAPTURE_PLAYWRIGHT, as in scrolled-stop.test.mjs). gaia is played by the routes below. AGREEMENT_SHOTS names a
// folder for the pictures.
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
const EPISODE = "2026-12-25-episode-908-cards-fixture", PLACE = `${EPISODE}/ceremonies/302cc0f1-d313-461e-878f-ca67ee592513/companion/2612251335-orpheus`;
const orpheus = { id: "orpheus", name: "Orpheus", whom: "Orpheus", Her: "Orpheus's", her: "Orpheus's", talks: "in the ceremony" };
const REPLY = "11111111-1111-4111-8111-111111111111", file = (n) => `api/replies/${REPLY}/files/${n}`;

let browser;
before(async () => { if (pw) browser = await pw.webkit.launch(); });
after(() => browser?.close());

async function open(gaia, { width = 390, device = "iPhone 13", userAgent } = {}) {
  const context = await browser.newContext({ ...pw.devices[device], viewport: { width, height: 760 }, locale: "en-CA", ...(userAgent ? { userAgent } : {}) });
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
    if (url.pathname.endsWith("/sharing")) {
      const body = route.request().postDataJSON(), n = Number(url.pathname.match(/files\/(\d)/)[1]);
      sent.push([n, body]);
      if (gaia.refuses) return json({ success: false, error: gaia.refuses }, 403);
      const reader = gaia.cards[n].readers.find((one) => one.to === body.to);
      Object.assign(reader, { has: body.say !== "keep", kept: body.say === "keep", piece: false });
      return json({ success: true });
    }
    if (url.pathname === "/api/episodes") return json({ success: true, defaultEpisode: "", episodes: [{ path: EPISODE, number: 908, title: "Cards fixture" }], compositions: [], yours: [PLACE] });
    if (url.pathname === "/api/thread") return json({ success: true, episode: PLACE, presence: { state: "listening" }, several: true, items: [{ kind: "reply", id: REPLY, at: "2026-12-25T19:05:00.000Z", text: "Here is the song, with its score.", audio: null, related: gaia.cards }] });
    if (url.pathname === "/api/conversations") return json({ success: true, companions: [orpheus], conversations: [{ path: PLACE, companion: orpheus, people: ["Ada", "Grace"], presence: { state: "listening" } }] });
    return json({ success: true, items: [], replies: [], rulings: [] });
  });
  await page.goto(`http://phone.test/?episode=${encodeURIComponent(PLACE)}`);
  await page.locator("#thread > *").first().waitFor();
  const row = (name) => page.getByRole("group", { name });
  return { page, sent, row, shot: async (name) => { if (SHOTS) await page.screenshot({ path: join(SHOTS, `cards-${name}.png`) }); }, close: () => context.close() };
}
const cards = () => [
  { label: "The score", kind: "file", href: "https://miadi.example/a", open: file(0), readers: [{ to: "g", name: "Grace", has: false, kept: false, piece: true }] },
  { label: "The song", kind: "sound", href: "https://miadi.example/b", open: file(1), readers: [{ to: "g", name: "Grace", has: false, kept: false, piece: false }] },
];

describe("who has the file of a card", { skip, concurrency: 3 }, () => {
  test("its person gives a file, every written file of its piece, or keeps it", { skip }, async () => {
    const p = await open({ cards: cards() });
    try {
      const score = p.row("Grace, The score"), song = p.row("Grace, The song");
      await score.getByText("Grace does not have this one.").waitFor();
      assert.deepEqual([await score.getByRole("button").allTextContents(), await song.getByRole("button").allTextContents()], [["Give it to Grace", "Give Grace every written file of this piece", "Do not give it"], ["Give it to Grace", "Do not give it"]]);
      assert.equal(await score.getByText("What you give opens for that person only, on this page. You can change your answer.").count(), 1);
      await p.shot("1-asks-390");
      await score.getByRole("button", { name: "Give Grace every written file of this piece" }).click();
      await score.getByText("Grace has this one.").waitFor();
      await song.getByRole("button", { name: "Do not give it" }).click();
      await song.getByText("You keep this one from Grace.").waitFor();
      assert.deepEqual(p.sent, [[0, { to: "g", say: "piece" }], [1, { to: "g", say: "keep" }]]);
      assert.deepEqual([await score.getByRole("button").allTextContents(), await song.getByRole("button").allTextContents()], [["Stop giving it"], ["Give it to Grace"]], "each can be changed again");
      await p.shot("2-answered-390");
    } finally { await p.close(); }
  });

  test("a refusal is said under the card, and nothing widens the page", { skip }, async () => {
    const p = await open({ cards: cards(), refuses: "This device is not signed in as you. Touch it on your phone or your tablet. Nothing changed." }, { width: 320 });
    try {
      const score = p.row("Grace, The score");
      await score.getByRole("button", { name: "Give it to Grace" }).click();
      await score.getByText("This device is not signed in as you.").waitFor();
      assert.ok(await score.getByRole("button", { name: "Give it to Grace" }).isEnabled());
      await score.getByRole("button", { name: "Give it to Grace" }).click();
      await score.getByRole("button", { name: "Give it to Grace", disabled: false }).waitFor(); // refused the same way twice, it can still be touched
      assert.equal(p.sent.length, 2);
      assert.ok(await p.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      const heights = await p.page.locator(".reach button").evaluateAll((all) => all.map((one) => one.getBoundingClientRect().height));
      assert.ok(heights.length === 5 && heights.every((height) => height >= 44), String(heights));
      await p.shot("3-refused-320");
    } finally { await p.close(); }
  });

  test("a computer agents work on says where to answer, and a guest is shown nothing of it", { skip }, async () => {
    const [linux, guest] = await Promise.all([
      open({ cards: cards() }, { width: 900, userAgent: "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/605.1.15 Version/19.2 Safari/605.1.15" }),
      open({ cards: [{ label: "The score", kind: "file", href: "https://miadi.example/a", open: "api/replies/x/files/0123456789ab" }] }),
    ]);
    try {
      await linux.row("Grace, The score").getByText("Answer on your phone or your tablet.").waitFor();
      assert.equal(await linux.page.locator(".reach button").count(), 0);
      await linux.shot("4-linux-900");
      await guest.page.getByText("The score").waitFor();
      assert.equal(await guest.page.locator(".reach").count(), 0);
    } finally { await Promise.all([linux.close(), guest.close()]); }
  });
});
