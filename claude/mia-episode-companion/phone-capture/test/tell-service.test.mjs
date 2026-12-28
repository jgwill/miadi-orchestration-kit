// The service tells a person by mail that something is there for them, when they chose it and are not on the page
// (../tell.mjs, jgwill/miadi-orchestration-kit#337). Miadi, the network and the mail are played by this file: nothing
// leaves it. Every name, login and word is invented.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CaptureService, ConcatSegmentJoiner, FileImportDriver, resolveConfig } from "@miadi/capture-service";
import { createApp } from "../server.mjs";
import { personAt } from "../touch.mjs";

const stateDir = mkdtempSync(join(tmpdir(), "tell-state-"));
Object.assign(process.env, { MIADI_MIA_COMPANION_STATE_DIR: stateDir, MIADI_MIA_COMPANION_PERSON_NAME: "Ada", MIADI_MIA_COMPANION_PERSON_LOGIN: "ada@tail.example" });
const bases = [stateDir];
after(() => bases.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

const EPISODE = "2026-01-02-episode-907-tell-fixture", PLACE = `${EPISODE}/ceremonies/302cc0f1-d313-461e-878f-ca67ee592513/companion/2601020900-orpheus`;
const PAGE = "https://page.example:8443", ADA = "ada@tail.example", GRACE = "Grace-Made-Up@github", MARY = "mary@tail.example";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 19_2 like Mac OS X) AppleWebKit/605.1.15 Version/19.2 Mobile/15E148 Safari/604.1";
const phone = (login, more = {}) => ({ "tailscale-user-login": login, "x-forwarded-for": "100.64.0.9", "x-forwarded-host": "page.example:8443", "user-agent": IPHONE, origin: PAGE, ...more });
const PEOPLE = { [ADA]: { id: "node:ada", name: "Ada" }, [GRACE.toLowerCase()]: { id: "node:grace", name: "Grace" }, [MARY]: { id: "node:mary", name: "Mary" } };
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

