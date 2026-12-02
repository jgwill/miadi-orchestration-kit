#!/usr/bin/env node
// drafts-inventory — the inventory of draft session preparation: the mctgo drafts tide keeps, and
// the tmux sessions they are typed in (`mctgo-<yyMMddHHmm>`, opened by `mctdraft`). A draft is not
// a session, so it has its own records, in drafts/ beside the session records (SCHEMA.md there,
// section Drafts).
//
// Guillaume, 2026-12-02: "exit draft (mctgo-*) that were sent already and are completed. Do not
// close draft that were not sent. Please also develop ways to inventory 'draft session
// preparation' ... to inventory this type of tmux session as well".
//
//   drafts-inventory.mjs [plan] [--json]       one line per drafting tmux session and what may be
//                                              done with it; writes nothing
//   drafts-inventory.mjs write [--by <seat>]   write drafts/<draft id>.json for each mctgo draft,
//                                              drafts/sessions/<tmux name>.json for each drafting
//                                              session, and derived_from_draft on each session
//                                              record a draft started
//   drafts-inventory.mjs closed <tmux name>... --by <seat> [--note <text>]
//                                              record that those drafting sessions were closed;
//                                              refused while the tmux session still exists
//
// A drafting session's verdict:
//   holds-unsent      a draft in it is typing, parked, ready, launching, restoring or restored. Keep it.
//   no-launch         nothing was sent from it. Keep it, and read the pane.
//   launched-running  its line started a session that still runs an agent. Keep it until that ends.
//   launched-ended    its line was sent and the session it started has ended. It may be closed.
//
// The words stay on this host. Nothing here asks tide for --text, and from tide's events only the
// fields named in EVOLUTION_FIELDS are kept: a versioned event carries the words in payload.text.
// Reads `tide drafts list --json --all`, tide's draft events ($MIADI_HOME or ~/.miadi/navigator,
// then drafts/events.jsonl), tmux, and the binding lines. Never types into a pane, never closes a
// tmux session, never withdraws a draft.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { inventoryDir, isHeadless } from "./inventory.mjs";
import { defaultPaths, readBindings } from "../service/threads.mjs";

export const OPEN_STATES = new Set(["typing", "parked", "ready", "launching", "restoring", "restored"]);
const SHELLS = new Set(["bash", "zsh", "sh", "fish", "dash"]);
const EVOLUTION_FIELDS = ["version", "chars", "lines", "reason"];

const sh = (cmd, args, opts = {}) => {
  try {
    return execFileSync(cmd, args, { encoding: "utf8", timeout: 20_000, stdio: ["ignore", "pipe", "ignore"], ...opts });
  } catch {
    return null;
  }
};

export const eventsFile = (env = process.env) =>
  env.TIDE_DRAFT_EVENTS || join(env.MIADI_HOME || join(homedir(), ".miadi", "navigator"), "drafts", "events.jsonl");

/** The tmux session a pane address names: "mctgo-1:0.0" gives "mctgo-1". */
export const paneSession = (pane) => String(pane ?? "").split(":")[0] || null;

/** One line per event of one draft, with only the fields that carry no words. */
export function evolutionOf(events) {
  return events
    .filter((e) => typeof e.event_type === "string" && e.event_type.startsWith("tide.draft."))
    .sort((a, b) => String(a.occurred_at).localeCompare(String(b.occurred_at)))
    .map((e) => {
      const line = { at: e.occurred_at, event: e.event_type, state: e.event_type.slice("tide.draft.".length) };
      for (const key of EVOLUTION_FIELDS) if (e.payload?.[key] !== undefined && e.payload[key] !== null) line[key] = e.payload[key];
      return line;
    });
}

/** The episodes and issues a draft's labels name. */
export function relatedOf(labels = {}) {
  const episodes = [...new Set((labels.addresses ?? []).filter((a) => /^miadi-chronicle:/.test(a)).map((a) => `miadi-chronicle://${Number(a.replace(/^miadi-chronicle:\/{0,2}/, ""))}`))];
  return { episodes, issues: [...new Set(labels.issues ?? [])] };
}

/** The record of one draft (SCHEMA.md, Drafts). Never holds the draft's text. */
export function draftRecord(draft, events = []) {
  const started = draft.started_session_id ?? null;
  const labels = { ...(draft.labels ?? {}) };
  delete labels.text;
  return {
    draft_id: draft.id,
    kind: draft.kind ?? null,
    pane: draft.pane ?? null,
    tmux_session: paneSession(draft.pane),
    team: draft.team ?? labels.team ?? null,
    target_session: draft.target_session ?? null,
    session_id: draft.session_id ?? started,
    state: draft.state,
    labels,
    version: draft.version ?? null,
    chars: draft.chars ?? null,
    evolution: evolutionOf(events),
    opened_at: draft.opened_at ?? null,
    sent_at: draft.sent_at ?? null,
    closed_at: draft.closed_at ?? null,
    started_session: draft.started_session ?? null,
    became: started ? `${started}.json` : null,
    related: relatedOf(labels),
  };
}

