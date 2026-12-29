// "Find the beat" at the phone service (../beat.mjs): POST /api/takes/<take>/beat and the recording with its clicks. The people
// are invented, the sound is synthetic, and a stand-in answers for jamai-core. The command itself is tested in
// claude/orpheus-companion/music/beat-command.test.mjs.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { CaptureService, ConcatSegmentJoiner, FileImportDriver, resolveConfig } from "@miadi/capture-service";
import { bare, dir, loose, none, skip, standIn, tune } from "../../../orpheus-companion/music/stand-in.mjs";
import { beatAsked } from "../beat.mjs";
import { createApp } from "../server.mjs";
import { invitePerson } from "../../scripts/companion-place.mjs";

const stateDir = mkdtempSync(join(tmpdir(), "beat-state-"));
Object.assign(process.env, { MIADI_MIA_COMPANION_STATE_DIR: stateDir, MIADI_MIA_COMPANION_PERSON_NAME: "Ada", MIADI_MIA_COMPANION_PERSON_LOGIN: "ada@tail.example" });
delete process.env.MIADI_ACCOUNT_TOKEN; // the host these tests run on may have one

const EPISODE = "2026-12-25-episode-906-beat-fixture", CEREMONY = "102cc0f1-d313-461e-878f-ca67ee592513";
const PLACE = `${EPISODE}/ceremonies/${CEREMONY}/companion/2612251335-orpheus`;
const phone = (name) => ({ "tailscale-user-login": `${name}@tail.example`, "x-forwarded-for": "100.64.0.9", "x-forwarded-host": "gaia.example:8443" });
const ADA = phone("ada"), GRACE = phone("grace"), MARY = phone("mary");
const BEFORE = "261225135900", TAKE = "261225140100"; // Grace came between the two
const until = async (what, ok) => { for (let i = 0; i < 600; i += 1) { const answer = await ok(); if (answer) return answer; await sleep(100); } throw new Error(`it did not happen: ${what}`); };

const steady = `(tool, { json_out }) => {
  const beats = [0, 1, 2, 3, 4, 5, 6].map((i) => i * 0.6 + 0.014);
  writeFileSync(json_out, JSON.stringify({ beats, downbeats: [beats[0], beats[3], beats[6]], bpm: 100, first_bar_s: 0, beats_per_bar_median: 3, warnings: [] }));
  return { content: [{ type: "text", text: "read" }] };
}`;