async function trial({ tellTo = "everybody", ownPerson = "", unknown = [], since = "", os = "iOS", tellAfterMs = 150, mail = () => true } = {}) {
  const base = mkdtempSync(join(tmpdir(), "tell-"));
  bases.push(base);
  const chronicleRoot = join(base, "chronicle"), repliesDir = join(base, "replies");
  mkdirSync(join(chronicleRoot, PLACE), { recursive: true });
  writeFileSync(join(chronicleRoot, EPISODE, "episode.yaml"), "episode: 907\n");
  const people = (grace) => writeFileSync(join(chronicleRoot, PLACE, "conversation.json"), JSON.stringify({ schema: "miadi.companion-conversation.v1", id: "2601020900-orpheus", companion: "orpheus", people: [{ name: "Ada" }, ...grace], at: "2026-01-02T09:00:00.000Z", host: "gaia" }));
  people([{ name: "Grace", login: GRACE, ...(since ? { since } : {}) }]);
  const mails = [], logs = [];
  const config = resolveConfig({}, { port: 8799, host: "127.0.0.1", takesDir: join(base, "takes"), driver: "file-import", publicBaseUrl: `${PAGE}/`, chronicleRoot, mwApiUrl: "http://wheel.invalid", language: "en" });
  const service = new CaptureService({ config, driver: new FileImportDriver(), joiner: new ConcatSegmentJoiner(), transcriber: { name: "stub", transcribe: async () => ({}) }, registryClient: { register: async () => ({ ok: true }) } });
  const app = createApp({
    service, chronicleRoot, repliesDir, uploadsDir: join(base, "uploads"), listenerDir: stateDir, recoverEveryMs: 0, partStaleMs: 0, defaultEpisode: EPISODE, transcriptRetryMs: [1],
    askAccess: async (login) => ({ person: unknown.includes(login) ? null : PEOPLE[login.toLowerCase()] ?? null, administrator: false, companions: [], episodes: {}, seat_from: "" }),
    touchOf: (req) => personAt(req, { carrier: async () => "tailscale", device: async () => ({ login: req.headers["tailscale-user-login"], os, device: "a-phone", tagged: false }) }),
    log: (line) => logs.push(line),
    tellTo, ownPerson, tellAfterMs, tellEveryMs: 40, hasAddress: async (person) => person !== "node:mary",
    sendMail: async (one) => { mails.push(one); return mail(mails.length); },
  });
  const server = createServer(app);
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const at = `http://127.0.0.1:${server.address().port}`;
  const send = async (path, init) => {
    const response = await fetch(at + path, { redirect: "manual", ...init }), text = await response.text();
    let body = text;
    try { body = JSON.parse(text); } catch {}
    return { status: response.status, body, location: response.headers.get("location") };
  };
  const post = (path, body, headers = {}) => send(path, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
  return {
    mails, logs, people,
    lines: () => { const dir = join(repliesDir, "tell"); return readdirSync(dir).flatMap((name) => readFileSync(join(dir, name), "utf8").trim().split("\n").map((line) => JSON.parse(line))); },
    choose: (login, on, more) => post("/api/tell", { episode: PLACE, on }, phone(login, more)),
    read: async (login, here = false) => send(`/api/thread?episode=${encodeURIComponent(PLACE)}${here ? "&here=1" : ""}`, { headers: phone(login) }),
    says: async (text, more = {}) => (await post("/api/replies", { episode: PLACE, text, ...more })).body.id,
    pins: (login, message) => post("/api/pins", { episode: PLACE, message, pinned: true }, phone(login)),
    open: (link, login) => send(new URL(link).pathname, { headers: login ? phone(login) : { "x-forwarded-host": "page.example:8443" } }),
    close: () => new Promise((done) => { server.closeAllConnections(); server.close(done); }),
  };
}
const linkOf = (mail) => /https:\/\/\S+/.exec(mail.text)[0];
const until = async (done, ms = 8000) => { for (const end = Date.now() + ms; Date.now() < end; await wait(25)) if (done()) return true; return false; };

test("a person who chose it and went away gets one mail, with a link to the message and none of its words", async () => {
  const page = await trial();
  try {
    assert.deepEqual((await page.read(GRACE)).body.tell, { on: false }, "off until they choose it");
    await page.says("Said before they chose it.");
    assert.deepEqual((await page.choose(GRACE, true)).body, { success: true, on: true });
    assert.deepEqual((await page.read(GRACE)).body.tell, { on: true });
    assert.deepEqual((await page.read(ADA)).body.tell, { on: false }, "each person chooses for themselves");
    await wait(400);
    assert.equal(page.mails.length, 0, "what was there before is not told");
    const id = await page.says("The walnut song is finished.");
    assert.ok(await until(() => page.mails.length === 1), "a mail was asked for");
    const [mail] = page.mails;
    assert.deepEqual([mail.person, mail.subject], ["node:grace", "Something is there for you, from Orpheus"]);
    assert.doesNotMatch(JSON.stringify(mail), /walnut|finished/, "never what was said");
    assert.match(linkOf(mail), /^https:\/\/page\.example:8443\/t\/[0-9a-f-]{36}$/);
    await page.says("And another.");
    await wait(500);
    assert.equal(page.mails.length, 1, "one mail stands until they come back");
    const opened = await page.open(linkOf(mail), GRACE);
    assert.deepEqual([opened.status, opened.location], [302, `/?${new URLSearchParams({ episode: PLACE, message: `reply:${id}` })}`]);
    for (const login of [MARY, ""]) assert.equal((await page.open(linkOf(mail), login)).location, "/", "a link opens nothing to somebody else, and names nothing");
    await page.read(GRACE, true);
    assert.ok(await until(() => page.lines().at(-1).kind === "seen"), "they came back");
    await page.says("A third.");
    assert.ok(await until(() => page.mails.length === 2), "and the next one is told again");
    assert.doesNotMatch(page.logs.join("\n"), /@|Grace|walnut/i, "the log names nobody");
  } finally { await page.close(); }
});

test("nobody on the page is told, and a choice that is stopped sends nothing", async () => {
  const page = await trial({ tellAfterMs: 500 });
  try {
    await page.choose(GRACE, true);
    await page.says("They are looking.");
    await page.read(GRACE, true);
    await wait(900);
    assert.equal(page.mails.length, 0);
    await page.choose(GRACE, false);
    assert.deepEqual((await page.read(GRACE)).body.tell, { on: false });
    await page.says("They stopped it.");
    await wait(900);
    assert.equal(page.mails.length, 0);
    assert.deepEqual(page.lines().filter((one) => one.kind !== "seen").map((one) => one.kind), ["on", "off"]);
  } finally { await page.close(); }
});

test("what somebody else pins is told, what they pinned is not, and a pin from before their hour stays unsaid", async () => {
  const page = await trial({ since: new Date(Date.now() + 700).toISOString(), tellAfterMs: 450 });
  try {
    const before = await page.says("Between the two of them.");
    await wait(800);
    assert.equal((await page.choose(GRACE, true)).status, 200);
    assert.equal((await page.pins(ADA, `reply:${before}`)).status, 200);
    await wait(800);
    assert.equal(page.mails.length, 0, "a pin from before their hour is not told");
    const after = await page.says("For both.");
    await page.read(GRACE, true);
    await wait(300);
    await page.pins(GRACE, `reply:${after}`);
    await wait(800);
    assert.equal(page.mails.length, 0, "their own pin is not news to them");
    const theirs = await page.says("For both again.");
    await page.read(GRACE, true);
    await wait(100);
    await page.pins(ADA, `reply:${theirs}`);
    assert.ok(await until(() => page.mails.length === 1));
    assert.equal(page.mails[0].subject, "Something is there for you, from Ada");
    page.people([]);
    await page.read(GRACE, true);
    await page.says("They are no longer named here.");
    await wait(800);
    assert.equal(page.mails.length, 1, "a conversation closed to them holds nothing for them");
  } finally { await page.close(); }
});

test("only their own touch on this page chooses it, where this host offers it", async () => {
  const page = await trial(), linux = await trial({ os: "linux" }), own = await trial({ tellTo: "" }), none = await trial({ tellTo: "0" });
  try {
    for (const more of [{ origin: "https://elsewhere.example" }, { origin: "" }]) assert.equal((await page.choose(GRACE, true, more)).status, 403);
    assert.equal((await page.choose("", true)).status, 403, "the network named nobody");
    assert.equal((await linux.choose(GRACE, true)).status, 403, "a computer agents work on");
    const mary = await page.choose(MARY, true);
    assert.equal(mary.status, 403, "they do not read here");
    page.people([{ name: "Mary", login: MARY }]);
    const nowhere = await page.choose(MARY, true);
    assert.deepEqual([nowhere.status, nowhere.body.error], [409, "Miadi holds no mail address for you. Ask Ada to add it."]);
    assert.equal((await own.read(GRACE)).body.tell, undefined, "it is offered to this page's own person first");
    assert.equal((await own.choose(GRACE, true)).status, 403);
    assert.deepEqual((await own.read(ADA)).body.tell, { on: false });
    assert.equal((await own.choose(ADA, true)).status, 200);
    assert.equal((await none.read(ADA)).body.tell, undefined);
  } finally { await Promise.all([page, linux, own, none].map((one) => one.close())); }
});

test("the host's person may have a login here that Miadi does not hold, and the host then says who they are", async () => {
  const said = await trial({ tellTo: "", unknown: [ADA], ownPerson: "node:ada-in-miadi" }), unsaid = await trial({ unknown: [ADA, GRACE], ownPerson: "" });
  try {
    assert.equal((await said.choose(ADA, true)).status, 200);
    await said.says("Something for Ada.");
    assert.ok(await until(() => said.mails.length === 1));
    assert.equal(said.mails[0].person, "node:ada-in-miadi");
    assert.deepEqual((await unsaid.choose(ADA, true)).body.error, "Miadi does not know you by the login you have here, so it has no address for you.");
    assert.match((await unsaid.choose(GRACE, true)).body.error, /has no address for you\. Ask Ada to add it\.$/);
  } finally { await Promise.all([said.close(), unsaid.close()]); }
});

test("a mail that did not leave is not counted as told, and is not asked for again at once", async () => {
  const page = await trial({ mail: () => false });
  try {
    await page.choose(GRACE, true);
    await page.says("Something.");
    assert.ok(await until(() => page.mails.length === 1));
    await wait(400);
    assert.equal(page.mails.length, 1);
    assert.deepEqual(page.lines().map((one) => one.kind), ["on"]);
    assert.match(page.logs.join("\n"), /did not leave \(1 of 6\)/);
  } finally { await page.close(); }
});
