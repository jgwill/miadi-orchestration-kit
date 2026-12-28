// A file on a card goes to a guest by the agreement of the ceremony, by a rule of its person, or by their touch, and a
// guest is told nothing of one that does not go (../card-files.mjs, jgwill/Miadi#1440; C7 of rispecs/sharing-rules in
// jgwill/Miadi). Miadi and the network are tables of this file. Every name, login and word is invented.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { CaptureService, ConcatSegmentJoiner, FileImportDriver, resolveConfig } from "@miadi/capture-service";
import { fileAnswer, pieceOf, sharingRecords } from "../card-files.mjs";
import { createApp } from "../server.mjs";
import { personAt } from "../touch.mjs";

const stateDir = mkdtempSync(join(tmpdir(), "cards-state-"));
const ADA = "ada@tail.example", GRACE = "grace@tail.example", HEDY = "hedy@tail.example";
// This host asks Miadi, with an account of its own that is invented too.
Object.assign(process.env, { MIADI_ACCOUNT_TOKEN: "invented", MIADI_MIA_COMPANION_STATE_DIR: stateDir, MIADI_MIA_COMPANION_PERSON_NAME: "Ada", MIADI_MIA_COMPANION_PERSON_LOGIN: ADA });
const bases = [stateDir];
after(() => bases.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

const EPISODE = "2026-12-25-episode-908-cards-fixture", RIVER = "302cc0f1-d313-461e-878f-ca67ee592513", OTHER = "402cc0f1-d313-461e-878f-ca67ee592513";
const PLACE = `${EPISODE}/ceremonies/${RIVER}/companion/2612251335-orpheus`, IN = `ceremonies/${RIVER}/companion/2612251335-orpheus`;
const PEOPLE = { [ADA]: { id: "node:human:1:ada", name: "Ada" }, [GRACE]: { id: "node:human:2:grace", name: "Grace" }, [HEDY]: { id: "node:human:3:hedy", name: "Hedy" } };
const PAGE = "https://gaia.example:8443", IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 19_2 like Mac OS X) AppleWebKit/605.1.15 Version/19.2 Mobile/15E148 Safari/604.1";
const phone = (login, more = {}) => ({ "tailscale-user-login": login, "x-forwarded-for": "100.64.0.9", "x-forwarded-host": "gaia.example:8443", "user-agent": IPHONE, origin: PAGE, ...more });
const SCORE = `${IN}/made/river/river.abc`, SONG = `${IN}/made/river/river.mp3`, BROUGHT = `ceremonies/${OTHER}/voice.mp3`, LETTER = `${IN}/letters/a-letter.md`;
const TAKE = "261225101500", TAKEN = `${IN}/captures/${TAKE}/${TAKE}.m4a`;
const REPLY = "11111111-1111-4111-8111-111111111111";
const kinds = { ".abc": "file", ".mp3": "sound", ".m4a": "sound", ".md": "file" };
const card = (file) => ({ label: file.split("/").at(-1), href: `https://miadi.example/${file.split("/").at(-1)}`, kind: kinds[file.slice(file.lastIndexOf("."))], file });

