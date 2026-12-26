#!/usr/bin/env node
// keep-posted — whether the companion seat posts a short note to the person now, while it works on a take.
// Guillaume, 2026-12-10 (Episode 587, take 261210184957): the seat goes silent for minutes and then sends one
// long reply. He wants small notes that mark the steps on the way, decided cheaply, in relation to what was
// already said, and not by the seat reflecting on it every turn. The final reply still carries everything.
//
// The model is decisions/keep-posted.dmdf.json. It is run at two moments:
//   the take     mia-listen.mjs calls keepPostedAtWake when a take arrives. The take's readings are found
//                here, by code (the engine answers only noul, choice and score, so it cannot list them), and
//                the model runs once per reading. The wake prints whether to post a note now, each reading,
//                and the note each justifies. The take and the outcomes are kept for the turn's end.
//   a turn's end turn-end.mjs (the Stop hook) calls onStop. With a take of this seat unanswered on its
//                exchange line, the model runs once on the take, with the seat's last message. When it
//                advises a note, the seat is handed an advisory that starts "Not from <the person>".
//
// Each run has two passes. First the model with no answers: its rules 1 and 2 read only numbers the code
// measures (minutes since the last reply or note, notes since the take). When they settle it, the run is
// written to the ledger as the runner returned it, and no engine is asked. Otherwise the engine (or, in
// tests, MIADI_KEEP_POSTED_ANSWERS) answers the four questions, and smcx writes the line.
//
// MIADI_KEEP_POSTED=off (or 0) turns it off at both moments. =on runs the turn's end in any seat; by
// default only the episode's companion seat runs it, as companion-participation.mjs decides.
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, accessSync, constants as fsConstants } from "node:fs";
import { homedir, hostname, tmpdir } from "node:os";
import { delimiter, dirname, isAbsolute, join, resolve } from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { takesAnswered } from "./companion-exchange.mjs";
import { isCompanionSeat, tmuxSeat } from "./companion-participation.mjs";
import { placeKey } from "./companion-place.mjs";
import { companionOfSession, DEFAULT_COMPANION } from "./companions.mjs";
import { mask } from "./compact-gate.mjs";
import { speakerOf } from "./who-spoke.mjs";

export const VERSION = "0.2.0";
const SCRIPT = fileURLToPath(import.meta.url);
export const MODEL_DOC = resolve(dirname(SCRIPT), "..", "decisions", "keep-posted.dmdf.json");
export const LISTEN = resolve(dirname(SCRIPT), "mia-listen.mjs");
export const MAX_READINGS = 4;
export const MIN_READING_WORDS = 25;
export const OPEN_HOURS = 6;
export const NO_REPLY = 9999;
export const WAKE_WORK = "The seat has not started on this take: the listener runs this model as the take arrives.";
// Defaults for the burst bars, used only when the document has none (decisions/keep-posted.dmdf.json says why).
export const BURST_GAP_MINUTES = 5;
export const BURST_MIN = 2;
const NOTE_OUTCOMES = ["answer_now", "acknowledge", "progress"];
const str = (v) => (typeof v === "string" ? v : "");
const clip = (s, n) => (s.length <= n ? s : s.slice(0, n) + " [...]");
const clipEnd = (s, n) => (s.length <= n ? s : "[...] " + s.slice(-n));
const oneLine = (s) => str(s).replace(/\s+/g, " ").trim();
const words = (s) => oneLine(s).split(" ").filter(Boolean).length;

// ---------- switches ----------

const mode = (env) => str(env.MIADI_KEEP_POSTED).trim().toLowerCase();
export const keepPostedOff = (env = process.env) => mode(env) === "off" || mode(env) === "0";
export function turnEndOn(env = process.env, seat = () => tmuxSeat(env)) {
  if (keepPostedOff(env)) return false;
  if (mode(env) === "on" || mode(env) === "1") return true;
  return isCompanionSeat({ tmux: seat().session ?? "", ceremony: str(env.MIADI_MIA_COMPANION_CEREMONY).trim() });
}
export const personName = (env = process.env) => str(env.MIADI_MIA_COMPANION_PERSON_NAME).trim() || "the person";
const Person = (env) => { const n = personName(env); return n[0].toUpperCase() + n.slice(1); };

// ---------- where things are kept ----------

