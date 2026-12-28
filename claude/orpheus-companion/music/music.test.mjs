// Runs on synthetic sound only: tones with harmonics, noises and a buzzing voice that slides, never a person's recording.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { RATE, readRecording, tempo } from "./recording.mjs";
import { MEASURE, miadi, pulls } from "./music.mjs";

const TOOL = fileURLToPath(new URL("music.mjs", import.meta.url));
const tools = ["ffmpeg", "fluidsynth", "abc2midi"].every((name) => spawnSync("sh", ["-c", `command -v ${name}`]).status === 0);
const ready = tools && [MEASURE, "songbird", "jeremyai"].every((names) => [names].flat().some((name) => existsSync(join(process.env.MIADI_SRC || "/src/Miadi", "packages", name, "dist"))));
const skip = ready ? false : "needs ffmpeg, fluidsynth, abc2midi and a built Miadi checkout (MIADI_SRC)";
const dir = mkdtempSync(join(tmpdir(), "orpheus-music-"));
// no folder of jamai-core is named here: the chords have their own tests, jamai.test.mjs
const run = (...args) => spawnSync(process.execPath, [TOOL, ...args], { encoding: "utf8", env: { ...process.env, MIADI_JAMAI_CORE_ROOT: "", MIADI_ETC: dir } });

function phrase(midis, seconds = 0.6, cents = 0) {
  const rate = 44100, gap = 0.12;
  const all = [];
  for (const midi of midis) {
    const hz = 440 * 2 ** ((midi - 69 + cents / 100) / 12);
    for (let i = 0; i < rate * seconds; i += 1) {
      const t = i / rate, edge = Math.min(1, t / 0.03, (seconds - t) / 0.03);
      all.push(edge * (0.3 * Math.sin(2 * Math.PI * hz * t) + 0.12 * Math.sin(4 * Math.PI * hz * t) + 0.05 * Math.sin(6 * Math.PI * hz * t)));
    }
    for (let i = 0; i < rate * gap; i += 1) all.push(0);
  }
  return wav(all, rate);
}

function wav(all, rate) {
  const data = Buffer.alloc(all.length * 2);
  all.forEach((value, i) => data.writeInt16LE(Math.round(value * 32767), i * 2));
  const head = Buffer.alloc(44);
  head.write("RIFF", 0); head.writeUInt32LE(36 + data.length, 4); head.write("WAVEfmt ", 8); head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22); head.writeUInt32LE(rate, 24); head.writeUInt32LE(rate * 2, 28);
  head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34); head.write("data", 36); head.writeUInt32LE(data.length, 40);
  return Buffer.concat([head, data]);
}

// ── a recording made of known pieces ──
const chance = (seed) => () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2 ** 32; };
const quiet = (seconds) => { const next = chance(7); return Float32Array.from({ length: Math.round(seconds * RATE) }, () => 0.0008 * (2 * next() - 1)); };

function hum(out, at, seconds, midi, cents = 0) {
  const start = Math.round(at * RATE);
  for (let i = 0; i < seconds * RATE; i += 1) {
    const t = i / RATE, turn = 2 * Math.PI * 440 * 2 ** ((midi - 69 + cents / 100) / 12) * t, edge = Math.min(1, t / 0.012, (seconds - t) / 0.03);
    out[start + i] += 0.2 * edge * (Math.sin(turn) + 0.5 * Math.sin(2 * turn) + 0.25 * Math.sin(3 * turn));
  }
}

function drum(out, at, kind) {
  const next = chance(3 + Math.round(at * 1000)), start = Math.round(at * RATE), seconds = { low: 0.14, click: 0.02, "bright short": 0.07, "bright long": 0.24 }[kind];
  let [last, turn] = [0, 0];
  for (let i = 0; i < seconds * RATE; i += 1) {
    const t = i / RATE, noise = 2 * next() - 1, bright = noise - last;
    last = noise;
    turn += (2 * Math.PI * (50 + 90 * Math.exp(-t / 0.02))) / RATE;
    out[start + i] += kind === "low" ? 0.48 * Math.exp(-t / 0.05) * Math.sin(turn) : kind === "click" ? 0.45 * Math.exp(-t / 0.004) * noise : 0.2 * bright * Math.min(1, t / 0.004, (seconds - t) / 0.02);
  }
}

