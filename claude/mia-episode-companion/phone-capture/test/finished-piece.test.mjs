// A finished film or piece of music that a reply names plays in its card (jgwill/Miadi#1430). The person's own browser
// asks Miadi which file it is, with their sign-in there, so one person plays it and another keeps a link. The real page
// runs in WebKit at an iPhone's size, a stub stands for Miadi at another address of the same site, and gaia is played by
// a second one. Skipped without Playwright (PHONE_CAPTURE_PLAYWRIGHT, as in circle.test.mjs).
import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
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
const CHROME = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium"].find((path) => path && existsSync(path));

const EPISODE = "2026-12-25-episode-906-pieces-fixture";
const DOOR = "https://media.sanctuaireagentique.com";
const FILM = `${DOOR}/906/a-day`, MUSIC = `${DOOR}/906/a-song`, BROKEN = `${DOOR}/906/broken`, SHARED = `${DOOR}/m/abcdef`;
const digest = { [FILM]: "f".repeat(64), [MUSIC]: "a".repeat(64), [BROKEN]: "b".repeat(64) };

/** Two seconds of silence every browser plays, for the film as for the music. The long one is read in parts. */
const silence = (seconds) => {
  const data = seconds * 8000, wav = Buffer.alloc(44 + data, 128);
  wav.write("RIFF", 0); wav.writeUInt32LE(36 + data, 4); wav.write("WAVEfmt ", 8); wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(8000, 28);
  wav.writeUInt16LE(1, 32); wav.writeUInt16LE(8, 34); wav.write("data", 36); wav.writeUInt32LE(data, 40);
  return wav;
};
const SOUND = silence(2), HOUR = silence(3600);
// A stored file plays from an address of the storage that lives some minutes. Each opening of the door gives another.
const store = { given: 0, ended: 0, held: new Set(), refused: new Set() };
// A long film for one test alone. The door counts what is asked for it, and `refuses` names the request whose address has
// ended. With one count for all of them, a request that a closed page had left behind was the one refused, and the test
// waited for another that no browser had to make (jgwill/miadi-orchestration-kit#374).
const films = [];
function longFilm(refuses = 0) {
  const n = String(films.length + 1), film = { address: `${DOOR}/906/long-${n}`, digest: n.padStart(64, "c"), asked: 0, refuses, opens: Promise.resolve() };
  digest[film.address] = film.digest;
  films.push(film);
  return film;
}
/** The addresses given until now end, as they do during a pause. */
function endAddresses() { store.ended = store.given; for (const one of store.held) one.destroy(); store.held.clear(); }

let gaia = null, miadi = null, url = "", room = "", browser = null, chrome = null, asked = [], thread = [];
const reply = (id, related) => ({ kind: "reply", id, take: null, text: `Reply ${id}.`, at: new Date().toISOString(), audio: null, related });
const card = (label, href) => ({ label, href, kind: href === SHARED ? "link" : "piece" });

