// A person accepts the text of a ceremony by their own touch, and nobody and nothing accepts for them
// (../shared-creation.mjs, ../touch.mjs, jgwill/Miadi#1440). Miadi and the network are tables of this file. Every
// name, login and word is invented.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CaptureService, ConcatSegmentJoiner, FileImportDriver, resolveConfig } from "@miadi/capture-service";
import { createApp } from "../server.mjs";
import { miadiAgreement, wayBack } from "../shared-creation.mjs";
import { carrierOf, peerSocket, personAt, sentFrom } from "../touch.mjs";

const stateDir = mkdtempSync(join(tmpdir(), "agreement-state-"));
Object.assign(process.env, { MIADI_MIA_COMPANION_STATE_DIR: stateDir, MIADI_MIA_COMPANION_PERSON_NAME: "Ada", MIADI_MIA_COMPANION_PERSON_LOGIN: "ada@tail.example" });
const bases = [stateDir];
after(() => bases.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

const EPISODE = "2026-12-25-episode-908-agreement-fixture";
const RIVER = "302cc0f1-d313-461e-878f-ca67ee592513";
const PLACE = `${EPISODE}/ceremonies/${RIVER}/companion/2612251335-orpheus`;
const SITE = "https://miadi.example", PAGE = "https://gaia.example:8443";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 19_2 like Mac OS X) AppleWebKit/605.1.15 Version/19.2 Mobile/15E148 Safari/604.1";
const phone = (login, more = {}) => ({ "tailscale-user-login": login, "x-forwarded-for": "100.64.0.9", "x-forwarded-host": "gaia.example:8443", "user-agent": IPHONE, origin: PAGE, ...more });
const ADA = "ada@tail.example", GRACE = "Grace-Made-Up@github", MARY = "mary@tail.example", NOBODY = "nobody@tail.example";
const TEXT = { id: "shared-creation", version: 3, sha256: "a".repeat(64), title: { en: "We make this together", fr: "Ensemble" }, points: { en: ["One."], fr: ["Un."] }, button: { en: "We make this together", fr: "Ensemble" } };
const PEOPLE = { [ADA]: { id: "node:human:1:ada", name: "Ada" }, [GRACE.toLowerCase()]: { id: "node:human:2:grace", name: "Grace" }, [MARY]: { id: "node:human:3:mary", name: "Mary" } };

