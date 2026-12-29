// Two people with Mia in one episode, each in a ceremony (Episode 587, take 261216065021). The first tests
// run the service alone; the last runs the real page in WebKit and is skipped without Playwright.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { CaptureService, ConcatSegmentJoiner, FileImportDriver, resolveConfig } from "@miadi/capture-service";
import { createApp, StudioRegistry } from "../server.mjs";
import { openSeat } from "../companion-start.mjs";
import { openCeremony, startConversation } from "../conversations.mjs";

const stateDir = mkdtempSync(join(tmpdir(), "mia-conversations-state-"));
process.env.MIADI_MIA_COMPANION_STATE_DIR = stateDir;
process.env.MIADI_DECISIONS_DIR = join(stateDir, "decisions"); // a fixture's take is not one the models learn from
// The runner writes to the ledger a model names, whatever that folder is: until 2026-12-23 each run of this file left
// three lines of the fixture's takes in the host's own next-act and keep-posted ledgers, and asked the engine for them.
process.env.MIADI_MIA_DECIDE = "0";
// No value of the host these tests run on names a companion's node.
process.env.MIADI_ETC = "/nonexistent";
delete process.env.MIADI_ORPHEUS_PERSON;
process.env.MIADI_KEEP_POSTED = "off";
process.env.MIADI_MIA_COMPANION_PERSON_NAME = "Ada";
const { createConversation, folderOf, homeId, listCompositions, listConversations, parsePlace, placeAt, placeKey, readConversation, seatNumber } = await import("../../scripts/companion-place.mjs");
const { canvasContext, commitLine, composeWake, findEpisode, formatWake, personName, relatedCard, scanWorktree } = await import("../../scripts/mia-listen.mjs");
const { companionSeats, wakePrompt } = await import("../../scripts/companion-wake.mjs");
const { exchangeIn, keepRecords, participationLine, readExchange, replyRecord, seatParticipation, takeRecord } = await import("../../scripts/companion-exchange.mjs");
const { join: join_ } = await import("../../scripts/companion-participation.mjs");
const { COMPANIONS } = await import("../../scripts/companions.mjs");

process.env.MIADI_LAND_FILES = "off"; // the host's own command commits nothing of a fixture, and a wake prints its commit line
const EPISODE = "2026-12-16-episode-903-conversations-fixture";
const OWN = "102cc0f1-d313-461e-878f-ca67ee592513";
const THEIRS = "7f0c1a52-0a37-4a5e-9a39-3d8a4a1f2b11";
const AT = new Date(2026, 11, 16, 10, 4);
const WAV = (() => {
  const data = Buffer.alloc(3200), head = Buffer.alloc(44);
  for (let at = 0; at < data.length; at += 2) data.writeInt16LE(Math.round(8000 * Math.sin(at / 4)), at); // a tone: without sound, the page asks first
  head.write("RIFF", 0); head.writeUInt32LE(36 + data.length, 4); head.write("WAVEfmt ", 8);
  head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22); head.writeUInt32LE(8000, 24);
  head.writeUInt32LE(16000, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34); head.write("data", 36); head.writeUInt32LE(data.length, 40);
  return Buffer.concat([head, data]);
})();