// what separates speech here: the voice slides all the time, its level never falls to silence, and hisses run into it
function speak(out, at, seconds, seed = 1) {
  const next = chance(seed), start = Math.round(at * RATE);
  let [turn, last, midi, to, syllable, length, hiss] = [0, 0, 45, 50, 0, 0.2, false];
  for (let i = 0; i < seconds * RATE; i += 1) {
    const t = i / RATE;
    if (t >= syllable + length) { syllable = t; length = 0.13 + 0.14 * next(); midi = 42 + 6 * next(); to = midi + (next() > 0.5 ? 1 : -1) * (3 + 4 * next()); hiss = next() > 0.7; }
    const k = (t - syllable) / length, noise = 2 * next() - 1, bright = noise - last;
    last = noise;
    turn += (2 * Math.PI * 440 * 2 ** ((midi + (to - midi) * k - 69) / 12)) / RATE;
    let voice = 0;
    for (let h = 1; h <= 8; h += 1) voice += Math.sin(h * turn) / h;
    out[start + i] += Math.min(1, t / 0.02, (seconds - t) / 0.05) * (hiss ? 0.06 * bright : 0.12 * (0.2 + 0.8 * Math.sin(Math.PI * k)) * voice);
  }
}

const near = (value, expected, within, what) => assert.ok(Math.abs(value - expected) <= within, `${what}: ${value}, expected ${expected}`);

// sixteenths at 138, and what is on them
const PHRASE = [[0, 50], [1, 50], [4, "bright long"], [8, 54], [12, "click"], [14, 57], [16, 60], [20, 57], [24, 54], [28, 47], [30, "bright short"], [32, "bright short"], [36, 61], [39, 57], [42, 51], [46, 48], [49, 54], [56, 46]];
const BEAT = [[0, "low"], [2, "bright short"], [4, "bright long"], [6, "bright short"], [7, "low"], [10, "low"], [11, "click"], [12, "bright long"], [14, "bright short"]];

function known() {
  const out = quiet(23), phrase = PHRASE.map(([slot, what]) => [6.4 + (slot * 60) / 138 / 4, what]), beat = [0, 16].flatMap((bar) => BEAT.map(([slot, what]) => [17 + ((bar + slot) * 60) / 96 / 4, what]));
  speak(out, 0.3, 5.7);
  phrase.forEach(([at, what], i) => (typeof what === "string" ? drum(out, at, what) : hum(out, at, Math.min(0.5, ((phrase[i + 1]?.[0] ?? at + 0.5) - at) * 0.85), what, 20)));
  speak(out, 14, 2.6, 9);
  beat.forEach(([at, what]) => drum(out, at, what));
  return { out, phrase, beat };
}

test("hear reads a whole recording: speech, a phrase with mouth drums, speech, mouth drums, silence", { skip }, () => {
  const { out, phrase, beat } = known(), file = join(dir, "whole.wav");
  writeFileSync(file, wav(out, RATE));
  const answer = run("hear", file, "--json");
  assert.equal(answer.status, 0, answer.stderr);
  const { parts } = JSON.parse(answer.stdout);
  assert.deepEqual(parts.map((part) => part.kind), ["speech", "sung with mouth drums", "silence", "speech", "mouth drums", "silence"]);
  const [, sung, , , drums] = parts;
  for (const [part, expected] of [[sung, phrase], [drums, beat]]) {
    assert.deepEqual(part.sounds.map((one) => one.midi ?? one.hit), expected.map(([, what]) => what));
    part.sounds.forEach((one, i) => near(one.at, expected[i][0], 0.02, `start of sound ${i}`));
  }
  for (const one of sung.sounds) if (one.note) near(one.cents, 20, 8, `cents of ${one.note} at ${one.at}`);
  const [phraseBeat, drumBeat] = [sung, drums].map((part) => part.tempo.readings[0]);
  near(phraseBeat.bpm, 138, 1, "tempo of the phrase"); near(drumBeat.bpm, 96, 1, "tempo of the drums");
  assert.equal(sung.tempo.said, "sure"); assert.equal(drums.tempo.said, "sure");
  assert.deepEqual(phraseBeat.sixteenths, PHRASE.map(([slot]) => slot));
  near(phraseBeat.barsOfFour, 4, 0.3, "bars of the phrase"); near(drumBeat.barsOfFour, 2, 0.2, "bars of the drums");
  const text = run("hear", file).stdout;
  assert.match(text, /speech\n\n6\.\d+ to .* sung with mouth drums\n  Tempo, sure:\n    13[789]  100%  \d/);
  assert.match(text, /\(bright long\)/);
});

