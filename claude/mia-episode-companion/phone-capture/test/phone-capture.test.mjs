// node --test test/*.test.mjs — hermetic: temp chronicle, stub transcriber, stub wheel.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { CaptureService, ConcatSegmentJoiner, FileImportDriver, resolveConfig } from "@miadi/capture-service";
import { cleanContext, cleanMark, cleanSteps, createApp, followSeat, listenerState, speakable, SpokenLanguageTranscriber, TrailingSilenceTranscriber, voiceParts, withWalk } from "../server.mjs";

import { startCompanion } from "../companion-start.mjs";
import { thisProcess } from "../../scripts/companion-account.mjs";
import { createConversation } from "../../scripts/companion-place.mjs";
import { foldStarts, recoveryLines, scanWorktree } from "../../scripts/mia-listen.mjs";

const LISTENER = fileURLToPath(new URL("../../scripts/mia-listen.mjs", import.meta.url));
// Hermetic: the listener these tests run never reads the live stateloom hub.
process.env.STATELOOM_BRIDGE_URL = "http://127.0.0.1:9";
delete process.env.SMCRAFT_BRIDGE_URL;
// The phone of these tests is the host's person's.
process.env.MIADI_MIA_COMPANION_PERSON_LOGIN = "jgi@example";
const EPISODE = "2026-09-20-episode-901-phone-fixture";

async function bridge({ transcriber, voice = null, language = "fr", locate, links, publicBaseUrl = "https://gaia.example:8443", cancelWake, transcriptRetryMs, openCompanion, base = mkdtempSync(join(tmpdir(), "phone-capture-")), register = null, ...more } = {}) {
  // A take with nobody there opens Mia's seat through tide: no test may open a real one.
  const opened = [];
  const stubOpen = async ({ folder, takes }) => { opened.push({ folder, takes }); return { state: "starting", takes }; };
  const chronicleRoot = join(base, "chronicle");
  mkdirSync(join(chronicleRoot, EPISODE), { recursive: true });
  writeFileSync(join(chronicleRoot, EPISODE, "episode.yaml"), "episode: 901\n");
  const registrations = [];
  const config = resolveConfig({}, {
    port: 8799, host: "127.0.0.1", takesDir: join(base, "takes"), driver: "file-import",
    publicBaseUrl, chronicleRoot, mwApiUrl: "http://wheel.invalid", language,
  });
  const service = new CaptureService({
    config,
    driver: new FileImportDriver(),
    joiner: new ConcatSegmentJoiner(),
    transcriber,
    registryClient: { register: async (record) => { registrations.push(record); await register?.(registrations.length); return { success: true, id: record.id ?? "capture:stub" }; } },
  });
  const logged = [];
  const readGateLedger = join(base, "decisions", "read-gate.jsonl");
  const app = createApp({ service, chronicleRoot, uploadsDir: join(base, "uploads"), repliesDir: join(base, "replies"), listenerDir: join(base, "listeners"), voice, defaultEpisode: EPISODE, locate, recoverEveryMs: 0, log: (line) => logged.push(line), decisionsLedger: join(base, "decisions", "mia-return.jsonl"), readGateLedger, nextActLedger: join(base, "decisions", "companion-next-act.jsonl"), links, openCompanion: openCompanion ?? stubOpen, ...(cancelWake ? { cancelWake } : {}), ...(transcriptRetryMs ? { transcriptRetryMs } : {}), ...more });
  const server = createServer(app);
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const url = `http://127.0.0.1:${server.address().port}`;
  return { base, chronicleRoot, url, registrations, logged, opened, readGateLedger, recover: (options) => app.recoverParts(options), retry: (options) => app.retryTranscripts(options), untold: () => app.untold(EPISODE), toldSeat: app.toldSeat, close: () => server.close() };
}

const stubTranscriber = {
  name: "stub",
  async transcribe() {
    return { transcription: "Mia, je parle depuis le iPhone.", translation: "Mia, I am speaking from the iPhone.", model: "stub", language: "fr" };
  },
};