export function stateBase(env = process.env) {
  return env.MIADI_MIA_COMPANION_STATE_DIR || join(env.XDG_STATE_HOME || join(homedir(), ".local", "state"), "miadi-mia-companion");
}
const recordDir = (env) => join(stateBase(env), "keep-posted");
const safe = (s) => String(s).replace(/[^A-Za-z0-9_.-]/g, "").slice(0, 160);
export const recordPath = (env, folder) => join(recordDir(env), safe(placeKey(folder)) + ".json");
export function loadRecord(env, folder) {
  try { return JSON.parse(readFileSync(recordPath(env, folder), "utf8")); } catch { return null; }
}
export function saveRecord(env, record) {
  mkdirSync(recordDir(env), { recursive: true, mode: 0o700 });
  writeFileSync(recordPath(env, record.folder), JSON.stringify(record, null, 2) + "\n", { mode: 0o600 });
}
// `mia-listen heard`: the seat says that a take needs no reply of its own, so no note is advised about it any more. It is
// kept here because the listener's own list of what was heard holds every take a wake gave, answered or not. False when
// this seat holds no such take.
export function takeNeedsNoReply(env, folder, takeId, now = new Date()) {
  const record = loadRecord(env, folder);
  if (!record?.takes?.[takeId]) return false;
  record.takes[takeId].marked_heard_at = now.toISOString();
  saveRecord(env, record);
  return true;
}
// The record of the episode this Claude session is the companion seat of: one record per episode, naming its session.
export function findRecord(env, sessionId) {
  let names = [];
  try { names = readdirSync(recordDir(env)).filter((n) => n.endsWith(".json")); } catch { return null; }
  const found = names.map((n) => { try { return JSON.parse(readFileSync(join(recordDir(env), n), "utf8")); } catch { return null; } })
    .filter((r) => r && r.session_id === sessionId)
    .sort((a, b) => Date.parse(b.updated_at || 0) - Date.parse(a.updated_at || 0));
  return found[0] ?? null;
}
const decisionsDir = (env) => env.MIADI_DECISIONS_DIR || join(env.HOME || homedir(), ".miadi", "decisions");
const actsPath = (env) => env.MIADI_KEEP_POSTED_ACTS || join(decisionsDir(env), "keep-posted.acts.jsonl");
function act(env, line) {
  try {
    mkdirSync(dirname(actsPath(env)), { recursive: true });
    appendFileSync(actsPath(env), JSON.stringify({ at: new Date().toISOString(), keep_posted: VERSION, ...line }) + "\n");
  } catch { /* the record still holds the last run */ }
}
// Where a run is written: MIADI_KEEP_POSTED_LEDGER, else the document's rulings.ledger.
export function ledgerPath(env = process.env, doc = MODEL_DOC) {
  if (env.MIADI_KEEP_POSTED_LEDGER) return env.MIADI_KEEP_POSTED_LEDGER;
  let named = "~/.miadi/decisions/keep-posted.jsonl";
  try { named = JSON.parse(readFileSync(doc, "utf8")).rulings?.ledger || named; } catch {}
  const home = env.HOME || homedir();
  const p = named === "~" || named.startsWith("~/") ? join(home, named.slice(1)) : named;
  return isAbsolute(p) ? p : resolve(dirname(doc), p);
}
export function modelVersion(doc = MODEL_DOC) {
  try { return JSON.parse(readFileSync(doc, "utf8")).settings?.version ?? "?"; } catch { return "?"; }
}
const readJsonl = (path) => {
  if (!path || !existsSync(path)) return [];
  return readFileSync(path, "utf8").split("\n").flatMap((l) => { if (!l.trim()) return []; try { return [JSON.parse(l)]; } catch { return []; } });
};

// ---------- the readings of a take ----------

// A sentence opens a new reading when it turns to another subject or asks for something, and the reading
// before it already holds MIN_READING_WORDS words. Short readings join the one before them. Past MAX_READINGS,
// the two neighbours with the fewest words between them are joined until MAX_READINGS remain.
const TURN = /^(also|and also|another|second(ly)?|third(ly)?|next|then|finally|lastly|besides|one more thing|by the way|on another note|oh and|and then|plus|now)\b/i;
const ASK = /\?|\b(can you|could you|would you|will you|i want|i'd like|i would like|i need|we need|let's|let us|please|make sure|the question is|should (we|i|you))\b/i;
export function readingsOf(text, max = MAX_READINGS) {
  const clean = oneLine(text);
  if (!clean) return [];
  const sentences = (clean.match(/[^.?!]+(?:[.?!]+|$)/g) ?? [clean]).map((s) => s.trim()).filter(Boolean);
  const parts = [];
  for (const s of sentences) {
    if (parts.length && !((TURN.test(s) || ASK.test(s)) && words(parts.at(-1)) >= MIN_READING_WORDS)) parts[parts.length - 1] += " " + s;
    else parts.push(s);
  }
  for (let i = parts.length - 1; i > 0; i--) if (words(parts[i]) < MIN_READING_WORDS) { parts[i - 1] += " " + parts[i]; parts.splice(i, 1); }
  while (parts.length > max) {
    let at = 0, least = Infinity;
    for (let i = 0; i < parts.length - 1; i++) { const n = words(parts[i]) + words(parts[i + 1]); if (n < least) { least = n; at = i; } }
    parts.splice(at, 2, parts[at] + " " + parts[at + 1]);
  }
  return parts;
}
export const gist = (text, n = 16) => { const w = oneLine(text).split(" "); return w.length <= n ? w.join(" ") : w.slice(0, n).join(" ") + "…"; };

// ---------- what was already said ----------