/** The sessions a pane's screen says mct new started: its "Attach: tmux attach -t <name>" lines. */
export function launchedFromScreen(screen) {
  return [...new Set([...String(screen ?? "").matchAll(/Attach: tmux attach -t (\S+)/g)].map((m) => m[1]))];
}

export function verdictOf({ open, launched }) {
  if (open.length) return "holds-unsent";
  if (!launched.length) return "no-launch";
  if (launched.some((l) => l.state === "running")) return "launched-running";
  return "launched-ended";
}

function readDraftsAll() {
  const out = sh(process.env.MIADI_TIDE_BIN || "tide", ["drafts", "list", "--json", "--all"], { timeout: 90_000, maxBuffer: 64 * 1024 * 1024 });
  if (out === null) throw new Error("tide drafts list --json --all failed");
  return out.split("\n").filter(Boolean).map((l) => JSON.parse(l));
}

function readEvents(file = eventsFile()) {
  const byDraft = new Map();
  if (!existsSync(file)) return byDraft;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    if (!line) continue;
    let e;
    try { e = JSON.parse(line); } catch { continue; }
    const id = String(e.subject?.id ?? "").replace(/^draft:/, "");
    if (!id) continue;
    if (!byDraft.has(id)) byDraft.set(id, []);
    byDraft.get(id).push({ occurred_at: e.occurred_at, event_type: e.event_type, payload: Object.fromEntries(EVOLUTION_FIELDS.map((k) => [k, e.payload?.[k]])) });
  }
  return byDraft;
}

const tmuxSessions = () => (sh("tmux", ["list-sessions", "-F", "#{session_name}"]) ?? "").split("\n").filter(Boolean);
const paneCommands = (name) => (sh("tmux", ["list-panes", "-s", "-t", `=${name}`, "-F", "#{pane_current_command}"]) ?? "").split("\n").filter(Boolean);
const screenOf = (name) => sh("tmux", ["capture-pane", "-p", "-J", "-S", "-", "-t", `=${name}:`]) ?? "";
const teamOf = (name) => (sh("tmux", ["show-options", "-v", "-t", `=${name}:`, "@miadi-team"]) ?? "").trim() || null;

/** The latest binding line naming each session, headless runs left out. */
function bindingsByName() {
  const byName = new Map();
  const { lines } = readBindings(defaultPaths().bindings);
  for (const line of lines) {
    if (isHeadless(line.argv)) continue;
    const name = line.name?.name ?? line.tmux?.session;
    if (!name) continue;
    const prev = byName.get(name);
    if (!prev || String(line.at) >= String(prev.at)) byName.set(name, line);
  }
  return byName;
}

function launchedState(name, sessionId, bindings, live) {
  const line = bindings.get(name);
  const id = sessionId ?? line?.session_id ?? null;
  const running = live.has(name) && paneCommands(name).some((c) => !SHELLS.has(c));
  const record = id && existsSync(join(inventoryDir(), `${id}.json`)) ? `${id}.json` : null;
  return {
    tmux_session: name,
    session_id: id,
    state: running ? "running" : "ended",
    tmux_open: live.has(name),
    last_binding: line ? { event: line.event, at: line.at } : null,
    record,
  };
}

export function survey() {
  const drafts = readDraftsAll();
  const events = readEvents();
  const live = new Set(tmuxSessions());
  const bindings = bindingsByName();
  const drafting = [...live].filter((name) => name.startsWith("mctgo-") || drafts.some((d) => d.kind === "mctgo" && paneSession(d.pane) === name && OPEN_STATES.has(d.state)));
  const sessions = drafting.sort().map((name) => {
    const mine = drafts.filter((d) => paneSession(d.pane) === name && d.state !== "dismissed");
    const open = mine.filter((d) => OPEN_STATES.has(d.state));
    const names = new Map();
    for (const d of mine) {
      if (d.started_session) names.set(d.started_session, { sid: d.started_session_id ?? null, evidence: `tide.draft.started ${d.id}` });
      else if (d.state === "sent" && d.kind === "mctgo" && d.target_session && !names.has(d.target_session)) names.set(d.target_session, { sid: null, evidence: `tide.draft.sent ${d.id}` });
    }
    for (const n of launchedFromScreen(screenOf(name))) if (!names.has(n)) names.set(n, { sid: null, evidence: "screen: Attach line printed by mct new" });
    const launched = [...names].map(([n, { sid, evidence }]) => ({ ...launchedState(n, sid, bindings, live), evidence }));
    return {
      tmux_session: name,
      kind: "draft-preparation",
      team: teamOf(name),
      drafts: mine.map((d) => ({ draft_id: d.id, kind: d.kind, state: d.state, target_session: d.target_session ?? null })),
      open: open.map((d) => d.id),
      launched,
      verdict: verdictOf({ open, launched }),
    };
  });
  return { drafts, events, sessions };
}

