// The beat that jamai-core finds (Beat This!), as Orpheus says it and as a person hears it. A stand-in server answers, and the
// sound is synthetic, never a person's recording.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { beatOf, clicksOf, mixed } from "./beats.mjs";
import { bare, dir, none, own, says, skip, standIn, tune } from "./stand-in.mjs";

const TOOL = fileURLToPath(new URL("music.mjs", import.meta.url));
const near = (value, expected, within, what) => assert.ok(Math.abs(value - expected) <= within, `${what}: ${value}, expected ${expected}`);
const read = (beats, downbeats, more) => ({ beats, downbeats, bpm: 60, beats_per_bar_median: 4, warnings: [], ...more });
const every = (seconds, count, from = 0) => Array.from({ length: count }, (_, i) => from + i * seconds);

test("the beats, the bars and the doubts are in seconds of the recording, not of the part that was read", () => {
  assert.deepEqual(beatOf(read(every(1, 6), [1, 5], { warnings: ["persistent_tempo_shift@3.000s", "consecutive_downbeats@5.000s", "something_new@2.000s"] }), 10.5), {
    bpm: 60, between: null, beats: [10.5, 11.5, 12.5, 13.5, 14.5, 15.5], downbeats: [11.5, 15.5], bars: 2, beatsPerBar: 4,
    unsure: ["the beat becomes twice as fast or half as fast at 13.50 s", "two first beats follow each other at 15.50 s", "something_new@2.000s"],
  });
});

test("a person who slows down is given between two tempos, and a bar of another length is a doubt", () => {
  const slower = [...every(0.5, 4), ...every(0.6, 4, 2), ...every(0.75, 4, 4.4), 7.4, 7.9, 8.4];
  const { between, bars, unsure } = beatOf(read(slower, [0, 2, 4.4, 7.4, 8.4], { bpm: 100.04 }));
  assert.deepEqual([between, bars, unsure], [[80, 120], 5, ["1 of 4 bars do not have 4 beats"]]);
  const none = beatOf({ beats: [0.2], downbeats: [], bpm: null, beats_per_bar_median: null, warnings: ["no_downbeats", "too_few_beats"] });
  assert.deepEqual([none.bpm, none.between, none.beatsPerBar, none.unsure], [null, null, null, ["it found no first beat of a bar", "it found too few beats to be sure"]]);
  assert.equal(clicksOf({ from: 0, ...none }), null, "one beat has no click to give");
});

const shape = ({ lead, clicks }) => [lead, clicks.map(({ at, first }) => `${at}${first ? "!" : ""}`).join(" ")];

const count = (from, beats, downbeats, beatsPerBar = 4) => shape(clicksOf({ from, beats, downbeats, beatsPerBar }));

test("the clicks before the recording start on the one, last a whole bar at least, and arrive on the first beat", () => {
  assert.deepEqual(count(5, every(0.5, 6, 5), [5, 6.5], 3), [1.5, "0! 0.5 1 1.5! 2 2.5 3! 3.5 4"], "the phrase begins on the one: one bar");
  assert.deepEqual(count(5, every(0.5, 9, 5), [5.5, 7.5]), [3.5, "0! 0.5 1 1.5 2! 2.5 3 3.5 4! 4.5 5 5.5 6! 6.5 7 7.5"], "it begins on the four: one, two, three, four, one, two, three");
  assert.deepEqual(count(4.9, every(0.5, 5, 5), [5, 7]), [1.9, "0! 0.5 1 1.5 2! 2.5 3 3.5 4!"], "a part cut a little before its one gets no second bar");
  assert.equal(count(4.75, every(0.5, 5, 5), [5, 7])[0], 1.75, "nor one that begins half a beat before");
  assert.deepEqual(count(4, every(0.5, 5, 5), [5, 7]), [3, "0! 0.5 1 1.5 2! 2.5 3 3.5 4! 4.5 5 5.5 6!"], "the first beat was found late: the clicks go on until it");
});

