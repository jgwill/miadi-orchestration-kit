#!/usr/bin/env node
// What Orpheus needs to hear a recording as music and to prove a render. recording.mjs beside this file reads the
// recording. The rest is in the packages of jgwill/Miadi: @miadi/orpheus-measure (the FFT, reading of a MIDI file),
// @miadi/songbird (the key of what was sung) and @miadi/jeremyai (score to MIDI to sound). They are imported from the host's Miadi checkout (MIADI_SRC),
// as jev-check reads its decider by path, so nothing is installed here and nothing is sent out. The chords are read by
// jamai-core, Jerry's tools, when this host has them: jamai.mjs is the door to them, and chords.mjs says what is in doubt.
//
//   music.mjs hear <audio> [--words <transcript.json>] [--from <seconds>] [--to <seconds>] [--json]
//   music.mjs beat <audio> [--words <transcript.json>] [--from <seconds>] [--to <seconds>] [--json]
//   music.mjs beat <audio> --other [--part <n>] [--json]
//   music.mjs beat <audio> --touch twice|half|one|other [--at <seconds>[,<seconds>]] [--part <n>] [--by <name>] [--json]
//   music.mjs beat --check
//   music.mjs render <score.abc> [--leave-empty <low>-<high>] [--json]
//   music.mjs sheet <score.abc> [--json]
//   music.mjs notes <file.mid> [--json]
//   music.mjs card <folder> [--new --title <title> [--key <key>] [--bpm <number>] | --add <file> --label <label>] [--json]
//   music.mjs stems <arrangement.json> [--out <folder>] [--json]
//
// `hear` reads the whole recording: its parts, and in each musical part the sounds, the notes, the beat, the bars and the chords.
// With --from or --to it reads that stretch as music, whatever it sounds like.
// `beat` gives Orpheus's own beat in seconds, with the recording and a click on each beat, and keeps both beside the
// recording. What is kept there already is given back as it stands, a person's correction too.
//   --other asks Beat This! (jamai-core) for another one, in the parts where Orpheus is unsure, or in the part named. It takes
//   minutes, and one runs at a time on this host.
//   --touch is what a person says of the beat they hear: twice or half as fast, "this is one" (--at the time in the recording,
//   or the times of two "ones" in a row), or something else. It makes new clicks from the beats that are kept.
//   --check says whether this host can ask Beat This!.
// `sheet` engraves the score as a picture and as pages to print, beside the score.
// The last three ask JamAI's tools, and stop with one sentence on a host without them:
// `notes` gives every note of a MIDI file that came from elsewhere. Orpheus's own reader counts them, and gives those that
// JamAI's list leaves out when it is cut.
// `card` checks the composition.json of a composition's folder and writes nothing. --new begins one where there is none, and --add
// puts one more file of the folder in it. Neither takes the place of what is there.
// `stems` makes an electro-house rhythm with one sound file for each of its seven instruments, in made/<name>/ of the folder it
// is run from, or in the folder --out names. That folder must not exist yet.
//
// Exit: 0 done; 1 it ran and the answer is no (nothing musical heard, or notes in the band that was to stay empty);
// `beat` answers no when no beat was found, and `--check` when Beat This! is not there, `notes` when the file holds none, and
// `card` when the card has an error and nothing was written. Ended with a signal, it ends all it started.
// 2 usage, a missing file, or a step that failed.
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { beatRuns, beatWords, isClick, keptBeat, whileLooking, writeWhole } from "../scripts/beat-beside.mjs";
import { alone } from "./alone.mjs";
import { TOUCHES, arrived, askable, asksForOther, beatOf, clicksOf, gaveNothing, keptOf, mixed, ownBeat, standing, touched } from "./beats.mjs";
import { chordsOf, keyOfBoth } from "./chords.mjs";
import { openJamai } from "./jamai.mjs";
import { RATE, beatsOf, noteName, readRecording } from "./recording.mjs";
import { findingsOf, lengthOf, listed, quoted, saidByCard, secondsOfWav, together, toldCard, toldNotes, toldStems, whyNot, willMake } from "./studio.mjs";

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
 * { chordsBy: { name, version, commit } }, or { noChords } when jamai-core cannot be started. It throws only when it is ended.
 */