// From the seat's exchange line (miadi.companion-exchange.v1): the minutes since its last reply or note, the
// notes since the take, whether the take is answered, and the last replies as text, newest last.
export function exchangeFacts(lines, { takeId = null, takeAt = null, now = new Date() } = {}) {
  const replies = lines.filter((l) => l && (l.kind === "reply" || l.kind === "walk") && Number.isFinite(Date.parse(l.at)));
  const last = replies.at(-1);
  const minutes = last ? Math.max(0, Math.round((now - Date.parse(last.at)) / 6000) / 10) : NO_REPLY;
  const since = takeAt ? replies.filter((r) => Date.parse(r.at) >= Date.parse(takeAt)) : [];
  const notes = since.filter((r) => !r.answers).length;
  const answered = takeId ? replies.some((r) => takesAnswered(r).includes(takeId)) : false;
  const keep = Math.min(6, Math.max(3, since.length + 1));
  const said = replies.slice(-keep).map((r) => "- " + r.at + ", " + (r.answers ? "the reply to take" + (takesAnswered(r).length > 1 ? "s " : " ") + burstNames(takesAnswered(r)) : "a note") + ": " + clip(oneLine(r.text), 700));
  return { minutes_since_reply: minutes, notes_since_take: notes, answered, said: said.length ? said.join("\n") : "Nothing said yet on this exchange line.", last_reply_at: last?.at ?? null };
}

// ---------- a burst ----------

// Guillaume, 2026-12-10 (Episode 587, take 261210221644): when he sends takes one after another, each read
// alone justified no note, and he needs one acknowledgement that names each take and what was heard. A burst is
// the chain of takes, ending at the newest, each recorded within burst_gap_minutes of the one after it. When
// burst_min of them are unanswered, the run reads the burst as one reading, and rule 3 of 0.2.0 settles it by code.
export function burstBars(doc = MODEL_DOC) {
  try {
    const bars = JSON.parse(readFileSync(doc, "utf8")).bars ?? [];
    const value = (name, fallback) => { const bar = bars.find((b) => b.name === name); return Number.isFinite(bar?.value) ? bar.value : fallback; };
    return { gap: value("burst_gap_minutes", BURST_GAP_MINUTES), min: value("burst_min", BURST_MIN) };
  } catch {
    return { gap: BURST_GAP_MINUTES, min: BURST_MIN };
  }
}
// A take id is when the take was stored, yyMMddHHmmss on the host's clock: enough to measure the time between two takes.
export function takeTime(id) {
  const m = String(id).match(/^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/);
  return m ? Date.UTC(2000 + Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6])) : NaN;
}
const clockOf = (id) => { const m = String(id).match(/^\d{6}(\d{2})(\d{2})(\d{2})$/); return m ? m[1] + ":" + m[2] + ":" + m[3] : "?"; };
// The takes a reply answers on the exchange line, and with the seat's record, those it marked heard: they need no reply.
export const answeredIn = (lines, record = null) => new Set([
  ...lines.filter((l) => (l?.kind === "reply" || l?.kind === "walk") && l.answers).flatMap(takesAnswered),
  ...Object.entries(record?.takes ?? {}).filter(([, t]) => t?.marked_heard_at).map(([id]) => id),
]);
export function burstOf(ids, { answered = new Set(), gap = BURST_GAP_MINUTES } = {}) {
  const sorted = [...new Set(ids)].filter((id) => Number.isFinite(takeTime(id))).sort((a, b) => takeTime(a) - takeTime(b));
  if (!sorted.length) return { takes: [], unanswered: [] };
  const takes = [sorted.at(-1)];
  for (let i = sorted.length - 2; i >= 0 && takeTime(takes[0]) - takeTime(sorted[i]) <= gap * 60_000; i--) takes.unshift(sorted[i]);
  return { takes, unanswered: takes.filter((id) => !answered.has(id)) };
}
// The burst as one reading: each take with its id, when it was recorded, whether it is answered, and its words.
export function burstReading(burst, answered, texts) {
  return burst.takes.map((id) => "take " + id + " (recorded " + clockOf(id) + ", " + (answered.has(id) ? "answered" : "not answered yet") + "): " + (clip(oneLine(texts[id]), 600) || "its text is not on this host")).join("\n");
}
const burstTake = (burst, texts) => burst.takes.map((id) => "[take " + id + "]\n" + (str(texts[id]).trim() || "-")).join("\n\n");
const burstNames = (ids) => ids.length < 2 ? ids.join("") : ids.slice(0, -1).join(", ") + " and " + ids.at(-1);

// ---------- the run ----------