test("the read gate's verdicts wait on the page for a ruling, and one tap writes it in the gate's shape", async () => {
  const b = await bridge({ transcriber: stubTranscriber });
  try {
    const empty = await (await fetch(`${b.url}/api/rulings`)).json();
    assert.deepEqual({ success: empty.success, pending: empty.pending, decisions: empty.decisions }, { success: true, pending: 0, decisions: [] });
    mkdirSync(join(b.base, "decisions"), { recursive: true });
    const d1 = { kind: "decision", id: "rg-20261103200000000-0", at: "2026-11-03T20:00:00.000Z", mission: "write the proposal", path: "/srv/miadi/episodes/miadi-chronicle/ep/a.md", lines: 12, basis: "content", verdict: "skim", relevant: 0.5, action: "read_part", section: { key: "h3", line: 3, text: "Intent" } };
    const d2 = { kind: "decision", id: "rg-20261103200100000-1", at: "2026-11-03T20:01:00.000Z", mission: "write the proposal", path: "miadi-review:12345678-1234-1234-1234-123456789abc", lines: 40, basis: "content", verdict: "read", relevant: 0.9, action: "read_whole", section: null };
    writeFileSync(b.readGateLedger, `${JSON.stringify(d1)}\n${JSON.stringify(d2)}\n`);
    const listed = await (await fetch(`${b.url}/api/rulings`)).json();
    assert.equal(listed.pending, 2);
    assert.deepEqual(listed.decisions.map((d) => d.id), [d2.id, d1.id], "newest first");
    assert.equal(listed.decisions[1].section.line, 3);

    const ruled = await (await fetch(`${b.url}/api/rulings/${d1.id}`, { method: "POST", headers: { "content-type": "application/json", "tailscale-user-login": "jgi@example" }, body: JSON.stringify({ verdict: "read", words: "I need the intent" }) })).json();
    assert.deepEqual(ruled, { success: true, ruling: `rul-${d1.id}`, decision: d1.id, verdict: "read", agrees: true });
    const lines = readFileSync(b.readGateLedger, "utf8").trim().split("\n").map((l) => JSON.parse(l));
    assert.equal(lines.length, 3);
    assert.equal(lines[2].kind, "ruling");
    assert.equal(lines[2].source, "phone");
    assert.equal(lines[2].decided_by, "jgi@example");
    assert.equal(lines[2].words, "I need the intent");
    assert.equal(lines[2].jev_verdict, "skim");
    const after = await (await fetch(`${b.url}/api/rulings`)).json();
    assert.deepEqual(after.decisions.map((d) => d.id), [d2.id]);
    assert.equal(after.ruled, 1);

    const bad = await fetch(`${b.url}/api/rulings/${d2.id}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ verdict: "maybe" }) });
    assert.equal(bad.status, 400);
    const missing = await fetch(`${b.url}/api/rulings/rg-20261103209999999-9`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ verdict: "read" }) });
    assert.equal(missing.status, 404);
  } finally {
    b.close();
  }
});

test("an iPhone upload becomes a bundle in the episode that the listener validates", async () => {
  const b = await bridge({ transcriber: stubTranscriber });
  try {
    const audio = Buffer.from("not really aac, but bytes are bytes");
    const response = await fetch(`${b.url}/api/takes?episode=${EPISODE}`, {
      method: "POST", headers: { "content-type": "audio/mp4", "tailscale-user-login": "jgi@example" }, body: audio,
    });
    const answer = await response.json();
    assert.equal(response.status, 200, JSON.stringify(answer));
    assert.equal(answer.success, true);
    assert.match(answer.take, /^\d{12}$/);
    assert.equal(answer.english, "Mia, I am speaking from the iPhone.");

    const takeDir = join(b.chronicleRoot, EPISODE, "captures", answer.take);
    const capture = JSON.parse(readFileSync(join(takeDir, "capture.json"), "utf8"));
    assert.equal(capture.schema, "miadi.episode-capture.v1");
    assert.equal(capture.episode.path, EPISODE);
    assert.ok(capture.transcription.outputs.some((output) => output.language === "en"));
    assert.ok(existsSync(join(takeDir, `${answer.take}.m4a`)), "audio kept as .m4a, which the Chronicle gitignores");
    assert.ok(b.registrations.length >= 1, "the take was offered to the wheel");

    const shown = execFileSync("node", [LISTENER, "show", answer.take, "--no-fetch", "--episode", join(b.chronicleRoot, EPISODE)], {
      encoding: "utf8", env: { ...process.env, MIADI_MIA_COMPANION_STATE_DIR: join(b.base, "listener") },
    });
    assert.match(shown, /Mia, I am speaking from the iPhone\./);
  } finally {
    b.close();
  }
});

test("a take whose transcription fails is still stored, and says why", async () => {
  const b = await bridge({ transcriber: { name: "down", async transcribe() { throw new Error("Groq unreachable"); } } });
  try {
    const response = await fetch(`${b.url}/api/takes`, { method: "POST", headers: { "content-type": "audio/mp4" }, body: Buffer.from("bytes") });
    const answer = await response.json();
    assert.equal(answer.success, true);
    assert.match(answer.transcriptError, /Groq unreachable/);
    assert.ok(existsSync(join(b.chronicleRoot, EPISODE, "captures", answer.take, "capture.json")));
  } finally {
    b.close();
  }
});

test("refusals: a container git would track, an unknown episode, an empty body", async () => {
  const b = await bridge({ transcriber: stubTranscriber });
  try {
    const post = (query, type, body) => fetch(`${b.url}/api/takes${query}`, { method: "POST", headers: { "content-type": type }, body });
    assert.equal((await post("", "audio/webm", Buffer.from("x"))).status, 415);
    assert.equal((await post("?episode=2026-01-01-episode-1-missing", "audio/mp4", Buffer.from("x"))).status, 404);
    assert.equal((await post("?episode=../../etc", "audio/mp4", Buffer.from("x"))).status, 400);
    assert.equal((await post("", "audio/mp4", Buffer.alloc(0))).status, 400);
    const episodes = await (await fetch(`${b.url}/api/episodes`)).json();
    assert.deepEqual(episodes.episodes.map((ep) => ep.path), [EPISODE]);
    const page = await fetch(`${b.url}/`);
    assert.match(await page.text(), /Speak to your companion/);
  } finally {
    b.close();
  }
});

test("a reply posted from this host waits for the page; one forwarded from the tailnet is refused", async () => {
  const b = await bridge({ transcriber: stubTranscriber });
  try {
    const post = (headers, body) => fetch(`${b.url}/api/replies`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
    const reply = { episode: EPISODE, take: "260920235421", text: "🧠: Ada, it arrived.", origin: { multiplexer: "tmux", pane: "%1" } };
    assert.equal((await post({ "x-forwarded-for": "100.71.17.43" }, reply)).status, 403);
    assert.equal((await post({ "tailscale-user-login": "jgi@example" }, reply)).status, 403);
    const posted = await (await post({}, reply)).json();
    assert.equal(posted.success, true);

    const byTake = await (await fetch(`${b.url}/api/replies?episode=${EPISODE}&take=260920235421`)).json();
    assert.equal(byTake.replies.length, 1);
    assert.equal(byTake.replies[0].text, "🧠: Ada, it arrived.");
    assert.equal(byTake.replies[0].audio, null);
    assert.equal(byTake.replies[0].origin, undefined, "the page never sees pane ids");
    const other = await (await fetch(`${b.url}/api/replies?episode=${EPISODE}&take=260920235499`)).json();
    assert.equal(other.replies.length, 0);

    // One reply to several takes is found under each of them.
    assert.equal((await post({}, { ...reply, take: "260920235499", also: ["260920235450"], text: "🧠: Both." })).status, 200);
    for (const take of ["260920235499", "260920235450"]) {
      const [found, ...more] = (await (await fetch(`${b.url}/api/replies?episode=${EPISODE}&take=${take}`)).json()).replies;
      assert.deepEqual([found.text, found.take, found.also, more.length], ["🧠: Both.", "260920235499", ["260920235450"], 0], take);
    }
    assert.equal("also" in byTake.replies[0], false, "a reply to one take reads as it did");
    for (const wrong of [{ also: ["the first"] }, { also: "260920235450" }, { take: undefined, also: ["260920235450"] }]) assert.equal((await post({}, { ...reply, ...wrong })).status, 400, JSON.stringify(wrong));
  } finally {
    b.close();
  }
});

test("a reply written in French is asked for in French, and one in English in English", async () => {
  const requests = [];
  const voice = { async render(request) { requests.push(request); return Buffer.from("ID3"); } };
  const b = await bridge({ transcriber: stubTranscriber, voice });
  try {
    for (const text of ["Bonjour Jerry, c'est Mia. Dis-moi ce que tu veux pouvoir faire avec le studio.", "Jerry, the circle is open and I am listening."]) {
      const { id } = await (await fetch(`${b.url}/api/replies`, { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ episode: EPISODE, text, origin: { user: "mia", host: "gaia", cwd: "/srv", multiplexer: "tmux", session: "s", pane: "%1" } }) })).json();
      await fetch(`${b.url}/api/replies/${id}/voice`, { method: "POST" });
    }
    assert.deepEqual(requests.map((request) => request.lang), ["fr", "en"]);
  } finally {
    b.close();
  }
});

test("Hear Mia renders once through the voice layer as persona mia, then serves byte ranges", async () => {
  const requests = [];
  const voice = { async render(request) { requests.push(request); return Buffer.from("ID3-mp3-bytes-0123456789"); } };
  const b = await bridge({ transcriber: stubTranscriber, voice });
  try {
    const { id } = await (await fetch(`${b.url}/api/replies`, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ episode: EPISODE, take: "260920235421", text: "🧠: **Ada**, it arrived.\n\n🌸: You can speak from the desk.", origin: { user: "mia", host: "gaia", cwd: "/srv", multiplexer: "tmux", session: "s", pane: "%1" } }) })).json();
    const voiced = await (await fetch(`${b.url}/api/replies/${id}/voice`, { method: "POST" })).json();
    assert.equal(voiced.success, true);
    await fetch(`${b.url}/api/replies/${id}/voice`, { method: "POST" });
    assert.equal(requests.length, 1, "a second tap does not render a second voice");
    assert.equal(requests[0].persona, "mia");
    assert.equal(requests[0].episode, EPISODE);
    assert.equal(requests[0].origin.pane, "%1");
    assert.equal(requests[0].text, "Ada, it arrived.\n\nYou can speak from the desk.");

    const ranged = await fetch(`${b.url}/${voiced.audio}`, { headers: { range: "bytes=0-3" } });
    assert.equal(ranged.status, 206);
    assert.equal(await ranged.text(), "ID3-");
    const listed = await (await fetch(`${b.url}/api/replies?episode=${EPISODE}`)).json();
    assert.equal(listed.replies[0].audio, voiced.audio);
  } finally {
    b.close();
  }
});

test("a reply whose origin the voice layer would refuse is kept as text, flagged, and never sent to be voiced", async () => {
  const requests = [];
  const voice = { async render(request) { requests.push(request); return Buffer.from("ID3"); } };
  const b = await bridge({ transcriber: stubTranscriber, voice });
  try {
    // The origin a seat composed by hand on 2026-09-29.
    const posted = await (await fetch(`${b.url}/api/replies`, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ episode: EPISODE, text: "🧠: Ready.", origin: { host: "gaia", tmux: "some-session" } }) })).json();
    assert.equal(posted.success, true);
    assert.match(posted.unvoiced, /origin is missing user, cwd, multiplexer/);
    assert.match(posted.unvoiced, /mia-listen\.mjs reply/);
    const listed = await (await fetch(`${b.url}/api/replies?episode=${EPISODE}`)).json();
    assert.equal(listed.replies[0].text, "🧠: Ready.");
    assert.match(listed.replies[0].unvoiced, /cannot be voiced/);
    const refused = await fetch(`${b.url}/api/replies/${posted.id}/voice`, { method: "POST" });
    assert.equal(refused.status, 422);
    assert.equal((await fetch(`${b.url}/api/replies/${posted.id}/audio`)).status, 422);
    assert.equal(requests.length, 0, "the voice layer is not asked");
  } finally {
    b.close();
  }
});

// 2026-10-07: gaia rebooted, and the seat that wrote replies from %85 on 2026-10-03 was
// resumed in %19 of the same tmux session. %85 now belongs to another session.
const SELF = { host: "gaia", user: "mia" };
const WRITTEN = { user: "mia", host: "gaia", cwd: "/srv", multiplexer: "tmux", session: "episode-339-mia-companion", pane: "%85" };
const AFTER_REBOOT = [
  { session: "episode-339-mia-companion", pane: "%19" },
  { session: "miadi-swarmvault", pane: "%85" },
];
const BINDINGS = [
  { at: "2026-10-03T21:45:34.000Z", event: "session.start", session_id: "4ae4c17d", tmux: { session: "episode-339-mia-companion", pane_id: "%85" } },
  { at: "2026-10-07T14:20:00.000+00:00", event: "session.start", session_id: "other", tmux: { session: "miadi-swarmvault", pane_id: "%85" } },
  { at: "2026-10-07T14:26:53.000Z", event: "session.start", session_id: "4ae4c17d", tmux: { session: "episode-339-mia-companion", pane_id: "%19" } },
];

test("a reply whose pane a reboot renumbered follows its Claude session to the pane it was resumed in", () => {
  const at = "2026-10-03T23:04:46.000Z";
  const moved = followSeat(WRITTEN, { panes: AFTER_REBOOT, bindings: BINDINGS, self: SELF, at });
  assert.equal(moved.session, "episode-339-mia-companion");
  assert.equal(moved.pane, "%19");
  assert.equal(moved.occupantId, "4ae4c17d");
  assert.equal(moved.cwd, "/srv", "the rest of the origin is kept");
  // A reply that names its writer needs no search by pane.
  assert.equal(followSeat({ ...WRITTEN, occupantId: "4ae4c17d" }, { panes: AFTER_REBOOT, bindings: BINDINGS.slice(2), self: SELF, at }).pane, "%19");

  // Unchanged, so the voice layer gives its own reason:
  assert.equal(followSeat(WRITTEN, { panes: [{ session: "episode-339-mia-companion", pane: "%85" }], bindings: BINDINGS, self: SELF, at }), null, "the pane is still live");
  assert.equal(followSeat(WRITTEN, { panes: AFTER_REBOOT, bindings: [], self: SELF, at }), null, "no binding names the writer");
  const reused = { at: "2026-10-07T14:00:00Z", event: "session.start", session_id: "stranger", tmux: { session: "episode-339-mia-companion", pane_id: "%85" } };
  assert.equal(followSeat(WRITTEN, { panes: AFTER_REBOOT, bindings: [reused, BINDINGS[2]], self: SELF, at }), null,
    "whoever took that pane id after the reply was written is not its writer");
  assert.equal(followSeat(WRITTEN, { panes: AFTER_REBOOT, bindings: [...BINDINGS, { at: "2026-10-07T15:00:00Z", event: "session.end", session_id: "4ae4c17d", tmux: null }], self: SELF, at }), null, "the seat was closed");
  assert.equal(followSeat(WRITTEN, { panes: [{ session: "episode-339-mia-companion", pane: "%7" }], bindings: BINDINGS, self: SELF, at }), null, "the binding names a pane that is not live");
  assert.equal(followSeat(WRITTEN, { panes: AFTER_REBOOT, bindings: BINDINGS, self: { host: "ilex", user: "mia" }, at }), null, "another host's panes are not read here");
  assert.equal(followSeat(WRITTEN, { panes: null, bindings: BINDINGS, self: SELF, at }), null, "no tmux server answered");
});

test("a reply is voiced as it is posted, through the pane its seat is in now", async () => {
  const requests = [];
  const voice = { async render(request) { requests.push(request); return Buffer.from("ID3"); } };
  const locate = (origin, at) => followSeat(origin, { panes: AFTER_REBOOT, bindings: BINDINGS, self: SELF, at });
  const b = await bridge({ transcriber: stubTranscriber, voice, locate });
  try {
    const posted = await (await fetch(`${b.url}/api/replies`, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ episode: EPISODE, text: "🧠: Seminar, part three.", origin: WRITTEN }) })).json();
    assert.equal(posted.unvoiced, undefined);
    assert.equal(requests.length, 1, "voiced at post, before any tap");
    assert.equal(requests[0].origin.pane, "%19");
    const listed = await (await fetch(`${b.url}/api/replies?episode=${EPISODE}`)).json();
    assert.equal(listed.replies[0].audio, `api/replies/${posted.id}/audio`);
  } finally {
    b.close();
  }
});

test("a long reply is voiced in parts the engine can render inside the voice layer's budget, joined in order", async () => {
  // 2181 characters took Edge-TTS 133 s on 2026-10-07; the voice layer allows 120 s.
  const sentence = "The third field is the one where a relation is held across a restart. ";
  const text = `Seminar, part three of three.\n\n${sentence.repeat(18).trim()}\n\n${sentence.repeat(12).trim()}`;
  const parts = voiceParts(text);
  assert.ok(parts.length > 1);
  assert.ok(parts.every((part) => part.length <= 900), "every part fits the budget");
  assert.equal(parts.join(" ").replace(/\s+/g, " "), text.replace(/\s+/g, " "), "no word is lost or reordered");
  assert.deepEqual(voiceParts("Short reply."), ["Short reply."]);
  assert.equal(voiceParts("x".repeat(2000)).join(""), "x".repeat(2000), "a word longer than a part is still cut");

  const requests = [];
  const voice = { async render(request) { requests.push(request); return Buffer.from(`[${requests.length - 1}]`); } };
  const b = await bridge({ transcriber: stubTranscriber, voice });
  try {
    const posted = await (await fetch(`${b.url}/api/replies`, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ episode: EPISODE, text: `🧠: ${text}`, origin: { ...WRITTEN, pane: "%1" } }) })).json();
    assert.equal(posted.unvoiced, undefined);
    assert.equal(requests.length, parts.length);
    const audio = await (await fetch(`${b.url}/api/replies/${posted.id}/audio`)).text();
    assert.equal(audio, parts.map((_, index) => `[${index}]`).join(""), "the parts play in the order they were written");
  } finally {
    b.close();
  }
});

test("a refusal from the voice layer reaches the seat that posted the reply", async () => {
  const voice = { async render() { throw new Error('session "s" is live but holds no pane %85'); } };
  const b = await bridge({ transcriber: stubTranscriber, voice });
  try {
    const posted = await (await fetch(`${b.url}/api/replies`, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ episode: EPISODE, text: "🧠: Ready.", origin: { ...WRITTEN, session: "s" } }) })).json();
    assert.equal(posted.success, true, "the text is kept");
    assert.match(posted.unvoiced, /the voice layer refused: session "s" is live but holds no pane %85/);
  } finally {
    b.close();
  }
});

test("without a voice layer, Hear Mia says so instead of substituting another voice", async () => {
  const b = await bridge({ transcriber: stubTranscriber });
  try {
    const { id } = await (await fetch(`${b.url}/api/replies`, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ episode: EPISODE, text: "hello" }) })).json();
    const answer = await fetch(`${b.url}/api/replies/${id}/voice`, { method: "POST" });
    assert.equal(answer.status, 503);
    assert.equal(speakable("## Next\n- `mia-listen` **now**"), "Next\nmia-listen now");
  } finally {
    b.close();
  }
});

test("spoken English gives one English transcript, not two files fighting over _EN.txt", async () => {
  const calls = [];
  const inner = { name: "stub", async transcribe(_path, _name, options) {
    calls.push(options.language);
    return { transcription: "Mia, I am speaking English.", translation: "Mia, I'm speaking English.", model: "stub", language: options.language };
  } };
  const b = await bridge({ transcriber: new SpokenLanguageTranscriber(inner, "en"), language: "en" });
  try {
    const answer = await (await fetch(`${b.url}/api/takes`, { method: "POST", headers: { "content-type": "audio/mp4" }, body: Buffer.from("bytes") })).json();
    assert.equal(answer.success, true, JSON.stringify(answer));
    assert.deepEqual(calls, ["en"]);
    assert.equal(answer.english, "Mia, I am speaking English.", "the English transcription, not a re-translation");
    const capture = JSON.parse(readFileSync(join(b.chronicleRoot, EPISODE, "captures", answer.take, "capture.json"), "utf8"));
    assert.deepEqual(capture.transcription.outputs.map((output) => output.language), ["en"]);
    const shown = execFileSync("node", [LISTENER, "show", answer.take, "--no-fetch", "--episode", join(b.chronicleRoot, EPISODE)], {
      encoding: "utf8", env: { ...process.env, MIADI_MIA_COMPANION_STATE_DIR: join(b.base, "listener") },
    });
    assert.match(shown, /Mia, I am speaking English\./);
  } finally {
    b.close();
  }
});

test("the transcriber hears the take with silence after it, so the last words are not dropped", async (t) => {
  try { execFileSync("ffmpeg", ["-version"], { stdio: "ignore" }); } catch (_) { t.skip("ffmpeg is not installed"); return; }
  const base = mkdtempSync(join(tmpdir(), "phone-capture-silence-"));
  const take = join(base, "take.m4a");
  execFileSync("ffmpeg", ["-loglevel", "error", "-f", "lavfi", "-i", "sine=frequency=440:duration=1", "-c:a", "aac", take]);
  const notAudio = join(base, "not-audio.m4a");
  writeFileSync(notAudio, "bytes");
  const heard = [];
  const inner = { name: "stub", async transcribe(path, name) {
    const seconds = path === notAudio ? 0
      : Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", path], { encoding: "utf8" }));
    heard.push({ path, name, seconds });
    return { transcription: "heard", translation: "heard", model: "stub", language: "en" };
  } };
  const transcriber = new TrailingSilenceTranscriber(inner, 3);
  await transcriber.transcribe(take, "take.m4a", { language: "en" });
  assert.equal(heard[0].name, "take.m4a");
  assert.ok(heard[0].seconds > 3.5, `heard ${heard[0].seconds}s, expected the take plus 3s of silence`);
  assert.equal(existsSync(heard[0].path), false, "the padded copy is removed");

  await transcriber.transcribe(notAudio, "not-audio.m4a", { language: "en" });
  assert.equal(heard[1].path, notAudio, "a file ffmpeg refuses reaches the inner transcriber as it is");
});

test("the page is told whether a seat is listening on the episode", async () => {
  const b = await bridge({ transcriber: stubTranscriber });
  try {
    const listeners = join(b.base, "listeners");
    mkdirSync(listeners, { recursive: true });
    const beat = (at, pid) => writeFileSync(join(listeners, `${EPISODE}.listening.json`), JSON.stringify({ pid, at, since: at }));

    const quiet = await (await fetch(`${b.url}/api/replies?episode=${EPISODE}`)).json();
    assert.equal(quiet.listening, false, "no heartbeat means nobody is in the room");
    assert.equal(quiet.presence.state, "away");

    beat(new Date().toISOString(), process.pid);
    const heard = await (await fetch(`${b.url}/api/replies?episode=${EPISODE}`)).json();
    assert.equal(heard.listening, true);
    assert.equal(heard.presence.state, "listening");

    beat(new Date(Date.now() - 5 * 60 * 1000).toISOString(), process.pid);
    assert.equal(listenerState(listeners, EPISODE).state, "away", "a stale heartbeat is not a listener");

    beat(new Date().toISOString(), 2147480000);
    assert.equal(listenerState(listeners, EPISODE).state, "away", "a heartbeat from a dead process is not a listener");

    // await exits when it wakes, so its pid is gone while Mia answers. The room is not empty.
    const state = (fields) => writeFileSync(join(listeners, `${EPISODE}.listening.json`), JSON.stringify(fields));
    state({ state: "answering", takes: ["260929100901"], at: new Date(Date.now() - 6 * 60 * 1000).toISOString(), pid: 2147480000 });
    const answering = await (await fetch(`${b.url}/api/replies?episode=${EPISODE}`)).json();
    assert.equal(answering.listening, true, "a seat answering a take is in the room");
    assert.deepEqual(answering.presence, { state: "answering", takes: ["260929100901"], marks: [], seat: null, companion: null, start: null, takeStarts: true });
    state({ state: "answering", takes: ["260929100901"], at: new Date(Date.now() - 16 * 60 * 1000).toISOString() });
    assert.equal(listenerState(listeners, EPISODE).state, "away", "an answer that never came ends after fifteen minutes");
    state({ state: "answered", takes: ["260929100901"], at: new Date().toISOString() });
    assert.equal(listenerState(listeners, EPISODE).state, "answered");
    state({ state: "answered", takes: ["260929100901"], at: new Date(Date.now() - 3 * 60 * 1000).toISOString() });
    assert.equal(listenerState(listeners, EPISODE).state, "away", "a seat that answered and never re-armed has left");

    // Until the wake is out, the listener names itself: when it has ended, nobody has the take and nobody answers it.
    const seat = (fields) => writeFileSync(join(listeners, `${EPISODE}.json`), JSON.stringify({ version: 1, baseline: [], ...fields }));
    const heardOf = async (rec) => { const said = await (await fetch(`${b.url}/api/takes/part?rec=${rec}`)).json(); return said.heard; };
    const rec = "rec-test-0601", kept = (await (await fetch(`${b.url}/api/takes?episode=${EPISODE}&rec=${rec}`, { method: "POST", headers: { "content-type": "audio/mp4" }, body: Buffer.from("bytes") })).json()).take;
    seat({ delivered: [`${kept}:abc`], giving: { ...thisProcess(), keys: [`${kept}:abc`], marks: [], owed: [] } });
    state({ state: "answering", takes: [kept], giving: thisProcess(), at: new Date().toISOString() });
    assert.equal(listenerState(listeners, EPISODE).state, "answering");
    assert.equal(await heardOf(rec), false, "written down, and not with the seat yet");
    for (const gone of [{ pid: 2147480000 }, { ...thisProcess(), started: "1" }]) {
      state({ state: "answering", takes: [kept], giving: gone, at: new Date().toISOString() });
      assert.equal(listenerState(listeners, EPISODE).state, "away", "its listener has ended, or its id is another process's now");
    }
    assert.equal(await heardOf(rec), false, "the page does not say that it was heard");
    state({ state: "answering", takes: [kept], at: new Date().toISOString() });
    seat({ delivered: [`${kept}:abc`] });
    assert.equal(await heardOf(rec), true);

    // A seat woken by marks on the drawings says which, so a page can say "Mia is answering your mark".
    state({ state: "answering", takes: [], marks: ["m-0mvg4iw5pd4sg", "not a mark", 7, "m-2"], at: new Date().toISOString() });
    const marking = await (await fetch(`${b.url}/api/thread?episode=${EPISODE}`)).json();
    assert.deepEqual(marking.presence, { state: "answering", takes: [], marks: ["m-0mvg4iw5pd4sg", "m-2"], seat: null, companion: null, start: null, takeStarts: true });
    state({ state: "answered", takes: [], marks: ["m-2"], at: new Date().toISOString() });
    assert.deepEqual(listenerState(listeners, EPISODE), { state: "answered", takes: [], marks: ["m-2"] });
    state({ state: "answered", takes: [], marks: ["m-2"], at: new Date(Date.now() - 3 * 60 * 1000).toISOString() });

    const stored = await (await fetch(`${b.url}/api/takes`, { method: "POST", headers: { "content-type": "audio/mp4" }, body: Buffer.from("bytes") })).json();
    assert.equal(stored.listening, false, "the answer to a take says whether it will be heard");
    assert.equal(stored.presence.state, "away");
  } finally {
    b.close();
  }
});

// Episode 339, 2026-10-08: the page says when Ada records, and the seat that posts a
// reply then is told so; and the conversation is one thread of takes and replies.
test("while the page says Ada is recording, a reply posted then is told so, and the state lapses when he stops", async () => {
  const b = await bridge({ transcriber: stubTranscriber });
  try {
    const recorder = (recording) => fetch(`${b.url}/api/recorder`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ episode: EPISODE, recording }) }).then((r) => r.json());
    const reply = () => fetch(`${b.url}/api/replies`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ episode: EPISODE, text: "🧠: Ready." }) }).then((r) => r.json());
    assert.equal((await reply()).recording, undefined, "nobody records yet");
    assert.equal((await recorder(true)).recording, true);
    const state = await (await fetch(`${b.url}/api/recorder?episode=${EPISODE}`)).json();
    assert.equal(state.recording, true);
    assert.ok(state.since);
    assert.equal((await reply()).recording, true, "the seat is told he is recording");
    const listed = await (await fetch(`${b.url}/api/replies?episode=${EPISODE}`)).json();
    assert.equal(listed.recorder.recording, true, "the page reads it too");
    assert.equal((await recorder(false)).recording, false);
    assert.equal((await reply()).recording, undefined);
  } finally {
    b.close();
  }
});

test("the thread holds every take and reply of the episode in the order they happened", async () => {
  const b = await bridge({ transcriber: stubTranscriber });
  try {
    const take = "261008071849";
    const folder = join(b.chronicleRoot, EPISODE, "captures", take);
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, "capture.json"), JSON.stringify({ storedAt: "2026-10-08T11:19:09.914Z" }));
    writeFileSync(join(folder, `transcription_${take}_EN.txt`), "These are good.\n");
    mkdirSync(join(b.chronicleRoot, EPISODE, "captures", "not-a-take"), { recursive: true });
    await fetch(`${b.url}/api/replies`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ episode: EPISODE, take, text: "🧠: Heard." }) });
    const answer = await (await fetch(`${b.url}/api/thread?episode=${EPISODE}`)).json();
    assert.equal(answer.success, true);
    assert.deepEqual(answer.items.map((item) => item.kind), ["take", "reply"]);
    assert.equal(answer.items[0].take, take);
    assert.equal(answer.items[0].text, "These are good.");
    assert.equal(answer.items[1].text, "🧠: Heard.");
    assert.equal(answer.items[1].origin, undefined, "the page never sees pane ids");
    assert.equal(answer.recorder.recording, false);
  } finally {
    b.close();
  }
});

// jgwill/jgtsrc#190, 2026-10-09: the trading chart records spoken notes for labelled
// examples through /api/takes, from another origin, and marks them as labelling notes.
test("the trading chart may post a labelling note; another origin may not", async () => {
  const b = await bridge({ transcriber: stubTranscriber });
  try {
    const chart = "https://trading.tail3b11eb.ts.net";
    const pre = await fetch(`${b.url}/api/takes`, { method: "OPTIONS", headers: { origin: chart, "access-control-request-method": "POST" } });
    assert.equal(pre.status, 204);
    assert.equal(pre.headers.get("access-control-allow-origin"), chart);
    assert.match(pre.headers.get("access-control-allow-headers") || "", /content-type/);
    const stranger = await fetch(`${b.url}/api/takes`, { method: "OPTIONS", headers: { origin: "https://elsewhere.example" } });
    assert.equal(stranger.status, 403);
    assert.equal(stranger.headers.get("access-control-allow-origin"), null);

    const posted = await fetch(`${b.url}/api/takes?episode=${EPISODE}&purpose=labelling`, {
      method: "POST", headers: { origin: chart, "content-type": "audio/mp4" }, body: Buffer.from("a spoken note"),
    });
    assert.equal(posted.headers.get("access-control-allow-origin"), chart);
    const answer = await posted.json();
    assert.equal(answer.success, true, JSON.stringify(answer));
    assert.equal(answer.purpose, "labelling");
    const purpose = JSON.parse(readFileSync(join(b.chronicleRoot, EPISODE, "captures", answer.take, "purpose.json"), "utf8"));
    assert.equal(purpose.purpose, "labelling");

    const unknown = await fetch(`${b.url}/api/takes?episode=${EPISODE}&purpose=gossip`, { method: "POST", headers: { "content-type": "audio/mp4" }, body: Buffer.from("x") });
    assert.equal(unknown.status, 400);
  } finally {
    b.close();
  }
});

// Ada, Episode 120, 2026-10-12: a few minutes of recording were lost when the recorder
// failed at Stop. The page now sends what it captured every 10 seconds.
const part = (b, rec, offset, bytes) => fetch(`${b.url}/api/takes/part?episode=${EPISODE}&rec=${rec}&offset=${offset}`, {
  method: "POST", headers: { "content-type": "audio/mp4" }, body: bytes,
});

test("parts of a recording are appended in order; a resent part is ignored and a gap is answered with what gaia holds", async () => {
  const b = await bridge({ transcriber: stubTranscriber });
  try {
    const rec = "rec-test-0001";
    assert.equal((await (await part(b, rec, 0, Buffer.from("aaaa"))).json()).bytes, 4);
    assert.equal((await (await part(b, rec, 0, Buffer.from("aaaa"))).json()).bytes, 4, "a resent part changes nothing");
    assert.equal((await (await part(b, rec, 2, Buffer.from("aabb"))).json()).bytes, 6, "an overlapping part keeps its new tail");
    const gap = await part(b, rec, 10, Buffer.from("cc"));
    assert.equal(gap.status, 409);
    assert.equal((await gap.json()).bytes, 6, "a gap is told where gaia's copy ends");
    assert.equal(readFileSync(join(b.base, "uploads", `rec-${rec}.part`), "utf8"), "aaaabb");
  } finally {
    b.close();
  }
});

test("a recording the phone never finishes becomes a take, and sending it later does not store it twice", async () => {
  const b = await bridge({ transcriber: stubTranscriber });
  try {
    const rec = "rec-test-0002";
    await part(b, rec, 0, Buffer.from("not really aac, "));
    await part(b, rec, 16, Buffer.from("but it was said"));
    const diagnostic = await fetch(`${b.url}/api/takes/diagnostic`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ rec, episode: EPISODE, kind: "recorder-error", name: "UnknownError", seconds: 182 }),
    });
    assert.equal((await diagnostic.json()).held, 31);
    assert.ok(b.logged.some((line) => line.includes(rec) && line.includes("UnknownError")), "the page's account reaches the log");

    assert.equal((await b.recover()).length, 0, "a recording still growing is left alone");
    const recovered = await b.recover({ now: Date.now() + 10 * 60 * 1000 });
    assert.equal(recovered.length, 1);
    const take = recovered[0].take;
    assert.ok(existsSync(join(b.chronicleRoot, EPISODE, "captures", take, "capture.json")), "the recovered take is in the episode");
    assert.equal(existsSync(join(b.base, "uploads", `rec-${rec}.part`)), false, "the part is gone once it is a take");

    const again = await fetch(`${b.url}/api/takes?episode=${EPISODE}&rec=${rec}`, {
      method: "POST", headers: { "content-type": "audio/mp4" }, body: Buffer.from("not really aac, but it was said"),
    });
    const answer = await again.json();
    assert.equal(answer.success, true);
    assert.equal(answer.take, take, "the page is answered with the take gaia already stored");
    assert.equal(answer.already, "recovered");
  } finally {
    b.close();
  }
});

// Episode 587, take 261210220958: a page that closed or reloaded while recording asks gaia what it
// holds before it sends what the phone kept.
test("gaia says what it holds of a recording: none, then open with its bytes, then stored with its take", async () => {
  const b = await bridge({ transcriber: stubTranscriber });
  try {
    const rec = "rec-test-0009";
    const held = async () => (await fetch(`${b.url}/api/takes/part?episode=${EPISODE}&rec=${rec}`)).json();
    assert.deepEqual(await held(), { success: true, rec, state: "none", bytes: 0, take: null, whole: false, updatedAt: null });
    await part(b, rec, 0, Buffer.from("not really aac, "));
    const open = await held();
    assert.equal(open.state, "open");
    assert.equal(open.bytes, 16);
    const stored = await (await fetch(`${b.url}/api/takes?episode=${EPISODE}&rec=${rec}`, {
      method: "POST", headers: { "content-type": "audio/mp4" }, body: Buffer.from("not really aac, but it was said"),
    })).json();
    const after = await held();
    assert.equal(after.state, "stored");
    assert.equal(after.take, stored.take);
    assert.equal((await fetch(`${b.url}/api/takes/part?rec=no`)).status, 400);
  } finally {
    b.close();
  }
});

test("a recording another page sent while it was still made keeps its end: the longer one is stored, and names the shorter", async () => {
  const b = await bridge({ transcriber: stubTranscriber });
  const whole = async (rec, words) => (await fetch(`${b.url}/api/takes?episode=${EPISODE}&rec=${rec}`, { method: "POST", headers: { "content-type": "audio/mp4" }, body: Buffer.from(words) })).json();
  const kept = (take) => JSON.parse(readFileSync(join(b.chronicleRoot, EPISODE, "captures", take, "recovery.json"), "utf8"));
  try {
    // The end comes with Stop & send.
    await part(b, "rec-test-0020", 0, Buffer.from("the start, "));
    const short = await whole("rec-test-0020", "the start, the middle, ");
    const long = await whole("rec-test-0020", "the start, the middle, and the end");
    assert.notEqual(long.take, short.take);
    assert.equal(long.already, undefined, "more of it is not 'already stored'");
    assert.equal(long.supersedes, short.take);
    assert.equal(kept(short.take).supersededBy, long.take);
    assert.equal((await whole("rec-test-0020", "the start, the middle, and the end")).already, "stored", "the same again is one take");
    assert.equal((await whole("rec-test-0020", "the start, ")).take, long.take, "and so is a shorter one");

    // The end comes in parts, and the page that made it is closed before Stop: gaia still has all it was sent.
    const early = await whole("rec-test-0021", "one, two, ");
    const reopened = await (await part(b, "rec-test-0021", 10, Buffer.from("three"))).json();
    assert.deepEqual([reopened.reopened, reopened.bytes], [true, 0]);
    await part(b, "rec-test-0021", 0, Buffer.from("one, two, three"));
    assert.deepEqual(await b.recover({ now: Date.now() + 10_000 }), [], "it may still be going on");
    const [found] = await b.recover({ now: Date.now() + 10 * 60_000 });
    assert.equal(kept(early.take).supersededBy, found.take);
  } finally {
    b.close();
  }
});

test("gaia says that it holds a recording whole while its words are still being written, and a short one sent twice is one take", async () => {
  let written;
  const words = new Promise((done) => { written = done; });
  const b = await bridge({ transcriber: { name: "stub", async transcribe() { await words; return { transcription: "Short.", translation: "Short.", model: "stub", language: "en" }; } } });
  const rec = "rec-test-0022"; // a few seconds: Stop came before its first part
  const send = async () => (await fetch(`${b.url}/api/takes?episode=${EPISODE}&rec=${rec}`, { method: "POST", headers: { "content-type": "audio/mp4" }, body: Buffer.from("a short one") })).json();
  const where = async () => (await fetch(`${b.url}/api/takes/part?rec=${rec}`)).json();
  try {
    const first = send();
    let said = await where();
    for (let turn = 0; !said.whole && turn < 100; turn += 1) { await new Promise((done) => setTimeout(done, 20)); said = await where(); }
    assert.deepEqual([said.state, said.whole, said.bytes, said.coming], ["open", true, 11, 11]);
    assert.deepEqual(await b.recover({ now: Date.now() + 10 * 60_000 }), [], "it is being stored: nothing recovers it beside that");
    const second = send(); // the first answer was lost, and the phone sent it again
    written();
    const [one, two] = [await first, await second];
    assert.equal(two.already, "stored");
    assert.equal(two.take, one.take);
    said = await where();
    assert.deepEqual([said.state, said.take, said.whole, said.words, said.heard], ["stored", one.take, true, { state: "here" }, false]);
  } finally {
    written();
    b.close();
  }
});

test("a recording that arrived whole before the service stopped is stored at the next sweep, and its end is not said to be missing", async () => {
  const b = await bridge({ transcriber: stubTranscriber });
  const rec = "rec-test-0023", uploads = join(b.base, "uploads"), now = new Date().toISOString();
  try {
    mkdirSync(uploads, { recursive: true });
    writeFileSync(join(uploads, `rec-${rec}.part`), "all of it");
    writeFileSync(join(uploads, `rec-${rec}.json`), JSON.stringify({ rec, episode: EPISODE, type: "audio/mp4", extension: "m4a", state: "open", whole: true, bytes: 9, startedAt: now, updatedAt: now, diagnostics: [], from: { login: "" } }));
    const [found] = await b.recover({ now: Date.now() });
    assert.equal(found.success, true);
    const said = await (await fetch(`${b.url}/api/takes/part?rec=${rec}`)).json();
    assert.deepEqual([said.state, said.take, said.whole], ["stored", found.take, true]);
    assert.equal(existsSync(join(b.chronicleRoot, EPISODE, "captures", found.take, "recovery.json")), false);
  } finally {
    b.close();
  }
});

test("a take sent whole closes its parts, so nothing is recovered from them later", async () => {
  const b = await bridge({ transcriber: stubTranscriber });
  try {
    const rec = "rec-test-0003";
    await part(b, rec, 0, Buffer.from("partial"));
    const stored = await (await fetch(`${b.url}/api/takes?episode=${EPISODE}&rec=${rec}`, {
      method: "POST", headers: { "content-type": "audio/mp4" }, body: Buffer.from("partial and the rest"),
    })).json();
    assert.equal(stored.success, true);
    assert.equal((await b.recover({ now: Date.now() + 10 * 60 * 1000 })).length, 0);
  } finally {
    b.close();
  }
});


// Ada, 2026-10-12: "we should have a thumbs up on the actual message that you send".
test("a thumb on a reply is kept with its text's hash, the latest one counts, and the thread shows it", async () => {
  const b = await bridge({ transcriber: stubTranscriber });
  try {
    const posted = await (await fetch(`${b.url}/api/replies`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ episode: EPISODE, text: "The big test went through.", seat: "test", origin: { user: "mia", host: "gaia" } }),
    })).json();
    assert.equal(posted.success, true, JSON.stringify(posted));
    const id = posted.id;
    const thumb = (value) => fetch(`${b.url}/api/replies/${id}/feedback`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ value }) });
    assert.equal((await (await thumb("down")).json()).value, "down");
    assert.equal((await (await thumb("up")).json()).value, "up");
    assert.equal((await thumb("maybe")).status, 400);
    const thread = await (await fetch(`${b.url}/api/thread?episode=${EPISODE}`)).json();
    assert.equal(thread.items.find((item) => item.id === id).feedback, "up");
    const kept = readFileSync(join(b.base, "replies", "feedback", `${EPISODE}.jsonl`), "utf8").trim().split("\n").map((line) => JSON.parse(line));
    assert.equal(kept.length, 2);
    assert.match(kept[1].text_sha256, /^[0-9a-f]{64}$/);
    assert.equal((await thumb("")).status, 200, "a thumb can be taken back");
  } finally {
    b.close();
  }
});

// Ada, 2026-10-12: "when you relate to something very important they would be joined on
// the actual reply". Only labelled http(s) links are kept, at most six.
test("a reply carries the cards for what it names, cleaned, and the thread shows them", async () => {
  const b = await bridge({ transcriber: stubTranscriber });
  try {
    const related = [
      { label: "Marks spec", href: "https://miadi.example/chronicle/ep?file=spec.md", kind: "file" },
      { label: "No scheme", href: "javascript:alert(1)", kind: "file" },
      { label: "", href: "https://example.com/unlabelled" },
      { label: "Review", href: "https://miadi-review-service.vercel.app/review/x", kind: "Not A Kind" },
    ];
    const { id } = await (await fetch(`${b.url}/api/replies`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ episode: EPISODE, text: "See the spec.", related, origin: { user: "mia", host: "gaia" } }),
    })).json();
    const thread = await (await fetch(`${b.url}/api/thread?episode=${EPISODE}`)).json();
    const shown = thread.items.find((item) => item.id === id).related;
    assert.deepEqual(shown, [
      { label: "Marks spec", href: "https://miadi.example/chronicle/ep?file=spec.md", kind: "file" },
      { label: "Review", href: "https://miadi-review-service.vercel.app/review/x", kind: "link" },
    ]);
  } finally {
    b.close();
  }
});

// What Orpheus made in a conversation's folder: the page reads it by the card, and nothing else is read that way.
test("a file a reply's card names is read through the reply, and no other path is", async () => {
  const b = await bridge({ transcriber: stubTranscriber });
  try {
    const root = join(b.chronicleRoot, EPISODE);
    mkdirSync(join(root, "ceremonies/c/made"), { recursive: true });
    writeFileSync(join(root, "ceremonies/c/made/answer.mp3"), "sound");
    writeFileSync(join(b.chronicleRoot, "outside.mp3"), "not of the episode");
    symlinkSync(join(b.chronicleRoot, "outside.mp3"), join(root, "ceremonies/c/made/link.mp3"));
    const href = "https://miadi.example/chronicle/ep?file=x";
    const related = [
      { label: "Answer", href, kind: "sound", file: "ceremonies/c/made/answer.mp3" },
      { label: "Outside", href, kind: "sound", file: "../outside.mp3" },
      { label: "Link", href, kind: "sound", file: "ceremonies/c/made/link.mp3" },
      { label: "Program", href, kind: "file", file: "ceremonies/c/made/program.js" },
      { label: "Hidden", href, kind: "file", file: ".git/notes.txt" },
    ];
    const { id } = await (await fetch(`${b.url}/api/replies`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ episode: EPISODE, text: "Two bars.", related, origin: { user: "mia", host: "gaia" } }),
    })).json();
    const thread = await (await fetch(`${b.url}/api/thread?episode=${EPISODE}`)).json();
    const shown = thread.items.find((item) => item.id === id).related;
    assert.deepEqual(shown[0], { label: "Answer", href, kind: "sound", open: `api/replies/${id}/files/0` });
    assert.deepEqual(shown.map((card) => Boolean(card.open)), [true, false, true, false, false]);
    const heard = await fetch(`${b.url}/${shown[0].open}`);
    assert.equal(heard.status, 200);
    assert.equal(heard.headers.get("content-type"), "audio/mpeg");
    assert.equal(await heard.text(), "sound");
    for (const n of [1, 2, 3, 4, 9]) assert.equal((await fetch(`${b.url}/api/replies/${id}/files/${n}`)).status, 404, `card ${n}`);
  } finally {
    b.close();
  }
});

// Ada, 2026-10-12: "a thumbs up could reinforce the loop". The reply keeps the loop that
// made it, and a thumb becomes a ruling on its Jev run, in lane-check's shape.
test("a thumb on a reply that carries its loop is written as a ruling on that Jev run", async () => {
  const b = await bridge({ transcriber: stubTranscriber });
  try {
    const loop = { jev_record: "51f54c36-a03d-448a-86b1-d8fb8be122a0", run_id: "run-1", decider: "jev-1.13.0",
      flags: ["asks_answered"], revised_after_check: true, facts: ["committed 488fa03"], extra: "dropped" };
    const { id } = await (await fetch(`${b.url}/api/replies`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ episode: EPISODE, take: "261012155615", text: "The loop is kept.", loop, origin: { user: "mia", host: "gaia" } }),
    })).json();
    const stored = readFileSync(join(b.base, "replies", `${EPISODE}.jsonl`), "utf8").trim().split("\n").map((l) => JSON.parse(l)).find((r) => r.id === id);
    assert.equal(stored.loop.jev_record, loop.jev_record);
    assert.equal(stored.loop.extra, undefined, "only the loop's known fields are kept");
    const answer = await (await fetch(`${b.url}/api/replies/${id}/feedback`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ value: "up" }) })).json();
    assert.equal(answer.ruling, `rul-${loop.jev_record}`);
    await fetch(`${b.url}/api/replies/${id}/feedback`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ value: "" }) });
    const rulings = readFileSync(join(b.base, "decisions", "mia-return.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
    assert.equal(rulings.length, 1, "taking a thumb back writes no ruling");
    assert.deepEqual({ kind: rulings[0].kind, decision_id: rulings[0].decision_id, verdict: rulings[0].verdict, source: rulings[0].source },
      { kind: "ruling", decision_id: loop.jev_record, verdict: "ready", source: "thumb" });
  } finally {
    b.close();
  }
});


// Episode 587, review A4: the reply carries the next-act run it answers, and a 👍 rules on it.
test("a 👍 on a reply carrying its next-act run is a ruling on that run, in the protocol's shape; a 👎 writes none there", async () => {
  const b = await bridge({ transcriber: stubTranscriber });
  try {
    const post = async (take, next_act) => (await (await fetch(`${b.url}/api/replies`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ episode: EPISODE, take, text: "Done in the seat.", next_act, origin: { user: "mia", host: "gaia" } }),
    })).json()).id;
    const thumb = async (id, value) => (await fetch(`${b.url}/api/replies/${id}/feedback`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ value }) })).json();
    const first = await post("261206010101", { model: "companion-next-act", decision_id: "cna-20261206011530105", outcome: "act_in_seat", acted: "steer_running_session", seat_ruled: true, extra: "dropped" });
    const second = await post("261206020202", { decision_id: "cna-20261206011531479", outcome: "seat_decides", acted: null });
    const third = await post("261206030303", { decision_id: "bad id" });
    const stored = readFileSync(join(b.base, "replies", `${EPISODE}.jsonl`), "utf8").trim().split("\n").map((l) => JSON.parse(l));
    assert.deepEqual(stored.find((r) => r.id === first).next_act,
      { model: "companion-next-act", decision_id: "cna-20261206011530105", outcome: "act_in_seat", acted: "steer_running_session", seat_ruled: true });
    assert.equal(stored.find((r) => r.id === third).next_act, undefined, "a run id that does not read is not kept");

    const up = await thumb(first, "up");
    const down = await thumb(first, "down");
    const none = await thumb(second, "up");
    assert.equal(up.next_act_ruling, `rul-cna-20261206011530105-${first.slice(0, 8)}`);
    assert.equal(down.next_act_ruling, undefined, "a 👎 names no act, so it rules nothing on the next act");
    assert.equal(none.next_act_ruling, undefined, "a run whose act a ruling cannot name gets no ruling");
    const rulings = readFileSync(join(b.base, "decisions", "companion-next-act.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
    assert.equal(rulings.length, 1);
    assert.deepEqual({ ...rulings[0], at: "t" }, {
      kind: "ruling", id: up.next_act_ruling, decision_id: "cna-20261206011530105", outcome: "steer_running_session",
      decided_by: "william", words: "👍 on the phone page", source: "thumb", reply: first, at: "t",
    });
    assert.ok(Date.parse(rulings[0].at));
  } finally {
    b.close();
  }
});

// smcraft Spec 84: a reply that walks Ada through diagrams on their canvas. Each step is
// voiced on its own, so the canvas plays a step's words while that step is lit.
test("a reply with steps is voiced step by step, joined in order, and the thread carries each step's audio", async () => {
  const requests = [];
  const voice = { async render(request) { requests.push(request.text); return Buffer.from(`<${request.text.slice(0, 5)}>`); } };
  const b = await bridge({ transcriber: stubTranscriber, voice });
  try {
    const steps = [
      { say: "🧠: This is where the count starts.", doc: "/srv/ep/diagrams/wave.smdf.json", spotlight: ["state:Reading", "Reading", 7], title: "Start" },
      { say: "And here it waits for the chart.", focus: "message:9", region: { x: 0, y: 0, width: 10, height: -1 } },
      { say: "", focus: "state:Dropped" },
    ];
    const posted = await (await fetch(`${b.url}/api/replies`, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ episode: EPISODE, take: "260920235421", steps, origin: { ...WRITTEN, pane: "%1" } }) })).json();
    assert.equal(posted.success, true, JSON.stringify(posted));
    assert.equal(posted.steps, 2, "a step that says nothing is dropped");
    assert.deepEqual(requests, ["This is where the count starts.", "And here it waits for the chart."]);

    const thread = await (await fetch(`${b.url}/api/thread?episode=${EPISODE}`)).json();
    const reply = thread.items.find((item) => item.kind === "reply");
    assert.equal(reply.text, "🧠: This is where the count starts.\n\nAnd here it waits for the chart.", "a reply of steps reads as their words");
    assert.equal(reply.steps.length, 2);
    assert.deepEqual(reply.steps[0].spotlight, ["state:Reading"], "only element names survive");
    assert.equal(reply.steps[0].doc, "/srv/ep/diagrams/wave.smdf.json");
    assert.equal(reply.steps[1].region, undefined, "a region with no size is dropped");
    assert.equal(reply.steps[1].audio, `api/replies/${posted.id}/steps/1/audio`);

    assert.equal(await (await fetch(`${b.url}/${reply.steps[0].audio}`)).text(), "<This >");
    assert.equal(await (await fetch(`${b.url}/${reply.steps[1].audio}`)).text(), "<And h>");
    assert.equal(await (await fetch(`${b.url}/${reply.audio}`)).text(), "<This ><And h>", "the whole reply is the steps in order");
    const ranged = await fetch(`${b.url}/${reply.steps[1].audio}`, { headers: { range: "bytes=0-1" } });
    assert.equal(ranged.status, 206);
    assert.equal((await fetch(`${b.url}/api/replies/${posted.id}/steps/5/audio`)).status, 404);
  } finally {
    b.close();
  }
});

test("a marked answer is found after newer replies have passed the normal list limit", async () => {
  const b = await bridge({ transcriber: stubTranscriber });
  try {
    const mark = { id: "m-0mwr1ouro2kww", doc: join(b.chronicleRoot, EPISODE, "diagrams", "wave.smdf.json") };
    const answer = { id: "answer", episode: EPISODE, at: "2026-09-20T23:00:00Z", text: "The marked answer", mark };
    const recent = Array.from({ length: 10 }, (_, index) => ({
      id: `recent-${index}`, episode: EPISODE, at: `2026-09-20T23:01:0${index}Z`, text: "Another answer",
    }));
    const dir = join(b.base, "replies");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, `${EPISODE}.jsonl`), [answer, ...recent].map((reply) => JSON.stringify(reply)).join("\n") + "\n");

    const list = `${b.url}/api/replies?episode=${EPISODE}`;
    const ordinary = await (await fetch(list)).json();
    assert.equal(ordinary.replies.length, 10);
    assert.ok(ordinary.replies.every((reply) => reply.id !== answer.id));
    const marked = await (await fetch(`${list}&mark=${mark.id}`)).json();
    assert.deepEqual(marked.replies.map((reply) => reply.id), [answer.id]);
  } finally {
    b.close();
  }
});

test("steps and a canvas context are cleaned before they are kept", () => {
  assert.deepEqual(cleanSteps("nope"), []);
  assert.deepEqual(cleanSteps([{ say: " x ", doc: "relative.json", system: "/a/b.smdf.json", focus: "bogus" }]), [{ say: "x" }]);
  assert.equal(cleanSteps(Array.from({ length: 40 }, () => ({ say: "s" }))).length, 24);
  assert.equal(cleanContext(""), null);
  assert.deepEqual(cleanContext('{"doc":"/d/w.smdf.json","focus":"state:A","marks":["m-1",2],"secret":{"x":1}}'), { doc: "/d/w.smdf.json", focus: "state:A", marks: ["m-1"] });
  assert.throws(() => cleanContext("{not json"), /not JSON/);
  assert.throws(() => cleanContext(JSON.stringify({ doc: "x".repeat(5000) })), /limited/);
});

test("a take recorded on a canvas keeps what the canvas showed, whole or recovered from its parts", async () => {
  const b = await bridge({ transcriber: stubTranscriber });
  try {
    const context = encodeURIComponent(JSON.stringify({ stage: "default", doc: "/srv/ep/diagrams/wave.smdf.json", kind: "machine", focus: "state:Reading", marks: ["m-1"] }));
    const posted = await (await fetch(`${b.url}/api/takes?episode=${EPISODE}&context=${context}`, {
      method: "POST", headers: { "content-type": "audio/mp4" }, body: Buffer.from("spoken at the canvas"),
    })).json();
    assert.equal(posted.success, true, JSON.stringify(posted));
    assert.equal(posted.canvas, true);
    const kept = JSON.parse(readFileSync(join(b.chronicleRoot, EPISODE, "captures", posted.take, "canvas.json"), "utf8"));
    assert.equal(kept.focus, "state:Reading");
    assert.deepEqual(kept.marks, ["m-1"]);
    const thread = await (await fetch(`${b.url}/api/thread?episode=${EPISODE}`)).json();
    assert.deepEqual(thread.items.find((item) => item.take === posted.take).canvas, { doc: "/srv/ep/diagrams/wave.smdf.json", kind: "machine", focus: "state:Reading" });

    // A canvas recording that never finishes still carries its context into the take.
    const rec = "canvas-rec-0001";
    await fetch(`${b.url}/api/takes/part?episode=${EPISODE}&rec=${rec}&offset=0&context=${context}`, { method: "POST", headers: { "content-type": "audio/mp4" }, body: Buffer.from("first ten seconds") });
    const recovered = await b.recover({ now: Date.now() + 10 * 60 * 1000 });
    assert.equal(recovered.length, 1);
    assert.ok(existsSync(join(b.chronicleRoot, EPISODE, "captures", recovered[0].take, "canvas.json")));

    const bad = await fetch(`${b.url}/api/takes?episode=${EPISODE}&context=%7Bnope`, { method: "POST", headers: { "content-type": "audio/mp4" }, body: Buffer.from("x") });
    assert.equal(bad.status, 400);
  } finally {
    b.close();
  }
});

test("an allowed origin may read the conversation; a reply is still posted from this host only", async () => {
  const b = await bridge({ transcriber: stubTranscriber });
  try {
    const chart = "https://trading.tail3b11eb.ts.net";
    const read = await fetch(`${b.url}/api/thread?episode=${EPISODE}`, { headers: { origin: chart } });
    assert.equal(read.headers.get("access-control-allow-origin"), chart);
    const pre = await fetch(`${b.url}/api/recorder`, { method: "OPTIONS", headers: { origin: chart, "access-control-request-method": "POST" } });
    assert.equal(pre.status, 204);
    assert.match(pre.headers.get("access-control-allow-methods") || "", /GET/);
    const forwarded = await fetch(`${b.url}/api/replies`, { method: "POST", headers: { origin: chart, "content-type": "application/json", "x-forwarded-for": "100.1.2.3" }, body: JSON.stringify({ episode: EPISODE, text: "x" }) });
    assert.equal(forwarded.status, 403);
  } finally {
    b.close();
  }
});

// Review R3, 2026-10-20: a reply that answers a mark on a drawing says which, so the
// companion thread and the mark's thread are one conversation.
test("a reply answering a mark keeps the mark, cleaned, and says whether it was voiced", async () => {
  const requests = [];
  const voice = { async render(request) { requests.push(request.text); return Buffer.from("ID3"); } };
  const b = await bridge({ transcriber: stubTranscriber, voice });
  try {
    const doc = "/srv/ep/diagrams/screenwalk.smdf.json";
    const post = (body) => fetch(`${b.url}/api/replies`, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ episode: EPISODE, origin: { ...WRITTEN, pane: "%1" }, ...body }) }).then((r) => r.json());
    const answered = await post({ text: "Yes, I answer here now.", mark: { id: "m-0mvg4iw5pd4sg", doc, extra: "dropped" },
      steps: [{ say: "Yes, I answer here now.", doc, spotlight: ["state:Witnessing"] }] });
    assert.equal(answered.success, true, JSON.stringify(answered));
    assert.equal(answered.voiced, true, "voiced at post");
    assert.deepEqual(answered.mark, { id: "m-0mvg4iw5pd4sg", doc });
    const thread = await (await fetch(`${b.url}/api/thread?episode=${EPISODE}`)).json();
    const shown = thread.items.find((item) => item.id === answered.id);
    assert.deepEqual(shown.mark, { id: "m-0mvg4iw5pd4sg", doc }, "the thread says which mark it answers");
    assert.equal(shown.steps[0].audio, `api/replies/${answered.id}/steps/0/audio`);

    for (const mark of [{ id: "M-1", doc }, { id: "m-1", doc: "relative.json" }, { id: "m-1", doc: "/srv/x.md" }, { id: `m-${"a".repeat(80)}`, doc }, "m-1"]) {
      const kept = await post({ text: "Plain.", mark });
      assert.equal(kept.mark, undefined, JSON.stringify(mark));
    }
    assert.equal(cleanMark({ id: "m-1", doc: `/${"d".repeat(600)}.json` }), null, "a path past the cap is dropped");
    assert.equal(thread.items.filter((item) => item.mark).length, 1);
  } finally {
    b.close();
  }
});

test("without a voice layer the post says the reply is not voiced, and why", async () => {
  const b = await bridge({ transcriber: stubTranscriber });
  try {
    const posted = await (await fetch(`${b.url}/api/replies`, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ episode: EPISODE, text: "Ready.", origin: { ...WRITTEN, pane: "%1" } }) })).json();
    assert.equal(posted.voiced, false);
    assert.match(posted.unvoiced, /voice layer is not configured/);
  } finally {
    b.close();
  }
});


// smcraft Spec 85: a decision model (`.dmdf.json`) is a drawing the person marks as the others.
test("asked for marks, the thread carries a mark made on a decision model", async () => {
  const b = await bridge({ transcriber: stubTranscriber });
  try {
    const diagrams = join(b.chronicleRoot, EPISODE, "diagrams");
    mkdirSync(diagrams, { recursive: true });
    const doc = join(diagrams, "gate.dmdf.json");
    writeFileSync(doc, JSON.stringify({ settings: { name: "Gate" }, decisions: [{ name: "band", logic: { kind: "table", hit: "first", rules: [{ if: "otherwise", then: "go" }] } }] }));
    writeFileSync(join(diagrams, "gate.dmdf.marks.json"), JSON.stringify({ doc: "gate.dmdf.json", marks: [
      { id: "m-gate", kind: "question", elements: ["rule:band.1"], text: "Why does this rule hold?", author: { name: "Ada", role: "person" }, at: "2026-12-03T22:00:00.000Z", status: "open" },
    ] }));
    const thread = await (await fetch(`${b.url}/api/thread?episode=${EPISODE}&include=marks`)).json();
    const marks = thread.items.filter((item) => item.kind === "mark");
    assert.deepEqual(marks.map((mark) => mark.id), ["m-gate"]);
    assert.equal(marks[0].doc, doc);
    assert.equal(marks[0].drawing, "gate.dmdf.json");
    assert.equal(marks[0].title, "Gate");
    assert.deepEqual(marks[0].elements, ["rule:band.1"]);
  } finally {
    b.close();
  }
});

// Lane U, 2026-10-20 (U1): a seven-mark conversation on Episode 550's drawings, and the
// thread said nothing had been said. With `include=marks` it is one conversation.
test("asked for marks, the thread carries the episode's marks, skips a sidecar that does not read, and keeps a reply's link to its mark", async () => {
  const b = await bridge({ transcriber: stubTranscriber });
  try {
    const diagrams = join(b.chronicleRoot, EPISODE, "diagrams");
    mkdirSync(join(diagrams, "a", "b", "c", "d"), { recursive: true });
    const doc = join(diagrams, "screenwalk.smdf.json");
    writeFileSync(doc, JSON.stringify({ stateMachine: { settings: { name: "Screenwalk" }, state: {} } }));
    writeFileSync(join(diagrams, "screenwalk.smdf.marks.json"), JSON.stringify({ doc: "screenwalk.smdf.json", marks: [
      { id: "m-0mvg4iw5pd4sg", kind: "comment", elements: ["state:Witnessing"], level: "Root", text: `Wouldn't that be one more machine? ${"x".repeat(5000)}`,
        author: { id: "node:human:1", name: "Ada", role: "person" }, at: "2026-10-20T03:28:41.292Z", status: "answered",
        replies: [
          { author: { name: "Ada", role: "person" }, text: "Are you replying to me here", at: "2026-10-20T03:29:46.215Z" },
          { author: { id: "mia", name: "Mia", role: "agent" }, text: "Yes, I answer here now.", at: "2026-10-20T03:33:32.210Z" },
          { author: { name: "Mia", role: "agent" }, text: "   ", at: "2026-10-20T03:34:00.000Z" },
        ] },
      { id: "m-0mvg4lhv40b6v", region: { x: 37.5, y: -61.5, width: 62.9, height: 62.9 }, text: "An area.", author: { name: "Ada" }, at: "2026-10-20T03:30:42.736Z", status: "nonsense" },
      { id: "m-silent", text: "   ", at: "2026-10-20T03:31:00.000Z" },
    ] }));
    writeFileSync(join(diagrams, "broken.erdf.marks.json"), "{ not json");
    writeFileSync(join(diagrams, "a", "b", "c", "deep.sqdf.marks.json"), JSON.stringify({ marks: [{ id: "m-deep", text: "Three folders down.", at: "2026-10-20T03:20:00.000Z" }] }));
    writeFileSync(join(diagrams, "a", "b", "c", "d", "deeper.sqdf.marks.json"), JSON.stringify({ marks: [{ id: "m-deeper", text: "Four folders down.", at: "2026-10-20T03:21:00.000Z" }] }));
    const posted = await (await fetch(`${b.url}/api/replies`, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ episode: EPISODE, text: "Yes, I answer here now.", mark: { id: "m-0mvg4iw5pd4sg", doc }, origin: { ...WRITTEN, pane: "%1" } }) })).json();

    const plain = await (await fetch(`${b.url}/api/thread?episode=${EPISODE}`)).json();
    assert.equal(plain.items.filter((item) => item.kind === "mark").length, 0, "readers built before marks get the thread they know");

    const thread = await (await fetch(`${b.url}/api/thread?episode=${EPISODE}&include=marks`)).json();
    const marks = thread.items.filter((item) => item.kind === "mark");
    assert.deepEqual(marks.map((mark) => mark.id), ["m-deep", "m-0mvg4iw5pd4sg", "m-0mvg4lhv40b6v"], "in time order with the rest; the broken sidecar, the empty mark and the fifth folder are skipped");
    const [, mark, area] = marks;
    assert.equal(mark.doc, doc, "the drawing's absolute path");
    assert.equal(mark.drawing, "screenwalk.smdf.json");
    assert.equal(mark.title, "Screenwalk", "the drawing's own name, from settings.name");
    assert.deepEqual(mark.elements, ["state:Witnessing"]);
    assert.equal(mark.text.length, 4000, "words are capped");
    assert.deepEqual(mark.author, { name: "Ada", role: "person" });
    assert.equal(mark.at, "2026-10-20T03:28:41.292Z");
    assert.equal(mark.lastAt, "2026-10-20T03:33:32.210Z", "the time of its latest reply");
    assert.equal(mark.status, "answered");
    assert.deepEqual(mark.replies, [
      { author: { name: "Ada", role: "person" }, text: "Are you replying to me here", at: "2026-10-20T03:29:46.215Z" },
      { author: { name: "Mia", role: "agent" }, text: "Yes, I answer here now.", at: "2026-10-20T03:33:32.210Z" },
    ]);
    assert.equal(mark.region, undefined);
    assert.deepEqual(area.region, { x: 37.5, y: -61.5, width: 62.9, height: 62.9 });
    assert.equal(area.status, "open", "an unknown status reads as open");
    assert.equal(area.title, "Screenwalk");
    assert.equal(marks[0].title, undefined, "a drawing that cannot be read has no title");
    const reply = thread.items.find((item) => item.id === posted.id);
    assert.equal(reply.kind, "reply");
    assert.deepEqual(reply.mark, { id: "m-0mvg4iw5pd4sg", doc }, "her reply keeps the mark it answers, so a page can group them");
    assert.ok(thread.items.indexOf(reply) > thread.items.indexOf(mark), "the reply, posted now, comes after the mark");
  } finally {
    b.close();
  }
});