/** One conversation of Ada's, which names Hedy. Grace comes by a seat in its ceremony. One reply carries the cards. */
async function trial({ cards = [SCORE, SONG], people = [{ name: "Ada" }, { name: "Hedy", login: HEDY }], seats = [ADA, GRACE], ownPerson = "", away = () => false, carrier = async () => "tailscale", device = { os: "iOS", device: "a-phone", tagged: false } } = {}) {
  const base = mkdtempSync(join(tmpdir(), "cards-"));
  bases.push(base);
  const chronicleRoot = join(base, "chronicle"), repliesDir = join(base, "replies"), identity = join(base, "identity");
  for (const dir of [repliesDir, identity]) mkdirSync(dir, { recursive: true });
  for (const file of [SCORE, SONG, BROUGHT, LETTER, TAKEN]) {
    mkdirSync(dirname(join(chronicleRoot, EPISODE, file)), { recursive: true });
    writeFileSync(join(chronicleRoot, EPISODE, file), `what ${file.split("/").at(-1)} holds`);
  }
  writeFileSync(join(chronicleRoot, EPISODE, "episode.yaml"), "episode: 908\n");
  writeFileSync(join(chronicleRoot, PLACE, "conversation.json"), JSON.stringify({ schema: "miadi.companion-conversation.v1", id: "2612251335-orpheus", companion: "orpheus", people, at: "2026-12-24T10:00:00.000Z", host: "gaia" }));
  const reply = { id: REPLY, episode: PLACE, take: null, text: "Here is the song.", seat: "", origin: null, at: "2026-12-25T15:00:00.000Z", related: cards.map(card) };
  appendFileSync(join(repliesDir, `${RIVER}.2612251335-orpheus.jsonl`), `${JSON.stringify(reply)}\n`);
  const accepted = new Map(); // person id → { holds, stopped_at }
  const seated = Object.entries(PEOPLE); // who takes part in the ceremony, whatever login Miadi holds for them
  const answer = () => ({
    ceremony: RIVER, shared_creation: accepted.size > 0, text: { id: "shared-creation", version: 1, sha256: "a".repeat(64) }, earlier_texts: [],
    people: seated.map(([login, { id, name }]) => ({ person: id, name, seat: seats.includes(login), holds: accepted.get(id)?.holds ?? false, accepted: accepted.has(id) ? { at: "2026-12-25T16:00:00.000Z", version: 1, sha256: "a".repeat(64), current: true } : null, stopped_at: accepted.get(id)?.stopped_at ?? null, before: [] })),
  });
  const config = resolveConfig({}, { port: 8799, host: "127.0.0.1", takesDir: join(base, "takes"), driver: "file-import", publicBaseUrl: `${PAGE}/`, chronicleRoot, mwApiUrl: "http://wheel.invalid", language: "en" });
  const service = new CaptureService({ config, driver: new FileImportDriver(), joiner: new ConcatSegmentJoiner(), transcriber: { name: "stub", transcribe: async () => ({}) }, registryClient: { register: async () => ({ ok: true }) } });
  const app = createApp({
    service, chronicleRoot, repliesDir, uploadsDir: join(base, "uploads"), listenerDir: stateDir, recoverEveryMs: 0, partStaleMs: 0, defaultEpisode: EPISODE, transcriptRetryMs: [1], links: {}, agreementsDir: identity, ownPerson,
    askAccess: async (login) => (away("access") ? null : { person: PEOPLE[login] ?? null, administrator: false, companions: [], seat_from: "2026-12-25T12:00:00.000Z", episodes: seats.includes(login) ? { [EPISODE]: { why: null, ceremonies: [RIVER] } } : {} }),
    askAgreement: async (ceremony) => (away("agreement") || ceremony !== RIVER ? null : answer()),
    touchOf: (req) => personAt(req, { carrier, device: async () => (device ? { login: req.headers["tailscale-user-login"], ...device } : null) }),
  });
  const server = createServer((req, res) => app(req, res));
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const at = `http://127.0.0.1:${server.address().port}`;
  const thread = async (headers) => {
    const response = await fetch(`${at}/api/thread?episode=${encodeURIComponent(PLACE)}`, { headers }), body = await response.json();
    return { status: response.status, body, text: JSON.stringify(body), related: body.items?.find((item) => item.kind === "reply")?.related ?? [] };
  };
  const lines = (name) => (existsSync(join(identity, name)) ? readFileSync(join(identity, name), "utf8").trim().split("\n").map((line) => JSON.parse(line)) : []);
  const get = async (address, headers) => { const response = await fetch(`${at}/${address}`, { headers }); return { status: response.status, text: await response.text() }; };
  return {
    accept: (login) => accepted.set(PEOPLE[login].id, { holds: true, stopped_at: null }),
    stop: (login, stopped_at) => accepted.set(PEOPLE[login].id, { holds: false, stopped_at }),
    rule: (line) => appendFileSync(join(identity, "sharing-rules.jsonl"), `${JSON.stringify({ schema: "miadi.sharing-rule.v1", id: `r${Math.random()}`, at: "2026-12-25T14:00:00.000Z", act: "read", ...line })}\n`),
    thread, get, rules: () => lines("sharing-rules.jsonl"), trace: () => lines("sharing-trace.jsonl"),
    // Which files a person opens: by the cards they are shown, and by every address the host's person has.
    opens: async (login) => {
      const shown = (await thread(phone(login))).related, open = [];
      for (const one of shown) if (one.open && (await get(one.open, phone(login))).status === 200) open.push(one.label);
      const found = [];
      for (const [index, file] of cards.entries()) if ((await get(`api/replies/${REPLY}/files/${index}`, phone(login))).status === 200) found.push(file.split("/").at(-1));
      assert.deepEqual(open, found, `${login} opens by its address what they are shown, and nothing else`);
      return open;
    },
    say: async (headers, index, body) => {
      const response = await fetch(`${at}/api/replies/${REPLY}/files/${index}/sharing`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
      return { status: response.status, body: await response.json() };
    },
    close: () => new Promise((done) => server.close(done)),
  };
}
const HEDYS = PEOPLE[HEDY].id, GRACES = PEOPLE[GRACE].id;
const names = (readers = []) => readers.map(({ name, has, kept, piece }) => `${name}${has ? " has it" : kept ? " kept" : " asks"}${piece ? ", piece" : ""}`);

test("C7: a score that a rule shares and a sound that a rule keeps, for a guest by a seat, a guest by name, and their person", async () => {
  const t = await trial();
  try {
    assert.deepEqual([await t.opens(GRACE), await t.opens(HEDY), await t.opens(ADA)], [[], [], ["river.abc", "river.mp3"]], "a seat alone gives no file, and nor does a name");
    const ada = (await t.thread(phone(ADA))).related;
    assert.deepEqual(ada.map((one) => names(one.readers)), [["Hedy asks, piece", "Grace asks, piece"], ["Hedy asks", "Grace asks"]], "a piece is not offered on a sound");
    for (const to of [HEDYS, GRACES]) {
      assert.equal((await t.say(phone(ADA), 0, { to, say: "piece" })).status, 200);
      assert.equal((await t.say(phone(ADA), 1, { to, say: "keep" })).status, 200);
    }
    assert.deepEqual([await t.opens(GRACE), await t.opens(HEDY), await t.opens(ADA)], [["river.abc"], ["river.abc"], ["river.abc", "river.mp3"]]);
    for (const login of [GRACE, HEDY]) {
      const seen = await t.thread(phone(login));
      assert.doesNotMatch(seen.text, /mp3|readers|held|kept|keep/, "a guest is told nothing of what is held");
      assert.deepEqual((await t.get(`api/replies/${REPLY}/files/1`, phone(login))), await t.get(`api/replies/${REPLY}/files/7`, phone(login)), "it answers as a file that is not there");
    }
    assert.deepEqual((await t.thread(phone(ADA))).related.map((one) => names(one.readers)), [["Hedy has it", "Grace has it"], ["Hedy kept", "Grace kept"]]);
    assert.equal((await t.say(phone(ADA), 1, { to: GRACES, say: "this" })).status, 200);
    assert.deepEqual([await t.opens(GRACE), await t.opens(HEDY)], [["river.abc", "river.mp3"], ["river.abc"]]);
  } finally { await t.close(); }
});

test("C7 in a ceremony with an agreement: the maker and the seated guest accepted, and no rule is on the score", async () => {
  const t = await trial({ cards: [SCORE, SONG, BROUGHT, TAKEN] });
  try {
    for (const to of [HEDYS, GRACES]) t.rule({ to: { person: to }, about: { file: `${EPISODE}/${SONG}` }, answer: "keep" });
    t.accept(GRACE);
    assert.deepEqual([await t.opens(GRACE), await t.opens(HEDY)], [[], []], "one alone has not agreed for two");
    t.accept(ADA);
    assert.deepEqual([await t.opens(GRACE), await t.opens(HEDY)], [["river.abc"], []], "the sound keeps its rule, and what was brought from elsewhere and a take's recording are asked about");
    assert.doesNotMatch((await t.thread(phone(GRACE))).text, /mp3|m4a/);
    assert.deepEqual((await t.thread(phone(ADA))).related.map((one) => names(one.readers)), [["Hedy asks, piece"], ["Hedy kept", "Grace kept"], ["Hedy asks", "Grace asks"], ["Hedy asks", "Grace asks"]], "nobody is asked about what the agreement gives");
    t.stop(GRACE, "2026-12-25T18:00:00.000Z");
    assert.deepEqual(await t.opens(GRACE), ["river.abc"], "what was given before somebody stops stays shared");
    t.stop(ADA, "2026-12-25T14:00:00.000Z");
    assert.deepEqual(await t.opens(GRACE), [], "what comes after is not");
  } finally { await t.close(); }
});

test("the agreement covers what the host's person made, when Miadi does not hold their login here", async () => {
  const ada = PEOPLE[ADA], unsaid = await trial({ cards: [SCORE] }), said = await trial({ cards: [SCORE], ownPerson: ada.id });
  try {
    for (const t of [unsaid, said]) for (const login of [GRACE, ADA]) t.accept(login);
    delete PEOPLE[ADA];
    assert.deepEqual(await unsaid.opens(GRACE), [], "nobody knows who made it, so it does not go");
    assert.deepEqual([await said.opens(GRACE), await said.opens(HEDY)], [["river.abc"], []]);
    assert.deepEqual((await said.thread(phone(ADA))).related.map((one) => names(one.readers)), [["Hedy asks, piece"]]);
  } finally { PEOPLE[ADA] = ada; await Promise.all([unsaid.close(), said.close()]); }
});

test("somebody with a seat is named to the person of a file once they have come to a card, and not before", async () => {
  const t = await trial();
  try {
    assert.deepEqual((await t.thread(phone(ADA))).related.map((one) => names(one.readers)), [["Hedy asks, piece"], ["Hedy asks"]]);
    assert.equal((await t.say(phone(ADA), 0, { to: GRACES, say: "this" })).status, 404);
    await t.thread(phone(GRACE));
    assert.deepEqual((await t.thread(phone(ADA))).related.map((one) => names(one.readers)), [["Hedy asks, piece", "Grace asks, piece"], ["Hedy asks", "Grace asks"]]);
  } finally { await t.close(); }
});

test("a sound that carries no rule goes inside the agreement", async () => {
  const t = await trial();
  try {
    t.accept(ADA); t.accept(GRACE);
    assert.deepEqual([await t.opens(GRACE), await t.opens(HEDY)], [["river.abc", "river.mp3"], []]);
  } finally { await t.close(); }
});

// The conversation where the host's person said yes, in their own take, to everything on a card for one guest.
test("a yes for a whole conversation: nothing closes for that guest, before and after anybody touches the button", async () => {
  let stopped = "";
  const cards = [SCORE, SONG, BROUGHT, LETTER, TAKEN], all = cards.map((file) => file.split("/").at(-1));
  const t = await trial({ cards, seats: [ADA, GRACE, HEDY], away: (what) => stopped === what || stopped === "all" });
  try {
    t.rule({ by: { name: "Ada" }, to: { person: HEDYS, login: HEDY, name: "Hedy" }, about: { conversation: PLACE }, sounds: true, answer: "share" });
    const open = async (when) => { assert.deepEqual(await t.opens(HEDY), all, when); assert.ok((await t.thread(phone(ADA))).related.every((one) => !names(one.readers).some((said) => said.startsWith("Hedy"))), "nobody is asked about it"); };
    await open("before anybody touches the button");
    t.accept(ADA);
    await open("after their person accepted");
    t.accept(HEDY);
    await open("after both accepted");
    t.stop(HEDY, "2026-12-25T10:00:00.000Z");
    await open("after they stopped");
    t.stop(ADA, "2026-12-25T10:00:00.000Z");
    await open("after both stopped");
    stopped = "all";
    assert.deepEqual(await t.opens(HEDY), all, "with Miadi stopped");
    stopped = "";
    assert.deepEqual(await t.opens(GRACE), [], "it is for that guest, and no other");
  } finally { await t.close(); }
});

test("only the touch of the person who answers for a file changes anything", async () => {
  const t = await trial(), body = { to: HEDYS, say: "this" };
  const linux = await trial({ device: { os: "linux", device: "a-server", tagged: false } }), program = await trial({ carrier: async () => "process" });
  try {
    const refused = [
      await t.say(phone(HEDY), 0, body), await t.say(phone(GRACE), 0, body), await t.say(phone(HEDY, { authorization: "Bearer x" }), 0, body),
      await t.say(phone(ADA, { authorization: "Bearer x" }), 0, body), await t.say({}, 0, body), await t.say(phone(ADA, { origin: "https://elsewhere.example" }), 0, body),
      await t.say({ "x-miadi-login": ADA, "x-forwarded-for": "1.1.1.1", "x-forwarded-host": "gaia.example:8443", origin: PAGE }, 0, body),
      await linux.say(phone(ADA), 0, body), await program.say(phone(ADA), 0, body),
    ];
    assert.deepEqual(refused.map((one) => one.status), refused.map(() => 403));
    assert.deepEqual([(await t.say(phone(ADA), 0, { to: "node:human:9:nobody", say: "this" })).status, (await t.say(phone(ADA), 1, { to: HEDYS, say: "piece" })).status, (await t.say(phone(ADA), 0, { to: HEDYS, say: "publish" })).status], [404, 400, 400]);
    for (const one of [t, linux, program]) assert.deepEqual(one.rules(), []);
    assert.deepEqual(await t.opens(HEDY), []);
  } finally { await Promise.all([t, linux, program].map((one) => one.close())); }
});

test("with Miadi stopped, a guest opens nothing they did not already open", async () => {
  let stopped = "";
  const t = await trial({ away: (what) => stopped === what || stopped === "all" });
  try {
    t.accept(ADA); t.accept(GRACE);
    t.rule({ to: { person: HEDYS, login: HEDY }, about: { piece: `${EPISODE}/${IN}/made/river` }, answer: "share" });
    stopped = "agreement";
    assert.deepEqual([await t.opens(GRACE), await t.opens(HEDY)], [[], ["river.abc"]]);
    stopped = "all";
    assert.deepEqual(await t.opens(HEDY), ["river.abc"], "a rule is this host's own record");
    assert.equal((await t.thread(phone(GRACE))).status, 503);
  } finally { await t.close(); }
});

test("a reader the site names is a guest too, and the site itself and this machine are not", async () => {
  const t = await trial();
  try {
    const site = (login) => ({ "x-forwarded-for": "127.0.0.1", ...(login ? { "x-miadi-login": encodeURIComponent(login) } : {}) });
    assert.deepEqual([(await t.thread(site(HEDY))).related, (await t.thread(site(ADA))).related.length, (await t.thread(site())).related.length, (await t.thread({})).related.length], [[], 2, 2, 2]);
    assert.equal((await t.get(`api/replies/${REPLY}/files/0`, site(HEDY))).status, 404);
  } finally { await t.close(); }
});

test("a conversation a guest opened is theirs, and so is what their take holds", async () => {
  const own = await trial({ people: [{ name: "Hedy", login: HEDY }, { name: "Grace", login: GRACE }] });
  try {
    assert.deepEqual([await own.opens(HEDY), await own.opens(GRACE)], [["river.abc", "river.mp3"], []]);
    assert.equal((await own.say(phone(ADA), 0, { to: GRACES, say: "this" })).status, 403, "the host's person does not answer for what another made");
    assert.ok((await own.thread(phone(ADA))).related.every((one) => !one.readers));
  } finally { await own.close(); }
});

test("the trace says what went and what was held, once, and never what a file holds", async () => {
  const t = await trial();
  try {
    assert.equal((await t.say(phone(ADA), 0, { to: HEDYS, say: "this" })).status, 200);
    for (let i = 0; i < 3; i++) await t.opens(HEDY);
    assert.deepEqual(t.trace().map((one) => `${one.event} ${one.what.split("/").at(-1)} ${one.answer}`).sort(), ["answered river.abc share", "held river.mp3 ask", "opened river.abc share", "shown river.abc share"]);
    assert.ok(t.trace().every((one) => one.to.person === HEDYS && !/holds/.test(JSON.stringify(one))));
    const [rule] = t.rules();
    assert.deepEqual([rule.by.name, rule.to.name, rule.about.file, rule.answer, rule.touch.device], ["Ada", "Hedy", `${EPISODE}/${SCORE}`, "share", "a-phone"]);
  } finally { await t.close(); }
});

test("without a folder nothing is read and nothing is kept, so a test never writes into a host's records", () => {
  const before = readdirSync(".");
  const none = sharingRecords({ dir: "" });
  assert.deepEqual(none.rules(), []);
  none.trace({ event: "held", what: "a.md", to: { person: "node:human:1:hedy", login: "" }, answer: "ask" });
  assert.throws(() => none.say({ answer: "share" }), /no place/);
  assert.deepEqual(readdirSync("."), before);
});

test("what was said about a file comes first, and of two sets the stricter holds", () => {
  const to = { person: "p" }, thing = { place: "e/c", ceremony: "", file: "made/song/song.abc", address: "e/made/song/song.abc", at: "2026-12-25T10:00:00Z", maker: { person: "m" } };
  const rule = (about, answer, more = {}) => ({ id: answer, act: "read", to, about, answer, ...more });
  const said = (...rules) => { const { answer, by } = fileAnswer(thing, to, { rules }); return `${answer} by ${by}`; };
  assert.equal(said(), "ask by nothing");
  assert.equal(said(rule({ piece: "e/made/song" }, "share"), rule({ conversation: "e/c" }, "keep", { sounds: true })), "keep by conversation");
  assert.equal(said(rule({ file: thing.address }, "share"), rule({ conversation: "e/c" }, "keep", { sounds: true })), "share by file");
  assert.equal(said(rule({ piece: "e/made/son" }, "share")), "ask by nothing", "another piece with the beginning of its name");
  assert.equal(said({ ...rule({ file: thing.address }, "share"), to: { person: "q" } }, { ...rule({ file: thing.address }, "share"), act: "publish" }), "ask by nothing");
  assert.equal(fileAnswer({ ...thing, file: "made/song/song.mp3", address: "e/made/song/song.mp3" }, to, { rules: [rule({ piece: "e/made/song" }, "share")] }).answer, "ask", "a set does not reach a sound");
  assert.deepEqual([pieceOf("a/made/song/x.abc"), pieceOf("a/notes.md"), pieceOf("made/x.abc")], ["a/made/song", "", ""]);
});
