#!/usr/bin/env node
// What Orpheus needs to hear a recording as music and to prove a render, over the packages of jgwill/Miadi:
// @miadi/ava8-measure (pitch and notes of a voice, reading of a MIDI file), @miadi/songbird (key and intonation of a
// take) and @miadi/jeremyai (score to MIDI to sound). They are imported from the host's Miadi checkout (MIADI_SRC),
// as jev-check reads its decider by path, so nothing is installed here and nothing is sent out.
//
//   music.mjs hear <audio> [--from <seconds>] [--to <seconds>] [--json]
//   music.mjs render <score.abc> [--leave-empty <low>-<high>] [--json]
//
// Exit: 0 done; 1 it ran and the answer is no (no note heard, or notes in the band that was to stay empty);
// 2 usage, a missing file, or a step that failed.
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const RATE = 44100;
const round = (value) => Math.round(value * 100) / 100;

async function miadi(path) {
  for (const root of [process.env.MIADI_SRC, "/src/Miadi"].filter(Boolean)) {
    const file = join(root, "packages", path);
    if (existsSync(file)) return import(pathToFileURL(file).href);
  }
  throw new Error(`packages/${path} is not built in this host's Miadi checkout (MIADI_SRC)`);
}

/** The notes of one voice, its range and its key: { seconds, notes: [{ note, start, duration, cents }], range, key }. */
export async function hear(path, { from = 0, to = null } = {}) {
  const { pitchFrames, segmentNotes } = await miadi("ava8-measure/dist/voice.js");
  const { pitchName } = await miadi("ava8-measure/dist/midi.js");
  const { centsOffPitch, keyFromNotes } = await miadi("songbird/dist/index.js");
  const pcm = execFileSync("ffmpeg", ["-v", "error", "-i", path, "-ss", String(from), ...(to === null ? [] : ["-to", String(to)]), "-ac", "1", "-ar", String(RATE), "-f", "f32le", "-"], { maxBuffer: 2 ** 30 });
  const samples = new Float32Array(pcm.buffer.slice(pcm.byteOffset, pcm.byteOffset + (pcm.byteLength & ~3)));
  const sung = segmentNotes(pitchFrames(samples, RATE));
  const pitches = sung.map((note) => note.midi);
  const key = keyFromNotes(sung);
  return {
    seconds: round(samples.length / RATE),
    notes: sung.map((note) => ({ note: pitchName(note.midi), midi: note.midi, start: round(from + note.start), duration: round(note.duration), cents: Math.round(centsOffPitch(note)) })),
    range: pitches.length ? { low: pitchName(Math.min(...pitches)), high: pitchName(Math.max(...pitches)), midi: [Math.min(...pitches), Math.max(...pitches)] } : null,
    key: key ? { key: key.key, confidence: round(key.confidence) } : null,
  };
}

/** Score to MIDI to MP3, then the rendered MIDI read back. A step that fails throws with the tool's own words. */
export async function render(score, { leaveEmpty = null } = {}) {
  const { abcToMidiFile, encodeAudio, findSoundfont, midiToAudio } = await miadi("jeremyai/dist/index.js");
  const { bandOccupancy, pitchName, read } = await miadi("ava8-measure/dist/midi.js");
  const out = score.replace(/\.abc$/i, "");
  const logDir = mkdtempSync(join(tmpdir(), "orpheus-render-"));
  const made = await abcToMidiFile({ abcPath: score, midiPath: `${out}.mid`, logDir });
  const wavPath = join(logDir, "render.wav");
  const sound = await midiToAudio({ midiPath: made.path, wavPath, soundfontPath: findSoundfont(), logDir });
  const mp3 = await encodeAudio({ wavPath, outPath: `${out}.mp3`, codec: "libmp3lame", logDir });
  rmSync(logDir, { recursive: true, force: true });
  const midi = read(readFileSync(made.path), made.path);
  const pitched = midi.notes.filter((note) => note.channel !== 9);
  const pitches = pitched.map((note) => note.pitch);
  return {
    midi: made.path, audio: mp3.path, soundfont: basename(sound.soundfont), warnings: made.warnings,
    notes: midi.notes.length, drums: midi.notes.length - pitched.length,
    range: pitches.length ? { low: pitchName(Math.min(...pitches)), high: pitchName(Math.max(...pitches)) } : null,
    tempos: midi.tempos.map((tempo) => ({ tick: tempo.tick, bpm: round(tempo.bpm) })),
    ...(leaveEmpty ? { leftEmpty: { band: leaveEmpty.map(pitchName), notesInside: bandOccupancy(pitched, ...leaveEmpty).count } } : {}),
  };
}

const USAGE = "usage: music.mjs hear <audio> [--from <seconds>] [--to <seconds>] [--json] | render <score.abc> [--leave-empty <low>-<high> (MIDI numbers)] [--json]";

async function main(argv) {
  const words = [...argv];
  const option = (name) => { const at = words.indexOf(name); return at < 0 ? null : words.splice(at, 2)[1] ?? ""; };
  const [empty, start, end] = ["--leave-empty", "--from", "--to"].map(option);
  const json = words.includes("--json");
  const [command, file] = words.filter((word) => word !== "--json");
  const band = empty === null ? null : /^(\d{1,3})-(\d{1,3})$/.exec(empty)?.slice(1).map(Number) ?? [];
  const part = { from: start === null ? 0 : Number(start || NaN), to: end === null ? null : Number(end || NaN) };
  const badPart = !(part.from >= 0) || (part.to !== null && !(part.to > part.from));
  if (!["hear", "render"].includes(command) || !file || badPart || (band && (band.length !== 2 || band[0] > band[1] || band[1] > 127))) { console.error(USAGE); return 2; }
  const path = resolve(file);
  if (!existsSync(path)) { console.error(`no such file: ${path}`); return 2; }
  if (command === "hear") {
    const heard = await hear(path, part);
    if (json) console.log(JSON.stringify(heard, null, 2));
    else {
      console.log(`${heard.notes.length} notes in ${heard.seconds} s${heard.range ? `, ${heard.range.low} to ${heard.range.high} (MIDI ${heard.range.midi.join("-")})` : ""}. Key: ${heard.key ? `${heard.key.key} (confidence ${heard.key.confidence})` : "not enough notes to say"}.`);
      for (const one of heard.notes) console.log(`${String(one.start).padStart(7)} s  ${one.note.padEnd(4)} ${one.duration} s  ${one.cents >= 0 ? "+" : ""}${one.cents} cents`);
    }
    return heard.notes.length ? 0 : 1;
  }
  const made = await render(path, { leaveEmpty: band });
  const inside = made.leftEmpty?.notesInside ?? 0;
  if (json) console.log(JSON.stringify(made, null, 2));
  else {
    console.log(`${made.midi}\n${made.audio}`);
    console.log(`Read from the rendered MIDI: ${made.notes} notes (${made.drums} of drums)${made.range ? `, ${made.range.low} to ${made.range.high}` : ""}. Tempo: ${made.tempos.map((tempo) => `${tempo.bpm} at tick ${tempo.tick}`).join(", ") || "none written"}.`);
    if (made.leftEmpty) console.log(`${made.leftEmpty.band.join(" to ")} was to stay empty: ${inside ? `${inside} notes are in it` : "it is"}.`);
    for (const warning of made.warnings) console.log(`abc2midi: ${warning}`);
  }
  return inside ? 1 : 0;
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  main(process.argv.slice(2)).then((code) => { process.exitCode = code; }, (error) => { console.error(String(error?.message ?? error)); process.exitCode = 2; });
}
