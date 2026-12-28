// A seat in Miadi opens a conversation on this page, and talking with a companion or starting one are permissions
// (../miadi-access.mjs, ../readers.mjs, jgwill/Miadi#1427). Miadi is a table of this file. Every name is invented.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CaptureService, ConcatSegmentJoiner, FileImportDriver, resolveConfig } from "@miadi/capture-service";
import { createApp } from "../server.mjs";
import { askerOf, shownTo, sinceOf } from "../readers.mjs";
import { miadiAccess, permissionsFor, seatOpens } from "../miadi-access.mjs";
import { requester } from "../../scripts/who-spoke.mjs";
import { startConversation } from "../conversations.mjs";
import { invitePerson, placeKey } from "../../scripts/companion-place.mjs";

const stateDir = mkdtempSync(join(tmpdir(), "access-state-"));
Object.assign(process.env, { MIADI_MIA_COMPANION_STATE_DIR: stateDir, MIADI_MIA_COMPANION_PERSON_NAME: "Ada", MIADI_MIA_COMPANION_PERSON_LOGIN: "ada@tail.example" });
delete process.env.MIADI_ACCOUNT_TOKEN; // the host these tests run on may have one
const bases = [stateDir];
after(() => bases.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

const EPISODE = "2026-12-25-episode-906-access-fixture", OTHER = "2026-12-25-episode-907-other-fixture";
const ROOT = "102cc0f1-d313-461e-878f-ca67ee592513", RIVER = "202cc0f1-d313-461e-878f-ca67ee592513";
const ORPHEUS = `${EPISODE}/ceremonies/${ROOT}/companion/2612251335-orpheus`, APART = `${EPISODE}/ceremonies/${RIVER}/companion/2612251336-mia`;
const SINCE = "2026-12-25T19:00:00.000Z";
const at = (place) => `episode=${encodeURIComponent(place)}`;
const phone = (login) => ({ "tailscale-user-login": login, "x-forwarded-for": "100.64.0.9", "x-forwarded-host": "gaia.example:8443" });
const ADA = phone("ada@tail.example"), GRACE = phone("grace@tail.example"), HEDY = phone("Hedy@github"), MARY = phone("mary@tail.example");
const RELAY = { "x-forwarded-for": "127.0.0.1" };
const relayed = (...logins) => ({ ...RELAY, "x-miadi-login": logins.map(encodeURIComponent).join(",") });

const can = (mia = "", orpheus = "") => [["mia", mia], ["orpheus", orpheus]].map(([id, what]) => ({ id, name: id, use: what !== "", start: what === "start" }));
const SEAT = { [EPISODE]: { why: "seat", ceremonies: [ROOT] } };
const miadi = (companions = can(), episodes = SEAT, more = {}) => ({ person: { id: "node:human:1:hedy", name: "Hedy" }, administrator: false, companions, episodes, seat_from: "2026-12-01T00:00:00.000Z", ...more });

/** One page on one chronicle. `says` is what Miadi answers, by login; a login it does not hold is one it did not answer for. */
async function trial({ says = {}, guestsOnly = false, words = async () => ({ transcription: "Hi.", translation: "Hi.", model: "stub", language: "en" }) } = {}) {
  const base = mkdtempSync(join(tmpdir(), "access-"));
  bases.push(base);
  const chronicleRoot = join(base, "chronicle"), repliesDir = join(base, "replies"), uploadsDir = join(base, "uploads");
  for (const episode of [EPISODE, OTHER]) { mkdirSync(join(chronicleRoot, episode), { recursive: true }); writeFileSync(join(chronicleRoot, episode, "episode.yaml"), "episode: 906\n"); }
  for (const [place, ceremony, companion] of [[ORPHEUS, ROOT, "orpheus"], [APART, RIVER, "mia"]]) {
    mkdirSync(join(chronicleRoot, place), { recursive: true });
    writeFileSync(join(chronicleRoot, EPISODE, "ceremonies", ceremony, "notes.md"), "**Participants:** Ada\n");
    writeFileSync(join(chronicleRoot, place, "conversation.json"), JSON.stringify({ schema: "miadi.companion-conversation.v1", id: place.split("/").at(-1), companion, people: [{ name: "Ada" }], at: "2026-12-24T10:00:00.000Z", host: "gaia" }));
  }
  const take = (place, id, when, text) => {
    const folder = join(chronicleRoot, place, "captures", id);
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, "capture.json"), JSON.stringify({ storedAt: when }));
    writeFileSync(join(folder, `transcription_${id}_EN.txt`), text);
  };
  take(EPISODE, "261225135800", "2026-12-25T18:58:00.000Z", "To Mia, before.");
  take(ORPHEUS, "261225135900", "2026-12-25T18:59:00.000Z", "To Orpheus, before.");
  take(ORPHEUS, "261225140100", "2026-12-25T19:01:00.000Z", "To Orpheus, after.");
  take(APART, "261225140200", "2026-12-25T19:02:00.000Z", "In the river circle.");
  mkdirSync(repliesDir, { recursive: true });
  const reply = { id: "00000000-0000-4000-8000-000000000001", episode: ORPHEUS, take: "261225140100", text: "An answer", at: "2026-12-25T19:01:30.000Z", origin: null };
  writeFileSync(join(repliesDir, `${placeKey(ORPHEUS)}.jsonl`), JSON.stringify(reply) + "\n");
  const config = resolveConfig({}, { port: 8799, host: "127.0.0.1", takesDir: join(base, "takes"), driver: "file-import", publicBaseUrl: "http://gaia.invalid", chronicleRoot, mwApiUrl: "http://wheel.invalid", language: "en" });
  const service = new CaptureService({ config, driver: new FileImportDriver(), joiner: new ConcatSegmentJoiner(), transcriber: { name: "stub", transcribe: words }, registryClient: { register: async (record) => ({ ok: true, id: record.id ?? "capture:stub" }) } });
  const asked = [], started = [];
  const app = createApp({
    service, chronicleRoot, repliesDir, uploadsDir, listenerDir: stateDir, recoverEveryMs: 0, partStaleMs: 0, defaultEpisode: EPISODE, transcriptRetryMs: [1],
    askAccess: async (login) => { asked.push(login); return says[login.toLowerCase()] ?? null; },
    openCompanion: async ({ folder, takes }) => { started.push(folder); return { state: "starting", takes }; },
    newConversation: (input) => startConversation({ ...input, open: async () => ROOT }),
  });
  const server = createServer((req, res) => app(req, res, { guestsOnly }));
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const ask = async (path, headers = {}, init = {}) => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}${path}`, { ...init, headers: { ...headers, ...init.headers } });
    const text = await response.text();
    let body = null;
    try { body = JSON.parse(text); } catch { /* a page or a sound */ }
    return { status: response.status, body };
  };
  const sound = { method: "POST", headers: { "content-type": "audio/wav" } };
  return {
    app, says, asked, started, ask, chronicleRoot, repliesDir, uploadsDir, reply,
    texts: async (place, who) => { const { status, body } = await ask(`/api/thread?${at(place)}`, who); return status === 200 ? body.items.map((one) => one.text) : status; },
    post: (path, who, body) => ask(path, who, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
    record: (place, who, more = "") => ask(`/api/takes?${at(place)}${more}`, who, { ...sound, body: wav() }),
    part: (place, who, rec, more = "") => ask(`/api/takes/part?rec=${rec}&offset=0&${at(place)}${more}`, who, { ...sound, body: wav() }),
    close: () => new Promise((done) => { server.close(done); server.closeAllConnections(); }),
  };
}
const within = async (options, work) => { const b = await trial(options); try { await work(b); } finally { await b.close(); } };

/** A second of a tone: the page keeps no words for a recording without sound. */
function wav() {
  const rate = 8000, data = Buffer.alloc(rate * 2), head = Buffer.alloc(44);
  for (let n = 0; n < rate; n += 1) data.writeInt16LE(Math.round(9000 * Math.sin(n / 3)), n * 2);
  head.write("RIFF", 0); head.writeUInt32LE(36 + data.length, 4); head.write("WAVEfmt ", 8); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22);
  head.writeUInt32LE(rate, 24); head.writeUInt32LE(rate * 2, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34); head.write("data", 36); head.writeUInt32LE(data.length, 40);
  return Buffer.concat([head, data]);
}

test("a seat opens what Miadi says it opens, and no composition", () => {
  assert.equal(seatOpens(miadi(), EPISODE), true);
  assert.equal(seatOpens(miadi(), ORPHEUS), true);
  assert.equal(seatOpens(miadi(), APART), false, "held in another circle");
  assert.equal(seatOpens(miadi(can(), { [EPISODE]: { why: null, ceremonies: [RIVER] } }), EPISODE), false, "a seat in another circle opens no episode");
  assert.equal(seatOpens(miadi(can(), { [EPISODE]: { why: null, ceremonies: [RIVER] } }), APART), true);
  assert.equal(seatOpens(miadi(), OTHER), false);
  assert.equal(seatOpens(miadi(), "miadi-studio/ada/air-001/companion/2612251337-orpheus"), false);
  assert.equal(seatOpens(miadi(can(), {}), "constructor"), false);
  assert.equal(seatOpens(null, EPISODE), false);
  for (const seat_from of [undefined, "", "soon"]) assert.equal(seatOpens(miadi(can(), SEAT, { seat_from }), EPISODE), false, "from when is not said");
  assert.deepEqual(permissionsFor(miadi(can("use", "start")), "mia"), { use: true, start: false });
  assert.deepEqual(permissionsFor(miadi(can("use", "start")), "orpheus"), { use: true, start: true });
  assert.deepEqual(permissionsFor(null, "mia"), { use: false, start: false });
});

test("Miadi is asked once for a while, and its silence closes what only it opened", async () => {
  let clock = 0, answers = miadi(), calls = [];
  const access = miadiAccess({
    env: { MIADI_API_URL: "http://miadi.invalid/", MIADI_ACCOUNT_TOKEN: "secret" }, now: () => clock,
    fetchImpl: async (url, init) => { calls.push([url, init.headers.authorization]); if (!answers) throw new Error("away"); return { ok: true, json: async () => answers }; },
  });
  assert.equal((await Promise.all([access("Hedy@github"), access("hedy@GitHub")]))[1].person.name, "Hedy");
  assert.deepEqual(calls, [["http://miadi.invalid/api/companion/access?login=hedy%40github", "Bearer secret"]]);
  clock = 29_000; await access("hedy@github");
  assert.equal(calls.length, 1);
  answers = null; clock = 31_000;
  assert.ok(await access("hedy@github"), "the answer it had, while the next is asked for");
  await new Promise((done) => setImmediate(done));
  assert.equal(await access("hedy@github"), null, "that question had no answer");
  assert.equal(calls.length, 2, "and it is not asked again at once");
  answers = miadi(); clock = 42_000;
  assert.ok(await access("hedy@github"));
  answers = null; clock = 42_000 + 90_001;
  assert.equal(await access("hedy@github"), null, "an answer is never used past its age");
});

test("without an account, for a login nobody gave, and for an answer that is none, nothing is opened", async () => {
  const never = async () => assert.fail("asked");
  assert.equal(await miadiAccess({ env: {}, fetchImpl: never })("hedy@github"), null);
  assert.equal(await miadiAccess({ env: { MIADI_ACCOUNT_TOKEN: "x" }, fetchImpl: never })(""), null);
  for (const response of [{ ok: false }, { ok: true, json: async () => ({ error: "no" }) }, { ok: true, json: async () => { throw new Error("html"); } }]) {
    assert.equal(await miadiAccess({ env: { MIADI_ACCOUNT_TOKEN: "x" }, fetchImpl: async () => response })("hedy@github"), null);
  }
});

test("a login is asked about when it comes with both headers of tailscale serve", () => {
  const env = { MIADI_MIA_COMPANION_PERSON_LOGIN: "ada@tail.example" };
  assert.deepEqual(askerOf(HEDY, { env }), { kind: "guest", login: "Hedy@github", seat: true });
  assert.equal(askerOf({ "tailscale-user-login": "hedy@github", "x-forwarded-for": "127.0.0.1" }, { env }).seat, false, "one header of the two");
  assert.equal(askerOf({ "tailscale-user-login": "hedy@github" }, { env }).seat, false);
  // Miadi names the person it passes on, in a header of its own.
  assert.deepEqual(askerOf(relayed("hedy@github"), { env }), { kind: "relay", login: "hedy@github" });
  assert.deepEqual(askerOf({ ...HEDY, ...relayed("ada@tail.example"), "x-forwarded-host": "gaia.example:8443" }, { env }), { kind: "guest", login: "Hedy@github", seat: true });
  assert.deepEqual(askerOf({ "x-forwarded-for": "100.64.0.9", "x-forwarded-host": "gaia.example:8443", "x-miadi-login": "ada@tail.example" }, { env }), { kind: "guest", login: "" });
  assert.equal(requester({ "x-miadi-login": "ada@tail.example" }).login, "", "nobody passed it on");
});

test("at the guests' door a seat counts only for the logins this host names", () => {
  const env = { MIADI_MIA_COMPANION_PERSON_LOGIN: "ada@tail.example" };
  assert.deepEqual(askerOf(HEDY, { env, guestsOnly: true }), { kind: "guest", login: "Hedy@github", seat: false });
  assert.equal(askerOf(HEDY, { env: { ...env, MIADI_PHONE_CAPTURE_GUEST_LOGINS: "irene@github, hedy@github" }, guestsOnly: true }).seat, true);
  assert.equal(askerOf(ADA, { env: { ...env, MIADI_PHONE_CAPTURE_GUEST_LOGINS: "hedy@github" }, guestsOnly: true }).seat, false);
  assert.equal(askerOf(relayed("hedy@github"), { env: { ...env, MIADI_PHONE_CAPTURE_GUEST_LOGINS: "hedy@github" }, guestsOnly: true }).login, "");
});

test("a seat in the Root Circle opens the episode and its conversations, and not another circle's", async () => {
  await within({ says: { "hedy@github": miadi() } }, async (b) => {
    assert.deepEqual(await b.texts(EPISODE, HEDY), ["To Mia, before."]);
    assert.deepEqual(await b.texts(ORPHEUS, HEDY), ["To Orpheus, before.", "To Orpheus, after.", "An answer"]);
    assert.equal(await b.texts(APART, HEDY), 403);
    assert.equal(await b.texts(OTHER, HEDY), 403);
    const homes = (await b.ask("/api/episodes", HEDY)).body;
    assert.deepEqual([homes.episodes.map((one) => one.path), homes.yours], [[EPISODE], [EPISODE, ORPHEUS]]);
    assert.deepEqual((await b.ask(`/api/conversations?${at(EPISODE)}`, HEDY)).body.conversations.map((one) => one.path), [EPISODE, ORPHEUS]);
    assert.equal(await b.texts(EPISODE, MARY), 403, "nobody Miadi knows");
  });
});

test("the administrator's role opens nothing here", async () => {
  await within({ says: { "hedy@github": miadi(can("start", "start"), {}, { administrator: true }) } }, async (b) => {
    for (const place of [EPISODE, ORPHEUS, APART]) assert.equal(await b.texts(place, HEDY), 403);
    assert.equal((await b.post("/api/companion/start", HEDY, { episode: EPISODE, take: "261225135800" })).status, 403);
    assert.equal((await b.post("/api/conversations", HEDY, { episode: EPISODE, person: "Hedy" })).status, 403);
  });
});

test("a limit set by name narrows what the seat opens, whichever account comes", async () => {
  await within({ says: { "hedy@github": miadi(), "grace@tail.example": miadi() } }, async (b) => {
    invitePerson(join(b.chronicleRoot, ORPHEUS), { login: "hedy@github", name: "Hedy", since: SINCE });
    const after = ["To Orpheus, after.", "An answer"];
    assert.deepEqual(await b.texts(ORPHEUS, HEDY), after);
    assert.deepEqual(await b.texts(ORPHEUS, GRACE), after, "seated, and not named: the conversation's own limit");
    assert.equal((await b.ask("/api/captures/audio/261225135900.m4a", HEDY)).status, 403);
    assert.deepEqual(await b.texts(EPISODE, HEDY), ["To Mia, before."], "the limit is that conversation's");
    assert.equal(sinceOf([{ since: SINCE }, {}, { since: "2026-12-25T20:00:00.000Z" }]), "2026-12-25T20:00:00.000Z");
  });
});

// The Miadi app is built again several times a day, and a minute without it told a seated person to ask for an invitation.
test("when Miadi does not answer, only the invitations in the files count, and whoever it may have seated is told that it is not known yet", async () => {
  const nobody = { person: null, administrator: false, companions: [], episodes: {} };
  process.env.MIADI_ACCOUNT_TOKEN = "invented"; // this host asks Miadi
  try {
    await within({ says: { "mary@tail.example": nobody } }, async (b) => {
      invitePerson(join(b.chronicleRoot, ORPHEUS), { login: "grace@tail.example", name: "Grace" });
      const away = [await b.ask(`/api/thread?${at(EPISODE)}`, HEDY), await b.ask("/api/episodes", HEDY), await b.record(EPISODE, HEDY, "&rec=rec-hedy-0101"), await b.part(EPISODE, HEDY, "rec-hedy-0101"), await b.ask("/api/messages/drafts-01", HEDY)];
      for (const { status, body } of away) assert.deepEqual([status, body], [503, { success: false, error: "Miadi does not answer now, so gaia cannot tell yet if this is open to you." }]);
      assert.equal((await b.texts(ORPHEUS, GRACE)).length, 3);
      assert.equal((await b.part(ORPHEUS, GRACE, "rec-grace-0001")).status, 200, "and she answers there");
      assert.equal((await b.post("/api/companion/start", GRACE, { episode: ORPHEUS, take: "261225140100" })).status, 403);
      assert.equal(await b.texts(EPISODE, MARY), 403, "Miadi answers that it knows nobody by that login");
      assert.equal((await b.ask("/api/episodes", MARY)).body.closed, "This conversation is private. Ask Ada to invite you.");
      b.says["hedy@github"] = miadi(can("use"));
      assert.deepEqual(await b.texts(EPISODE, HEDY), ["To Mia, before."]);
      assert.equal((await b.record(EPISODE, HEDY, "&rec=rec-hedy-0101")).status, 200, "and what was refused is taken");
    });
  } finally {
    delete process.env.MIADI_ACCOUNT_TOKEN;
  }
  await within({}, async (b) => assert.equal(await b.texts(EPISODE, HEDY), 403, "a host that does not ask Miadi knows no seat"));
});

test("a seat reads. It answers with the permission to talk with that companion", async () => {
  await within({ says: { "hedy@github": miadi() } }, async (b) => {
    const thread = (await b.ask(`/api/thread?${at(ORPHEUS)}`, HEDY)).body;
    assert.equal(thread.talk, false);
    assert.equal(thread.why, 'You read this, and may not answer. Ask Ada for "Talk with Orpheus".');
    assert.equal(thread.presence.takeStarts, false);
    const refused = [await b.record(ORPHEUS, HEDY), await b.part(ORPHEUS, HEDY, "rec-hedy-0001"), await b.post("/api/recorder", HEDY, { episode: ORPHEUS, recording: true }), await b.post(`/api/replies/${b.reply.id}/feedback`, HEDY, { value: "up" }), await b.post("/api/takes/261225140100/transcribe", HEDY, { episode: ORPHEUS }), await b.ask("/api/messages/drafts", HEDY)];
    assert.deepEqual(refused.map((one) => one.status), refused.map(() => 403));
    assert.notEqual((await b.ask(`/api/replies/${b.reply.id}/audio`, HEDY)).status, 403, "a voice is heard by whoever reads");
    b.says["hedy@github"] = miadi(can("", "use"));
    assert.equal("talk" in (await b.ask(`/api/thread?${at(ORPHEUS)}`, HEDY)).body, false);
    assert.equal((await b.part(ORPHEUS, HEDY, "rec-hedy-0002")).status, 200);
    assert.equal((await b.part(EPISODE, HEDY, "rec-hedy-0003")).status, 403, "Mia is another companion");
    const listed = (await b.ask(`/api/conversations?${at(EPISODE)}`, HEDY)).body;
    assert.deepEqual([listed.companions, listed.conversations.map((one) => one.talk)], [[], [false, undefined]]);
  });
});

test("a take from someone who may not start the companion is kept, and starts nobody", async () => {
  await within({ says: { "hedy@github": miadi(can("", "use")) } }, async (b) => {
    const kept = await b.record(ORPHEUS, HEDY);
    assert.equal(kept.status, 200, JSON.stringify(kept.body));
    assert.deepEqual([kept.body.companion, kept.body.presence.takeStarts, b.started], [undefined, false, []]);
    assert.equal((await b.record(ORPHEUS, HEDY, "&start=1")).status, 200);
    assert.deepEqual(b.started, [], "whatever the request asks");
    // The parts of a recording whose phone went away become a take the same way.
    assert.equal((await b.part(ORPHEUS, HEDY, "rec-hedy-0004")).status, 200);
    assert.equal((await b.app.recoverParts({ now: Date.now() + 60_000 })).length, 1);
    assert.deepEqual(b.started, []);
    b.says["hedy@github"] = miadi(can("", "start"));
    assert.equal((await b.record(ORPHEUS, HEDY)).body.companion.state, "starting");
    assert.deepEqual(b.started, [ORPHEUS]);
    assert.equal((await b.record(ORPHEUS, ADA)).body.companion.state, "starting", "the host's person, as before");
  });
});

test("words that come later start nobody either, and the page's own memory is not what holds it", async () => {
  let fail = true;
  await within({ says: { "hedy@github": miadi(can("", "use")) }, words: async () => { if (fail) throw new Error("no words now"); return { transcription: "Hi.", translation: "Hi.", model: "stub", language: "en" }; } }, async (b) => {
    const { body } = await b.record(ORPHEUS, HEDY);
    assert.match(body.transcriptError, /no words now/);
    const waiting = readdirSync(b.uploadsDir).find((name) => name.endsWith(".retry.json"));
    assert.equal(JSON.parse(readFileSync(join(b.uploadsDir, waiting), "utf8")).start, "0");
    fail = false;
    await new Promise((done) => setTimeout(done, 20));
    await b.app.retryTranscripts();
    assert.equal(existsSync(join(b.uploadsDir, waiting)), false, "the words came");
    assert.deepEqual(b.started, []);
  });
});

test("starting a companion, or a conversation of one's own, asks for the permission to start it", async () => {
  await within({ says: { "hedy@github": miadi(can("use", "start")) } }, async (b) => {
    assert.equal((await b.post("/api/companion/start", HEDY, { episode: ORPHEUS, take: "261225140100" })).body.companion.state, "starting");
    const refused = await b.post("/api/companion/start", HEDY, { episode: EPISODE, take: "261225135800" });
    assert.deepEqual([refused.status, refused.body.error], [403, 'You may not start Mia. Ask Ada for "Start Mia".']);
    assert.deepEqual((await b.ask(`/api/conversations?${at(EPISODE)}`, HEDY)).body.companions, [{ id: "orpheus", name: "Orpheus" }]);
    assert.equal((await b.post("/api/conversations", HEDY, { episode: EPISODE, person: "Hedy" })).status, 403, "Mia is proposed first");
    assert.equal((await b.post("/api/conversations", HEDY, { episode: OTHER, person: "Hedy", companion: "orpheus" })).status, 403);
    const made = await b.post("/api/conversations", HEDY, { episode: EPISODE, person: "Hedy", companion: "orpheus" });
    assert.equal(made.status, 200, JSON.stringify(made.body));
    assert.deepEqual(await b.texts(made.body.conversation.path, HEDY), []);
  });
});

test("what Miadi passes on is read by its rule, in the person's own name and within the limit set for them", async () => {
  await within({ says: { "hedy@github": miadi() } }, async (b) => {
    invitePerson(join(b.chronicleRoot, ORPHEUS), { login: "hedy@github", name: "Hedy", since: SINCE });
    assert.equal((await b.texts(ORPHEUS, RELAY)).length, 3);
    assert.equal((await b.texts(ORPHEUS, relayed("ada@tail.example"))).length, 3);
    assert.deepEqual(await b.texts(ORPHEUS, relayed("hedy@github")), ["To Orpheus, after.", "An answer"]);
    assert.deepEqual(await b.texts(ORPHEUS, relayed("hedy@mail.example", "Hedy@github")), ["To Orpheus, after.", "An answer"], "the login it was written for is their second");
    const ceremony = async (login) => (await b.ask(`/api/thread?${at(EPISODE)}&ceremony=${ROOT}`, relayed(login))).body.items.map((one) => one.text);
    assert.deepEqual([(await ceremony("ada@tail.example")).length, await ceremony("hedy@github")], [3, ["To Orpheus, after.", "An answer"]]);
    const { body } = await b.record(ORPHEUS, relayed("hedy@github"));
    const message = JSON.parse(readFileSync(join(b.chronicleRoot, ORPHEUS, "captures", body.take, "message.json"), "utf8"));
    assert.deepEqual([message.actor.id, message.actor.name], ["hedy@github", "Hedy"]);
  });
});

test("the guests' door asks Miadi for the named logins alone", async () => {
  process.env.MIADI_PHONE_CAPTURE_GUEST_LOGINS = "hedy@github";
  try {
    await within({ guestsOnly: true, says: { "hedy@github": miadi(), "ada@tail.example": miadi(), "grace@tail.example": miadi() } }, async (b) => {
      assert.equal((await b.texts(ORPHEUS, HEDY)).length, 3);
      for (const who of [ADA, GRACE, RELAY, relayed("hedy@github"), {}]) assert.equal(await b.texts(ORPHEUS, who), 403);
      assert.deepEqual([...new Set(b.asked)], ["Hedy@github"]);
    });
  } finally { delete process.env.MIADI_PHONE_CAPTURE_GUEST_LOGINS; }
});

test("a take nobody signed is the conversation's person's, for whoever reads it by a seat", async () => {
  await within({ says: { "hedy@github": miadi() } }, async (b) => {
    const read = async (place, who) => { const { body } = await b.ask(`/api/thread?${at(place)}`, who); return [body.several, body.items[0].by]; };
    assert.deepEqual(await read(EPISODE, HEDY), [true, { name: "Ada" }]);
    assert.deepEqual(await read(ORPHEUS, HEDY), [true, { name: "Ada" }]);
    assert.deepEqual(await read(EPISODE, ADA), [undefined, undefined], "alone with the companion, it stays theirs");
    writeFileSync(join(b.chronicleRoot, ORPHEUS, "conversation.json"), JSON.stringify({ schema: "miadi.companion-conversation.v1", id: "2612251335-orpheus", companion: "orpheus", people: [{ name: "Irene" }], at: "2026-12-24T10:00:00.000Z", host: "gaia" }));
    assert.deepEqual(await read(ORPHEUS, HEDY), [true, { name: "Irene" }]);
  });
});

test("the host's person and this machine are asked nothing, and read everything", async () => {
  await within({}, async (b) => {
    for (const who of [ADA, {}]) for (const place of [EPISODE, ORPHEUS, APART]) assert.notEqual(await b.texts(place, who), 403);
    assert.deepEqual(b.asked, []);
    const thread = (await b.ask(`/api/thread?${at(EPISODE)}`, ADA)).body;
    assert.deepEqual([thread.talk, thread.presence.takeStarts], [undefined, true]);
  });
});

/** Said before and after SINCE in the conversation with Orpheus, for every door: replies that walk a drawing and carry a file, marks, and an answer to each. */
function moreSaid(b) {
  const lines = [], id = (n) => `00000000-0000-4000-8000-00000000000${n}`;
  const say = (n, when, text, more) => lines.push({ id: id(n), episode: ORPHEUS, text, at: `2026-12-25T${when}.000Z`, origin: null, ...more });
  const drawings = `ceremonies/${ROOT}/diagrams`, drawn = join(b.chronicleRoot, EPISODE, drawings);
  mkdirSync(drawn, { recursive: true });
  writeFileSync(join(drawn, "walk.html"), "<p>A drawing</p>");
  const walk = { steps: [{ say: "Here." }, { say: "There." }], related: [{ label: "The drawing", file: `${drawings}/walk.html` }] };
  say(2, "18:59:30", "Answered before.", { take: "261225135900", ...walk });
  say(3, "19:03:00", "A late answer to before.", { take: "261225135900", ...walk });
  say(4, "19:04:00", "About the first mark.", { mark: { id: "m-before" } });
  say(5, "19:05:00", "About the second mark.", { mark: { id: "m-after" } });
  say(6, "19:06:00", "Walked after.", { take: "261225140100", ...walk });
  const audio = join(b.repliesDir, "audio");
  for (const n of [2, 3, 6]) {
    mkdirSync(join(audio, id(n)), { recursive: true });
    for (const name of [`${id(n)}.mp3`, `${id(n)}/step-0.mp3`, `${id(n)}/step-1.mp3`]) writeFileSync(join(audio, name), "sound");
  }
  const file = join(b.repliesDir, `${placeKey(ORPHEUS)}.jsonl`);
  writeFileSync(file, readFileSync(file, "utf8") + lines.map((one) => JSON.stringify(one) + "\n").join(""));
  const mark = (name, when) => ({ id: name, text: `Mark ${name}`, author: { id: "a", name: "Ada", role: "person" }, at: `2026-12-25T${when}.000Z` });
  writeFileSync(join(drawn, "walk.smdf.marks.json"), JSON.stringify({ marks: [mark("m-before", "18:58:30"), mark("m-after", "19:02:00")] }));
  return { before: [id(2), id(3)], late: id(4), after: id(6) };
}
const AFTER = ["To Orpheus, after.", "An answer", "About the second mark.", "Walked after."], ALL = 9;
const seated = (more = can()) => miadi(more, SEAT, { seat_from: SINCE });

/** Ninety notes after all that was said, so that nothing of it is among the last forty. */
function ninetyMore(b) {
  const note = (n) => ({ ...b.reply, id: `00000000-0000-4000-8000-0000000001${String(n).padStart(2, "0")}`, take: null, text: `Note ${n}`, at: new Date(Date.parse("2026-12-25T20:00:00.000Z") + n * 1000).toISOString() });
  const notes = Array.from({ length: 90 }, (_, n) => note(n));
  appendFileSync(join(b.repliesDir, `${placeKey(ORPHEUS)}.jsonl`), notes.map((one) => `${JSON.stringify(one)}\n`).join(""));
  return notes.map((one) => one.text);
}

test("whoever asks for earlier messages is given those they may read, line by line, and is not told of another", async () => {
  await within({ says: { "hedy@github": seated(), "mary@tail.example": miadi(can(), {}) } }, async (b) => {
    const { before, late, after } = moreSaid(b), notes = ninetyMore(b);
    invitePerson(join(b.chronicleRoot, ORPHEUS), { login: "mary@tail.example", name: "Mary", since: SINCE });
    const ask = async (who, more = {}) => (await b.ask(`/api/thread?${new URLSearchParams({ episode: ORPHEUS, ...more })}`, who)).body;
    const texts = (answer) => [...(answer.earlier?.items ?? []), ...answer.items].map((one) => one.text);
    // As the page does, one part further back each time, until nothing more is offered.
    const toTheFirst = async (who) => {
      let answer = await ask(who), touches = 0;
      assert.deepEqual(texts(answer), notes.slice(-40));
      for (; answer.more; touches += 1) answer = await ask(who, { more: "1", ...(answer.earlier ? { from: answer.earlier.from } : {}) });
      return { said: texts(answer), touches };
    };
    const whole = await toTheFirst(ADA);
    assert.deepEqual([whole.said.length, whole.said.slice(-90)], [ALL - 1 + 90, notes], "the host's person reads it whole");
    // A guest whose seat begins at a moment, one invited by name from a moment, and one who comes through Miadi.
    for (const [name, who] of Object.entries({ seat: HEDY, name: MARY, relayed: { ...relayed("hedy@github"), "x-miadi-since": SINCE } })) {
      assert.deepEqual(await toTheFirst(who), { said: [...AFTER, ...notes], touches: 2 }, name);
      // An hour from before theirs, asked for by hand, brings no more, and the answer does not say that there is more.
      const early = await ask(who, { from: "2026-12-25T00:00:00.000Z", more: "1" });
      assert.deepEqual([texts(early), early.more, early.earlier.from], [[...AFTER, ...notes], undefined, "2026-12-25T19:01:00.000Z"], name);
      // The link to a message they are not shown is answered as the link to one that does not exist.
      const { presence: _, ...none } = await ask(who, { message: "reply:00000000-0000-4000-8000-000000000999" });
      for (const message of ["take:261225135900", ...[...before, late].map((id) => `reply:${id}`)]) {
        const { presence: __, ...answer } = await ask(who, { message });
        assert.deepEqual(answer, none, `${name}, ${message}`);
      }
      assert.deepEqual(texts(await ask(who, { message: `reply:${after}` })), [...AFTER, ...notes], `${name}: a link to one they are shown opens there, from their first message`);
    }
  });
});

test("a seat reads from the moment Miadi gives, in every door", async () => {
  await within({ says: { "hedy@github": seated(can("start", "start")) } }, async (b) => {
    const { before, late, after } = moreSaid(b);
    const get = async (path, who = HEDY) => (await b.ask(path, who)).status;
    // The messages, with and without the marks, and what they count.
    assert.deepEqual(await b.texts(ORPHEUS, HEDY), AFTER);
    assert.equal((await b.texts(ORPHEUS, ADA)).length, ALL - 1, "the host's person reads it whole");
    const thread = (await b.ask(`/api/thread?include=marks&${at(ORPHEUS)}`, HEDY)).body;
    assert.deepEqual(thread.items.filter((one) => one.kind === "mark").map((one) => one.id), ["m-after"]);
    assert.equal(thread.since, SINCE);
    assert.deepEqual(await b.texts(EPISODE, HEDY), [], "the episode's own conversation, by the same rule");
    // The replies' own list, also when one take or one mark is named.
    const replies = async (more = "") => (await b.ask(`/api/replies?${at(ORPHEUS)}${more}`, HEDY)).body.replies.map((one) => one.text).sort();
    assert.deepEqual(await replies(), AFTER.slice(1).sort());
    assert.deepEqual([await replies("&take=261225135900"), await replies("&mark=m-before"), await replies("&mark=m-after")], [[], [], ["About the second mark."]]);
    // A take's sound, its pictures and its words asked for again.
    for (const [take, shut] of [["261225135900", true], ["261225140100", false]]) {
      const doors = [await get(`/api/captures/audio/${take}.m4a`), await get(`/api/takes/${take}/pictures/1.png?${at(ORPHEUS)}`), (await b.post(`/api/takes/${take}/transcribe`, HEDY, { episode: ORPHEUS })).status];
      assert.deepEqual(doors.map((status) => status === 403), [shut, shut, shut], `${take}: ${doors}`);
    }
    // A reply's voice, each step of its walk, the file on its card, and a thumb on it.
    const doors = async (id) => [...await Promise.all(["audio", "steps/0/audio", "steps/1/audio", "files/0"].map((what) => get(`/api/replies/${id}/${what}`))), (await b.post(`/api/replies/${id}/voice`, HEDY, {})).status, (await b.post(`/api/replies/${id}/feedback`, HEDY, { value: "up" })).status];
    for (const id of [...before, late]) assert.deepEqual(await doors(id), Array(6).fill(403));
    const open = await doors(after);
    assert.equal(open.includes(403), false, String(open));
    // The hour opens the reply. The file on its card goes by a rule, an agreement or a yes, and a seat is none of them (card-files.test.mjs).
    assert.deepEqual(open.slice(0, 4), [200, 200, 200, 404]);
    // A companion is not started for what was said before.
    assert.equal((await b.post("/api/companion/start", HEDY, { episode: ORPHEUS, take: "261225135900" })).status, 403);
    assert.equal((await b.post("/api/companion/start", HEDY, { episode: ORPHEUS, takes: ["261225140100", "261225135900"] })).status, 403);
    assert.equal((await b.post("/api/companion/start", HEDY, { episode: ORPHEUS, take: "261225140100" })).status, 200);
  });
});

test("what the companion is answering from before is not told to a seat", async () => {
  const beat = join(stateDir, `${placeKey(ORPHEUS)}.listening.json`);
  await within({ says: { "hedy@github": seated() } }, async (b) => {
    moreSaid(b);
    writeFileSync(beat, JSON.stringify({ state: "answering", takes: ["261225135900", "261225140100"], marks: ["m-before", "m-after"], at: new Date().toISOString() }));
    const seen = async (path, who) => { const { presence } = (await b.ask(`${path}?${at(ORPHEUS)}`, who)).body; return [presence.state, presence.takes, presence.marks]; };
    for (const path of ["/api/thread", "/api/replies"]) {
      assert.deepEqual(await seen(path, HEDY), ["answering", ["261225140100"], ["m-after"]]);
      assert.deepEqual(await seen(path, { ...relayed("hedy@github"), "x-miadi-since": SINCE }), ["answering", ["261225140100"], ["m-after"]]);
      assert.deepEqual(await seen(path, ADA), ["answering", ["261225135900", "261225140100"], ["m-before", "m-after"]]);
    }
    b.says["hedy@github"] = seated(can("", "use"));
    for (const who of [HEDY, { ...relayed("hedy@github"), "x-miadi-since": SINCE }]) {
      const { presence } = (await b.record(ORPHEUS, who, "&start=0")).body;
      assert.deepEqual([presence.takes, presence.marks], [["261225140100"], ["m-after"]], "nor to whoever just recorded");
    }
    const health = (await b.ask("/api/health", HEDY)).body;
    assert.deepEqual(Object.keys(health), ["success", "build"], "nor what this machine is storing");
  }).finally(() => rmSync(beat, { force: true }));
});

test("a conversation begun after that moment opens whole, and a name opens the past of one conversation for one person", async () => {
  await within({ says: { "hedy@github": seated(can("", "start")), "grace@tail.example": seated(), "mary@tail.example": seated() } }, async (b) => {
    const begun = await b.post("/api/conversations", ADA, { episode: EPISODE, person: "Ada", companion: "orpheus" });
    const place = begun.body.conversation.path;
    assert.equal((await b.record(place, ADA)).status, 200);
    assert.equal((await b.texts(place, HEDY)).length, 1);
    assert.equal("since" in (await b.ask(`/api/thread?${at(place)}`, ADA)).body, false);
    // By name: from the start, or from an hour earlier than the seats' moment. It opens that conversation and no other.
    const folder = join(b.chronicleRoot, ORPHEUS);
    invitePerson(folder, { login: "grace@tail.example", name: "Grace" });
    assert.equal((await b.texts(ORPHEUS, GRACE)).length, 3);
    assert.deepEqual(await b.texts(EPISODE, GRACE), []);
    assert.deepEqual(await b.texts(ORPHEUS, HEDY), ["To Orpheus, after.", "An answer"], "her name opens nothing to another person");
    invitePerson(folder, { login: "mary@tail.example", name: "Mary", since: "2026-12-25T18:58:30.000Z" });
    assert.equal((await b.texts(ORPHEUS, MARY)).length, 3, "the hour by a name stays as it was set");
  });
  assert.equal(sinceOf([{ since: "2026-12-25T18:00:00.000Z" }, {}], SINCE), SINCE);
  assert.equal(sinceOf([{ since: "2026-12-25T20:00:00.000Z" }, {}], SINCE), "2026-12-25T20:00:00.000Z");
  const answers = [{ kind: "reply", mark: { id: "m-1" }, at: "2026-12-25T21:00:00.000Z" }];
  assert.deepEqual([shownTo({ since: SINCE }, answers), shownTo({ since: SINCE }, answers, [{ kind: "mark", id: "m-1", at: SINCE }])], [[], answers]);
});

test("whom Miadi lets read by a seat alone reads from its moment there too", async () => {
  await within({}, async (b) => {
    const { before, late, after } = moreSaid(b);
    const seat = { ...relayed("hedy@github"), "x-miadi-since": SINCE };
    const texts = async (query, who = seat) => (await b.ask(`/api/thread?${query}`, who)).body.items.map((one) => one.text ?? one.id);
    assert.deepEqual(await texts(at(ORPHEUS)), AFTER);
    assert.deepEqual(await texts(at(EPISODE)), []);
    assert.deepEqual(await texts(`${at(EPISODE)}&ceremony=${ROOT}`), AFTER, "the conversations of one ceremony");
    assert.deepEqual((await texts(`${at(EPISODE)}&ceremony=${ROOT}&include=marks`)).filter((one) => one.startsWith("Mark")), ["Mark m-after"]);
    assert.equal((await texts(`${at(EPISODE)}&ceremony=${ROOT}`, relayed("ada@tail.example"))).length, ALL - 1, "a writer, whom Miadi sends no moment for");
    assert.deepEqual((await b.ask(`/api/replies?${at(ORPHEUS)}`, seat)).body.replies.map((one) => one.text).sort(), AFTER.slice(1).sort());
    for (const id of [...before, late]) for (const what of ["audio", "steps/0/audio"]) assert.equal((await b.ask(`/api/replies/${id}/${what}`, seat)).status, 403);
    assert.equal((await b.post(`/api/replies/${before[0]}/feedback`, seat, { value: "up" })).status, 403);
    assert.equal((await b.ask(`/api/replies/${after}/audio`, seat)).status, 200);
    for (const path of [`/api/takes/261225140100/pictures/1.png?${at(ORPHEUS)}`, "/api/captures/audio/261225140100.m4a", `/api/replies/${after}/files/0`, "/api/episodes", "/api/conversations/open", `/api/conversations?${at(EPISODE)}`]) assert.equal((await b.ask(path, seat)).status, 403, path);
    // A name there keeps its own hour, and a limit on somebody's name holds for the seated too.
    invitePerson(join(b.chronicleRoot, ORPHEUS), { login: "hedy@github", name: "Hedy", since: "2026-12-25T18:58:30.000Z" });
    assert.equal((await texts(at(ORPHEUS))).length, ALL - 1);
    invitePerson(join(b.chronicleRoot, ORPHEUS), { login: "irene@tail.example", name: "Irene", since: "2026-12-25T19:05:30.000Z" });
    assert.deepEqual(await texts(at(ORPHEUS), { ...relayed("grace@tail.example"), "x-miadi-since": SINCE }), []);
  });
  assert.equal(requester({ "x-miadi-since": SINCE }).since, undefined, "nobody passed it on");
  assert.equal(requester({ ...ADA, "x-miadi-since": SINCE }).since, undefined);
  assert.equal(requester({ ...RELAY, "x-miadi-since": "soon" }).since, undefined);
});
