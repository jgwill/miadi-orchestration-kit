#!/usr/bin/env node
// What Orpheus needs to hear a recording as music and to prove a render. recording.mjs beside this file reads the
// recording. The rest is in the packages of jgwill/Miadi: @miadi/orpheus-measure (the FFT, reading of a MIDI file),
// @miadi/songbird (the key of what was sung) and @miadi/jeremyai (score to MIDI to sound). They are imported from the host's Miadi checkout (MIADI_SRC),
// as jev-check reads its decider by path, so nothing is installed here and nothing is sent out. The chords are read by
// jamai-core, Jerry's tools, when this host has them: jamai.mjs is the door to them, and chords.mjs says what is in doubt.
//
//   music.mjs hear <audio> [--words <transcript.json>] [--from <seconds>] [--to <seconds>] [--json]
//   music.mjs beat <audio> [--words <transcript.json>] [--from <seconds>] [--to <seconds>] [--json]
//   music.mjs render <score.abc> [--leave-empty <low>-<high>] [--json]
//   music.mjs sheet <score.abc> [--json]
//
// `hear` reads the whole recording: its parts, and in each musical part the sounds, the notes, the beat, the bars and the chords.
// With --from or --to it reads that stretch as music, whatever it sounds like.
// `beat` asks jamai-core for each beat and each first beat of a bar (Beat This!), and writes them beside the recording, with
// the recording and a click on each beat. It can take minutes.
// `sheet` engraves the score as a picture and as pages to print, beside the score.
//
// Exit: 0 done; 1 it ran and the answer is no (nothing musical heard, or notes in the band that was to stay empty);
// `beat` answers no when no beat was found.
// 2 usage, a missing file, or a step that failed.
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { beatOf, clicksOf, mixed } from "./beats.mjs";
import { chordsOf, keyOfBoth } from "./chords.mjs";
import { openJamai } from "./jamai.mjs";
import { RATE, beatsOf, noteName, readRecording } from "./recording.mjs";

const round = (value) => Math.round(value * 100) / 100;

/** @miadi/orpheus-measure was published as @miadi/ava8-measure until 0.2.0: a checkout from before the rename holds the second folder. */
export const MEASURE = ["orpheus-measure", "ava8-measure"];

/** A built file of a package in the host's Miadi checkout. A package that changed its name is given by its names, the current one first. */
export async function miadi(names, path) {
  for (const root of [process.env.MIADI_SRC, "/src/Miadi"].filter(Boolean)) {
    for (const name of [names].flat()) {
      const file = join(root, "packages", name, "dist", path);
      if (existsSync(file)) return import(pathToFileURL(file).href);
    }
  }
  throw new Error(`packages/${[names].flat()[0]}/dist/${path} is not built in this host's Miadi checkout (MIADI_SRC)`);
}

/** The timed pieces of a transcript, or null when it holds none: Whisper's `words` or `segments`, each with start and end. */
function timed(path) {
  if (!existsSync(path)) return null;
  let told = null;
  try { told = JSON.parse(readFileSync(path, "utf8")); } catch { return null; }
  const pieces = [told?.words, told?.segments].find((list) => Array.isArray(list) && list.length) ?? [];
  const spoken = pieces.map(({ start, end }) => ({ start: Number(start), end: Number(end) })).filter((one) => one.end > one.start);
  return spoken.length ? spoken : null;
}

/**
 * The chords of every part that has notes, read by jamai-core on Orpheus's beat, or on its own when the part has no tempo.
 * Each part gets `chords` and the key both agree on, or `noChords`, one sentence. Returns who read them,
 * { chordsBy: { name, version, commit } }, or { noChords } when jamai-core cannot be started. It never throws.
 */
async function addChords(path, parts) {
  let jamai;
  try { jamai = await openJamai(); } catch (error) { return { noChords: String(error.message) }; }
  const work = mkdtempSync(join(tmpdir(), "orpheus-chords-"));
  try {
    for (const part of parts) {
      const beat = beatsOf(part), out = join(work, "chords.json"), beats = join(work, "beats.json");
      try {
        rmSync(out, { force: true });
        if (beat) writeFileSync(beats, JSON.stringify(beat));
        await jamai.call("jamai_chords_audio", { path, json_out: out, ...(beat ? { beats_path: beats } : { start: part.from, end: part.to }) });
        const read = JSON.parse(readFileSync(out, "utf8"));
        Object.assign(part, { chordBeat: { bpm: read.tempo_bpm, by: beat ? "Orpheus" : "jamai-core" }, chords: chordsOf(read, part.sounds), key: keyOfBoth(part.key, read) });
      } catch (error) { part.noChords = String(error.message); }
    }
  } finally { jamai.end(); rmSync(work, { recursive: true, force: true }); }
  return { chordsBy: whoRead(jamai) };
}
const whoRead = (jamai) => ({ name: "jamai-core", version: jamai.version, ...(jamai.commit ? { commit: jamai.commit } : {}) });

