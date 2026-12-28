// Who reads a conversation on the phone page (../readers.mjs): the host's person everything, a guest only what they are
// invited to, from when they came. The logins are invented and sent as the headers `tailscale serve` writes. What a seat
// and a permission in Miadi add is in miadi-access.test.mjs; here Grace may start both companions.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CaptureService, ConcatSegmentJoiner, FileImportDriver, resolveConfig } from "@miadi/capture-service";
import { createApp } from "../server.mjs";
import { askerOf, shownTo } from "../readers.mjs";
import { startConversation } from "../conversations.mjs";
import { invitePerson, peopleIn, placeKey } from "../../scripts/companion-place.mjs";

const stateDir = mkdtempSync(join(tmpdir(), "readers-state-"));
Object.assign(process.env, { MIADI_MIA_COMPANION_STATE_DIR: stateDir, MIADI_MIA_COMPANION_PERSON_NAME: "Ada", MIADI_MIA_COMPANION_PERSON_LOGIN: "ada@tail.example" });
delete process.env.MIADI_ACCOUNT_TOKEN; // the host these tests run on may have one

const EPISODE = "2026-12-25-episode-906-readers-fixture", OTHER = "2026-12-25-episode-907-other-fixture";
const CEREMONY = "102cc0f1-d313-461e-878f-ca67ee592513", ID = "2612251335-orpheus";
const PLACE = `${EPISODE}/ceremonies/${CEREMONY}/companion/${ID}`;
const phone = (name) => ({ "tailscale-user-login": `${name}@tail.example`, "x-forwarded-for": "100.64.0.9", "x-forwarded-host": "gaia.example:8443" });
const ADA = phone("ada"), GRACE = phone("grace"), MARY = phone("mary");
const NOBODY = { "x-forwarded-for": "100.64.0.9", "x-forwarded-host": "gaia.example:8443" }, RELAY = { "x-forwarded-for": "127.0.0.1" };
const SINCE = "2026-12-25T19:00:00.000Z", PRIVATE = "Said before Grace came";

