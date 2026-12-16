// Runs on synthetic sound only: a phrase made of tones with harmonics, never a person's recording.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const TOOL = fileURLToPath(new URL("music.mjs", import.meta.url));
const run = (...args) => spawnSync(process.execPath, [TOOL, ...args], { encoding: "utf8" });
const tools = ["ffmpeg", "fluidsynth", "abc2midi"].every((name) => spawnSync("sh", ["-c", `command -v ${name}`]).status === 0);
const ready = tools && ["ava8-measure", "songbird", "jeremyai"].every((name) => existsSync(join(process.env.MIADI_SRC || "/src/Miadi", "packages", name, "dist")));
const skip = ready ? false : "needs ffmpeg, fluidsynth, abc2midi and a built Miadi checkout (MIADI_SRC)";
const dir = mkdtempSync(join(tmpdir(), "orpheus-music-"));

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
  const data = Buffer.alloc(all.length * 2);
  all.forEach((value, i) => data.writeInt16LE(Math.round(value * 32767), i * 2));
  const head = Buffer.alloc(44);
  head.write("RIFF", 0); head.writeUInt32LE(36 + data.length, 4); head.write("WAVEfmt ", 8); head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22); head.writeUInt32LE(rate, 24); head.writeUInt32LE(rate * 2, 28);
  head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34); head.write("data", 36); head.writeUInt32LE(data.length, 40);
  return Buffer.concat([head, data]);
}

test("hear names the notes of a sung phrase, their range, and how far off they are", { skip }, () => {
  const file = join(dir, "phrase.wav");
  writeFileSync(file, phrase([57, 60, 64, 62, 60, 59, 57], 0.6, 20));
  const answer = run("hear", file, "--json");
  assert.equal(answer.status, 0, answer.stderr);
  const heard = JSON.parse(answer.stdout);
  assert.deepEqual(heard.notes.map((one) => one.note), ["A3", "C4", "E4", "D4", "C4", "B3", "A3"]);
  assert.deepEqual(heard.range.midi, [57, 64]);
  for (const one of heard.notes) assert.ok(Math.abs(one.cents - 20) <= 5, `${one.note} is ${one.cents} cents off`);
  assert.match(run("hear", file).stdout, /^7 notes in 5\.04 s, A3 to E4 \(MIDI 57-64\)/);
  const part = JSON.parse(run("hear", file, "--from", "0.68", "--to", "2.1", "--json").stdout);
  assert.deepEqual(part.notes.map((one) => one.note), ["C4", "E4"]);
  assert.ok(Math.abs(part.notes[0].start - 0.72) < 0.06, `counted from the start of the recording: ${part.notes[0].start}`);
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

test("a score the renderer refuses is not called a piece", { skip }, () => {
  const file = join(dir, "broken.abc");
  writeFileSync(file, "X:1\nK:C\n[CEG|\n");
  const answer = run("render", file);
  assert.equal(answer.status, 2, answer.stdout);
  assert.ok(answer.stderr.trim());
});

test("usage", () => {
  assert.equal(run("sing").status, 2);
  assert.equal(run("render", "x.abc", "--leave-empty", "high").status, 2);
  assert.equal(run("hear", "x.m4a", "--from", "4", "--to", "2").status, 2);
});
