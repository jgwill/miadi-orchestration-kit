// Where a conversation with the companion is kept (rispecs/orpheus-episode-companion/05-where-the-companion-runs.spec.md,
// W4 and W9; Episode 587, take 261216065021: Jerry talks with Mia in an episode while Guillaume does, in
// two ceremonies).
//
// A place is a folder that holds `captures/`. The episode's own folder is one, and holds the conversation
// every episode has. Each further conversation is one more, inside its ceremony:
//
//   <episode>/ceremonies/<ceremony>/companion/<conversation>/
//     conversation.json   who talks with which companion, in which ceremony
//     p<n>.jsonl          the exchange of each seat that took part
//     captures/<take>/    as in an episode
//
// A composition of the studio holds conversations the same way, with no ceremony (W4, step S4):
//
//   miadi-studio/<shelf>/<slug>/companion/<conversation>/
//
// The studio is the folder beside the chronicle's, in the same repository. A composition has no conversation of
// its own as an episode does: each one is started.
//
// Its id is its path under the chronicle root, and a composition's starts with the studio's name. That is what a take's capture.json names, and what the phone
// page sends where it sends an episode's folder. Its key names its files in the seat's and the page's
// state, where a slash cannot go.
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { companionById } from "./companions.mjs";

export const CONVERSATION_FILE = "conversation.json";
export const CONVERSATION_SCHEMA = "miadi.companion-conversation.v1";
export const PEOPLE_FILE = "companion-people.json"; // beside episode.yaml
export const PEOPLE_SCHEMA = "miadi.companion-people.v1";
export const STUDIO = "miadi-studio";
const NAME = "[A-Za-z0-9][A-Za-z0-9._-]{0,199}";
const PLACE = new RegExp(`^(${NAME})/ceremonies/(${NAME})/companion/(${NAME})$`);
const COMPOSITION = new RegExp(`^${STUDIO}/(${NAME})/(${NAME})$`);
const IN_COMPOSITION = new RegExp(`^${STUDIO}/(${NAME})/(${NAME})/companion/(${NAME})$`);
const CONVERSATION = /^\d{10}-[a-z][a-z0-9-]{0,39}$/;
const line = (value, max) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "");

/**
 * Of a conversation's id: { episode, ceremony, conversation } in an episode, { composition, shelf, slug,
 * conversation } about a composition. Null for an episode's folder, and for a composition's.
 */
export function parsePlace(id) {
  const found = PLACE.exec(String(id ?? ""));
  if (found) return CONVERSATION.test(found[3]) ? { episode: found[1], ceremony: found[2], conversation: found[3] } : null;
  const music = IN_COMPOSITION.exec(String(id ?? ""));
  return music && CONVERSATION.test(music[3]) ? { composition: `${STUDIO}/${music[1]}/${music[2]}`, shelf: music[1], slug: music[2], conversation: music[3] } : null;
}

/** { composition, shelf, slug } of a composition's id, or null. */
export function parseComposition(id) {
  const found = COMPOSITION.exec(String(id ?? ""));
  return found ? { composition: found[0], shelf: found[1], slug: found[2] } : null;
}

/** The episode or the composition a place is in: itself when it is no further conversation. */
export function homeId(id) {
  const place = parsePlace(id);
  return place ? place.episode ?? place.composition : String(id ?? "");
}

export function placeKey(id) {
  const place = parsePlace(id) ?? parseComposition(id);
  if (!place) return String(id);
  if (place.composition) return ["composition", place.shelf, place.slug, ...(place.conversation ? [place.conversation] : [])].join(".");
  return `${place.ceremony}.${place.conversation}`;
}

/** The folder an id names. A composition's is under the studio, beside the chronicle's root. */
export function folderOf(chronicleRoot, id) {
  const parts = String(id ?? "").split("/");
  return join(parts[0] === STUDIO ? dirname(resolve(chronicleRoot)) : chronicleRoot, ...parts);
}

/** The id of the folder at `path`, when it is a conversation's or lies in one; else null. The inverse of folderOf. */
export function placeAt(chronicleRoot, path) {
  for (const base of [resolve(chronicleRoot), dirname(resolve(chronicleRoot))]) {
    if (!String(path).startsWith(base + sep)) continue;
    const id = String(path).slice(base.length + 1).split(sep).slice(0, 5).join("/");
    const place = parsePlace(id);
    if (place && Boolean(place.composition) === (base !== resolve(chronicleRoot))) return id;
  }
  return null;
}

