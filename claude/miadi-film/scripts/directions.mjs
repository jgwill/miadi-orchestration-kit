#!/usr/bin/env node
// What was asked for a film, and what was done: the list "directions" in the film's record, film/<name>/film.json
// (schema miadi.film.v1). Specified in rispecs/miadi-companion/directions.spec.md.
//
//   directions.mjs list FILM          what was asked, and where each one stands
//   directions.mjs add FILM --part <film|music|captions|book|narration> --asked "<one or two sentences>"
//                  --by <who asked> --where <address> [--moment 0:37 | 0:37-0:41] [--version v1]
//                  [--also "<path or address>=<who>"]... [--when <iso>]
//   directions.mjs move FILM d1 <agreed|being-made|ready|kept|set-aside> --by <who>
//                  [--version v2 | --file <path or address>] [--why "<one or two sentences>"]
//                  [--also "<path or address>=<who>"]... [--when <iso>]
//   directions.mjs check FILM         whether every direction holds
//
// FILM is film/<name>/ of an episode, or the film.json in it. --version in add is the version the person was watching
// (the one in force, when it is not said). In a move to ready, --version or --file is what answers the direction.
// agreed and kept are a person's: --by takes their name. This command cannot know that they said it. You do.
// --asked holds what is asked, in clean sentences: never the words as they were spoken, never the path of a recording.
//
// Commits nothing: it prints the command. Exit 0 done, 1 refused with the reason and nothing written, 2 a wrong command.
import { chmodSync, existsSync, lstatSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { basename, dirname, join, posix } from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual, parseArgs } from "node:util";

export const PARTS = ["film", "music", "captions", "book", "narration"];
/** Each state, and the states that can follow it. direction.smdf.json draws the same, and a test compares the two. */
export const NEXT = {
  said: ["agreed", "set-aside"],
  agreed: ["being-made", "set-aside"],
  "being-made": ["ready", "set-aside"],
  ready: ["kept", "being-made", "set-aside"],
  kept: [],
  "set-aside": ["agreed"],
};
/** The states only a person gives. */
export const A_PERSONS = ["said", "agreed", "kept"];

const WAITS = {
  said: "It waits for a person, who agrees to it or sets it aside.",
  agreed: "Nobody has begun it.",
  "being-made": "It is being made.",
  ready: "It waits for a person, who keeps it, asks for it once more, or sets it aside.",
  "set-aside": "Nobody makes it. A person can still agree to it.",
};
const FIELDS = ["id", "part", "version", "moment", "asked", "where", "also", "moves"], MOVE = ["state", "by", "at", "version", "file", "why"];
const LONGEST = 300, WAIT_MS = 3000;
// The folders where a person's recordings are kept, and a phone take's file, named by its moment.
const RECORDING = /(?:^|[^a-z])(?:captures|ceremonies)(?![a-z])[^/\s]*\/|(?:^|[^\d])\d{12}(?:[-_.][^/\s]*)?\.(?:m4a|mp3|wav|webm|ogg|opus|aac|amr|mp4|mov)\b/i;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export class Refused extends Error {}
class Wrong extends Error {}

const isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
const words = (state) => state.replace("-", " ");
const either = (list) => (list.length < 2 ? list.join("") : `${list.slice(0, -1).join(", ")} or ${list.at(-1)}`);
const versionsOf = (film) => (Array.isArray(film.versions) ? film.versions.filter(isObject) : []);
const standing = (direction) => direction.moves.at(-1).state;

// --- what a direction may hold -------------------------------------------------------------------------------------

const isAddress = (text) => /^(?:miadi-[a-z]+|rise):(?:\/\/)?[^\s/]\S*$/.test(text) || /^https:\/\/[^\s/@]+(?:\/\S*)?$/.test(text);
/** A path from the film's folder that stays in the episode. */
const isPath = (text) => !/^[/~]|^[a-z][a-z0-9+.-]*:|[\\\n\r]/i.test(text) && !posix.join("film/name", text).startsWith("..");