async function addChords(path, parts, signal) {
  let jamai;
  try { jamai = await openJamai({ signal }); } catch (error) { return { noChords: String(error.message) }; }
  const work = mkdtempSync(join(tmpdir(), "orpheus-chords-"));
  try {
    for (const part of parts) {
      signal?.throwIfAborted();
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

/** A signal is heard between two steps, and measuring is one long step. */
const breathe = async (signal) => { await new Promise(setImmediate); signal?.throwIfAborted(); };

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
  await breathe(options?.signal);
  for (const part of heard.parts) {
    const notes = (part.sounds ?? []).filter((one) => one.note), pitches = notes.map((one) => one.midi);
    if (!notes.length) continue;
    const key = keyFromNotes(notes.map((one) => ({ midi: one.midi, duration: one.seconds })));
    part.range = { low: noteName(Math.min(...pitches)), high: noteName(Math.max(...pitches)), midi: [Math.min(...pitches), Math.max(...pitches)] };
    part.key = key ? { key: key.key, confidence: round(key.confidence) } : null;
  }
  const pitched = heard.parts.filter((part) => part.range), chords = pitched.length ? await addChords(resolve(path), pitched, options?.signal) : {};
  await breathe(options?.signal);
  return { seconds: heard.seconds, readIn: round((Date.now() - started) / 1000), ...chords, parts: heard.parts };
}

/** One channel, as a phone records. Two take twice as long to write, and a person waits for each touch. */
const LISTENS = { rate: 44100, channels: 1 }, BEAT_SECONDS = 930; // Jerry's server gives the tool 900
/** The name that whoever runs Beat This! holds on this host, in any account. The tests have their own. */
const BEAT_THIS = process.env.MIADI_BEAT_THIS_LOCK || "miadi-beat-this";
const beside = (path) => ({ folder: dirname(path), name: basename(path).replace(/\.[^./]+$/, "") });

/** The recording of a part with the clicks of what plays, written beside it once: { file, lead }. Other beats have another name. */
function clicked(path, part) {
  const over = clicksOf({ from: part.from, ...part }), { folder, name } = beside(path);
  if (!over) return null;
  const file = `${name}.beat-${createHash("sha256").update(JSON.stringify([part.from, part.to, over])).digest("hex").slice(0, 8)}.m4a`, to = join(folder, file);
  if (!existsSync(to)) {
    const made = `${to}.${process.pid}.m4a`, sound = mixed(decoded(path, { from: part.from, to: part.to, ...LISTENS }), LISTENS.rate, LISTENS.channels, over);
    try {
      execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "f32le", "-ar", String(LISTENS.rate), "-ac", String(LISTENS.channels), "-i", "-", "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", made], { input: Buffer.from(sound.buffer) });
      renameSync(made, to);
    } finally { rmSync(made, { force: true }); }
  }
  return { file, lead: over.lead };
}

/**
 * Change what is kept beside a recording, one process at a time: `change(parts)` gives the parts as standing() writes them,
 * from those that are there or null. The clicks of each part are made when they are not there yet. Those that played before
 * this change stay, because somebody may be listening to them, and older ones go.
 */
async function changing(path, change, signal) {
  const { folder, name } = beside(path), lock = `miadi-beat:${createHash("sha256").update(join(realpathSync(folder), name)).digest("hex").slice(0, 32)}`;
  return alone(lock, async () => {
    const before = keptBeat(folder, name)?.parts ?? null, parts = await change(before);
    if (parts === before) return before;
    await breathe(signal);
    const now = parts.map(({ click, ...part }) => { const made = part.noBeat ? null : clicked(path, part); return made ? { ...part, click: made } : part; });
    if (now.length) writeWhole(join(folder, `${name}.beat.json`), `{"parts":[\n${now.map((part) => JSON.stringify(part)).join(",\n")}\n]}\n`);
    const heard = new Set([...(before ?? []), ...now].map((part) => part.click?.file));
    for (const file of readdirSync(folder)) if (isClick(file, name) && !heard.has(file)) rmSync(join(folder, file), { force: true });
    return now;
  }, { signal, every: 50 });
}
const answered = (path, parts) => ({ ...(parts.length ? { file: join(beside(path).folder, `${beside(path).name}.beat.json`) } : {}), parts });
const partAt = (parts, n) => { if (!parts?.[n]) throw new Error(parts?.length ? `there is no part ${n}: this recording has ${parts.length}, counted from 0` : "no beat was looked for in this recording yet"); return parts[n]; };