/** What composition.json says of the composition whose folder this is, or null. */
export function readComposition(dir) {
  const named = parseComposition(resolve(dir).split(sep).slice(-3).join("/"));
  if (!named) return null;
  try {
    const record = JSON.parse(readFileSync(join(dir, "composition.json"), "utf8"));
    if (!record || typeof record !== "object") return null;
    return { ...named, title: line(record.title, 120) || named.slug, record };
  } catch {
    return null;
  }
}

/** Every composition of the studio beside this chronicle, last worked on first: { path, shelf, slug, title }. */
export function listCompositions(chronicleRoot) {
  const studio = folderOf(chronicleRoot, STUDIO);
  return folders(studio).flatMap((shelf) => folders(join(studio, shelf)).flatMap((slug) => {
    const dir = join(studio, shelf, slug);
    const found = readComposition(dir);
    if (!found) return [];
    const said = Date.parse(found.record.updated ?? "");
    return [{ path: found.composition, shelf, slug, title: found.title, at: Number.isFinite(said) ? said : statSync(join(dir, "composition.json")).mtimeMs }];
  })).sort((a, b) => b.at - a.at || a.path.localeCompare(b.path)).map(({ at, ...one }) => one);
}

function folders(dir) {
  try { return readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name); } catch { return []; }
}

// A person a conversation names: their name, with their node on the wheel and their Tailscale login when it says them.
const personIn = (person) => {
  const [id, login, since] = [line(person?.id, 200), line(person?.login, 200), line(person?.since, 40)];
  return { ...(id ? { id } : {}), ...(login ? { login } : {}), name: line(person?.name, 60), ...(since && !Number.isNaN(Date.parse(since)) ? { since } : {}) };
};

/** The conversation whose folder this is: { id, companion, ceremony, people, … }, or null. */
export function readConversation(dir) {
  const place = parsePlace(dir.split(sep).slice(-5).join("/"));
  if (!place) return null;
  try {
    const record = JSON.parse(readFileSync(join(dir, CONVERSATION_FILE), "utf8"));
    if (record?.schema !== CONVERSATION_SCHEMA || record.id !== place.conversation) return null;
    // A companion this kit does not carry is nobody's to answer for: never read as Mia's.
    if (!companionById(record.companion) || !place.conversation.endsWith(`-${record.companion}`)) return null;
    const people = (Array.isArray(record.people) ? record.people : [])
      .map(personIn).filter((person) => person.name);
    const closedAt = line(record.closed_at, 40); // set when its ceremony closed: it stays readable and leaves the list
    return { id: record.id, companion: line(record.companion, 40), ...(place.ceremony ? { ceremony: place.ceremony } : { composition: place.composition }), people, at: line(record.at, 40), host: line(record.host, 80), ...(closedAt ? { closedAt } : {}) };
  } catch {
    return null;
  }
}

/**
 * The people named where a conversation is kept: those of its conversation.json, or, for the conversation every
 * episode has, those of the episode's companion-people.json. A person with a `login` reads it on the phone page, from
 * `since` when they came to it later (phone-capture/readers.mjs).
 */
export function peopleIn(dir) {
  if (existsSync(join(dir, CONVERSATION_FILE))) return readConversation(dir)?.people ?? [];
  try {
    const record = JSON.parse(readFileSync(join(dir, PEOPLE_FILE), "utf8"));
    // `invited`: these came to the conversation of the host's person, who is not in the list.
    return record?.schema === PEOPLE_SCHEMA && Array.isArray(record.people) ? record.people.map((one) => ({ ...personIn(one), invited: true })).filter((person) => person.name) : [];
  } catch {
    return [];
  }
}

/**
 * Names a person where a conversation is kept, with the login their phone shows, and returns { person, file, already }.
 * `since` "" opens the whole conversation to them. A person of that login, or of that name with no login, is the one named.
 */
