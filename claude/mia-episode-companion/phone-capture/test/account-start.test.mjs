// node --test test/account-start.test.mjs — a companion started in another account by the person it is for
// (jgwill/miadi-orchestration-kit#291; Episode 575, take 261228220938). The door and the account are played here.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { hostname, tmpdir, userInfo } from "node:os";
import { join } from "node:path";
import { CaptureService, ConcatSegmentJoiner, FileImportDriver, resolveConfig } from "@miadi/capture-service";
import { accountsDir, answeredBy, beginsIn, ownAccount, readMove, writeMove } from "../../scripts/companion-account.mjs";
import { placeKey } from "../../scripts/companion-place.mjs";
import { COMPANIONS } from "../../scripts/companions.mjs";
import { openSeatInAccount, questionOn, seatLine, seatName } from "../account-start.mjs";
import { forgetStarts, startCompanion, startDone } from "../companion-start.mjs";
import { startConversation } from "../conversations.mjs";
import { createApp } from "../server.mjs";
import { personAt } from "../touch.mjs";

const DIR = "/srv/chronicle/2026-12-28-episode-907-x/ceremonies/c1/companion/2612282201-mia", NAME = "episode-907-2612282201-mia-companion";
const TRUST = "Do you trust this folder?\n\n❯ 1. Yes, I trust this folder\n  2. No, exit\n\nEnter to confirm";
const WITHOUT_ASKING = "WARNING: Bypass Permissions mode\n\n❯ 1. No, exit\n  2. Yes, I accept\n\nEnter to confirm";

// As Jerry's account showed it on 2026-12-28, in Claude Code 2.1.358 (Episode 575).
const TRUST_NOW = "────────\n Trust this repository?\n\n /srv/chronicle\n\n Files here can run code without asking. Learn more\n\n ❯ No, exit\n   Yes, I trust this repository\n\n enter to confirm · esc to cancel";
const WITHOUT_ASKING_NOW = WITHOUT_ASKING.replace(/\d\. /g, "");

// An account behind the door: the screens it shows in turn once the line is typed, and what was pressed on each.
function account({ taken = false, screens = [], closes = false } = {}) {
  const did = [], state = { open: taken, typed: taken, at: 0, cursor: null, clock: 0 };
  const lines = () => (screens[state.at] ?? "").split("\n");
  const run = async (args, { stdin } = {}) => {
    const [verb, user, act, ...rest] = args;
    assert.equal(user, "jerry");
    if (act === "session-new") { if (taken) throw new Error(`jerry already holds a session named ${rest[0]}`); state.open = true; did.push(["new", rest[0]]); return "{}"; }
    if (act === "terminals") return JSON.stringify(state.open ? [{ session_name: "0", pane_id: "%1" }, { session_name: NAME, pane_id: "%7" }] : []);
    assert.equal(rest[0], "%7");
    if (act === "type") { did.push(["type", stdin]); return ""; }
    if (act === "peek") {
      if (!state.typed) return JSON.stringify({ content: "jerry@gaia:~$" });
      const at = state.cursor;
      let option = 0;
      const rows = lines().map((line) => (at !== null && /^\s*❯?\s*(\d\. )?(Yes|No),/.test(line) ? line.replace("❯", " ").replace(/^( *) (?=\S)/, (option += 1) === at ? "❯ " : "  ") : line));
      return JSON.stringify({ content: rows.join("\n") });
    }
    assert.equal(act, "key");
    did.push([rest[1]]);
    if (!state.typed) { state.typed = true; if (closes) state.open = false; return ""; }
    if (rest[1] === "Enter") { state.at += 1; state.cursor = null; } else state.cursor = rest[1] === "Down" ? 2 : 1;
    return "";
  };
  return { did, state, open: (over = {}) => openSeatInAccount({ account: "jerry", dir: DIR, session: NAME, companion: COMPANIONS.mia, run, wait: async (ms) => { state.clock += ms; }, now: () => state.clock, listening: () => state.typed && state.at >= screens.length, ...over }) };
}

