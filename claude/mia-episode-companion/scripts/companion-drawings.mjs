#!/usr/bin/env node
// The drawings of a ceremony, beside its episode's (jgwill/Miadi, rispecs/ceremony-drawings/SPEC.md; jgwill/Miadi#1197).
//
//   <episode>/ceremonies/<ceremony>/diagrams/<name>.<kind>.json          a drawing
//                                           <name>.<kind>.marks.json    its marks (jgwill/smcraft Spec 83)
//                                           <name>.<kind>.origin.json   where a copied one came from
//
// Three things are here: which seat answers a mark (one, never two), what `diagrams/<file>` means to a seat,
// and the copy of a drawing into the ceremony, which keeps its source and never replaces a file. Miadi keeps
// the same record and the same rules for the page (lib/ceremony-drawings.ts).
import { createHash } from "node:crypto";
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { homeOf, listConversations, readCeremony, rootCeremony } from "./companion-place.mjs";
import { companionOf } from "./companions.mjs";
import { landFiles } from "./land-files.mjs";

const SCRIPT = fileURLToPath(import.meta.url);
export const ORIGIN_SCHEMA = "miadi.drawing-origin.v1";
const DRAWING = /^([A-Za-z0-9][A-Za-z0-9._-]*)\.(smdf|erdf|sqdf|dmdf)\.json$/;
const MAX_BYTES = 1_500_000;

/** The folder of a ceremony's drawings, relative to its episode. */
export const ceremonyDrawings = (ceremony) => `ceremonies/${ceremony}/diagrams`;

/** The ceremony a drawing belongs to, from its path relative to the episode. "" for the episode's own. */
export const ceremonyOf = (drawing) => /^ceremonies\/([^/]+)\/diagrams\//.exec(String(drawing))?.[1] ?? "";

const parts = (path) => path.split(sep).join("/");
const time = (value) => Date.parse(value ?? "");

/**
 * The conversation that answers a mark on a drawing of a ceremony other than the root one: its place's id, or
 * null when none is open there. The candidates are the conversations opened before the person's last words on the
 * mark, or the first one opened since when there was none. Among them, the oldest that names that person, else the
 * oldest. So a conversation opened later never takes over a mark already said.
 */
export function answererOf(mark, conversations) {
  const open = [...conversations].sort((a, b) => (time(a.at) || 0) - (time(b.at) || 0) || a.path.localeCompare(b.path));
  const said = [{ author: mark.author, at: mark.at }, ...(mark.replies ?? [])].filter((one) => one.author?.role !== "agent").at(-1);
  const spoken = time(said?.at);
  const before = Number.isFinite(spoken) ? open.filter((one) => time(one.at) <= spoken) : open;
  const names = (person) => (person.id && person.id === said?.author?.id) || person.name === said?.author?.name;
  return (before.find((one) => (one.people ?? []).some(names)) ?? before[0] ?? open[0])?.path ?? null;
}

/**
 * Where the drawings whose marks this seat answers are: [{ root, rel, mine(mark) }], `rel` a folder under `root`.
 * The episode's own seat: the episode's, and its root ceremony's, whose companion it is. A conversation: its
 * ceremony's, when it is not the root one. About a composition: its own folder, as before.
 */
export function drawingHomes(episode) {
  const own = [{ root: episode.root, rel: "diagrams", mine: () => true }];
  if (episode.composition) return own;
  if (!episode.conversation) {
    const root = rootCeremony(episode.root);
    return root ? [...own, { root: episode.root, rel: ceremonyDrawings(root), mine: () => true }] : own;
  }
  const { ceremony } = episode.conversation;
  if (readCeremony(episode.home, ceremony)?.root !== false) return [];
  let open; // read once for all the marks of one look
  const conversations = () => (open ??= listConversations(episode.home).filter((one) => one.ceremony === ceremony));
  return [{ root: episode.home, rel: ceremonyDrawings(ceremony), mine: (mark) => answererOf(mark, conversations()) === episode.folder }];
}

/** Who answers this mark when it is not this seat, in a few words. "" when it is this seat. `drawing` is relative to the episode. */
export function answeredElsewhere(episode, drawing, mark) {
  if (episode.composition) return "";
  const home = homeOf(episode);
  const ceremony = ceremonyOf(drawing);
  const held = ceremony ? readCeremony(home.root, ceremony) : null;
  if (!ceremony || held?.root) return episode.conversation ? "the episode's own companion" : "";
  if (!held) return "";
  const path = answererOf(mark, listConversations(home.root).filter((one) => one.ceremony === ceremony));
  if (path === episode.folder) return "";
  return path ? `the companion of conversation ${basename(path)}, in ceremony ${ceremony}` : `a companion opened in ceremony ${ceremony}, and none is open there`;
}