/**
 * Orpheus's own beat of each musical part, with its clicks: { file, parts }, each part as standing() describes it with its
 * `click`, { file, lead }. What is beside the recording is given back as it stands. With `from` or `to`, that stretch is read
 * again and takes the place of the parts it touches, but never of one that a person corrected.
 */
export async function beat(path, options = {}) {
  const { from = 0, to = null, signal } = options, stretch = from > 0 || to !== null, { folder, name } = beside(path), kept = keptBeat(folder, name);
  if (kept && !stretch) return answered(path, kept.parts);
  return whileLooking({ folder, name, state: "finding" }, async () => answered(path, await changing(path, async (before) => {
    if (before && !stretch) return before; // another process found it meanwhile
    const heard = (await partsOf(path, options)).parts.filter((part) => part.sounds);
    await breathe(signal);
    const found = heard.map((part) => standing(part, keptOf(part.sounds.map((sound) => sound.at), ownBeat(beatsOf(part), part.tempo?.said))));
    const under = (before ?? []).filter((part) => found.some((one) => one.from < part.to && part.from < one.to)), theirs = under.find((part) => part.kept.settled);
    if (theirs) throw new Error(`${theirs.corrected.by || "a person"} settled the beat from ${theirs.from} to ${theirs.to} s, and no reading takes its place`);
    return [...(before ?? []).filter((part) => !under.includes(part)), ...found].sort((a, b) => a.from - b.from);
  }, signal)));
}

/** One touch of a person on a part, as touched() describes it. */
export async function touch(path, did, { part = 0, at = [], by = "", signal } = {}) {
  return answered(path, await changing(path, (before) => {
    const one = partAt(before, part);
    if (at.some((time) => !(time >= one.from - 1 && time <= one.to + 1))) throw new Error(`that place is not in the part from ${one.from} to ${one.to} s`);
    return before.map((other) => (other === one ? standing(one, touched(one.kept, did, { at, by })) : other));
  }, signal));
}

/**
 * Beat This!, for the parts where Orpheus is unsure or a person refused its beat, or for the part named. The tool reads a whole
 * file, so each part is cut out and read alone. One runs at a time on this host: `says("waiting")`, then `says("looking")`.
 * What a person settles meanwhile stays.
 */
export async function otherBeat(path, { part = null, signal, says = () => {}, ...options } = {}) {
  const { parts } = await beat(path, { ...options, signal }), { folder, name } = beside(path), busy = new Set(beatRuns(folder, name).flatMap((run) => run.parts ?? []));
  const wanted = (part === null ? parts.filter((one) => asksForOther(askable(one.kept))) : [partAt(parts, part)].filter((one) => !one.kept.readings.beatThis)).filter((one) => !busy.has(one.from));
  if (!wanted.length) return answered(path, parts);
  const put = (from, change) => changing(path, (before) => (before ?? []).map((one) => (one.from === from ? standing(one, change(one.kept)) : one)), signal);
  await whileLooking({ folder, name, state: "waiting", parts: wanted.map((one) => one.from) }, (say) => alone(BEAT_THIS, async () => {
    say("looking"); says("looking");
    const work = mkdtempSync(join(tmpdir(), "orpheus-beat-")), cut = join(work, "part.wav"), out = join(work, "beats.json");
    let jamai = null;
    try {
      for (const { from, to } of wanted) {
        await breathe(signal);
        let change;
        try {
          jamai ??= await openJamai({ signal });
          rmSync(out, { force: true });
          step("ffmpeg", ["-v", "error", "-y", "-i", path, "-ss", String(from), "-to", String(to), "-c:a", "pcm_s16le", cut], work);
          await jamai.call("jamai_beats", { path: cut, json_out: out }, { seconds: BEAT_SECONDS });
          const found = beatOf(JSON.parse(readFileSync(out, "utf8")), from);
          change = found.beats.length < 2 ? (kept) => gaveNothing(kept, "Beat This! found no beat") : (kept) => arrived(kept, { ...found, readBy: { ...whoRead(jamai), model: "Beat This!" } });
        } catch (error) {
          await breathe(signal); // ended by the person: that is no answer about the beat
          change = (kept) => gaveNothing(kept, String(error.message).replaceAll(cut, basename(path)), true);
        }
        await put(from, change);
      }
    } finally { await jamai?.end(); rmSync(work, { recursive: true, force: true }); }
  }, { signal, waits: () => says("waiting") }));
  return beat(path);
}

