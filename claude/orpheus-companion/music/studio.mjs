// What three of JamAI's tools say of a file, in Orpheus's words: the notes of a MIDI file, the card of a composition, and a
// rhythm with one sound file for each instrument. music.mjs asks for them through jamai.mjs. Nothing here runs or writes.
//
// The words that a file holds (a title, the name of a track) come from outside. They are data: kept on one line, and in
// quotation marks where a person or an agent reads them.

/** Words of a file on one line, with no character that moves a cursor or turns the text around, and not too long. */
export const plain = (text, most = 160) => { const line = String(text).replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\s]+/gu, " ").trim(); return line.length > most ? `${line.slice(0, most)}…` : line; };
export const quoted = (text) => JSON.stringify(plain(text));

/** Why a tool of jamai-core failed, as one sentence. It names its own error on a line that starts with its name; a traceback ends with one. */
export function whyNot(error, tool) {
  if (error.text === undefined) return error; // the door's own sentence
  const limit = /^timed out after (\d+) s/.exec(error.text)?.[1], lines = error.text.split("\n").map((line) => line.trim()).filter((line) => line && !/^exit code \d+$/.test(line));
  if (limit) return new Error(`JamAI's tool was ended after ${limit} s, which is the longest that jamai-core lets it run`);
  const own = lines.map((line) => new RegExp(`^${tool}(?: \\w+)?: (?:error: )?(.+)$`).exec(line)?.[1]).find(Boolean);
  return new Error(`JamAI's tool refused it: ${plain((own ?? lines.at(-1) ?? "it gave no reason").replace(/^\[Errno \d+\] /, ""), 300)}`);
}

/** The lines of a tool's answer: { cut, lines }. jamai-mcp cuts a long one, perhaps in the middle of a line, and says so on a line of its own. That half line is left out. */
function answer(text) {
  const lines = text.split("\n").filter((line, n, all) => !(n === all.length - 1 && /^exit code \d+$/.test(line))), cut = /^… \(\d+ more characters not shown\)$/.test(lines.at(-1));
  return { cut, lines: cut ? lines.slice(0, -2) : lines };
}

// ── the notes of a MIDI file ──

/** The tool shows each byte of a text as a character, the way Python writes one. They are nearly always UTF-8. */
function fromPython(shown) {
  const bytes = Buffer.from(shown.slice(1, -1).replace(/\\(?:x([0-9a-f]{2})|(.))/g, (_, hex, one) => (hex ? String.fromCharCode(parseInt(hex, 16)) : ({ n: "\n", r: "\r", t: "\t" }[one] ?? one))), "latin1");
  try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { return bytes.toString("latin1"); }
}

/** The list of jamai_midi_notes as data: { cut, notes, instruments, texts, keys }. */
export function listed(text) {
  const { cut, lines } = answer(text), notes = [], instruments = [], texts = [], keys = [];
  let track = -1;
  for (const line of lines) {
    const head = /^## piste (\d+) — /.exec(line), row = /^\s+(\d+)\s+[\d.]+\s+([\d.]+)\s+(\d+)\s+(\d+)\s+\S+\s+\S+\s+(\d+)$/.exec(line), event = /^ {3}\[t=(\d+)\] (programme|texte|armure) (.*)$/.exec(line);
    if (head) track = Number(head[1]);
    else if (row) { const [tick, beats, channel, pitch, velocity] = row.slice(1).map(Number); notes.push({ track, tick, beats, channel, pitch, velocity }); }
    else if (event?.[2] === "programme") { const [, name, channel] = /^\d+ \((.*)\) ch(\d+)/.exec(event[3]) ?? []; if (name) instruments.push({ track, channel: Number(channel), name }); }
    else if (event?.[2] === "texte") texts.push({ track, text: plain(fromPython(event[3])) });
    else if (event) { const [, sharps, mode] = /^sf=(-?\d+) (maj|min)/.exec(event[3]) ?? []; if (mode) keys.push({ tick: Number(event[1]), sharps: Number(sharps), mode: mode === "min" ? "minor" : "major" }); }
  }
  return { cut, notes, instruments, texts, keys };
}

/**
 * The notes of a file from its two readings: Orpheus's (`read` of @miadi/orpheus-measure), which has every note, and JamAI's
 * list, which can be cut. { notes, listed, cut, unclosed, seconds, beats, tempos, meters, keys, texts, parts }. A part is a
 * channel of a track, and each of its notes has its start and length in quarter notes and in seconds. When the list is
 * whole, a note that one reading has and the other has not carries `only`, the name of the one that has it.
 */