before(async () => {
  const listen = async (handle) => {
    const server = createServer(handle);
    await new Promise((done) => server.listen(0, "127.0.0.1", done));
    return [server, `http://localhost:${server.address().port}`];
  };
  // Miadi, as its two doors answer (app/api/chronicle/pieces, app/media/o): by who is signed in, and readable by this page.
  [miadi, room] = await listen((req, res) => {
    const at = new URL(req.url, "http://miadi"), who = /miadi_identity=(\w+)/.exec(req.headers.cookie ?? "")?.[1] ?? "";
    asked.push({ path: at.pathname, address: at.searchParams.get("address"), who });
    if (at.pathname === "/api/chronicle/pieces") {
      const address = at.searchParams.get("address");
      const say = (status, body) => res.writeHead(status, { "content-type": "application/json", ...(req.headers.origin === url ? { "access-control-allow-origin": url, "access-control-allow-credentials": "true" } : {}) }).end(JSON.stringify(body));
      if (!who) return say(401, { error: "sign_in" });
      if (who !== "ada") return say(200, { pieces: [] });
      return say(200, { pieces: [{ address, piece: { kind: address === MUSIC ? "music" : "film", title: "A piece", instruments: [], startsFrom: [], versions: [{ inForce: true, src: `/media/o/${digest[address]}?raw=1` }] } }] });
    }
    if (who !== "ada") return res.writeHead(401).end();
    if (at.pathname.endsWith(digest[BROKEN])) return res.writeHead(404).end();
    const long = films.find((film) => at.pathname.endsWith(film.digest));
    if (long) {
      store.given += 1;
      if (++long.asked === long.refuses) store.refused.add(store.given);
      const location = `/store/${store.given}`;
      return void long.opens.then(() => res.writeHead(302, { location, "cache-control": "no-store" }).end());
    }
    const address = Number(/^\/store\/(\d+)$/.exec(at.pathname)?.[1] ?? 0);
    if (address && (address <= store.ended || store.refused.has(address))) return res.writeHead(403).end();
    const sound = address ? HOUR : SOUND;
    const range = /bytes=(\d+)-(\d*)/.exec(req.headers.range ?? "");
    const from = range ? Number(range[1]) : 0, to = range?.[2] ? Math.min(Number(range[2]), sound.length - 1) : sound.length - 1;
    res.writeHead(range ? 206 : 200, { "content-type": "audio/wav", "accept-ranges": "bytes", "content-length": to - from + 1, ...(range ? { "content-range": `bytes ${from}-${to}/${sound.length}` } : {}) });
    if (!address) return res.end(sound.subarray(from, to + 1));
    // As a slow line: some of it comes, and the rest waits.
    store.held.add(res);
    res.write(sound.subarray(from, Math.min(from + 400_000, to + 1)), () => { if (to < from + 400_000) res.end(); });
  });
  const lib = createRequire(join(HERE, "package.json")).resolve("@miadi/companion-message/package.json").replace("package.json", "dist/");
  [gaia, url] = await listen((req, res) => {
    const at = new URL(req.url, "http://gaia"), say = (body) => res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(body));
    if (at.pathname === "/") return res.writeHead(200, { "content-type": "text/html" }).end(readFileSync(join(HERE, "public/index.html")));
    if (at.pathname.startsWith("/lib/")) try { return res.writeHead(200, { "content-type": "text/javascript" }).end(readFileSync(join(lib, at.pathname.split("/").pop()))); } catch { return res.writeHead(404).end(); }
    if (at.pathname === "/api/links") return say({ success: true, loom: "", room });
    if (at.pathname === "/api/episodes") return say({ success: true, defaultEpisode: EPISODE, episodes: [{ path: EPISODE, number: 906 }], compositions: [] });
    if (at.pathname === "/api/thread") return say({ success: true, episode: EPISODE, presence: { state: "listening" }, items: thread });
    return say({ success: true });
  });
  // WebKit goes back to the first address by itself. Chrome does not, so what happens when one ends is tried there too.
  // Both play through the host's sound server, also a film whose sound is off. One that stood still when the film was
  // pressed left it at its start for as long as it did, without an error, so they are given none.
  const env = { ...process.env, PULSE_SERVER: "unix:/nowhere", PIPEWIRE_REMOTE: "nowhere" };
  if (pw) browser = await pw.webkit.launch({ env });
  if (pw && CHROME) chrome = await pw.chromium.launch({ env, executablePath: CHROME, args: ["--autoplay-policy=no-user-gesture-required", "--mute-audio"] });
});
beforeEach(() => { asked = []; });
after(async () => { await browser?.close(); await chrome?.close(); for (const one of [gaia, miadi]) { one.close(); one.closeAllConnections(); } });

async function phone(who, work, on = browser) {
  const context = await on.newContext({ ...pw.devices["iPhone 13"] });
  try {
    if (who) await context.addCookies([{ name: "miadi_identity", value: who, url: room, sameSite: "Lax", httpOnly: true }]);
    const page = await context.newPage();
    page.setDefaultTimeout(40_000); // a busy host took thirty seconds to open the page and ask for the film
    await page.goto(`${url}/?episode=${EPISODE}&play=0`);
    await page.locator("#thread .entry.mia").first().waitFor();
    await work(page);
  } finally { await context.close(); }
}
const until = async (what, limit = 40_000) => { for (const end = Date.now() + limit; !what(); ) { if (Date.now() > end) throw new Error("it did not happen"); await new Promise((next) => setTimeout(next, 50)); } };
const pieces = () => asked.filter((one) => one.path === "/api/chronicle/pieces");

test("a film and a piece of music play in their cards, one at a time, and a share link stays a link", { skip }, async () => {
  thread = [reply("one", [card("The day", FILM), card("The song", MUSIC), card("For you", SHARED)])];
  await phone("ada", async (page) => {
    const film = page.locator("#thread video"), song = page.locator("#thread audio");
    await film.waitFor();
    await song.waitFor();
    assert.equal(await film.getAttribute("src"), `${room}/media/o/${digest[FILM]}?raw=1#t=2`);
    assert.equal(await film.evaluate((v) => v.controls && v.hasAttribute("playsinline")), true);
    assert.deepEqual(pieces().map(({ address, who }) => [address, who]).sort(), [[FILM, "ada"], [MUSIC, "ada"]], "each is asked once, with the person's sign-in, and a share link is not");
    assert.deepEqual(await page.locator("#thread .related a").evaluateAll((links) => links.map((a) => a.href)), [FILM, MUSIC, SHARED], "each keeps its link");
    const across = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.equal(across, 0);
    await film.evaluate((v) => { v.muted = true; return v.play(); });
    await song.evaluate((a) => { a.muted = true; return a.play(); });
    assert.equal(await film.evaluate((v) => v.paused), true, "the film stops when the song starts");
    if (process.env.SAFE_SHOTS) await page.screenshot({ path: join(process.env.SAFE_SHOTS, "finished-piece.png") });
  });
});