function writeIfChanged(file, record, stamp) {
  const prev = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null;
  const strip = (r) => JSON.stringify({ ...r, observed_at: undefined, first_observed_at: undefined, observed_by: undefined, closed: undefined });
  if (prev && strip(prev) === strip(record)) return false;
  const out = { ...record, ...stamp(prev) };
  if (prev?.closed) out.closed = prev.closed;
  writeFileSync(`${file}.tmp`, `${JSON.stringify(out, null, 2)}\n`);
  renameSync(`${file}.tmp`, file);
  return true;
}

function write(by) {
  const dir = inventoryDir();
  const draftsDir = join(dir, "drafts");
  const sessionsDir = join(draftsDir, "sessions");
  mkdirSync(sessionsDir, { recursive: true });
  const { drafts, events, sessions } = survey();
  const now = new Date().toISOString();
  const stamp = (prev) => ({ first_observed_at: prev?.first_observed_at ?? now, observed_at: now, observed_by: by });
  const written = [];
  for (const d of drafts.filter((x) => x.kind === "mctgo" && x.state !== "dismissed")) {
    const file = join(draftsDir, `${d.id}.json`);
    if (writeIfChanged(file, draftRecord(d, events.get(d.id) ?? []), () => ({}))) written.push(file);
    if (d.started_session_id) {
      const rec = join(dir, `${d.started_session_id}.json`);
      if (existsSync(rec)) {
        const r = JSON.parse(readFileSync(rec, "utf8"));
        if (r.derived_from_draft !== d.id) {
          r.derived_from_draft = d.id;
          writeFileSync(`${rec}.tmp`, `${JSON.stringify(r, null, 2)}\n`);
          renameSync(`${rec}.tmp`, rec);
          written.push(rec);
        }
      }
    }
  }
  for (const s of sessions) {
    const file = join(sessionsDir, `${s.tmux_session}.json`);
    if (writeIfChanged(file, s, stamp)) written.push(file);
  }
  return { written, sessions };
}

function closed(names, by, note) {
  const live = new Set(tmuxSessions());
  const sessionsDir = join(inventoryDir(), "drafts", "sessions");
  const written = [];
  for (const name of names) {
    if (live.has(name)) throw new Error(`${name} is still open: close it first, then record it`);
    const file = join(sessionsDir, `${name}.json`);
    if (!existsSync(file)) throw new Error(`${name} has no drafting record: run write before closing it`);
    const r = JSON.parse(readFileSync(file, "utf8"));
    r.closed = { at: new Date().toISOString(), by, ...(note ? { note } : {}), verdict_at_close: r.verdict };
    writeFileSync(`${file}.tmp`, `${JSON.stringify(r, null, 2)}\n`);
    renameSync(`${file}.tmp`, file);
    written.push(file);
  }
  return written;
}

const line = (s) => `${s.verdict.padEnd(17)} ${s.tmux_session}${s.open.length ? ` · ${s.open.length} unsent` : ""}${s.launched.map((l) => ` · ${l.tmux_session} ${l.state}${l.session_id ? ` ${l.session_id.slice(0, 8)}` : ""}`).join("")}`;

export function main(argv) {
  const opt = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : null; };
  const command = argv[0] && !argv[0].startsWith("--") ? argv[0] : "plan";
  if (argv.includes("-h") || argv.includes("--help") || !["plan", "write", "closed"].includes(command)) {
    console.log("usage: drafts-inventory.mjs [plan] [--json] | write [--by <seat>] | closed <tmux name>... --by <seat> [--note <text>]");
    return argv.includes("-h") || argv.includes("--help") ? 0 : 2;
  }
  if (command === "closed") {
    const by = opt("--by");
    const note = opt("--note");
    const names = argv.slice(1).filter((a, i, all) => !a.startsWith("--") && !["--by", "--note"].includes(all[i - 1]));
    if (!by || !names.length) { console.error("closed needs <tmux name>... and --by <seat>"); return 2; }
    for (const f of closed(names, by, note)) console.log(f);
    return 0;
  }
  if (command === "write") {
    const { written, sessions } = write(opt("--by") ?? process.env.MIADI_SEAT ?? "drafts-inventory");
    if (argv.includes("--json")) console.log(JSON.stringify({ written, sessions: sessions.map((s) => ({ tmux_session: s.tmux_session, verdict: s.verdict })) }));
    else { for (const s of sessions) console.log(line(s)); console.log(`${written.length} file(s) written`); }
    return 0;
  }
  const { sessions } = survey();
  if (argv.includes("--json")) console.log(JSON.stringify(sessions));
  else for (const s of sessions) console.log(line(s));
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { process.exitCode = main(process.argv.slice(2)); } catch (error) { console.error(`drafts-inventory: ${error.message}`); process.exitCode = 1; }
}
