// A piece that did not play in its card leaves one line on this host (../piece-failures.mjs): which piece, which stage, the
// browser's code and its family. No name, no login, no conversation, and no word anybody wrote. Every name and address here
// is invented.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CaptureService, ConcatSegmentJoiner, FileImportDriver, resolveConfig } from "@miadi/capture-service";
import { browserOf, failureOf, pieceFailures } from "../piece-failures.mjs";
import { createApp } from "../server.mjs";

const stateDir = mkdtempSync(join(tmpdir(), "failures-state-"));
Object.assign(process.env, { MIADI_MIA_COMPANION_STATE_DIR: stateDir, MIADI_MIA_COMPANION_PERSON_NAME: "Ada", MIADI_MIA_COMPANION_PERSON_LOGIN: "ada@tail.example" });
const bases = [stateDir];
after(() => bases.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

const EPISODE = "2026-01-02-episode-908-failures-fixture", PLACE = `${EPISODE}/ceremonies/402cc0f1-d313-461e-878f-ca67ee592513/companion/2601020900-orpheus`;
const PAGE = "https://page.example:8443", ADA = "ada@tail.example", GRACE = "grace@tail.example", MARY = "mary@tail.example";
const DOOR = "https://media.sanctuaireagentique.com", FILM = `${DOOR}/908/a-day`, EARLIER = `${DOOR}/908/before`;
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1";
const phone = (login, more = {}) => ({ "tailscale-user-login": login, "x-forwarded-for": "100.64.0.9", "x-forwarded-host": "page.example:8443", "user-agent": IPHONE, origin: PAGE, ...more });

test("only the fields and the codes that are named here pass", () => {
  const good = { episode: PLACE, address: FILM, stage: "file", code: "error 4", ago: 3 };
  assert.deepEqual(failureOf(good), { address: FILM, stage: "file", code: "error 4", ago: 3 });
  assert.equal(failureOf({ ...good, ago: undefined }).ago, 0);
  for (const [stage, code] of [["ask", "http 401"], ["ask", "no answer"], ["ask", "not given"], ["wait", "ready 1 network 2 seeking"], ["wait", "ready 0 network 3"], ["touch", "refused"]]) assert.ok(failureOf({ ...good, stage, code }), code);
  const wrong = { "another field": { name: "Ada" }, "another stage": { stage: "constructor" }, "words for a code": { code: "error 4 she said" }, "a code of another stage": { code: "http 401" }, "a code of two lines": { code: "error 4\nerror 4" },
    "a list for a code": { code: ["error 4"] }, "a long address": { address: `${DOOR}/${"a".repeat(300)}` }, "no address": { address: "" }, "a time to come": { ago: -1 }, "a time of days ago": { ago: 90_000 }, "part of a second": { ago: 0.5 } };
  for (const [what, change] of Object.entries(wrong)) assert.equal(failureOf({ ...good, ...change }), null, what);
  for (const body of [null, "error 4", [good]]) assert.equal(failureOf(body), null);
});

test("of the browser's header, its family, its version and the kind of device are kept, and nothing else of it", () => {
  assert.equal(browserOf(IPHONE), "Safari 26.1, iPhone");
  assert.equal(browserOf("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15"), "Safari 26.0, Macintosh");
  assert.equal(browserOf("Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/159.0.8154.57 Mobile/15E148 Safari/604.1"), "Chrome 159.0, iPhone");
  assert.equal(browserOf("Mozilla/5.0 (Linux; Android 16; the phone of Ada) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Mobile Safari/537.36"), "Chrome 153.0, Android");
  assert.equal(browserOf("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36 Edg/153.0.0.0"), "Edge 153.0, Windows");
  assert.equal(browserOf("Ada wrote this\nand this"), "another browser");
  assert.equal(browserOf(undefined), "another browser");
});

test("the file keeps its newer half when it is full, and is read by its owner alone", () => {
  const dir = mkdtempSync(join(tmpdir(), "failures-"));
  bases.push(dir);
  const file = join(dir, "piece-failures.jsonl"), kept = pieceFailures({ file, now: () => new Date("2026-01-02T10:00:10.000Z"), mostBytes: 2000 });
  for (let n = 0; n < 40; n += 1) kept.keep({ address: `${DOOR}/908/film-${n}`, stage: "file", code: "error 2", ago: 10 }, IPHONE);
  const lines = readFileSync(file, "utf8").trim().split("\n").map((line) => JSON.parse(line));
  assert.ok(statSync(file).size <= 2000 && lines.length > 3, `${lines.length} lines`);
  assert.deepEqual(lines.at(-1), { at: "2026-01-02T10:00:00.000Z", address: `${DOOR}/908/film-39`, stage: "file", code: "error 2", browser: "Safari 26.1, iPhone" });
  assert.equal(statSync(file).mode & 0o777, 0o600);
  pieceFailures().keep({ address: FILM, stage: "file", code: "error 2", ago: 0 }, IPHONE); // no file, and nothing is written
});

async function trial() {
  const base = mkdtempSync(join(tmpdir(), "failures-"));
  bases.push(base);
  const chronicleRoot = join(base, "chronicle"), failuresFile = join(base, "piece-failures.jsonl");
  mkdirSync(join(chronicleRoot, PLACE), { recursive: true });
  writeFileSync(join(chronicleRoot, EPISODE, "episode.yaml"), "episode: 908\n");
  const people = (since) => writeFileSync(join(chronicleRoot, PLACE, "conversation.json"), JSON.stringify({ schema: "miadi.companion-conversation.v1", id: "2601020900-orpheus", companion: "orpheus", people: [{ name: "Ada" }, { name: "Grace", login: GRACE, ...(since ? { since } : {}) }], at: "2026-01-02T09:00:00.000Z", host: "gaia" }));
  people("");
  const config = resolveConfig({}, { port: 8799, host: "127.0.0.1", takesDir: join(base, "takes"), driver: "file-import", publicBaseUrl: `${PAGE}/`, chronicleRoot, mwApiUrl: "http://wheel.invalid", language: "en" });
  const service = new CaptureService({ config, driver: new FileImportDriver(), joiner: new ConcatSegmentJoiner(), transcriber: { name: "stub", transcribe: async () => ({}) }, registryClient: { register: async () => ({ ok: true }) } });
  const app = createApp({ service, chronicleRoot, failuresFile, repliesDir: join(base, "replies"), uploadsDir: join(base, "uploads"), listenerDir: stateDir, recoverEveryMs: 0, partStaleMs: 0, defaultEpisode: EPISODE, transcriptRetryMs: [1],
    askAccess: async () => ({ person: null, administrator: false, companions: [], episodes: {}, seat_from: "" }) });
  const server = createServer(app);
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const at = `http://127.0.0.1:${server.address().port}`;
  const post = async (path, body, headers = {}) => {
    const response = await fetch(at + path, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) });
    return { status: response.status, body: await response.json() };
  };
  return {
    people,
    names: async (address, kind = "piece") => (await post("/api/replies", { episode: PLACE, text: "The film is ready.", related: [{ label: "The day", href: address, kind }] })).body.id,
    fails: (login, change = {}, headers = {}) => post("/api/piece-failures", { episode: PLACE, address: FILM, stage: "file", code: "error 4", ago: 0, ...change }, login === null ? headers : phone(login, headers)),
    text: () => (existsSync(failuresFile) ? readFileSync(failuresFile, "utf8") : ""),
    close: () => new Promise((done) => { server.closeAllConnections(); server.close(done); }),
  };
}