test("a person who may not open it, or whom Miadi does not know, keeps the link", { skip }, async () => {
  thread = [reply("two", [card("The day", FILM)])];
  for (const who of ["cleo", ""]) {
    asked = [];
    await phone(who, async (page) => {
      await until(() => pieces().length === 1);
      await page.waitForTimeout(300);
      assert.equal(await page.locator("#thread video, #thread .related audio").count(), 0, who || "nobody");
      assert.equal(await page.locator("#thread .related a").getAttribute("href"), FILM);
      assert.equal(asked.some((one) => one.path.startsWith("/media/")), false, "no file is asked for");
    });
  }
});

test("a file that does not play gives its place back to the link", { skip }, async () => {
  thread = [reply("three", [card("Broken", BROKEN)])];
  await phone("ada", async (page) => {
    await until(() => asked.some((one) => one.path.endsWith(digest[BROKEN])));
    await page.waitForFunction(() => !document.querySelector("#thread video"));
    assert.equal(await page.locator("#thread .related a").isVisible(), true);
  });
});

// The messages that stand are not drawn again when another comes, and their films with them.
test("a film goes on while a new message comes, and one that was a link plays once Miadi knows the person", { skip }, async () => {
  thread = [reply("eight", [card("The day", FILM)])];
  const comes = (page, id) => { thread = [...thread, reply(id)]; return page.evaluate(() => { dispatchEvent(new Event("online")); }).then(() => page.locator(`[data-key="reply:${id}"]`).waitFor()); };
  await phone("", async (page) => {
    await until(() => pieces().length === 1);
    await page.context().addCookies([{ name: "miadi_identity", value: "ada", url: room, sameSite: "Lax", httpOnly: true }]);
    await comes(page, "nine");
    assert.equal(pieces().length, 1, "Miadi is asked again a minute later, and not for each message");
    await page.evaluate(() => { const now = Date.now; Date.now = () => now() + 61_000; });
    await comes(page, "ten");
    const film = page.locator("#thread video");
    await film.waitFor();
    await film.evaluate((v) => { v.loop = v.muted = true; v.stops = 0; v.addEventListener("pause", () => { v.stops += 1; }); v.play().catch(() => {}); });
    await page.waitForFunction(() => document.querySelector("#thread video").played.length > 0);
    await comes(page, "eleven");
    assert.deepEqual(await film.evaluate((v) => [v.stops, v.paused]), [0, false]);
  });
});