async function bridge({ words = "Hello Mia.", open = async () => THEIRS, voice, links } = {}) {
  const base = mkdtempSync(join(tmpdir(), "phone-conversations-"));
  const chronicleRoot = join(base, "chronicle");
  const root = join(chronicleRoot, EPISODE);
  mkdirSync(join(root, "ceremonies", OWN), { recursive: true });
  writeFileSync(join(root, "episode.yaml"), "episode: 903\n");
  writeFileSync(join(root, "ceremonies", OWN, "notes.md"), "What Ada said in her ceremony.\n");
  // The studio is the chronicle's neighbour, in the same repository.
  const piece = join(base, "miadi-studio", "aureon", "ava900");
  mkdirSync(piece, { recursive: true });
  writeFileSync(join(piece, "composition.json"), JSON.stringify({ title: "Ava 900", key: "D minor", notes: "For the drum.", updated: AT.toISOString(), clips: [{ filename: "261216100000.m4a", label: "first hum" }] }));
  writeFileSync(join(piece, "theme.mid"), "MThd");
  const config = resolveConfig({}, {
    port: 8799, host: "127.0.0.1", takesDir: join(base, "takes"), driver: "file-import",
    publicBaseUrl: "http://gaia.invalid", chronicleRoot, mwApiUrl: "http://wheel.invalid", language: "en",
  });
  const registered = [];
  const parts = {
    driver: new FileImportDriver(), joiner: new ConcatSegmentJoiner(),
    transcriber: { name: "stub", async transcribe() { return { transcription: words, translation: words, model: "stub", language: "en" }; } },
    registryClient: new StudioRegistry({ register: async (record) => { registered.push(record); return { ok: true, id: record.id ?? "capture:stub" }; } }),
  };
  const service = new CaptureService({ config, ...parts });
  const studio = new CaptureService({ config: { ...config, chronicleRoot: base }, ...parts });
  const started = [];
  const app = createApp({
    service, studio, chronicleRoot, uploadsDir: join(base, "uploads"), repliesDir: join(base, "replies"), listenerDir: stateDir, recoverEveryMs: 0, ...(voice ? { voice } : {}), ...(links ? { links } : {}),
    openCompanion: async ({ folder, takes }) => { started.push({ folder, takes }); return { state: "starting", takes }; },
    newConversation: (input) => startConversation({ ...input, open, at: AT }),
  });
  const server = createServer(app);
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const url = `http://localhost:${server.address().port}`;
  const json = async (path, init) => { const response = await fetch(url + path, init); return { status: response.status, ...(await response.json()) }; };
  return {
    base, chronicleRoot, root, url, started, json, piece, registered,
    post: (path, body) => json(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
    send: (episode) => json(`/api/takes?episode=${encodeURIComponent(episode)}`, { method: "POST", headers: { "content-type": "audio/wav" }, body: WAV }),
    close: () => new Promise((done) => { server.close(done); server.closeAllConnections(); }),
  };
}

test("a conversation is named by its path, and a path that is not one is an episode or nothing", () => {
  const path = `${EPISODE}/ceremonies/${THEIRS}/companion/2612161004-mia`;
  assert.deepEqual(parsePlace(path), { episode: EPISODE, ceremony: THEIRS, conversation: "2612161004-mia" });
  assert.equal(placeKey(path), `${THEIRS}.2612161004-mia`);
  assert.equal(placeKey(EPISODE), EPISODE);
  for (const bad of [EPISODE, `${path}/captures`, `${EPISODE}/ceremonies/../companion/2612161004-mia`, `${EPISODE}/ceremonies/${THEIRS}/companion/p1.jsonl`, "", null]) assert.equal(parsePlace(bad), null);
});

test("another person starts a conversation: their take, their words and their seat stay beside the episode's", async () => {
  const b = await bridge();
  try {
    const made = await b.post("/api/conversations", { episode: EPISODE, person: "  Grace " });
    assert.equal(made.success, true, JSON.stringify(made));
    const path = `${EPISODE}/ceremonies/${THEIRS}/companion/2612161004-mia`;
    assert.deepEqual(made.conversation, { path, id: "2612161004-mia", ceremony: THEIRS, companion: { id: "mia", name: "Mia" }, people: ["Grace"] });
    const folder = join(b.chronicleRoot, path);
    assert.deepEqual(JSON.parse(readFileSync(join(folder, "conversation.json"), "utf8")).room, { kind: "episode", episode: EPISODE, ceremony: THEIRS });
    assert.deepEqual(b.started, [], "starting a conversation starts no seat");
    const listed = await b.json(`/api/conversations?episode=${EPISODE}`);
    assert.deepEqual(listed.conversations.map((one) => [one.path, one.people]), [[EPISODE, []], [path, ["Grace"]]]);

    const theirs = await b.send(path);
    assert.equal(theirs.success, true, JSON.stringify(theirs));
    assert.deepEqual(b.started, [{ folder: path, takes: [theirs.take] }], "the take brings that conversation's seat");
    assert.equal(existsSync(join(b.root, "captures")), false, "nothing lands in the episode's own captures");
    const message = JSON.parse(readFileSync(join(folder, "captures", theirs.take, "message.json"), "utf8"));
    assert.deepEqual(message.payload.room, { kind: "episode", episode: EPISODE, ceremony: THEIRS });
    assert.deepEqual(message.payload.companion, { id: "mia", conversation: "2612161004-mia" });
    assert.equal(message.payload.voice.transcript.language, "en");
    const thread = async (episode) => (await b.json(`/api/thread?episode=${encodeURIComponent(episode)}`)).items.map((item) => item.take);
    assert.deepEqual([await thread(path), await thread(EPISODE)], [[theirs.take], []]);

    // Mia answers there, and a thumb stays with the answer. (The first live trial's reply was refused.)
    const said = await b.post("/api/replies", { episode: path, take: theirs.take, text: "I hear you, Grace." });
    assert.equal(said.success, true, JSON.stringify(said));
    const replies = async (episode) => (await b.json(`/api/replies?episode=${encodeURIComponent(episode)}`)).replies;
    assert.equal((await b.post(`/api/replies/${said.id}/feedback`, { value: "up" })).success, true);
    assert.deepEqual((await replies(path)).map((one) => [one.text, one.feedback]), [["I hear you, Grace.", "up"]]);
    assert.deepEqual(await replies(EPISODE), []);

    // The listener started in that folder hears it, and the episode's does not.
    const place = findEpisode(folder);
    assert.deepEqual([place.root, place.folder, place.home, place.number], [folder, path, b.root, 903]);
    const [take] = scanWorktree(place.root, place.folder);
    assert.equal(take.ok, true, take.blocker);
    assert.deepEqual(scanWorktree(b.root, EPISODE), []);
    const participation = { participation_id: `${THEIRS}/p1`, ceremony_id: THEIRS, session_id: "s" };
    assert.equal(exchangeIn(folder, participation.participation_id), "p1.jsonl");
    assert.equal(exchangeIn(b.root, participation.participation_id), `ceremonies/${THEIRS}/companion/p1.jsonl`);
    keepRecords(folder, participation.participation_id, [takeRecord(folder, take, participation, { via: "listener" })]);
    assert.equal(existsSync(join(folder, "p1.jsonl")), true);
    const wake = await composeWake(place, { settleMs: 0 });
    const text = readFileSync(wake.wake.file, "utf8");
    assert.match(text, /NEW TAKE FROM GRACE · episode 903 .*, conversation 2612161004-mia/);
    assert.match(text, new RegExp(`This conversation is Grace's with Mia, in ceremony ${THEIRS}`));
    assert.doesNotMatch(text, /What Ada said/, "another person's ceremony is not read out here");
    assert.ok(text.includes(`--episode "${folder}"`), "the reply goes back to this conversation");
    assert.match(wakePrompt(wake.wake, place), /FROM GRACE in episode 903, conversation 2612161004-mia/);
    assert.equal(personName(), "Ada", "the host's person is unchanged after it");
    assert.match(formatWake({ ...place, git: { upstream: "origin/main" } }, [take]), /add -- .*conversation\.json/);
    assert.match(commitLine(findEpisode(b.root), { ...take, source: "origin/main" }), /Committed: yes/);

    // The episode's own conversation goes on as before.
    const own = await b.send(EPISODE);
    assert.equal(existsSync(join(b.root, "captures", own.take, "capture.json")), true);
    assert.deepEqual(await thread(EPISODE), [own.take]);
    assert.deepEqual(listConversations(b.root).map((one) => one.id), ["2612161004-mia"]);

    // The host's one canvas may be another person's, so this conversation's wake never asks for it.
    let asked = 0;
    const hub = createServer((req, res) => { asked += 1; res.end(JSON.stringify({ doc: null })); });
    await new Promise((done) => hub.listen(0, "127.0.0.1", done));
    const env = { STATELOOM_BRIDGE_URL: `http://127.0.0.1:${hub.address().port}` };
    assert.deepEqual(await canvasContext(env, { episode: folder }), []);
    assert.equal(asked, 0);
    await canvasContext(env, { episode: b.root });
    assert.equal(asked, 1);
    hub.close();

    // Closed, it leaves the list and stays readable.
    const record = join(folder, "conversation.json");
    writeFileSync(record, JSON.stringify({ ...JSON.parse(readFileSync(record, "utf8")), closed_at: AT.toISOString() }));
    assert.deepEqual(listConversations(b.root), []);
    assert.deepEqual(await thread(path), [theirs.take, theirs.take]);
  } finally { await b.close(); }
});

test("a conversation with Orpheus: its own seat, its own voice, and a wake that says who answers", async () => {
  const voiced = [];
  const b = await bridge({ voice: { render: async (asked) => { voiced.push(asked); return Buffer.from("mp3"); } } });
  try {
    const made = await b.post("/api/conversations", { episode: EPISODE, person: "Grace", companion: "orpheus" });
    const path = `${EPISODE}/ceremonies/${THEIRS}/companion/2612161004-orpheus`;
    assert.deepEqual(made.conversation, { path, id: "2612161004-orpheus", ceremony: THEIRS, companion: { id: "orpheus", name: "Orpheus" }, people: ["Grace"] });
    const listed = await b.json(`/api/conversations?episode=${EPISODE}`);
    assert.deepEqual(listed.companions.map((one) => one.name), ["Mia", "Orpheus"]);
    assert.deepEqual(listed.conversations.map((one) => one.companion.name), ["Mia", "Orpheus"]);

    const sent = await b.send(path);
    const folder = join(b.chronicleRoot, path);
    assert.deepEqual(JSON.parse(readFileSync(join(folder, "captures", sent.take, "message.json"), "utf8")).payload.companion, { id: "orpheus", conversation: "2612161004-orpheus" });
    const place = findEpisode(folder);
    const wake = readFileSync((await composeWake(place, { settleMs: 0 })).wake.file, "utf8");
    assert.match(wake, /This conversation is Grace's with Orpheus/);
    assert.match(wake, /Turn budget \(orpheus-companion skill\)/);
    assert.match(wake, /can voice it as Orpheus:/);
    assert.doesNotMatch(wake, /\bMIA\b|as Mia|with Mia/);

    const origin = { user: "u", host: "h", cwd: folder, multiplexer: "tmux", session: "episode-903-2612161004-orpheus-companion", pane: "%1", occupantId: "s-1" };
    await b.post("/api/replies", { episode: path, take: sent.take, text: "I hear two voices.", origin });
    assert.deepEqual(voiced.map((one) => one.persona), ["orpheus"]);

    // Its participation is never written in Mia's name.
    const env = { MIADI_ACCOUNT_TOKEN: "own", CLAUDE_CODE_SESSION_ID: "s-1", MIADI_ETC: b.root };
    const never = async () => { throw new Error("Miadi was asked"); };
    assert.match((await join_({ episode: place, sessionId: "s-1", tmux: { session: origin.session }, ceremony: THEIRS, env, fetchImpl: never })).why, /Orpheus has no node on the wheel yet/);
    // What was said is still kept, in the conversation's own folder and under its own name.
    const held = (await seatParticipation(place, { env, tmux: { session: origin.session }, fetchImpl: never })).participation;
    assert.deepEqual([held.participation_id, held.ceremony_id], ["2612161004-orpheus/p1", undefined]);
    assert.match(participationLine({ participation: held }, place), /Orpheus has no node on the wheel yet.*p1\.jsonl/);

    assert.equal((await b.post("/api/conversations", { episode: EPISODE, person: "Grace", companion: "nobody" })).error, "no such companion");
    // A record whose companion is not its folder's is nobody's to answer.
    const record = join(folder, "conversation.json");
    writeFileSync(record, JSON.stringify({ ...JSON.parse(readFileSync(record, "utf8")), companion: "mia" }));
    assert.equal(readConversation(folder), null);
  } finally { await b.close(); }
});

test("a conversation about a composition: no ceremony, its takes beside the piece, and Orpheus proposed first", async () => {
  const voiced = [];
  const b = await bridge({ words: "Hello Orpheus.", voice: { render: async (asked) => { voiced.push(asked); return Buffer.from("mp3"); } }, open: async () => { throw new Error("no ceremony is opened for a composition"); } });
  const PIECE = "miadi-studio/aureon/ava900", path = `${PIECE}/companion/2612161004-orpheus`;
  try {
    assert.deepEqual(parsePlace(path), { composition: PIECE, shelf: "aureon", slug: "ava900", conversation: "2612161004-orpheus" });
    assert.equal(placeKey(path), "composition.aureon.ava900.2612161004-orpheus");
    assert.deepEqual([homeId(path), homeId(PIECE), homeId(EPISODE)], [PIECE, PIECE, EPISODE]);
    for (const bad of [PIECE, `${path}/made`, "miadi-studio/aureon/../companion/2612161004-orpheus", `other/aureon/ava900/companion/2612161004-orpheus`]) assert.equal(parsePlace(bad), null);
    assert.deepEqual(listCompositions(b.chronicleRoot), [{ path: PIECE, shelf: "aureon", slug: "ava900", title: "Ava 900" }]);
    assert.deepEqual((await b.json("/api/episodes")).compositions.map((one) => one.title), ["Ava 900"]);

    const before = await b.json(`/api/conversations?episode=${encodeURIComponent(PIECE)}`);
    assert.deepEqual([before.conversations, before.companions.map((one) => one.name)], [[], ["Orpheus", "Mia"]]);
    assert.deepEqual([(await b.send(PIECE)).error, (await b.send("miadi-studio/aureon/none")).status], ["start a conversation about this composition first", 404]);

    const made = await b.post("/api/conversations", { episode: PIECE, person: "Grace" });
    assert.deepEqual(made.conversation, { path, id: "2612161004-orpheus", companion: { id: "orpheus", name: "Orpheus" }, people: ["Grace"] }, JSON.stringify(made));
    const folder = folderOf(b.chronicleRoot, path);
    assert.equal(folder, join(b.piece, "companion", "2612161004-orpheus"));
    assert.equal(placeAt(b.chronicleRoot, join(folder, "made")), path);
    assert.deepEqual(readConversation(folder).composition, PIECE);
    assert.deepEqual((await b.json(`/api/conversations?episode=${encodeURIComponent(path)}`)).conversations.map((one) => one.path), [path]);

    const sent = await b.send(path);
    assert.equal(sent.success, true, JSON.stringify(sent));
    assert.deepEqual(b.started, [{ folder: path, takes: [sent.take] }]);
    const message = JSON.parse(readFileSync(join(folder, "captures", sent.take, "message.json"), "utf8"));
    assert.deepEqual([message.payload.room, message.payload.companion], [{ kind: "composition", shelf: "aureon", slug: "ava900" }, { id: "orpheus", conversation: "2612161004-orpheus" }]);
    assert.ok(b.registered.length > 1);
    for (const record of b.registered) {
      assert.deepEqual([record.composition, "episode_path" in record], ["aureon/ava900", false]);
    }
    assert.ok(b.registered.some((record) => record.uri.startsWith("miadi-studio:aureon/ava900/companion/2612161004-orpheus/captures/")), JSON.stringify(b.registered.map((record) => record.uri)));

    // The seat that runs there is told of the piece, and of no episode.
    const place = findEpisode(folder);
    assert.deepEqual([place.root, place.folder, place.home, place.number], [folder, path, b.piece, undefined]);
    const { wake } = await composeWake(place, { settleMs: 0 });
    const text = readFileSync(wake.file, "utf8");
    assert.match(text, /NEW TAKE FROM GRACE · the composition "Ava 900" \(miadi-studio\/aureon\/ava900\), conversation 2612161004-orpheus/);
    assert.match(text, /The composition "Ava 900" \(aureon\/ava900\): key D minor, 1 clip\./);
    assert.match(text, /latest clips: 261216100000\.m4a \(first hum\)/);
    assert.match(text, /notes: For the drum\./);
    assert.match(text, /speaking about their composition/);
    assert.doesNotMatch(text, /in the episode|this episode|in ceremony|undefined|\bMia\b/);
    assert.match(wakePrompt(wake, place), /FROM GRACE in the composition aureon\/ava900, conversation 2612161004-orpheus/);
    assert.doesNotMatch(wakePrompt(wake, place), /episode|undefined/);

    // What is said there is kept there: no ceremony holds it, and a later seat writes its own file.
    const never = async () => { throw new Error("Miadi was asked"); };
    const seat = (id) => seatParticipation(place, { env: { MIADI_ACCOUNT_TOKEN: "own", CLAUDE_CODE_SESSION_ID: id }, tmux: { session: "composition-ava900-2612161004-orpheus-companion" }, fetchImpl: never });
    const mine = (await seat("s-1")).participation;
    assert.deepEqual([mine.participation_id, (await seat("s-2")).participation.participation_id, (await seat("s-1")).participation.participation_id], ["2612161004-orpheus/p1", "2612161004-orpheus/p2", "2612161004-orpheus/p1"]);
    assert.equal(seatNumber(folder, "s-2"), 2);
    const [take] = scanWorktree(place.root, place.folder);
    const origin = { user: "u", host: "h", cwd: folder, multiplexer: "tmux", session: "composition-ava900-2612161004-orpheus-companion", pane: "%1", occupantId: "s-1" };
    const said = await b.post("/api/replies", { episode: path, take: sent.take, text: "I hear D minor.", origin, related: [relatedCard("the theme=theme.mid", place, { MIADI_URL_BASE_INTERNAL: "http://room" })] });
    keepRecords(folder, mine.participation_id, [takeRecord(folder, take, mine, { via: "listener" }), replyRecord(folder, { id: said.id, take: sent.take, text: "I hear D minor." }, mine, { via: "reply" })]);
    const kept = readExchange(join(folder, "p1.jsonl"));
    assert.deepEqual(kept.map((one) => [one.kind, one.conversation_id, "ceremony_id" in one]), [["take", "2612161004-orpheus", false], ["reply", "2612161004-orpheus", false]]);
    assert.match((await join_({ episode: place, sessionId: "s-1", tmux: { session: "composition-ava900-2612161004-orpheus-companion" }, env: { MIADI_ACCOUNT_TOKEN: "own" }, fetchImpl: never })).why, /no ceremony/);

    // Its voice names the piece. The voice layer refuses a composition where it takes an episode.
    assert.deepEqual(voiced.map((one) => [one.persona, "episode" in one, one.metadata]), [["orpheus", false, { composition: "aureon/ava900", conversation: "2612161004-orpheus" }]]);

    // A card opens a file of the piece on the page itself; one the page cannot show is refused while it can be changed.
    const card = await fetch(`${b.url}/api/replies/${said.id}/files/0`);
    assert.deepEqual([card.status, card.headers.get("content-type"), await card.text()], [200, "audio/midi", "MThd"]);
    assert.throws(() => relatedCard("the record=composition.json", place, { MIADI_URL_BASE_INTERNAL: "http://room" }), /does not open composition\.json/);
  } finally { await b.close(); }
});

test("tide is asked for the conversation's companion, and for Mia as before", async () => {
  const dir = mkdtempSync(join(tmpdir(), "tide-stub-"));
  const stub = join(dir, "tide");
  writeFileSync(stub, `#!/bin/sh\nprintf '%s\\n' "$@" > ${join(dir, "args")}\necho '{"session":"s"}'\n`, { mode: 0o755 });
  const asked = () => readFileSync(join(dir, "args"), "utf8").trim().split("\n");
  const folder = `/c/${EPISODE}/ceremonies/${THEIRS}/companion/2612161004-orpheus`;
  assert.deepEqual(await openSeat(folder, { tide: stub, companion: COMPANIONS.orpheus }), { ok: true, session: "s" });
  assert.deepEqual(asked(), ["companion", "open", "--conversation", folder, "--seat", "orpheus", "--run", "--format", "json"]);
  await openSeat("/s/miadi-studio/aureon/ava900/companion/2612161004-orpheus", { tide: stub, companion: COMPANIONS.orpheus });
  assert.equal(asked()[2], "--conversation");
  await openSeat(`/c/${EPISODE}`, { tide: stub });
  assert.deepEqual(asked(), ["companion", "open", "--episode", `/c/${EPISODE}`, "--run", "--format", "json"]);
});

test("each seat is found by the folder it runs in", () => {
  const path = `${EPISODE}/ceremonies/${THEIRS}/companion/2612161004-mia`;
  const pane = (session, cwd) => ({ session, pane_id: "%1", agent: { state: "running", kind: "claude", cwd, session_id: session, status: "idle", argv: ["--plugin-dir", "mia-episode-companion"] } });
  const seats = companionSeats([pane("episode-903-mia-companion", `/c/${EPISODE}`), pane("episode-903-2612161004-mia-companion", `/c/${path}`)], "/c", new Set([EPISODE, placeKey(path)]));
  assert.deepEqual([...seats].map(([folder, [seat]]) => [folder, seat.session]), [[EPISODE, "episode-903-mia-companion"], [path, "episode-903-2612161004-mia-companion"]]);
  const piece = "miadi-studio/aureon/ava900/companion/2612161004-orpheus";
  const music = companionSeats([pane("composition-ava900-2612161004-orpheus-companion", `/s/${piece}`), pane("x-mia-companion", "/s/miadi-studio/aureon/ava900"), pane("y-mia-companion", "/s/elsewhere")], "/s/chronicle", new Set([placeKey(piece)]));
  assert.deepEqual([...music].map(([folder, [seat]]) => [folder, seat.session]), [[piece, "composition-ava900-2612161004-orpheus-companion"]]);
});

test("a conversation without a name, in no episode, or that Miadi refuses, is not started", async () => {
  const b = await bridge({ open: async () => { throw new Error("Miadi answered 503"); } });
  try {
    assert.equal((await b.post("/api/conversations", { episode: EPISODE, person: " " })).status, 400);
    assert.equal((await b.post("/api/conversations", { episode: "2026-12-16-episode-999-none", person: "Grace" })).status, 404);
    const refused = await b.post("/api/conversations", { episode: EPISODE, person: "Grace" });
    assert.deepEqual([refused.status, refused.error], [502, "the conversation was not started: Miadi answered 503"]);
    assert.deepEqual(listConversations(b.root), []);
    assert.equal((await b.send(`${EPISODE}/ceremonies/${THEIRS}/companion/2612161004-mia`)).status, 404, "no take lands in a folder that is no conversation");
  } finally { await b.close(); }
  const root = mkdtempSync(join(tmpdir(), EPISODE));
  createConversation(root, { ceremony: THEIRS, people: [{ name: "Grace" }], at: AT });
  assert.throws(() => createConversation(root, { ceremony: THEIRS, people: [{ name: "Alan" }], at: AT }), /a moment ago/);
  assert.throws(() => createConversation(root, { ceremony: "../..", people: [{ name: "Alan" }], at: AT }), /ceremony's folder/);
});

test("the ceremony is opened in the episode's main circle, with the service's own account", async () => {
  const asked = [];
  const answers = [{ main: { circle: { id: "circle:1:ab" } } }, { ceremony: { id: THEIRS } }];
  const fetchImpl = async (url, init) => { asked.push({ url, ...init }); const body = answers.shift(); return { ok: true, json: async () => body }; };
  assert.equal(await openCeremony({ episode: EPISODE, person: "Grace", env: { MIADI_ACCOUNT_TOKEN: "own", MIADI_API_URL: "http://miadi" }, fetchImpl }), THEIRS);
  assert.deepEqual(asked.map((one) => one.url), [`http://miadi/api/chronicle/episodes/${EPISODE}/circle`, "http://miadi/api/circles/circle%3A1%3Aab/ceremonies"]);
  assert.equal(asked[1].headers.authorization, "Bearer own");
  assert.deepEqual(JSON.parse(asked[1].body), { type: "talking_circle", direction: "east", episode_path: EPISODE, intention: "Grace talks with Mia in this episode." });
  await assert.rejects(openCeremony({ episode: EPISODE, person: "Grace", env: {}, fetchImpl }), /no Miadi account/);
  await assert.rejects(openCeremony({ episode: EPISODE, person: "Grace", env: { MIADI_ACCOUNT_TOKEN: "own" }, fetchImpl: async () => ({ ok: true, json: async () => ({ main: null }) }) }), /no circle yet/);
});

function playwright() {
  for (const from of [process.env.PHONE_CAPTURE_PLAYWRIGHT, fileURLToPath(new URL("..", import.meta.url))].filter(Boolean)) {
    try { return createRequire(join(from, "package.json"))("@playwright/test"); } catch { /* next */ }
  }
  return null;
}
const pw = playwright();

// A microphone and a recorder for a browser that has neither.
function fakeRecorder(wav) {
  const bytes = Uint8Array.from(atob(wav), (c) => c.charCodeAt(0));
  Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia: async () => ({ getTracks: () => [{ stop() {} }], getAudioTracks: () => [] }) }, configurable: true });
  window.MediaRecorder = class {
    static isTypeSupported() { return true; }
    constructor() { this.mimeType = "audio/wav"; this.state = "inactive"; }
    start() { this.state = "recording"; }
    stop() { this.ondataavailable?.({ data: new Blob([bytes], { type: "audio/wav" }) }); this.state = "inactive"; setTimeout(() => this.onstop?.(), 10); }
  };
}

