#!/usr/bin/env node
// letter — a letter to another agent, written from a structure (skill letter-to-an-agent,
// jgwill/miadi-orchestration-kit#293). The structure is a JSON file. What it is made of is one drawing,
// rispecs/letter-to-an-agent/letter.erdf.json, and this script reads its rules from that drawing.
//
//   node letter.mjs new                                      # an empty structure, each field saying what it holds
//   node letter.mjs check <letter.json> [--text <file>] [--heard <transcription>]...
//   node letter.mjs text <letter.json>                       # a first text, to be rewritten by the one who signs
//   node letter.mjs packet <letter.json> --text <file>       # what the letter-reader agent receives
//   node letter.mjs decide <letter.json> --text <file> [--open <n>] [--revision <n>] [--dry]
//   node letter.mjs answers <letter.json> --answer <file>    # which ids an answer names, and which it leaves
//   node letter.mjs diagram                                  # the drawing in the short form the reader can carry
//
// `check` ends with 1 when something is wrong, and 0 when there are only notes. `decide` runs
// decisions/letter-leaves.dmdf.json with `smcx decide` and ends with 0 whatever it answers, or 1 when it did
// not run. Nothing here sends a letter.
//
// What leaves the host: `decide` sends the structure and the text to the decision engine. No other command sends
// anything, and a transcription given with --heard is only compared here.

import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { onPath, withKey } from "./compact-gate.mjs";

export const DIAGRAM = fileURLToPath(new URL("../rispecs/letter-to-an-agent/letter.erdf.json", import.meta.url));
export const MODEL_DOC = fileURLToPath(new URL("../decisions/letter-leaves.dmdf.json", import.meta.url));
export const SCHEMA = "miadi.agent-letter.v1";

// Where each entity of the drawing is kept in the file. The letter itself is the root.
export const COLLECTIONS = {
  Party: "parties", Intention: "intentions", Goal: "goals", Thing: "things", Source: "sources", Claim: "claims",
  Ask: "asks", Choice: "choices", Option: "options", Date: "dates", Term: "terms", Missing: "missing",
};
// The ids the text carries, so that an answer can name them.
const PREFIX = { Party: "P", Intention: "I", Goal: "G", Thing: "T", Source: "S", Claim: "F", Ask: "A", Choice: "C", Option: "O", Date: "D", Missing: "M" };
const IN_TEXT = ["Claim", "Ask", "Choice", "Option", "Date", "Missing"];
const HEARD_RUN = 8; // words in a row that are the same as in a transcription
const LOCAL = /(?:^|[\s"'`(<])(\/(?:srv|home|a|workspace|src|etc|tmp)\/[^\s"'`)>]*)/;

const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));
const rows = (letter, entity) => (Array.isArray(letter?.[COLLECTIONS[entity]]) ? letter[COLLECTIONS[entity]] : []);
const keyOf = (entity) => (entity === "Term" ? "term" : "id");
const nameOf = (letter, id) => rows(letter, "Party").find((p) => p.id === id)?.name ?? id;
const isEmpty = (v) => v === undefined || v === null || (typeof v === "string" && !v.trim());
const words = (s) => s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f'’]/g, "").match(/[\p{L}\p{N}]+/gu) ?? [];

/** An empty structure. Each value says, between angle brackets, what goes there. */
export function emptyLetter(erd = readJson(DIAGRAM)) {
  const record = (entity) => Object.fromEntries(entity.attributes.map((a) => [a.name,
    a.name === "schema" ? SCHEMA : `<${[a.nullable ? "may be absent" : null, a.type === "text" ? null : a.type, a.description].filter(Boolean).join(". ").replace(/\.\. /g, ". ")}>`]));
  const root = erd.entities.find((e) => e.name === "Letter");
  return { ...record(root), ...Object.fromEntries(erd.entities.filter((e) => e !== root).map((e) => [COLLECTIONS[e.name], [record(e)]])) };
}