function sentence(text) {
  if (typeof text !== "string" || !text.trim()) return "is empty";
  if (text !== text.trim() || /[\u0000-\u001f\u007f\u2028\u2029]/.test(text)) return "is more than one line";
  if (text.length > LONGEST) return `has ${text.length} characters, and one or two sentences have ${LONGEST} at most`;
  return RECORDING.test(text) ? "names a recording" : null;
}

function address(text) {
  if (typeof text !== "string" || !isAddress(text)) return "is not an address: miadi-ceremony://<id>, miadi-chronicle://<number>, https://…";
  return RECORDING.test(text) ? "is the path of a recording. Give the address of the conversation, of the ceremony or of the episode" : null;
}

function pathOrAddress(text) {
  if (typeof text !== "string" || !text.trim() || !(isAddress(text) || isPath(text))) return "is not an address, nor a path from the film's folder that stays in the episode";
  return RECORDING.test(text) ? "is the path of a recording" : null;
}

function who(by, person) {
  if (typeof by !== "string" || !by.trim() || by !== by.trim() || by.length > 120 || /[\u0000-\u001f]/.test(by)) return "names nobody";
  if (person) return /[:@/]/.test(by) ? `is given by ${by}, and it is a person's: it takes their name` : null;
  return /[:@/]/.test(by) && !isAddress(by) ? `is given by ${by}, which is not a name nor an address` : null;
}

const isTime = (at) => typeof at === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d)$/.test(at) && !Number.isNaN(Date.parse(at));

function moment(value, film, version) {
  const ends = Array.isArray(value) ? value : [value];
  if (!ends.length || ends.length > 2 || ends.some((s) => typeof s !== "number" || !Number.isFinite(s) || s < 0) || (Array.isArray(value) && !(value.length === 2 && value[0] < value[1]))) return "is a second, or the two ends of a passage";
  const length = versionsOf(film).find((v) => v.version === version)?.seconds;
  return typeof length === "number" && ends.at(-1) > length ? `is at ${clock(ends.at(-1))}, and ${version} ends at ${clock(length)}` : null;
}