/** The recording cut into its parts, with the sounds of the musical ones: { seconds, parts }, as recording.mjs describes them. */
async function partsOf(path, { from = 0, to = null, words = join(dirname(path), "transcription.json") } = {}) {
  const { rfft, irfft } = await miadi(MEASURE, "fft.js");
  const samples = decoded(path, { from, to, rate: RATE, channels: 1 });
  if (!samples.length && from > 0) throw new Error(`${basename(path)} lasts ${round(decoded(path, { rate: RATE, channels: 1 }).length / RATE)} s, and the part asked for starts at ${from} s`);
  return readRecording(samples, RATE, { rfft, irfft }, { spoken: timed(words), asMusic: from > 0 || to !== null, offset: from });
}
/** The samples of a recording, or of a part of it. When it cannot be read, the reason is one sentence for a person, not the words of ffmpeg. */
function decoded(path, { from = 0, to = null, rate, channels }) {
  const { error, status, stdout: pcm, stderr } = spawnSync("ffmpeg", ["-v", "error", "-i", path, "-ss", String(from), ...(to === null ? [] : ["-to", String(to)]), "-ac", String(channels), "-ar", String(rate), "-f", "f32le", "-"], { maxBuffer: 2 ** 30 });
  if (error?.code === "ENOENT") throw new Error("ffmpeg is not installed on this host, and no recording is read without it");
  if (error?.code === "ENOBUFS") throw new Error(`${basename(path)} is too long to read at once: name a part of it with --from and --to`);
  if (status !== 0) throw new Error(`${basename(path)} cannot be read as a sound`);
  process.stderr.write(stderr); // it was read, with a remark
  return new Float32Array(pcm.buffer.slice(pcm.byteOffset, pcm.byteOffset + (pcm.byteLength & ~3)));
}

/**
 * A whole recording: { seconds, readIn, parts }, as recording.mjs describes them, each musical part with its range, its key
 * and its chords, and who read the chords. The transcript beside the recording is used when it has times.
 */
export async function hear(path, options) {
  const started = Date.now();
  const { keyFromNotes } = await miadi("songbird", "index.js");
  const heard = await partsOf(path, options);
  for (const part of heard.parts) {
    const notes = (part.sounds ?? []).filter((one) => one.note), pitches = notes.map((one) => one.midi);
    if (!notes.length) continue;
    const key = keyFromNotes(notes.map((one) => ({ midi: one.midi, duration: one.seconds })));
    part.range = { low: noteName(Math.min(...pitches)), high: noteName(Math.max(...pitches)), midi: [Math.min(...pitches), Math.max(...pitches)] };
    part.key = key ? { key: key.key, confidence: round(key.confidence) } : null;
  }
  const pitched = heard.parts.filter((part) => part.range), chords = pitched.length ? await addChords(resolve(path), pitched) : {};
  return { seconds: heard.seconds, readIn: round((Date.now() - started) / 1000), ...chords, parts: heard.parts };
}

const LISTENS = { rate: 44100, channels: 2 }, BEAT_SECONDS = 930; // Jerry's server gives the tool 900
/**
 * Each beat of the musical parts, read by Beat This! through jamai-core: { by, file, parts }. The tool reads a whole file, so
 * each part is cut out and read alone. A part gets what beatOf says and its `click`, { file, lead }, or `noBeat`, one
 * sentence. What was found is written beside the recording as <name>.beat.json, and heard in <name>.beat.m4a.
 */
