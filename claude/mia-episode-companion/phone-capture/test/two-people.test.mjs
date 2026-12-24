// Two people with one companion in one conversation, each on their own phone (Episode 587, take 261224094832).
// Their logins are invented and sent as the headers `tailscale serve` writes. The last test runs the real page in
// two WebKit phones, and is skipped without Playwright (PHONE_CAPTURE_PLAYWRIGHT, as in scrolled-stop.test.mjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CaptureService, ConcatSegmentJoiner, FileImportDriver, resolveConfig } from "@miadi/capture-service";
import { createApp } from "../server.mjs";

const stateDir = mkdtempSync(join(tmpdir(), "two-people-state-"));
Object.assign(process.env, {
  MIADI_MIA_COMPANION_STATE_DIR: stateDir, MIADI_DECISIONS_DIR: join(stateDir, "decisions"), MIADI_MIA_DECIDE: "0", MIADI_KEEP_POSTED: "off",
  MIADI_MIA_COMPANION_PERSON_NAME: "Ada", MIADI_MIA_COMPANION_PERSON_LOGIN: "ada@tail.example",
});
const { beatAfterReply, composeWake, findEpisode, formatWake, markWakeHeard, owedOf, returnOwed, scanWorktree, spokenApart } = await import("../../scripts/mia-listen.mjs");
const { wakePrompt } = await import("../../scripts/companion-wake.mjs");
const { takeRecord } = await import("../../scripts/companion-exchange.mjs");

const EPISODE = "2026-12-24-episode-905-two-phones-fixture";
const CEREMONY = "102cc0f1-d313-461e-878f-ca67ee592513";
const GRACE = "node:human:1:grace";
const ADA_PHONE = { "tailscale-user-login": "ada@tail.example", "tailscale-user-name": "A. Lovelace", "x-forwarded-for": "100.64.0.1" };
const GRACE_PHONE = { "tailscale-user-login": "grace@tail.example", "tailscale-user-name": "G. Hopper", "x-forwarded-for": "100.64.0.2" };
const MARY_PHONE = { "tailscale-user-login": "mary@tail.example", "tailscale-user-name": "=?utf-8?q?Mary_Sh=C3=A9lley?=", "x-forwarded-for": "100.64.0.3" };
const NO_LOGIN = { "x-forwarded-for": "100.64.0.4" };
const WAV = (() => {
  const data = Buffer.alloc(3200), head = Buffer.alloc(44);
  head.write("RIFF", 0); head.writeUInt32LE(36 + data.length, 4); head.write("WAVEfmt ", 8);
  head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22); head.writeUInt32LE(8000, 24);
  head.writeUInt32LE(16000, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34); head.write("data", 36); head.writeUInt32LE(data.length, 40);
  return Buffer.concat([head, data]);
})();