test("speech alone is not music, and --from reads a stretch as music whatever it is", { skip }, () => {
  const out = quiet(8), file = join(dir, "speech.wav");
  speak(out, 0.4, 7, 4);
  writeFileSync(file, wav(out, RATE));
  const answer = run("hear", file, "--json");
  assert.equal(answer.status, 1, answer.stdout);
  assert.deepEqual(JSON.parse(answer.stdout).parts.map((part) => part.kind), ["speech"]);
  const [part] = JSON.parse(run("hear", file, "--from", "2", "--to", "5", "--json").stdout).parts;
  assert.ok(part.sounds.length > 3);
  assert.match(part.unsure, /more like speech/);
});

test("a loose rhythm is not called sure and keeps its other readings, and a kept beat is sure", () => {
  const next = chance(21);
  let at = 0;
  const loose = tempo(Array.from({ length: 24 }, () => ({ at: (at += 0.15 + 0.6 * next()) })));
  assert.equal(loose.said, "unsure");
  assert.ok(loose.readings.length > 1, "another tempo is offered");
  loose.readings.forEach((one, i) => assert.ok(!i || one.sure <= loose.readings[0].sure));
  // each attack up to 12 ms early or late
  const kept = tempo(Array.from({ length: 24 }, (_, i) => ({ at: [0, 3, 4, 6][i % 4] * 0.15 + Math.floor(i / 4) * 1.2 + 0.024 * (next() - 0.5) })));
  assert.equal(kept.said, "sure");
  near(kept.readings[0].bpm, 100, 1, "a kept beat");
  assert.equal(tempo([0, 0.5, 1, 1.5].map((time) => ({ at: time }))), null, "four attacks are too few");
});

test("a transcript never makes the choice: a phrase it writes as words stays music, and one without times is left aside", { skip }, async () => {
  const { rfft, irfft } = await miadi(MEASURE, "fft.js");
  const { out } = known(), read = (spoken) => readRecording(out, RATE, { rfft, irfft }, { spoken }).parts.map((part) => part.kind);
  assert.deepEqual(read([{ start: 0.3, end: 16.6 }]), read(null));
  const file = join(dir, "told.json");
  writeFileSync(file, JSON.stringify({ english: "no times here" }));
  assert.match(run("hear", join(dir, "whole.wav"), "--words", file).stderr, /no timed words/);
});

test("the measuring package is found under its name and under the one it had before, the current name first", async () => {
  const before = process.env.MIADI_SRC;
  const checkout = (...folders) => {
    const root = mkdtempSync(join(dir, "checkout-"));
    for (const folder of folders) {
      mkdirSync(join(root, "packages", folder, "dist"), { recursive: true });
      writeFileSync(join(root, "packages", folder, "dist", "which.mjs"), `export const which = ${JSON.stringify(folder)};`);
    }
    return root;
  };
  try {
    for (const [folders, found] of [[["ava8-measure"], "ava8-measure"], [["orpheus-measure"], "orpheus-measure"], [["ava8-measure", "orpheus-measure"], "orpheus-measure"]]) {
      process.env.MIADI_SRC = checkout(...folders);
      assert.equal((await miadi(MEASURE, "which.mjs")).which, found);
    }
    process.env.MIADI_SRC = checkout();
    await assert.rejects(miadi(MEASURE, "which.mjs"), /packages\/orpheus-measure\/dist\/which\.mjs is not built/);
  } finally {
    if (before === undefined) delete process.env.MIADI_SRC; else process.env.MIADI_SRC = before;
  }
});

test("nothing is read from an empty or very short recording", () => {
  const none = () => { throw new Error("not called"); };
  assert.deepEqual(readRecording(new Float32Array(0), RATE, { rfft: none, irfft: none }), { seconds: 0, parts: [] });
});

test("pulls finds the notes of two voices that sound together and pull, and counts a repeated pair once", () => {
  const note = (startTick, endTick, pitch, channel) => ({ startTick, endTick, pitch, channel, track: 1 + channel });
  const { together, pulling } = pulls({ division: 480, notes: [
    note(0, 960, 34, 1), note(0, 480, 58, 0), note(480, 960, 59, 0), // an octave, then a semitone
    note(1920, 2880, 34, 1), note(2400, 2880, 59, 0), // the same semitone, bar 2, beat 2
    note(3840, 4320, 39, 1), note(3840, 4080, 57, 0), note(4310, 4800, 41, 0), // a tritone; a tone that lasts 10 ticks
    note(3840, 4320, 58, 9), // a drum
  ] });
  assert.equal(together, 4);
  assert.deepEqual(pulling.map(({ high, low, apart, semitones, beats, at }) => [high, low, apart, semitones, beats, at]), [
    ["B3 (voice 1)", "A#1 (voice 2)", "a semitone", 25, 1, ["1.2", "2.2"]],
    ["A3 (voice 1)", "D#2 (voice 2)", "a tritone", 18, 0.5, ["3.1"]],
  ]);
});

