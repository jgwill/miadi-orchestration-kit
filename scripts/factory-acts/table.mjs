#!/usr/bin/env node
// The table of acts: how often each was done by a raw request, by whom, its door, and why the door
// was not used.   node scripts/factory-acts/table.mjs --in <folder of measure.mjs> [--json] [--left-out]
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const flag = (name) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : undefined; };
const lines = (f) => readFileSync(f, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));

export function loadActs(file = fileURLToPath(new URL("acts.json", import.meta.url))) {
  const { acts } = JSON.parse(readFileSync(file, "utf8"));
  return acts.map((a) => ({ ...a, match: a.requests.map((r) => { const [service, method, path] = r.split(" "); return { service, method: new RegExp(`^${method}$`), path: new RegExp(path) }; }) }));
}

export function actOf(acts, r) {
  const service = r.service ?? "site";
  return acts.find((a) => a.match.some((m) => m.service === service && m.method.test(r.method) && m.path.test(r.shape))) ?? null;
}

/** Why a session sent the request itself. The first that holds. */
export function reasonOf(act, session, at) {
  if (!act.door) return act.taught_raw ? "no door, and a skill teaches the request" : "no door";
  if (act.door.since && at && at < act.door.since) return "the door did not exist yet";
  const names = [act.door.name, ...(act.door.also ?? [])];
  if (act.door.kind === "tool") {
    const own = (tool) => names.includes(tool.split("__").pop());
    if (Object.keys(session.failed ?? {}).some((t) => t.includes(`_${act.door.server}__`))) return "the server refused this session";
    if (!(session.plugins ?? []).includes(act.door.carried_by)) return "not listed: the session had no plugin that carries it";
    if (Object.keys(session.tools ?? {}).some(own)) return "the session used the tool, and sent the request too";
    return "listed, and never called";
  }
  if (act.door.kind === "command") return Object.keys(session.commands ?? {}).some((c) => names.some((n) => n.startsWith(c))) ? "the session used the command, and asked the site too" : "listed, and never called";
  return "the same content is on the disk";
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = flag("in");
  if (!dir) { console.error("usage: table.mjs --in <folder> [--json] [--left-out]"); process.exit(2); }
  const acts = loadActs();
  const sessions = new Map(lines(join(dir, "sessions.jsonl")).map((s) => [s.session, s]));
  const all = lines(join(dir, "requests.jsonl"));
  const requests = all.filter((r) => !r.test);
  const rows = new Map(acts.map((a) => [a.id, { act: a, n: 0, sessions: new Set(), script: 0, reasons: {} }]));
  const left = {};
  for (const r of requests) {
    const a = actOf(acts, r);
    if (!a) { const k = `${r.service ?? "?"} ${r.method} ${r.shape}`; left[k] = (left[k] ?? 0) + 1; continue; }
    const row = rows.get(a.id);
    row.n++;
    if (r.script) row.script++;
    row.sessions.add(r.session);
    const why = reasonOf(a, sessions.get(r.session) ?? {}, r.at);
    (row.reasons[why] ??= new Set()).add(r.session);
  }
  const used = {};
  for (const s of sessions.values()) for (const [t, n] of Object.entries(s.tools)) { const k = t.split("__").pop(); used[k] ??= { n: 0, sessions: 0 }; used[k].n += n; used[k].sessions++; }
  const out = [...rows.values()].map((r) => ({
    act: r.act.id, says: r.act.says, requests: r.n, sessions: r.sessions.size, in_scripts: r.script,
    door: r.act.door ? r.act.door.name : null,
    by_door: r.act.door ? [r.act.door.name, ...(r.act.door.also ?? [])].reduce((t, n) => t + (used[n]?.n ?? 0), 0) : 0,
    why: Object.fromEntries(Object.entries(r.reasons).map(([k, v]) => [k, v.size])),
  }));
  const placed = requests.filter((r) => actOf(acts, r));
  const summary = { sessions_with_calls: sessions.size, sessions_by_request: new Set(placed.map((r) => r.session)).size, requests: placed.length, commands: new Set(placed.map((r) => r.call)).size, tests: all.length - requests.length, left_out: Object.values(left).reduce((a, b) => a + b, 0) };
  if (process.argv.includes("--json")) console.log(JSON.stringify({ summary, acts: out }, null, 1));
  else {
    console.log(JSON.stringify(summary));
    console.log("| act | requests/sessions | through a door | door | why the request |\n|---|---|---|---|---|");
    for (const r of out) console.log(`| ${r.says} | ${r.requests}/${r.sessions} | ${r.by_door || ""} | ${r.door ? `\`${r.door}\`` : "none"} | ${Object.entries(r.why).map(([k, n]) => `${k} (${n})`).join("; ")} |`);
  }
  if (process.argv.includes("--left-out")) console.log(Object.entries(left).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${n} ${k}`).join("\n"));
}