async function trial({ words = [], voice } = {}) {
  const base = mkdtempSync(join(tmpdir(), "two-people-"));
  const chronicleRoot = join(base, "chronicle"), root = join(chronicleRoot, EPISODE);
  mkdirSync(join(root, "ceremonies", CEREMONY), { recursive: true });
  writeFileSync(join(root, "episode.yaml"), "episode: 905\n");
  writeFileSync(join(root, "ceremonies", CEREMONY, "notes.md"), `**Opened:** 2026-12-24T10:00:00.000Z by Mia through miadi:/api/chronicle/episodes/${EPISODE}/circle\n**Participants:** node:human:0:ada, ${GRACE}\n`);
  const config = resolveConfig({}, {
    port: 8799, host: "127.0.0.1", takesDir: join(base, "takes"), driver: "file-import",
    publicBaseUrl: "http://gaia.invalid", chronicleRoot, mwApiUrl: "http://wheel.invalid", language: "en",
  });
  const service = new CaptureService({
    config, driver: new FileImportDriver(), joiner: new ConcatSegmentJoiner(),
    transcriber: { name: "stub", async transcribe() { const said = words.shift() ?? "Hello Mia."; return { transcription: said, translation: said, model: "stub", language: "en" }; } },
    registryClient: { register: async (record) => ({ ok: true, id: record.id ?? "capture:stub" }) },
  });
  const app = createApp({
    service, chronicleRoot, uploadsDir: join(base, "uploads"), repliesDir: join(base, "replies"), listenerDir: stateDir, recoverEveryMs: 0, defaultEpisode: EPISODE, ...(voice ? { voice } : {}),
    openCompanion: async ({ takes }) => ({ state: "starting", takes }),
    askMiadi: async (login) => (login === "grace@tail.example" ? { id: GRACE, name: "Grace" } : null),
  });
  const server = createServer(app);
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const url = `http://localhost:${server.address().port}`;
  const json = async (path, init) => (await fetch(url + path, init)).json();
  const post = (path, body, headers = {}) => json(path, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
  return {
    root, url, json, post, episode: findEpisode(root),
    record: (phone) => json(`/api/takes?episode=${EPISODE}`, { method: "POST", headers: { "content-type": "audio/wav", ...phone }, body: WAV }),
    thread: (phone) => json(`/api/thread?episode=${EPISODE}`, { headers: phone }),
    message: (take) => JSON.parse(readFileSync(join(root, "captures", take, "message.json"), "utf8")),
    state: () => JSON.parse(readFileSync(join(stateDir, `${EPISODE}.json`), "utf8")),
    close: () => new Promise((done) => { server.close(done); server.closeAllConnections(); }),
  };
}

test("two people who record at once are each named, each answered, and each sees the other", async () => {
  const b = await trial({ words: ["What is left today?", "Can I see the drawing?"] });
  try {
    const [hers, theirs] = await Promise.all([b.record(ADA_PHONE), b.record(GRACE_PHONE)]);
    assert.equal(hers.success && theirs.success, true, JSON.stringify([hers, theirs]));
    assert.notEqual(hers.take, theirs.take);
    assert.deepEqual(b.message(hers.take).actor, { kind: "person", id: "ada@tail.example", name: "Ada", named_by: "host" });
    assert.deepEqual(b.message(theirs.take).actor, { kind: "person", id: "grace@tail.example", name: "Grace", named_by: "miadi", person: GRACE });

    // One wake carries both, apart, with a return for each.
    const composed = await composeWake(b.episode, { settleMs: 0 });
    assert.deepEqual([...composed.wake.takes].sort(), [hers.take, theirs.take].sort());
    const text = readFileSync(composed.wake.file, "utf8");
    assert.match(text, /NEW TAKES FROM (ADA AND GRACE|GRACE AND ADA) ·/);
    const [adaAt, graceAt] = [text.indexOf("== Ada =="), text.indexOf("== Grace ==")];
    assert.ok(adaAt > 0 && graceAt > 0);
    const part = (at, other) => text.slice(at, other > at ? other : text.indexOf("Turn budget"));
    assert.match(part(adaAt, graceAt), new RegExp(`take ${hers.take} · from Ada ·`));
    assert.match(part(graceAt, adaAt), new RegExp(`take ${theirs.take} · from Grace ·`));
    assert.doesNotMatch(part(graceAt, adaAt), new RegExp(hers.take), "nothing of Ada's is under Grace's name");
    for (const [take, name] of [[hers.take, "Ada"], [theirs.take, "Grace"]]) assert.match(text, new RegExp(`reply ${take} --episode [^\\n]+\\n  <the final return to ${name}, exactly as given>`));
    assert.doesNotMatch(text, /not known as the login/, "both are the ceremony's people");
    assert.match(wakePrompt(composed.wake, b.episode), /^NEW TAKES FROM (ADA AND GRACE|GRACE AND ADA) in episode 905\. (Ada and Grace|Grace and Ada) recorded 2 takes/);

    // Each is owed an answer of their own: the one given to Ada leaves Grace's to come back.
    markWakeHeard(b.episode, composed.wake, { beat: true });
    assert.deepEqual(owedOf(b.state()).map((one) => one.takes).sort(), [[hers.take], [theirs.take]].sort());
    const beat = { state: "answering", takes: composed.wake.takes, since: "2026-12-24T17:00:00.000Z" };
    assert.deepEqual(beatAfterReply(beat, { take: hers.take, answers: [hers.take] }).takes, [theirs.take]);
    assert.equal((await b.post("/api/replies", { episode: EPISODE, take: hers.take, text: "Ada, two things are left." })).success, true);
    const back = returnOwed(b.episode, { quietSince: 1, now: Date.now() + 3_600_000, answered: (take) => take === hers.take });
    assert.deepEqual(back, [theirs.take]);
    assert.equal((await b.post("/api/replies", { episode: EPISODE, take: theirs.take, text: "Grace, here it is." })).success, true);

    // Each phone sees both takes and both replies, with who said what.
    const seen = async (phone) => { const answer = await b.thread(phone); return { several: answer.several, takes: Object.fromEntries(answer.items.filter((one) => one.kind === "take").map((one) => [one.take, one.by])), replies: answer.items.filter((one) => one.kind === "reply").map((one) => one.text) }; };
    const replies = ["Ada, two things are left.", "Grace, here it is."];
    assert.deepEqual(await seen(ADA_PHONE), { several: true, takes: { [hers.take]: { name: "Ada", you: true }, [theirs.take]: { name: "Grace" } }, replies });
    assert.deepEqual(await seen(GRACE_PHONE), { several: true, takes: { [hers.take]: { name: "Ada" }, [theirs.take]: { name: "Grace", you: true } }, replies });
    assert.doesNotMatch(JSON.stringify(await b.thread(ADA_PHONE)), /tail\.example/, "a login is not shown to the other phone");

    // The exchange keeps who spoke.
    const line = (take) => takeRecord(b.root, scanWorktree(b.root, EPISODE).find((one) => one.takeId === take), { participation_id: `${CEREMONY}/p1` }, { via: "listener" });
    assert.deepEqual([line(theirs.take).recorded_by, line(theirs.take).spoken_by], ["grace@tail.example", "Grace"]);
  } finally { await b.close(); }
});

test("takes sent at the same moment are never one take", async () => {
  const b = await trial({ words: ["one", "two", "three"] });
  try {
    const sent = await Promise.all([b.record(ADA_PHONE), b.record(GRACE_PHONE), b.record(ADA_PHONE)]);
    assert.equal(new Set(sent.map((one) => one.take)).size, 3, sent.map((one) => one.take).join(", "));
    const kept = scanWorktree(b.root, EPISODE);
    assert.deepEqual(kept.map((one) => one.english?.text.trim()).sort(), ["one", "three", "two"], "no words were lost");
  } finally { await b.close(); }
});

test("one person's takes read as they always did, and another person alone is never taken for them", async () => {
  const b = await trial();
  try {
    const mine = await b.record(ADA_PHONE);
    const wake = (take) => formatWake(b.episode, scanWorktree(b.root, EPISODE).filter((one) => one.takeId === take));
    assert.match(wake(mine.take), /^NEW TAKE FROM ADA · [\s\S]*This is Ada speaking in the episode[\s\S]*Deliver the return to Ada's phone page/);
    assert.deepEqual((await b.thread(ADA_PHONE)).several, undefined, "alone, the page says You");
    assert.deepEqual((await b.thread(GRACE_PHONE)).items[0].by, { name: "Ada" }, "Grace reads whose take it is before she says a word");

    const hers = await b.record(GRACE_PHONE);
    assert.match(wake(hers.take), /^NEW TAKE FROM GRACE · [\s\S]*This is Grace speaking/);
    assert.doesNotMatch(wake(hers.take), /\bA(da|DA)\b/);

    // From this host, with no proxy: a recorder that knows no login is the host's person's, as before.
    const local = await b.record({});
    assert.equal(b.message(local.take).actor, undefined);
    assert.match(wake(local.take), /^NEW TAKE FROM ADA ·/);
  } finally { await b.close(); }
});

test("a login nobody of the ceremony is known by is named by its own display name, and the wake says so", async () => {
  const b = await trial();
  try {
    const stranger = await b.record(MARY_PHONE), nobody = await b.record(NO_LOGIN);
    assert.equal(stranger.success, true, "the take is kept: this service refuses nobody the tailnet lets in, as before");
    assert.deepEqual(b.message(stranger.take).actor, { kind: "person", id: "mary@tail.example", name: "Mary Shélley", named_by: "tailscale" });
    const wake = (take) => formatWake(b.episode, scanWorktree(b.root, EPISODE).filter((one) => one.takeId === take));
    assert.match(wake(stranger.take), /^NEW TAKE FROM MARY SHÉLLEY ·/);
    assert.match(wake(stranger.take), /mary@tail\.example is not known as the login of anyone this ceremony names/);
    assert.match(wake(nobody.take), /^NEW TAKE FROM SOMEONE NOT NAMED · [\s\S]*Do not take them for Ada/);
    assert.deepEqual(spokenApart(b.episode, [stranger.take, nobody.take]).map((group) => group.name), ["Mary Shélley", "someone not named"]);
  } finally { await b.close(); }
});

test("one phone that stops recording says nothing of the other", async () => {
  const b = await trial();
  try {
    const tell = (phone, recording) => b.post("/api/recorder", { episode: EPISODE, recording }, phone);
    await tell(ADA_PHONE, true);
    await tell(GRACE_PHONE, true);
    assert.equal((await tell(ADA_PHONE, false)).recording, true, "Grace still records");
    const said = await b.post("/api/replies", { episode: EPISODE, text: "I am looking." });
    assert.deepEqual([said.recording, said.recording_by], [true, ["Grace"]]);
    assert.equal((await tell(GRACE_PHONE, false)).recording, false);
  } finally { await b.close(); }
});