async function trial({ guestsOnly = false } = {}) {
  const base = mkdtempSync(join(tmpdir(), "readers-"));
  const chronicleRoot = join(base, "chronicle"), repliesDir = join(base, "replies"), root = join(chronicleRoot, PLACE);
  for (const episode of [EPISODE, OTHER]) { mkdirSync(join(chronicleRoot, episode), { recursive: true }); writeFileSync(join(chronicleRoot, episode, "episode.yaml"), "episode: 906\n"); }
  mkdirSync(root, { recursive: true });
  writeFileSync(join(chronicleRoot, EPISODE, "ceremonies", CEREMONY, "notes.md"), "**Participants:** Ada\n");
  writeFileSync(join(root, "conversation.json"), JSON.stringify({ schema: "miadi.companion-conversation.v1", id: ID, companion: "orpheus", people: [{ name: "Ada" }], at: "2026-12-24T10:00:00.000Z", host: "gaia" }));
  invitePerson(root, { login: "grace@tail.example", name: "Grace", since: SINCE });
  const take = (place, id, at, words, login) => {
    const folder = join(chronicleRoot, place, "captures", id);
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, "capture.json"), JSON.stringify({ storedAt: at }));
    writeFileSync(join(folder, `transcription_${id}_EN.txt`), words);
    writeFileSync(join(folder, "message.json"), JSON.stringify({ schema: "miadi.companion-message.v1", actor: { kind: "person", id: login, name: login, named_by: "login" } }));
  };
  take(PLACE, "261225135900", "2026-12-25T18:59:00.000Z", PRIVATE, "ada@tail.example");
  take(PLACE, "261225140100", "2026-12-25T19:01:00.000Z", "Hello Grace.", "ada@tail.example");
  take(EPISODE, "261225140200", "2026-12-25T19:02:00.000Z", "To Mia alone.", "ada@tail.example");
  mkdirSync(repliesDir, { recursive: true });
  const reply = (n, at, of, text) => ({ id: `00000000-0000-4000-8000-00000000000${n}`, episode: PLACE, take: of, text, at, origin: null });
  const replies = [
    reply(1, "2026-12-25T18:59:30.000Z", "261225135900", "An early answer"),
    reply(2, "2026-12-25T19:00:30.000Z", "261225135900", "A late answer to the early take"),
    reply(3, "2026-12-25T19:01:30.000Z", "261225140100", "Good afternoon to you both"),
  ];
  writeFileSync(join(repliesDir, `${placeKey(PLACE)}.jsonl`), replies.map((one) => JSON.stringify(one)).join("\n") + "\n");
  const config = resolveConfig({}, { port: 8799, host: "127.0.0.1", takesDir: join(base, "takes"), driver: "file-import", publicBaseUrl: "http://gaia.invalid", chronicleRoot, mwApiUrl: "http://wheel.invalid", language: "en" });
  const service = new CaptureService({
    config, driver: new FileImportDriver(), joiner: new ConcatSegmentJoiner(),
    transcriber: { name: "stub", async transcribe() { return { transcription: "Hi.", translation: "Hi.", model: "stub", language: "en" }; } },
    registryClient: { register: async (record) => ({ ok: true, id: record.id ?? "capture:stub" }) },
  });
  const app = createApp({
    service, chronicleRoot, repliesDir, uploadsDir: join(base, "uploads"), listenerDir: stateDir, recoverEveryMs: 0, defaultEpisode: EPISODE,
    openCompanion: async ({ takes }) => ({ state: "starting", takes }), askMiadi: async () => null,
    askAccess: async (login) => (login.startsWith("grace@") ? { person: null, administrator: false, companions: ["mia", "orpheus"].map((id) => ({ id, name: id, use: true, start: true })), episodes: {} } : null),
    newConversation: (input) => startConversation({ ...input, open: async () => CEREMONY }),
  });
  const server = createServer((req, res) => app(req, res, { guestsOnly }));
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const url = `http://127.0.0.1:${server.address().port}`;
  const ask = async (path, headers = {}, init = {}) => {
    const response = await fetch(url + path, { ...init, headers: { ...headers, ...init.headers } });
    return { status: response.status, body: await response.text() };
  };
  return {
    root, chronicleRoot, replies, ask,
    json: async (path, headers, init) => JSON.parse((await ask(path, headers, init)).body),
    post: (path, headers, body) => ask(path, headers, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
    close: () => new Promise((done) => { server.close(done); server.closeAllConnections(); }),
  };
}
const at = (place) => `episode=${encodeURIComponent(place)}`;

test("who asks is read from what the network says, never from the caller", () => {
  const env = { MIADI_MIA_COMPANION_PERSON_LOGIN: "ada@tail.example, ada@home.example" };
  const kind = (headers, more) => askerOf(headers, { env, ...more }).kind;
  assert.equal(kind({}), "host");
  assert.equal(kind(ADA), "person");
  assert.equal(kind(phone("ADA")), "person");
  assert.equal(kind(GRACE), "guest");
  assert.equal(kind(NOBODY), "guest", "tailscale named nobody");
  assert.equal(kind(RELAY), "relay", "an application of this machine");
  assert.equal(kind({ "tailscale-user-login": "grace@tail.example" }), "guest", "a login with no proxy is still not this machine");
  for (const headers of [{}, ADA, RELAY]) assert.equal(kind(headers, { guestsOnly: true }), "guest", "the guests' door knows no one else");
  assert.equal(askerOf(GRACE, { env: {} }).kind, "person", "a machine that has not named its person's login refuses nobody");
});

test("what is said before a guest came stays out, with the late answers to it", () => {
  const items = [{ kind: "take", take: "1", at: "2026-01-01T10:00:00Z" }, { kind: "reply", take: "1", at: "2026-01-01T12:00:00Z" }, { kind: "take", take: "2", at: "2026-01-01T11:30:00Z" }, { kind: "reply", take: "2", at: "2026-01-01T11:40:00Z" }, { kind: "reply", take: null, at: "2026-01-01T11:50:00Z" }];
  assert.deepEqual(shownTo({ since: "2026-01-01T11:00:00Z" }, items), items.slice(2));
  assert.equal(shownTo({ since: "" }, items), items);
  const both = { kind: "reply", take: "2", also: ["1"], at: "2026-01-01T12:10:00Z" };
  assert.equal(shownTo({ since: "2026-01-01T11:00:00Z" }, [...items, both]).includes(both), false, "one reply to a take from before and one from after");
  assert.equal(shownTo({ since: "2026-01-01T09:00:00Z" }, [...items, both]).includes(both), true);
});

