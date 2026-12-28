#!/usr/bin/env node
// compact-gate — a companion seat compacts itself at a boundary it chooses, and is given back what it
// wrote about its work. Guillaume, 2026-12-10 (Episode 587, take 261210143146): the when-to-compact
// decision model exists and nothing runs it, and the model that compacts flattens the whole
// conversation. So the seat asks the model at the end of each turn, writes a continuity note when the
// model says its state is not on disk, types /compact itself when the pane is free, and the note
// comes back as context after the compaction.
//
//   stop           Stop hook. Measures how full the context is, against the point where Claude Code
//                  would compact on its own. Below the model's may_at bar it ends there: no engine
//                  call. Above it, runs decisions/when-to-compact.dmdf.json with smcx decide on three
//                  texts read from the transcript (the person's last request, the work before it, the
//                  last turn) and records the run. context_used_pct goes to the tables only.
//                  write_state_then_compact: answers {"decision":"block"} so the seat writes the note
//                  before it stops, never when stop_hook_active (no loop). The next Stop starts the
//                  typer once the note is on disk. compact_now: writes the facts note and starts the
//                  typer. not_yet, finish_step_first, and a run with no outcome: nothing.
//   tool-batch     PostToolBatch hook: between two model calls of a turn. /compact cannot be typed while a turn
//                  runs, so above the model's mid_turn_at bar the seat is handed one sentence, once for each
//                  crossing: write your state, end the turn. It asks no engine. The next Stop runs the model as
//                  always and uses that note, so it asks for no second one, and a compaction that Claude Code
//                  starts on its own gives the note back too.
//   session-start  SessionStart hook, matcher compact. Gives the compacted seat its note, once.
//   type           The typer, started detached by stop. Waits until the pane guard answers clear,
//                  types "/compact <argument naming the note>" in small chunks, checks the input box
//                  holds exactly that, presses Enter, reads the pane back for "Compacting conversation".
//                  A screen with no input box is waited out, never read as an empty box. While the usage
//                  limit holds it waits for the reset and then sends. One typer per seat at a time.
//   context        Prints the measure: node compact-gate.mjs context --transcript <jsonl> [--pane %N]
//
// Only the episode's companion seat runs it (tmux session *-mia-companion, or a ceremony named at
// launch), as companion-participation.mjs decides. MIADI_COMPACT_GATE=on runs it in any seat, =off in none.
//
// Facts measured on gaia, Claude Code 2.1.341, 2026-12-10 (PROGRESS of lane compact-gate, Episode 587):
// - Claude Code compacts on its own about 33,000 tokens under its auto-compact window: preTokens
//   116,751 with CLAUDE_CODE_AUTO_COMPACT_WINDOW=150000, about 367,000 on the 400,000 window every
//   seat on gaia has compacted against since 2026-12-02, about 967,000 on 1,000,000 before.
// - The pane prints "N% until auto-compact" near that point: 6% at 109,393 tokens of 116,751.
//   It is Claude Code's own figure, so it is read first when the pane shows it.
// - The tokens in use are input + cache_creation + cache_read of the last main-chain assistant
//   message: the statusline's used_percentage (tokens over the window) matched it to the token.
// - A PreCompact hook cannot add instructions to the compaction (its hookSpecificOutput is refused).
//   The /compact argument reaches the compaction as custom_instructions, so the note is named there,
//   kept short (a long one sent at once arrived as pasted text on 2026-12-07), and given back after.
import { appendFileSync, closeSync, existsSync, fstatSync, mkdirSync, openSync, readFileSync, readSync, realpathSync, statSync, unlinkSync, writeFileSync, accessSync, constants as fsConstants } from "node:fs";
import { homedir, hostname, tmpdir } from "node:os";
import { basename, delimiter, dirname, join, resolve } from "node:path";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { isCompanionSeat, tmuxSeat } from "./companion-participation.mjs";
import { companionOfSession, DEFAULT_COMPANION } from "./companions.mjs";

export const VERSION = "0.2.0";
const SCRIPT = fileURLToPath(import.meta.url);
export const MODEL_DOC = resolve(dirname(SCRIPT), "..", "decisions", "when-to-compact.dmdf.json");
export const AUTO_BUFFER = 33_000;
export const DEFAULT_WINDOW = 400_000;
export const CHUNK = 12;
const str = (v) => (typeof v === "string" ? v : "");

// ---------- where things are kept ----------

export function stateDir(env = process.env) {
  const base = env.MIADI_MIA_COMPANION_STATE_DIR || join(env.XDG_STATE_HOME || join(homedir(), ".local", "state"), "miadi-mia-companion");
  return join(base, "compact-gate");
}
const actsPath = (env) => env.MIADI_COMPACT_GATE_ACTS || join(homedir(), ".miadi", "decisions", "when-to-compact.acts.jsonl");
const guardPath = (env) => env.MIADI_PANE_GUARD || "/usr/lib/miadi-tide/pane-write-guard.sh";
const safeId = (id) => String(id).replace(/[^A-Za-z0-9_-]/g, "").slice(0, 64);