/** What is wrong (`errors`) and what deserves a look (`notes`) in a structure, by the drawing and by the few rules a drawing cannot say. */
export function checkStructure(letter, erd = readJson(DIAGRAM)) {
  const errors = [], notes = [];
  const wrong = (at, what) => errors.push(`${at}: ${what}`);
  const known = new Set([...Object.values(COLLECTIONS), ...erd.entities.find((e) => e.name === "Letter").attributes.map((a) => a.name)]);
  for (const field of Object.keys(letter)) if (!known.has(field)) wrong(field, "the drawing has no such part");
  const ids = {};
  for (const entity of Object.keys(COLLECTIONS)) {
    const list = letter[COLLECTIONS[entity]];
    if (list !== undefined && !Array.isArray(list)) wrong(COLLECTIONS[entity], "is a list");
    ids[entity] = new Set();
    for (const r of rows(letter, entity)) {
      const id = r?.[keyOf(entity)];
      if (ids[entity].has(id)) wrong(id, "is given twice");
      ids[entity].add(id);
      if (PREFIX[entity] && !isEmpty(id) && !new RegExp(`^${PREFIX[entity]}\\d+$`).test(id)) wrong(id, `an id of ${COLLECTIONS[entity]} is ${PREFIX[entity]} and a number`);
    }
  }
  for (const entity of erd.entities) {
    for (const [i, r] of (entity.name === "Letter" ? [letter] : rows(letter, entity.name)).entries()) {
      const at = entity.name === "Letter" ? "letter" : r?.[keyOf(entity.name)] || `${COLLECTIONS[entity.name]}[${i}]`;
      if (!r || typeof r !== "object") { wrong(at, "is a record"); continue; }
      if (entity.name !== "Letter") for (const field of Object.keys(r)) if (!entity.attributes.some((a) => a.name === field)) wrong(`${at}.${field}`, "the drawing has no such field");
      for (const a of entity.attributes) {
        const v = r[a.name], where = `${at}.${a.name}`;
        if (isEmpty(v)) { if (!a.nullable) wrong(where, `is required. ${a.description}`); continue; }
        if (typeof v === "string" && /^<.*>$/s.test(v)) { wrong(where, "still holds the template's words"); continue; }
        if (a.type !== "json" && typeof v !== "string") { wrong(where, "is a text"); continue; }
        const allowed = a.type.startsWith("one of:") ? a.type.slice(7).split(",").map((s) => s.trim()) : null;
        if (allowed && !allowed.includes(v)) wrong(where, `is one of ${allowed.join(", ")}, and says "${v}"`);
        if (a.type === "time" && !(/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d)?([+-]\d\d:\d\d|Z)$/.test(v) && !Number.isNaN(Date.parse(v)))) wrong(where, `is a time with its offset, such as 2026-12-24T09:53:00-05:00, and says "${v}"`);
        if (a.references && !ids[a.references.split(".")[0]].has(v)) wrong(where, `names ${v}, and no ${a.references.split(".")[0]} has that id`);
      }
    }
  }
  if (letter.schema !== SCHEMA) wrong("letter.schema", `is ${SCHEMA}`);

  // What a drawing cannot say.
  if (!rows(letter, "Party").some((p) => p.role === "reader")) wrong("parties", "nobody is the reader");
  if (!rows(letter, "Intention").length) wrong("intentions", "a letter carries at least one");
  for (const a of rows(letter, "Ask")) if (a.asked_by !== letter.written_by && isEmpty(a.said_in)) wrong(`${a.id}.said_in`, `is required: ${nameOf(letter, a.asked_by)} asks, and is not the writer`);
  for (const c of rows(letter, "Choice")) {
    const own = rows(letter, "Option").filter((o) => o.of === c.id);
    if (own.length < 2) wrong(c.id, "a choice offers at least two options");
    if (!isEmpty(c.recommended) && !own.some((o) => o.id === c.recommended)) wrong(`${c.id}.recommended`, `${c.recommended} is not one of its options`);
    if (!isEmpty(c.recommended) && (isEmpty(c.why) || isEmpty(c.recommended_by))) wrong(c.id, "a recommendation says whose it is and why");
  }
  for (const m of rows(letter, "Missing")) {
    if (m.cause === "subject" && isEmpty(m.settled_by)) wrong(`${m.id}.settled_by`, "is required: the subject is not settled, so say who can settle it");
    if (!isEmpty(m.about) && !Object.values(ids).some((set) => set.has(m.about))) wrong(`${m.id}.about`, `names ${m.about}, which is not in the letter`);
  }
  for (const [entity, field] of [["Goal", "part_of"], ["Ask", "after"]]) {
    const next = new Map(rows(letter, entity).map((r) => [r.id, r[field]]));
    for (const start of next.keys()) {
      let id = next.get(start);
      for (let n = 0; id && id !== start && n < next.size; n += 1) id = next.get(id);
      if (id === start) wrong(`${start}.${field}`, "comes back to itself");
    }
  }
  const served = new Set([...rows(letter, "Ask"), ...rows(letter, "Choice")].map((r) => r.serves));
  for (const g of rows(letter, "Goal")) if (g.when === "now" && !served.has(g.id) && !rows(letter, "Goal").some((s) => s.part_of === g.id)) notes.push(`${g.id}: a goal for now that no ask and no choice serves`);
  for (const f of rows(letter, "Claim")) if (isEmpty(f.evidence)) notes.push(`${f.id}: nothing named shows it`);
  for (const a of rows(letter, "Ask")) {
    const t = a.kind === "permission" ? rows(letter, "Thing").find((x) => x.id === a.about) : null;
    if (a.kind === "permission" && (!t || isEmpty(t.open_to) || isEmpty(t.kept))) notes.push(`${a.id}: a permission. Say who will open what is given (open_to), how long it stays and whether it can be taken back (kept)`);
  }
  for (const t of rows(letter, "Thing")) if (isEmpty(t.where)) notes.push(`${t.id}: no address. Say how the reader finds it, or look it up`);
  for (const d of rows(letter, "Date")) if (d.kind === "deadline" && !rows(letter, "Ask").some((a) => a.by === d.id)) notes.push(`${d.id}: a deadline that binds no ask`);
  if (!rows(letter, "Ask").length && !rows(letter, "Choice").length) notes.push("letter: it asks nothing. A plain message is enough");
  return { errors, notes };
}