test("a wrong first bar does not give the count, and with no usual bar four equal clicks come before", () => {
  assert.deepEqual(count(5, every(0.5, 10, 5), [5, 5.5, 7.5, 9.5]).map((one, i) => (i ? one.slice(0, 26) : one)), [3.5, "0! 0.5 1 1.5 2! 2.5 3 3.5!"], "a false one on the second beat");
  assert.deepEqual(count(5, every(0.5, 17, 5), [5, 9, 11, 13]).map((one, i) => (i ? one.slice(0, 19) : one)), [2, "0! 0.5 1 1.5 2! 2.5"], "a first beat that was missed");
  // the person slows down, and the first "one" is found at the ninth beat: the clicks have the tempo of the beginning
  const slowing = [5];
  for (let i = 0; i < 16; i += 1) slowing.push(slowing[i] + 0.4 + 0.02 * i);
  const late = clicksOf({ from: 5, beats: slowing, downbeats: [slowing[8], slowing[12], slowing[16]], beatsPerBar: 4 });
  assert.deepEqual([late.lead, late.clicks.slice(0, 5)], [1.72, [0, 0.43, 0.86, 1.29, 1.72].map((at, i) => ({ at, first: i === 0 }))]);
  for (const [downbeats, median] of [[[5, 5.5, 7.5], 2.5], [[5, 9, 11], 6]]) { // bars of 1 and 4 beats, then of 8 and 4
    const found = beatOf(read(every(0.5, 13, 5), downbeats, { beats_per_bar_median: median })), { lead, clicks } = clicksOf({ from: 5, ...found });
    assert.deepEqual([found.beatsPerBar, found.between, found.unsure], [null, null, ["the bars it found do not have the same number of beats"]]);
    assert.deepEqual([lead, clicks.slice(0, 4)], [2, [0, 0.5, 1, 1.5].map((at) => ({ at, first: false }))]);
  }
  assert.deepEqual(count(1, every(0.5, 3, 1), [], null), [2, "0 0.5 1 1.5 2 2.5 3"], "no bar was found");
});

test("the recording is left as it is under its clicks, which are softer than it, and nothing clips", () => {
  const rate = 8000, sound = Float32Array.from({ length: 2 * 2 * rate }, (_, i) => 0.5 * Math.sin((2 * Math.PI * 200 * (i >> 1)) / rate));
  const over = { lead: 1, clicks: [{ at: 0, first: true }, { at: 0.5, first: false }, { at: 1.5, first: true }] }, out = mixed(sound, rate, 2, over);
  assert.equal(out.length, 3 * 2 * rate, "one second longer, in the same two channels");
  const click = (second) => { let top = 0; for (let i = Math.round(second * rate) * 2; i < Math.round((second + 0.04) * rate) * 2; i += 1) top = Math.max(top, Math.abs(out[i] - (i >= 2 * rate ? sound[i - 2 * rate] : 0))); return top; };
  for (const { at } of over.clicks) { assert.ok(click(at) > 0.1, `a click at ${at}`); assert.ok(click(at) < 0.25, `softer than the recording at ${at}: ${click(at)}`); }
  for (const at of [0.25, 1.2, 2.5]) near(click(at), 0, 1e-6, `nothing is added at ${at}`);
  const loud = mixed(sound.map((one) => 2 * one), rate, 2, over);
  assert.ok(loud.every((one) => Math.abs(one) <= 1));
});

const beat = (server, ...args) => spawnSync(process.execPath, [TOOL, "beat", ...args], { encoding: "utf8", env: { ...none, PATH: `${bare}:${server.root}` } });
const taken = (name) => { const folder = join(dir, name); mkdirSync(folder); return { folder, file: tune(join(folder, "take.wav")) }; };
/** Beats every 0.6 s from the start of what it is given, three in a bar, and the length of the sound it was given. */
const threes = `(tool, { path, json_out }) => {
  const seconds = (readFileSync(path).length - 78) / 2 / 22050, beats = [0, 0.6, 1.2, 1.8, 2.4];
  writeFileSync(json_out, JSON.stringify({ beats, downbeats: [0, 1.8], bpm: 100, first_bar_s: 0, beats_per_bar_median: 3, warnings: ["too_few_beats"] }));
  return { content: [{ type: "text", text: "given " + seconds.toFixed(2) + " s" }] };
}`;