/** One page on one chronicle. Miadi's answer is read back from the lines this page keeps, as Miadi reads them. */
async function trial({ carrier = async () => "tailscale", device = { os: "iOS", device: "a-phone", tagged: false }, guestsOnly = false, ownPerson = "", away = () => false } = {}) {
  const base = mkdtempSync(join(tmpdir(), "agreement-"));
  bases.push(base);
  const chronicleRoot = join(base, "chronicle"), agreementsDir = join(base, "identity"), file = join(agreementsDir, "agreements.jsonl");
  mkdirSync(join(chronicleRoot, PLACE), { recursive: true });
  mkdirSync(agreementsDir);
  writeFileSync(join(chronicleRoot, EPISODE, "episode.yaml"), "episode: 908\n");
  writeFileSync(join(chronicleRoot, EPISODE, "ceremonies", RIVER, "notes.md"), "**Participants:** Ada, Grace\n");
  writeFileSync(join(chronicleRoot, PLACE, "conversation.json"), JSON.stringify({ schema: "miadi.companion-conversation.v1", id: "2612251335-orpheus", companion: "orpheus", people: [{ name: "Ada" }, { name: "Grace", login: GRACE }], at: "2026-12-24T10:00:00.000Z", host: "gaia" }));
  const earlier = [];
  const lines = () => (existsSync(file) ? readFileSync(file, "utf8").trim().split("\n").map((line) => JSON.parse(line)) : []);
  const answer = () => {
    const of = (id, name, seat) => {
      const acts = lines().filter((one) => one.person.id === id), last = acts.at(-1), accepted = acts.filter((one) => one.act === "accept").at(-1);
      return { person: id, name, seat, holds: last?.act === "accept", accepted: accepted ? { at: accepted.at, version: accepted.text.version, sha256: accepted.text.sha256, current: accepted.text.sha256 === TEXT.sha256 } : null, stopped_at: last?.act === "stop" ? last.at : null, before: [] };
    };
    const people = [of("node:human:1:ada", "Ada", true), of("node:human:2:grace", "Grace", true)];
    return { ceremony: RIVER, shared_creation: people.some((one) => one.holds), text: TEXT, earlier_texts: earlier, people };
  };
  const config = resolveConfig({}, { port: 8799, host: "127.0.0.1", takesDir: join(base, "takes"), driver: "file-import", publicBaseUrl: `${PAGE}/`, chronicleRoot, mwApiUrl: "http://wheel.invalid", language: "en" });
  const service = new CaptureService({ config, driver: new FileImportDriver(), joiner: new ConcatSegmentJoiner(), transcriber: { name: "stub", transcribe: async () => ({}) }, registryClient: { register: async () => ({ ok: true }) } });
  const app = createApp({
    service, chronicleRoot, repliesDir: join(base, "replies"), uploadsDir: join(base, "uploads"), listenerDir: stateDir, recoverEveryMs: 0, partStaleMs: 0, defaultEpisode: EPISODE, transcriptRetryMs: [1], links: { room: SITE },
    askAccess: async (login) => (away("access") ? null : { person: PEOPLE[login.toLowerCase()] ?? null, administrator: false, companions: [], episodes: {}, seat_from: "2026-12-01T00:00:00.000Z" }),
    askAgreement: async (ceremony) => (away("agreement") || ceremony !== RIVER ? null : answer()), agreementsDir, ownPerson,
    touchOf: (req) => personAt(req, { carrier, device: async () => (device ? { login: req.headers["tailscale-user-login"], ...device } : null) }),
  });
  const server = createServer((req, res) => app(req, res, { guestsOnly }));
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const at = `http://127.0.0.1:${server.address().port}`;
  const send = async (path, init) => {
    const response = await fetch(at + path, { redirect: "manual", ...init });
    const text = await response.text();
    let body = null;
    try { body = JSON.parse(text); } catch { body = text; }
    return { status: response.status, body, location: response.headers.get("location") };
  };
  const words = { act: "accept", ceremony: RIVER, version: TEXT.version, sha256: TEXT.sha256, lang: "fr" };
  return {
    lines, file, agreementsDir, earlier,
    read: (headers) => send(`/api/agreement?episode=${encodeURIComponent(PLACE)}`, { headers }),
    touch: (headers, more = {}) => send("/api/agreement", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify({ ...words, ...more }) }),
    form: (headers, more = {}) => send("/api/agreement", { method: "POST", headers: { ...headers }, body: new URLSearchParams({ ...words, back: `${SITE}/ceremony/${RIVER}?x=1#agreement`, ...more }) }),
    close: () => new Promise((done) => server.close(done)),
  };
}

test("a person's own touch accepts once: who, by which login, which words, when", async () => {
  const t = await trial();
  try {
    let seen = (await t.read(phone(GRACE))).body;
    assert.deepEqual([seen.ceremony, seen.you.name, seen.you.holds, seen.touch.ok, seen.text.sha256], [RIVER, "Grace", false, true, TEXT.sha256]);
    const both = await Promise.all([t.touch(phone(GRACE)), t.touch(phone(GRACE))]);
    assert.deepEqual(both.map((one) => [one.status, one.body.done]).sort(), [[200, "accepted"], [200, "already"]], "a button touched twice");
    const [kept, ...rest] = t.lines();
    assert.equal(rest.length, 0);
    assert.equal(kept.schema, "miadi.agreement-acceptance.v1");
    assert.deepEqual([kept.act, kept.ceremony, kept.person, kept.login], ["accept", RIVER, { id: "node:human:2:grace", name: "Grace" }, GRACE]);
    assert.deepEqual(kept.text, { id: "shared-creation", version: 3, sha256: TEXT.sha256, lang: "fr" });
    assert.deepEqual(kept.by, { door: "companion-page", network: "tailnet", device: "a-phone", os: "iOS" });
    assert.ok(Math.abs(Date.parse(kept.at) - Date.now()) < 60_000);
    assert.equal(statSync(t.file).mode & 0o077, 0, "it holds logins: only this account reads it");
    seen = (await t.read(phone(ADA))).body;
    assert.equal(seen.you.holds, false, "one person's touch is one person's");
    assert.deepEqual(seen.people.map((one) => [one.name, one.holds]), [["Ada", false], ["Grace", true]]);
    assert.ok(!JSON.stringify(seen).includes("github") && !JSON.stringify(seen).includes("node:human"), "no login and no id on the page");
  } finally { await t.close(); }
});