/** What does not hold in the directions of a film, one sentence each. */
export function wrongs(directions, film) {
  if (!Array.isArray(directions)) return ["directions is not a list"];
  const said = [], seen = new Set(), known = new Set(versionsOf(film).map((v) => v.version));
  directions.forEach((d, i) => {
    if (!isObject(d)) return said.push(`the direction ${i + 1} of the list is not one`);
    const name = typeof d.id === "string" ? d.id : `the direction ${i + 1} of the list`;
    const wrong = (what, why) => why && said.push(`${name}: ${what} ${why}`);
    if (!/^d[1-9]\d*$/.test(d.id ?? "")) wrong("its id", "is not d1, d2, and so on");
    if (seen.has(d.id)) wrong("its id", "is given twice");
    seen.add(d.id);
    for (const key of Object.keys(d)) if (!FIELDS.includes(key)) wrong(`the field "${key}"`, "is not one a direction holds");
    if (!PARTS.includes(d.part)) wrong("its part", `is not ${either(PARTS)}`);
    if (d.version !== undefined && !known.has(d.version)) wrong("its version", `${d.version} is not in film.json`);
    if (d.moment !== undefined) wrong("its moment", moment(d.moment, film, d.version));
    wrong("what is asked", sentence(d.asked));
    wrong("where it was said", address(d.where));
    if (d.also !== undefined) {
      if (!Array.isArray(d.also)) wrong("what changes with it", "is not a list");
      else for (const one of d.also) {
        if (!isObject(one) || Object.keys(one).some((key) => key !== "what" && key !== "who")) { wrong("what changes with it", "holds what and who, and nothing else"); continue; }
        wrong(`"${one.what}", which changes with it,`, pathOrAddress(one.what) ?? who(one.who));
      }
    }
    if (!Array.isArray(d.moves) || !d.moves.length || !d.moves.every(isObject)) return wrong("its moves", "are not a list of moves");
    d.moves.forEach((m, k) => {
      const state = `"${m.state}"`, before = d.moves[k - 1];
      if (!Object.hasOwn(NEXT, m.state ?? "")) return wrong(state, `is not a state. The states are ${either(Object.keys(NEXT))}`);
      for (const key of Object.keys(m)) if (!MOVE.includes(key)) wrong(`the field "${key}" of ${state}`, "is not one a move holds");
      if (!before && m.state !== "said") wrong("it", `begins with ${state}, and a direction begins when it is said`);
      if (before && Object.hasOwn(NEXT, before.state ?? "") && !NEXT[before.state].includes(m.state)) wrong("it", `is ${words(before.state)}, and cannot become ${words(m.state)}. ${NEXT[before.state].length ? `From there: ${either(NEXT[before.state])}` : "A change to something kept is a new direction"}`);
      wrong(state, who(m.by, A_PERSONS.includes(m.state)));
      if (!isTime(m.at)) wrong(state, "has no time with its zone, as 2026-01-31T14:05:00-05:00");
      else if (before && isTime(before.at) && Date.parse(m.at) < Date.parse(before.at)) wrong(state, "is dated before the move it follows");
      if (m.why !== undefined) wrong(`the reason of ${state}`, sentence(m.why));
      const answers = [m.version, m.file].filter((one) => one !== undefined);
      if (m.state !== "ready") return answers.length && wrong(state, "names an answer, and only ready has one");
      if (answers.length !== 1) return wrong(state, "names what answers it: a version, or a file");
      if (m.version !== undefined && !known.has(m.version)) wrong(state, `names ${m.version}, which is not in film.json`);
      if (m.version !== undefined && m.version === d.version) wrong(state, `names ${m.version}, the version it was asked about`);
      if (m.file !== undefined) wrong(`the file "${m.file}"`, pathOrAddress(m.file));
    });
  });
  return said;
}

// --- film.json -------------------------------------------------------------------------------------------------------

/** The path of a film's record, from its folder or from the file. */
export function recordOf(place) {
  const file = basename(place) === "film.json" ? place : join(place, "film.json");
  if (!existsSync(file)) throw new Refused(`${place} has no film.json. FILM is film/<name>/ of an episode.`);
  const at = join(realpathSync(dirname(file)), "film.json");
  if (!lstatSync(at).isFile()) throw new Refused(`${at} is a link or a folder, and the pages that open a film do not read those.`);
  return at;
}

export function read(record) {
  const text = readFileSync(record, "utf8");
  let film;
  try { film = JSON.parse(text); } catch (error) { throw new Refused(`${record} does not parse: ${error.message}`); }
  if (!isObject(film) || film.schema !== "miadi.film.v1") throw new Refused(`${record} is not a film's record, whose schema is miadi.film.v1. The record is film/<name>/film.json of the episode, not the film.json of a folder where a film is made.`);
  return { text, film };
}

/** Where the value of each key of the outer object starts and ends. The text has been parsed already. */
function places(text) {
  const at = {}, string = /"(?:[^"\\]|\\.)*"/y, plain = /[^\s,\]}]+/y;
  const past = (one, i) => { one.lastIndex = i; one.exec(text); return one.lastIndex; };
  const blank = (i) => { while (/\s/.test(text[i])) i += 1; return i; };
  for (let i = blank(blank(0) + 1); text[i] === "\"";) {
    const from = i, colon = blank(past(string, i)), start = blank(colon + 1), key = JSON.parse(text.slice(from, past(string, from)));
    i = start;
    let depth = 0;
    do {
      if (text[i] === "\"") i = past(string, i);
      else if ("[{".includes(text[i])) { depth += 1; i += 1; }
      else if ("]}".includes(text[i])) { depth -= 1; i += 1; }
      else i = /[\s,:]/.test(text[i]) ? i + 1 : past(plain, i);
    } while (depth);
    at[key] = { key: from, start, end: i };
    i = blank(i);
    if (text[i] === ",") i = blank(i + 1);
  }
  return at;
}