test("on the phone: someone else starts a conversation, records in it, and the episode's is one choice away", { skip: pw ? false : "no Playwright: set PHONE_CAPTURE_PLAYWRIGHT" }, async () => {
  const b = await bridge();
  const browser = await pw.webkit.launch();
  try {
    const context = await browser.newContext({ ...pw.devices["iPhone 13"] });
    await context.addInitScript(fakeRecorder, WAV.toString("base64"));
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => { if (!/due to access control checks/.test(error.message)) errors.push(error.message); });
    await page.goto(`${b.url}/?episode=${EPISODE}&play=0`);
    const menu = page.getByRole("button", { name: "Episode and conversations", exact: true });
    const lines = page.locator("#talk button");
    const shown = page.locator("companion-menu");
    await page.getByRole("heading", { name: "Episode 903" }).waitFor();
    assert.equal(await page.locator("#filter").isVisible(), false, "once an episode is chosen, the choices fold away");
    await menu.tap();
    await lines.first().waitFor();
    assert.match((await lines.nth(0).innerText()).trim(), /^The episode's own conversation\s+with Mia · nobody is listening$/);
    assert.equal(await lines.nth(0).getAttribute("aria-current"), "true");
    assert.equal((await lines.nth(1).innerText()).trim(), "Start another conversation");
    if (process.env.MESSAGE_SHOTS) await page.screenshot({ path: join(process.env.MESSAGE_SHOTS, "menu.png") });
    await lines.nth(1).tap();
    await page.getByLabel("Name of the person who talks").fill("Grace");
    await page.getByRole("button", { name: "Start", exact: true }).tap();
    await page.getByText("Grace's conversation is open. The first recording starts Mia.").waitFor();
    if (process.env.MESSAGE_SHOTS) await page.screenshot({ path: join(process.env.MESSAGE_SHOTS, "conversation.png") });
    const path = `${EPISODE}/ceremonies/${THEIRS}/companion/2612161004-mia`;
    assert.equal(new URL(page.url()).searchParams.get("episode"), path);
    await page.reload();
    await page.getByText("Grace, with Mia").first().waitFor();
    assert.equal(await shown.getAttribute("open"), null, "the menu closes on a choice");
    const dock = () => page.locator(".dock").evaluate((node) => node.getBoundingClientRect().height);
    const idle = await dock();
    await page.locator("#record").tap();
    await page.waitForFunction(() => document.getElementById("record").textContent === "Stop & send");
    assert.equal(await page.locator("#status").innerText(), "Recording for Grace, Episode 903.");
    assert.equal(await page.locator("#listening").isVisible(), false, "one text at a time");
    await page.waitForFunction(() => document.getElementById("timer").textContent);
    assert.equal(await dock(), idle, "the controls are as high while recording");
    assert.deepEqual(await page.locator("#talk button, #filter").evaluateAll((all) => all.map((one) => one.matches(":disabled"))), [true, true, true, true], "a recording stays in its conversation");
    await page.locator("#record").tap();
    await page.waitForFunction(() => /is in the episode/.test(document.getElementById("resultHead").textContent));
    await page.locator(".entry.take").waitFor();
    assert.equal(await dock(), idle, "and as high once it is sent");
    assert.equal(readdirSync(join(b.chronicleRoot, path, "captures")).length, 1);
    assert.equal(existsSync(join(b.root, "captures")), false);
    await menu.tap();
    await lines.filter({ hasText: "The episode's own conversation" }).tap();
    await page.waitForFunction(() => !document.querySelector(".entry.take"));
    assert.equal(new URL(page.url()).searchParams.get("episode"), EPISODE);
    assert.ok(readConversation(join(b.chronicleRoot, path)));

    // The same person starts one with Orpheus, and the page speaks of Orpheus there.
    await menu.tap();
    await lines.filter({ hasText: "Start another conversation" }).tap();
    await page.getByLabel("Name of the person who talks").fill("Grace");
    await page.getByLabel("Companion they talk with").selectOption("orpheus");
    if (process.env.MESSAGE_SHOTS) await page.screenshot({ path: join(process.env.MESSAGE_SHOTS, "orpheus-form.png") });
    await page.getByRole("button", { name: "Start", exact: true }).tap();
    await page.getByText("Grace's conversation is open. The first recording starts Orpheus.").waitFor();
    await page.getByText("A take you record starts Orpheus's companion seat.").waitFor({ state: "attached" });
    if (process.env.MESSAGE_SHOTS) await page.screenshot({ path: join(process.env.MESSAGE_SHOTS, "orpheus.png") });
    await menu.tap();
    assert.match(await page.locator('#talk [aria-current="true"]').innerText(), /^Grace, with Orpheus/);
    await page.keyboard.press("Escape");
    assert.equal(await shown.getAttribute("open"), null, "Escape closes it");
    assert.doesNotMatch(await page.locator("main").innerText(), /Her voice|starts Mia/);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await b.close(); }
});