test("the host's person, whose login Miadi does not hold, meets the card, accepts once, and is recorded by the login of the touch", async () => {
  const { id } = PEOPLE[ADA], host = process.env.MIADI_MIA_COMPANION_PERSON_NAME;
  delete PEOPLE[ADA];
  process.env.MIADI_MIA_COMPANION_PERSON_NAME = "The person of this host"; // Miadi's name for them is the one kept
  const unsaid = await trial(), said = { ownPerson: id }, t = await trial(said), door = await trial({ ...said, guestsOnly: true }), gateway = await trial({ ...said, carrier: async () => "tunnel" });
  try {
    // While this host does not say who they are, the page says that Miadi does not know them.
    const lost = (await unsaid.read(phone(ADA))).body;
    assert.deepEqual([lost.you, lost.unknown.code], [null, "unknown"]);
    assert.deepEqual([(await unsaid.touch(phone(ADA))).body.code, unsaid.lines().length], ["nobody", 0]);
    const met = (await t.read(phone(ADA))).body;
    assert.deepEqual([met.you.name, met.you.seat, met.you.holds, met.touch.ok, met.unknown], ["Ada", true, false, true, undefined]);
    assert.deepEqual((await t.touch(phone(ADA), { person: id })).body, { success: true, done: "accepted" }, "also when the site names the person it showed the text to");
    assert.equal((await t.touch(phone(ADA))).body.done, "already");
    assert.deepEqual(t.lines().map((one) => [one.act, one.person, one.login]), [["accept", { id, name: "Ada" }, ADA]]);
    assert.equal((await t.read(phone(ADA))).body.you.holds, true);
    // It is the host's person alone: a guest, somebody Miadi does not know, and a program are who they were.
    assert.equal((await t.read(phone(GRACE))).body.you.name, "Grace");
    assert.equal((await t.touch(phone(NOBODY))).body.success, false);
    assert.equal((await t.touch(phone(ADA, { authorization: "Bearer x" }))).body.code, "login");
    // The same login, said by another network: on the guests' door, named there or not, and through its gateway.
    for (const listed of ["", ADA]) {
      process.env.MIADI_PHONE_CAPTURE_GUEST_LOGINS = listed;
      assert.deepEqual([(await door.touch(phone(ADA))).body.code, door.lines().length], [listed ? "nobody" : "guest", 0]);
    }
    assert.deepEqual([(await gateway.touch(phone(ADA))).body.code, gateway.lines().length], ["nobody", 0]);
    assert.equal(t.lines().length, 1);
  } finally {
    delete process.env.MIADI_PHONE_CAPTURE_GUEST_LOGINS;
    PEOPLE[ADA] = { id, name: "Ada" };
    process.env.MIADI_MIA_COMPANION_PERSON_NAME = host;
    await Promise.all([unsaid, t, door, gateway].map((one) => one.close()));
  }
});