test("whoever reads the conversation leaves a line, and the line says nothing of them", async () => {
  const page = await trial();
  try {
    await page.names(FILM);
    assert.deepEqual(await page.fails(ADA), { status: 200, body: { success: true } });
    assert.equal((await page.fails(GRACE, { stage: "wait", code: "ready 1 network 2 seeking", ago: 60 })).status, 200);
    const lines = page.text().trim().split("\n").map((line) => JSON.parse(line));
    assert.deepEqual(lines.map(({ at, ...line }) => line), [
      { address: FILM, stage: "file", code: "error 4", browser: "Safari 26.1, iPhone" },
      { address: FILM, stage: "wait", code: "ready 1 network 2 seeking", browser: "Safari 26.1, iPhone" }]);
    assert.ok(Date.now() - Date.parse(lines[1].at) >= 60_000);
    for (const word of ["ada", "grace", "tail.example", "orpheus", "ceremonies", "ready."]) assert.equal(page.text().toLowerCase().includes(word), false, word);
  } finally { await page.close(); }
});

test("a line is refused from somebody outside, from another page, from a program, about another piece, or with more in it", async () => {
  const page = await trial();
  try {
    await page.names(FILM);
    await page.names(EARLIER, "link");
    const refusals = {
      "somebody the conversation does not name": [403, MARY],
      "nobody the network names": [403, "", { "tailscale-user-login": "" }],
      "another site": [403, ADA, { origin: "https://other.example" }],
      "a page that says no origin": [403, ADA, { origin: "" }],
      "a program of this host": [403, null],
    };
    for (const [who, [status, login, headers]] of Object.entries(refusals)) assert.equal((await page.fails(login, {}, headers)).status, status, who);
    assert.equal((await page.fails(ADA, { address: `${DOOR}/908/no-message-names-it` })).status, 404);
    assert.equal((await page.fails(ADA, { address: EARLIER })).status, 404, "a card that is no piece");
    assert.equal((await page.fails(ADA, { person: "Ada" })).status, 400);
    assert.equal((await page.fails(ADA, { code: "Ada said that it stopped" })).status, 400);
    assert.equal((await page.fails(ADA, { episode: "../elsewhere" })).status, 400);
    assert.equal((await page.fails(ADA, { address: `${DOOR}/${"a".repeat(4000)}` })).status, 413);
    assert.equal((await page.fails(GRACE, { address: `${DOOR}/${"a".repeat(4000)}` })).status, 413, "a guest too");
    assert.equal(page.text(), "");
  } finally { await page.close(); }
});

test("a guest who came later says nothing of a piece from before they came", async () => {
  const page = await trial();
  try {
    await page.names(EARLIER);
    await new Promise((done) => setTimeout(done, 20));
    page.people(new Date().toISOString());
    await new Promise((done) => setTimeout(done, 20));
    await page.names(FILM);
    assert.equal((await page.fails(GRACE, { address: EARLIER })).status, 404);
    assert.equal((await page.fails(GRACE)).status, 200);
    assert.equal((await page.fails(ADA, { address: EARLIER })).status, 200);
  } finally { await page.close(); }
});