test("beat cuts the musical part out, adds its start to every beat, and writes the beats and the clicks beside the recording", { skip }, () => {
  const { folder, file } = taken("beats"), server = standIn("finds", threes), answer = beat(server, file, "--json");
  assert.equal(answer.status, 0, answer.stderr);
  const found = JSON.parse(answer.stdout), [part] = found.parts, asked = server.asked().at(-1).params;
  assert.equal(asked.name, "jamai_beats");
  assert.ok(asked.arguments.path.startsWith(own) && asked.arguments.path !== file, "the part is read, not the recording");
  near(part.from, 1.5, 0.05, "start of the part");
  assert.deepEqual(part.beats, [0, 0.6, 1.2, 1.8, 2.4].map((at) => Math.round((part.from + at) * 1000) / 1000));
  assert.deepEqual([part.bpm, part.beatsPerBar, part.bars, part.unsure], [100, 3, 2, ["it found too few beats to be sure"]]);
  assert.deepEqual(part.click, { file: "take.beat.m4a", lead: 1.8 });
  assert.deepEqual(readdirSync(folder).sort(), ["take.beat.json", "take.beat.m4a", "take.wav", "take.wav.f32"]);
  const { file: written, ...rest } = found;
  assert.equal(written, join(folder, "take.beat.json"));
  assert.deepEqual(JSON.parse(readFileSync(written, "utf8")), rest);
  assert.deepEqual(rest.by, { name: "jamai-core", version: "9.8.7", model: "Beat This!" });

  // the bar of clicks before the recording, heard in the file itself
  const rate = 44100, pcm = spawnSync("ffmpeg", ["-v", "error", "-i", join(folder, "take.beat.m4a"), "-ac", "1", "-ar", String(rate), "-f", "f32le", "-"], { maxBuffer: 2 ** 28 }).stdout;
  const sound = new Float32Array(pcm.buffer.slice(pcm.byteOffset, pcm.byteOffset + pcm.byteLength)), top = (from, to) => sound.subarray(Math.round(from * rate), Math.round(to * rate)).reduce((most, one) => Math.max(most, Math.abs(one)), 0);
  near(sound.length / rate, part.to - part.from + 1.8, 0.1, "length of the file");
  for (const at of [0, 0.6, 1.2]) { assert.ok(top(at, at + 0.04) > 0.03, `a click at ${at}`); assert.ok(top(at + 0.1, at + 0.5) < 0.01, `silence after the click at ${at}`); }
  assert.ok(top(1.85, 2.2) > 0.2, "then the recording");
  assert.deepEqual(readdirSync(own), [], "nothing is left behind");

  const text = beat(server, file).stdout;
  assert.match(text, /^Read by jamai-core 9\.8\.7, with Beat This! /);
  assert.match(text, /^ {2}100 beats a minute\. 5 beats, 2 bars of 3, the first one at 1\.\d+\.\n {2}\? it found too few beats to be sure\n {2}To hear it: .*take\.beat\.m4a, with 1\.80 s of clicks before the recording\.$/m);
});

test("each musical part of a recording is read alone, and has its own beats and its own clicks", { skip }, () => {
  const { folder, file } = taken("two-parts"), both = join(folder, "both.wav");
  assert.equal(spawnSync("ffmpeg", ["-v", "error", "-stream_loop", "1", "-i", file, both]).status, 0);
  const answer = beat(standIn("finds-two", threes), both, "--json");
  assert.equal(answer.status, 0, answer.stderr);
  const { parts } = JSON.parse(answer.stdout);
  assert.deepEqual(parts.map(({ click }) => click), [{ file: "both.beat.m4a", lead: 1.8 }, { file: "both.beat-2.m4a", lead: 1.8 }]);
  near(parts[1].beats[0] - parts[0].beats[0], 6, 0.05, "the same tune, six seconds later");
  assert.deepEqual(readdirSync(folder).filter((name) => name.includes(".beat")).sort(), ["both.beat-2.m4a", "both.beat.json", "both.beat.m4a"]);
});

test("without the tool, without jamai-core or without a beat, it says why in one sentence and writes nothing", { skip }, () => {
  const { folder, file } = taken("no-beats"), files = readdirSync(folder);
  const older = beat(standIn("no-tool", says("never"), { tools: ["jamai_chords_audio"] }), file);
  assert.doesNotMatch(older.stdout, /Read by/);
  assert.deepEqual([older.status, older.stdout.match(/No beat: .*/)?.[0]], [1, "No beat: the jamai-core of this host has no jamai_beats: it is version 9.8.7."]);
  const absent = beat({ root: bare }, file);
  assert.equal(absent.status, 2);
  assert.match(absent.stderr, /^jamai-core is not on this host: [^\n]*\n$/);
  const fails = beat(standIn("no-model", says("Beat This! needs its libraries\nexit code 4", true)), file, "--json");
  assert.deepEqual([fails.status, JSON.parse(fails.stdout).parts[0].noBeat], [1, "jamai_beats: Beat This! needs its libraries, exit code 4"]);
  assert.deepEqual(readdirSync(folder), files);
  assert.ok(!existsSync(join(folder, "take.beat.json")));
});