export function loadState(sid, env = process.env) {
  try { return JSON.parse(readFileSync(join(stateDir(env), safeId(sid) + ".json"), "utf8")); } catch { return { session_id: sid }; }
}
export function saveState(state, env = process.env) {
  mkdirSync(stateDir(env), { recursive: true, mode: 0o700 });
  writeFileSync(join(stateDir(env), safeId(state.session_id) + ".json"), JSON.stringify(state, null, 2) + "\n", { mode: 0o600 });
}
function act(env, line) {
  try {
    mkdirSync(dirname(actsPath(env)), { recursive: true });
    appendFileSync(actsPath(env), JSON.stringify({ at: new Date().toISOString(), gate: VERSION, ...line }) + "\n");
  } catch { /* the state file still holds it */ }
}
const stamp = (d = new Date()) => d.toISOString().replace(/[-:T]/g, "").slice(2, 12);
export function notePath(sid, env = process.env, d = new Date()) {
  return join(stateDir(env), safeId(sid).slice(0, 8) + "-" + stamp(d) + ".md");
}
const tilde = (p) => (p.startsWith(homedir() + "/") ? "~" + p.slice(homedir().length) : p);

// ---------- the model's bars, read by code ----------

export function bars(doc = MODEL_DOC) {
  const def = JSON.parse(readFileSync(doc, "utf8"));
  const b = Object.fromEntries((def.bars ?? []).map((x) => [x.name, x.value]));
  const compact = (def.decisions ?? []).find((d) => d.name === "compact");
  return { yes_at: b.yes_at, may_at: b.may_at, mid_turn_at: b.mid_turn_at, must_at: b.must_at, failure: compact?.logic?.failure?.then ?? "finish_step_first", version: def.settings?.version };
}

// ---------- the seat ----------

export function gateOn(env = process.env, seat = () => tmuxSeat(env)) {
  const mode = str(env.MIADI_COMPACT_GATE).toLowerCase();
  if (mode === "off" || mode === "0") return false;
  if (mode === "on" || mode === "1") return true;
  return isCompanionSeat({ tmux: seat().session ?? "", ceremony: str(env.MIADI_MIA_COMPANION_CEREMONY).trim() });
}

// ---------- the transcript ----------

// The last bytes of a transcript, as entries in order. The first line of the window may be cut: it is dropped.
export function readTail(path, bytes = 8 << 20) {
  let fd;
  try {
    fd = openSync(path, "r");
    const size = fstatSync(fd).size;
    const start = Math.max(0, size - bytes);
    const buf = Buffer.alloc(size - start);
    readSync(fd, buf, 0, buf.length, start);
    const lines = buf.toString("utf8").split("\n");
    if (start > 0) lines.shift();
    const out = [];
    for (const l of lines) { if (!l.trim()) continue; try { out.push(JSON.parse(l)); } catch {} }
    return out;
  } catch { return []; } finally { if (fd !== undefined) closeSync(fd); }
}

const main = (e) => e && !e.isSidechain;
export function lastUsage(entries) {
  for (let i = entries.length - 1; i >= 0; i--) {
    const e = entries[i];
    if (e?.type === "system" && e.subtype === "compact_boundary") return null; // nothing measured since the last compaction
    const u = e?.message?.usage;
    if (main(e) && e.type === "assistant" && u && e.message.model !== "<synthetic>") {
      return { tokens: (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0), model: e.message.model, at: e.timestamp };
    }
  }
  return null;
}
export function lastAutoBoundary(entries) {
  for (let i = entries.length - 1; i >= 0; i--) {
    const e = entries[i];
    if (e?.type === "system" && e.subtype === "compact_boundary" && e.compactMetadata?.trigger === "auto" && Number(e.compactMetadata.preTokens) > 0) return Number(e.compactMetadata.preTokens);
  }
  return null;
}
// Claude Code's own readout, from the pane: "N% until auto-compact", or "auto-compact next". Only the
// status furniture is read: the right-aligned lines just above the input box and the lines under it,
// never the conversation, which can quote the same words.
export function paneReadout(text) {
  const lines = str(text).split("\n");
  const rules = [];
  lines.forEach((l, i) => { if (/[─━]{10,}/.test(l)) rules.push(i); });
  if (rules.length < 2) return null;
  const top = rules.at(-2);
  const furniture = [...lines.slice(Math.max(0, top - 2), top).filter((l) => /^\s{20,}\S/.test(l)), ...lines.slice(rules.at(-1) + 1)];
  for (const l of furniture) {
    if (/auto-compact next/i.test(l)) return 100;
    const m = l.match(/(\d{1,3})% until auto-compact/i);
    if (m) return Math.max(0, Math.min(100, 100 - Number(m[1])));
  }
  return null;
}
// How full the context is, from 0 to 100, against the point where Claude Code would compact on its own.
export function measure({ entries = [], paneText = "", env = process.env } = {}) {
  const usage = lastUsage(entries);
  const tokens = usage?.tokens ?? null;
  const readout = paneReadout(paneText);
  if (readout !== null) return { pct: readout, tokens, trigger: null, source: "pane" };
  if (tokens === null) return { pct: null, tokens: null, trigger: null, source: "none" };
  let trigger = null, source = "";
  const envWindow = Number(env.CLAUDE_CODE_AUTO_COMPACT_WINDOW);
  if (Number.isFinite(envWindow) && envWindow >= 100_000) { trigger = envWindow - AUTO_BUFFER; source = "env-window"; }
  if (trigger === null) { const b = lastAutoBoundary(entries); if (b) { trigger = b; source = "last-auto-compaction"; } }
  if (trigger === null) { trigger = (Number(env.MIADI_COMPACT_GATE_WINDOW) || DEFAULT_WINDOW) - AUTO_BUFFER; source = "default-window"; }
  return { pct: Math.round((tokens / trigger) * 1000) / 10, tokens, trigger, source };
}