test("marks are capped at the 40 most recently active, and never push a take or a reply out", async () => {
  const b = await bridge({ transcriber: stubTranscriber });
  try {
    const diagrams = join(b.chronicleRoot, EPISODE, "diagrams");
    mkdirSync(diagrams, { recursive: true });
    const marks = Array.from({ length: 45 }, (_, i) => ({ id: `m-${i}`, text: `Mark ${i}.`, at: new Date(Date.UTC(2026, 9, 20, 1, i)).toISOString(),
      ...(i === 0 ? { replies: [{ author: { name: "Mia", role: "agent" }, text: "Late answer.", at: "2026-10-20T05:00:00.000Z" }] } : {}) }));
    writeFileSync(join(diagrams, "many.smdf.marks.json"), JSON.stringify({ marks }));
    await fetch(`${b.url}/api/replies`, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ episode: EPISODE, text: "Earlier reply.", origin: { ...WRITTEN, pane: "%1" } }) });
    const thread = await (await fetch(`${b.url}/api/thread?episode=${EPISODE}&include=marks`)).json();
    const kept = thread.items.filter((item) => item.kind === "mark").map((item) => item.id);
    assert.equal(kept.length, 40);
    assert.ok(kept.includes("m-0"), "the oldest mark, answered last, is among the most recently active");
    assert.ok(!kept.includes("m-1") && !kept.includes("m-5") && kept.includes("m-6") && kept.includes("m-44"));
    assert.equal(thread.items.filter((item) => item.kind === "reply").length, 1, "the reply is still there");
  } finally {
    b.close();
  }
});