test("on the phone: a composition is chosen, a conversation about it is started, and a take goes there", { skip: pw ? false : "no Playwright: set PHONE_CAPTURE_PLAYWRIGHT" }, async () => {
  const b = await bridge({ open: async () => { throw new Error("no ceremony is opened for a composition"); } });
  const PIECE = "miadi-studio/aureon/ava900";
  const browser = await pw.webkit.launch();
  try {
    const context = await browser.newContext({ ...pw.devices["iPhone 13"] });
    await context.addInitScript(fakeRecorder, WAV.toString("base64"));
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => { if (!/due to access control checks/.test(error.message)) errors.push(error.message); });
    await page.goto(`${b.url}/?play=0`);
    await page.locator("#filter").fill("ava 9");
    await page.getByRole("button", { name: /^Ava 900/ }).tap();
    await page.getByText("To speak about this composition, start a conversation, or choose one already started.").waitFor();
    assert.equal(await page.locator("#record").isDisabled(), true, "nothing is recorded before there is someone to hear it");
    await page.getByLabel("Name of the person who talks").fill("Grace");
    assert.equal(await page.getByLabel("Companion they talk with").inputValue(), "orpheus");
    if (process.env.MESSAGE_SHOTS) await page.screenshot({ path: join(process.env.MESSAGE_SHOTS, "composition-form.png") });
    await page.getByRole("button", { name: "Start", exact: true }).tap();
    await page.getByText("Grace's conversation is open. The first recording starts Orpheus.").waitFor();
    const path = new URL(page.url()).searchParams.get("episode");
    assert.equal(path, `${PIECE}/companion/2612161004-orpheus`);
    await page.reload();
    await page.getByRole("heading", { name: "Ava 900" }).waitFor();
    await page.getByText("Grace, with Orpheus").first().waitFor();
    await page.locator("#record").tap();
    await page.waitForFunction(() => document.getElementById("record").textContent === "Stop & send");
    await page.locator("#record").tap();
    await page.waitForFunction(() => /is in the conversation/.test(document.getElementById("resultHead").textContent));
    await page.locator(".entry.take").waitFor();
    if (process.env.MESSAGE_SHOTS) await page.screenshot({ path: join(process.env.MESSAGE_SHOTS, "composition.png") });
    assert.equal(readdirSync(join(b.piece, "companion", "2612161004-orpheus", "captures")).length, 1);
    assert.equal(await page.locator("#links").isHidden(), true, "Miadi has no room for a composition to open");
    assert.doesNotMatch(await page.locator("main").innerText(), /in this episode|is in the episode/);

    // With the conversation left, the composition offers it again. An episode is one choice away.
    await page.goto(`${b.url}/?episode=${encodeURIComponent(PIECE)}&play=0`);
    await page.getByRole("heading", { name: "Conversations about this composition" }).waitFor(); // open by itself: there is one to choose
    assert.deepEqual((await page.locator("#talk button").allInnerTexts()).map((text) => text.split("\n")[0]), ["Grace, with Orpheus", "Start another conversation"]);
    await page.locator("#filter").fill("903");
    await page.locator("#filter").press("Enter");
    await page.getByRole("heading", { name: "Episode 903" }).waitFor();
    await page.locator("#talk button").first().filter({ hasText: "The episode's own conversation" }).waitFor({ state: "attached" });
    assert.equal(await page.locator("#record").isDisabled(), false);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await b.close(); }
});