test("the line goes to the conversation's folder, starts Mia listening and closes with her", () => {
  assert.equal(seatName(907, "2612282201-mia", COMPANIONS.mia), NAME);
  assert.equal(seatName(907, "", COMPANIONS.mia), "episode-907-mia-companion");
  assert.equal(seatLine({ dir: DIR, session: NAME, companion: COMPANIONS.mia }), `cd ${DIR} && miacompanionyolo -n ${NAME} /mia-episode-companion:mia-listen; exit`);
  assert.match(seatLine({ dir: "/srv/a b; rm 'x'", session: NAME, companion: COMPANIONS.mia }), /^cd '\/srv\/a b; rm '\\''x'\\''' && /);
});

test("only the two questions the person said yes to are answered, on the line that says yes", () => {
  assert.deepEqual(questionOn(TRUST), { away: 0 });
  assert.deepEqual(questionOn(WITHOUT_ASKING), { away: 1 });
  assert.deepEqual([questionOn(TRUST_NOW), questionOn(WITHOUT_ASKING_NOW), questionOn(" Trust this folder?\n   No, exit\n ❯ Yes, I trust this folder")], [{ away: 1 }, { away: 1 }, { away: 0 }]);
  for (const more of ["Yes, I trust this repository and my home folder", "Yes, trust every listed worktree"]) assert.equal(questionOn(` ❯ No, exit\n   ${more}`), null, more);
  assert.deepEqual(questionOn("│ ❯ 1. No, exit │\n│   2. Yes, I accept │"), { away: 1 });
  for (const other of ["", "❯ hello", "❯ 1. Yes, use this API key\n  2. No", "1. Yes, I accept", "Delete all?\n❯ 1. Yes\n  2. No"]) assert.equal(questionOn(other), null, other);
});

test("a first start answers both questions, then says that she listens", async () => {
  const a = account({ screens: [TRUST, WITHOUT_ASKING] });
  assert.deepEqual(await a.open(), { ok: true, session: NAME });
  assert.deepEqual(a.did.map((one) => one[0]), ["new", "type", "Enter", "Enter", "Down", "Enter"]);
});

test("the same two questions without numbers are answered too, on the line that says yes", async () => {
  const a = account({ screens: [TRUST_NOW, WITHOUT_ASKING_NOW] });
  assert.deepEqual(await a.open(), { ok: true, session: NAME });
  assert.deepEqual(a.did.map((one) => one[0]), ["new", "type", "Enter", "Down", "Enter", "Down", "Enter"]);
});

test("another question is left for the person, and the page says where the session is", async () => {
  const a = account({ screens: ["Select login method:\n❯ 1. Claude account\n  2. API key"] });
  const said = await a.open();
  assert.equal(said.ok, false);
  assert.match(said.detail, /does not listen yet\. It is named episode-907/);
  assert.deepEqual(a.did.map((one) => one[0]), ["new", "type", "Enter"]);
});

test("a session that closes, a door that refuses and a session already open are each said, and nothing is typed twice", async () => {
  assert.match((await account({ closes: true, screens: ["x"] }).open()).detail, /closed in the jerry account before it listened/);
  const refused = await account().open({ run: async () => { throw new Error("a password is required"); } });
  assert.match(refused.detail, /did not open a session: a password is required/);
  const again = account({ taken: true, screens: [TRUST] });
  assert.equal((await again.open()).ok, true);
  assert.deepEqual(again.did, [["Enter"]], "the question it stopped at is answered, and no line is typed");
  const slow = account({ taken: true, screens: [TRUST_NOW] });
  let answered = 0;
  assert.equal((await slow.open({ listening: () => slow.state.at === 1 && slow.state.clock - (answered ||= slow.state.clock) > 90_000 })).ok, true, "once it is answered, she has the time of a first start");
});