test("the page learns where its links lead: the loom and the room, empty when not configured, and its own address", async () => {
  const set = await bridge({ transcriber: stubTranscriber, links: { loom: "https://loomino.example/", room: " https://miadi.example// " } });
  const unset = await bridge({ transcriber: stubTranscriber });
  const odd = await bridge({ transcriber: stubTranscriber, links: { loom: "javascript:alert(1)", room: "https://miadi.example/a b" } });
  try {
    assert.deepEqual(await (await fetch(`${set.url}/api/links`)).json(), { success: true, loom: "https://loomino.example", room: "https://miadi.example", page: "https://gaia.example:8443" });
    assert.deepEqual(await (await fetch(`${unset.url}/api/links`)).json(), { success: true, loom: "", room: "", page: "https://gaia.example:8443" });
    assert.deepEqual(await (await fetch(`${odd.url}/api/links`)).json(), { success: true, loom: "", room: "", page: "https://gaia.example:8443" });
  } finally {
    set.close();
    unset.close();
    odd.close();
  }
});

test("the phone page's address for an episode is the tailnet one, and no address names no link", async () => {
  const tailnet = await bridge({ transcriber: stubTranscriber });
  const loopback = await bridge({ transcriber: stubTranscriber, publicBaseUrl: "http://127.0.0.1:8771" });
  try {
    assert.deepEqual(await (await fetch(`${tailnet.url}/api/handoff?episode=${EPISODE}`)).json(), {
      success: true, episode: EPISODE, phone: { label: "Phone page", href: `https://gaia.example:8443/?episode=${EPISODE}` },
    });
    const none = await (await fetch(`${loopback.url}/api/handoff?episode=${EPISODE}`)).json();
    assert.equal(none.phone, null);
    assert.match(none.reason, /not https/);
    assert.equal((await fetch(`${tailnet.url}/api/handoff?episode=2026-01-01-episode-902-missing`)).status, 404);
  } finally {
    tailnet.close();
    loopback.close();
  }
});