/** The text of film.json with this list of directions, and every other character as it was. */
export function withDirections(text, list) {
  const at = places(text), own = at.directions, after = own ?? at.requests ?? Object.values(at).at(-1);
  const margin = /(?:^|\n)([ \t]*)$/.exec(text.slice(0, after.key))?.[1] ?? "";
  const value = JSON.stringify(list, null, margin || " ").replaceAll("\n", `\n${margin}`);
  return own ? text.slice(0, own.start) + value + text.slice(own.end) : `${text.slice(0, after.end)},\n${margin}"directions": ${value}${text.slice(after.end)}`;
}

function take(lock) {
  for (const until = Date.now() + WAIT_MS; ;) {
    try { return writeFileSync(lock, `${process.pid} on ${hostname()}, ${now()}\n`, { flag: "wx" }); } catch (error) { if (error.code !== "EEXIST") throw error; }
    if (Date.now() > until) {
      let by = "another process";
      try { by = `process ${readFileSync(lock, "utf8").trim()}`; } catch { /* it has just gone */ }
      throw new Refused(`film.json is being written by ${by}. Nothing was written: run this again. If that process is no longer there, remove ${lock} first.`);
    }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25);
  }
}

/** Changes the directions of a film: one writer at a time, all of it or nothing. "make" receives the list and the film. */
export function change(record, make) {
  const lock = `${record}.lock`, own = `${record}.${process.pid}.tmp`;
  take(lock);
  try {
    const { text, film } = read(record), list = structuredClone(film.directions ?? []);
    const before = wrongs(list, film);
    if (before.length) throw new Refused(`film.json holds directions that do not hold. Correct them there first.\n  ${before.join("\n  ")}`);
    const made = make(list, film), wrong = wrongs(list, film);
    if (wrong.length) throw new Refused(wrong.join("\n  "));
    const after = withDirections(text, list);
    if (!isDeepStrictEqual(JSON.parse(after), { ...film, directions: list })) throw new Refused(`${record} is laid out in a way this command cannot write in. Nothing was written.`);
    writeFileSync(own, after);
    chmodSync(own, statSync(record).mode & 0o777);
    // A program that does not take the lock may have written meanwhile: film.py, store_version.py, an editor.
    if (readFileSync(record, "utf8") !== text) throw new Refused("film.json changed while this was written. Nothing was written: run this again.");
    renameSync(own, record);
    return made;
  } finally {
    rmSync(own, { force: true });
    rmSync(lock, { force: true });
  }
}

export function add(record, { part, asked, by, where, at, version, moment, also = [] }) {
  return change(record, (list, film) => {
    version ??= versionsOf(film).some((v) => v.version === film.in_force?.version) ? film.in_force.version : undefined;
    const id = `d${1 + Math.max(0, ...list.map((d) => Number(d.id.slice(1))))}`;
    const one = { id, part, ...(version !== undefined && { version }), ...(moment !== undefined && { moment }), asked, where, ...(also.length && { also }), moves: [{ state: "said", by, at }] };
    list.push(one);
    return one;
  });
}

export function move(record, id, state, { by, at, version, file, why, also = [] }) {
  return change(record, (list, film) => {
    const one = list.find((d) => d.id === id);
    if (!one) throw new Refused(`there is no direction ${id}. ${list.length ? `There is ${list.map((d) => d.id).join(", ")}` : "This film has none"}.`);
    one.moves.push({ state, by, at, ...(version !== undefined && { version }), ...(file !== undefined && { file }), ...(why !== undefined && { why }) });
    if (also.length) one.also = [...(one.also ?? []), ...also];
    if (file !== undefined && isPath(file) && !existsSync(join(dirname(record), file)) && !(Array.isArray(film.made) && film.made.some((m) => m?.path === file))) throw new Refused(`${file} is not in the film's folder, and film.json does not say it was made.`);
    return one;
  });
}

