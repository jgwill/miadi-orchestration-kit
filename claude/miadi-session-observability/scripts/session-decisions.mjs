#!/usr/bin/env node
// session-decisions — which decision models a session used, and which session made a decision.
//
//   list <session> [--json]       every decision the session made: when, the model's name, version and
//                                 sha256, where that exact version is kept, the outcomes and the id
//   of <decision id> [--json]     the session that made a decision, its name and its tmux address, the
//                                 model at the version that decided, and the command that replays it
//
// <session> is a session id, an 8+ character prefix, a tmux session name, or a session's name.
//
// Two places are read, and nothing is written. The capture's <session>/_decisions.jsonl is readable by
// every account of the host (hooks/session_decisions.sh writes it from the ledgers). The ledgers
// themselves, ~/.miadi/decisions/*.jsonl (MIADI_DECISIONS_DIR), are this account's. A run that names a
// session in `ran_in` and is not in the capture yet is listed too, and said to be so.
//
// The version that decided is found by its sha256, never by its name alone: the file as it is now in one
// of the factory's repositories, else a commit that holds it. The repositories are MIADI_DECISION_REPOS
// (separated by `:`), else the kit, jgwill/etc-claude-code, jgwill/Miadi, jgwill/smcraft and the
// Chronicle on this host. jgwill/miadi-orchestration-kit#183.

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { latestBindings, resolveSession, sessionRoot } from "./miadi-fork.mjs";

const PLUGIN = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const isObject = (v) => typeof v === "object" && v !== null && !Array.isArray(v);

function rows(path) {
  let text;
  try { text = readFileSync(path, "utf8"); } catch { return []; }
  return text.split("\n").flatMap((line) => {
    try { const row = JSON.parse(line); return isObject(row) ? [row] : []; } catch { return []; }
  });
}

// ---------- the decisions ----------

export const ledgersDir = (env = process.env) => env.MIADI_DECISIONS_DIR || join(env.HOME || homedir(), ".miadi", "decisions");

/** Every run this account's ledgers hold, with the ledger it is in. A ruling on a run is not a run. */
export function ledgerRuns(dir = ledgersDir()) {
  let files;
  try { files = readdirSync(dir).filter((f) => f.endsWith(".jsonl")); } catch { return []; }
  return files.flatMap((f) => rows(join(dir, f)).filter((r) => typeof r.id === "string" && !r.decision_id).map((row) => ({ ledger: join(dir, f), row })));
}

const fromCapture = (line) => ({ ...line.decision, session_id: line.session_id, agent: line.agent, user: line.user, host: line.host, captured: true });

function fromLedger({ ledger, row }) {
  const d = isObject(row.definition) ? row.definition : {};
  return {
    id: row.id, ledger, at: row.at ?? null,
    model: { name: d.name ?? null, version: d.version ?? null, sha256: d.sha256 ?? null, ...(d.file ? { file: d.file } : {}) },
    outcomes: isObject(row.outcomes) ? row.outcomes : null,
    session_id: row.ran_in?.session ?? null, agent: row.ran_in?.agent ?? null, captured: false,
  };
}

const key = (d) => `${d.ledger}\n${d.id}`;

/** The capture's lines, then what the ledgers hold and it does not, oldest first. */
function merged(captured, ran) {
  const byKey = new Map(captured.map((d) => [key(d), d]));
  for (const d of ran) {
    const seen = byKey.get(key(d));
    if (!seen) byKey.set(key(d), d);
    else if (d.model.file) seen.model = { ...seen.model, file: d.model.file };
  }
  return [...byKey.values()].sort((a, b) => String(a.at).localeCompare(String(b.at)));
}

export function decisionsOf(sessionId, { root = sessionRoot(), ledgers = ledgersDir() } = {}) {
  const captured = rows(join(root, sessionId, "_decisions.jsonl")).filter((l) => l.event === "session.decision" && isObject(l.decision)).map(fromCapture);
  const ran = ledgerRuns(ledgers).filter(({ row }) => row.ran_in?.session === sessionId).map(fromLedger);
  return merged(captured, ran);
}