export async function beat(path, options) {
  const parts = (await partsOf(path, options)).parts.filter((part) => part.sounds).map(({ kind, from, to }) => ({ kind, from, to }));
  if (!parts.length) return { parts };
  const jamai = await openJamai(), work = mkdtempSync(join(tmpdir(), "orpheus-beat-")), name = path.replace(/\.[^./]+$/, "");
  try {
    for (const [i, part] of parts.entries()) {
      const cut = join(work, "part.wav"), out = join(work, "beats.json"), file = `${name}.beat${i ? `-${i + 1}` : ""}.m4a`;
      try {
        rmSync(out, { force: true });
        step("ffmpeg", ["-v", "error", "-y", "-i", path, "-ss", String(part.from), "-to", String(part.to), "-c:a", "pcm_s16le", cut], work);
        await jamai.call("jamai_beats", { path: cut, json_out: out }, { seconds: BEAT_SECONDS });
        const found = beatOf(JSON.parse(readFileSync(out, "utf8")), part.from), over = clicksOf({ from: part.from, ...found });
        if (!over) throw new Error("no beat was found");
        const sound = mixed(decoded(path, { from: part.from, to: part.to, ...LISTENS }), LISTENS.rate, LISTENS.channels, over);
        execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "f32le", "-ar", String(LISTENS.rate), "-ac", String(LISTENS.channels), "-i", "-", "-c:a", "aac", "-b:a", "160k", file], { input: Buffer.from(sound.buffer) });
        Object.assign(part, found, { click: { file: basename(file), lead: over.lead } });
      } catch (error) { part.noBeat = String(error.message).replace(cut, basename(path)); }
    }
  } finally { jamai.end(); rmSync(work, { recursive: true, force: true }); }
  const read = { by: { ...whoRead(jamai), model: "Beat This!" }, parts };
  if (!parts.some((part) => part.beats)) return read;
  writeFileSync(`${name}.beat.json`, `${JSON.stringify(read, null, 2)}\n`);
  return { file: `${name}.beat.json`, ...read };
}

const PULLS = { 1: "a semitone", 2: "a tone", 6: "a tritone", 10: "a minor seventh", 11: "a major seventh" };

/**
 * Where two voices sound together and pull against each other: a semitone, a tone, a tritone or a seventh apart, octaves
 * put aside. A voice is a channel of a track, without the drums. Notes that meet for less than a 32nd are left out.
 */
export function pulls({ notes, division, timeSignatures = [] }, pitchName = noteName) {
  const voice = (note) => `${note.track}/${note.channel}`, pitched = notes.filter((note) => note.channel !== 9).sort((a, b) => a.startTick - b.startTick);
  const called = (note) => `voice ${note.channel + 1}`;
  const { numerator: over = 4, denominator: under = 4 } = timeSignatures[0] ?? {}, beat = (division * 4) / under;
  const met = new Map();
  let together = 0;
  pitched.forEach((one, i) => {
    for (let j = i + 1; j < pitched.length && pitched[j].startTick < one.endTick; j += 1) {
      const other = pitched[j], ticks = Math.min(one.endTick, other.endTick) - other.startTick;
      if (voice(one) === voice(other) || ticks < division / 8) continue;
      together += 1;
      const [high, low] = one.pitch >= other.pitch ? [one, other] : [other, one], semitones = high.pitch - low.pitch;
      if (!PULLS[semitones % 12]) continue;
      const key = `${voice(high)} ${high.pitch} ${voice(low)} ${low.pitch}`;
      if (!met.has(key)) met.set(key, { high: `${pitchName(high.pitch)} (${called(high)})`, low: `${pitchName(low.pitch)} (${called(low)})`, semitones, apart: PULLS[semitones % 12], beats: 0, at: [] });
      const pair = met.get(key), beats = other.startTick / beat;
      pair.beats = round(Math.max(pair.beats, ticks / beat));
      pair.at.push(`${Math.floor(beats / over) + 1}.${round((beats % over) + 1)}`);
    }
  });
  return { together, pulling: [...met.values()] };
}

/** Which tune abc2midi makes of a file that holds several: the first one. Null when there is no choice to speak of. */
function tuneOf(abc) {
  const [, first = "", ...others] = abc.split(/^X:/m);
  return others.length ? { number: 1, of: others.length + 1, title: /^T:(.*)$/m.exec(first)?.[1].trim() ?? "" } : null;
}