// --- in plain words --------------------------------------------------------------------------------------------------

function clock(seconds) {
  const whole = Math.floor(seconds), rest = Math.round((seconds - whole) * 100) / 100, two = (n) => String(n).padStart(2, "0");
  const minutes = Math.floor(whole / 60), hours = Math.floor(minutes / 60);
  return `${hours ? `${hours}:${two(minutes % 60)}` : minutes}:${two(whole % 60)}${rest ? String(rest).slice(1) : ""}`;
}

function day(at) {
  const [, year, month, date, time] = /^(\d{4})-(\d\d)-(\d\d)T(\d\d:\d\d)/.exec(at);
  return `${MONTHS[month - 1]} ${Number(date)}, ${year}, ${time}`;
}

export function tell(film) {
  const list = film.directions ?? [], title = `"${film.title ?? film.name}"`;
  if (!list.length) return `No direction is recorded for ${title}.`;
  const counts = Object.keys(NEXT).map((state) => [list.filter((d) => standing(d) === state).length, words(state)]).filter(([n]) => n);
  return [`${title} has ${list.length === 1 ? `one direction, and it is ${words(standing(list[0]))}` : `${list.length} directions: ${counts.map((c) => c.join(" ")).join(", ")}`}.`, ...list.map((d) => {
    const [first, ...moves] = d.moves, when = d.moment === undefined ? "" : Array.isArray(d.moment) ? ` from ${d.moment.map(clock).join(" to ")}` : ` at ${clock(d.moment)}`;
    return [
      `${d.id}, ${words(standing(d))}. The ${d.part}${when}${d.version ? `${when ? " of" : ", in"} ${d.version}` : ""}.`,
      `  Asked: ${d.asked}`,
      `  By ${first.by}, ${day(first.at)}. Said at ${d.where}`,
      ...moves.map((m) => `  ${words(m.state)[0].toUpperCase()}${words(m.state).slice(1)}: ${m.by}, ${day(m.at)}.${m.version ?? m.file ? ` ${m.version ? `Version ${m.version}` : m.file} answers it.` : ""}${m.why ? ` ${m.why}` : ""}`),
      ...(d.also?.length ? [`  Changes with it: ${d.also.map((one) => `${one.what} (${one.who})`).join(", ")}.`] : []),
      ...(WAITS[standing(d)] ? [`  ${WAITS[standing(d)]}`] : []),
    ].join("\n");
  })].join("\n\n");
}

// --- the command -----------------------------------------------------------------------------------------------------

/** This moment as film.json writes it, with the zone of this host. */
function now() {
  const date = new Date(), zone = -date.getTimezoneOffset(), two = (n) => String(Math.floor(Math.abs(n))).padStart(2, "0");
  return `${new Date(date.getTime() + zone * 60000).toISOString().slice(0, 19)}${zone < 0 ? "-" : "+"}${two(zone / 60)}:${two(zone % 60)}`;
}

function when(given) {
  if (given === undefined) return now();
  if (isTime(given) && Date.parse(given) > Date.now() + 300000) throw new Refused(`${given} has not come yet.`);
  return given;
}

function seconds(text) {
  const ends = text.split("-").map((one) => (/^(?:\d+:)?(?:\d+:)?\d+(?:\.\d+)?$/.test(one.trim()) ? one.trim().split(":").reduce((sum, n) => sum * 60 + Number(n), 0) : NaN));
  if (ends.length > 2 || ends.some(Number.isNaN)) throw new Wrong(`--moment is 0:37, or 0:37-0:41 for a passage, and not ${text}`);
  return ends.length === 1 ? ends[0] : ends;
}

