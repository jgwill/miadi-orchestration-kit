// node --test test/*.test.mjs — hermetic: temp chronicle, stub transcriber, stub wheel.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { CaptureService, ConcatSegmentJoiner, FileImportDriver, resolveConfig } from "@miadi/capture-service";
import { cleanContext, cleanMark, cleanSteps, createApp, limitAsks, followSeat, listenerState, speakable, SpokenLanguageTranscriber, TrailingSilenceTranscriber, voiceParts, withWalk } from "../server.mjs";

import { startCompanion } from "../companion-start.mjs";
import { createConversation } from "../../scripts/companion-place.mjs";
import { recoveryLines, scanWorktree } from "../../scripts/mia-listen.mjs";

const LISTENER = fileURLToPath(new URL("../../scripts/mia-listen.mjs", import.meta.url));
// Hermetic: the listener these tests run never reads the live stateloom hub.
process.env.STATELOOM_BRIDGE_URL = "http://127.0.0.1:9";
delete process.env.SMCRAFT_BRIDGE_URL;
const EPISODE = "2026-09-20-episode-901-phone-fixture";

async function bridge({ transcriber, voice = null, language = "fr", locate, links, publicBaseUrl = "https://gaia.example:8443", cancelWake, transcriptRetryMs, openCompanion, ...more } = {}) {
  // A take with nobody there opens Mia's seat through tide: no test may open a real one.
  const opened = [];
  const stubOpen = async ({ folder, takes }) => { opened.push({ folder, takes }); return { state: "starting", takes }; };
  const base = mkdtempSync(join(tmpdir(), "phone-capture-"));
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
    registryClient: { register: async (record) => { registrations.push(record); return { success: true, id: record.id ?? "capture:stub" }; } },
  });
  const logged = [];
  const readGateLedger = join(base, "decisions", "read-gate.jsonl");
  const app = createApp({ service, chronicleRoot, uploadsDir: join(base, "uploads"), repliesDir: join(base, "replies"), listenerDir: join(base, "listeners"), voice, defaultEpisode: EPISODE, locate, recoverEveryMs: 0, log: (line) => logged.push(line), decisionsLedger: join(base, "decisions", "mia-return.jsonl"), readGateLedger, nextActLedger: join(base, "decisions", "companion-next-act.jsonl"), links, openCompanion: openCompanion ?? stubOpen, ...(cancelWake ? { cancelWake } : {}), ...(transcriptRetryMs ? { transcriptRetryMs } : {}), ...more });
  const server = createServer(app);
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const url = `http://127.0.0.1:${server.address().port}`;
  return { base, chronicleRoot, url, registrations, logged, opened, readGateLedger, recover: (options) => app.recoverParts(options), retry: (options) => app.retryTranscripts(options), close: () => server.close() };
}


// The words Groq used on December 24, 2026, without the account's name.
const FULL = "Groq refused (429): {\"error\":{\"message\":\"Rate limit reached for model `whisper-large-v3` on seconds of audio per day (ASPD): Limit 7200, Used 7168, Requested 36. Please try again in 48s.\",\"code\":\"rate_limit_exceeded\"}}";
function limited(error = FULL) {
  const state = { error, calls: 0 };
  return { state, transcriber: { name: "limited", async transcribe() {
    state.calls += 1;
    if (state.error) throw new Error(state.error);
    return { transcription: "", translation: "The words came.", model: "stub", language: "en" };
  } } };
}
const send = async (b) => (await fetch(`${b.url}/api/takes`, { method: "POST", headers: { "content-type": "audio/mp4" }, body: Buffer.from("bytes") })).json();
const HOUR = 3_600_000;

test("what a refusal for a limit asks to wait is read from its words, and another refusal is not one", () => {
  assert.equal(limitAsks(new Error(FULL)), 48_000);
  assert.equal(limitAsks("Groq refused (429): Please try again in 7m12.5s."), 432_500);
  assert.equal(limitAsks("Groq refused (429): try again in 2h3m"), 2 * HOUR + 180_000);
  assert.equal(limitAsks("Groq refused (429): try again in 450ms"), 450);
  assert.equal(limitAsks("Groq refused (429): slow down"), 0);
  assert.equal(limitAsks(Object.assign(new Error("too many"), { status: 429 })), 0);
  assert.equal(limitAsks("Groq refused (400): the file has no sound"), null);
  assert.equal(limitAsks("Groq answered 503"), null);
});