for (const name of ["WebKit", "Chrome"]) {
  const here = { timeout: 180_000, skip: skip || (name === "Chrome" && !CHROME ? "no Chrome here" : false) };
  const on = () => (name === "Chrome" ? chrome : browser);
  // What the film does is waited for, and not the promise of play(): WebKit does not always settle it.
  const press = (film) => film.evaluate((v) => { v.muted = true; v.play().catch(() => {}); });
  const reaches = (page, second) => page.waitForFunction((second) => { const v = document.querySelector("#thread video"); return v && v.readyState > 1 && v.currentTime >= second && v.currentTime < second + 5; }, second);
  // The picture a film shows before it plays is its third second, so where it stands does not say that it plays.
  // When it does not, the film's own state says why.
  const playsFromItsStart = (page) => page.waitForFunction(() => { const v = document.querySelector("#thread video"); return v && v.played.length > 0 && v.played.start(0) < 1 && v.played.end(0) >= 0.2; }).catch(async (error) => {
    const film = await page.evaluate(() => { const v = document.querySelector("#thread video"); return v ? { ready: v.readyState, network: v.networkState, at: v.currentTime, paused: v.paused, seeking: v.seeking, error: v.error?.code ?? null, played: Array.from(v.played, (_, n) => [v.played.start(n), v.played.end(n)]) } : "the card is a link again"; });
    throw new Error(`it does not play from its start: ${JSON.stringify(film)}, asked for ${films.at(-1).asked} times. ${error.message}`);
  });

  test(`${name}: a film whose address ended during a pause goes on at the same second, and is still in its card`, here, async () => {
    const long = longFilm();
    thread = [reply("four", [card("The long day", long.address)])];
    await phone("ada", async (page) => {
      const film = page.locator("#thread video");
      await film.waitFor();
      await press(film);
      await reaches(page, 0.2);
      await film.evaluate((v) => v.pause());
      endAddresses();
      // The person moves on to a part that is not here yet, then plays.
      await film.evaluate((v) => { v.currentTime = 1800; });
      await reaches(page, 1800);
      assert.equal(await film.evaluate((v) => v.paused), true, "a film that was paused stays paused");
      await press(film);
      await reaches(page, 1800.2);
      assert.equal(await page.locator("#thread .related a").getAttribute("href"), long.address);
    }, on());
  });

  test(`${name}: a film whose address ended before it was ever played plays at the first press`, here, async () => {
    const long = longFilm();
    thread = [reply("five", [card("The long day", long.address)])];
    await phone("ada", async (page) => {
      const film = page.locator("#thread video");
      await film.waitFor();
      await page.waitForFunction(() => document.querySelector("#thread video").readyState > 0);
      endAddresses();
      // A first press starts a film at its beginning, which Chrome has to ask for again.
      await press(film);
      await playsFromItsStart(page);
    }, on());
  });

  test(`${name}: a film pressed before anything of it is here plays from its start`, here, async () => {
    const long = longFilm();
    let open;
    long.opens = new Promise((done) => { open = done; });
    thread = [reply("nothing-yet", [card("The long day", long.address)])];
    await phone("ada", async (page) => {
      const film = page.locator("#thread video");
      await film.waitFor();
      await press(film);
      assert.equal(await film.evaluate((v) => v.readyState), 0);
      open();
      await playsFromItsStart(page);
    }, on());
  });

  for (const ended of [false, true]) {
    test(`${name}: a film moved to a place before its first press starts at that place${ended ? ", also when its address had ended" : ""}`, here, async () => {
      const long = longFilm();
      thread = [reply(ended ? "moved-late" : "moved", [card("The long day", long.address)])];
      await phone("ada", async (page) => {
        const film = page.locator("#thread video");
        await film.waitFor();
        await reaches(page, 2); // its picture, where the browser goes by itself
        if (ended) endAddresses();
        await film.evaluate((v) => { v.currentTime = 1200; });
        await reaches(page, 1200);
        assert.equal(await film.evaluate((v) => v.paused), true, "a move is not a press");
        await press(film);
        await reaches(page, 1201);
        assert.ok((await film.evaluate((v) => v.played.start(0))) >= 1199, "nothing of it is heard before that place");
      }, on());
    });
  }

  // Seen once in a whole run at a load of about 40: the film they had paused went on by itself. Here the browser tells the
  // page of the pause only when the address has ended, each time.
  test(`${name}: a film paused just before its address ended stays paused, also when the page is told of the pause late`, here, async () => {
    const long = longFilm();
    thread = [reply("late-pause", [card("The long day", long.address)])];
    await phone("ada", async (page) => {
      const film = page.locator("#thread video");
      await film.waitFor();
      await press(film);
      await reaches(page, 0.2);
      await page.evaluate(() => {
        let kept = false;
        document.addEventListener("pause", (event) => { if (kept) return; kept = true; event.stopPropagation(); }, true);
        document.addEventListener("error", (event) => { if (kept && event.target.error) event.target.dispatchEvent(new Event("pause")); window.ended = kept; }, true);
      });
      await film.evaluate((v) => v.pause());
      if (name === "WebKit") long.refuses = long.asked + 1; // it asks for another address by itself, which has ended too
      endAddresses();
      await film.evaluate((v) => { v.currentTime = 1800; });
      await page.waitForFunction(() => window.ended);
      await reaches(page, 1800);
      assert.equal(await film.evaluate((v) => v.paused), true);
    }, on());
  });

  // The browser asks for the first picture by itself, Chrome in one request and WebKit in two. Its address may have ended by then, and nobody
  // has pressed: the page made the film a link at once (jgwill/miadi-orchestration-kit#374).
  for (const [nth, which] of [[1, "first"], [2, "second"]].slice(0, name === "Chrome" ? 1 : 2)) {
    test(`${name}: a film whose ${which} address had ended while its picture was loading stays in its card, and plays from its start`, here, async () => {
      const long = longFilm(nth);
      thread = [reply("seven", [card("The long day", long.address)])];
      await phone("ada", async (page) => {
        const film = page.locator("#thread video");
        await until(() => long.asked > nth);
        await page.waitForFunction(() => document.querySelector("#thread video")?.readyState > 0);
        await press(film);
        await playsFromItsStart(page);
      }, on());
    });
  }

  test(`${name}: a film that Miadi stops giving in the middle gives its place back to the link`, here, async () => {
    const long = longFilm();
    thread = [reply("six", [card("The long day", long.address)])];
    await phone("ada", async (page) => {
      const film = page.locator("#thread video");
      await film.waitFor();
      await press(film);
      await page.context().clearCookies();
      endAddresses();
      await film.evaluate((v) => { v.currentTime = 1800; });
      await page.waitForFunction(() => !document.querySelector("#thread video"));
      assert.equal(await page.locator("#thread .related a").isVisible(), true);
    }, on());
  });
}