/** Whether this host can ask Beat This!: { can, why? }. It starts jamai-core and asks for the list of its tools. */
export async function canAskOther({ signal } = {}) {
  let jamai = null;
  try {
    jamai = await openJamai({ signal, seconds: 30 });
    return (await jamai.has("jamai_beats")) ? { can: true } : { can: false, why: `the jamai-core of this host has no jamai_beats: it is version ${jamai.version}` };
  } catch (error) { return { can: false, why: String(error.message) }; } finally { await jamai?.end(); }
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

/** A file is looked at before anything is started. When it cannot be read, the reason is one sentence. */
function isThere(path) {
  const what = statSync(path, { throwIfNoEntry: false });
  if (!what) throw new Error(`no such file: ${path}`);
  if (!what.isFile()) throw new Error(`${path} is not a file`);
}
function opened(path) {
  isThere(path);
  try { return readFileSync(path); } catch { throw new Error(`${path} cannot be read from this account`); }
}

/** One tool of jamai-core, then the end of it. Its failure is one sentence, and being stopped by the person is not a failure of the tool. */
async function asking(signal, work) {
  const jamai = await openJamai({ signal });
  try { return await work(jamai); } catch (error) { signal?.throwIfAborted(); throw error; } finally { await jamai.end(); }
}

/**
 * Every note of a MIDI file, as together() describes them, with the file and who read it. Both readers get the same bytes. When
 * JamAI's tool fails on a file that Orpheus reads, `failed` says why and the notes are Orpheus's.
 */
export async function notes(path, { signal } = {}) {
  const bytes = opened(path), midi = await miadi(MEASURE, "midi.js"), name = basename(path);
  let read;
  try { read = midi.read(bytes, name); } catch (error) { throw new Error(/no MThd header/.test(error.message) ? `${name} is not a MIDI file` : /cut short/.test(error.message) ? error.message : `${name} is a damaged MIDI file: ${error.message}`); }
  if (!midi.ticksPerBeat(read.division)) throw new Error(`${name} counts its time in frames of film and not in beats, and that is not read here`);
  const work = mkdtempSync(join(tmpdir(), "orpheus-notes-")), copy = join(work, "file.mid");
  try {
    writeFileSync(copy, bytes);
    return await asking(signal, async (jamai) => {
      let list = { cut: true, notes: [], instruments: [], texts: [], keys: [] }, failed = null;
      try { list = listed(await jamai.call("jamai_midi_notes", { midi_path: copy })); } catch (error) {
        if (error.text === undefined) throw error;
        failed = whyNot(error, "jamai-midi").message;
      }
      return { file: path, readBy: whoRead(jamai), ...(failed ? { failed } : {}), ...together(read, list, { pitchName: midi.pitchName, tickToSeconds: midi.tickToSeconds, drums: midi.GM_DRUM_NAMES }) };
    });
  } finally { rmSync(work, { recursive: true, force: true }); }
}

const CARD = "composition.json";
/** The card of a folder as it is now, or null when there is none. */
function cardIn(folder) {
  const path = join(folder, CARD);
  if (!lstatSync(path, { throwIfNoEntry: false })) return null;
  let card = null;
  try { card = JSON.parse(opened(path).toString("utf8")); } catch { /* said below */ }
  if (!card || typeof card !== "object" || Array.isArray(card)) throw new Error(`the ${CARD} of ${folder} cannot be read as a card`);
  return card;
}

/**
 * The card of a composition: { file, did?, card, findings, cut?, checkedBy }. `begin`, { title, key, bpm }, writes one where there is
 * none, and `add`, { file, label }, puts one more file of the folder in it. What is there is never replaced: not a card, and not
 * the label of a file that the card holds. Without them nothing is written.
 */
export async function card(folder, { begin = null, add = null, signal } = {}) {
  const there = statSync(folder, { throwIfNoEntry: false }), file = join(folder, CARD), changes = {};
  if (there && !there.isDirectory()) throw new Error(`${folder} is not a folder`);
  if (!there && !(begin && existsSync(dirname(folder)))) throw new Error(`no such folder: ${begin ? dirname(folder) : folder}`);
  if (begin) {
    if (lstatSync(file, { throwIfNoEntry: false })) throw new Error(`${folder} has a card already, and none is written over`);
    Object.assign(changes, { action: "new", folder, ...begin });
  } else if (add) {
    const found = resolve(folder, add.file), held = cardIn(folder);
    if (!held) throw new Error(`${folder} has no card to add to`);
    isThere(found);
    const inside = relative(realpathSync(folder), join(realpathSync(dirname(found)), basename(found))), already = [held.clips, held.images].flatMap((list) => (Array.isArray(list) ? list : [])).find((one) => one?.filename === inside);
    if (inside.startsWith("..")) throw new Error(`${found} is not in ${folder}, and a card names only the files of its folder`);
    if (already) throw new Error(`the card has ${quoted(inside)} already${typeof already.label === "string" && already.label ? `, with the label ${quoted(already.label)}` : ""}, and it is not replaced`);
    Object.assign(changes, { action: "add", folder, file: inside, label: add.label });
  }
  return asking(signal, async (jamai) => {
    const ask = async (args) => { try { return await jamai.call("jamai_composition", args); } catch (error) { if (args.action === "check" && findingsOf(error.text ?? "").findings.length) return error.text; throw whyNot(error, "jamai-composition"); } };
    if (changes.action) await ask(changes);
    const { findings, cut } = findingsOf(await ask({ action: "check", folders: [folder] }));
    let now = null;
    try { now = cardIn(folder); } catch { /* the findings say that it cannot be read */ }
    return { file, ...(begin ? { did: "A card was begun." } : add ? { did: `${quoted(changes.file)} was added to the card.` } : {}), card: now && saidByCard(now), findings, ...(cut ? { cut } : {}), checkedBy: whoRead(jamai) };
  });
}

/** jamai-mcp ends a tool after 300 s. The door waits a little longer, so that it is jamai-mcp that says so and ends its program. */
const STEMS_LIMIT = 300;
/**
 * An electro-house rhythm from an arrangement, in a folder that does not exist yet: { folder, hear, whole, stems, seconds, bars,
 * bpm, bytes, madeBy }. `says` is told its length and its size before it is made. It is made in a hidden folder beside its
 * place and moved there when it is whole, so a rhythm that was stopped or that failed leaves nothing.
 */
export async function stems(path, { out = null, signal, says = () => {} } = {}) {
  const text = opened(path), plan = lengthOf(text.toString("utf8"), basename(path)), folder = resolve(out ?? join("made", basename(path).replace(/\.json$/i, "")));
  if (lstatSync(folder, { throwIfNoEntry: false })) throw new Error(`${folder} exists already, and nothing is written over: name another folder with --out`);
  if (spawnSync("ffmpeg", ["-version"]).error) throw new Error("ffmpeg is not installed on this host, and the rhythm is not made without it");
  return asking(signal, async (jamai) => {
    if (!(await jamai.has("jamai_stems"))) return jamai.call("jamai_stems", {}); // the door says it in its own sentence
    let work;
    try { mkdirSync(dirname(folder), { recursive: true }); work = mkdtempSync(join(dirname(folder), ".orpheus-stems-")); } catch { throw new Error(`${dirname(folder)} cannot be written in from this account`); }
    try {
      const arrangement = join(work, "arrangement.json"), made = join(work, "rhythm");
      writeFileSync(arrangement, text);
      if (plan) says(willMake(plan, folder, STEMS_LIMIT));
      try { await jamai.call("jamai_stems", { style: "electro-house", arrangement_path: arrangement, out: made }, { seconds: STEMS_LIMIT + 30 }); } catch (error) {
        const why = whyNot(error, "jamai-stems").message.replaceAll(made, folder);
        throw new Error(/ was ended after \d+ s| did not answer in /.test(why) ? `${why}. No rhythm was written: make it shorter, or try again when this computer is less busy` : why);
      }
      const each = existsSync(join(made, "stems")) ? readdirSync(join(made, "stems")).filter((name) => name.endsWith(".wav")).sort() : [], files = ["beat.mp3", "beat.wav", ...each.map((name) => join("stems", name))];
      if (!each.length || !files.every((name) => existsSync(join(made, name)))) throw new Error("JamAI's tool answered, and its sound files are not there");
      const bytes = files.reduce((sum, name) => sum + statSync(join(made, name)).size, 0), seconds = secondsOfWav(statSync(join(made, "beat.wav")).size);
      signal?.throwIfAborted();
      renameSync(made, folder);
      return { folder, hear: join(folder, "beat.mp3"), whole: join(folder, "beat.wav"), stems: each.map((name) => join(folder, "stems", name)), seconds, ...(plan ? { bars: plan.bars, bpm: plan.bpm } : {}), bytes, madeBy: whoRead(jamai) };
    } finally { await jamai.end(); rmSync(work, { recursive: true, force: true }); }
  });
}

const USAGE = "usage: music.mjs hear|beat <audio> [--words <transcript.json>] [--from <seconds>] [--to <seconds>] [--json] | beat <audio> --other [--part <n>] [--json] | beat <audio> --touch twice|half|one|other [--at <seconds>[,<seconds>]] [--part <n>] [--by <name>] [--json] | beat --check | render <score.abc> [--leave-empty <low>-<high> (MIDI numbers)] [--json] | sheet <score.abc> [--json] | notes <file.mid> [--json] | card <folder> [--new --title <title> [--key <key>] [--bpm <number>] | --add <file> --label <label>] [--json] | stems <arrangement.json> [--out <folder>] [--json]";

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
function toldBeat({ file, parts }, folder) {
  if (!parts.length) return "No music was heard in it.";
  const lines = ["Times are in seconds from the start of the recording."];
  for (const [n, { kind, from, to, noBeat, by, sure, beats, bars, downbeats, unsure = [], corrected, click, kept, ...part }] of parts.entries()) {
    const { readBy } = kept.readings.beatThis ?? {};
    lines.push("", `${from} to ${to}  ${kind}${parts.length > 1 ? `  (part ${n})` : ""}`);
    if (noBeat) lines.push(`  No beat: ${noBeat}.`);
    else {
      lines.push(`  ${beatWords(part)}. ${beats.length} beats${bars ? `, ${bars} bars, the first one at ${downbeats[0].toFixed(2)}` : ""}.`);
      lines.push(corrected ? `  ${corrected.by || "A person"} settled it on ${corrected.when.slice(0, 16).replace("T", " ")} UTC: it is their beat.` : `  Read by ${by === "Orpheus" ? by : `${by}, through ${readBy.name} ${readBy.version}${readBy.commit ? ` (${readBy.commit})` : ""}`}, ${sure ? "sure" : "unsure"}.`);
      for (const doubt of unsure) lines.push(`  ? ${doubt}`);
      lines.push(`  To hear it: ${join(folder, click.file)}, with ${click.lead.toFixed(2)} s of clicks before the recording.`);
    }
    if (kept.asked) lines.push("  The person says that none of the beats found is right.");
    if (kept.noOther) lines.push(`  No other beat: ${kept.noOther}.`);
    if (asksForOther(askable(kept))) lines.push(`  Another reading can be asked for with --other${parts.length > 1 ? ` --part ${n}` : ""}. It takes minutes.`);
  }
  if (file) lines.push("", file);
  return lines.join("\n");
}

/** `beat` with its options. A signal ends all of it, and what jamai-core runs. */
async function mainBeat(path, { json, other, did, at, by, part, ...options }) {
  const told = { waiting: "Another recording is being read on this host. This one waits.", looking: "Beat This! is reading. It takes minutes." };
  const found = did ? await touch(path, did, { part: part ?? 0, at, by, signal: options.signal })
    : other ? await otherBeat(path, { ...options, part, says: (state) => console.error(told[state]) }) : await beat(path, options);
  console.log(json ? JSON.stringify(found, null, 2) : toldBeat(found, dirname(path)));
  return found.parts.some((one) => one.beats) ? 0 : 1;
}

const text = { type: "string" }, flag = { type: "boolean" };
/** The commands that ask JamAI's tools for something else than a recording, each with its options. */
const STUDIO = { notes: {}, card: { new: flag, title: text, key: text, bpm: text, add: text, label: text }, stems: { out: text } };

/** `notes`, `card` and `stems`. An option that the command does not have, or one without its value, is a mistake and not ignored. */
async function mainStudio(command, argv, signal) {
  let given;
  try { given = parseArgs({ args: argv, options: { json: flag, ...STUDIO[command] }, allowPositionals: true }); } catch { given = null; }
  const { json, new: begins, title, key, bpm, add, label, out } = given?.values ?? {}, [, file, ...rest] = given?.positionals ?? [], empty = [title, key, add, label, out].some((value) => value !== undefined && !value.trim());
  const badCard = (begins ? !title || add !== undefined || (bpm !== undefined && !(Number(bpm) > 0 && Number.isFinite(Number(bpm)))) : [title, key, bpm].some((value) => value !== undefined)) || (add === undefined) !== (label === undefined);
  if (!file || rest.length || empty || badCard) { console.error(USAGE); return 2; }
  const path = resolve(file), show = (found, told) => console.log(json ? JSON.stringify(found, null, 2) : told(found));
  if (command === "notes") {
    const found = await notes(path, { signal });
    show(found, toldNotes);
    return found.parts.length ? 0 : 1;
  }
  if (command === "card") {
    const found = await card(path, { signal, begin: begins ? { title, ...(key ? { key } : {}), ...(bpm ? { bpm: Number(bpm) } : {}) } : null, add: add ? { file: add, label } : null });
    show(found, toldCard);
    return !found.did && found.findings.some((one) => one.level === "error") ? 1 : 0;
  }
  show(await stems(path, { out: out ?? null, signal, says: (words) => console.error(words) }), toldStems);
  return 0;
}

async function main(argv) {
  const words = [...argv];
  const option = (name) => { const at = words.indexOf(name); return at < 0 ? null : words.splice(at, 2)[1] ?? ""; };
  const [empty, start, end, transcript, did, touchedAt, by, which] = ["--leave-empty", "--from", "--to", "--words", "--touch", "--at", "--by", "--part"].map(option);
  const [json, other, check] = ["--json", "--other", "--check"].map((name) => words.includes(name));
  const [command, file] = words.filter((word) => !["--json", "--other", "--check"].includes(word));
  const ending = new AbortController(), studio = Object.hasOwn(STUDIO, command ?? "");
  if (command === "hear" || command === "beat" || studio) for (const name of ["SIGINT", "SIGTERM", "SIGHUP"]) process.once(name, () => ending.abort(new Error("it was stopped")));
  if (studio) return mainStudio(command, argv, ending.signal);
  if (command === "beat" && check) {
    const answer = await canAskOther({ signal: ending.signal });
    console.log(json ? JSON.stringify(answer) : answer.can ? "Beat This! can be asked on this host." : `Beat This! cannot be asked: ${answer.why}.`);
    return answer.can ? 0 : 1;
  }
  const band = empty === null ? null : /^(\d{1,3})-(\d{1,3})$/.exec(empty)?.slice(1).map(Number) ?? [];
  const part = { from: start === null ? 0 : Number(start || NaN), to: end === null ? null : Number(end || NaN) };
  const at = touchedAt === null ? [] : touchedAt.split(",").map((time) => Number(time || NaN)), number = which === null ? null : Number(which || NaN);
  const badTouch = (did !== null && (!TOUCHES.includes(did) || other || start !== null || end !== null)) || ((at.length > 0) !== (did === "one")) || at.length > 2 || !at.every(Number.isFinite) || (number !== null && !(Number.isInteger(number) && number >= 0));
  const badPart = !(part.from >= 0) || (part.to !== null && !(part.to > part.from));
  if (!["hear", "beat", "render", "sheet"].includes(command) || !file || badPart || badTouch || (band && (band.length !== 2 || band[0] > band[1] || band[1] > 127))) { console.error(USAGE); return 2; }
  const path = resolve(file);
  if (!existsSync(path)) { console.error(`no such file: ${path}`); return 2; }
  if (command === "hear" || command === "beat") {
    if (transcript !== null && !timed(resolve(transcript))) { console.error(`no timed words or segments in ${resolve(transcript)}`); return 2; }
    const options = { ...part, ...(transcript === null ? {} : { words: resolve(transcript) }), signal: ending.signal };
    if (command === "beat") return mainBeat(path, { ...options, json, other, did, at, by: by ?? "", part: number });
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