const sendTake = async (b, query = "", words = "a take") => (await fetch(`${b.url}/api/takes?episode=${EPISODE}${query}`, { method: "POST", headers: { "content-type": "audio/mp4" }, body: Buffer.from(words) })).json();

// Episode 590, take 261215050101: recorded from the room's diagrams, with no seat in the episode, it waited.
test("a take recorded where nobody listens starts Mia's companion, whichever page sent it", async () => {
  const b = await bridge({ transcriber: stubTranscriber });
  try {
    const sent = await sendTake(b);
    assert.equal(sent.success, true, JSON.stringify(sent));
    assert.equal(sent.companion.state, "starting");
    assert.deepEqual(b.opened, [{ folder: EPISODE, takes: [sent.take] }]);
    await nextSecond();
    const kept = await sendTake(b, "&start=0", "a note for later");
    assert.equal(kept.companion, undefined, "the box was unticked");
    const label = await sendTake(b, "&purpose=labelling", "a label");
    assert.equal(label.companion, undefined, "a label is not a message to her");
    assert.equal(b.opened.length, 1);
  } finally {
    b.close();
  }
});

test("a take starts no second companion while a session listens or answers", async () => {
  const b = await bridge({ transcriber: stubTranscriber });
  try {
    mkdirSync(join(b.base, "listeners"), { recursive: true });
    writeFileSync(join(b.base, "listeners", `${EPISODE}.listening.json`), JSON.stringify({ state: "answering", takes: ["261215050101"], at: new Date().toISOString() }));
    const sent = await sendTake(b);
    assert.equal(sent.companion, undefined);
    assert.deepEqual(b.opened, []);
  } finally {
    b.close();
  }
});