test("somebody Miadi cannot tell reads why, and somebody it knows without a seat reads nothing more", async () => {
  const t = await trial(), door = await trial({ guestsOnly: true }), silent = await trial({ away: (what) => what === "access" });
  try {
    const read = async (one, who) => { const { status, body } = await one.read(phone(who)); return [status, body.you ?? null, body.unknown?.code ?? null]; };
    assert.deepEqual(await read(door, GRACE), [200, null, "guest"], "named in the conversation, by a network this host asks nothing about");
    const { [GRACE.toLowerCase()]: grace } = PEOPLE;
    delete PEOPLE[GRACE.toLowerCase()];
    try { assert.deepEqual(await read(t, GRACE), [200, null, "unknown"]); } finally { PEOPLE[GRACE.toLowerCase()] = grace; }
    PEOPLE[GRACE.toLowerCase()] = PEOPLE[MARY];
    try { assert.deepEqual(await read(t, GRACE), [200, null, null], "known, with no seat"); } finally { PEOPLE[GRACE.toLowerCase()] = grace; }
    assert.deepEqual(await read(silent, GRACE), [200, null, null], "Miadi silent is not Miadi knowing nobody");
  } finally { await Promise.all([t, door, silent].map((one) => one.close())); }
});

test("a new version is met again, and the words accepted before stay readable to whoever accepted them", async () => {
  const OLD = { ...TEXT, version: 2, sha256: "c".repeat(64), points: { en: ["Older."], fr: ["Ancien."] } };
  const t = await trial();
  try {
    writeFileSync(t.file, `${JSON.stringify({ schema: "miadi.agreement-acceptance.v1", id: "x", at: "2026-12-24T10:00:00.000Z", act: "accept", ceremony: RIVER, person: { id: "node:human:2:grace", name: "Grace" }, login: GRACE, text: { id: OLD.id, version: 2, sha256: OLD.sha256 } })}\n`);
    t.earlier.push(OLD);
    const seen = (await t.read(phone(GRACE))).body;
    assert.deepEqual([seen.you.holds, seen.you.accepted.current, seen.earlier.map((one) => one.points.en[0])], [true, false, ["Older."]]);
    assert.deepEqual((await t.read(phone(ADA))).body.earlier, []);
    assert.equal((await t.touch(phone(GRACE))).body.done, "accepted");
    assert.deepEqual(t.lines().map((one) => one.text.version), [2, 3]);
  } finally { await t.close(); }
});

test("stopping keeps what was accepted, and nobody stops what they did not accept", async () => {
  const t = await trial();
  try {
    assert.equal((await t.touch(phone(GRACE), { act: "stop" })).body.done, "already");
    assert.equal(t.lines().length, 0);
    await t.touch(phone(GRACE));
    assert.equal((await t.touch(phone(GRACE), { act: "stop" })).body.done, "stopped");
    assert.deepEqual(t.lines().map((one) => one.act), ["accept", "stop"]);
    assert.equal((await t.touch(phone(GRACE))).body.done, "accepted", "and accepts again");
  } finally { await t.close(); }
});

test("no agent and no token accepts, whoever it answers as", async () => {
  const t = await trial();
  const local = await trial({ carrier: async () => "process" });
  try {
    for (const [why, headers] of [
      ["a token beside the login", phone(ADA, { authorization: "Bearer made-up" })],
      ["this machine, which has no login", { origin: PAGE }],
      ["a login without the network's own header", { "tailscale-user-login": ADA, origin: PAGE }],
      ["Miadi's relay, which names its reader", { "x-forwarded-for": "127.0.0.1", "x-miadi-login": encodeURIComponent(ADA), origin: PAGE }],
    ]) assert.equal((await t.touch(headers)).status, 403, why);
    const forged = await local.touch(phone(ADA));
    assert.deepEqual([forged.status, forged.body.code], [403, "login"]);
    assert.match(forged.body.error, /program on this host/);
    assert.deepEqual((await local.read(phone(ADA))).body.touch.ok, false);
    assert.equal(t.lines().length + local.lines().length, 0);
  } finally { await t.close(); await local.close(); }
});