/** Score to MIDI to MP3, then the rendered MIDI read back. A step that fails throws with the tool's own words. */
export async function render(score, { leaveEmpty = null } = {}) {
  const { abcToMidiFile, encodeAudio, findSoundfont, midiToAudio } = await miadi("jeremyai", "index.js");
  const { bandOccupancy, pitchName, read } = await miadi(MEASURE, "midi.js");
  const out = score.replace(/\.abc$/i, "");
  const logDir = mkdtempSync(join(tmpdir(), "orpheus-render-"));
  const made = await abcToMidiFile({ abcPath: score, midiPath: `${out}.mid`, logDir });
  const wavPath = join(logDir, "render.wav");
  const sound = await midiToAudio({ midiPath: made.path, wavPath, soundfontPath: findSoundfont(), logDir });
  const mp3 = await encodeAudio({ wavPath, outPath: `${out}.mp3`, codec: "libmp3lame", logDir });
  rmSync(logDir, { recursive: true, force: true });
  const midi = read(readFileSync(made.path), made.path);
  const pitched = midi.notes.filter((note) => note.channel !== 9);
  const pitches = pitched.map((note) => note.pitch), tune = tuneOf(readFileSync(score, "utf8"));
  return {
    ...(tune ? { tune } : {}), midi: made.path, audio: mp3.path, soundfont: basename(sound.soundfont), warnings: made.warnings,
    notes: midi.notes.length, drums: midi.notes.length - pitched.length,
    range: pitches.length ? { low: pitchName(Math.min(...pitches)), high: pitchName(Math.max(...pitches)) } : null,
    voices: pulls(midi, pitchName),
    tempos: midi.tempos.map((tempo) => ({ tick: tempo.tick, bpm: round(tempo.bpm) })),
    ...(leaveEmpty ? { leftEmpty: { band: leaveEmpty.map(pitchName), notesInside: bandOccupancy(pitched, ...leaveEmpty).count } } : {}),
  };
}

/** One step of the engraving. Its own words come back, and are the error when it fails. */
function step(command, args, cwd) {
  const ran = spawnSync(command, args, { cwd, encoding: "utf8" });
  if (ran.error?.code === "ENOENT") throw new Error(`${command} is not installed on this host`);
  const words = `${ran.stdout ?? ""}${ran.stderr ?? ""}`.trim();
  if (ran.status !== 0) {
    const errors = [...new Set(words.split("\n").filter((line) => /error/i.test(line)))].join("\n");
    throw new Error(`${command}: ${errors || words || `exit ${ran.status}`}`);
  }
  return words;
}

/** The score engraved for a person to read: one picture for each page, and one PDF of them all. Nothing is written when a step fails. */
export function sheet(score, { width = 1600 } = {}) {
  const out = score.replace(/\.abc$/i, "");
  const work = mkdtempSync(join(tmpdir(), "orpheus-sheet-"));
  try {
    const words = step("abcm2ps", [score, "-k", "4096", "-g", "-O", "page.svg"], work);
    const pages = readdirSync(work).filter((name) => /^page\d+\.svg$/.test(name)).sort();
    if (!pages.length) throw new Error("abcm2ps wrote no page: the score holds no tune");
    // abcm2ps puts the name of the file in <title> as it finds it: an accent is cut in two and "&" stands alone, and neither is XML.
    pages.forEach((name) => writeFileSync(join(work, name), readFileSync(join(work, name), "latin1").replace(/<title>[^]*?<\/title>/, ""), "latin1"));
    pages.forEach((name) => step("rsvg-convert", ["-b", "white", "-w", String(width), name, "-o", name.replace("svg", "png")], work));
    step("abcm2ps", [score, "-k", "4096", "-O", "sheet.ps"], work);
    step("ps2pdf", ["sheet.ps", "sheet.pdf"], work);
    const pictures = pages.map((name, i) => ({ from: name.replace("svg", "png"), to: `${out}${i ? `-${i + 1}` : ""}.png` }));
    pictures.forEach(({ from, to }) => copyFileSync(join(work, from), to));
    copyFileSync(join(work, "sheet.pdf"), `${out}.pdf`);
    return { pictures: pictures.map(({ to }) => to), pdf: `${out}.pdf`, warnings: words.split("\n").filter((line) => /warning/i.test(line)) };
  } finally { rmSync(work, { recursive: true, force: true }); }
}

const USAGE = "usage: music.mjs hear|beat <audio> [--words <transcript.json>] [--from <seconds>] [--to <seconds>] [--json] | render <score.abc> [--leave-empty <low>-<high> (MIDI numbers)] [--json] | sheet <score.abc> [--json]";

/** The key in words. With two readings, it is named only when they agree. */
function saidKey(key) {
  if (!key) return "not enough notes to say";
  const one = ({ key: name, confidence, between }) => (name ? `${name}${confidence === undefined ? "" : ` (confidence ${confidence})`}` : between?.length ? `hesitates between ${between.join(" and ")}` : "gives none");
  if (!key.readings) return one(key);
  return key.key ? `${one(key)}, and jamai-core says the same` : `not named, the two readings differ: ${key.readings.map((read) => `${read.by} ${read.key ? "says " : ""}${one(read)}`).join(", ")}`;
}