test("hear names the notes of a sung phrase, their range, and how far off they are", { skip }, () => {
  const file = join(dir, "phrase.wav");
  writeFileSync(file, phrase([57, 60, 64, 62, 60, 59, 57], 0.6, 20));
  const answer = run("hear", file, "--json");
  assert.equal(answer.status, 0, answer.stderr);
  const heard = JSON.parse(answer.stdout);
  const [sung] = heard.parts;
  assert.equal(sung.kind, "sung");
  assert.deepEqual(sung.sounds.map((one) => one.note), ["A3", "C4", "E4", "D4", "C4", "B3", "A3"]);
  assert.deepEqual(sung.range.midi, [57, 64]);
  for (const one of sung.sounds) assert.ok(Math.abs(one.cents - 20) <= 5, `${one.note} is ${one.cents} cents off`);
  assert.match(run("hear", file).stdout, /A3 to E4 \(MIDI 57-64\)\. Key: /);
  const [part] = JSON.parse(run("hear", file, "--from", "0.68", "--to", "2.1", "--json").stdout).parts;
  assert.deepEqual(part.sounds.map((one) => one.note), ["C4", "E4"]);
  near(part.sounds[0].at, 0.72, 0.02, "counted from the start of the recording");
  const [inside] = JSON.parse(run("hear", file, "--from", "1", "--to", "2.1", "--json").stdout).parts;
  assert.deepEqual(inside.sounds.map((one) => [one.note, one.at])[0], ["C4", 1], "a stretch that starts inside a note holds it");
});

test("hear says no when no note is in it", { skip }, () => {
  const file = join(dir, "silence.wav");
  const quiet = phrase([60]);
  quiet.fill(0, 44);
  writeFileSync(file, quiet);
  assert.equal(run("hear", file).status, 1);
});

test("render writes MIDI and sound, reads the render back, and says when the empty band is not empty", { skip }, () => {
  const file = join(dir, "piece.abc");
  writeFileSync(file, "X:1\nT:Test\nM:4/4\nL:1/4\nQ:1/4=96\nK:Am\nA,CEA|cBAG|\n");
  const answer = run("render", file, "--leave-empty", "70-76", "--json");
  assert.equal(answer.status, 1, answer.stderr + answer.stdout);
  const made = JSON.parse(answer.stdout);
  assert.equal(made.notes, 8);
  assert.equal(made.tempos[0].bpm, 96);
  assert.deepEqual(made.range, { low: "A3", high: "C5" });
  assert.deepEqual(made.leftEmpty, { band: ["A#4", "E5"], notesInside: 2 });
  assert.ok(existsSync(made.midi) && existsSync(made.audio));
  assert.equal(run("render", file, "--leave-empty", "40-50").status, 0);
});