test("a take whose words came late starts the companion once they are there, and one sent with start=0 does not", async () => {
  let fails = 2;
  const late = { name: "stub", transcribe: async () => { if (fails-- > 0) throw new Error("fetch failed"); return stubTranscriber.transcribe(); } };
  const b = await bridge({ transcriber: late, transcriptRetryMs: [1] });
  try {
    const first = await sendTake(b);
    await nextSecond();
    const kept = await sendTake(b, "&start=0", "a note for later");
    assert.ok(first.transcriptError && kept.transcriptError);
    assert.deepEqual(b.opened, [], "no words, nothing for her to read");
    await new Promise((done) => setTimeout(done, 20));
    await b.retry();
    assert.deepEqual(b.opened, [{ folder: EPISODE, takes: [first.take] }]);
  } finally {
    b.close();
  }
});

test("the box on the phone starts Mia's seat when the transcript is ready, and a take can start one later", async () => {
  const bin = mkdtempSync(join(tmpdir(), "phone-capture-tide-"));
  const calls = join(bin, "calls");
  writeFileSync(join(bin, "tide"), `#!/bin/sh
echo "$@" >> "${calls}"
case "$1 $2" in
  "agents list") exit 0 ;;
  "companion open") echo '{"session": "episode-901-mia-companion", "state": "create"}' ;;
esac
`, { mode: 0o755 });
  const path = process.env.PATH;
  process.env.PATH = `${bin}:${path}`;
  const state = mkdtempSync(join(tmpdir(), "phone-capture-state-"));
  const stateBefore = process.env.MIADI_MIA_COMPANION_STATE_DIR;
  process.env.MIADI_MIA_COMPANION_STATE_DIR = state;
  const b = await bridge({ transcriber: stubTranscriber, openCompanion: startCompanion });
  try {
    const plain = await (await fetch(`${b.url}/api/takes?episode=${EPISODE}&start=0`, { method: "POST", headers: { "content-type": "audio/mp4" }, body: Buffer.from("a take") })).json();
    assert.equal(plain.companion, undefined, "an unchecked box starts nothing");
    await nextSecond();
    const asked = await (await fetch(`${b.url}/api/takes?episode=${EPISODE}&start=1`, { method: "POST", headers: { "content-type": "audio/mp4" }, body: Buffer.from("a second take") })).json();
    assert.equal(asked.success, true, JSON.stringify(asked));
    assert.equal(asked.companion.state, "starting");
    assert.deepEqual(asked.companion.takes, [asked.take]);
    let presence;
    for (let i = 0; i < 50; i += 1) {
      presence = (await (await fetch(`${b.url}/api/thread?episode=${EPISODE}`)).json()).presence;
      if (presence.start?.state !== "starting") break;
      await new Promise((done) => setTimeout(done, 50));
    }
    assert.deepEqual([presence.start.state, presence.start.session], ["started", "episode-901-mia-companion"]);
    assert.match(readFileSync(calls, "utf8"), /companion open --episode \S+episode-901-phone-fixture --run --format json/);
    // The first take, kept with "Start companion": the seat now runs, so it is used, not a second one.
    const later = await fetch(`${b.url}/api/companion/start`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ episode: EPISODE }) });
    assert.equal(later.status, 400);
    const held = JSON.parse(readFileSync(join(state, `${EPISODE}.json`), "utf8"));
    assert.ok(!held.baseline.some((key) => key.startsWith(asked.take)), "the take is kept unheard for the seat");
  } finally {
    b.close();
    process.env.PATH = path;
    if (stateBefore === undefined) delete process.env.MIADI_MIA_COMPANION_STATE_DIR; else process.env.MIADI_MIA_COMPANION_STATE_DIR = stateBefore;
  }
});

// jgwill/miadi-orchestration-kit#202: the card that opens a drawing walks the reply there.
test("withWalk adds the reply's walk to a card that opens the drawing its walk starts on", () => {
  const card = { label: "Gate", kind: "diagram", href: "https://miadi.tail.example/chronicle/ep?diagram=gate.smdf.json" };
  const steps = [{ say: "Here.", doc: "/srv/ep/diagrams/gate.smdf.json" }];
  assert.equal(withWalk([card], "r-1", steps)[0].href, "https://miadi.tail.example/chronicle/ep?diagram=gate.smdf.json&walk=r-1");
  assert.equal(withWalk([card], "r-1", [{ say: "On the board as it is." }])[0].href, "https://miadi.tail.example/chronicle/ep?diagram=gate.smdf.json&walk=r-1", "a first step with no drawing lights the one shown");
  assert.equal(withWalk([card], "r-1", [{ say: "Elsewhere.", doc: "/srv/ep/diagrams/other.smdf.json" }])[0].href, card.href, "a walk that starts on another drawing leaves the card");
  assert.equal(withWalk([card], "r-1", [])[0].href, card.href, "no steps, no walk");
  const file = { label: "Spec", kind: "file", href: "https://miadi.tail.example/chronicle/ep?file=spec.md" };
  assert.deepEqual(withWalk([file], "r-1", steps), [file]);
  const walked = { ...card, href: card.href + "&walk=r-0" };
  assert.deepEqual(withWalk([walked], "r-1", steps), [walked], "a card that names its walk keeps it");
});

test("a wake tide holds is not an answer: the page says the seat has not read it and why, until it is typed (Episode 587, take 261207124555)", async () => {
  const cancelled = [];
  const b = await bridge({ transcriber: stubTranscriber, cancelWake: async (job) => { cancelled.push(job); } });
  try {
    const listeners = join(b.base, "listeners");
    mkdirSync(listeners, { recursive: true });
    const wakeFile = join(listeners, `${EPISODE}.wake.json`);
    const wake = (fields) => writeFileSync(wakeFile, JSON.stringify({ version: 1, file: "/s/w.txt", takes: ["261207124555"], marks: [], seat: "episode-901-mia-companion", job: "dfebdbf4ff824e479bda7a990370cf16", ...fields }));
    // The wake's compose writes the answering beat at once; the seat has not read anything yet.
    writeFileSync(join(listeners, `${EPISODE}.listening.json`), JSON.stringify({ state: "answering", takes: ["261207124555"], at: new Date().toISOString() }));
    wake({ state: "handed", jobStatus: "pending", jobReason: "composing" });
    const held = await (await fetch(`${b.url}/api/thread?episode=${EPISODE}`)).json();
    const { start: _start, ...waking } = held.presence; // a seat started by an earlier test stays in this process
    assert.deepEqual(waking, { state: "waking", takes: ["261207124555"], marks: [], session: "episode-901-mia-companion", why: "composing", seat: null, companion: null, takeStarts: true });
    wake({ state: "submitted", jobStatus: "pending" });
    const typed = await (await fetch(`${b.url}/api/thread?episode=${EPISODE}`)).json();
    assert.equal(typed.presence.state, "answering", "typed to the seat: now she is answering");

    // Answered in the seat's own turn while tide still holds the wake: the job is withdrawn.
    wake({ state: "handed", jobStatus: "pending", jobReason: "busy" });
    const other = await (await fetch(`${b.url}/api/replies`, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ episode: EPISODE, take: "261207000000", text: "🧠: Another take." }) })).json();
    assert.equal(other.success, true);
    assert.deepEqual(cancelled, [], "a reply to another take leaves the wake");
    const posted = await (await fetch(`${b.url}/api/replies`, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ episode: EPISODE, take: "261207124555", text: "🧠: Heard, in my own turn." }) })).json();
    assert.equal(posted.success, true);
    assert.deepEqual(cancelled, ["dfebdbf4ff824e479bda7a990370cf16"]);
    assert.equal(JSON.parse(readFileSync(wakeFile, "utf8")).state, "closed:answered");
    assert.ok(b.logged.some((line) => /"cancelled":"dfebdbf4ff824e479bda7a990370cf16"/.test(line)));
    const after = await (await fetch(`${b.url}/api/thread?episode=${EPISODE}`)).json();
    assert.notEqual(after.presence.state, "waking");

    // Written and never handed (no live binding): the page says so, not that she is answering.
    wake({ state: "pending", job: null, takes: ["261207130423"], heldReason: "Error: Select one verified agent in episode-901-mia-companion: no matching live binding" });
    const unbound = await (await fetch(`${b.url}/api/thread?episode=${EPISODE}`)).json();
    assert.deepEqual([unbound.presence.state, unbound.presence.takes, unbound.presence.session, unbound.presence.why], ["waking", ["261207130423"], "episode-901-mia-companion", "unbound"]);
    // The reply closes it, with nothing to cancel.
    await fetch(`${b.url}/api/replies`, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ episode: EPISODE, take: "261207130423", text: "🧠: Heard, before the wake was handed." }) });
    assert.equal(JSON.parse(readFileSync(wakeFile, "utf8")).state, "closed:answered");
    assert.equal(cancelled.length, 1, "no job to cancel");
  } finally {
    b.close();
  }
});


// ---------- a take without its transcript, and a recording whose end gaia did not receive ----------
// Episode 587, 2026-12-10 (take 261210220649): gaia's network dropped at 02:50:20Z while Guillaume kept
// recording. gaia recovered take 261210215324 from the parts it held, the transcription failed, the
// reason was dropped, and nothing tried again until Mia ran transcribe and assign by hand.

// Fails while `down` is true, then transcribes.
function flaky(error = "Groq answered 503") {
  const state = { down: true, calls: 0 };
  return {
    state,
    transcriber: {
      name: "flaky",
      async transcribe() {
        state.calls += 1;
        if (state.down) throw new Error(error);
        return { transcription: "", translation: "The end of what I said.", model: "stub", language: "en" };
      },
    },
  };
}

// A take's id is its second: a second take stored in the same second as the first would share its id.
const nextSecond = () => new Promise((done) => setTimeout(done, 1020 - (Date.now() % 1000)));
const thread = async (b) => (await (await fetch(`${b.url}/api/thread?episode=${EPISODE}`)).json()).items;
const listenerScan = (b) => scanWorktree(join(b.chronicleRoot, EPISODE), EPISODE);

test("a take whose transcription fails keeps why beside it, in the log, the thread and the listener; gaia tries again after its pause", async () => {
  const f = flaky();
  const b = await bridge({ transcriber: f.transcriber, transcriptRetryMs: [60_000, 300_000] });
  try {
    const answer = await (await fetch(`${b.url}/api/takes`, { method: "POST", headers: { "content-type": "audio/mp4" }, body: Buffer.from("bytes") })).json();
    assert.equal(answer.success, true);
    assert.match(answer.transcriptError, /Groq answered 503/);
    assert.ok(Date.parse(answer.transcriptRetryAt) > Date.now(), "the page is told when gaia tries again");

    const takeDir = join(b.chronicleRoot, EPISODE, "captures", answer.take);
    const kept = JSON.parse(readFileSync(join(takeDir, "transcript-error.json"), "utf8"));
    assert.equal(kept.error, "Groq answered 503");
    assert.equal(kept.attempts, 1);
    assert.equal(kept.by, "upload");
    assert.ok(b.logged.some((line) => line.includes(`take ${answer.take}: transcription failed (try 1, upload): Groq answered 503; gaia tries again at`)));

    const item = (await thread(b)).find((entry) => entry.take === answer.take);
    assert.equal(item.text, "");
    assert.equal(item.transcriptError.error, "Groq answered 503");
    assert.equal(item.transcriptError.attempts, 1);

    const waiting = listenerScan(b).find((result) => result.takeId === answer.take);
    assert.match(waiting.blocker, /^no transcript: Groq answered 503 \(try 1; gaia tries again at .+; the phone page has Retry transcription\)$/);

    assert.deepEqual(await b.retry(), [], "before its pause is over, gaia does not try");
    f.state.down = false;
    const [tried] = await b.retry({ now: Date.now() + 61_000 });
    assert.equal(tried.success, true);
    assert.equal(tried.english, "The end of what I said.");
    assert.equal(existsSync(join(takeDir, "transcript-error.json")), false, "the reason goes once the words are there");
    assert.equal(existsSync(join(b.base, "uploads", `take-${answer.take}.retry.json`)), false);
    assert.ok(b.logged.some((line) => line.includes(`take ${answer.take}: transcribed on try 2 (gaia)`)));
    assert.equal((await thread(b)).find((entry) => entry.take === answer.take).text, "The end of what I said.");
    assert.equal(listenerScan(b).find((result) => result.takeId === answer.take).ok, true, "the listener validates the bundle and wakes on it");
  } finally {
    b.close();
  }
});

test("Retry transcription runs transcribe and assign for the take; a failure says why and keeps gaia's next try", async () => {
  const f = flaky();
  const b = await bridge({ transcriber: f.transcriber });
  try {
    const { take, transcriptRetryAt } = await (await fetch(`${b.url}/api/takes`, { method: "POST", headers: { "content-type": "audio/mp4" }, body: Buffer.from("bytes") })).json();
    const retry = () => fetch(`${b.url}/api/takes/${take}/transcribe`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ episode: EPISODE }),
    });

    const failed = await retry();
    assert.equal(failed.status, 502);
    const no = await failed.json();
    assert.equal(no.success, false);
    assert.equal(no.error, "Groq answered 503");
    assert.equal(no.transcriptError.attempts, 2);
    assert.equal(no.transcriptError.nextAt, transcriptRetryAt, "the person's try leaves gaia's schedule as it was");
    assert.ok(b.logged.some((line) => line.includes(`take ${take}: transcription failed (try 2, person)`)));

    f.state.down = false;
    const done = await retry();
    assert.equal(done.status, 200);
    const yes = await done.json();
    assert.equal(yes.success, true);
    assert.equal(yes.english, "The end of what I said.");
    const capture = JSON.parse(readFileSync(join(b.chronicleRoot, EPISODE, "captures", take, "capture.json"), "utf8"));
    assert.ok(capture.transcription.outputs.some((output) => output.language === "en"), "assign bound the words to the episode");
    assert.equal(existsSync(join(b.base, "uploads", `take-${take}.retry.json`)), false, "gaia has nothing left to try");

    const unknown = await fetch(`${b.url}/api/takes/999999999999/transcribe`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ episode: EPISODE }),
    });
    assert.equal(unknown.status, 404);
  } finally {
    b.close();
  }
});

test("gaia stops trying after its last pause, and says so beside the take", async () => {
  const f = flaky("no key");
  const b = await bridge({ transcriber: f.transcriber, transcriptRetryMs: [10, 20] });
  try {
    const { take } = await (await fetch(`${b.url}/api/takes`, { method: "POST", headers: { "content-type": "audio/mp4" }, body: Buffer.from("bytes") })).json();
    const later = () => Date.now() + 60 * 60 * 1000;
    assert.equal((await b.retry({ now: later() }))[0].transcriptError.attempts, 2);
    const last = (await b.retry({ now: later() }))[0];
    assert.equal(last.transcriptError.attempts, 3);
    assert.equal(last.transcriptError.nextAt, null);
    assert.deepEqual(await b.retry({ now: later() }), [], "no try is left");
    assert.equal(f.state.calls, 3);
    assert.ok(b.logged.some((line) => line.includes(`take ${take}: transcription failed (try 3, gaia): no key; gaia does not try again by itself`)));
    assert.match(listenerScan(b).find((result) => result.takeId === take).blocker, /gaia does not try again by itself/);
  } finally {
    b.close();
  }
});

