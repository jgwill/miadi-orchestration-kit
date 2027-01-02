// `music.mjs beat` as it is run: Orpheus's beat at once, Beat This! when asked, the touches of a person, and the stop. A stand-in
// server answers for jamai-core, and the sound is synthetic, never a person's recording. The tests do not touch each other's
// folders, so they run together.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync } from "node:fs";
import { execFile, spawn, spawnSync } from "node:child_process";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { beatShown, keptBeat, stopBeat } from "../scripts/beat-beside.mjs";
import { bare, dir, loose, none, says, skip, standIn, tune } from "./stand-in.mjs";

const TOOL = fileURLToPath(new URL("music.mjs", import.meta.url));
const near = (value, expected, within, what) => assert.ok(Math.abs(value - expected) <= within, `${what}: ${value}, expected ${expected}`);
const until = async (what, ok) => { for (let i = 0; i < 1200; i += 1) { const answer = await ok(); if (answer) return answer; await sleep(50); } throw new Error(`it did not happen: ${what}`); };

/** One recording in a folder of its own, with a temporary folder and a turn of its own. */
function place(name, make = loose) {
  const folder = join(dir, name), tmp = join(dir, `${name}-tmp`), file = join(folder, "take.wav");
  mkdirSync(folder); mkdirSync(tmp); make(file);
  const env = (server) => ({ ...none, TMPDIR: tmp, MIADI_BEAT_THIS_LOCK: `${none.MIADI_BEAT_THIS_LOCK}-${name}`, PATH: server ? `${bare}:${server.root}` : bare });
  const beat = (args, server) => new Promise((done) => { execFile(process.execPath, [TOOL, "beat", file, ...args], { env: env(server) }, (error, stdout, stderr) => done({ status: error ? error.code : 0, stdout, stderr })); });
  const json = async (args, server) => { const answer = await beat([...args, "--json"], server); assert.equal(answer.status, 0, answer.stderr); return JSON.parse(answer.stdout); };
  const files = () => readdirSync(folder).filter((one) => one.includes(".beat")).map((one) => one.replace(/-[0-9a-f]{8}\./, "-#.")).sort();
  return { folder, tmp, file, env, beat, json, files };
}
/** Beats every 0.6 s from the start of what it is given, 14 ms late, in bars of three. */
const threes = `(tool, { path, json_out }) => {
  const seconds = (readFileSync(path).length - 78) / 2 / 22050, beats = [0, 1, 2, 3, 4, 5, 6].map((i) => i * 0.6 + 0.014);
  writeFileSync(json_out, JSON.stringify({ beats, downbeats: [beats[0], beats[3], beats[6]], bpm: 100, first_bar_s: 0, beats_per_bar_median: 3, warnings: [] }));
  return { content: [{ type: "text", text: "given " + seconds.toFixed(2) + " s" }] };
}`;
/** A tool that waits for a program of its own, as jamai-mcp does in subprocess.run, and never answers. */
const waits = (note) => `() => { const child = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"]); writeFileSync(${JSON.stringify(note)}, String(child.pid)); return null; }`;
const alive = (pid) => { try { process.kill(pid, 0); return !/^State:\s+Z/m.test(readFileSync(`/proc/${pid}/status`, "utf8")); } catch { return false; } };