export function invitePerson(dir, { login, name, since = "" }) {
  const person = personIn({ login, name, since });
  if (!person.login || !person.name) throw new Error("name the person and the login their phone shows");
  if (since && !person.since) throw new Error(`"${since}" is no time`);
  const path = join(dir, existsSync(join(dir, CONVERSATION_FILE)) ? CONVERSATION_FILE : PEOPLE_FILE);
  let record = { schema: PEOPLE_SCHEMA, people: [] };
  if (existsSync(path)) record = JSON.parse(readFileSync(path, "utf8"));
  const people = Array.isArray(record.people) ? record.people : [];
  const same = (a, b) => line(a, 200).toLowerCase() === line(b, 200).toLowerCase();
  let at = people.findIndex((one) => one?.login && same(one.login, person.login));
  if (at < 0) at = people.findIndex((one) => !one?.login && same(one?.name, person.name));
  const { since: _, ...before } = at < 0 ? {} : people[at];
  const next = { ...before, ...person };
  const already = at >= 0 && JSON.stringify(personIn(people[at])) === JSON.stringify(personIn(next));
  if (!already) {
    record.people = at < 0 ? [...people, next] : people.map((one, index) => (index === at ? next : one));
    const tmp = `${path}.${process.pid}.tmp`;
    writeFileSync(tmp, `${JSON.stringify(record, null, 2)}\n`);
    renameSync(tmp, path);
  }
  return { person: personIn(next), file: basename(path), already };
}

/** The open conversations of an episode besides its own, or of a composition, oldest first: each with its `path`, the place's id. */
export function listConversations(root) {
  const composition = readComposition(root);
  const holders = composition ? [root] : folders(join(root, "ceremonies")).map((ceremony) => join(root, "ceremonies", ceremony));
  return holders
    .flatMap((holder) => folders(join(holder, "companion")).map((name) => join(holder, "companion", name)))
    .flatMap((dir) => {
      const found = readConversation(dir);
      return found && !found.closedAt ? [{ ...found, path: [composition?.composition ?? basename(root), ...relative(root, dir).split(sep)].join("/") }] : [];
    })
    .sort((a, b) => a.id.localeCompare(b.id));
}

const CEREMONY = /^[0-9A-Za-z][0-9A-Za-z-]{7,99}$/;
const OPENED = /^\*\*Opened:\*\*\s+(\S+)(?:.*?\sthrough\s+(\S+))?\s*$/m;
const CIRCLE_DOOR = /\/api\/chronicle\/episodes\/[^/\s]+\/circle$/;

/**
 * The id of the episode's root ceremony, the one its circle door opened (`notes.md` says through which door), the
 * latest when a closed one was followed by another. Null when it has none. tide keeps the same rule
 * (jgwill/Miadi, runtime/tide-runtime/tide_runtime/companion.py, `root_ceremony`).
 */
export function rootCeremony(episodeRoot) {
  const held = join(episodeRoot, "ceremonies");
  let root = null;
  for (const one of folders(held)) {
    let note = "";
    try { note = readFileSync(join(held, one, "notes.md"), "utf8"); } catch { continue; }
    const opened = OPENED.exec(note);
    if (opened && CIRCLE_DOOR.test(opened[2] ?? "") && (!root || opened[1] > root.at)) root = { id: one, at: opened[1] };
  }
  return root?.id ?? null;
}

/** A ceremony of an episode, from its folder: { id, root }, or null when the episode holds no folder for it. `root` is true for its root ceremony. */
export function readCeremony(episodeRoot, id) {
  if (!CEREMONY.test(String(id ?? "")) || !folders(join(episodeRoot, "ceremonies")).includes(id)) return null;
  return { id, root: rootCeremony(episodeRoot) === id };
}