const HOST = { MIADI_COMPANION_ACCOUNTS: "Gerico@github=nobody, ada@example.com=daemon,broken,evil@x=../root" };

test("whose own account it is comes from what the host says, and from nothing else", () => {
  assert.deepEqual(["gerico@GitHub", "ada@example.com", "mary@example.com", "", undefined, "broken", "evil@x"].map((login) => ownAccount(login, HOST)), ["nobody", "daemon", "", "", "", "", ""]);
  assert.equal(ownAccount("Gerico@github", {}), "");
});

test("a conversation begins in the account of its person", () => {
  const at = { dir: join(mkdtempSync(join(tmpdir(), "account-start-")), "accounts"), key: "one" };
  beginsIn(at, { place: "a/place", account: "nobody" });
  assert.equal(answeredBy(at)?.account, "nobody");
  assert.deepEqual(readMove(at).heard, { baseline: [], delivered: [], marksHeard: [] });
});

test("a person starts her in their own account with one touch, and nobody else does", async (t) => {
  forgetStarts();
  const before = process.env.MIADI_COMPANION_ACCOUNTS;
  process.env.MIADI_COMPANION_ACCOUNTS = HOST.MIADI_COMPANION_ACCOUNTS;
  t.after(() => { if (before === undefined) delete process.env.MIADI_COMPANION_ACCOUNTS; else process.env.MIADI_COMPANION_ACCOUNTS = before; });
  const base = mkdtempSync(join(tmpdir(), "account-start-")), root = join(base, "chronicle"), folder = "2026-12-28-episode-907-x", opened = [];
  mkdirSync(join(root, folder), { recursive: true });
  writeFileSync(join(root, folder, "episode.yaml"), "episode: 907\n");
  writeMove({ dir: accountsDir(root), key: folder }, { account: "nobody", host: hostname(), at: "2026-12-28T14:00:00.000Z" });
  const start = (over) => startCompanion({ root, folder, takes: ["261228220938"], panes: [], hold: () => assert.fail("nothing is held here"), open: () => assert.fail("no seat opens in this account"),
    openThere: async (asked) => { opened.push(asked); return { ok: true, session: asked.session }; }, ...over });
  for (const by of ["ada@example.com", "mary@example.com", ""]) assert.equal((await start({ by })).state, "held", by);
  assert.equal((await start({ by: "Gerico@github", listening: () => true })).state, "used");
  assert.equal(opened.length, 0);
  const [first, second] = await Promise.all([start({ by: "Gerico@github" }), start({ by: "Gerico@github" })]);
  assert.deepEqual([first.state, second.state], ["starting", "starting"]);
  assert.equal((await startDone(folder)).state, "started");
  assert.deepEqual(opened.map((one) => [one.account, one.session]), [["nobody", "episode-907-mia-companion"]]);
});

const EPISODE = "2026-12-28-episode-907-x", GERICO = "Gerico@github", ADA = "ada@example.com", PAGE = "https://gaia.example:8443", CEREMONY = "102cc0f1-d313-461e-878f-ca67ee592513";
const PLACE = `${EPISODE}/ceremonies/${CEREMONY}/companion/2612282201-mia`;