test("render says which notes of two voices pull against each other", { skip }, () => {
  const file = join(dir, "two.abc");
  writeFileSync(file, "X:1\nT:Two\nM:4/4\nL:1/4\nQ:1/4=96\nK:C\nV:1\nV:2 clef=bass\n[V:1]\n%%MIDI channel 1\nc^F z2|\n[V:2]\n%%MIDI channel 2\nC,C, z2|\n");
  const answer = run("render", file);
  assert.equal(answer.status, 0, answer.stderr);
  assert.match(answer.stdout, /pull against each other[^\n]*\n  F#4 \(voice 1\) over C3 \(voice 2\): a tritone, 18 semitones, up to 1 beats together, 1 times: 1\.2/);
});

test("a score the renderer refuses is not called a piece", { skip }, () => {
  const file = join(dir, "broken.abc");
  writeFileSync(file, "X:1\nK:C\n[CEG|\n");
  const answer = run("render", file);
  assert.equal(answer.status, 2, answer.stdout);
  assert.ok(answer.stderr.trim());
});

const engraves = ["abcm2ps", "rsvg-convert", "ps2pdf"].every((name) => spawnSync("sh", ["-c", `command -v ${name}`]).status === 0);

test("sheet engraves a picture and pages to print, and writes nothing for a score with a length no note can have", { skip: engraves ? false : "needs abcm2ps, rsvg-convert and ps2pdf" }, () => {
  const head = 'X:1\nT:Test\nM:4/4\nL:1/16\nV:1 name="Cello"\nK:Gm\n';
  const good = join(dir, "sheet.abc"), bad = join(dir, "bad.abc");
  writeFileSync(good, `${head}G8-G2z2F4|\n`);
  const answer = run("sheet", good, "--json");
  assert.equal(answer.status, 0, answer.stderr);
  const made = JSON.parse(answer.stdout);
  assert.deepEqual([made.pictures, made.pdf], [[join(dir, "sheet.png")], join(dir, "sheet.pdf")]);
  assert.equal(readFileSync(made.pictures[0]).subarray(1, 4).toString(), "PNG");
  assert.equal(readFileSync(made.pdf).subarray(0, 4).toString(), "%PDF");

  writeFileSync(bad, `${head}G10z2F4|\n`);
  const refused = run("sheet", bad);
  assert.equal(refused.status, 2, refused.stdout);
  assert.match(refused.stderr, /bad\.abc:7:\d+: error/);
  assert.ok(!existsSync(join(dir, "bad.png")) && !existsSync(join(dir, "bad.pdf")));
});

test("sheet engraves a score whose name has accents, a space and a sign", { skip: engraves ? false : "needs abcm2ps, rsvg-convert and ps2pdf" }, () => {
  const score = join(dir, "L'été à deux & <vif>.abc");
  writeFileSync(score, "X:1\nT:L’été à deux\nM:4/4\nL:1/4\nK:C\nCDEF|]\n");
  const answer = run("sheet", score, "--json");
  assert.equal(answer.status, 0, answer.stderr);
  const made = JSON.parse(answer.stdout);
  assert.equal(readFileSync(made.pictures[0]).subarray(1, 4).toString(), "PNG");
  assert.equal(readFileSync(made.pdf).subarray(0, 4).toString(), "%PDF");
});

test("hear says in one sentence why a recording cannot be read", { skip }, () => {
  const note = join(dir, "note.wav"), written = join(dir, "written.wav");
  writeFileSync(note, phrase([60]));
  writeFileSync(written, "These are words in a file with the name of a sound.\n");
  const said = (args) => {
    const answer = run("hear", ...args, "--json");
    assert.equal(answer.status, 2, answer.stdout);
    return answer.stderr;
  };
  assert.equal(said([note, "--from", "10"]), "note.wav lasts 0.72 s, and the part asked for starts at 10 s\n");
  assert.equal(said([written]), "written.wav cannot be read as a sound\n");

  const { PATH: _, ...env } = process.env;
  const alone = spawnSync(process.execPath, [TOOL, "hear", note], { encoding: "utf8", env: { ...env, PATH: dir, MIADI_JAMAI_CORE_ROOT: "", MIADI_ETC: dir } });
  assert.equal(alone.status, 2, alone.stdout);
  assert.equal(alone.stderr, "ffmpeg is not installed on this host, and no recording is read without it\n");
});

test("render of a file with several tunes says which one it made", { skip }, () => {
  const file = join(dir, "book.abc"), tune = (number, title, music) => `X:${number}\nT:${title}\nM:4/4\nL:1/4\nQ:1/4=96\nK:C\n${music}\n\n`;
  writeFileSync(file, tune(1, "First", "CDEF|]") + tune(2, "Second", "CDEF|GABc|]") + tune(3, "Third", "c4|]"));
  const answer = run("render", file);
  assert.equal(answer.status, 0, answer.stderr);
  assert.match(answer.stdout, /Read from the rendered MIDI: 4 notes/, "what was made is the first tune");
  assert.match(answer.stdout, /The file holds 3 tunes, and this is only the first one, "First"\. To render another, put it alone in a file\./);
  assert.deepEqual(JSON.parse(run("render", file, "--json").stdout).tune, { number: 1, of: 3, title: "First" });

  const one = join(dir, "one.abc");
  writeFileSync(one, tune(1, "Alone", "CDEF|]"));
  assert.doesNotMatch(run("render", one).stdout, /The file holds/);
});

test("usage", () => {
  assert.equal(run("sing").status, 2);
  assert.equal(run("render", "x.abc", "--leave-empty", "high").status, 2);
  assert.equal(run("hear", "x.m4a", "--from", "4", "--to", "2").status, 2);
});