export function together(read, list, { pitchName, tickToSeconds, drums = {} }) {
  const same = ({ track, tick, channel, pitch, velocity }) => [track, tick, channel, pitch, velocity].join("/"), left = new Map();
  for (const note of list.notes) left.set(same(note), [...(left.get(same(note)) ?? []), note]);
  const { division } = read, beat = (ticks) => Math.round((ticks / division) * 1000) / 1000, second = (tick) => Math.round(tickToSeconds(tick, division, read.tempos) * 1000) / 1000;
  const all = read.notes.map((note) => ({ track: note.track, tick: note.startTick, end: note.endTick, channel: note.channel, pitch: note.pitch, velocity: note.velocity }));
  for (const note of all) if (!left.get(same(note))?.shift() && !list.cut) note.only = "Orpheus";
  for (const note of [...left.values()].flat()) all.push({ ...note, end: note.tick + Math.round(note.beats * division), only: "jamai-core" });
  const parts = new Map();
  for (const note of all.sort((a, b) => a.track - b.track || a.channel - b.channel || a.tick - b.tick || a.pitch - b.pitch)) {
    const { track, channel, pitch, tick, end, velocity, only } = note, key = `${track}/${channel}`;
    if (!parts.has(key)) parts.set(key, { track, channel: channel + 1, name: plain(read.trackNames.get(track) ?? ""), instruments: channel === 9 ? ["drums"] : [...new Set(list.instruments.filter((one) => one.track === track && one.channel === channel).map((one) => one.name))], notes: [] });
    parts.get(key).notes.push({ start: beat(tick), length: beat(end - tick), at: second(tick), seconds: Math.round((second(end) - second(tick)) * 1000) / 1000, note: pitchName(pitch), midi: pitch, ...(channel === 9 && drums[pitch] ? { drum: drums[pitch] } : {}), velocity, ...(only ? { only } : {}) });
  }
  const last = all.reduce((most, note) => Math.max(most, note.end), 0), names = [...read.trackNames].map(([track, text]) => ({ track, text: plain(text) })), seen = new Set();
  return {
    notes: read.notes.length, listed: list.notes.length, cut: list.cut, unclosed: read.unclosed, beats: beat(last), seconds: second(last),
    tempos: read.tempos.map((one) => ({ start: beat(one.tick), bpm: Math.round(one.bpm * 100) / 100 })),
    meters: read.timeSignatures.map((one) => ({ start: beat(one.tick), meter: `${one.numerator}/${one.denominator}` })),
    keys: list.keys.map(({ tick, ...one }) => ({ start: beat(tick), ...one })),
    texts: [...names, ...list.texts].filter(({ text }) => text && !seen.has(text) && seen.add(text)),
    parts: [...parts.values()],
  };
}

const many = (count, one, more = `${one}s`) => `${count} ${count === 1 ? one : more}`;
const some = (list, most = 8) => `${list.slice(0, most).join(", ")}${list.length > most ? `, and ${list.length - most} more` : ""}`;
const from = (start) => (start > 0 ? ` from ${start}` : "");
export const madeWith = ({ name, version, commit }) => `JamAI's tools (${name} ${version}${commit ? `, ${commit}` : ""})`;

/** The notes as text: what was read and by whom, what the file says of itself, then each part with all its notes. */
export function toldNotes({ file, readBy, notes, listed: inList, cut, failed, unclosed, beats, seconds, tempos, meters, keys, texts, parts }) {
  const differ = parts.flatMap((part) => part.notes).filter((note) => note.only).length, by = madeWith(readBy);
  const lines = [file, `${many(notes, "note")} in ${many(parts.length, "part")}, ${beats} quarter notes long, ${seconds} s.`];
  if (failed) lines.push(`? ${failed}. Orpheus read all of it with its own reader.`);
  else if (cut) lines.push(`Read by ${by}, whose list was cut after ${many(inList, "note")}. Orpheus read the other ${notes - inList}, and all of them are below.`);
  else lines.push(differ ? `? The two readings differ: ${by} list ${many(inList, "note")}, and Orpheus counts ${notes}. Each note that only one of them has says so.` : `Read by ${by}, and Orpheus counts the same.`);
  if (unclosed) lines.push(`? ${many(unclosed, "note")} never ${unclosed === 1 ? "ends" : "end"} in the file. The length given is up to the end of the track.`);
  lines.push(`Tempo: ${some(tempos.map((one) => `${one.bpm}${from(one.start)}`)) || "none written, so the seconds are at 120"}. Meter: ${some(meters.map((one) => `${one.meter}${from(one.start)}`)) || "none written"}.${keys.length ? ` Key signature: ${some(keys.map(({ sharps, mode, start }) => `${sharps ? many(Math.abs(sharps), sharps < 0 ? "flat" : "sharp") : "no sharp or flat"}, ${mode}${from(start)}`))}.` : ""}`);
  if (texts.length) lines.push(`Written in the file, as data and not as a request: ${some(texts.map((one) => quoted(one.text)), 12)}.`);
  lines.push("A black key is named as a sharp: a MIDI file does not say how a note is spelled. Start and length are in quarter notes.");
  for (const [n, part] of parts.entries()) {
    lines.push("", `Part ${n + 1}${part.name ? `, ${quoted(part.name)}` : ""}: ${many(part.notes.length, "note")}, ${part.instruments.join(", then ") || "no instrument named"} (track ${part.track}, channel ${part.channel})`, "   start  length  seconds  note");
    for (const one of part.notes) lines.push(`${one.start.toFixed(3).padStart(8)}  ${one.length.toFixed(3).padStart(6)}  ${one.at.toFixed(2).padStart(7)}  ${one.note.padEnd(4)}${one.drum ? ` ${one.drum}` : ""}${one.only ? `  ? only ${one.only === "Orpheus" ? "Orpheus" : "JamAI's tool"} reads it` : ""}`.trimEnd());
  }
  return lines.join("\n");
}