// Episode 598, take 261224170754: gaia was cut from the outside for ten minutes. Its three tries fell in them, the next was
// a quarter of an hour later, and the person pressed Retry transcription ten minutes after the internet was back.
for (const companion of ["mia", "orpheus"]) {
  test(`while the service that writes the words is not reached, gaia looks for it and asks once it answers, with nothing to press (${companion})`, async () => {
    const f = flaky("fetch failed");
    let looks = 0;
    const b = await bridge({ transcriber: f.transcriber, wordsServiceAnswers: async () => { looks += 1; return !f.state.down; } });
    try {
      const ceremony = "55555555-830b-4716-881f-000000000901";
      mkdirSync(join(b.chronicleRoot, EPISODE, "ceremonies", ceremony), { recursive: true });
      const place = companion === "mia" ? EPISODE : createConversation(join(b.chronicleRoot, EPISODE), { ceremony, companion, people: [{ name: "Ada" }] }).path;
      const folder = (take) => join(b.chronicleRoot, place, "captures", take);
      const answer = await (await fetch(`${b.url}/api/takes?episode=${encodeURIComponent(place)}`, { method: "POST", headers: { "content-type": "audio/mp4" }, body: Buffer.from("bytes") })).json();
      assert.equal(answer.transcriptUnreached, true);
      assert.ok(Date.parse(answer.transcriptRetryAt) - Date.now() <= 15_000, "the first look is seconds away");

      // Ten minutes and more without the service: every look costs one empty request, and the sound is not sent again.
      for (let at = 16_000; at < 40 * 60_000; at += 15_000) assert.deepEqual(await b.retry({ now: Date.now() + at }), []);
      assert.ok(looks > 100);
      assert.equal(f.state.calls, 1, "the recording was asked about once, when it arrived");
      assert.equal(JSON.parse(readFileSync(join(folder(answer.take), "transcript-error.json"), "utf8")).unreached, true);

      f.state.down = false;
      const [tried] = await b.retry({ now: Date.now() + 16_000 });
      assert.equal(tried.success, true, "asked at the first look the service answers");
      assert.equal(readFileSync(join(folder(answer.take), `transcription_${answer.take}_EN.txt`), "utf8").trim(), "The end of what I said.");
      assert.equal(existsSync(join(b.base, "uploads", `take-${answer.take}.retry.json`)), false);
    } finally {
      b.close();
    }
  });
}

test("gaia's own clock looks for the service and brings the words, asked by nobody", async () => {
  const f = flaky("fetch failed");
  const b = await bridge({ transcriber: f.transcriber, wordsServiceAnswers: async () => !f.state.down, recoverEveryMs: 60_000, lookEveryMs: 20 });
  try {
    const { take } = await (await fetch(`${b.url}/api/takes`, { method: "POST", headers: { "content-type": "audio/mp4" }, body: Buffer.from("bytes") })).json();
    assert.match(listenerScan(b).find((result) => result.takeId === take).blocker, /does not answer, and gaia asks again by itself as soon as it does/);
    await new Promise((done) => setTimeout(done, 120));
    assert.equal(f.state.calls, 1);
    f.state.down = false;
    const limit = Date.now() + 10_000;
    while (!(await thread(b)).find((entry) => entry.take === take).text && Date.now() < limit) await new Promise((done) => setTimeout(done, 20));
    assert.equal((await thread(b)).find((entry) => entry.take === take).text, "The end of what I said.");
  } finally {
    b.close();
  }
});

test("a service that answers and is lost while it is asked is asked again a minute later, ten times at most; a refusal of the recording keeps the long pauses", async () => {
  const f = flaky("fetch failed");
  let looks = 0;
  const b = await bridge({ transcriber: f.transcriber, wordsServiceAnswers: async () => { looks += 1; return true; }, transcriptRetryMs: [60_000, 300_000, 900_000] });
  const wait = (tried) => Math.round((Date.parse(tried.transcriptError.nextAt) - Date.now()) / 60_000);
  try {
    const send = async () => (await (await fetch(`${b.url}/api/takes`, { method: "POST", headers: { "content-type": "audio/mp4" }, body: Buffer.from("bytes") })).json()).take;
    await send();
    for (let at = 1; at < 10; at += 1) assert.equal(wait((await b.retry({ now: Date.now() + 61_000 }))[0]), 1);
    assert.equal((await b.retry({ now: Date.now() + 61_000 }))[0].transcriptError.nextAt, null, "after its last try gaia stops, and says so");

    const refused = flaky("Groq refused (400): not a sound");
    const c = await bridge({ transcriber: refused.transcriber, wordsServiceAnswers: async () => { looks = NaN; return true; } });
    try {
      const answer = await (await fetch(`${c.url}/api/takes`, { method: "POST", headers: { "content-type": "audio/mp4" }, body: Buffer.from("bytes") })).json();
      assert.equal(answer.transcriptUnreached, undefined);
      assert.ok(Date.parse(answer.transcriptRetryAt) - Date.now() > 50_000, "a refusal waits its minute");
      assert.deepEqual(await c.retry({ now: Date.now() + 16_000 }), []);
      assert.equal(wait((await c.retry({ now: Date.now() + 61_000 }))[0]), 5);
      assert.ok(looks > 0, "nothing was looked for");
    } finally {
      c.close();
    }
  } finally {
    b.close();
  }
});

test("a take recovered from its parts keeps why it has no transcript, and says when its last part reached gaia", async () => {
  const f = flaky();
  const b = await bridge({ transcriber: f.transcriber });
  try {
    const rec = "rec-test-0101";
    await part(b, rec, 0, Buffer.from("the start of it"));
    const [stored] = await b.recover({ now: Date.now() + 10 * 60 * 1000 });
    assert.match(stored.transcriptError, /Groq answered 503/);
    const takeDir = join(b.chronicleRoot, EPISODE, "captures", stored.take);
    assert.equal(JSON.parse(readFileSync(join(takeDir, "transcript-error.json"), "utf8")).by, "recovery");
    assert.ok(b.logged.some((line) => line.includes(`take ${stored.take}: transcription failed (try 1, recovery): Groq answered 503`)));
    assert.ok(b.logged.some((line) => line.includes(`recording ${rec}: recovered 15 bytes as take ${stored.take}`) && line.includes("no part reached gaia after")));

    const recovery = JSON.parse(readFileSync(join(takeDir, "recovery.json"), "utf8"));
    assert.equal(recovery.rec, rec);
    assert.equal(recovery.bytes, 15);
    assert.ok(Date.parse(recovery.lastPartAt));
    assert.equal((await thread(b)).find((entry) => entry.take === stored.take).recovered.lastPartAt, recovery.lastPartAt);
    const lines = recoveryLines({ root: join(b.chronicleRoot, EPISODE) }, { takeId: stored.take, source: "worktree" });
    assert.match(lines.join("\n"), /No part reached it after .+, so its end may be missing\./);
  } finally {
    b.close();
  }
});

test("a phone still recording after gaia recovered the start sends the whole recording again, and the two takes name each other", async () => {
  const b = await bridge({ transcriber: stubTranscriber });
  try {
    const rec = "rec-test-0102";
    const start = Buffer.from("the start of it, ");
    const whole = Buffer.from("the start of it, and the end that gaia did not hear");
    await part(b, rec, 0, start);
    const [partial] = await b.recover({ now: Date.now() + 10 * 60 * 1000 });

    // The network is back: the phone's next part carries what came after.
    const reopened = await part(b, rec, start.length, whole.subarray(start.length));
    assert.equal(reopened.status, 409);
    const asked = await reopened.json();
    assert.equal(asked.reopened, true);
    assert.equal(asked.bytes, 0, "gaia asks for the recording from its start");
    assert.equal(asked.recovered, partial.take);
    assert.equal((await (await part(b, rec, 0, whole)).json()).bytes, whole.length);

    await nextSecond();
    const answer = await (await fetch(`${b.url}/api/takes?episode=${EPISODE}&rec=${rec}`, {
      method: "POST", headers: { "content-type": "audio/mp4" }, body: whole,
    })).json();
    assert.equal(answer.success, true);
    assert.notEqual(answer.take, partial.take, "the whole recording is a take of its own");
    assert.equal(answer.supersedes, partial.take);
    const note = (take) => JSON.parse(readFileSync(join(b.chronicleRoot, EPISODE, "captures", take, "recovery.json"), "utf8"));
    assert.equal(note(partial.take).supersededBy, answer.take);
    assert.equal(note(answer.take).supersedes, partial.take);
    assert.equal((await b.recover({ now: Date.now() + 10 * 60 * 1000 })).length, 0, "nothing is left to recover");
    const said = (await thread(b)).filter((entry) => entry.kind === "take");
    assert.equal(said.find((entry) => entry.take === partial.take).recovered.supersededBy, answer.take);
    assert.equal(said.find((entry) => entry.take === answer.take).recovered.supersedes, partial.take);
    assert.match(recoveryLines({ root: join(b.chronicleRoot, EPISODE) }, { takeId: partial.take, source: "worktree" }).join("\n"),
      new RegExp(`the whole recording is take ${answer.take}`));
  } finally {
    b.close();
  }
});

test("a whole recording sent after gaia recovered only its start is stored, not answered with the partial take", async () => {
  const b = await bridge({ transcriber: stubTranscriber });
  try {
    const rec = "rec-test-0103";
    await part(b, rec, 0, Buffer.from("the start, "));
    const [partial] = await b.recover({ now: Date.now() + 10 * 60 * 1000 });
    await nextSecond();
    const answer = await (await fetch(`${b.url}/api/takes?episode=${EPISODE}&rec=${rec}`, {
      method: "POST", headers: { "content-type": "audio/mp4" }, body: Buffer.from("the start, and the minutes after it"),
    })).json();
    assert.equal(answer.success, true);
    assert.equal(answer.already, undefined);
    assert.notEqual(answer.take, partial.take);
    assert.equal(answer.supersedes, partial.take);
    assert.ok(b.logged.some((line) => line.includes(`recording ${rec}: the whole recording, 35 bytes, is take ${answer.take}; take ${partial.take} held the first 11 bytes`)));
  } finally {
    b.close();
  }
});

// The network comes back while gaia writes the words of the start it held: what comes then is the end of the recording.
test("what reaches gaia while it stores the start it held is kept: the whole recording is a take, and the start names it", async () => {
  let written, wait = new Promise((done) => { written = done; }), asked = 0;
  const b = await bridge({ transcriber: { name: "stub", async transcribe() { asked += 1; await wait; return { transcription: "Words.", translation: "Words.", model: "stub", language: "en" }; } } });
  const start = Buffer.from("the start, "), whole = Buffer.from("the start, the middle, and the end");
  const send = async (rec) => (await fetch(`${b.url}/api/takes?episode=${EPISODE}&rec=${rec}`, { method: "POST", headers: { "content-type": "audio/mp4" }, body: whole })).json();
  const where = async (rec) => (await fetch(`${b.url}/api/takes/part?rec=${rec}`)).json();
  const note = (take) => JSON.parse(readFileSync(join(b.chronicleRoot, EPISODE, "captures", take, "recovery.json"), "utf8"));
  const sound = (take) => readFileSync(join(b.base, "takes", `${take}.m4a`), "utf8");
  const until = async (ready) => { for (let turn = 0; turn < 200 && !(await ready()); turn += 1) await new Promise((done) => setTimeout(done, 20)); };
  const storing = async (rec) => {
    await part(b, rec, 0, start);
    const before = asked, swept = b.recover({ now: Date.now() + 10 * 60_000 });
    await until(() => asked > before);
    return swept;
  };
  try {
    // The phone sends the whole recording.
    const first = "rec-test-0201";
    let going = { swept: storing(first) };
    await until(() => asked === 1);
    const sent = send(first);
    await until(async () => (await where(first)).whole);
    written();
    const [partial] = await going.swept, answer = await sent;
    assert.equal(sound(partial.take), "the start, ");
    assert.equal(answer.already, undefined, "the start alone is not the recording");
    assert.equal(sound(answer.take), String(whole));
    assert.equal(answer.supersedes, partial.take);
    assert.equal(note(partial.take).supersededBy, answer.take);
    assert.deepEqual([(await where(first)).state, (await where(first)).take, (await send(first)).take], ["stored", answer.take, answer.take]);

    // The phone still records: only its next part comes, and the page is closed after it.
    wait = new Promise((done) => { written = done; });
    const second = "rec-test-0202";
    going = { swept: storing(second) };
    await until(() => asked === 3);
    assert.equal((await (await part(b, second, start.length, whole.subarray(start.length))).json()).bytes, whole.length);
    written();
    const [early] = await going.swept;
    assert.equal((await where(second)).state, "open", "gaia still has what came after the start");
    const [found] = await b.recover({ now: Date.now() + 10 * 60_000 });
    assert.equal(sound(found.take), String(whole));
    assert.equal(note(early.take).supersededBy, found.take);
    assert.deepEqual(await b.recover({ now: Date.now() + 10 * 60_000 }), []);
  } finally {
    written();
    b.close();
  }
});

test("a start gaia could not store keeps what came meanwhile: the next part is not refused, and nothing is held twice", async () => {
  let go, asked = false;
  const held = new Promise((done) => { go = done; });
  const b = await bridge({ transcriber: { name: "stub", async transcribe() { asked = true; await held; return { transcription: "Words.", translation: "Words.", model: "stub", language: "en" }; } } });
  const rec = "rec-test-0203", captures = join(b.chronicleRoot, EPISODE, "captures");
  try {
    await part(b, rec, 0, Buffer.from("the start, "));
    const swept = b.recover({ now: Date.now() + 10 * 60_000 });
    for (let turn = 0; turn < 200 && !asked; turn += 1) await new Promise((done) => setTimeout(done, 20));
    await part(b, rec, 11, Buffer.from("the middle, "));
    writeFileSync(captures, "a file where the folder goes");
    go();
    assert.deepEqual(await swept, [], "it could not be stored");
    const next = await (await part(b, rec, 23, Buffer.from("and the end"))).json();
    assert.deepEqual([next.success, next.bytes], [true, 34]);
    assert.equal(readFileSync(join(b.base, "uploads", `rec-${rec}.part`), "utf8"), "the start, the middle, and the end");
    rmSync(captures);
    const [found] = await b.recover({ now: Date.now() + 10 * 60_000 });
    assert.equal(readFileSync(join(b.base, "takes", `${found.take}.m4a`), "utf8"), "the start, the middle, and the end");
  } finally {
    go();
    b.close();
  }
});

// A disk that is full for one take. The recorder of the capture service stayed in that take, and refused every one after it.
test("one take whose copy fails is refused alone: the same recording sent again is stored, and so is the next one", { skip: process.getuid?.() === 0 && "root writes anywhere" }, async () => {
  const b = await bridge({ transcriber: stubTranscriber });
  const takes = join(b.base, "takes");
  const send = async (rec) => (await fetch(`${b.url}/api/takes?episode=${EPISODE}&rec=${rec}`, { method: "POST", headers: { "content-type": "audio/mp4" }, body: Buffer.from(`all of ${rec}`) })).json();
  try {
    assert.equal((await send("rec-test-0301")).success, true);
    chmodSync(takes, 0o555);
    assert.match((await send("rec-test-0302")).error, /did not finalize/);
    chmodSync(takes, 0o755);
    const again = await send("rec-test-0302"), next = await send("rec-test-0303");
    assert.deepEqual([again.error, next.error], [undefined, undefined]);
    assert.equal(readFileSync(join(takes, `${again.take}.m4a`), "utf8"), "all of rec-test-0302");
    assert.equal((await (await fetch(`${b.url}/api/takes/part?rec=rec-test-0302`)).json()).state, "stored");
  } finally {
    chmodSync(takes, 0o755);
    b.close();
  }
});