// jgwill/Miadi, rispecs/ceremony-drawings/SPEC.md, D4: a ceremony holds its own drawings, and one companion answers each mark.
test("a mark on a ceremony's drawing is in that conversation's thread, with the page that opens the drawing, and not in the episode's", async () => {
  const b = await bridge({ links: { room: "https://miadi.example" } });
  try {
    const { conversation } = await b.post("/api/conversations", { episode: EPISODE, person: "Grace" });
    const draw = (rel, id) => {
      mkdirSync(join(b.root, rel), { recursive: true });
      writeFileSync(join(b.root, rel, "loom.smdf.json"), JSON.stringify({ settings: { name: `Loom ${id}` } }));
      writeFileSync(join(b.root, rel, "loom.smdf.marks.json"), JSON.stringify({ marks: [{ id, text: `about ${id}`, author: { id: "g", name: "Grace", role: "person" }, at: "2026-12-17T10:00:00.000Z", status: "open" }] }));
    };
    draw("diagrams", "m-episode");
    draw(`ceremonies/${THEIRS}/diagrams`, "m-theirs");
    const marks = async (query) => (await b.json(`/api/thread?include=marks&${query}`)).items.filter((item) => item.kind === "mark");
    const theirs = await marks(`episode=${encodeURIComponent(conversation.path)}`);
    assert.deepEqual(theirs.map((one) => [one.id, one.title, one.ceremony]), [["m-theirs", "Loom m-theirs", THEIRS]]);
    assert.equal(theirs[0].open, `https://miadi.example/ceremony/${THEIRS}/drawings?diagram=loom.smdf.json&mark=m-theirs`);
    const own = await marks(`episode=${EPISODE}`);
    assert.deepEqual(own.map((one) => [one.id, one.ceremony, one.open]), [["m-episode", undefined, undefined]]);
    assert.deepEqual((await marks(`episode=${EPISODE}&ceremony=${THEIRS}`)).map((one) => one.id), ["m-theirs"], "the ceremony's page reads the marks of its drawings");
    assert.deepEqual((await b.json(`/api/thread?episode=${encodeURIComponent(conversation.path)}`)).items, [], "asked without marks, the thread is as before");
  } finally { await b.close(); }
});