function onPath(name, env) {
  if (name.includes("/")) return existsSync(name) ? name : null;
  for (const dir of str(env.PATH).split(delimiter)) {
    if (!dir) continue;
    try { accessSync(join(dir, name), fsConstants.X_OK); return join(dir, name); } catch {}
  }
  return null;
}
// The engine's key from the environment, else one line of ~/.env (TYPESAFE_ENV_FILE), read and never printed.
function withKey(env) {
  if (env.JEV_AI_API_KEY) return env;
  try {
    const found = readFileSync(env.TYPESAFE_ENV_FILE || join(homedir(), ".env"), "utf8").split("\n").map((l) => l.match(/^\s*(?:export\s+)?JEV_AI_API_KEY\s*=\s*["']?([^"'\s#]+)/)).find(Boolean);
    if (found) return { ...env, JEV_AI_API_KEY: found[1] };
  } catch {}
  return env;
}
function run(cmd, args, env, timeoutMs) {
  return new Promise((done) => {
    let stdout = "", stderr = "", timer = null, settled = false;
    const end = (r) => { if (settled) return; settled = true; clearTimeout(timer); done({ stdout, stderr, ...r }); };
    let child;
    try { child = spawn(cmd, args, { env, stdio: ["ignore", "pipe", "pipe"] }); } catch (error) { end({ code: null, error: error.message }); return; }
    child.stdout.on("data", (d) => { stdout += d; });
    child.stderr.on("data", (d) => { stderr += d; });
    child.on("error", (error) => end({ code: null, error: error.message }));
    child.on("close", (code) => end({ code }));
    timer = setTimeout(() => { try { child.kill("SIGTERM"); } catch {} end({ code: null, error: "no answer in " + Math.round(timeoutMs / 1000) + " s" }); }, timeoutMs);
  });
}
const parse = (s) => { try { return JSON.parse(s); } catch { return null; } };
const resultOf = (j) => j?.run?.results?.find((x) => x.decision === "keep_posted") ?? null;
function appendLine(path, line) {
  mkdirSync(dirname(path), { recursive: true });
  const before = existsSync(path) ? readFileSync(path, "utf8") : "";
  appendFileSync(path, (before && !before.endsWith("\n") ? "\n" : "") + JSON.stringify(line) + "\n");
}

// One run of the model, in two passes. values: moment, readings_count, minutes_since_reply, notes_since_take, burst_takes (1 when absent).
// texts: reading, take, said, work. Each pass resolves { outcome, id, rule, by: "code" | "engine" | "answers",
// ledger }, or { outcome: null, why }.
function prepare({ values, texts, subject, by, doc }) {
  const dir = mkdtempSync(join(tmpdir(), "keep-posted-"));
  const files = ["reading", "take", "said", "work"].map((k) => { const f = join(dir, k + ".txt"); writeFileSync(f, str(texts?.[k]).trim() || "-", { mode: 0o600 }); return k + "=@" + f; });
  const v = { burst_takes: 1, ...values };
  const numbers = ["moment", "readings_count", "minutes_since_reply", "notes_since_take", "burst_takes"].map((k) => k + "=" + v[k]);
  return { dir, common: ["--doc", doc, "decide", ...files, ...numbers, "--subject", subject, "--by", by || "keep-posted " + hostname(), "--json"] };
}
const lastLine = (s) => str(s).split("\n").filter(Boolean).at(-1);

// The first pass, synchronous: the tables with no answers. Only a rule that reads numbers alone can settle it
// (rules 1 and 2 of 0.1.0). A settled run is written to the ledger as the runner returned it. { settled: false }
// when the engine is needed.
export function codePass({ values, texts, subject, by, env = process.env, doc = MODEL_DOC }) {
  const smcx = onPath(env.MIADI_SMCX || "smcx", env);
  if (!smcx) return { outcome: null, why: "smcx is not on PATH" };
  let dir = "";
  try {
    const p = prepare({ values, texts, subject, by, doc });
    dir = p.dir;
    const code = join(dir, "code.json");
    writeFileSync(code, JSON.stringify({ answers: {}, model: "code rules, no engine asked" }), { mode: 0o600 });
    const r = spawnSync(smcx, [...p.common, "--answers", code, "--ledger", "/dev/null"], { encoding: "utf8", env, timeout: 30_000, maxBuffer: 16 << 20 });
    const j = parse(r.stdout);
    if (!j) return { outcome: null, why: clip(oneLine(r.error?.message || lastLine(r.stderr) || "exit " + r.status), 300) };
    if (j.refused) return { outcome: null, why: clip(oneLine(j.refused), 300) };
    const res = resultOf(j);
    if (res?.status === "decided" && res.outcome && j.line) {
      const ledger = ledgerPath(env, doc);
      appendLine(ledger, j.line);
      return { settled: true, outcome: res.outcome, id: j.line.id, rule: res.rule ?? null, by: "code", ledger };
    }
    return { settled: false };
  } catch (error) {
    return { outcome: null, why: clip(oneLine(error?.message ?? String(error)), 300) };
  } finally {
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
}

// The second pass: the engine (or MIADI_KEEP_POSTED_ANSWERS, in tests) answers the four questions, and smcx
// writes the line. Its process starts before this returns, so it runs while the caller does other work.
export async function enginePass({ values, texts, subject, by, env = process.env, doc = MODEL_DOC, timeoutMs = 60_000 }) {
  const smcx = onPath(env.MIADI_SMCX || "smcx", env);
  if (!smcx) return { outcome: null, why: "smcx is not on PATH" };
  let dir = "";
  try {
    const p = prepare({ values, texts, subject, by, doc });
    dir = p.dir;
    const args = [...p.common];
    if (env.MIADI_KEEP_POSTED_LEDGER) args.push("--ledger", env.MIADI_KEEP_POSTED_LEDGER);
    if (env.MIADI_KEEP_POSTED_ANSWERS) args.push("--answers", env.MIADI_KEEP_POSTED_ANSWERS);
    const r = await run(smcx, args, env.MIADI_KEEP_POSTED_ANSWERS ? env : withKey(env), timeoutMs);
    const j = parse(r.stdout);
    const res = resultOf(j);
    if (res?.status === "decided" && res.outcome) return { outcome: res.outcome, id: j.line?.id ?? null, rule: res.rule ?? null, by: env.MIADI_KEEP_POSTED_ANSWERS ? "answers" : "engine", ledger: j.ledger ?? null };
    const why = j?.refused || res?.message || r.error || lastLine(r.stderr) || "exit " + r.code;
    return { outcome: null, id: j?.line?.id ?? null, why: clip(oneLine(why), 300) };
  } catch (error) {
    return { outcome: null, why: clip(oneLine(error?.message ?? String(error)), 300) };
  } finally {
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
}

export async function decide(opts) {
  const code = codePass(opts);
  if (code.settled || code.why) return code;
  return enginePass(opts);
}

// ---------- at the take ----------

const NOTE = {
  answer_now: () => "answer it in one or two sentences, now.",
  acknowledge: (g) => 'say you heard it and what you do first, e.g. "Heard: “' + g + '”. I am starting on it, and the full reply follows."',
  progress: () => "say in one or two sentences what the last step settled.",
};
const RULING = (file) => "add a ruling beside the run in " + file + ': {"kind": "ruling", "decision_id": "<that id>", "outcome": "<answer_now|acknowledge|progress|hold>", "decided_by": "<seat>", "words": "<why>", "at": "<ISO time>"}.';
const tildeOf = (p, env) => { const h = env.HOME || homedir(); return p.startsWith(h + "/") ? "~" + p.slice(h.length) : p; };

export function wakeLines({ take, readings, runs, episodeRoot, env = process.env, version = modelVersion() }) {
  const head = "Keep-posted (keep-posted " + version + ")";
  if (runs.length && runs.every((r) => !r.outcome && r.why === runs[0].why)) return [head + ": not run (" + runs[0].why + ").", ""];
  const posting = runs.filter((r) => NOTE_OUTCOMES.includes(r.outcome)).length;
  const lines = [posting
    ? head + ": post a note now. " + posting + " of " + readings.length + " reading" + (readings.length > 1 ? "s" : "") + " justif" + (posting > 1 ? "y" : "ies") + " one. A note marks a step on the way, and the final reply still carries everything."
    : head + ": no note now. " + (readings.length > 1 ? "None of the " + readings.length + " readings justifies" : "The take's one reading does not justify") + " one before the reply."];
  readings.forEach((reading, i) => {
    const r = runs[i] ?? {};
    const how = r.outcome ? r.outcome + " (" + (r.id ?? "no id") + (r.rule ? ", rule " + r.rule : "") + (r.by === "code" ? ", by code" : "") + ")" : "not decided (" + (r.why ?? "no answer") + ")";
    lines.push("  " + (i + 1) + '. "' + gist(reading) + '" → ' + how + (NOTE[r.outcome] ? ". Note: " + NOTE[r.outcome](gist(reading, 10)) : "."));
  });
  if (posting) {
    lines.push("  A note carries no take id, and one note can carry several readings: node \"" + LISTEN + "\" reply --episode \"" + episodeRoot + "\" <<'MIA' … MIA");
    lines.push("  When you do otherwise, " + RULING(tildeOf(ledgerPath(env), env)));
  }
  lines.push("");
  return lines;
}

// The wake's lines for a burst: one acknowledgement naming each take and what was heard in it.
export function burstLines({ burst, answered, texts, run, episodeRoot, env = process.env, version = modelVersion(), gap = BURST_GAP_MINUTES }) {
  const head = "Keep-posted (keep-posted " + version + ")";
  if (!run.outcome) return [head + ": not run (" + (run.why ?? "no answer") + ").", ""];
  const how = run.outcome + " (" + (run.id ?? "no id") + (run.rule ? ", rule " + run.rule : "") + (run.by === "code" ? ", by code" : "") + ")";
  const n = burst.takes.length;
  if (!NOTE_OUTCOMES.includes(run.outcome)) return [head + ": no note now for the " + n + " takes that came in a row → " + how + ".", ""];
  const lines = [head + ": post one acknowledgement now. " + n + " takes came in a row, each within " + gap + " minutes of the one before, and " + burst.unanswered.length + " " + (burst.unanswered.length === 1 ? "is" : "are") + " unanswered → " + how + ". Name each take and what you heard in it. The full reply still carries everything."];
  for (const id of burst.takes) lines.push("  take " + id + " (" + clockOf(id) + ", " + (answered.has(id) ? "answered" : "not answered yet") + '): "' + gist(texts[id] || "its text is not on this host", 14) + '"');
  lines.push('  e.g. "Heard your ' + n + " takes: " + burst.takes.map((id) => clockOf(id).slice(0, 5) + ", <what you heard>").join("; ") + '. I am starting on them, and the full reply follows."');
  lines.push("  A note carries no take id: node \"" + LISTEN + "\" reply --episode \"" + episodeRoot + "\" <<'MIA' … MIA");
  lines.push("  When you do otherwise, " + RULING(tildeOf(ledgerPath(env), env)));
  lines.push("");
  return lines;
}

// At the wake. The code pass runs once per take: its rules read only numbers, the same for every reading. When it
// does not settle, one engine run per reading starts at once, so the runs go on while the listener runs the
// next-act model. Resolves { [takeId]: lines } for the wake, and keeps the takes and their outcomes in the
// episode's record for the turn's end. Never throws.
export function keepPostedAtWake({ episode, takes, exchange = null, sessionId = "", by = "", env = process.env, now = () => new Date(), passes = {}, doc = MODEL_DOC }) {
  try {
    if (!takes?.length || keepPostedOff(env) || !existsSync(doc)) return Promise.resolve({});
    const code = passes.code ?? codePass, engine = passes.engine ?? enginePass;
    const said = readJsonl(exchange);
    const facts = exchangeFacts(said, { now: now() });
    const number = episode?.number ?? (str(episode?.folder).match(/(?:^|-)episode-0*(\d+)(?:-|$)/)?.[1] ?? null);
    const ep = number ? " · episode " + number : "";
    // A burst: the takes of this wake and the takes heard before it that came in a row with them. With burst_min of
    // them unanswered, one run reads them together, and the takes of this wake it covers are not read alone.
    const prior = loadRecord(env, episode.folder);
    const bars = burstBars(doc);
    const answered = answeredIn(said, prior);
    const burst = burstOf([...Object.keys(prior?.takes ?? {}), ...takes.map((t) => t.takeId)], { answered, gap: bars.gap });
    const covered = takes.filter((t) => burst.takes.includes(t.takeId) && str(t?.english?.text).trim());
    let together = null;
    if (burst.unanswered.length >= bars.min && covered.length) {
      const textOf = (id) => {
        const inWake = takes.find((t) => t.takeId === id);
        if (inWake) return str(inWake.english?.text).trim();
        try { return prior?.takes?.[id]?.transcript ? readFileSync(join(episode.root, prior.takes[id].transcript), "utf8").trim() : ""; } catch { return ""; }
      };
      const texts = Object.fromEntries(burst.takes.map((id) => [id, textOf(id)]));
      const values = { moment: "take", readings_count: burst.takes.length, minutes_since_reply: facts.minutes_since_reply, notes_since_take: 0, burst_takes: burst.unanswered.length };
      const first = code({ values, texts: { reading: burstReading(burst, answered, texts), take: burstTake(burst, texts), said: facts.said, work: WAKE_WORK }, subject: "burst of " + burst.takes.length + " takes " + burst.takes.join(" ") + ep, by, env, doc });
      // A later model may not settle a burst by code: then each take is read alone, as before.
      if (first.settled || first.why) together = { burst, texts, run: first, ids: new Set(covered.map((t) => t.takeId)) };
    }
    const jobs = takes.map((take) => {
      const text = str(take?.english?.text).trim();
      if (!text) return Promise.resolve(null);
      if (together?.ids.has(take.takeId)) return Promise.resolve({ take, readings: [text], runs: [together.run], burst: together });
      const readings = readingsOf(text);
      const values = { moment: "take", readings_count: readings.length, minutes_since_reply: facts.minutes_since_reply, notes_since_take: 0 };
      const first = code({ values, texts: { reading: readings.join("\n\n"), take: text, said: facts.said, work: WAKE_WORK }, subject: "take " + take.takeId + " · its " + readings.length + " reading" + (readings.length > 1 ? "s" : "") + ep, by, env, doc });
      if (first.settled || first.why) return Promise.resolve({ take, readings, runs: readings.map(() => first) });
      return Promise.all(readings.map((reading, i) => engine({
        values, texts: { reading, take: text, said: facts.said, work: WAKE_WORK },
        subject: "take " + take.takeId + " · reading " + (i + 1) + " of " + readings.length + ep, by, env, doc,
      }))).then((runs) => ({ take, readings, runs }));
    });
    return Promise.all(jobs).then((all) => {
      const done = all.filter(Boolean);
      const record = loadRecord(env, episode.folder) ?? { folder: episode.folder, takes: {} };
      Object.assign(record, { folder: episode.folder, episode_root: episode.root, exchange: exchange ?? record.exchange ?? null, session_id: sessionId || record.session_id || null, updated_at: now().toISOString() });
      record.takes ??= {};
      const out = {};
      const last = together ? done.filter((d) => d.burst).at(-1)?.take.takeId : null;
      for (const { take, readings, runs, burst: b } of done) {
        record.takes[take.takeId] = {
          heard_at: now().toISOString(),
          transcript: take.english?.relativePath ?? null,
          readings: runs.map((r, i) => ({ gist: gist(readings[i], 10), outcome: r.outcome ?? null, decision_id: r.id ?? null, rule: r.rule ?? null, by: r.by ?? null, ...(r.why ? { why: r.why } : {}), ...(b ? { burst: b.burst.takes } : {}) })),
        };
        if (!b) {
          out[take.takeId] = wakeLines({ take, readings, runs, episodeRoot: episode.root, env, version: modelVersion(doc) });
          act(env, { moment: "take", take: take.takeId, episode: episode.folder, readings: runs.map((r) => ({ id: r.id ?? null, outcome: r.outcome ?? null, by: r.by ?? null })) });
        } else if (take.takeId === last) {
          out[take.takeId] = burstLines({ ...b, answered, episodeRoot: episode.root, env, version: modelVersion(doc), gap: bars.gap });
          act(env, { moment: "take", take: take.takeId, burst: b.burst.takes, episode: episode.folder, readings: [{ id: b.run.id ?? null, outcome: b.run.outcome ?? null, by: b.run.by ?? null }] });
        } else {
          out[take.takeId] = ["Keep-posted (keep-posted " + modelVersion(doc) + "): take " + take.takeId + " is one of the " + b.burst.takes.length + " takes that came in a row, read together after take " + last + ".", ""];
        }
      }
      const ids = Object.keys(record.takes).sort((a, b) => Date.parse(record.takes[a].heard_at) - Date.parse(record.takes[b].heard_at));
      for (const id of ids.slice(0, Math.max(0, ids.length - 12))) delete record.takes[id];
      try { saveRecord(env, record); } catch { /* the wake still carries the answer */ }
      return out;
    }).catch((error) => notRun(takes, error));
  } catch (error) {
    return Promise.resolve(notRun(takes, error));
  }
}
const notRun = (takes, error) => Object.fromEntries(takes.map((t) => [t.takeId, ["Keep-posted: not run (" + clip(oneLine(error?.message ?? String(error)), 200) + ").", ""]]));

// ---------- at a turn's end ----------

// The take this seat heard last, has not answered on its exchange line and has not marked heard, within OPEN_HOURS.
export function openTake(record, lines, now = new Date()) {
  const answered = answeredIn(lines, record);
  const open = Object.entries(record?.takes ?? {})
    .filter(([id, t]) => !answered.has(id) && now - Date.parse(t.heard_at) < OPEN_HOURS * 3600_000)
    .sort((a, b) => Date.parse(b[1].heard_at) - Date.parse(a[1].heard_at));
  return open.length ? { id: open[0][0], ...open[0][1] } : null;
}

export function advisoryText({ env = process.env, run, outcome, take, facts, episodeRoot, version = modelVersion(), burst = null }) {
  const speaker = speakerOf(episodeRoot, take, { env }); // who recorded it, when two people talk here
  const to = !speaker ? personName(env) : speaker.unsigned ? "whoever recorded it" : speaker.name;
  const what = {
    progress: "say in one or two sentences what your last step settled or found, as a step on the way to the reply.",
    answer_now: "answer, in one or two sentences, the reading that can be answered now.",
    acknowledge: burst?.length > 1
      ? "say that you heard takes " + burstNames(burst) + ", which came in a row, and in a line each what you heard in it."
      : "say that you heard the take and what you are doing on it.",
  }[outcome];
  const minutes = facts.minutes_since_reply >= NO_REPLY ? "no reply or note on the exchange line yet" : facts.minutes_since_reply + " minutes since your last reply or note";
  return [
    "Not from " + Person(env) + ". This is an advisory from the keep-posted decision model (keep-posted " + version + ", run " + (run.id ?? "not recorded") + (run.rule ? ", rule " + run.rule : "") + "), which the plugin's Stop hook ran because your turn ended while take " + take + " is unanswered: " + minutes + ", " + facts.notes_since_take + " note" + (facts.notes_since_take === 1 ? "" : "s") + " since the take.",
    "",
    "It advises a short note to " + to + " now (" + outcome + "): " + what + " A note is not a status report, and the final reply still carries everything. Post it with no take id:",
    "  node \"" + LISTEN + "\" reply --episode \"" + episodeRoot + "\" <<'MIA'",
    "  <the note>",
    "  MIA",
    "If you judge that no note is due, post nothing and " + RULING(tildeOf(ledgerPath(env), env)),
  ].join("\n");
}

const seatBy = (env, seat) => [(companionOfSession(seat.session) ?? DEFAULT_COMPANION).id + "-companion " + hostname(), seat.session ? "tmux " + seat.session : "", env.CLAUDE_CODE_SESSION_ID ? "claude " + env.CLAUDE_CODE_SESSION_ID : ""].filter(Boolean).join(" · ");

// The Stop hook's half. Resolves { advisory, outcome, run } when a note is advised, else { outcome? }. Never blocks
// twice in a row: after a block (stop_hook_active) it only notes whether the advised note went out.
export async function onStop(input, deps = {}) {
  const env = deps.env ?? process.env;
  const sid = str(input?.session_id);
  if (!sid) return {};
  const seat = deps.seat ?? (() => tmuxSeat(env));
  if (!turnEndOn(env, seat)) return {};
  const now = deps.now ? deps.now() : new Date();
  const record = findRecord(env, sid);
  if (!record) return {};
  const lines = readJsonl(record.exchange);
  if (input.stop_hook_active) {
    const p = record.pending;
    if (p) {
      const posted = lines.some((l) => (l?.kind === "reply" || l?.kind === "walk") && !l.answers && Date.parse(l.at) >= Date.parse(p.advised_at));
      act(env, { session_id: sid, decision_id: p.decision_id, take: p.take, act: posted ? "note-posted" : "note-not-posted" });
      record.last_advice = { ...p, posted };
      delete record.pending;
      saveRecord(env, record);
    }
    return {};
  }
  if (!record.exchange || !existsSync(record.exchange)) return {};
  const open = openTake(record, lines, now);
  if (!open) return {};
  const takeLine = lines.find((l) => l?.kind === "take" && l.item_id === open.id);
  const facts = exchangeFacts(lines, { takeId: open.id, takeAt: takeLine?.at || open.heard_at, now });
  let takeText = "";
  try { if (open.transcript) takeText = readFileSync(join(record.episode_root, open.transcript), "utf8").trim(); } catch {}
  const readings = takeText ? readingsOf(takeText) : [];
  const reading = readings.length
    ? readings.map((r, i) => (i + 1) + ". " + r + " (when the take arrived: " + (open.readings?.[i]?.outcome ?? "not decided") + ")").join("\n")
    : (open.readings ?? []).map((r, i) => (i + 1) + ". " + r.gist + " (when the take arrived: " + (r.outcome ?? "not decided") + ")").join("\n") || "-";
  // The open take in a burst with burst_min unanswered: the run reads the burst first, and the note names each take.
  const bars = burstBars(deps.doc ?? MODEL_DOC);
  const answered = answeredIn(lines, record);
  const burst = burstOf(Object.keys(record.takes ?? {}), { answered, gap: bars.gap });
  const inBurst = burst.takes.includes(open.id) && burst.unanswered.length >= bars.min;
  const texts = {};
  if (inBurst) for (const id of burst.takes) { try { texts[id] = id === open.id ? takeText : readFileSync(join(record.episode_root, record.takes[id].transcript), "utf8").trim(); } catch { texts[id] = ""; } }
  const s = seat();
  const run = await (deps.decide ?? decide)({
    values: { moment: "turn_end", readings_count: readings.length || (open.readings ?? []).length || 1, minutes_since_reply: facts.minutes_since_reply, notes_since_take: facts.notes_since_take, burst_takes: inBurst ? burst.unanswered.length : 1 },
    texts: {
      reading: inBurst ? burstReading(burst, answered, texts) + "\n\nThe open take, " + open.id + ":\n" + reading : reading,
      take: inBurst ? burstTake(burst, texts) : takeText || "-",
      said: facts.said, work: mask(clipEnd(str(input.last_assistant_message).trim(), 3000)) || "-",
    },
    subject: "turn end · take " + open.id + (inBurst ? " · burst of " + burst.takes.length : "") + (record.folder ? " · " + record.folder.replace(/^.*?(episode-\d+).*$/, "$1") : ""),
    by: seatBy(env, s), env,
  });
  const outcome = run.outcome ?? "hold";
  record.last_run = { at: now.toISOString(), take: open.id, decision_id: run.id ?? null, outcome, decided: Boolean(run.outcome), by: run.by ?? null, why: run.why ?? null };
  act(env, { session_id: sid, moment: "turn_end", take: open.id, decision_id: run.id ?? null, outcome, decided: Boolean(run.outcome), by: run.by ?? null, why: run.why, minutes_since_reply: facts.minutes_since_reply, notes_since_take: facts.notes_since_take });
  if (!NOTE_OUTCOMES.includes(outcome)) { saveRecord(env, record); return { outcome, run }; }
  record.pending = { decision_id: run.id ?? null, take: open.id, outcome, advised_at: now.toISOString() };
  saveRecord(env, record);
  return { advisory: advisoryText({ env, run, outcome, take: open.id, facts, episodeRoot: record.episode_root, burst: inBurst ? burst.unanswered : null }), outcome, run };
}