// The wheel can take ten seconds to answer, and the service is restarted many times a day.
test("a service stopped after a recording became a take, and before its record said so, finishes that take: it is never heard twice", async () => {
  const captures = (b) => { try { return readdirSync(join(b.chronicleRoot, EPISODE, "captures")); } catch { return []; } };
  const library = (b) => readdirSync(join(b.base, "takes")).filter((name) => /^\d{12}\.m4a$/.test(name));
  const send = async (b, rec, signal) => (await fetch(`${b.url}/api/takes?episode=${EPISODE}&rec=${rec}`, { method: "POST", headers: { "content-type": "audio/mp4" }, body: Buffer.from("all of it"), signal })).json();
  const never = () => new Promise(() => {});
  // Stopped while the wheel is told of it, and while its words are written. Then the sweep finds it, or the phone sends it again.
  for (const [what, stops] of [["wheel", { transcriber: stubTranscriber, register: (n) => (n > 1 ? never() : null) }], ["words", { transcriber: { name: "stub", transcribe: never } }]]) {
    for (const again of ["sweep", "phone"]) {
      const rec = `rec-test-${what}-${again}`, gone = new AbortController();
      const first = await bridge(stops);
      const lost = send(first, rec, gone.signal).catch(() => null);
      const ready = () => (what === "wheel" ? captures(first).some((take) => existsSync(join(first.chronicleRoot, EPISODE, "captures", take, "capture.json"))) : first.registrations.length === 1);
      for (let turn = 0; turn < 200 && !ready(); turn += 1) await new Promise((done) => setTimeout(done, 20));
      await new Promise((done) => setTimeout(done, 50));
      gone.abort();
      await lost;
      first.close();

      await nextSecond();
      const back = await bridge({ transcriber: stubTranscriber, base: first.base });
      try {
        const take = again === "sweep" ? (await back.recover())[0].take : (await send(back, rec)).take;
        assert.deepEqual([captures(back), library(back)], [[take], [`${take}.m4a`]], `${what}, ${again}`);
        assert.equal((await thread(back)).filter((entry) => entry.kind === "take")[0].text, "Mia, I am speaking from the iPhone.");
        const said = await send(back, rec);
        assert.deepEqual([said.take, said.already], [take, "stored"]);
      } finally {
        back.close();
      }
    }
  }
});

// ---------- a recording gaia holds and cannot store (jgwill/miadi-orchestration-kit#374) ----------

const MINUTES = 60_000;
const libraryOf = (b) => { try { return readdirSync(join(b.base, "takes")).filter((name) => name.endsWith(".m4a")); } catch { return []; } };
const whereOf = async (b, rec) => (await fetch(`${b.url}/api/takes/part?rec=${rec}`)).json();
const recordOf = (b, rec) => JSON.parse(readFileSync(join(b.base, "uploads", `rec-${rec}.json`), "utf8"));

test("a recording that failed three times is tried again every hour and after a start, its seat is told once, and it leaves one copy", async () => {
  const rec = "rec-test-0401";
  let b = await bridge({ transcriber: stubTranscriber });
  const captures = join(b.chronicleRoot, EPISODE, "captures"), assign = CaptureService.prototype.assign;
  const tries = () => recordOf(b, rec).attempts;
  const sweep = (minutes) => b.recover({ now: Date.now() + minutes * MINUTES });
  try {
    CaptureService.prototype.assign = async () => { throw new Error("EACCES: permission denied, open 'capture.json'"); };
    await part(b, rec, 0, Buffer.from("what gaia holds"));
    for (let n = 1; n <= 3; n += 1) {
      assert.equal(b.untold().length, 0, "nobody is told before the third try");
      await nextSecond();
      assert.deepEqual(await sweep(10), []);
      assert.equal(tries(), n);
    }
    assert.equal(libraryOf(b).length, 1, "every try takes the copy of the one before");
    assert.equal(b.registrations.filter((one) => one.filename?.endsWith(".m4a")).length, 1, "the wheel is told of one copy");
    const [said, ...more] = b.untold();
    assert.deepEqual([said.rec, more], [rec, []]);
    assert.match(said.line, /^A RECORDING WAITS ON GAIA in Episode 901, no person wrote this\. .*rec-test-0401.* tries again every hour and after each start/);
    assert.doesNotMatch(said.line, /\n/, "one line");
    b.toldSeat(rec);
    assert.deepEqual(b.untold(), []);

    await sweep(50);
    assert.equal(tries(), 3, "not before an hour has gone");
    const held = await whereOf(b, rec);
    assert.ok(held.stuck && Math.abs(Date.parse(held.nextTry) - Date.now() - 60 * MINUTES) < MINUTES, "the page can say when gaia tries again");
    await sweep(61);
    assert.equal(tries(), 4, "tried again after an hour");

    // The service starts again: one try, then an hour as before. The seat is not told twice.
    b.close();
    b = await bridge({ transcriber: stubTranscriber, base: b.base });
    await nextSecond();
    await sweep(10);
    await sweep(10);
    assert.deepEqual([tries(), b.untold(), libraryOf(b).length], [5, [], 1]);

    // What stopped it is repaired: the next try stores it, once.
    CaptureService.prototype.assign = assign;
    const [stored] = await sweep(61);
    assert.deepEqual([readdirSync(captures), libraryOf(b)], [[stored.take], [`${stored.take}.m4a`]]);
    assert.equal(readFileSync(join(b.base, "takes", `${stored.take}.m4a`), "utf8"), "what gaia holds");
    const { state, stuck } = await whereOf(b, rec);
    assert.deepEqual([state, stuck, recordOf(b, rec).attempts], ["recovered", undefined, undefined]);
    assert.deepEqual(await sweep(200), []);
  } finally {
    CaptureService.prototype.assign = assign;
    b.close();
  }
});

test("a copy that is cut short leaves nothing in the library: the disk was full, or the service ended while it copied", async () => {
  const stop = FileImportDriver.prototype.stop;
  const half = (then) => async function () {
    writeFileSync(this.active.filepath, "what ga");
    this.active = null;
    return then();
  };
  const rec = "rec-test-0402";
  let b = await bridge({ transcriber: stubTranscriber });
  try {
    await part(b, rec, 0, Buffer.from("what gaia holds"));
    FileImportDriver.prototype.stop = half(() => { throw Object.assign(new Error("ENOSPC: no space left on device, copyfile"), { code: "ENOSPC" }); });
    for (let n = 0; n < 4; n += 1) { await nextSecond(); await b.recover({ now: Date.now() + (10 + 61 * n) * MINUTES }); }
    assert.deepEqual([recordOf(b, rec).attempts, libraryOf(b)], [4, []]);
    assert.match(b.untold()[0].line, /ENOSPC/);

    // The service ends in the middle of the copy, and starts again.
    let copying;
    const begun = new Promise((done) => { copying = done; });
    FileImportDriver.prototype.stop = half(() => { copying(); return new Promise(() => {}); });
    await nextSecond();
    b.recover({ now: Date.now() + 500 * MINUTES });
    await begun;
    assert.equal(libraryOf(b).length, 1);
    b.close();
    FileImportDriver.prototype.stop = stop;
    b = await bridge({ transcriber: stubTranscriber, base: b.base });
    await nextSecond();
    const [stored] = await b.recover({ now: Date.now() + 10 * MINUTES });
    assert.deepEqual(libraryOf(b), [`${stored.take}.m4a`]);
    assert.equal(readFileSync(join(b.base, "takes", `${stored.take}.m4a`), "utf8"), "what gaia holds");
  } finally {
    FileImportDriver.prototype.stop = stop;
    b.close();
  }
});

test("a disk that refuses the record of a recording keeps the one there is, and the recordings after it are still tried", { skip: process.getuid?.() === 0 && "root writes anywhere" }, async () => {
  const b = await bridge({ transcriber: stubTranscriber });
  const uploads = join(b.base, "uploads");
  try {
    await part(b, "rec-test-0403", 0, Buffer.from("the first"));
    await part(b, "rec-test-0404", 0, Buffer.from("the second"));
    chmodSync(uploads, 0o555);
    for (let n = 0; n < 3; n += 1) assert.deepEqual(await b.recover({ now: Date.now() + 10 * MINUTES }), []);
    assert.deepEqual([recordOf(b, "rec-test-0403").bytes, recordOf(b, "rec-test-0403").attempts], [9, undefined], "its record on disk is as it was");
    assert.deepEqual(b.untold().map((one) => one.rec).sort(), ["rec-test-0403", "rec-test-0404"], "the tries count all the same");
    b.toldSeat("rec-test-0403");
    assert.deepEqual(b.untold().map((one) => one.rec), ["rec-test-0404"]);
    chmodSync(uploads, 0o755);
    assert.equal((await b.recover({ now: Date.now() + 61 * MINUTES })).length, 2);
  } finally {
    chmodSync(uploads, 0o755);
    b.close();
  }
});

test("a whole recording shorter than what gaia holds of it never replaces it", async () => {
  const b = await bridge({ transcriber: stubTranscriber });
  const captures = () => readdirSync(join(b.chronicleRoot, EPISODE, "captures")).filter((name) => /^\d{12}$/.test(name));
  const sound = (take) => readFileSync(join(b.base, "takes", `${take}.m4a`), "utf8");
  const send = async (rec, words) => (await fetch(`${b.url}/api/takes?episode=${EPISODE}&rec=${rec}`, { method: "POST", headers: { "content-type": "audio/mp4" }, body: Buffer.from(words) })).json();
  try {
    // The phone was closed before it kept the last slice, which gaia has: what gaia holds is the whole recording.
    const closed = "rec-test-0501";
    await part(b, closed, 0, Buffer.from("one, two, three, four"));
    const one = await send(closed, "one, two, three");
    assert.deepEqual([one.success, one.bytes, sound(one.take)], [true, 21, "one, two, three, four"]);
    assert.deepEqual([(await send(closed, "one, two, three")).take, (await b.recover({ now: Date.now() + 10 * MINUTES })).length, captures()], [one.take, 0, [one.take]]);

    // The phone's storage refused slices in the middle, and has an end that gaia never had: both are takes.
    const holes = "rec-test-0502";
    await nextSecond();
    await part(b, holes, 0, Buffer.from("one, two, three, four"));
    const sent = await send(holes, "one, five");
    assert.deepEqual([sent.success, sound(sent.take)], [true, "one, five"]);
    assert.equal((await whereOf(b, holes)).bytes, 21, "gaia still holds the longer start");
    assert.deepEqual([(await send(holes, "one, five")).take, captures().length], [sent.take, 2], "sent again after a lost answer, it is the same take");
    await nextSecond();
    const [start] = await b.recover({ now: Date.now() + 10 * MINUTES });
    assert.equal(sound(start.take), "one, two, three, four");
    assert.deepEqual([captures().length, await b.recover({ now: Date.now() + 10 * MINUTES })], [3, []]);
    const lines = (take) => recoveryLines({ root: join(b.chronicleRoot, EPISODE) }, { takeId: take, source: "worktree" }).join("\n");
    assert.match(lines(start.take), new RegExp(`take ${sent.take} is what the phone sent of the same recording`));
    assert.equal(foldStarts({ root: join(b.chronicleRoot, EPISODE) }, [start, sent].map(({ take }) => ({ takeId: take, source: "worktree" })), [start, sent].map(({ take }) => ({ takeId: take }))).answer.length, 2, "the companion hears both");
  } finally {
    b.close();
  }
});

test("a shorter whole recording is kept beside the start when the service ends before it stored either", async () => {
  const rec = "rec-test-0503", gone = new AbortController();
  let asked;
  const writing = new Promise((done) => { asked = done; });
  let b = await bridge({ transcriber: { name: "stub", transcribe: () => { asked(); return new Promise(() => {}); } } });
  try {
    await part(b, rec, 0, Buffer.from("one, two, three, four"));
    const lost = fetch(`${b.url}/api/takes?episode=${EPISODE}&rec=${rec}`, { method: "POST", headers: { "content-type": "audio/mp4" }, body: Buffer.from("one, five"), signal: gone.signal }).catch(() => null);
    await writing;
    gone.abort();
    await lost;
    b.close();
    b = await bridge({ transcriber: stubTranscriber, base: b.base });
    await nextSecond();
    await b.recover({ now: Date.now() + 10 * MINUTES });
    assert.deepEqual(libraryOf(b).map((name) => readFileSync(join(b.base, "takes", name), "utf8")).sort(), ["one, five", "one, two, three, four"]);
    assert.deepEqual((await thread(b)).filter((entry) => entry.kind === "take").length, 2);
  } finally {
    b.close();
  }
});

// ---------- what this service writes, the factory commits (jgwill/Miadi#1229) ----------

/** Stands for scripts/land-files.mjs: what was handed over, by name inside the episode. */
function landings() {
  const handed = [];
  const land = (files, { door, subject, root, onEnd }) => {
    handed.push({ files: files.map((file) => file.slice(root.length + 1)), door, subject, onEnd });
    return true;
  };
  const until = async (count) => {
    for (let i = 0; i < 100 && handed.length < count; i++) await new Promise((done) => setTimeout(done, 50));
    assert.equal(handed.length, count);
    return handed.at(-1);
  };
  return { handed, until, more: { land, landAfterMs: 5 } };
}

test("a stored take's text records are handed over to be committed at once, never its recording", async () => {
  const l = landings();
  const b = await bridge({ transcriber: stubTranscriber, ...l.more });
  try {
    const { take } = await (await fetch(`${b.url}/api/takes`, { method: "POST", headers: { "content-type": "audio/mp4" }, body: Buffer.from("bytes") })).json();
    const one = await l.until(1);
    assert.equal(one.door, "phone service");
    assert.equal(one.subject, `Store ${take} in Episode 901`, "the subject holds no word of the take");
    assert.ok(one.files.includes(`captures/${take}/capture.json`) && one.files.includes(`captures/${take}/transcription_${take}_EN.txt`), one.files.join(" "));
    assert.ok(existsSync(join(b.chronicleRoot, EPISODE, "captures", take, `${take}.m4a`)));
    assert.ok(!one.files.some((file) => /\.(m4a|webm|wav|mp3)$/.test(file)), one.files.join(" "));
    one.onEnd(1, "kept as owed");
    assert.ok(b.logged.some((line) => line.includes(`Store ${take} in Episode 901: not committed yet: kept as owed`)), "a landing that did not go through is said");
  } finally {
    b.close();
  }
});

test("words that come later are handed over when they come, and why they failed is not", async () => {
  const f = flaky();
  const l = landings();
  const b = await bridge({ transcriber: f.transcriber, transcriptRetryMs: [60_000], ...l.more });
  try {
    const { take } = await (await fetch(`${b.url}/api/takes`, { method: "POST", headers: { "content-type": "audio/mp4" }, body: Buffer.from("bytes") })).json();
    const first = await l.until(1);
    assert.ok(first.files.includes(`captures/${take}/capture.json`));
    assert.ok(existsSync(join(b.chronicleRoot, EPISODE, "captures", take, "transcript-error.json")));
    assert.ok(!first.files.some((file) => /transcript-error|_EN\.txt/.test(file)), first.files.join(" "));
    f.state.down = false;
    await b.retry({ now: Date.now() + 61_000 });
    assert.ok((await l.until(2)).files.includes(`captures/${take}/transcription_${take}_EN.txt`));
  } finally {
    b.close();
  }
});