// The page's service, with one person whose own account is `nobody`, on a phone or another device of theirs.
async function served(t, { os = "iOS" } = {}) {
  const before = process.env.MIADI_COMPANION_ACCOUNTS;
  process.env.MIADI_COMPANION_ACCOUNTS = `${GERICO}=nobody`;
  const base = mkdtempSync(join(tmpdir(), "account-start-")), chronicleRoot = join(base, "chronicle"), opened = [];
  mkdirSync(join(chronicleRoot, PLACE), { recursive: true });
  writeFileSync(join(chronicleRoot, EPISODE, "episode.yaml"), "episode: 907\n");
  writeFileSync(join(chronicleRoot, PLACE, "conversation.json"), JSON.stringify({ schema: "miadi.companion-conversation.v1", id: "2612282201-mia", companion: "mia", people: [{ name: "Gerico", login: GERICO }, { name: "Ada", login: ADA }], at: "2026-12-28T10:00:00.000Z" }));
  const config = resolveConfig({}, { port: 8799, host: "127.0.0.1", takesDir: join(base, "takes"), driver: "file-import", publicBaseUrl: `${PAGE}/`, chronicleRoot, mwApiUrl: "http://wheel.invalid", language: "en" });
  const service = new CaptureService({ config, driver: new FileImportDriver(), joiner: new ConcatSegmentJoiner(), transcriber: { name: "stub", transcribe: async () => ({ transcription: "Hello.", translation: "Hello.", model: "stub", language: "en" }) }, registryClient: { register: async () => ({ ok: true }) } });
  const server = createServer(createApp({
    service, chronicleRoot, repliesDir: join(base, "replies"), uploadsDir: join(base, "uploads"), listenerDir: join(base, "listeners"), recoverEveryMs: 0, partStaleMs: 0, defaultEpisode: EPISODE,
    touchOf: (req) => personAt(req, { carrier: async () => "tailscale", device: async () => ({ login: req.headers["tailscale-user-login"], device: "theirs", os, tagged: false }) }),
    askAccess: async () => ({ person: null, administrator: false, companions: [{ id: "mia", name: "Mia", use: true, start: true }], episodes: {} }), newConversation: (input) => startConversation({ ...input, open: async () => CEREMONY }),
    openCompanion: async (asked) => { opened.push(asked); return { state: "starting", takes: asked.takes }; },
  }));
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  t.after(() => { server.close(); if (before === undefined) delete process.env.MIADI_COMPANION_ACCOUNTS; else process.env.MIADI_COMPANION_ACCOUNTS = before; });
  const from = (login, more = {}) => ({ "tailscale-user-login": login, "x-forwarded-for": "100.64.0.9", "x-forwarded-host": "gaia.example:8443", "user-agent": "Mozilla/5.0 (iPhone)", origin: PAGE, "sec-fetch-site": "same-origin", ...more });
  const url = `http://127.0.0.1:${server.address().port}`;
  const record = async (login, query = "") => (await (await fetch(`${url}/api/takes?episode=${encodeURIComponent(PLACE)}${query}`, { method: "POST", headers: { "content-type": "audio/mp4", ...from(login) }, body: Buffer.from(`bytes ${Math.random()}`) })).json());
  // One message is there already, and starts nothing: a start names a take its reader can see.
  let first;
  const said = () => (first ??= record(GERICO, "&start=0"));
  return {
    opened, chronicleRoot, record,
    before: async (login, episode = PLACE) => { const r = await fetch(`${url}/api/companion/start`, { method: "POST", headers: { "content-type": "application/json", ...from(login) }, body: JSON.stringify({ episode }) }); return { status: r.status, ...(await r.json()) }; },
    converse: async (login) => (await (await fetch(`${url}/api/conversations`, { method: "POST", headers: { "content-type": "application/json", ...from(login) }, body: JSON.stringify({ episode: EPISODE, person: "Somebody", companion: "mia" }) })).json()),
    move: () => writeMove({ dir: accountsDir(chronicleRoot), key: placeKey(PLACE) }, { account: "nobody", host: hostname(), at: "2026-12-28T14:00:00.000Z" }),
    presence: async (login) => (await (await fetch(`${url}/api/replies?episode=${encodeURIComponent(PLACE)}`, { headers: from(login) })).json()).presence,
    start: async (login, more = {}, headers = {}) => { const r = await fetch(`${url}/api/companion/start`, { method: "POST", headers: { "content-type": "application/json", ...from(login, headers) }, body: JSON.stringify({ episode: PLACE, take: (await said()).take, ...more }) }); return { status: r.status, ...(await r.json()) }; },
  };
}

