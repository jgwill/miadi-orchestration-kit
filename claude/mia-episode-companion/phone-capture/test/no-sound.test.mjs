// A microphone that gives nothing (Episode 598, takes 261225140026 and 261225140516): gaia measures what it holds while
// the person speaks, and no words are guessed for a take without sound. Skipped where ffmpeg is missing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CaptureService, ConcatSegmentJoiner, FileImportDriver, resolveConfig } from "@miadi/capture-service";
import { createApp, loudestOf, SoundCheckTranscriber } from "../server.mjs";

const EPISODE = "2026-12-25-episode-908-no-sound-fixture";
const dir = mkdtempSync(join(tmpdir(), "no-sound-"));
const make = (name, source) => {
  const path = join(dir, name);
  execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-f", "lavfi", "-i", source, "-ac", "1", "-movflags", "+empty_moov+default_base_moof", "-frag_duration", "500000", "-c:a", "aac", path]);
  return path;
};
const skip = (() => { try { execFileSync("ffmpeg", ["-version"], { stdio: "ignore" }); return false; } catch { return "no ffmpeg"; } })();
const inner = { name: "words", asked: 0, async transcribe() { this.asked += 1; return { transcription: "Hello.", translation: "Hello.", model: "words", language: "en" }; } };

test("the loudest point tells a silent microphone from a quiet one", { skip }, async () => {
  const silent = make("silent.m4a", "anullsrc=r=44100:cl=mono:d=6"), quiet = make("quiet.m4a", "anoisesrc=r=44100:a=0.003:d=6");
  const [none, some] = [await loudestOf(silent), await loudestOf(quiet)];
  assert.ok(none.peak < -70, String(none.peak));
  assert.ok(some.peak > -70, String(some.peak));
  assert.ok(Math.abs(none.seconds - 6) < 0.5, String(none.seconds));
  assert.deepEqual(await loudestOf(join(dir, "missing.m4a")), { peak: null, seconds: 0 });

  const words = new SoundCheckTranscriber(inner);
  const said = await words.transcribe(silent, "silent.m4a");
  assert.equal(said.translation, "(6 seconds without sound: the microphone of this phone gave nothing.)");
  assert.equal(inner.asked, 0, "nothing is sent for words");
  assert.equal((await words.transcribe(quiet, "quiet.m4a")).translation, "Hello.");
  assert.equal((await words.transcribe(join(dir, "missing.m4a"), "missing.m4a")).translation, "Hello.", "when nobody can measure, the words service is asked as before");
});

test("while the person speaks, gaia says when no sound has come, until some does", { skip }, async () => {
  const chronicleRoot = join(dir, "chronicle"), uploadsDir = join(dir, "uploads");
  mkdirSync(join(chronicleRoot, EPISODE), { recursive: true });
  writeFileSync(join(chronicleRoot, EPISODE, "episode.yaml"), "episode: 908\n");
  const config = resolveConfig({}, { port: 8799, host: "127.0.0.1", takesDir: join(dir, "takes"), driver: "file-import", publicBaseUrl: "http://gaia.invalid", chronicleRoot, mwApiUrl: "http://wheel.invalid", language: "en" });
  const service = new CaptureService({ config, driver: new FileImportDriver(), joiner: new ConcatSegmentJoiner(), transcriber: inner, registryClient: { register: async () => ({ ok: true, id: "x" }) } });
  const app = createApp({ service, chronicleRoot, uploadsDir, repliesDir: join(dir, "replies"), listenerDir: dir, recoverEveryMs: 0, defaultEpisode: EPISODE });
  const server = createServer(app);
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const part = async (rec, offset, body) => (await fetch(`http://127.0.0.1:${server.address().port}/api/takes/part?episode=${EPISODE}&rec=${rec}&offset=${offset}`, { method: "POST", headers: { "content-type": "audio/mp4" }, body })).json();
  try {
    const none = readFileSync(make("a.m4a", "anullsrc=r=44100:cl=mono:d=6"));
    const first = await part("rec-silent-01", 0, none);
    assert.deepEqual([first.success, first.bytes, first.silent], [true, none.length, 6]);

    // Four seconds of nothing, then a voice: the same recording, in two parts, as a phone sends it.
    const late = readFileSync(make("b.m4a", "aevalsrc='if(gt(t,4),0.3*sin(2*PI*220*t),0)':s=44100:d=8"));
    let half = 0;
    for (let piece = 0; piece < 6; piece += 1) half = late.indexOf("moof", half + 8); // the sixth half second begins here
    half -= 4;
    assert.ok((await part("rec-late-0001", 0, late.subarray(0, half))).silent > 0);
    assert.equal((await part("rec-late-0001", half, late.subarray(half))).silent, undefined);
    assert.equal(JSON.parse(readFileSync(join(uploadsDir, "rec-rec-late-0001.json"), "utf8")).sound, true, "measured until the first sound, and no more");
    // What cannot be read says nothing of its sound.
    assert.equal((await part("rec-broken-01", 0, Buffer.from("xx"))).silent, undefined);
  } finally { await new Promise((done) => { server.close(done); server.closeAllConnections(); }); }
});