/** Every record of one decision id: in the captures of the host, then in this account's ledgers. */
export function findDecision(id, { root = sessionRoot(), ledgers = ledgersDir() } = {}) {
  const captured = [];
  let sessions = [];
  try { sessions = readdirSync(root); } catch { /* no capture on this host */ }
  for (const session of sessions) {
    const path = join(root, session, "_decisions.jsonl");
    if (existsSync(path)) captured.push(...rows(path).filter((l) => l.decision?.id === id).map(fromCapture));
  }
  return merged(captured, ledgerRuns(ledgers).filter(({ row }) => row.id === id).map(fromLedger));
}

// ---------- the model, at the version that decided ----------

export function modelRepos(env = process.env) {
  if (env.MIADI_DECISION_REPOS !== undefined) return env.MIADI_DECISION_REPOS.split(":").filter(Boolean);
  const kit = env.MIADI_ORCHESTRATION_KIT_ROOT || resolve(PLUGIN, "../..");
  const candidates = [kit, "/etc/claude-code", env.MIADI_SRC, join(dirname(kit), "smcraft"), env.MIADI_CHRONICLE_ROOT];
  return [...new Set(candidates.filter((d) => d && existsSync(d)))];
}

function git(repo, args, encoding = "utf8") {
  try { return execFileSync("git", ["-C", repo, ...args], { encoding, stdio: ["ignore", "pipe", "ignore"], maxBuffer: 1 << 28 }); } catch { return null; }
}

/** Finds a model's file by its sha256. Each repository is asked once, however many decisions are listed. */
export function modelFinder(repos = modelRepos()) {
  const tops = repos.map((r) => git(r, ["rev-parse", "--show-toplevel"])?.trim()).filter(Boolean);
  const now = new Map(); // repo and pattern -> sha256 -> path, as the files are now
  const past = new Map(); // the same, for every version a commit holds
  const remember = (map, k, make) => { if (!map.has(k)) map.set(k, make()); return map.get(k); };
  const filesNow = (top, spec) => remember(now, `${top}\n${spec}`, () => new Map(
    (git(top, ["ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", spec]) ?? "").split("\0").filter(Boolean).flatMap((p) => {
      try { return [[sha256(readFileSync(join(top, p))), join(top, p)]]; } catch { return []; }
    })));
  const filesPast = (top, spec) => remember(past, `${top}\n${spec}`, () => {
    const found = new Map(), blobs = new Set();
    let commit = "";
    for (const line of (git(top, ["log", "--all", "--raw", "--no-abbrev", "--no-renames", "--format=%H", "--", spec]) ?? "").split("\n")) {
      if (/^[0-9a-f]{40,64}$/.test(line)) { commit = line; continue; }
      const m = line.match(/^:\d+ \d+ [0-9a-f]+ ([0-9a-f]+) [AM]\t(.+)$/);
      if (!m || blobs.has(m[1])) continue;
      blobs.add(m[1]);
      const bytes = git(top, ["cat-file", "blob", m[1]], "buffer");
      if (bytes) found.set(sha256(bytes), { commit, path: m[2] });
    }
    return found;
  });
  return (model) => {
    if (!model?.sha256) return null;
    const spec = model.file ? `:(top,literal)${model.file}` : ":(top)*.dmdf.json";
    for (const top of tops) {
      const path = filesNow(top, spec).get(model.sha256);
      if (path) return { path };
    }
    for (const top of tops) {
      const hit = filesPast(top, spec).get(model.sha256);
      if (hit) return { repo: top, commit: hit.commit, path: hit.path };
    }
    return null;
  };
}

// ---------- the session ----------

function bindings(root) {
  const path = join(root, "data", "terminal_bindings.jsonl");
  return existsSync(path) ? latestBindings(readFileSync(path, "utf8")) : new Map();
}

/** A session's name and its tmux address, from its own binding lines. */
export function sessionLabel(sessionId, root = sessionRoot()) {
  const row = rows(join(root, sessionId, "_terminal_binding.jsonl")).at(-1) ?? {};
  const tmux = row.tmux?.session, at = row.user && row.host ? `${row.user}@${row.host}` : null;
  return { name: row.name?.name ?? tmux ?? null, address: tmux && at ? `miadi-tmux://${at}:${tmux}` : null, cwd: row.cwd ?? null };
}

export function sessionIdOf(ref, root = sessionRoot()) {
  if (!ref) throw new Error("name a session: its id, an id prefix, its tmux session or its name");
  if (!ref.includes("/") && existsSync(join(root, ref))) return ref;
  return resolveSession(bindings(root), ref).session_id;
}