test("a recording refused for a limit is asked for again, past the three tries, until its words come", async () => {
  const f = limited();
  const b = await bridge({ transcriber: f.transcriber });
  try {
    const answer = await send(b);
    assert.equal(answer.success, true);
    assert.equal(answer.transcriptLimited, true, "the page is told that it is a limit");
    assert.ok(Date.parse(answer.transcriptRetryAt) >= Date.now() + 55_000, "never sooner than a minute");
    const dir = join(b.chronicleRoot, EPISODE, "captures", answer.take), wait = join(b.base, "uploads", `take-${answer.take}.retry.json`);
    const since = JSON.parse(readFileSync(wait, "utf8")).limitSince;
    for (const minutes of [5, 15, 30, 60, 60, 60, 60]) {
      const [tried] = await b.retry({ now: Date.now() + 2 * HOUR });
      assert.equal(tried.success, false);
      const kept = JSON.parse(readFileSync(join(dir, "transcript-error.json"), "utf8"));
      assert.equal(kept.limited, true);
      const pause = Date.parse(kept.nextAt) - Date.now();
      assert.ok(Math.abs(pause - minutes * 60_000) < 5_000, `${minutes} minutes, and it was ${Math.round(pause / 60_000)}`);
    }
    // What a restarted service reads: when to ask, how many refusals there were, and since when. No try is used.
    const waiting = JSON.parse(readFileSync(wait, "utf8"));
    assert.deepEqual([waiting.tries, waiting.limits, waiting.limitSince], [0, 8, since]);
    f.state.error = "";
    const [last] = await b.retry({ now: Date.now() + 2 * HOUR });
    assert.equal(last.success, true);
    assert.equal(existsSync(wait), false);
    assert.equal(existsSync(join(dir, "transcript-error.json")), false);
  } finally { b.close(); }
});

test("a limit that asks for three hours is given three hours, and pressing Retry keeps gaia's next try", async () => {
  const f = limited("Groq refused (429): Please try again in 3h.");
  const b = await bridge({ transcriber: f.transcriber });
  try {
    const answer = await send(b);
    assert.ok(Date.parse(answer.transcriptRetryAt) >= Date.now() + 3 * HOUR - 5_000);
    assert.deepEqual(await b.retry({ now: Date.now() + 2 * HOUR }), []);
    const pressed = await fetch(`${b.url}/api/takes/${answer.take}/transcribe`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ episode: EPISODE }) });
    assert.equal(pressed.status, 502);
    assert.equal((await pressed.json()).transcriptError.nextAt, answer.transcriptRetryAt);
  } finally { b.close(); }
});

test("after a limit, another refusal still has its own tries, and gaia stops asking once the limit has lasted too long", async () => {
  const f = limited();
  const b = await bridge({ transcriber: f.transcriber, transcriptRetryMs: [60_000, 300_000], limitForMs: 40 });
  try {
    const first = await send(b);
    f.state.error = "Groq answered 503";
    let [tried] = await b.retry({ now: Date.now() + HOUR });
    assert.equal(tried.transcriptError.limited, undefined);
    assert.ok(tried.transcriptError.nextAt, "the first refusal of another kind is tried again");
    f.state.error = FULL;
    [tried] = await b.retry({ now: Date.now() + HOUR });
    assert.equal(tried.transcriptError.limited, true);
    await new Promise((done) => setTimeout(done, 60));
    [tried] = await b.retry({ now: Date.now() + HOUR });
    assert.equal(tried.transcriptError.nextAt, null, "it does not send the sound for ever");
    assert.equal(existsSync(join(b.base, "uploads", `take-${first.take}.retry.json`)), false);
  } finally { b.close(); }
});