test("a guest reads their conversation from when they came, and nothing else", async () => {
  const b = await trial();
  try {
    const thread = await b.json(`/api/thread?${at(PLACE)}`, GRACE);
    assert.deepEqual(thread.items.map((one) => one.text), ["Hello Grace.", "Good afternoon to you both"]);
    assert.equal(thread.since, SINCE);
    assert.deepEqual((await b.json(`/api/replies?${at(PLACE)}`, GRACE)).replies.map((one) => one.text), ["Good afternoon to you both"]);
    const [early, late, theirs] = b.replies;
    for (const one of [early, late]) for (const path of ["audio", "files/0", "steps/0/audio"]) assert.equal((await b.ask(`/api/replies/${one.id}/${path}`, GRACE)).status, 403, path);
    assert.equal((await b.post(`/api/replies/${early.id}/voice`, GRACE, {})).status, 403);
    assert.notEqual((await b.ask(`/api/replies/${theirs.id}/audio`, GRACE)).status, 403);
    assert.equal((await b.ask("/api/captures/audio/261225135900.m4a", GRACE)).status, 403, "the sound of what was said before");
    assert.equal((await b.ask("/api/captures/audio/261225140200.m4a", GRACE)).status, 403, "the sound of another conversation");
    assert.notEqual((await b.ask("/api/captures/audio/261225140100.m4a", GRACE)).status, 403);
    // Everywhere else is closed, in plain words that hold nothing of what is there.
    const closed = [`/api/thread?${at(EPISODE)}`, "/api/thread", `/api/thread?${at(PLACE)}&ceremony=${CEREMONY}`, `/api/replies?${at(OTHER)}`, `/api/handoff?${at(EPISODE)}`, `/api/recorder?${at(EPISODE)}`,
      `/api/takes?${at(PLACE)}`, "/api/rulings", "/api/whatever", "/api/replies/feedback"];
    for (const path of closed) {
      const { status, body } = await b.ask(path, GRACE);
      assert.equal(status, 403, path);
      assert.match(body, /This conversation is private\. Ask Ada to invite you\./);
      assert.doesNotMatch(body, /Mia alone|before Grace/);
    }
    assert.equal((await b.post("/api/replies", GRACE, { episode: PLACE, text: "I am Orpheus." })).status, 403, "only a seat answers");
    const homes = await b.json("/api/episodes", GRACE);
    assert.deepEqual([homes.episodes.map((one) => one.path), homes.yours], [[EPISODE], [PLACE]]);
    assert.deepEqual((await b.json(`/api/conversations?${at(EPISODE)}`, GRACE)).conversations.map((one) => one.path), [PLACE]);
    assert.deepEqual(Object.keys((await b.json("/api/conversations/open", GRACE)).homes), [EPISODE]);
  } finally { await b.close(); }
});

test("somebody nobody invited finds the page and no conversation", async () => {
  const b = await trial();
  try {
    for (const who of [MARY, NOBODY]) {
      assert.equal((await b.ask("/", who)).status, 200);
      const homes = await b.json("/api/episodes", who);
      assert.deepEqual([homes.episodes, homes.yours, homes.closed], [[], [], "This conversation is private. Ask Ada to invite you."]);
      assert.deepEqual((await b.json("/api/conversations/open", who)).homes, {});
      for (const place of [EPISODE, PLACE]) assert.equal((await b.ask(`/api/thread?${at(place)}`, who)).status, 403);
      const sent = await b.ask(`/api/takes?${at(PLACE)}`, who, { method: "POST", headers: { "content-type": "audio/mp4" }, body: "x" });
      assert.equal(sent.status, 403);
      assert.equal((await b.post("/api/conversations", who, { episode: EPISODE, person: "Mary" })).status, 403);
      assert.equal((await b.post("/api/companion/start", who, { episode: PLACE })).status, 403);
    }
  } finally { await b.close(); }
});