const SAYS_SOMETHING = 4; // words
// A stop ends a clause. A point after one or two letters is an abbreviation ("M. Tremblay"), and one inside a word is none.
const STOP = /(?:(?<=[\p{L}\p{N})\]»"”]{3})\.|\s*[:;]|(?<=[?!…]))(?=\s|$)|\s[—–]\s/gu;
const wordsIn = (text) => (text.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []).length;

const noteOf = (episodeRoot, id) => {
  if (!CEREMONY.test(String(id ?? ""))) return "";
  try { return readFileSync(join(episodeRoot, "ceremonies", id, "notes.md"), "utf8"); } catch { return ""; }
};

/**
 * What a ceremony is for, in one line a person recognizes: how its `notes.md` says its intention, up to the first stop
 * where it has said something, cut at a word. An intention dictated as "Une. Première discussion sur ce chapitre…" was
 * once a conversation called "Une" (Episode 587, take 261223173532). "" when it says none.
 */
export function ceremonyAbout(episodeRoot, id) {
  const section = /^## Intention[^\S\n]*\n([\s\S]*?)(?=^## |$(?![\s\S]))/m.exec(noteOf(episodeRoot, id))?.[1] ?? "";
  // Each point is a clause of its own, whether or not it ends with a stop.
  const said = line(section.replace(/([^\s.:;!?…])\s*\n\s*[-*]\s+/g, "$1. ").replace(/^\s*[-*]\s+/gm, ""), 1000);
  let first = said;
  for (const stop of said.matchAll(STOP)) {
    if (wordsIn(said.slice(0, stop.index)) < SAYS_SOMETHING) continue;
    first = said.slice(0, stop.index).trim();
    break;
  }
  first = first.replace(/(?<=[\p{L}\p{N})\]»"”]{3})\.$/u, "");
  return first.length > 120 ? `${first.slice(0, 121).replace(/[\s,;:]*\s\S*$/, "")}\u2026` : first;
}

/** The talking circle a ceremony is held in, as its `notes.md` names it: { id, name }, or null. */
export function ceremonyCircle(episodeRoot, id) {
  const found = /^\*\*Circle:\*\*\s+(.+?)(?:\s+\((?:<miadi-circle:(?:\/\/)?|`)(circle:[^>`\s]+)[>`]\))?\s*$/m.exec(noteOf(episodeRoot, id));
  return found ? { ...(found[2] ? { id: found[2] } : {}), name: line(found[1], 120) } : null;
}

/** Writes a new conversation's folder and returns it as listConversations does. One a minute in a ceremony, or about a composition. */
export function createConversation(root, { ceremony, companion = "mia", people = [], host = "", startedBy = "", at = new Date() }) {
  if (!companionById(companion)) throw new Error(`no companion named ${companion}`);
  const two = (n) => String(n).padStart(2, "0");
  const stamp = `${two(at.getFullYear() % 100)}${two(at.getMonth() + 1)}${two(at.getDate())}${two(at.getHours())}${two(at.getMinutes())}`;
  const id = `${stamp}-${companion}`;
  const composition = readComposition(root);
  const path = composition ? `${composition.composition}/companion/${id}` : `${basename(root)}/ceremonies/${ceremony}/companion/${id}`;
  if (!parsePlace(path)) throw new Error("a conversation is in a ceremony's folder or a composition's, with a companion named in lowercase letters");
  const named = people.map(personIn).filter((person) => person.name);
  if (!named.length) throw new Error("a conversation names the person who talks");
  const dir = composition ? join(root, "companion", id) : join(root, "ceremonies", ceremony, "companion", id);
  if (existsSync(dir)) throw new Error(`a conversation was started ${composition ? "about this composition" : "in this ceremony"} a moment ago`);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, CONVERSATION_FILE), `${JSON.stringify({
    schema: CONVERSATION_SCHEMA, id, companion,
    room: composition ? { kind: "composition", shelf: composition.shelf, slug: composition.slug } : { kind: "episode", episode: basename(root), ceremony },
    people: named,
    at: at.toISOString(), ...(host ? { host } : {}), ...(startedBy ? { started_by: startedBy } : {}),
  }, null, 2)}\n`);
  return { ...readConversation(dir), path };
}

/** The person a seat in this place talks with: the conversation's, else "" for the host's own setting. */
export const personOf = (episode) => episode?.conversation?.people?.[0]?.name ?? "";

/** Everyone a conversation of its own names, in its order; [] elsewhere. */
export const peopleOf = (episode) => (episode?.conversation?.people ?? []).map((person) => person.name);

/** The episode or the composition itself, for what belongs to it and not to one conversation: its drawings, files and room. */
export const homeOf = (episode) => (episode?.home ? { ...episode, root: episode.home, folder: homeId(episode.folder) } : episode);

/**
 * The place of a Claude session among the seats this conversation had, from 1, written in conversation.json the
 * first time it is asked. It names the session's exchange, p<n>.jsonl, where no ceremony gives the seat a
 * participation: a composition's conversation, and a companion that has no node on the wheel yet.
 */
export function seatNumber(dir, sessionId, at = new Date()) {
  const path = join(dir, CONVERSATION_FILE);
  const record = JSON.parse(readFileSync(path, "utf8"));
  const seats = Array.isArray(record.seats) ? record.seats : [];
  const held = seats.findIndex((seat) => seat?.session_id === sessionId);
  if (held >= 0) return held + 1;
  record.seats = [...seats, { session_id: sessionId, at: at.toISOString() }];
  const tmp = `${path}.${process.pid}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(record, null, 2)}\n`);
  renameSync(tmp, path);
  return record.seats.length;
}