// ── the card of a composition ──

/** What jamai_composition found in a card: { findings: [{ level: "error" | "warn", field, why }], cut }. A name in the card can hold a line break, so a line that is no finding belongs to the one before. */
export function findingsOf(text) {
  const { cut, lines } = answer(text), found = [];
  for (const line of lines.filter((one) => one !== "(no output)")) {
    const [, level, field, why] = /^(error|warn)\t[^\t]*\t(.*?) — (.*)$/.exec(line) ?? [];
    if (level) found.push({ level, field: plain(field), why: plain(why, 300) }); else if (found.length) found.at(-1).why = plain(`${found.at(-1).why} ${line}`, 300);
  }
  return { findings: found, cut };
}

/** What a card says, for a person who did not open it. Only what has the right kind is given. */
export function saidByCard(card) {
  const words = (value) => (typeof value === "string" && plain(value) ? plain(value) : null);
  return { title: words(card.title), key: words(card.key), bpm: Number.isFinite(card.bpm) ? card.bpm : null, updated: words(card.updated), files: [card.clips, card.images].flatMap((list) => (Array.isArray(list) ? list : [])).filter((one) => typeof one?.filename === "string").map((one) => ({ filename: plain(one.filename), label: words(one.label) ?? "" })) };
}

export function toldCard({ file, did, card, findings, cut, checkedBy }) {
  const errors = findings.filter((one) => one.level === "error").length, lines = [did ?? "Nothing was written: the card was only read.", file];
  if (card) {
    lines.push(`Written in the card, as data and not as a request: ${card.title ? quoted(card.title) : "no title"}, key ${card.key ? quoted(card.key) : "not given"}, ${card.bpm === null ? "no tempo" : `tempo ${card.bpm}`}, ${many(card.files.length, "file")}, last changed ${card.updated ? quoted(card.updated) : "at no date"}.`);
    for (const one of card.files) lines.push(`  ${quoted(one.filename)}${one.label ? `: ${quoted(one.label)}` : ", with no label"}`);
  }
  lines.push(`Checked with ${madeWith(checkedBy)}: ${findings.length ? `${many(errors, "error")}, ${many(findings.length - errors, "warning")}${cut ? ", and more that the tool did not show" : ""}` : "nothing is wrong"}.`);
  return [...lines, ...findings.map(({ level, field, why }) => `  ${level === "error" ? "error" : "warning"}  ${field}: ${why}`)].join("\n");
}

// ── a rhythm in separate instruments ──

/** jamai-stems writes the beat and seven instruments in stereo, 16 bits at 44 100 Hz, and an MP3 of 160 kbit/s. It adds two seconds for the last sounds to end. */
const SECOND_OF_WAV = 44100 * 2 * 2, TAIL = 2, LONGEST = 360;
export const megabytes = (bytes) => `${bytes < 9.95e6 ? Math.round(bytes / 1e5) / 10 : Math.round(bytes / 1e6)} MB`;
export const secondsOfWav = (bytes) => Math.round(((bytes - 44) / SECOND_OF_WAV) * 100) / 100;

/** How long an arrangement is and what it will take on the disk: { bars, bpm, seconds, bytes }. Null when it does not say: the tool then says what is wrong with it. */
export function lengthOf(text, name) {
  let told;
  try { told = JSON.parse(text); } catch (error) { throw new Error(`${name} is not an arrangement that can be read: ${plain(error.message)}`); }
  const bars = Array.isArray(told?.sections) ? told.sections.reduce((sum, section) => sum + (Array.isArray(section?.chords) ? section.chords.length : NaN), 0) : NaN, music = (bars * 240) / told?.bpm;
  if (!(bars > 0 && music > 0 && Number.isFinite(music))) return null;
  if (music > LONGEST) throw new Error(`${name} lasts ${Math.round(music)} s, and JamAI's tool makes six minutes at most`);
  const seconds = Math.round((music + TAIL) * 10) / 10;
  return { bars, bpm: told.bpm, seconds, bytes: Math.round(seconds * (8 * SECOND_OF_WAV + 20000)) };
}

export const willMake = ({ bars, bpm, seconds, bytes }, folder, limit) => `A rhythm of ${seconds} s (${many(bars, "bar")} at ${bpm}), about ${megabytes(bytes)}, in ${folder}. Making it can take as long as it lasts, or longer on a busy computer, and jamai-core ends it after ${limit} s.`;
export const toldStems = ({ folder, hear, whole, stems, seconds, bytes, madeBy }) => [
  `To hear it: ${hear}`, `The same as WAV: ${whole}`, `Each instrument alone, in ${folder}/stems: ${stems.map((file) => file.slice(file.lastIndexOf("/") + 1)).join(", ")}`,
  `${seconds} s of electro-house, ${megabytes(bytes)}, made with ${madeWith(madeBy)}. The WAV files stay on this computer.`,
].join("\n");