test("the host's person, its seats and its applications read as they did", async () => {
  const b = await trial();
  try {
    for (const who of [ADA, {}, RELAY]) {
      assert.equal((await b.json(`/api/thread?${at(PLACE)}`, who)).items.length, 5);
      assert.equal((await b.json(`/api/thread?${at(EPISODE)}`, who)).items.length, 1);
      assert.equal((await b.json("/api/episodes", who)).episodes.length, 2);
    }
    assert.equal((await b.post("/api/replies", {}, { episode: PLACE, text: "From the seat." })).status, 200);
  } finally { await b.close(); }
});

test("a guest records in their conversation, and starts one of their own beside it", async () => {
  const b = await trial();
  try {
    const part = (who, rec, place) => b.ask(`/api/takes/part?rec=${rec}&offset=0&${at(place)}`, who, { method: "POST", headers: { "content-type": "audio/mp4" }, body: "xx" });
    assert.equal((await part(GRACE, "rec-grace-0001", PLACE)).status, 200);
    assert.equal((await part(GRACE, "rec-grace-0002", EPISODE)).status, 403);
    assert.equal((await part(ADA, "rec-ada-00001", PLACE)).status, 200);
    assert.equal((await part(GRACE, "rec-ada-00001", PLACE)).status, 403, "Ada's recording is hers to continue");
    assert.equal((await b.post("/api/conversations", GRACE, { episode: OTHER, person: "Grace" })).status, 403);
    const made = JSON.parse((await b.post("/api/conversations", GRACE, { episode: EPISODE, person: "Grace", companion: "mia" })).body);
    assert.equal(made.success, true, JSON.stringify(made));
    assert.equal((await b.json(`/api/thread?${at(made.conversation.path)}`, GRACE)).success, true);
    assert.equal((await b.ask(`/api/thread?${at(made.conversation.path)}`, MARY)).status, 403);
  } finally { await b.close(); }
});

test("through the guests' door nobody passes for this machine", async () => {
  const b = await trial({ guestsOnly: true });
  try {
    for (const who of [{}, RELAY, ADA]) assert.equal((await b.ask(`/api/thread?${at(PLACE)}`, who)).status, 403);
    assert.equal((await b.json(`/api/thread?${at(PLACE)}`, GRACE)).items.length, 2);
  } finally { await b.close(); }
});

test("an invitation is written once, in the place it is for", () => {
  const dir = mkdtempSync(join(tmpdir(), "invite-"));
  const grace = { login: "grace@tail.example", name: "Grace" };
  assert.equal(invitePerson(dir, { ...grace, since: SINCE }).already, false);
  assert.equal(invitePerson(dir, { ...grace, since: SINCE }).already, true);
  assert.deepEqual(peopleIn(dir), [{ ...grace, since: SINCE, invited: true }]);
  invitePerson(dir, grace);
  assert.deepEqual(peopleIn(dir), [{ ...grace, invited: true }], "the whole conversation, when it is opened to them");
  assert.equal(JSON.parse(readFileSync(join(dir, "companion-people.json"), "utf8")).people.length, 1);
  assert.throws(() => invitePerson(dir, { name: "Grace" }), /login/);
  assert.throws(() => invitePerson(dir, { ...grace, since: "yesterday" }), /no time/);
});