// ---------- the three texts ----------

export function mask(text) {
  return str(text)
    .replace(/\b(sk-[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9]{20,}|xox[abpr]-[A-Za-z0-9-]{10,}|AKIA[0-9A-Z]{16}|eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,})\b/g, "[masked]")
    .replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]{16,}/g, "$1[masked]")
    .replace(/\b([A-Z][A-Z0-9_]*(?:TOKEN|KEY|SECRET|PASSWORD)[A-Z0-9_]*\s*=\s*)\S+/g, "$1[masked]");
}
const clip = (s, n) => (s.length <= n ? s : s.slice(0, n) + " [...]");
const clipEnd = (s, n) => (s.length <= n ? s : "[...] " + s.slice(-n));

function userText(e) {
  if (!main(e) || e.type !== "user" || e.isMeta || e.isCompactSummary) return null;
  const c = e.message?.content;
  if (typeof c === "string") return c;
  if (!Array.isArray(c) || c.some((b) => b?.type === "tool_result")) return null;
  const t = c.filter((b) => b?.type === "text").map((b) => b.text).join("\n");
  return t || null;
}
export function isPersonRequest(e) {
  const t = userText(e);
  if (!t || !t.trim()) return false;
  return !/^\s*(<command-name>|<local-command-|<command-message>|Caveat:|Stop hook feedback|\[Request interrupted|Tide woke this session, and no person typed|A message from another agent's session is waiting in this session's inbox\.)/.test(t);
}
function toolLine(b) {
  const i = b.input ?? {};
  const what = str(i.description) || str(i.command).split("\n")[0] || str(i.file_path) || str(i.skill) || str(i.subagent_type) || str(i.prompt).split("\n")[0] || str(i.pattern) || "";
  return "- " + b.name + (what ? ": " + clip(what, 140) : "");
}
function workOf(slice) {
  const tools = [], said = [];
  for (const e of slice) {
    if (!main(e) || e.type !== "assistant" || !Array.isArray(e.message?.content)) continue;
    for (const b of e.message.content) {
      if (b?.type === "tool_use") tools.push(toolLine(b));
      else if (b?.type === "text" && b.text.trim()) said.push(b.text.trim());
    }
  }
  return { tools, said };
}
export function texts(entries, lastAssistantMessage = "") {
  const idx = [];
  entries.forEach((e, i) => { if (isPersonRequest(e)) idx.push(i); });
  const cur = idx.at(-1), prev = idx.at(-2);
  const current_request = cur === undefined ? "No request from the person in the transcript since the last compaction." : clip(userText(entries[cur]), 3000);
  const before = cur === undefined ? { tools: [], said: [] } : workOf(entries.slice(prev === undefined ? 0 : prev + 1, cur));
  const previous_work = before.tools.length || before.said.length
    ? [before.tools.length ? "Tools used:\n" + before.tools.slice(-25).join("\n") : "", before.said.length ? "What the seat said last:\n" + clipEnd(before.said.at(-1), 1800) : ""].filter(Boolean).join("\n\n")
    : "Nothing before this request in what the transcript holds since the last compaction.";
  const turn = workOf(entries.slice(cur === undefined ? 0 : cur + 1));
  const last = str(lastAssistantMessage).trim() || turn.said.at(-1) || "";
  const recent_turn = [turn.tools.length ? "Tools used in this turn:\n" + turn.tools.slice(-30).join("\n") : "No tool was used in this turn.", "The turn's last message:\n" + clipEnd(last, 2500)].join("\n\n");
  return { current_request: mask(current_request), previous_work: mask(previous_work), recent_turn: mask(recent_turn) };
}

// ---------- the run ----------

export function onPath(name, env) {
  if (name.includes("/")) return existsSync(name) ? name : null;
  for (const dir of str(env.PATH).split(delimiter)) {
    if (!dir) continue;
    try { accessSync(join(dir, name), fsConstants.X_OK); return join(dir, name); } catch {}
  }
  return null;
}
// The engine's key from the environment, else one line of ~/.env (TYPESAFE_ENV_FILE), read and never printed.
export function withKey(env) {
  if (env.JEV_AI_API_KEY) return env;
  try {
    const found = readFileSync(env.TYPESAFE_ENV_FILE || join(homedir(), ".env"), "utf8").split("\n").map((l) => l.match(/^\s*(?:export\s+)?JEV_AI_API_KEY\s*=\s*["']?([^"'\s#]+)/)).find(Boolean);
    if (found) return { ...env, JEV_AI_API_KEY: found[1] };
  } catch {}
  return env;
}
export function decide({ texts: t, pct, by, subject, env = process.env, doc = MODEL_DOC }) {
  const smcx = onPath(env.MIADI_SMCX || "smcx", env);
  if (!smcx) return { outcome: null, why: "smcx is not on PATH" };
  const dir = join(tmpdir(), "compact-gate-" + process.pid + "-" + Date.now());
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  for (const k of ["current_request", "previous_work", "recent_turn"]) writeFileSync(join(dir, k + ".txt"), t[k] || "-", { mode: 0o600 });
  const args = ["--doc", doc, "decide",
    "current_request=@" + join(dir, "current_request.txt"), "previous_work=@" + join(dir, "previous_work.txt"), "recent_turn=@" + join(dir, "recent_turn.txt"),
    "context_used_pct=" + pct, "--subject", subject, "--by", by, "--json"];
  if (env.MIADI_COMPACT_GATE_LEDGER) args.push("--ledger", env.MIADI_COMPACT_GATE_LEDGER);
  if (env.MIADI_COMPACT_GATE_ANSWERS) args.push("--answers", env.MIADI_COMPACT_GATE_ANSWERS);
  const r = spawnSync(smcx, args, { encoding: "utf8", timeout: 100_000, env: env.MIADI_COMPACT_GATE_ANSWERS ? env : withKey(env), maxBuffer: 16 << 20 });
  let j = null;
  try { j = JSON.parse(r.stdout); } catch {}
  const compact = j?.run?.results?.find((x) => x.decision === "compact");
  if (compact?.status === "decided" && compact.outcome) return { outcome: compact.outcome, id: j.line?.id ?? null, rule: compact.rule ?? null, written: j.written, ledger: j.ledger };
  const why = j?.refused || compact?.message || str(r.stderr).trim().split("\n").at(-1) || (r.error ? r.error.message : "exit " + r.status);
  return { outcome: null, id: j?.line?.id ?? null, why: clip(why, 300), written: j?.written ?? false, ledger: j?.ledger ?? null };
}

// ---------- the note ----------

export function compactArgument(note) {
  const full = "Keep open threads, unanswered takes, running tasks. Note " + tilde(note) + " is given back after.";
  return full.length <= 140 ? full : "Keep open threads, unanswered takes, running tasks. Note " + basename(note) + " is given back after.";
}
function tasksText(tasks) {
  if (!Array.isArray(tasks) || !tasks.length) return "none listed by Claude Code at the end of the turn";
  // Claude Code 2.1.341 lists each as { id, type, status, description, command }.
  return tasks.map((t) => "- " + (t && typeof t === "object" && t.command ? [t.id, t.type, t.status].filter(Boolean).join(" ") + ": " + clip(str(t.description), 160) + " (command: " + clip(str(t.command), 240) + ")" : clip(typeof t === "object" ? JSON.stringify(t) : String(t), 400))).join("\n");
}
export function facts({ decision, pct, measured, input, request }) {
  return [
    "- Decision: when-to-compact " + (decision.id ?? "(not recorded)") + ", " + decision.outcome + (decision.rule ? " (rule " + decision.rule + ")" : "") + ", at " + pct + "% of the auto-compact point (" + measured.source + (measured.tokens ? ", " + measured.tokens + " tokens" : "") + ").",
    "- Seat: " + (input.cwd || "?") + ", Claude session " + input.session_id + ".",
    "- Background tasks at the end of the turn:\n" + tasksText(input.background_tasks).replace(/^/gm, "  "),
    "- The person's last request, as the transcript held it:\n" + clip(str(request), 1500).replace(/^/gm, "  > "),
  ].join("\n");
}
export function noteInstructions({ note, decision, pct, input }) {
  return [
    "when-to-compact " + (decision.id ?? "") + " answered write_state_then_compact at " + pct + "% of the point where Claude Code compacts on its own. Before you stop, write the continuity note at " + note + " (Markdown, under 6,000 characters), from what you know of the work now:",
    "1. The threads open, and where each stands (files, commits, PRs, issues and Miadi addresses in full).",
    "2. The takes or messages not yet answered, by id.",
    "3. The background tasks running and the exact command that restarts each. Claude Code lists: " + (Array.isArray(input.background_tasks) && input.background_tasks.length ? clip(JSON.stringify(input.background_tasks), 600) : "none") + ".",
    "4. What is held, and for whom.",
    "Write only the note in this turn and end the turn. The gate then types /compact naming the note, when nobody is typing in the pane, and gives the note back to you after the compaction.",
  ].join("\n");
}
export function deliverContext(pending) {
  let body = "";
  try { body = readFileSync(pending.note, "utf8").trim(); } catch {}
  const text = [
    "This seat compacted after the when-to-compact gate (" + (pending.decision_id ?? "no decision id") + ", " + pending.outcome + ", " + pending.pct + "% of the auto-compact point, " + pending.asked_at + "). The summary above flattens the conversation. Below is what the seat wrote about its work before compacting, and the facts the gate read. Start from it: restart what it says was running, answer what it says is unanswered, keep what it says is held.",
    "",
    "## Facts the gate read",
    pending.facts || "-",
    "",
    "## The seat's continuity note (" + pending.note + ")",
    body || "(No note was written: the gate compacted on compact_now, when the model judged the state already on disk.)",
  ].join("\n");
  return text.length <= 12_000 ? text : text.slice(0, 11_800) + "\n[...] The note continues in " + pending.note + ".";
}

// ---------- the typer ----------

// The input box: the region between the last two horizontal rules, as pane-write-guard.sh reads it.
export function inputRegion(pane) {
  const lines = str(pane).split("\n");
  const rules = [];
  lines.forEach((l, i) => { if (/[─━]{10,}/.test(l)) rules.push(i); });
  if (rules.length < 2) return "";
  return lines.slice(rules.at(-2) + 1, rules.at(-1)).map((l) => l.replace(/^\s*❯?\s?/, "").trim()).filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
}
// A /compact this gate typed and never sent starts with these words. Measured on gaia, 2026-12-10 at 23:26Z, on
// episode-587-mia-companion, the gate's first live run: the box read empty 400 ms after the last chunk, Enter was not
// pressed, and the command stayed in the box until Guillaume saw it there. So the typer now waits for the box to show
// what it typed, and a command of its own left in the box is sent as it stands, not typed again.
export const GATE_COMMAND = "/compact Keep open threads, unanswered takes, running tasks.";
const norm = (s) => str(s).replace(/\s+/g, " ").trim();
const bare = (s) => str(s).replace(/\s+/g, ""); // the box wraps where it likes, inside a word too
// The box holds one or more of the gate's own commands and nothing else. Words a person added keep it theirs.
const STAGED = new RegExp("^(?:" + bare(GATE_COMMAND).replace(/[/.]/g, "\\$&") + "Note[\\w~/.-]+?isgivenbackafter\\.)+$");
export const isStaged = (box) => STAGED.test(bare(box));
// What the input box holds: "" when it is empty, null when the screen does not show the whole box: a dialog, or a pane
// as small as a phone with its keyboard open, where the box's lower edge is cut. Measured on gaia, 2026-12-21, on
// episode-587-mia-companion at 12:14 and 13:09: the box read "" while it held an earlier /compact, the pane guard
// answered clear, and both commands stayed there, unsent, until the usage limit reset. At 117x6 and under, a box
// holding text reads that way. Text seen above a cut edge is returned: it is there, and may be all of it.
export function readBox(pane) {
  const lines = str(pane).split("\n");
  const rules = [];
  lines.forEach((l, i) => { if (/[─━]{10,}/.test(l)) rules.push(i); });
  const cut = lines[(rules.at(-1) ?? lines.length) + 1] ?? "";
  if (/^\s*❯\u00a0/.test(cut)) return norm(lines.slice(rules.at(-1) + 1).join("\n").replace(/^\s*❯/, "")) || null;
  if (rules.length < 2 || !/^\s*❯/.test(lines[rules.at(-2) + 1] ?? "")) return null;
  return inputRegion(pane);
}
// Claude Code says under the box that the account's usage limit holds, and when it resets ("Usage limit reached · limit
// resets 2:30pm"): a /compact sent before that is refused. The line can stay on the screen past the reset, so the time
// it gives decides. A time with no date is at most five hours ahead: one further off has passed today.
const RESET_MARGIN_MS = 45_000; // measured on 2026-12-21: sent 46 seconds after the minute it named, it compacted
export function limitHolds(pane, now = Date.now()) {
  const lines = str(pane).split("\n");
  const last = lines.reduce((at, l, i) => (/[─━]{10,}/.test(l) ? i : at), -1);
  const foot = last < 0 ? "" : lines.slice(last + 1).join("\n");
  if (!/usage limit reached/i.test(foot)) return false;
  const m = foot.match(/resets\s+(?:([A-Z][a-z]{2})\s+(\d{1,2}),?\s+)?(\d{1,2})(?::(\d{2}))?\s*([ap])m/i);
  if (!m) return true;
  const from = now - RESET_MARGIN_MS;
  const at = new Date(from);
  at.setHours((Number(m[3]) % 12) + (m[5].toLowerCase() === "p" ? 12 : 0), Number(m[4] ?? 0), 0, 0);
  if (m[1]) {
    const month = "janfebmaraprmayjunjulaugsepoctnovdec".indexOf(m[1].toLowerCase()) / 3;
    at.setMonth(month, Number(m[2]));
    if (at.getTime() < from - 180 * 86_400_000) at.setFullYear(at.getFullYear() + 1);
    return from < at.getTime();
  }
  const ahead = (at.getTime() - from + 86_400_000) % 86_400_000;
  return ahead > 0 && ahead <= 5 * 3_600_000 + 600_000;
}
// Claude Code shows "esc to interrupt" under the box while a turn runs, and its spinner ("✽ Coalescing… (4m 1s") above
// it, which is what a pane too small for the lines under the box still shows.
export const busyPane = (pane) => /esc to interrupt/i.test(str(pane).split("\n").slice(-4).join("\n")) || /^(?:·|✢|✳|✶|✻|✽|\*) [^ …]+…/m.test(str(pane));
async function pressAndReadBack({ pane, tmux, sleep }) {
  tmux(["send-keys", "-t", pane, "Enter"]);
  for (let i = 0; i < 20; i++) {
    await sleep(750);
    if (/Compacting conversation|Compacted \(/.test(tmux(["capture-pane", "-p", "-t", pane]))) return true;
  }
  return false;
}
export async function typeCompact({ pane, argument, guard, tmux, sleep, now = Date.now, onWait = () => {}, maxWaitMs = 120_000, noBoxWaitMs = 1_800_000, limitWaitMs = 6 * 3_600_000, stepMs = 1000, limitStepMs = 5000, settleMs = 120_000, settleStepMs = 250 }) {
  const text = "/compact " + argument;
  const capture = () => tmux(["capture-pane", "-p", "-t", pane]);
  const waits = { busy: 0, "no-box": 0, limit: 0 };
  const most = { busy: maxWaitMs, "no-box": noBoxWaitMs, limit: limitWaitMs };
  const said = { busy: "the seat stayed busy", "no-box": "the screen showed no input box", limit: "the usage limit still holds" };
  const total = () => waits.busy + waits["no-box"] + waits.limit;
  let staged = false;
  // Until the box is on the screen, free, and requests go through.
  for (;;) {
    const screen = capture();
    const box = readBox(screen);
    staged = box !== null && isStaged(box);
    let why = busyPane(screen) ? "busy" : limitHolds(screen, now()) ? "limit" : box === null ? "no-box" : null;
    if (!staged) {
      const code = guard(pane);
      if (code === 3) return { typed: false, why: "no pane", waited_ms: total() };
      if (code === 1 && box !== null) return { typed: false, why: "someone is composing in the pane", waited_ms: total() };
      if (code === 2) why ??= "busy";
      else if (code > 3) return { typed: false, why: "guard exit " + code, waited_ms: total() };
    }
    if (!why) break;
    if (waits[why] >= most[why]) return { typed: false, why: said[why] + (staged ? ", a /compact of the gate's is left in the box" : ""), waited_ms: total() };
    if (waits[why] === 0) onWait(why);
    const step = why === "limit" ? limitStepMs : stepMs;
    await sleep(step);
    waits[why] += step;
  }
  // Ours, left in the box by an earlier run: sent as it stands.
  if (staged) {
    const seen = await pressAndReadBack({ pane, tmux, sleep });
    return { typed: true, seen, staged: true, waited_ms: total() };
  }
  // "--" ends tmux's options: a chunk can start with "-" (the note's name holds "compact-gate-").
  for (let i = 0; i < text.length; i += CHUNK) { tmux(["send-keys", "-t", pane, "-l", "--", text.slice(i, i + CHUNK)]); await sleep(80); }
  // The box can take a while to show what was typed: read it until it matches, for settleMs at most.
  let box = null;
  // A box out of sight (null) is waited for longer: the command is in it, and nothing else says so.
  for (let t = 0; t <= (box === null ? noBoxWaitMs : settleMs); t += settleStepMs) {
    await sleep(t === 0 ? 400 : settleStepMs);
    box = readBox(capture());
    if (box !== null && bare(box) === bare(text)) break;
  }
  if (box === null || bare(box) !== bare(text)) return { typed: false, why: "the input box does not hold exactly the command, Enter not pressed", box: box === null ? null : clip(box, 200), waited_ms: total() };
  const seen = await pressAndReadBack({ pane, tmux, sleep });
  return { typed: true, seen, waited_ms: total() };
}
// One typer per seat: a second one, started by a later Stop while the first still waits, leaves the box to it.
export function takeTyper(sid, env = process.env, pid = process.pid, alive = (p) => { try { process.kill(p, 0); return true; } catch { return false; } }) {
  const lock = join(stateDir(env), safeId(sid) + ".typer");
  mkdirSync(stateDir(env), { recursive: true, mode: 0o700 });
  for (let i = 0; i < 2; i++) {
    try { writeFileSync(lock, String(pid), { flag: "wx", mode: 0o600 }); return () => { try { unlinkSync(lock); } catch {} }; } catch {}
    let holder = 0;
    try { holder = Number(readFileSync(lock, "utf8")); } catch {}
    if (holder && holder !== pid && alive(holder)) return null;
    try { unlinkSync(lock); } catch {}
  }
  return null;
}
function startTyper(env, sid, pane, argument) {
  const child = spawn(process.execPath, [SCRIPT, "type", "--session", sid, "--pane", pane, "--argument", argument], { detached: true, stdio: "ignore", env });
  child.unref();
}

// ---------- the hooks ----------

const paneOf = (pane) => { try { return execFileSync("tmux", ["capture-pane", "-p", "-t", pane], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 3000 }); } catch { return ""; } };
// File times are coarse (a few ms on Linux): a note written in the same instant as the ask can read as older.
const writtenSince = (note, at) => { try { const s = statSync(note); return s.size > 0 && s.mtimeMs >= Date.parse(at) - 5000; } catch { return false; } };
// Between two measures inside a turn. Each reads the transcript's tail, and a turn can run many small calls.
export const BATCH_STEP_MS = 20_000;
// From the end of a turn to the note given back took 2 to 4 minutes in the 19 compactions of 2026-12-10 to 2026-12-23.
const WAKE_AFTER_S = 300;
export function turnAsk({ note, pct, person }) {
  return "Not from " + person + ", from the compact gate: the context is at " + pct + "% of the point where Claude Code compacts on its own, and /compact cannot be typed while this turn runs, so at the next safe step write your state at " + note
    + " (Markdown, under 6,000 characters: the threads open and where each stands, the takes not answered by id, the background tasks with the command that restarts each, what is held and for whom, and the exact next step of this work), run `sleep " + WAKE_AFTER_S + "` in the background if work is left, so that its end wakes you after the compaction, and end the turn.";
}

// PostToolBatch: once after each batch of tool calls, before the next model call. A subagent's batch is not the seat's.
export function onToolBatch(input, deps = {}) {
  const env = deps.env ?? process.env;
  const now = deps.now ?? Date.now();
  const sid = str(input?.session_id);
  if (!sid || input.agent_id) return null;
  if (!gateOn(env, deps.seat ?? (() => tmuxSeat(env)))) return null;
  const state = loadState(sid, env);
  if (now - (state.batch_measured_at ?? 0) < BATCH_STEP_MS) return null;
  const b = deps.bars ?? bars();
  if (!(b.mid_turn_at > 0)) return null;
  const pane = str(env.TMUX_PANE);
  const m = measure({ entries: (deps.readTail ?? readTail)(str(input.transcript_path)), paneText: deps.paneText ?? (pane ? paneOf(pane) : ""), env });
  state.batch_measured_at = now;
  let said = null;
  if (m.pct !== null && m.pct < b.mid_turn_at) delete state.turn_ask;
  else if (m.pct !== null && !state.turn_ask) {
    const note = notePath(sid, env, new Date(now));
    state.turn_ask = { note, pct: m.pct, asked_at: new Date(now).toISOString() };
    act(env, { session_id: sid, act: "asked-in-turn", pct: m.pct, source: m.source, tokens: m.tokens, note });
    said = turnAsk({ note, pct: m.pct, person: str(env.MIADI_MIA_COMPANION_PERSON_NAME).trim() || "the person" });
  }
  saveState(state, env);
  return said;
}

const seatBy = (env, seat) => [(companionOfSession(seat.session) ?? DEFAULT_COMPANION).id + "-companion " + hostname(), seat.session ? "tmux " + seat.session : "", env.CLAUDE_CODE_SESSION_ID ? "claude " + env.CLAUDE_CODE_SESSION_ID : ""].filter(Boolean).join(" · ");

export function onStop(input, deps = {}) {
  const env = deps.env ?? process.env;
  const sid = str(input?.session_id);
  if (!sid) return {};
  const seat = deps.seat ?? (() => tmuxSeat(env));
  if (!gateOn(env, seat)) return {};
  const state = loadState(sid, env);
  const pane = str(env.TMUX_PANE);
  const typer = deps.startTyper ?? ((a) => startTyper(env, sid, pane, a));

  // A Stop that follows a block: ours, when a note was asked, or keep-posted's. Never block again.
  if (input.stop_hook_active) {
    const p = state.pending;
    // compact_now held back while the seat posted a keep-posted note (turn-end.mjs): its typer starts now.
    if (p && p.outcome === "compact_now" && p.typer_deferred && !p.typer_started) {
      if (pane) { p.typer_started = new Date().toISOString(); typer(compactArgument(p.note)); act(env, { session_id: sid, decision_id: p.decision_id, act: "deferred-typer-started", note: p.note }); }
      else { act(env, { session_id: sid, decision_id: p.decision_id, act: "no-pane-not-typed" }); delete state.pending; }
      saveState(state, env);
      return {};
    }
    if (p && p.outcome === "write_state_then_compact" && !p.typer_started) {
      const written = writtenSince(p.note, p.asked_at);
      if (written && pane) { p.typer_started = new Date().toISOString(); typer(compactArgument(p.note)); act(env, { session_id: sid, decision_id: p.decision_id, act: "note-written-typer-started", note: p.note }); }
      else { act(env, { session_id: sid, decision_id: p.decision_id, act: written ? "note-written-no-pane" : "note-not-written", note: p.note }); delete state.pending; }
      saveState(state, env);
    }
    return {};
  }

  const entries = (deps.readTail ?? readTail)(str(input.transcript_path));
  let paneText = "";
  if (deps.paneText !== undefined) paneText = deps.paneText;
  else if (pane) paneText = paneOf(pane);
  const m = measure({ entries, paneText, env });
  const b = deps.bars ?? bars();
  state.last_measure = { at: new Date().toISOString(), ...m, may_at: b.may_at };
  if (m.pct === null || m.pct < b.may_at) { saveState(state, env); return {}; }

  const t = texts(entries, input.last_assistant_message);
  const s = seat();
  const run = (deps.decide ?? decide)({ texts: t, pct: m.pct, by: seatBy(env, s), subject: "compact check · " + (s.session || sid.slice(0, 8)) + " at " + m.pct + "%", env });
  const outcome = run.outcome ?? b.failure;
  state.last_decision = { at: new Date().toISOString(), id: run.id ?? null, outcome, decided: Boolean(run.outcome), why: run.why ?? null };
  act(env, { session_id: sid, decision_id: run.id ?? null, outcome, decided: Boolean(run.outcome), why: run.why, pct: m.pct, source: m.source, tokens: m.tokens });

  // The note written in this turn because the tool-batch hook asked for it. It serves this Stop only: a later turn
  // moves the work on, and its Stop asks again.
  const asked = state.turn_ask && !state.turn_ask.stopped_at ? state.turn_ask : null;
  if (asked) asked.stopped_at = new Date().toISOString();
  const own = asked && writtenSince(asked.note, asked.asked_at) ? asked : null;

  if (own || outcome === "write_state_then_compact" || outcome === "compact_now") {
    const note = own?.note ?? notePath(sid, env);
    const decision = { id: run.id ?? null, outcome, rule: run.rule ?? null };
    const request = t.current_request;
    state.pending = { outcome, decision_id: decision.id, note, pct: m.pct, asked_at: own?.asked_at ?? new Date().toISOString(), facts: facts({ decision, pct: m.pct, measured: m, input: { ...input, session_id: sid }, request }) };
    if (own) act(env, { session_id: sid, decision_id: decision.id, act: "note-written-in-turn", note });
    // The model lets the seat go on: nothing is typed, and the note waits for the compaction that comes.
    if (outcome !== "write_state_then_compact" && outcome !== "compact_now") { saveState(state, env); return {}; }
    if (outcome === "write_state_then_compact" && !own) {
      saveState(state, env);
      return { decision: "block", reason: noteInstructions({ note, decision, pct: m.pct, input }) };
    }
    // deps.deferTyper: turn-end.mjs is handing the seat a keep-posted note to post in this same stop. Typing
    // /compact now would race the seat resuming, so the typer starts at the Stop after the note.
    // A write_state_then_compact whose note is written is taken up there as well.
    if (pane && deps.deferTyper) { state.pending.typer_deferred = true; act(env, { session_id: sid, decision_id: decision.id, act: "typer-deferred-for-keep-posted" }); }
    else if (pane) { state.pending.typer_started = new Date().toISOString(); typer(compactArgument(note)); }
    else act(env, { session_id: sid, decision_id: decision.id, act: "no-pane-not-typed" });
  }
  saveState(state, env);
  return {};
}

export function onSessionStart(input, env = process.env) {
  const sid = str(input?.session_id);
  if (!sid || str(input.source) !== "compact") return null;
  const state = loadState(sid, env);
  // Compacted inside the turn that was asked to write its state: that note is the latest there is.
  const a = state.turn_ask;
  const p = a && !a.stopped_at && writtenSince(a.note, a.asked_at) ? { ...a, outcome: "asked in the turn", facts: state.pending?.facts } : state.pending;
  if (!p || p.delivered_at) return null;
  if (p.outcome === "write_state_then_compact" && !existsSync(p.note)) return null;
  const context = deliverContext(p);
  p.delivered_at = new Date().toISOString();
  state.delivered = [...(state.delivered ?? []), { note: p.note, decision_id: p.decision_id, at: p.delivered_at }].slice(-20);
  delete state.pending;
  delete state.turn_ask;
  saveState(state, env);
  act(env, { session_id: sid, decision_id: p.decision_id, act: "note-given-back", note: p.note });
  return context;
}

// ---------- command line ----------

function argv(list) {
  const a = { _: [] };
  for (let i = 0; i < list.length; i++) {
    if (list[i].startsWith("--")) { const v = list[i + 1]; if (v === undefined || v.startsWith("--")) a[list[i].slice(2)] = true; else { a[list[i].slice(2)] = v; i++; } }
    else a._.push(list[i]);
  }
  return a;
}
const readStdin = () => { try { return JSON.parse(readFileSync(0, "utf8") || "{}"); } catch { return {}; } };

async function cli() {
  const a = argv(process.argv.slice(2));
  const cmd = a._[0];
  if (cmd === "stop") {
    let out = {};
    try { out = onStop(readStdin()); } catch (e) { process.stderr.write("compact-gate: " + (e.message || e) + "\n"); }
    if (out.decision) process.stdout.write(JSON.stringify(out));
    return 0;
  }
  if (cmd === "tool-batch") {
    let said = null;
    try { said = onToolBatch(readStdin()); } catch (e) { process.stderr.write("compact-gate: " + (e.message || e) + "\n"); }
    if (said) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "PostToolBatch", additionalContext: said } }));
    return 0;
  }
  if (cmd === "session-start") {
    let context = null;
    try { context = onSessionStart(readStdin()); } catch (e) { process.stderr.write("compact-gate: " + (e.message || e) + "\n"); }
    if (context) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: context } }));
    return 0;
  }
  if (cmd === "type") {
    const env = process.env;
    const tmux = (args) => { try { return execFileSync("tmux", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 5000 }); } catch { return ""; } };
    const guard = (pane) => spawnSync(guardPath(env), [pane, "--quiet"], { stdio: "ignore", timeout: 10_000 }).status ?? 3;
    const release = takeTyper(String(a.session), env);
    if (!release) { act(env, { session_id: String(a.session), act: "not-typed", typed: false, why: "another typer already waits for this seat" }); return 0; }
    let result;
    try {
      result = await typeCompact({ pane: String(a.pane), argument: String(a.argument), guard, tmux, sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
        onWait: (why) => { if (why !== "busy") act(env, { session_id: String(a.session), act: "typer-waits", for: why === "limit" ? "the usage limit to reset" : "the input box to show" }); } });
    } finally { release(); }
    const state = loadState(String(a.session), env);
    if (state.pending) { state.pending.typed = { at: new Date().toISOString(), ...result }; if (!result.typed) delete state.pending.typer_started; }
    saveState(state, env);
    act(env, { session_id: String(a.session), decision_id: state.pending?.decision_id ?? null, act: result.typed ? "typed" : "not-typed", ...result });
    return 0;
  }
  if (cmd === "context") {
    const entries = readTail(String(a.transcript || ""));
    let paneText = "";
    if (typeof a.pane === "string") { try { paneText = execFileSync("tmux", ["capture-pane", "-p", "-t", a.pane], { encoding: "utf8" }); } catch {} }
    const m = measure({ entries, paneText });
    process.stdout.write(JSON.stringify({ ...m, bars: bars() }, null, 2) + "\n");
    return 0;
  }
  process.stderr.write("usage: compact-gate.mjs stop | tool-batch | session-start | type --session <id> --pane <%N> --argument <text> | context --transcript <jsonl> [--pane <%N>]\n");
  return 2;
}

// orpheus-companion reaches this folder through a link, and Node gives the link in argv.
if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === SCRIPT) cli().then((c) => process.exit(c));