const idsIn = (text) => new Set(text.match(/\b[ACDFMO]\d+\b/g) ?? []);
const urlsIn = (text) => new Set((text.match(/https?:\/\/[^\s"'<>)\]]+/g) ?? []).values().map((u) => u.replace(/[.,;:]+$/, "")));
const NEEDED = { needed: /\b(needed|required|nécessaires?|requise?s?)\b/i, optional: /\b(optional|facultati(?:f|ve)s?|optionnel(?:le)?s?|not required)\b/i };

/** Where a text and its structure disagree. The text is the one a person reads, so it holds each id once at least. */
export function checkText(letter, text) {
  const errors = [], notes = [];
  const named = idsIn(text);
  const all = new Map(IN_TEXT.flatMap((entity) => rows(letter, entity).map((r) => [r.id, { entity, r }])));
  for (const [id] of all) if (!named.has(id)) errors.push(`text: ${id} is in the structure and not in the text`);
  for (const id of named) if (!all.has(id)) errors.push(`text: ${id} is in the text and not in the structure`);
  const flat = text.replace(/\s+/g, " ");
  for (const d of rows(letter, "Date")) if (d.says && !flat.includes(d.says.replace(/\s+/g, " ").trim())) errors.push(`text: ${d.id} is not written as the structure says it, "${d.says}"`);
  const paragraphs = text.split(/\n\s*\n/);
  for (const [id, { entity, r }] of all) {
    if (!["Ask", "Choice"].includes(entity) || !named.has(id)) continue;
    const own = paragraphs.find((p) => new RegExp(`^\\W*${id}\\b`, "m").test(p)) ?? paragraphs.find((p) => new RegExp(`\\b${id}\\b`).test(p)) ?? "";
    if (NEEDED[r.needed] && !NEEDED[r.needed].test(own)) errors.push(`text: ${id} is ${r.needed}, and its paragraph does not say so`);
  }
  for (const a of rows(letter, "Ask")) {
    const thing = rows(letter, "Thing").find((t) => t.id === a.about);
    if (thing?.where && !flat.includes(thing.where)) errors.push(`text: ${a.id} is about ${thing.name}, and its address is not in the text`);
  }
  const json = JSON.stringify(letter);
  for (const url of urlsIn(text)) if (!json.includes(url)) errors.push(`text: ${url} is in the text and not in the structure`);
  const explained = `${rows(letter, "Term").map((t) => t.term).join(" ")} ${rows(letter, "Party").map((p) => p.knows).join(" ")}`;
  const short = new Set(text.split("\n").filter((line) => /\p{Ll}/u.test(line)).flatMap((line) => line.replace(/https?:\/\/\S+/g, "").match(/(?<![\p{L}\p{N}.*_-])\p{Lu}[\p{Lu}\p{N}]{1,5}(?![\p{L}\p{N}_-])/gu) ?? []));
  for (const word of short) if (!all.has(word) && !idsIn(word).size && !explained.includes(word)) notes.push(`text: ${word} is an abbreviation that no term explains`);
  for (const line of text.split("\n")) { const m = line.match(LOCAL); if (m) notes.push(`text: ${m[1]} is a path on this host, which a reader elsewhere cannot open`); }
  return { errors, notes };
}

/** Runs of words that are the same in the letter and in what a person said in a conversation. */
export function checkHeard(contents, transcriptions) {
  const errors = [];
  for (const { name, text } of transcriptions) {
    const said = words(text);
    const runs = new Set();
    for (let i = 0; i + HEARD_RUN <= said.length; i += 1) runs.add(said.slice(i, i + HEARD_RUN).join(" "));
    for (const [where, content] of Object.entries(contents)) {
      const ours = words(content);
      for (let i = 0; i + HEARD_RUN <= ours.length; i += 1) {
        const run = ours.slice(i, i + HEARD_RUN).join(" ");
        if (runs.has(run)) { errors.push(`${where}: "${run}" is said word for word in ${name}. Write its substance`); i += HEARD_RUN; }
      }
    }
  }
  return { errors, notes: [] };
}

const HEAD = {
  en: { why: "WHY", asks: "WHAT IS ASKED", things: "WHAT IT IS ABOUT", open: "Open to", stands: "WHERE THINGS STAND", choices: "WHAT IS LEFT TO CHOOSE", dates: "DATES", missing: "NOT SETTLED YET", terms: "NAMES IN THIS LETTER", answer: "HOW TO ANSWER", needed: "needed", optional: "optional",
    by: (w, o) => (o ? `${o} asked ${w} to write to you.` : `${w} writes to you.`), asks_: (who, of) => `${who} asks ${of}`, full: "A complete answer", after: "After", recommends: "recommends", leads: "It leads to", needs: "It needs", none: "No date.", end: "Answer by id. Each of these waits for one:" },
  fr: { why: "POURQUOI", asks: "CE QUI EST DEMANDÉ", things: "DE QUOI ON PARLE", open: "Ouvert à", stands: "OÙ EN SONT LES CHOSES", choices: "CE QUI RESTE À CHOISIR", dates: "DATES", missing: "PAS ENCORE RÉGLÉ", terms: "NOMS DANS CETTE LETTRE", answer: "COMMENT RÉPONDRE", needed: "nécessaire", optional: "facultatif",
    by: (w, o) => (o ? `${o} a demandé à ${w} de vous écrire.` : `${w} vous écrit.`), asks_: (who, of) => `${who} demande à ${of}`, full: "Une réponse complète", after: "Après", recommends: "recommande", leads: "Cela mène à", needs: "Il faut", none: "Sans date.", end: "Répondez par identifiant. Chacun de ceux-ci attend une réponse :" },
};
const STATE_WORDS = {
  en: { in_use: "in use", made_not_tried: "made, not tried yet", being_made: "being made", not_started: "not started" },
  fr: { in_use: "en service", made_not_tried: "fait, pas encore essayé", being_made: "en cours", not_started: "pas commencé" },
};
const plain = (v) => (Array.isArray(v) ? v.map(plain).join(", ") : v && typeof v === "object" ? Object.entries(v).map(([k, x]) => `${k.replace(/_/g, " ")}: ${plain(x)}`).join(". ") : String(v));
const stop = (s) => (/[.!?:]$/.test(String(s).trim()) ? String(s).trim() : `${String(s).trim()}.`);

/** A first text that holds every id. The one who signs rewrites it, and `check --text` says when the two part. */
export function textOf(letter) {
  const lang = HEAD[letter.language] ? letter.language : "en";
  const h = HEAD[lang], states = STATE_WORDS[lang], name = (id) => nameOf(letter, id);
  const out = [];
  const part = (title, list) => { if (list.length) out.push(title, ...list, ""); };
  out.push(`${rows(letter, "Party").filter((p) => p.role === "reader").map((p) => p.name).join(", ")},`, "", h.by(name(letter.written_by), letter.on_behalf_of && name(letter.on_behalf_of)), "");
  part(h.why, [...rows(letter, "Intention"), ...rows(letter, "Goal")].map((g) => `- ${stop(g.statement)}`));
  part(h.asks, rows(letter, "Ask").flatMap((a) => [
    `${a.id} (${h[a.needed]}). ${h.asks_(name(a.asked_by), name(a.asked_of))}: ${stop(a.statement)} ${h.full}: ${stop(a.complete_when)}${a.after ? ` ${h.after} ${a.after}.` : ""} ${a.by ? stop(a.by) : h.none}`, ""]));
  part(h.things, rows(letter, "Thing").map((t) => `- ${stop(t.name)}${t.where ? ` ${t.where} .` : ""}${t.properties ? ` ${stop(plain(t.properties))}` : ""}${t.open_to ? ` ${h.open}: ${stop(t.open_to)}` : ""}${t.kept ? ` ${stop(t.kept)}` : ""}`));
  part(h.stands, rows(letter, "Claim").map((f) => `${f.id}. ${stop(f.statement)} (${states[f.state]}${f.evidence ? `, ${f.evidence}` : ""})`));
  part(h.choices, rows(letter, "Choice").flatMap((c) => [
    `${c.id} (${h[c.needed]}). ${stop(c.question)} ${h.full}: ${stop(c.complete_when)}${c.recommended ? ` ${name(c.recommended_by)} ${h.recommends} ${c.recommended}: ${stop(c.why)}` : ""}`, "",
    ...rows(letter, "Option").filter((o) => o.of === c.id).flatMap((o) => [`${o.id} (${states[o.state]}). ${stop(o.statement)} ${h.leads}: ${stop(o.leads_to)} ${h.needs}: ${stop(o.needs)}${o.missing ? ` ${stop(o.missing)}` : ""}`, ""])]));
  part(h.dates, rows(letter, "Date").map((d) => `${d.id}. ${stop(d.says)} ${stop(d.what)}`));
  part(h.missing, rows(letter, "Missing").map((m) => `${m.id}. ${m.about}: ${stop(m.statement)} ${stop(m.next)}`));
  part(h.terms, rows(letter, "Term").map((t) => `- ${t.term}: ${stop(t.meaning)}`));
  part(h.answer, [`${h.end} ${awaited(letter).join(", ")}.`]);
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

/** The ids that wait for an answer: every ask and every choice. */
export const awaited = (letter) => [...rows(letter, "Ask"), ...rows(letter, "Choice")].map((r) => r.id);

/** What an answer names. An option answers its choice. */
export function answersIn(letter, answer) {
  const named = idsIn(answer);
  for (const o of rows(letter, "Option")) if (named.has(o.id)) named.add(o.of);
  const waits = awaited(letter);
  return { answered: waits.filter((id) => named.has(id)), left: [...rows(letter, "Ask"), ...rows(letter, "Choice")].filter((r) => !named.has(r.id)).map((r) => ({ id: r.id, needed: r.needed, what: r.statement ?? r.question })) };
}

/** The drawing in the short form a reader can carry: one line for each part, one for each relation. */
export function shortDiagram(erd = readJson(DIAGRAM)) {
  const parts = erd.entities.map((e) => `${e.name}: ${e.attributes.map((a) => `${a.name}${a.nullable ? "?" : ""}${a.references ? ` -> ${a.references.split(".")[0]}` : a.type.startsWith("one of:") ? ` (${a.type.slice(7).trim().replace(/, /g, " | ")})` : ""}`).join(", ")}`);
  const relations = erd.relationships.map((r) => `${r.from} ${r.cardinality} ${r.to}: ${r.label}${r.description ? `. ${r.description}` : ""}`);
  return [...parts, "", ...relations].join("\n");
}

const lines = ({ errors, notes }) => [...errors.map((e) => `wrong  ${e}`), ...notes.map((n) => `note   ${n}`)];

/** What the letter-reader agent receives, and nothing else. */
export function packetOf(letter, text, found) {
  return [`READERS`, ...rows(letter, "Party").filter((p) => ["reader", "copy"].includes(p.role)).map((p) => `${p.name} (${p.kind}, ${p.role}). Knows: ${p.knows}`),
    "", "CHECKED BY CODE", ...(lines(found).length ? lines(found) : ["nothing wrong"]),
    "", "THE LETTER, as it would be read", "<<<", text.trim(), ">>>",
    "", "THE STRUCTURE", JSON.stringify(letter, null, 1)].join("\n");
}

export function checkAll(letter, { text, heard = [] } = {}) {
  const all = [checkStructure(letter)];
  if (text !== undefined) all.push(checkText(letter, text));
  if (heard.length) all.push(checkHeard({ structure: JSON.stringify(letter), ...(text !== undefined ? { text } : {}) }, heard));
  return { errors: all.flatMap((c) => c.errors), notes: all.flatMap((c) => c.notes) };
}

function decide(letter, text, args, env = process.env) {
  const smcx = onPath(env.MIADI_SMCX || "smcx", env);
  if (!smcx) throw new Error("smcx is not on PATH (npm install -g @miadi/stateloom-cli), and MIADI_SMCX names none");
  const found = checkAll(letter, { text, heard: args.heard });
  const blocking = rows(letter, "Missing").filter((m) => m.blocks === "yes").length;
  const dir = mkdtempSync(join(tmpdir(), "letter-"));
  try {
    const at = (name, content) => { writeFileSync(join(dir, name), content, { mode: 0o600 }); return `${name}=@${join(dir, name)}`; };
    const readers = rows(letter, "Party").filter((p) => p.role === "reader").map((p) => `${p.name}, ${p.kind}. Knows: ${p.knows}`).join("\n");
    const call = ["--doc", MODEL_DOC, "decide", at("letter", JSON.stringify(letter)), at("text", text), at("readers", readers || "-"),
      `errors=${found.errors.length}`, `blocking=${blocking}`, `open=${args.open}`, `revision=${args.revision}`,
      "--subject", `${letter.id} · revision ${args.revision}`, "--by", `letter ${hostname()}`, "--json"];
    if (args.dry) call.push("--dry");
    if (args.ledger) call.push("--ledger", args.ledger);
    if (args.answers) call.push("--answers", args.answers);
    const r = spawnSync(smcx, call, { encoding: "utf8", timeout: 100_000, env: args.dry || args.answers ? env : withKey(env), maxBuffer: 16 << 20 });
    let said = null;
    try { said = JSON.parse(r.stdout); } catch { /* the reason is below */ }
    if (!said || said.refused) throw new Error(String(said?.refused || r.error?.message || r.stderr || `smcx ended with ${r.status}`).replace(/\s+/g, " ").trim().slice(0, 400));
    return { said, found };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

/** The engine's questions that crossed their bar, so that a "revise" says where to look. The bars are the model's own. */
export function doubtsOf(answers = {}, model = readJson(MODEL_DOC)) {
  const bar = (name) => model.bars.find((b) => b.name === name).value;
  const asks = { reader_can_act: "a reader may not know who asks, whether it is needed, or what to send back", unexplained: "a word or a name may stop a reader from answering", disagrees: "the text may say more than its structure, or something else" };
  return Object.entries(asks).flatMap(([name, what]) => {
    const yes = answers[name]?.noul;
    if (typeof yes !== "number") return [];
    const over = name === "reader_can_act" ? yes < bar("act_at") : yes >= bar("flag_at");
    return over ? [`doubt  ${what} (${name} ${yes}, bar ${bar(name === "reader_can_act" ? "act_at" : "flag_at")})`] : [];
  });
}

const MEANS = {
  send: "The letter can leave. To someone outside, it leaves on the yes of the person it speaks for.",
  revise: "Revise once more, then run the reader's recommendations and this again.",
  hold: "The letter waits. Say to the person what is not settled, and who can settle it.",
  not_checked: "The engine did not answer. The one who signs decides, and says so in one line.",
};

export function parseArgs(argv) {
  const [command, ...rest] = argv;
  const args = { command, heard: [], open: 0, revision: 0, dry: false };
  for (let i = 0; i < rest.length; i += 1) {
    const flag = rest[i];
    const value = () => { i += 1; if (rest[i] === undefined) throw new Error(`${flag} needs a value`); return rest[i]; };
    const count = () => { const v = value(); if (!/^\d+$/.test(v)) throw new Error(`${flag} is a count, and says "${v}"`); return Number(v); };
    if (flag === "--text") args.text = value();
    else if (flag === "--heard") { const file = value(); args.heard.push({ name: file.split("/").at(-1), text: readFileSync(file, "utf8") }); }
    else if (flag === "--answer") args.answer = value();
    else if (flag === "--open") args.open = count();
    else if (flag === "--revision") args.revision = count();
    else if (flag === "--ledger") args.ledger = value();
    else if (flag === "--answers") args.answers = value(); // a file answers in place of the engine, and nothing is sent
    else if (flag === "--dry") args.dry = true;
    else if (flag.startsWith("--")) throw new Error(`unknown argument ${flag}`);
    else if (!args.letter) args.letter = flag;
    else throw new Error(`one letter at a time, and ${flag} is a second one`);
  }
  return args;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const letter = () => { if (!args.letter) throw new Error(`${args.command} needs a letter`); return readJson(args.letter); };
  const text = () => { if (!args.text) throw new Error(`${args.command} needs --text <file>`); return readFileSync(args.text, "utf8"); };
  if (args.command === "new") return console.log(JSON.stringify(emptyLetter(), null, 2));
  if (args.command === "diagram") return console.log(shortDiagram());
  if (args.command === "text") return process.stdout.write(textOf(letter()));
  if (args.command === "check") {
    const found = checkAll(letter(), { text: args.text && text(), heard: args.heard });
    console.log([...lines(found), `${found.errors.length} wrong, ${found.notes.length} to look at.`].join("\n"));
    process.exitCode = found.errors.length ? 1 : 0;
    return;
  }
  if (args.command === "packet") { const l = letter(), t = text(); return console.log(packetOf(l, t, checkAll(l, { text: t, heard: args.heard }))); }
  if (args.command === "answers") {
    if (!args.answer) throw new Error("answers needs --answer <file>");
    const { answered, left } = answersIn(letter(), readFileSync(args.answer, "utf8"));
    console.log([`answered by id: ${answered.join(", ") || "none"}`, ...left.map((l) => `no answer names ${l.id} (${l.needed}): ${l.what}`)].join("\n"));
    return;
  }
  if (args.command === "decide") {
    const { said, found } = decide(letter(), text(), args);
    if (args.dry) return console.log(JSON.stringify(said, null, 2));
    const { leaves, missing_cause } = said.line.outcomes;
    const n = said.line.rule?.leaves;
    const why = readJson(MODEL_DOC).decisions.find((d) => d.name === "leaves").logic.rules[n - 1]?.when ?? "the engine did not answer";
    const doubts = doubtsOf(said.line.answers);
    console.log([...lines(found), ...doubts, `${leaves} · what is missing: ${missing_cause} · rule ${n ?? "failure"}: ${why}`, MEANS[leaves] ?? "", leaves === "send" && doubts.length ? "Tell the person the doubt above with the letter. It is the engine's, and it names no word." : "", `run ${said.line.id}`].filter(Boolean).join("\n"));
    return;
  }
  console.log("usage: letter.mjs new | check | text | packet | decide | answers | diagram");
  process.exitCode = args.command ? 2 : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(); } catch (error) { console.error(`letter: ${error.message}`); process.exitCode = 1; }
}
