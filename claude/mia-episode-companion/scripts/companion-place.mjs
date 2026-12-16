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
// Its id is its path under the chronicle root. That is what a take's capture.json names, and what the phone
// page sends where it sends an episode's folder. Its key names its files in the seat's and the page's
// state, where a slash cannot go.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { basename, join, relative, sep } from "node:path";
import { companionById } from "./companions.mjs";

export const CONVERSATION_FILE = "conversation.json";
export const CONVERSATION_SCHEMA = "miadi.companion-conversation.v1";
const NAME = "[A-Za-z0-9][A-Za-z0-9._-]{0,199}";
const PLACE = new RegExp(`^(${NAME})/ceremonies/(${NAME})/companion/(${NAME})$`);
const CONVERSATION = /^\d{10}-[a-z][a-z0-9-]{0,39}$/;
const line = (value, max) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "");

/** { episode, ceremony, conversation } of a conversation's id, or null for an episode's folder. */
export function parsePlace(id) {
  const found = PLACE.exec(String(id ?? ""));
  return found && CONVERSATION.test(found[3]) ? { episode: found[1], ceremony: found[2], conversation: found[3] } : null;
}

export function placeKey(id) {
  const place = parsePlace(id);
  return place ? `${place.ceremony}.${place.conversation}` : String(id);
}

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
      .map((person) => ({ ...(line(person?.id, 200) ? { id: line(person.id, 200) } : {}), name: line(person?.name, 60) })).filter((person) => person.name);
    const closedAt = line(record.closed_at, 40); // set when its ceremony closed: it stays readable and leaves the list
    return { id: record.id, companion: line(record.companion, 40), ceremony: place.ceremony, people, at: line(record.at, 40), host: line(record.host, 80), ...(closedAt ? { closedAt } : {}) };
  } catch {
    return null;
  }
}

/** The open conversations of an episode besides its own, oldest first: each with its `path`, the place's id. */
export function listConversations(episodeRoot) {
  const folders = (dir) => {
    try { return readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name); } catch { return []; }
  };
  return folders(join(episodeRoot, "ceremonies"))
    .flatMap((ceremony) => folders(join(episodeRoot, "ceremonies", ceremony, "companion")).map((name) => join(episodeRoot, "ceremonies", ceremony, "companion", name)))
    .flatMap((dir) => {
      const found = readConversation(dir);
      return found && !found.closedAt ? [{ ...found, path: [basename(episodeRoot), ...relative(episodeRoot, dir).split(sep)].join("/") }] : [];
    })
    .sort((a, b) => a.id.localeCompare(b.id));
}

/** Writes a new conversation's folder and returns it as listConversations does. One a minute in a ceremony. */
export function createConversation(episodeRoot, { ceremony, companion = "mia", people = [], host = "", startedBy = "", at = new Date() }) {
  if (!companionById(companion)) throw new Error(`no companion named ${companion}`);
  const two = (n) => String(n).padStart(2, "0");
  const stamp = `${two(at.getFullYear() % 100)}${two(at.getMonth() + 1)}${two(at.getDate())}${two(at.getHours())}${two(at.getMinutes())}`;
  const id = `${stamp}-${companion}`;
  const path = `${basename(episodeRoot)}/ceremonies/${ceremony}/companion/${id}`;
  if (!parsePlace(path)) throw new Error("a conversation is in a ceremony's folder, with a companion named in lowercase letters");
  const named = people.map((person) => ({ ...(line(person?.id, 200) ? { id: line(person.id, 200) } : {}), name: line(person?.name, 60) })).filter((person) => person.name);
  if (!named.length) throw new Error("a conversation names the person who talks");
  const dir = join(episodeRoot, "ceremonies", ceremony, "companion", id);
  if (existsSync(dir)) throw new Error("a conversation was started in this ceremony a moment ago");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, CONVERSATION_FILE), `${JSON.stringify({
    schema: CONVERSATION_SCHEMA, id, companion, room: { kind: "episode", episode: basename(episodeRoot), ceremony }, people: named,
    at: at.toISOString(), ...(host ? { host } : {}), ...(startedBy ? { started_by: startedBy } : {}),
  }, null, 2)}\n`);
  return { ...readConversation(dir), path };
}

/** The person a seat in this place talks with: the conversation's, else "" for the host's own setting. */
export const personOf = (episode) => episode?.conversation?.people?.[0]?.name ?? "";

/** The episode itself, for what belongs to it and not to one conversation: its drawings, files and room. */
export const homeOf = (episode) => (episode?.home ? { ...episode, root: episode.home, folder: basename(episode.home) } : episode);