/**
 * The absolute path of a drawing as this seat names it. In a conversation, `diagrams/<file>` is its ceremony's
 * drawing when the ceremony holds one by that name, else the episode's. Any other path starts at the episode.
 */
export function drawingAt(episode, named) {
  if (isAbsolute(named)) return named;
  const home = homeOf(episode).root;
  const inside = named.replace(/^\.\//, "");
  if (episode.conversation?.ceremony && inside.startsWith("diagrams/")) {
    const here = resolve(home, ceremonyDrawings(episode.conversation.ceremony), inside.slice("diagrams/".length));
    if (here.startsWith(resolve(home, ceremonyDrawings(episode.conversation.ceremony)) + sep) && existsSync(here)) return here;
  }
  return resolve(home, inside);
}

/** Miadi's page for a ceremony's drawings, or one of them. "" when the host names no internal address. */
export function drawingsPage(ceremony, file = "", env = process.env) {
  const base = String(env.MIADI_URL_BASE_INTERNAL || env.MIADI_URL_BASE || "").trim().replace(/\/+$/, "");
  if (!/^https?:\/\/[^\s"'<>]+$/.test(base)) return "";
  return `${base}/ceremony/${encodeURIComponent(ceremony)}/drawings${file ? `?diagram=${encodeURIComponent(file)}` : ""}`;
}

// ---------- bringing one in ----------

const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const originFile = (file) => file.replace(/\.json$/i, ".origin.json");
const marksFile = (file) => file.replace(/\.json$/i, ".marks.json");

// The folder of an episode named by its number or its folder's name.
function episodeFolder(chronicleRoot, named) {
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(named)) return "";
  if (existsSync(join(chronicleRoot, named, "episode.yaml"))) return named;
  if (!/^\d+$/.test(named)) return "";
  const found = readdirSync(chronicleRoot).filter((name) => Number(/^\d{4}-\d{2}-\d{2}-episode-(\d+)-/.exec(name)?.[1]) === Number(named)).sort();
  if (found.length > 1) throw new Error(`episodes ${found.join(" and ")} share the number ${named}: name the folder`);
  return found[0] ?? "";
}

function readRegular(path) {
  const stat = lstatSync(path);
  if (!stat.isFile()) throw new Error(`${path} is not a file`);
  if (stat.size > MAX_BYTES) throw new Error(`${basename(path)} is larger than ${MAX_BYTES} bytes`);
  return readFileSync(path);
}

/** { path, address, file } of the drawing a person or a seat names: an episode's address, `diagrams/<file>` of this episode, or a file. */
function sourceOf(home, named) {
  const chronicleRoot = dirname(home.root);
  const address = /^miadi-chronicle:(?:\/\/)?([^/]+)\/diagrams\/([^/]+)$/.exec(named);
  if (address) {
    const folder = episodeFolder(chronicleRoot, address[1]);
    if (!folder) throw new Error(`no episode ${address[1]} in the chronicle`);
    return { path: join(chronicleRoot, folder, "diagrams", address[2]), address: `miadi-chronicle://${folder}/diagrams/${address[2]}`, file: address[2] };
  }
  if (/^[a-z][a-z-]*:/i.test(named)) throw new Error(`a drawing is brought from miadi-chronicle://<episode>/diagrams/<file>, from diagrams/<file> of this episode, or from a file: ${named}`);
  const path = isAbsolute(named) ? resolve(named) : named.startsWith("diagrams/") ? resolve(home.root, named) : resolve(named);
  const inEpisode = /^([^/]+)\/diagrams\/([^/]+)$/.exec(parts(relative(chronicleRoot, path)));
  return inEpisode && existsSync(join(chronicleRoot, inEpisode[1], "episode.yaml"))
    ? { path, address: `miadi-chronicle://${inEpisode[1]}/diagrams/${inEpisode[2]}`, file: inEpisode[2] }
    : { path, address: `file:${path}`, file: basename(path) };
}

const taken = (dir, file) => [file, marksFile(file), originFile(file)].some((name) => existsSync(join(dir, name)));

function freeName(dir, file) {
  const [, stem, kind] = DRAWING.exec(file);
  for (let n = 2; ; n += 1) if (!taken(dir, `${stem}-${n}.${kind}.json`)) return `${stem}-${n}.${kind}.json`;
}

/** The ceremony this seat works in: its conversation's, else the episode's root one. "" when there is none. */
export const ceremonyHere = (episode) => episode.conversation?.ceremony ?? (episode.composition ? "" : rootCeremony(episode.root) ?? "");

/** Copies a drawing into the ceremony with its origin. Throws, changing nothing, when the name is taken or the source is no drawing. */
export function bringDrawing(episode, named, { as = "", ceremony = ceremonyHere(episode), by = null, at = new Date() } = {}) {
  const home = homeOf(episode);
  if (!ceremony || !readCeremony(home.root, ceremony)) throw new Error("no ceremony to bring it into: this episode has no root ceremony, or holds no folder for the one named");
  const source = sourceOf(home, String(named ?? "").trim());
  const file = as || source.file;
  if (!DRAWING.test(file) || !DRAWING.test(source.file)) throw new Error("a drawing's file is <name>.smdf.json, .erdf.json, .sqdf.json or .dmdf.json");
  if (DRAWING.exec(file)[2] !== DRAWING.exec(source.file)[2]) throw new Error(`${source.file} keeps its kind: name it <name>.${DRAWING.exec(source.file)[2]}.json`);
  let bytes;
  try { bytes = readRegular(source.path); } catch (error) { throw new Error(error.code === "ENOENT" ? `no drawing at ${source.path}` : error.message); }
  try { JSON.parse(bytes.toString("utf8")); } catch { throw new Error(`${source.file} does not read as JSON`); }
  const dir = join(home.root, ceremonyDrawings(ceremony));
  if (taken(dir, file)) throw new Error(`the ceremony already holds ${file}, and it is left as it is. Bring this one under another name: --as ${freeName(dir, file)}`);
  mkdirSync(dir, { recursive: true });
  const companion = companionOf(episode);
  const origin = { schema: ORIGIN_SCHEMA, source: source.address, sha256: digest(bytes), copied_at: at.toISOString(), copied_by: by ?? { id: companion.id, name: companion.name } };
  const record = join(dir, originFile(file));
  // `wx`: a file that appeared since the look above is refused, not replaced.
  writeFileSync(record, `${JSON.stringify(origin, null, 2)}\n`, { flag: "wx" });
  try {
    writeFileSync(join(dir, file), bytes, { flag: "wx" });
  } catch (error) {
    rmSync(record, { force: true });
    throw error;
  }
  return { ceremony, file, path: join(dir, file), origin, files: [file, originFile(file)].map((name) => `${ceremonyDrawings(ceremony)}/${name}`) };
}

/** What became of a copied drawing's source: "same", "changed", or "unreachable" when it is not there to compare. */
export function sinceCopied(home, origin) {
  try {
    const address = /^miadi-chronicle:\/\/([A-Za-z0-9][A-Za-z0-9._-]*)\/diagrams\/([^/]+)$/.exec(origin.source);
    const path = address ? join(dirname(home.root), address[1], "diagrams", address[2]) : /^file:(\/.*)$/.exec(origin.source)?.[1];
    return digest(readRegular(path)) === origin.sha256 ? "same" : "changed";
  } catch {
    return "unreachable";
  }
}

/** The ceremony's drawings: [{ file, name, drawing, path, origin, since }], by name. Never throws. */
export function listDrawings(episode, ceremony = ceremonyHere(episode)) {
  if (!ceremony) return [];
  const home = homeOf(episode);
  const rel = ceremonyDrawings(ceremony);
  const dir = join(home.root, rel);
  let names = [];
  try { names = readdirSync(dir).filter((name) => DRAWING.test(name)).sort(); } catch { return []; }
  return names.flatMap((file) => {
    const path = join(dir, file);
    let name = "";
    try {
      const def = JSON.parse(readRegular(path).toString("utf8"));
      name = String((def?.settings ?? def?.stateMachine?.settings)?.name ?? "").replace(/\s+/g, " ").trim().slice(0, 120);
    } catch (error) {
      if (error.code === "ENOENT") return [];
    }
    let origin = null;
    try {
      const read = JSON.parse(readFileSync(join(dir, originFile(file)), "utf8"));
      if (read?.schema === ORIGIN_SCHEMA && typeof read.source === "string") origin = read;
    } catch { /* made here, not copied */ }
    return [{ file, name: name || file, drawing: `${rel}/${file}`, path, origin, since: origin ? sinceCopied(home, origin) : null }];
  });
}

const SINCE = { same: "unchanged there since", changed: "changed there since", unreachable: "not there to compare any more" };

/** The ceremony's drawings as a wake or `list` says them, bounded. [] for a composition's conversation and for a seat in no ceremony. */
export function drawingLines(episode, { max = 8, env = process.env } = {}) {
  const ceremony = ceremonyHere(episode);
  if (!ceremony) return [];
  const all = listDrawings(episode, ceremony);
  const page = drawingsPage(ceremony, "", env);
  const bring = `node "${SCRIPT}" bring <miadi-chronicle://<episode>/diagrams/<file>, or a file> --episode "${episode.root}"`;
  // The episode's own seat hears of its root ceremony's drawings only once there is one.
  if (!all.length && !episode.conversation) return [];
  return [
    all.length ? `This ceremony's drawings, private to who reads it${page ? `, on their canvas at ${page}` : ""}:` : "This ceremony holds no drawing yet.",
    ...all.slice(0, max).map((one) => `  ${one.drawing} · ${one.name} · ${one.origin ? `copied from ${one.origin.source}, ${SINCE[one.since]}` : "made here"}`),
    ...(all.length > max ? [`  and ${all.length - max} more in ${ceremonyDrawings(ceremony)}/`] : []),
    ...(all.length ? ["Develop one by editing its file: an open page shows the change. Name it diagrams/<file> in a step or a card. Never show one on the loom's stage, which asks nobody who they are."] : []),
    `Bring one in when they ask, copied with where it came from: ${bring}`,
    "",
  ];
}

const USAGE = `usage: companion-drawings.mjs <command> [--episode <dir>] [--ceremony <id>]
  list                 the drawings of the ceremony this seat works in, where each came from, and whether that changed
  bring <source>       copy a drawing into the ceremony: miadi-chronicle://<episode>/diagrams/<file>, diagrams/<file> of
                       this episode, or a file. Its marks stay with the source. [--as <name>.<kind>.json]
                       A name already there is refused, never replaced.`;

async function main(argv) {
  const { findEpisode } = await import("./mia-listen.mjs");
  const args = { _: [], episode: process.cwd() };
  for (let i = 0; i < argv.length; i += 1) {
    const flag = /^--(episode|ceremony|as)$/.exec(argv[i])?.[1];
    if (flag) args[flag] = argv[++i] ?? "";
    else args._.push(argv[i]);
  }
  const [command, source] = args._;
  if (!["list", "bring"].includes(command) || (command === "bring" && !source)) {
    console.log(USAGE);
    return 2;
  }
  const episode = findEpisode(args.episode);
  if (!episode || episode.composition) {
    console.error(`companion-drawings: no episode at or above ${resolve(args.episode)}`);
    return 2;
  }
  const ceremony = args.ceremony || ceremonyHere(episode);
  if (command === "list") {
    const all = listDrawings(episode, ceremony);
    console.log(all.length ? all.map((one) => `${one.path} · ${one.name} · ${one.origin ? `copied from ${one.origin.source}, ${SINCE[one.since]}` : "made here"}`).join("\n") : `ceremony ${ceremony || "(none)"} holds no drawing`);
    return 0;
  }
  const brought = bringDrawing(episode, source, { as: args.as, ceremony });
  const home = homeOf(episode).root;
  const files = brought.files.map((file) => `"${file}"`).join(" ");
  const landing = Boolean(episode.git) && landFiles(brought.files.map((file) => join(home, file)), { door: "companion-drawings", subject: `Bring ${brought.file} into the ceremony`, root: home });
  console.log([
    `companion-drawings: ${brought.file} is in ceremony ${brought.ceremony}, copied from ${brought.origin.source}`,
    ...(drawingsPage(brought.ceremony, brought.file) ? [`  open it: ${drawingsPage(brought.ceremony, brought.file)}`] : []),
    ...(landing ? ["  the factory commits it"] : episode.git ? [`  commit it by name: git -C "${home}" add -- ${files} && git -C "${home}" commit -q -m "Bring ${brought.file} into the ceremony" -- ${files}`] : []),
  ].join("\n"));
  return 0;
}

if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === realpathSync(SCRIPT)) {
  main(process.argv.slice(2)).then((code) => { process.exitCode = code; }, (error) => {
    console.error(`companion-drawings: ${error instanceof Error ? error.message : error}`);
    process.exitCode = 1;
  });
}