/** The chords of a part as lines. A "?" is on what is in doubt, and the reason is at the end. */
function saidChords(chords, beat, by) {
  const marked = (value, doubt) => `${value}${doubt ? "?" : ""}`;
  return [
    `  Chords, read by ${by.name} ${by.version}${by.commit ? ` (${by.commit})` : ""} on ${beat.by === "Orpheus" ? "Orpheus's" : "its own"} beat${beat.bpm ? ` of ${round(beat.bpm)}` : ""}:`,
    "   start  length  root  third",
    ...chords.map(({ at, seconds, chord, root, third, perhaps, unsure = {} }) => {
      const kind = /(7|dim)$/.exec(chord)?.[1], notes = [kind, perhaps && `perhaps ${perhaps}`].filter(Boolean).join(", "), doubts = Object.entries(unsure).map(([what, why]) => `${what}: ${why}`).join(", ");
      return `${at.toFixed(2).padStart(8)}  ${seconds.toFixed(2).padStart(6)}  ${marked(root, unsure.root).padEnd(4)}  ${marked(third ?? "none", unsure.third).padEnd(6)}${notes ? `  ${notes}` : ""}${doubts ? `  ? ${doubts}` : ""}`.trimEnd();
    }),
  ];
}

/** The reading as text: a line for each part, then its tempos, its range, its key, its chords and its sounds. */
function told({ seconds, readIn, chordsBy, noChords: none, parts }) {
  const lines = [`${seconds} s, read in ${readIn} s. Times are in seconds from the start of the recording. "?" marks a doubt.`];
  if (none) lines.push(`No chords: ${none}.`);
  for (const { kind, from, to, unsure, tempo, sounds, range, key, chords, chordBeat, noChords } of parts) {
    lines.push("", `${from} to ${to}  ${kind}${unsure ? `  ? ${unsure}` : ""}`);
    if (!sounds) continue;
    // the same beat counted twice as fast has the same places, so it gets no column
    const readings = tempo?.readings ?? [], columns = readings.filter((one) => !one.counted);
    lines.push(tempo ? `  Tempo, ${tempo.said}:` : "  Too few attacks for a tempo.");
    for (const one of readings) lines.push(`    ${one.bpm}  ${Math.round(one.sure * 100)}%  ${one.barsOfFour} bars of four (${one.beats} beats)${one.counted ? `, the same beat counted ${one.counted}` : `, attacks ${one.offBeatMs} ms from a sixteenth (${one.chanceMs} is chance${one.offBeatMs > 0.6 * one.chanceMs ? ", so its sixteenths are a guess" : ""})`}`);
    if (range) lines.push(`  ${range.low} to ${range.high} (MIDI ${range.midi.join("-")}). Key: ${saidKey(key)}.`);
    if (chords) lines.push(...saidChords(chords, chordBeat, chordsBy));
    if (noChords) lines.push(`  No chords: ${noChords}.`);
    lines.push(`   start  length  sound         ${columns.length ? `sixteenth at ${columns.map((one) => one.bpm).join(" / ")}` : ""}`.trimEnd());
    sounds.forEach((one, i) => lines.push(`${one.at.toFixed(2).padStart(8)}  ${one.seconds.toFixed(2).padStart(6)}  ${(one.note ? `${one.note.padEnd(4)}${one.cents >= 0 ? "+" : ""}${one.cents}` : `(${one.hit})`).padEnd(14)}${columns.map((column) => String(column.sixteenths[i]).padStart(3)).join(" / ")}${one.from ? `  slides from ${one.from}` : ""}${one.unsure ? `  ? ${one.unsure}` : ""}`.trimEnd()));
  }
  return lines.join("\n");
}

