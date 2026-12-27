#!/usr/bin/env node
// Makes the sound of the example, kitchen-on-sunday.wav, from the beats written in cue-sheet.json: one plucked note on each
// beat, a higher one on the first beat of a bar. Nobody played it. The file is the same each time, so its sha256 is the one
// in the sheet, and it is not kept in the repository.
//
//   node make-sound.mjs [folder]     beside this file when no folder is given
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url)), RATE = 16000;
const sheet = JSON.parse(readFileSync(join(here, "cue-sheet.json"), "utf8"));
const samples = new Int16Array(Math.round(sheet.recording.to_s * RATE));
for (const { beats_s } of sheet.onsets) for (const [i, at] of beats_s.entries()) {
  const start = Math.round(at * RATE), turn = (2 * Math.PI * (i ? 330 : 440)) / RATE;
  for (let n = 0; n < 0.5 * RATE && start + n < samples.length; n += 1) samples[start + n] += Math.round(9000 * Math.exp(-n / (0.09 * RATE)) * Math.sin(turn * n));
}
const head = Buffer.alloc(44), bytes = samples.length * 2;
head.write("RIFF", 0); head.writeUInt32LE(36 + bytes, 4); head.write("WAVEfmt ", 8); head.writeUInt32LE(16, 16);
head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22); head.writeUInt32LE(RATE, 24); head.writeUInt32LE(RATE * 2, 28);
head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34); head.write("data", 36); head.writeUInt32LE(bytes, 40);
const out = join(process.argv[2] ?? here, sheet.recording.file);
writeFileSync(out, Buffer.concat([head, Buffer.from(samples.buffer)]));
console.log(out);