async function trial(name, { server = null, make = loose, landAfterMs = 10 } = {}) {
  const base = join(dir, `service-${name}`), chronicleRoot = join(base, "chronicle"), root = join(chronicleRoot, PLACE), landed = [];
  mkdirSync(root, { recursive: true }); mkdirSync(join(base, "tmp"));
  writeFileSync(join(chronicleRoot, EPISODE, "episode.yaml"), "episode: 906\n");
  writeFileSync(join(chronicleRoot, EPISODE, "ceremonies", CEREMONY, "notes.md"), "**Participants:** Ada\n");
  writeFileSync(join(root, "conversation.json"), JSON.stringify({ schema: "miadi.companion-conversation.v1", id: "2612251335-orpheus", companion: "orpheus", people: [{ name: "Ada" }], at: "2026-12-24T10:00:00.000Z", host: "gaia" }));
  invitePerson(root, { login: "grace@tail.example", name: "Grace", since: "2026-12-25T19:00:00.000Z" });
  const folderOf = (place, id) => join(chronicleRoot, place, "captures", id);
  for (const [place, id, at] of [[PLACE, BEFORE, "2026-12-25T18:59:00.000Z"], [PLACE, TAKE, "2026-12-25T19:01:00.000Z"], [EPISODE, TAKE, "2026-12-25T19:01:00.000Z"]]) {
    const folder = folderOf(place, id);
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, "capture.json"), JSON.stringify({ storedAt: at, audio: { filename: `${id}.wav` } }));
    make(join(base, "sound.wav")); renameSync(join(base, "sound.wav"), join(folder, `${id}.wav`));
  }
  const config = resolveConfig({}, { port: 8799, host: "127.0.0.1", takesDir: join(base, "takes"), driver: "file-import", publicBaseUrl: "http://gaia.invalid", chronicleRoot, mwApiUrl: "http://wheel.invalid", language: "en" });
  const service = new CaptureService({ config, driver: new FileImportDriver(), joiner: new ConcatSegmentJoiner(), transcriber: null, registryClient: { register: async () => ({ ok: true, id: "capture:stub" }) } });
  const app = createApp({
    service, chronicleRoot, repliesDir: join(base, "replies"), uploadsDir: join(base, "uploads"), listenerDir: stateDir, recoverEveryMs: 0, defaultEpisode: EPISODE,
    askMiadi: async () => null, askAccess: async () => null, landAfterMs, land: (files) => { landed.push(...files); return true; },
    beatOptions: { tellAfterMs: 0, env: { ...none, TMPDIR: join(base, "tmp"), MIADI_BEAT_THIS_LOCK: `${none.MIADI_BEAT_THIS_LOCK}-service-${name}`, PATH: server ? `${bare}:${server.root}` : bare } },
  });
  const http = createServer(app);
  await new Promise((done) => http.listen(0, "127.0.0.1", done));
  const url = `http://127.0.0.1:${http.address().port}`;
  const ask = (path, headers, init = {}) => fetch(url + path, { ...init, headers: { ...headers, ...init.headers } });
  const touch = async (who, body, take = TAKE) => { const response = await ask(`/api/takes/${take}/beat`, who, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ episode: PLACE, ...body }) }); return { status: response.status, ...(await response.json()) }; };
  const thread = async (who, place = PLACE) => (await ask(`/api/thread?episode=${encodeURIComponent(place)}`, who)).json();
  const shown = async (who = ADA) => (await thread(who)).items.find((item) => item.take === TAKE).beat;
  const clicks = (file, who, take = TAKE, headers = {}) => ask(`/api/takes/${take}/beat/${file}?episode=${encodeURIComponent(PLACE)}`, { ...who, ...headers });
  return { app, landed, root: join(chronicleRoot, EPISODE), folder: folderOf(PLACE, TAKE), touch, thread, shown, clicks, close: () => new Promise((done) => { http.close(done); http.closeAllConnections(); }) };
}