test("the page offers the start in their own account to that person alone, and their touch starts it", async (t) => {
  const s = await served(t);
  s.move();
  assert.deepEqual([(await s.presence(GERICO)).startsThere, (await s.presence(ADA)).startsThere, (await s.presence(ADA)).confirms], [true, undefined, undefined]);
  assert.deepEqual([(await s.presence(GERICO)).startedBy, (await s.presence(ADA)).startedBy], [undefined, "Gerico"], "whoever does not start her is told who does");
  assert.equal((await s.start(GERICO)).success, true);
  assert.deepEqual([s.opened[0].by, s.opened[0].listening()], [GERICO, false]);
  await s.start(ADA);
  assert.equal(s.opened[1].by, undefined, "another reader's start carries no login, and companion-start holds it");
  assert.equal((await s.start(GERICO, {}, { authorization: "Bearer x" })).status >= 400, true, "a token is no touch");
  assert.equal(s.opened.length, 2);
});

test("a computer agents work on does not start it, and says why", async (t) => {
  const s = await served(t, { os: "linux" });
  s.move();
  const refused = await s.start(GERICO);
  assert.equal(refused.status, 403);
  assert.match(refused.error, /Agents work on this kind of computer.*Mia was not started\.$/);
  assert.equal(s.opened.length, 0);
});

test("in this service's account, whoever has their own is asked first", async (t) => {
  const s = await served(t), me = userInfo().username;
  assert.deepEqual([(await s.presence(GERICO)).confirms, (await s.presence(ADA)).confirms], [me, undefined]);
  const asked = await s.start(GERICO);
  assert.deepEqual([asked.status, asked.error], [409, `This starts Mia in the ${me} account, not in yours. Confirm it first.`]);
  assert.equal((await s.start(GERICO, { confirmed: true })).success, true);
  assert.equal((await s.start(ADA)).success, true, "nobody else is asked");
  assert.equal(s.opened.length, 2);
  const unasked = await s.record(GERICO);
  assert.deepEqual([unasked.success, s.opened.length], [true, 2], "a message alone does not start it there for them");
  assert.equal((await s.record(GERICO, "&start=1")).success, true);
  assert.equal(s.opened.length, 3, "their box, ticked, does");
  await s.record(ADA);
  assert.equal(s.opened.length, 4);
});

test("a conversation somebody starts is answered from their own account, and anybody else's from this one", async (t) => {
  for (const [login, account] of [[GERICO, "nobody"], [ADA, ""]]) {
    const s = await served(t), made = await s.converse(login);
    assert.equal(made.success, true, made.error);
    assert.equal(answeredBy({ dir: accountsDir(s.chronicleRoot), key: placeKey(made.conversation.path) })?.account ?? "", account, login);
    // Opening it calls her in their own account, with no message. In this one the first message does.
    assert.deepEqual([made.start, s.opened.map((one) => [one.folder, one.takes, one.by])], account ? [{ state: "starting", detail: "", account }, [[made.conversation.path, [], GERICO]]] : [undefined, []], login);
  }
});

test("a conversation opens where the touch does not start her, and says why she did not", async (t) => {
  const s = await served(t, { os: "linux" }), made = await s.converse(GERICO);
  assert.equal(made.success, true);
  assert.equal(made.start.state, "held");
  assert.match(made.start.detail, /Agents work on this kind of computer.*Mia was not started\.$/);
  assert.equal(s.opened.length, 0);
});

test("before anything is said, only their own account starts her", async (t) => {
  const s = await served(t);
  assert.equal((await s.before(GERICO)).status, 400, "here a seat is opened for a take");
  s.move();
  assert.equal((await s.before(GERICO)).success, true);
  assert.deepEqual(s.opened.map((one) => [one.takes, one.by]), [[[], GERICO]]);
  assert.equal((await s.before(ADA)).status, 400);
  assert.equal(s.opened.length, 1);
});