// ---------- printing ----------

const when = (at) => (at ? String(at).slice(0, 16).replace("T", " ") + "Z" : "no time");
const modelName = (m) => `${m?.name ?? "a model with no name"} ${m?.version ?? "with no version"}`;
const outcomes = (o) => (o && Object.keys(o).length ? Object.entries(o).map(([k, v]) => `${k}: ${v ?? "none"}`).join(", ") : "no outcome recorded");
const quote = (s) => (/^[\w@%+=:,./-]+$/.test(s) ? s : `'${s.replaceAll("'", "'\\''")}'`);

export function whereText(model, found) {
  if (!model?.sha256) return "its line names no sha256, so the exact version cannot be found";
  if (!found) return `no repository read here holds sha256 ${model.sha256}`;
  if (!found.commit) return found.path;
  return `${found.path} at ${found.commit.slice(0, 10)}, since changed: git -C ${quote(found.repo)} show ${found.commit.slice(0, 10)}:${quote(found.path)}`;
}

function replayText(d) {
  const file = d.model_at?.path ?? "";
  if (!file.endsWith(".dmdf.json")) return null;
  const replay = (doc) => `smcx --doc ${doc} decide --replay ${quote(d.id)} --ledger ${quote(d.ledger)}`;
  if (!d.model_at.commit) return replay(quote(file));
  const copy = `/tmp/${file.split("/").at(-1)}`;
  return `git -C ${quote(d.model_at.repo)} show ${d.model_at.commit.slice(0, 10)}:${quote(file)} > ${quote(copy)} && ${replay(quote(copy))}`;
}

export function renderList(sessionId, label, decisions) {
  const head = `session ${sessionId}${label.name ? ` · ${label.name}` : ""}${label.address ? ` · ${label.address}` : ""}`;
  if (!decisions.length) return `${head}\nno decision names this session`;
  return [head, `${decisions.length} decision(s)`, ...decisions.map((d) => [
    "", `${when(d.at)}  ${modelName(d.model)}${d.model?.sha256 ? ` (sha256 ${d.model.sha256.slice(0, 12)})` : ""}  ${outcomes(d.outcomes)}`,
    `  decision ${d.id} in ${d.ledger}${d.captured ? "" : " (in the ledger, not in the capture yet)"}`,
    `  model ${whereText(d.model, d.model_at)}`,
  ].join("\n"))].join("\n");
}

export function renderOf(id, records) {
  if (!records.length) return `no capture on this host and no ledger of this account holds decision ${id}`;
  return records.map((d) => {
    const s = d.session, replay = replayText(d);
    return [
      `decision ${d.id} · ${when(d.at)} · ${modelName(d.model)} · ${outcomes(d.outcomes)}`,
      d.session_id ? `session ${d.session_id}${s?.name ? ` · ${s.name}` : ""}${s?.address ? ` · ${s.address}` : ""}` : "session: its line names none. It ran outside a session, or before the runner wrote it",
      `ledger ${d.ledger}`,
      `model ${whereText(d.model, d.model_at)}`,
      ...(replay ? [`replay ${replay}`] : []),
    ].join("\n");
  }).join("\n\n");
}

// ---------- cli ----------

function main(argv) {
  const json = argv.includes("--json");
  const [cmd, ref] = argv.filter((a) => a !== "--json");
  if (!["list", "of"].includes(cmd) || !ref) {
    console.error("usage: session-decisions.mjs list <session> [--json] | of <decision id> [--json]");
    process.exit(2);
  }
  const find = modelFinder();
  const located = (d) => ({ ...d, model_at: find(d.model) });
  if (cmd === "list") {
    const id = sessionIdOf(ref);
    const label = sessionLabel(id), decisions = decisionsOf(id).map(located);
    console.log(json ? JSON.stringify({ session_id: id, ...label, decisions }, null, 2) : renderList(id, label, decisions));
    return;
  }
  const records = findDecision(ref).map((d) => ({ ...located(d), session: d.session_id ? sessionLabel(d.session_id) : null }));
  console.log(json ? JSON.stringify(records, null, 2) : renderOf(ref, records));
  if (!records.length) process.exit(1);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    main(process.argv.slice(2));
  } catch (err) {
    console.error(`session-decisions: ${err.message}`);
    process.exit(1);
  }
}