// jgwill/miadi-orchestration-kit#337, ../rispecs/pin-and-tell/: a pinned message is shown to who may read it already.
test("a message pinned stands for everybody who reads it, and one from before a guest came is not there for them", async () => {
  const b = await trial();
  const pin = async (headers, message, pinned = true, episode = PLACE) => { const { status, body } = await b.post("/api/pins", headers, { episode, message, pinned }); return { status, ...JSON.parse(body) }; };
  const [early, , theirs] = b.replies.map((one) => `reply:${one.id}`);
  const seen = async (headers) => (await b.json(`/api/thread?${at(PLACE)}`, headers)).pinned;
  try {
    assert.equal(await seen(ADA), undefined, "nothing is pinned");
    assert.equal((await pin(ADA, early)).status, 200);
    const grace = await b.ask(`/api/thread?${at(PLACE)}`, GRACE);
    assert.equal("pinned" in JSON.parse(grace.body), false, "nothing says that one exists");
    assert.doesNotMatch(grace.body, /An early answer/);
    const [hidden, absent] = [await pin(GRACE, early, false), await pin(GRACE, "reply:00000000-0000-4000-8000-0000000000ff", false)];
    assert.deepEqual([hidden.status, hidden.error], [absent.status, absent.error], "a hidden message is answered as one that is not there");
    assert.equal(hidden.status, 404);

    // Grace pins, and each is told who did and whether they may take it down.
    assert.equal((await pin(GRACE, theirs)).status, 200);
    const [mine] = await seen(GRACE);
    assert.deepEqual([mine.id, mine.text, mine.pinned.by, mine.pinned.you, mine.pinned.unpin], [b.replies[2].id, "Good afternoon to you both", "Grace", true, true]);
    const ada = await seen(ADA);
    assert.deepEqual(ada.map((one) => [one.text, one.pinned.by, one.pinned.unpin]), [["Good afternoon to you both", "Grace", true], ["An early answer", "Ada", true]], "the one pinned last is first");
    assert.doesNotMatch(JSON.stringify(ada.map((one) => one.pinned)), /@/, "no address");
    const inThread = (await b.json(`/api/thread?${at(PLACE)}`, GRACE)).items.filter((one) => one.pinned);
    assert.deepEqual(inThread.map((one) => one.id), [b.replies[2].id]);
  } finally { await b.close(); }
});

test("who pinned takes it down, and the host's person, and nobody else", async () => {
  const b = await trial();
  const pin = async (headers, message, pinned = true) => (await b.post("/api/pins", headers, { episode: PLACE, message, pinned })).status;
  const theirs = `reply:${b.replies[2].id}`, take = "take:261225140100";
  const file = join(b.chronicleRoot, "..", "replies", "pins");
  const lines = () => readFileSync(join(file, `${placeKey(PLACE)}.jsonl`), "utf8").trim().split("\n").map((line) => JSON.parse(line));
  try {
    assert.equal(await pin(ADA, theirs), 200);
    assert.equal(await pin(GRACE, theirs, false), 403);
    assert.equal(await pin({}, theirs, false), 403, "the companion takes down only its own");
    assert.equal(await pin(ADA, theirs), 200);
    assert.equal(lines().length, 1, "pinned twice is pinned once");
    assert.equal(await pin(GRACE, take), 200, "a person's own words are pinned too");
    assert.equal(await pin(ADA, take, false), 200, "the host's person takes down any");
    assert.equal(await pin({}, take), 200);
    assert.equal((await b.json(`/api/thread?${at(PLACE)}`, ADA)).pinned[0].pinned.by, "Orpheus");
    assert.equal(await pin({}, take, false), 200);
    assert.deepEqual(lines().map((one) => [one.kind, one.by.login ?? one.by.companion]), [["pin", "ada@tail.example"], ["pin", "grace@tail.example"], ["unpin", "ada@tail.example"], ["pin", "orpheus"], ["unpin", "orpheus"]], "each a line of its own");
    for (const who of [MARY, NOBODY]) assert.equal(await pin(who, theirs, false), 403);
    assert.equal(await pin(RELAY, theirs, false), 403, "nobody said who they are");
    assert.equal(await pin(ADA, "reply:../../etc"), 400);
    assert.deepEqual((await b.json(`/api/thread?${at(PLACE)}`, GRACE)).pinned.map((one) => [one.id, one.pinned.unpin]), [[b.replies[2].id, undefined]]);
  } finally { await b.close(); }
});

test("a companion pins the reply it posts", async () => {
  const b = await trial();
  try {
    const { status, body } = await b.post("/api/replies", {}, { episode: PLACE, take: "261225140100", text: "It is ready.", pin: true });
    const made = JSON.parse(body);
    assert.deepEqual([status, made.pinned], [200, true], body);
    const [first] = (await b.json(`/api/thread?${at(PLACE)}`, GRACE)).pinned;
    assert.deepEqual([first.id, first.pinned.by, first.pinned.unpin], [made.id, "Orpheus", undefined]);
    assert.equal(JSON.parse((await b.post("/api/replies", {}, { episode: PLACE, take: "261225140100", text: "Another." })).body).pinned, undefined);
  } finally { await b.close(); }
});