describe("music.mjs beat", { skip, concurrency: 3 }, () => {
  test("Orpheus's beat comes at once, without jamai-core, with a click on each beat and all the clicks the same", async () => {
    const at = place("own", tune), found = await at.json([]), [part] = found.parts;
    assert.deepEqual([part.by, part.bpm, part.sure, part.beatsPerBar], ["Orpheus", 100, true, null]);
    assert.equal(part.beats[0], part.from);
    near(part.from, 1.5, 0.05, "start of the part");
    assert.deepEqual(at.files(), ["take.beat-#.m4a", "take.beat.json"]);
    assert.equal(found.file, join(at.folder, "take.beat.json"));
    assert.deepEqual(readdirSync(at.tmp), [], "nothing is left behind");

    // four clicks before the recording, heard in the file itself
    const rate = 44100, pcm = spawnSync("ffmpeg", ["-v", "error", "-i", join(at.folder, part.click.file), "-ac", "1", "-ar", String(rate), "-f", "f32le", "-"], { maxBuffer: 2 ** 28 }).stdout;
    const sound = new Float32Array(pcm.buffer.slice(pcm.byteOffset, pcm.byteOffset + pcm.byteLength)), top = (from, to) => sound.subarray(Math.round(from * rate), Math.round(to * rate)).reduce((most, one) => Math.max(most, Math.abs(one)), 0);
    assert.equal(part.click.lead, 2.4);
    near(sound.length / rate, part.to - part.from + 2.4, 0.1, "length of the file");
    for (const beat of [0, 0.6, 1.2, 1.8]) { near(top(beat, beat + 0.04), top(0, 0.04), 0.02, `the click at ${beat}`); assert.ok(top(beat, beat + 0.04) > 0.03 && top(beat + 0.1, beat + 0.5) < 0.01, `silence after the click at ${beat}`); }
    assert.ok(top(2.45, 2.8) > 0.2, "then the recording");

    const written = statSync(found.file).mtimeMs;
    assert.deepEqual(await at.json([]), found);
    assert.equal(statSync(found.file).mtimeMs, written, "asked again, what is kept is given back");
    assert.match((await at.beat([])).stdout, /^ {2}100 beats a minute\. 5 beats\.\n {2}Read by Orpheus, sure\.\n {2}To hear it: .*take\.beat-[0-9a-f]{8}\.m4a, with 2\.40 s of clicks before the recording\.$/m);
  });

  test("Beat This! reads the part cut out, plays when it comes, and what it was made from is kept", async () => {
    const at = place("other"), server = standIn("finds", threes), first = await at.json([]);
    assert.deepEqual([first.parts[0].by, first.parts[0].sure], ["Orpheus", false]);
    const answer = await at.beat(["--other", "--json"], server), [part] = JSON.parse(answer.stdout).parts, asked = server.asked().at(-1).params;
    assert.match(answer.stderr, /^Beat This! is reading/);
    assert.equal(asked.name, "jamai_beats");
    assert.ok(asked.arguments.path.startsWith(at.tmp), "the part is read, not the recording");
    assert.deepEqual([part.by, part.bpm, part.beatsPerBar, part.bars, part.sure], ["Beat This!", 100, 3, 3, false]);
    assert.deepEqual(part.beats, [0, 1, 2, 3, 4, 5, 6].map((i) => Math.round((part.from + i * 0.6) * 1000) / 1000));
    assert.deepEqual(part.kept.readings.beatThis.readBy, { name: "jamai-core", version: "9.8.7", model: "Beat This!" });
    assert.equal(part.click.lead, 1.8);
    assert.deepEqual(at.files(), ["take.beat-#.m4a", "take.beat-#.m4a", "take.beat.json"], "the clicks that somebody may be hearing stay");
    assert.deepEqual(readdirSync(at.tmp), []);
    assert.match((await at.beat([])).stdout, /Read by Beat This!, through jamai-core 9\.8\.7, unsure\./);

    // one touch, from the beats that are kept: nothing is asked again
    const touched = (await at.json(["--touch", "other", "--by", "Ada"], server)).parts[0];
    assert.deepEqual([touched.by, touched.kept.other, touched.click], ["Orpheus", true, first.parts[0].click]);
    assert.equal(server.asked().filter(({ method }) => method === "tools/call").length, 1);
  });

  test("a person's touches change the clicks, keep their name, and no reading that comes later takes their place", async () => {
    const at = place("touches"), before = (await at.json([])).parts[0];
    const twice = (await at.json(["--touch", "twice", "--by", "Ada"])).parts[0];
    near(twice.bpm, 2 * before.bpm, 1, "tempo");
    assert.equal(twice.corrected.by, "Ada");
    assert.notEqual(twice.click.file, before.click.file);
    const one = (await at.json(["--touch", "half"]), await at.json(["--touch", "one", "--at", String(before.beats[1] + 0.03), "--by", "Ada"])).parts[0];
    assert.deepEqual([one.beats, one.beatsPerBar, one.downbeats[0]], [before.beats, 4, before.beats[1]]);
    assert.equal(at.files().length, 3, "older clicks are gone");
    const after = (await at.json(["--other", "--part", "0"], standIn("late", threes))).parts[0];
    assert.deepEqual([after.beats, after.corrected, Boolean(after.kept.readings.beatThis)], [one.beats, one.corrected, true]);
    const again = await at.beat(["--from", "0.5", "--to", "5"]);
    assert.deepEqual([again.status, again.stderr], [2, `Ada settled the beat from ${one.from} to ${one.to} s, and no reading takes its place\n`]);
    for (const [args, why] of [[["--touch", "one", "--at", "60"], /that place is not in the part/], [["--touch", "twice", "--part", "3"], /there is no part 3/], [["--touch", "one"], /^usage/], [["--touch", "louder"], /^usage/], [["--touch", "twice", "--other"], /^usage/]]) {
      const refused = await at.beat(args);
      assert.equal(refused.status, 2);
      assert.match(refused.stderr, why);
    }
  });

  test("each musical part has its own beat, and only the ones Orpheus is unsure of are asked for", async () => {
    const at = place("parts", (file) => {
      tune(`${file}.1.wav`); loose(`${file}.2.wav`);
      assert.equal(spawnSync("ffmpeg", ["-v", "error", "-i", `${file}.1.wav`, "-i", `${file}.2.wav`, "-filter_complex", "concat=n=2:v=0:a=1", file]).status, 0);
    }), server = standIn("finds-one", threes);
    const { parts } = await at.json(["--other"], server);
    assert.deepEqual(parts.map(({ by }) => by), ["Orpheus", "Beat This!"]);
    near(parts[1].beats[0], 7, 0.05, "the second part, in seconds of the recording");
    assert.equal(server.asked().filter(({ method }) => method === "tools/call").length, 1);
    assert.deepEqual(beatShown(at.folder, "take").parts.map((part) => [Boolean(part.both), "beats" in part, "kept" in part, Boolean(part.click)]), [[false, false, false, true], [true, false, false, true]]);
  });

  test("without the tool, without jamai-core or without a beat, Orpheus's beat stays and one sentence says why", async () => {
    for (const [name, server, why] of [
      ["older", standIn("no-tool", says("never"), { tools: ["jamai_chords_audio"] }), "the jamai-core of this host has no jamai_beats: it is version 9.8.7"],
      ["absent", null, /^jamai-core is not on this host/],
      ["fails", standIn("no-model", says("Beat This! needs its libraries\nexit code 4", true)), "jamai_beats: Beat This! needs its libraries, exit code 4"],
      ["empty", standIn("no-beat", threes.replace("[0, 1, 2, 3, 4, 5, 6]", "[0]").replace("beats[3], beats[6]", "")), "Beat This! found no beat"],
    ]) {
      const at = place(name), [part] = (await at.json(["--other"], server)).parts;
      if (why instanceof RegExp) assert.match(part.kept.noOther, why); else assert.equal(part.kept.noOther, why);
      assert.deepEqual([part.by, at.files()], ["Orpheus", ["take.beat-#.m4a", "take.beat.json"]]);
      const check = await new Promise((done) => { execFile(process.execPath, [TOOL, "beat", "--check", "--json"], { env: at.env(server) }, (error, stdout) => done(JSON.parse(stdout))); });
      assert.equal(check.can, ["fails", "empty"].includes(name), name);
      // a tool that could not read is asked again, and its old failure goes. "No beat" is an answer, and stays
      const later = standIn(`later-${name}`, threes), { kept } = (await at.json(["--other"], later)).parts[0], said = (await at.beat([])).stdout;
      if (name === "empty") { assert.throws(() => later.asked(), /ENOENT/, "it is not started"); assert.deepEqual([kept.noOther, kept.readings.beatThis], [why, undefined]); }
      else assert.deepEqual([kept.readings.beatThis.beats.length, kept.noOther, kept.failed, said.includes("No other beat")], [7, undefined, undefined, false], name);
    }
  });

  test("one Beat This! runs at a time, and when it is stopped nothing goes on: not the program its tool started either", async () => {
    const at = place("stopped"), note = join(at.folder, "child"), hangs = standIn("hangs", waits(note));
    await at.json([]);
    const kept = keptBeat(at.folder, "take"), run = (server) => { const child = spawn(process.execPath, [TOOL, "beat", at.file, "--other"], { env: at.env(server), stdio: ["ignore", "ignore", "pipe"] }); let said = ""; child.stderr.on("data", (some) => { said += some; }); return { said: () => said, ended: new Promise((done) => { child.on("close", done); }) }; };
    const first = run(hangs), pid = Number(await until("the tool starts its program", () => existsSync(note) && readFileSync(note, "utf8")));
    assert.equal(beatShown(at.folder, "take").parts[0].looking, "looking");
    assert.ok(alive(pid));

    // another recording waits for its turn, and says so
    const next = place("next"), server = standIn("after", threes), second = spawn(process.execPath, [TOOL, "beat", next.file, "--other"], { env: { ...next.env(server), MIADI_BEAT_THIS_LOCK: at.env().MIADI_BEAT_THIS_LOCK }, stdio: "ignore" });
    const done = new Promise((ok) => { second.on("close", ok); });
    await until("the second waits", () => beatShown(next.folder, "take")?.parts[0]?.looking === "waiting");

    assert.equal(await stopBeat(at.folder, "take"), true);
    assert.equal(await first.ended, 2);
    assert.match(first.said(), /it was stopped\n$/);
    assert.ok(!alive(pid), "the program that the tool started is gone");
    assert.deepEqual([keptBeat(at.folder, "take"), readdirSync(at.tmp), at.files()], [kept, [], ["take.beat-#.m4a", "take.beat.json"]], "Orpheus's beat stays, and no piece of the recording is left");
    assert.equal(await done, 0);
    assert.equal(keptBeat(next.folder, "take").parts[0].by, "Beat This!", "then the second one ran");
  });
});