test("only a device of the person's own counts: not a server, not a Linux computer, not one the network does not name", async () => {
  for (const device of [{ os: "linux", device: "a-server", tagged: false }, { os: "iOS", device: "x", tagged: true }, { os: "", device: "x", tagged: false }, { os: "iOS", device: "x", tagged: false, login: MARY }, null]) {
    const t = await trial({ device });
    try {
      assert.equal((await t.touch(phone(ADA))).status, 403, JSON.stringify(device));
      assert.equal(t.lines().length, 0);
    } finally { await t.close(); }
  }
  const t = await trial({ device: { os: "android", device: "a-tablet", tagged: false } });
  try { assert.equal((await t.touch(phone(ADA))).body.done, "accepted"); } finally { await t.close(); }
});

test("a person of another network accepts through its tunnel, from a phone's browser and not from a script", async () => {
  const t = await trial({ carrier: async () => "tunnel" });
  try {
    for (const agent of ["curl/8.5.0", "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/140 Safari/537.36", "Mozilla/5.0 (iPhone) HeadlessChrome/140", ""]) assert.equal((await t.touch(phone(GRACE, { "user-agent": agent }))).status, 403, agent);
    assert.equal((await t.touch(phone(GRACE))).body.done, "accepted");
    assert.deepEqual(t.lines()[0].by, { door: "companion-page", network: "gateway", os: "iPhone" });
  } finally { await t.close(); }
});

test("on the guests' door, only the logins this host names are known", async () => {
  const t = await trial({ carrier: async () => "tunnel", guestsOnly: true });
  try {
    delete process.env.MIADI_PHONE_CAPTURE_GUEST_LOGINS;
    assert.equal((await t.touch(phone(GRACE))).status, 403);
    process.env.MIADI_PHONE_CAPTURE_GUEST_LOGINS = GRACE;
    assert.equal((await t.touch(phone(GRACE))).body.done, "accepted");
    assert.equal((await t.touch(phone(ADA))).status, 403, "nobody comes by that door as the host's person");
  } finally { delete process.env.MIADI_PHONE_CAPTURE_GUEST_LOGINS; await t.close(); }
});

test("without a seat, without a person, without Miadi or with older words, nothing is kept", async () => {
  let off = "";
  const t = await trial({ away: (what) => what === off });
  try {
    const mary = await t.touch(phone(MARY));
    assert.equal(mary.status, 403);
    assert.match(mary.body.error, /no seat in this ceremony/);
    assert.equal((await t.touch(phone(NOBODY))).status, 403);
    assert.equal((await t.touch(phone(ADA), { sha256: "b".repeat(64) })).status, 409);
    assert.equal((await t.touch(phone(ADA), { version: 2 })).status, 409);
    assert.equal((await t.touch(phone(ADA), { act: "agree" })).status, 400);
    assert.equal((await t.touch(phone(ADA), { ceremony: "../x" })).status, 400);
    for (off of ["access", "agreement"]) assert.equal((await t.touch(phone(ADA))).status, 502, off);
    assert.equal((await t.read(phone(ADA))).body.silent, true);
    assert.equal(t.lines().length, 0);
    off = "";
    rmSync(t.agreementsDir, { recursive: true });
    const nowhere = await t.touch(phone(ADA));
    assert.deepEqual([nowhere.status, nowhere.body.error.includes(t.agreementsDir)], [500, false], "no folder of Miadi's: nothing is made up in its place");
    assert.equal(existsSync(t.agreementsDir), false);
  } finally { await t.close(); }
});