const changes = (given = []) => given.map((one) => {
  const cut = one.lastIndexOf("=");
  if (cut < 1 || cut === one.length - 1) throw new Wrong(`--also is "<path or address>=<who>", and not ${one}`);
  return { what: one.slice(0, cut).trim(), who: one.slice(cut + 1).trim() };
});

const quoted = (text) => `'${text.replaceAll("'", "'\\''")}'`;
const OPTIONS = {
  list: [], check: [],
  add: ["part", "asked", "by", "where", "moment", "version", "also", "when"],
  move: ["by", "version", "file", "why", "also", "when"],
};

function run(args) {
  if (!args.length || args.some((one) => one === "--help" || one === "-h")) {
    const lines = readFileSync(fileURLToPath(import.meta.url), "utf8").split("\n").slice(1);
    return console.log(lines.slice(0, lines.findIndex((line) => !line.startsWith("//"))).map((line) => line.replace(/^\/\/ ?/, "")).join("\n"));
  }
  const [verb, ...rest] = args;
  if (!Object.hasOwn(OPTIONS, verb)) throw new Wrong(`${verb} is not one of its commands: ${either(Object.keys(OPTIONS))}`);
  let given;
  try {
    given = parseArgs({ args: rest, allowPositionals: true, options: Object.fromEntries(OPTIONS[verb].map((name) => [name, { type: "string", multiple: name === "also" }])) });
  } catch (error) { throw new Wrong(error.message); }
  const { values, positionals: [place, id, state, ...more] } = given;
  if (!place || more.length || (verb === "move" ? !state : id)) throw new Wrong(verb === "move" ? "move takes FILM, a direction and a state" : `${verb} takes FILM alone`);
  const record = recordOf(place);

  if (verb === "list" || verb === "check") {
    const { film } = read(record), wrong = wrongs(film.directions ?? [], film);
    if (wrong.length) throw new Refused(`${wrong.length === 1 ? "one thing does" : `${wrong.length} things do`} not hold in the directions of ${record}\n  ${wrong.join("\n  ")}`);
    const count = film.directions?.length;
    return console.log(verb === "list" || !count ? tell(film) : count === 1 ? "The one direction holds." : `The ${count} directions hold.`);
  }

  if (verb === "move" && !Object.hasOwn(NEXT, state)) throw new Refused(`"${state}" is not a state. The states are ${either(Object.keys(NEXT))}.`);
  const asks = verb === "add" ? ["part", "asked", "by", "where"] : ["by"];
  for (const name of asks) if (!values[name]) throw new Refused(name !== "by" ? `say --${name}.` : verb === "add" ? "say who asked, with --by <name>." : `say who gives "${state}", with --by <${A_PERSONS.includes(state) ? "the person's name" : "who"}>.`);
  const { by, version, file, why } = values, at = when(values.when), also = changes(values.also);
  const one = verb === "add"
    ? add(record, { part: values.part, asked: values.asked, by, where: values.where, at, version, moment: values.moment === undefined ? undefined : seconds(values.moment), also })
    : move(record, id, state, { by, at, version, file, why, also });
  const { film } = read(record), what = `${one.id} is ${words(standing(one))}`;
  console.log(`${what}, by ${by}.${verb === "add" ? " Whoever can read this episode can read it." : ""}`);
  console.log(`commit it: git commit -m ${quoted(`${film.episode ? `ep${film.episode}: ` : ""}${film.name}, direction ${what}`)} -- ${quoted(record)}`);
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { run(process.argv.slice(2)); } catch (error) {
    if (!(error instanceof Refused || error instanceof Wrong)) throw error;
    console.error(`${error instanceof Wrong ? "wrong command" : "refused"}: ${error.message}`);
    process.exitCode = error instanceof Wrong ? 2 : 1;
  }
}
