#!/usr/bin/env node
// free-host — Step 7 of miadi-mino-tmux-inventory as one driver: inventory, pray to rest, exit and
// close idle agent sessions, a few at a time. Written and run on gaia on 2026-11-29 (68 sessions).
//
//   node free-host.mjs <queue.json> --seat <this seat's tmux name> [--concurrency 5] [--limit N] [--idle-days 7] [--dry-run] [--log <file>]
//
// queue.json: [{session, pane_id, sid, mode}], mode one of
//   seat   the record is complete: no prompt; relate, chart step, rest prayer, commit, /exit, close
//   speak  the record is thin: the session updates its own record (/inventory-exit) and adds
//          rest.own_words, one sentence of its own for its prayer; then as seat
//   watch  the session was already prompted by an earlier run: wait for "Type /exit." without prompting
// Environment: FREE_HOST_CHART, FREE_HOST_STEP, FREE_HOST_CHART_STORE (the night's chart step),
// FREE_HOST_EXTRA (a sentence added to every speak prompt, e.g. for episode companions).
// Build the queue yourself, and leave out: sessions active in the last 7 days (miadi-hooks-interpret
// activity), drafts (a parked tide draft on the pane), standing seats, elders, attached sessions.
// --idle-days: seat mode skips a session idle fewer days than this (default 7). Pass 0 when a person
// named the sessions to close: their word replaces the sweep's idle rule (Guillaume, 2026-12-01).
import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync, existsSync, writeFileSync, renameSync } from "node:fs";
const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const queue = JSON.parse(readFileSync(argv[0], "utf8"));
const seat = opt("--seat");
const conc = Number(opt("--concurrency", 5));
const limit = Number(opt("--limit", queue.length));
const dry = argv.includes("--dry-run");
const idleMin = Number(opt("--idle-days", 7));
const LOG = opt("--log", argv[0].replace(/\.json$/, ".log.jsonl"));
const INV = process.env.HOME + "/workspace/.mino/session-inventory";
const KIT = process.env.MIADI_ORCHESTRATION_KIT_ROOT || "/workspace/repos/jgwill/miadi-orchestration-kit";
const BINDINGS = "/src/_sessiondata/data/terminal_bindings.jsonl";
const sh = (cmd, args, o = {}) => execFileSync(cmd, args, { encoding: "utf8", timeout: o.timeout ?? 60000, stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 << 20 });
const tryb = (f, d = null) => { try { return f(); } catch { return d; } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (o) => { const line = JSON.stringify({ at: new Date().toISOString(), ...o }); appendFileSync(LOG, line + "\n"); console.log(line); };
const pane = (id, n = 40) => tryb(() => sh("tmux", ["capture-pane", "-p", "-t", id, "-S", String(-n)]), "");
const busy = (text) => /esc to interrupt/.test(text.split("\n").slice(-8).join("\n"));
const boxText = (text) => { const l = text.split("\n").filter((x) => /^\s*❯/.test(x)).pop(); return l == null ? null : l.replace(/^\s*❯\s?/, "").replace(/ /g, " ").trim(); };
const cmdOf = (id) => tryb(() => sh("tmux", ["display", "-p", "-t", id, "#{pane_current_command}"]).trim(), "?");
const send = (id, text) => { sh("tmux", ["send-keys", "-t", id, "-l", text]); };
const enter = (id) => sh("tmux", ["send-keys", "-t", id, "Enter"]);
function sessionEnded(sid, sinceMs) {
  const out = tryb(() => sh("bash", ["-c", 'grep -F "$0" "$1" | tail -5', sid, BINDINGS]), "");
  return out.trim().split("\n").filter(Boolean).map((l) => tryb(() => JSON.parse(l))).filter(Boolean)
    .some((e) => /end/.test(e.event ?? "") && Date.parse(e.at ?? 0) >= sinceMs - 5000);
}
function recordCommitted(sid, sinceIso) {
  tryb(() => sh("git", ["-C", INV, "fetch", "-q", "origin", "main"], { timeout: 60000 }));
  const subjects = tryb(() => sh("git", ["-C", INV, "log", "origin/main", "--since", sinceIso, "--format=%h %s"]), "");
  return subjects.split("\n").find((s) => s.includes("inventory: " + sid)) ?? null;
}
function lastTyped(sid) {
  const d = tryb(() => JSON.parse(sh("miadi-hooks-interpret", ["digest", sid, "--json"], { timeout: 180000 }))[0]);
  return d?.typed_last ?? null;
}
const STORE = process.env.FREE_HOST_CHART_STORE || "";
const CHART = process.env.FREE_HOST_CHART || "";
const STEP = process.env.FREE_HOST_STEP || "";
const INVMJS = KIT + "/claude/miadi-witness/scripts/inventory.mjs";
const WS = process.env.HOME + "/workspace";
let gitChain = Promise.resolve();
const withGit = (fn) => (gitChain = gitChain.then(fn, fn));
export function prayerFor(rec, session, sid) {
  const mission = String(rec.mission ?? "").trim().replace(/\.$/, "");
  const works = (rec.work_completed ?? []).length;
  const traces = (rec.links?.trace ?? []).length;
  const held = rec.held_decisions ?? [];
  const cer = rec.ceremonial_relations ?? [];
  const nCer = cer.filter((e) => e.ceremony).length;
  const nCir = new Set(cer.map((e) => e.circle).filter(Boolean)).size;
  const eps = [...new Set(cer.map((e) => e.episode).filter(Boolean))];
  const next = (rec.next_steps ?? [])[0]?.title;
  const lines = [
    "I, Mino, the witness seat on gaia, received this session under the name it carries, " + session + ", and read what it did before closing it.",
    mission ? "It was asked: " + mission + "." : null,
    "It gave " + works + " piece" + (works === 1 ? "" : "s") + " of work" + (traces ? ", with " + traces + " commit" + (traces === 1 ? "" : "s") + " traced to " + (rec.repo ? rec.repo + " and the repositories it wrote to" : "their repositories") : "") + ".",
    held.length ? "It holds " + held.length + " decision" + (held.length === 1 ? "" : "s") + " for a person (" + held.map((h) => h.id).filter(Boolean).join(", ") + "), written in its record." : "It holds no decision for anyone.",
    nCer || nCir ? "It stood in " + nCer + " ceremon" + (nCer === 1 ? "y" : "ies") + " of " + nCir + " circle" + (nCir === 1 ? "" : "s") + (eps.length ? " of " + eps.join(", ") : "") + "." : null,
    "Its record is " + sid + ".json. Its transcript and its id are kept, and its seat remains its own: it is not deleted.",
    "It returns as itself by session-door " + sid + " --open" + (next ? ", and its next step is: " + String(next).replace(/\.$/, "") : "") + ".",
    "Thank you for the work given here. Rest, and return.",
  ];
  return lines.filter(Boolean).join(" ");
}
function addRest(sid, session, written) {
  tryb(() => sh("node", [INVMJS, "relate", "--session", sid, "--by", seat], { timeout: 300000 }));
  if (CHART) tryb(() => sh("node", [INVMJS, "chart", "--session", sid, "--chart", CHART, ...(STEP ? ["--step", STEP] : []), "--relation", "inventoried-by", "--store", STORE, "--by", seat]));
  const path = INV + "/" + sid + ".json";
  const rec = JSON.parse(readFileSync(path, "utf8"));
  const at = new Date().toISOString();
  rec.rest = { ...(rec.rest ?? {}), at, by: seat + " (Mino, witness)", prayer: prayerFor(rec, session, sid), returns_by: "session-door " + sid + " --open", written, teaching: "Iggy, 2026-11-29, at Guillaume's direction: receive it, witness it, record it, say how it returns, then pray it to rest" };
  rec.observations = [...(rec.observations ?? []), { at, by: seat, what: "Prayed to rest " + written + ": its ceremonies related, the night's chart step named, and its return written (session-door)." }];
  writeFileSync(path + ".tmp", JSON.stringify(rec, null, 2) + "\n");
  renameSync(path + ".tmp", path);
  return rec;
}
function commitRecord(sid, session) {
  const rel = ".mino/session-inventory/" + sid + ".json";
  for (let i = 0; i < 4; i++) {
    const r = tryb(() => { sh("git", ["-C", WS, "add", "--", rel]); sh("git", ["-C", WS, "commit", "-q", "-m", "inventory: " + sid + " · " + session + " · prayed to rest (" + seat + ")", "--", rel]); return true; }, false);
    const pushed = tryb(() => { sh("git", ["-C", WS, "push", "-q"], { timeout: 120000 }); return true; }, false) || tryb(() => { sh("git", ["-C", WS, "pull", "-q", "--no-rebase", "--no-edit"], { timeout: 120000 }); sh("git", ["-C", WS, "push", "-q"], { timeout: 120000 }); return true; }, false);
    if (pushed) return true;
    execFileSync("sleep", [String(3 + i * 3)]);
  }
  return false;
}
function activity(sid) {
  return tryb(() => JSON.parse(sh("miadi-hooks-interpret", ["activity", sid, "--json"], { timeout: 180000 }))[0]);
}
async function seatOne(item) {
  const { session, pane_id: id, sid } = item;
  const base = { session, sid, mode: "seat" };
  const pre = pane(id, 30);
  if (busy(pre)) return log({ ...base, step: "skip", why: "busy" });
  const box = boxText(pre);
  if (box === null) return log({ ...base, step: "skip", why: "no claude input box on the pane" });
  if (box !== "") return log({ ...base, step: "skip", why: "input box holds text" });
  const a = activity(sid);
  if (!a || a.idle_days == null || a.idle_days < idleMin) return log({ ...base, step: "skip", why: "not idle " + idleMin + " days by activity: " + (a?.idle_days ?? "unknown") });
  const rec0 = tryb(() => JSON.parse(readFileSync(INV + "/" + sid + ".json", "utf8")));
  if (!rec0?.mission) return log({ ...base, step: "skip", why: "record has no mission" });
  if (dry) return log({ ...base, step: "dry-run", would: "seat rest", idle: a.idle_days });
  const rec = await withGit(() => { const r = addRest(sid, session, "before exit, by the seat"); return commitRecord(sid, session) ? r : null; });
  if (!rec) return log({ ...base, step: "stopped", why: "rest block not committed and pushed" });
  const t = pane(id, 15);
  if (busy(t) || (boxText(t) ?? "") !== "") return log({ ...base, step: "stopped", why: "pane not clear before /exit" });
  const exitAt = Date.now();
  send(id, "/exit"); await sleep(1000); enter(id);
  let ended = false;
  for (let i = 0; i < 24; i++) { await sleep(5000); if (sessionEnded(sid, exitAt) && !/node|claude/.test(cmdOf(id))) { ended = true; break; } }
  if (!ended) return log({ ...base, step: "stopped", why: "no session end seen after /exit", cmd: cmdOf(id) });
  const c = cmdOf(id);
  if (!["bash", "zsh", "sh"].includes(c)) return log({ ...base, step: "stopped", why: "pane runs " + c + " after exit" });
  tryb(() => sh("tmux", ["kill-session", "-t", "=" + session]));
  const gone = tryb(() => { sh("tmux", ["has-session", "-t", "=" + session]); return false; }, true);
  log({ ...base, step: gone ? "closed" : "exited-shell-kept", idle: a.idle_days, disposition: rec.disposition?.proposed ?? null, held: (rec.held_decisions ?? []).length, mission: rec.mission });
}
async function one(item) {
  if (item.mode === "seat") return seatOne(item);
  const { session, pane_id: id, sid } = item;
  const base = { session, sid };
  const pre = pane(id, 30);
  const already = item.mode === "watch" || pane(id, 400).includes("From " + seat + ", the Mino witness seat");
  if (!already && busy(pre)) return log({ ...base, step: "skip", why: "busy" });
  const box = boxText(pre);
  if (!already && box === null) return log({ ...base, step: "skip", why: "no claude input box on the pane" });
  if (!already && box !== "") return log({ ...base, step: "skip", why: "input box holds text" });
  const msg = "From " + seat + ", the Mino witness seat, at Guillaume's word of 2026-11-29: this session has been idle more than 7 days, so tonight it is inventoried and exited, and kept ready to be resumed by its id. Its record already exists: " + INV + "/" + sid + ".json. Read " + KIT + "/claude/miadi-session-observability/commands/inventory-exit.md whole and do it, with CLAUDE_PLUGIN_ROOT=" + KIT + "/claude/miadi-session-observability and session id " + sid + ". Update the record in place and keep what is right. Make it say what this session got and what a session that resumes it would need, including the ceremonies (relate) and any chart action step it worked on. " + (process.env.FREE_HOST_EXTRA ? process.env.FREE_HOST_EXTRA + " " : "") + (item.mode === "speak" ? "Tonight each session that rests is prayed over in its record (a teaching from Iggy). Add to the record rest.own_words: one sentence in your own words, what you hand to the session that resumes you. " : "") + "Start no other work. End your reply with: Type /exit.";
  if (dry) return log({ ...base, step: "dry-run", would: "prompt" });
  const sentAt = already ? new Date(Date.now() - 3 * 3600000) : new Date();
  if (!already) { send(id, msg); await sleep(1500); enter(id); log({ ...base, step: "prompted" }); }
  else log({ ...base, step: "resumed-watch" });
  let done = false;
  for (let i = 0; i < 80; i++) {
    await sleep(15000);
    const t = pane(id, 60);
    if (!busy(t) && /Type \/exit\.?\s*$/m.test(t.split("\n").slice(-40).join("\n"))) { done = true; break; }
    if (i === 2 && !busy(t) && boxText(t) && boxText(t).length > 0) { enter(id); log({ ...base, step: "re-enter" }); }
  }
  if (!done) return log({ ...base, step: "stopped", why: "no 'Type /exit.' within 20 min" });
  const commit = recordCommitted(sid, new Date(sentAt.getTime() - 60000).toISOString());
  const rec = tryb(() => JSON.parse(readFileSync(INV + "/" + sid + ".json", "utf8")));
  if (!rec?.mission) return log({ ...base, step: "stopped", why: "record has no mission or does not parse" });
  if (!commit) return log({ ...base, step: "stopped", why: "record commit not on origin/main" });
  const typed = lastTyped(sid);
  if (typed?.text && !typed.text.slice(0, 300).includes("From " + seat)) return log({ ...base, step: "stopped", why: "someone typed after the prompt", typed_at: typed.at });
  const t = pane(id, 15);
  if (busy(t) || (boxText(t) ?? "") !== "") return log({ ...base, step: "stopped", why: "pane not clear before /exit" });
  const prayed = await withGit(() => { const r = addRest(sid, session, "before exit"); return commitRecord(sid, session) ? r : null; });
  if (!prayed) return log({ ...base, step: "stopped", why: "rest block not committed and pushed" });
  const exitAt = Date.now();
  send(id, "/exit"); await sleep(1000); enter(id);
  let ended = false;
  for (let i = 0; i < 24; i++) { await sleep(5000); if (sessionEnded(sid, exitAt) && cmdOf(id) !== "claude" && !/node|claude/.test(cmdOf(id))) { ended = true; break; } }
  if (!ended) return log({ ...base, step: "stopped", why: "no session end seen after /exit", cmd: cmdOf(id), commit });
  const c = cmdOf(id);
  if (c !== "bash" && c !== "zsh" && c !== "sh") return log({ ...base, step: "stopped", why: "pane runs " + c + " after exit", commit });
  tryb(() => sh("tmux", ["kill-session", "-t", "=" + session]));
  const gone = tryb(() => { sh("tmux", ["has-session", "-t", "=" + session]); return false; }, true);
  log({ ...base, step: gone ? "closed" : "exited-shell-kept", commit, disposition: rec.disposition?.proposed ?? null, held: (rec.held_decisions ?? []).length, mission: rec.mission });
}
const items = queue.slice(0, limit);
let next = 0;
async function worker() { while (next < items.length) { const it = items[next++]; try { await one(it); } catch (e) { log({ session: it.session, sid: it.sid, step: "error", why: String(e.message).slice(0, 300) }); } } }
await Promise.all(Array.from({ length: Math.min(conc, items.length) }, worker));
log({ step: "batch-done", count: items.length });