test("the button of a ceremony's page posts here and is sent back there", async () => {
  const t = await trial();
  try {
    const accepted = await t.form(phone(ADA, { origin: SITE }));
    assert.deepEqual([accepted.status, accepted.location], [303, `${SITE}/ceremony/${RIVER}?x=1&agreement=accepted#agreement`]);
    const refused = await t.form(phone(MARY, { origin: SITE }));
    assert.equal(refused.status, 303);
    assert.equal(new URL(refused.location).searchParams.get("agreement_refused"), "seat", "a code, which the site says in its own words");
    const shared = await t.form(phone(GRACE, { origin: SITE }), { person: "node:human:1:ada" });
    assert.equal(new URL(shared.location).searchParams.get("agreement_refused"), "other", "the page was read by one person, on the device of another");
    assert.equal(t.lines().length, 1);
    const lost = await t.form(phone(GRACE, { origin: SITE }), { person: "node:human:2:grace", back: "https://elsewhere.example/x" });
    assert.deepEqual([lost.status, lost.location], [200, null], "it sends nobody to another site");
    assert.equal(t.lines().length, 2);
  } finally { await t.close(); }
});

test("another site cannot make a person's browser accept", async () => {
  const t = await trial();
  try {
    for (const origin of ["https://elsewhere.example", "null", `${SITE}.elsewhere.example`]) {
      const form = await t.form(phone(ADA, { origin }));
      assert.deepEqual([form.status, form.location], [403, null], origin);
      assert.equal((await t.touch(phone(ADA, { origin }))).status, 403, origin);
    }
    const { origin: _, ...bare } = phone(ADA);
    assert.equal((await t.form(bare)).status, 403, "no origin at all");
    assert.equal((await t.form(phone(ADA))).status, 403, "a form is the site's, and this page sends JSON");
    assert.equal(t.lines().length, 0);
  } finally { await t.close(); }
});

test("who brought the connection is read from the kernel: a program of this host is a program", async () => {
  const seen = [];
  const server = createServer(async (req, res) => { seen.push(await carrierOf(req.socket)); res.end(); });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  await fetch(`http://127.0.0.1:${server.address().port}/`);
  await new Promise((done) => server.close(done));
  assert.deepEqual(seen, ["process"]);
  assert.equal(await carrierOf({ remoteAddress: "192.0.2.4", remotePort: 1, localPort: 2 }), "process");
  const table = "  sl  local_address rem_address   st tx_queue rx_queue tr tm->when retrnsmt   uid  timeout inode\n   1: 0100007F:AF5A 0100007F:2243 01 00000000:00000000 00:00000000 00000000     0        0 7927072 1\n   2: 0100007F:2243 0100007F:AF5A 01 00000000:00000000 00:00000000 00000000  1007        0 7927073 1\n";
  assert.deepEqual(peerSocket(table, { remotePort: 0xaf5a, localPort: 0x2243 }), { uid: 0, inode: "7927072" });
  assert.equal(peerSocket(table, { remotePort: 1, localPort: 0x2243 }), null);
});

test("the way back, the sender's page and Miadi's answer", async () => {
  assert.equal(wayBack("javascript:alert(1)", [SITE], { done: "accepted" }), null);
  assert.equal(wayBack(`https://x:y@miadi.example/`, [SITE], { done: "accepted" }), null);
  assert.equal(wayBack(`${SITE}/c?agreement_refused=old`, [SITE], { done: "stopped" }), `${SITE}/c?agreement=stopped`);
  assert.equal(sentFrom({ origin: "http://gaia.example:8443", "x-forwarded-host": "gaia.example:8443" }), null, "not over https");
  let answers = 0;
  const env = { MIADI_ACCOUNT_TOKEN: "made-up", MIADI_API_URL: "https://miadi.example/" };
  const ask = miadiAgreement({ env, now: () => 0, fetchImpl: async (url, init) => { answers += 1; assert.equal(url, `${SITE}/api/ceremony/${RIVER}/agreement`); assert.equal(init.headers.authorization, "Bearer made-up"); return new Response(JSON.stringify({ people: [], text: TEXT })); } });
  await ask(RIVER); await ask(RIVER);
  assert.equal(answers, 1);
  await ask(RIVER, { fresh: true });
  assert.equal(answers, 2);
  assert.equal(await miadiAgreement({ env, fetchImpl: async () => new Response("{}", { status: 403 }) })(RIVER), null);
  assert.equal(await miadiAgreement({ env: {}, fetchImpl: async () => assert.fail("asked without a token") })(RIVER), null);
});