describe("find the beat, at the phone service", { skip, concurrency: 3 }, () => {
  test("a touch gives Orpheus's beat at once, another one comes by itself when it is unsure, and only readers of the recording hear them", async () => {
    const b = await trial("find", { server: standIn("service-finds", steady) });
    try {
      assert.equal(await until("the button is there", async () => (await b.thread(GRACE)).findBeat), true);
      assert.equal(await b.shown(), undefined, "nothing starts by itself");
      const first = await b.touch(GRACE, { do: "find" }), [part] = first.beat.parts;
      assert.equal(first.status, 200, first.error);
      assert.deepEqual([part.by, part.sure], ["Orpheus", false]);
      assert.ok(["waiting", "looking", undefined].includes(part.looking), "Beat This! has started, or has already read");
      const other = await until("the other beat comes", async () => { const beat = await b.shown(GRACE); return beat.parts[0].by === "Beat This!" && !beat.parts[0].looking && beat; });
      assert.deepEqual([other.parts[0].bpm, other.parts[0].beatsPerBar, other.parts[0].both], [100, 3, true]);
      for (const key of ["beats", "downbeats", "kept"]) assert.equal(key in other.parts[0], false, `the thread does not carry ${key}`);

      // the clicks hold the person's voice
      const { file } = other.parts[0].click, whole = await b.clicks(file, GRACE), some = await b.clicks(file, ADA, TAKE, { range: "bytes=0-99" });
      assert.deepEqual([whole.status, whole.headers.get("content-type"), some.status, (await some.arrayBuffer()).byteLength], [200, "audio/mp4", 206, 100]);
      await whole.arrayBuffer();
      assert.equal((await b.clicks(file, MARY)).status, 403, "a stranger");
      assert.equal((await b.clicks(file, GRACE, BEFORE)).status, 403, "a recording from before the guest came");
      for (const wrong of [`${TAKE}.wav`, `${TAKE}.beat.json`, `${TAKE}.beat-00000000.m4a`]) assert.equal((await b.clicks(wrong, ADA)).status, 404, wrong);

      for (const act of ["find", "stop", "twice", "other"]) assert.equal((await b.touch(MARY, { do: act })).status, 403, `a stranger: ${act}`);
      assert.equal((await b.touch(GRACE, { do: "find" }, BEFORE)).status, 403);
      for (const who of [ADA, GRACE]) assert.ok((await b.touch(who, { do: "find", episode: [PLACE] })).status >= 400, "a place that is not text is not read as another place");
      assert.equal((await b.touch(ADA, { do: "find" }, BEFORE)).status, 200, "the host's person reads it");
      await until("the record is handed to be committed", () => b.landed.some((path) => path.endsWith(`${TAKE}.beat.json`)));
      assert.ok(!b.landed.some((path) => /\.(m4a|wav)$/.test(path)), "no sound is");
      assert.deepEqual(b.app.untold(PLACE), [], "a beat that nobody touched waits for Orpheus's next turn");
    } finally { await b.close(); }
  });

  test("a correction is kept with the name of the person who touched, and Orpheus is told once", async () => {
    const b = await trial("touch", { server: standIn("service-touch", steady), make: tune });
    try {
      const [part] = (await b.touch(ADA, { do: "find" })).beat.parts;
      assert.deepEqual([part.by, part.sure, part.looking, part.both], ["Orpheus", true, undefined, undefined], "Orpheus is sure: nothing else is asked");
      const twice = (await b.touch(GRACE, { do: "twice" })).beat.parts[0];
      assert.deepEqual([twice.bpm, twice.corrected.by], [2 * part.bpm, "Grace"]);
      const late = await b.touch(ADA, { do: "half", heard: part.click.file });
      assert.deepEqual([late.status, late.error], [409, "The beat has changed since you heard it. Listen to this one first."], "a touch about clicks that no longer play");
      const half = (await b.touch(ADA, { do: "half", heard: twice.click.file })).beat.parts[0];
      assert.deepEqual([half.bpm, half.corrected.by, half.click], [part.bpm, "Ada", part.click]);
      const one = (await b.touch(GRACE, { do: "one", at: part.from + 0.62 })).beat.parts[0];
      assert.deepEqual([one.beatsPerBar, one.corrected.by], [4, "Grace"]);
      const three = (await b.touch(GRACE, { do: "one", at: [part.from, part.from + 1.8] })).beat.parts[0];
      assert.equal(three.beatsPerBar, 3);
      assert.deepEqual((await b.touch(ADA, { do: "find" })).beat.parts[0], three, "found again, the correction stands");

      const [line, ...more] = b.app.untold(PLACE);
      assert.deepEqual([more, b.app.untold(EPISODE)], [[], []]);
      assert.match(line.line, /^THE BEAT OF A RECORDING in Episode 906, no person wrote this line\. Take 261225140100: Grace settled the beat: 100 beats a minute, in bars of 3\. It is their own beat, and no reading replaces it\./);
      assert.ok(line.line.includes(join(b.folder, `${TAKE}.wav`)) && !line.line.includes("\n"));
      b.app.toldSeat(line.rec);
      assert.deepEqual(b.app.untold(PLACE), []);
      await b.touch(ADA, { do: "find" });
      assert.deepEqual(b.app.untold(PLACE), [], "looking again is no news");

      // "it is something else": the other one is asked for, and plays when it comes
      const refused = (await b.touch(ADA, { do: "other" })).beat.parts[0];
      assert.equal(refused.corrected, undefined);
      const other = await until("the other beat comes", async () => { const [now] = (await b.shown()).parts; return now.both && !now.looking && now; });
      // the stand-in gives the beat they refused: there is no other one, and Orpheus is told
      assert.deepEqual([other.by, Boolean(other.asked)], ["Orpheus", true]);
      assert.match((await until("Orpheus is told", () => b.app.untold(PLACE)[0])).line, /Ada touched "It is something else", and there is no other beat to give\./);

      for (const [body, status] of [[{ do: "one", at: 60 }, 422], [{ do: "twice", part: 4 }, 422], [{ do: "one" }, 400], [{ do: "louder" }, 400], [{ do: "twice", at: 1 }, 400]]) assert.equal((await b.touch(ADA, body)).status, status, JSON.stringify(body));
      const wrong = await b.touch(ADA, { do: "one", at: 60 });
      assert.match(wrong.error, /^that place is not in the part/);
    } finally { await b.close(); }
  });

  test("an episode renamed while a beat waits to be committed does not end the service", async () => {
    const b = await trial("renamed", { server: standIn("service-renamed", steady), make: tune, landAfterMs: 400 });
    try {
      assert.equal((await b.touch(ADA, { do: "find" })).status, 200);
      renameSync(b.root, `${b.root}-renamed`);
      await sleep(900); // the error would be nobody's, and end this process
      assert.deepEqual(b.landed, []);
      const { status } = await b.touch(ADA, { do: "find" });
      assert.ok(status >= 400 && status < 500, `it still answers, and refuses: ${status}`);
    } finally { await b.close(); }
  });

  test("a stop from the page ends all that was started, and a touch can start it again", async () => {
    const note = join(dir, "service-child");
    const b = await trial("stop", { server: standIn("service-hangs", `() => { const child = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"]); writeFileSync(${JSON.stringify(note)}, String(child.pid)); return null; }`) });
    try {
      assert.equal((await b.touch(GRACE, { do: "find" })).status, 200);
      const pid = Number(await until("the tool starts its program", () => existsSync(note) && readFileSync(note, "utf8")));
      assert.equal((await b.shown()).parts[0].looking, "looking");
      const stopped = await b.touch(GRACE, { do: "stop" });
      assert.deepEqual([stopped.status, stopped.beat.parts[0].looking, stopped.beat.parts[0].by, stopped.beat.parts[0].noOther], [200, undefined, "Orpheus", undefined]);
      assert.ok(!existsSync(`/proc/${pid}`) || /^State:\s+Z/m.test(readFileSync(`/proc/${pid}/status`, "utf8")), "the program that jamai-core started is gone");
      assert.deepEqual(readdirSync(join(dir, "service-stop", "tmp")), [], "no piece of the recording is left");
      assert.ok(["waiting", "looking"].includes((await b.touch(GRACE, { do: "find" })).beat.parts[0].looking));
      await b.touch(ADA, { do: "stop" });
      assert.equal((await b.touch(ADA, { do: "stop" })).status, 200, "nothing runs: a stop says so and changes nothing");
    } finally { await b.close(); }
  });

  test("it is there only where a companion measures sound, on a host that has jamai_beats, for a recording that is here", async () => {
    const [without, b] = await Promise.all([trial("without", { server: standIn("service-older", steady, { tools: ["jamai_chords_audio"] }) }), trial("with", { server: standIn("service-with", steady) })]);
    try {
      const refused = await without.touch(ADA, { do: "find" });
      assert.deepEqual([refused.status, refused.error], [501, "this host cannot look for the beat of a recording"]);
      assert.equal((await without.thread(ADA)).findBeat, undefined);
      assert.equal((await b.touch(ADA, { do: "find", episode: EPISODE })).status, 409, "Mia reads the words only");
      await until("the button is there", async () => (await b.thread(ADA)).findBeat);
      assert.equal((await b.thread(ADA, EPISODE)).findBeat, undefined);
      assert.equal((await b.touch(ADA, { do: "find" }, "261225140999")).status, 404);
      renameSync(join(b.folder, `${TAKE}.wav`), join(b.folder, "elsewhere"));
      assert.match((await b.touch(ADA, { do: "find" })).error, /^the sound of take 261225140100 is not on this host$/);
    } finally { await without.close(); await b.close(); }
  });
});

test("what a page asks for is one of six acts, with the times that 'this is one' needs", () => {
  assert.deepEqual([{}, { do: "one", at: 2.5 }, { do: "one", at: [1, 3], part: 1 }].map(beatAsked), [{ act: "find", part: 0, at: [] }, { act: "one", part: 0, at: [2.5] }, { act: "one", part: 1, at: [1, 3] }]);
  for (const body of [{ do: "one" }, { do: "one", at: [1, 2, 3] }, { do: "one", at: "2" }, { do: "one", at: -1 }, { do: "twice", at: 2 }, { do: "find", part: -1 }, { do: "find", part: "0" }, { do: "render" }, { do: "twice", heard: 1 }]) assert.equal(beatAsked(body), null, JSON.stringify(body));
});