/** The beat as text: a line for each part, its doubts, and where a person hears it. */
function toldBeat({ by, file, parts }, folder) {
  if (!parts.length) return "No music was heard in it.";
  const lines = [`${file ? `Read by ${by.name} ${by.version}${by.commit ? ` (${by.commit})` : ""}, with ${by.model} ` : ""}Times are in seconds from the start of the recording.`];
  for (const { kind, from, to, noBeat, bpm, between, bars, beatsPerBar, beats, downbeats, unsure = [], click } of parts) {
    lines.push("", `${from} to ${to}  ${kind}`);
    if (noBeat) { lines.push(`  No beat: ${noBeat}.`); continue; }
    lines.push(`  ${bpm} beats a minute${between && between[0] !== between[1] ? `, between ${between[0]} and ${between[1]} from one bar to another` : ""}. ${beats.length} beats, ${bars} bars${beatsPerBar ? ` of ${beatsPerBar}` : ""}${downbeats.length ? `, the first one at ${downbeats[0].toFixed(2)}` : ""}.`);
    for (const doubt of unsure) lines.push(`  ? ${doubt}`);
    lines.push(`  To hear it: ${join(folder, click.file)}, with ${click.lead.toFixed(2)} s of clicks before the recording.`);
  }
  if (file) lines.push("", file);
  return lines.join("\n");
}

async function main(argv) {
  const words = [...argv];
  const option = (name) => { const at = words.indexOf(name); return at < 0 ? null : words.splice(at, 2)[1] ?? ""; };
  const [empty, start, end, transcript] = ["--leave-empty", "--from", "--to", "--words"].map(option);
  const json = words.includes("--json");
  const [command, file] = words.filter((word) => word !== "--json");
  const band = empty === null ? null : /^(\d{1,3})-(\d{1,3})$/.exec(empty)?.slice(1).map(Number) ?? [];
  const part = { from: start === null ? 0 : Number(start || NaN), to: end === null ? null : Number(end || NaN) };
  const badPart = !(part.from >= 0) || (part.to !== null && !(part.to > part.from));
  if (!["hear", "beat", "render", "sheet"].includes(command) || !file || badPart || (band && (band.length !== 2 || band[0] > band[1] || band[1] > 127))) { console.error(USAGE); return 2; }
  const path = resolve(file);
  if (!existsSync(path)) { console.error(`no such file: ${path}`); return 2; }
  if (command === "hear" || command === "beat") {
    if (transcript !== null && !timed(resolve(transcript))) { console.error(`no timed words or segments in ${resolve(transcript)}`); return 2; }
    const options = { ...part, ...(transcript === null ? {} : { words: resolve(transcript) }) };
    if (command === "beat") {
      const found = await beat(path, options);
      console.log(json ? JSON.stringify(found, null, 2) : toldBeat(found, dirname(path)));
      return found.parts.some((one) => one.beats) ? 0 : 1;
    }
    const heard = await hear(path, options);
    console.log(json ? JSON.stringify(heard, null, 2) : told(heard));
    return heard.parts.some((one) => one.sounds) ? 0 : 1;
  }
  if (command === "sheet") {
    const engraved = sheet(path);
    console.log(json ? JSON.stringify(engraved, null, 2) : [...engraved.pictures, engraved.pdf, ...engraved.warnings].join("\n"));
    return 0;
  }
  const made = await render(path, { leaveEmpty: band });
  const inside = made.leftEmpty?.notesInside ?? 0;
  if (json) console.log(JSON.stringify(made, null, 2));
  else {
    console.log(`${made.midi}\n${made.audio}`);
    if (made.tune) console.log(`The file holds ${made.tune.of} tunes, and this is only the first one${made.tune.title ? `, "${made.tune.title}"` : ""}. To render another, put it alone in a file.`);
    console.log(`Read from the rendered MIDI: ${made.notes} notes (${made.drums} of drums)${made.range ? `, ${made.range.low} to ${made.range.high}` : ""}. Tempo: ${made.tempos.map((tempo) => `${tempo.bpm} at tick ${tempo.tick}`).join(", ") || "none written"}.`);
    if (made.voices.together) console.log(made.voices.pulling.length ? `Notes of two voices that pull against each other (bar.beat):` : "No notes of two voices pull against each other.");
    for (const one of made.voices.pulling) console.log(`  ${one.high} over ${one.low}: ${one.apart}, ${one.semitones} semitones, up to ${one.beats} beats together, ${one.at.length} times: ${one.at.slice(0, 8).join(", ")}${one.at.length > 8 ? ", ..." : ""}`);
    if (made.leftEmpty) console.log(`${made.leftEmpty.band.join(" to ")} was to stay empty: ${inside ? `${inside} notes are in it` : "it is"}.`);
    for (const warning of made.warnings) console.log(`abc2midi: ${warning}`);
  }
  return inside ? 1 : 0;
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  main(process.argv.slice(2)).then((code) => { process.exitCode = code; }, (error) => { console.error(String(error?.message ?? error)); process.exitCode = 2; });
}