test("in a conversation of a ceremony, the menu opens that ceremony's drawings beside the episode's", { skip: pw ? false : "no Playwright: set PHONE_CAPTURE_PLAYWRIGHT" }, async () => {
  const b = await bridge({ links: { room: "https://miadi.example" } });
  const browser = await pw.webkit.launch();
  try {
    const { conversation } = await b.post("/api/conversations", { episode: EPISODE, person: "Grace" });
    const page = await (await browser.newContext({ ...pw.devices["iPhone 13"] })).newPage();
    const links = async (place) => {
      await page.goto(`${b.url}/?episode=${encodeURIComponent(place)}&play=0`);
      await page.locator("#links a").first().waitFor({ state: "attached" });
      return page.locator("#links a").evaluateAll((all) => all.map((a) => [a.textContent, a.getAttribute("href")]));
    };
    const room = `https://miadi.example/chronicle/${EPISODE}`;
    assert.deepEqual(await links(conversation.path), [
      ["Open the room", room],
      ["Open this ceremony's drawings", `https://miadi.example/ceremony/${conversation.ceremony}/drawings`],
      ["Open the episode's drawings", `${room}#diagrams`],
    ]);
    await page.getByRole("button", { name: "Episode and conversations", exact: true }).tap();
    await page.getByRole("link", { name: "Open this ceremony's drawings" }).waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
    if (process.env.MESSAGE_SHOTS) await page.screenshot({ path: join(process.env.MESSAGE_SHOTS, "ceremony-menu.png") });
    assert.deepEqual(await links(EPISODE), [["Open the room", room], ["Open the drawings", `${room}#diagrams`]]);
  } finally { await browser.close(); await b.close(); }
});
