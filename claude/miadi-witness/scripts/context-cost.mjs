#!/usr/bin/env node
// context-cost — what a Claude Code session's context cost, read from its own transcript.
// Guillaume, 2026-12-10 (Episode 259): "we want to have some analysis and some potential observable
// of how much we save ... the difference between using Jev and filling up context".
//
// usage: context-cost.mjs <transcript.jsonl | claude session id> [--since <ISO time>] [--jumps N] [--json]
//        [--input 4] [--cache-read 0.20] [--cache-write 4] [--output 20]   (US$ per million tokens)
//
// Reads `usage` once per assistant message id: calls, input, cache writes, cache reads, output, the
// context the last call carried, and the N largest jumps of context between two calls with the tools
// the earlier call used (what a read, a skill load or a pasted file added). Prices default to Claude
// Opus 5.5's list prices (claude-api skill, cached 2026-11-03); a 1-hour cache write is priced at the
// input price unless --cache-write says otherwise, so the total is a floor. Nothing leaves the host.
// The receipt beside a read-gate run: the gate prints what Jev was paid; this prints what the seat paid.
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";

export function findTranscript(ref, home = homedir()) {
  if (existsSync(ref)) return ref;
  const root = join(home, ".claude", "projects");
  for (const dir of existsSync(root) ? readdirSync(root) : []) {
    const p = join(root, dir, `${ref}.jsonl`);
    if (existsSync(p)) return p;
  }
  throw new Error(`no transcript for ${ref} under ${root}`);
}

export function measure(lines, { since = null, jumps = 5 } = {}) {
  const seen = new Set();
  const calls = [];
  for (const line of lines) {
    if (!line.trim()) continue;
    let r;
    try { r = JSON.parse(line); } catch { continue; }
    const m = r.message || {};
    if (r.type !== "assistant" || !m.usage) continue;
    const tools = (m.content || []).filter((c) => c.type === "tool_use").map((c) => c.name);
    // Claude Code writes one line per content block of a message: count its usage once, keep every tool.
    if (seen.has(m.id)) { calls.find((c) => c.id === m.id)?.tools.push(...tools); continue; }
    seen.add(m.id);
    const u = m.usage;
    calls.push({
      id: m.id,
      at: r.timestamp,
      input: u.input_tokens || 0,
      write: u.cache_creation_input_tokens || 0,
      read: u.cache_read_input_tokens || 0,
      output: u.output_tokens || 0,
      tools,
    });
  }
  const ctx = (c) => c.input + c.write + c.read;
  // Times are compared as instants: a --since with an offset (13:17-05:00) and a transcript in UTC (18:17Z)
  // name the same moment (jgwill/miadi-orchestration-kit#225).
  const from = since ? Date.parse(since) : null;
  if (since && Number.isNaN(from)) throw new Error(`--since is not a time: ${since}`);
  const window = from === null ? calls : calls.filter((c) => Date.parse(c.at) > from);
  const sum = (k) => window.reduce((a, c) => a + c[k], 0);
  const steps = [];
  for (let i = 0; i + 1 < window.length; i++) {
    steps.push({ at: window[i].at, added: ctx(window[i + 1]) - ctx(window[i]), after_tools: window[i].tools });
  }
  steps.sort((a, b) => b.added - a.added);
  return {
    calls: window.length,
    input: sum("input"),
    cache_write: sum("write"),
    cache_read: sum("read"),
    output: sum("output"),
    last_context: window.length ? ctx(window[window.length - 1]) : 0,
    largest_jumps: steps.slice(0, jumps),
  };
}

export function price(m, p = { input: 4, cacheRead: 0.2, cacheWrite: 4, output: 20 }) {
  const usd = (m.input * p.input + m.cache_write * p.cacheWrite + m.cache_read * p.cacheRead + m.output * p.output) / 1e6;
  return Math.round(usd * 10000) / 10000;
}

// What a token kept out of the context saves: it is not written once and not re-read by each later call.
export function avoided(tokens, laterCalls, p = { cacheRead: 0.2, cacheWrite: 4 }) {
  return Math.round(((tokens * p.cacheWrite) + tokens * laterCalls * p.cacheRead) / 1e6 * 10000) / 10000;
}

function main(argv) {
  const args = { jumps: 5, since: null, json: false, input: 4, cacheRead: 0.2, cacheWrite: 4, output: 20 };
  const rest = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--json") args.json = true;
    else if (a === "--since") args.since = argv[++i];
    else if (a === "--jumps") args.jumps = Number(argv[++i]);
    else if (a === "--input") args.input = Number(argv[++i]);
    else if (a === "--cache-read") args.cacheRead = Number(argv[++i]);
    else if (a === "--cache-write") args.cacheWrite = Number(argv[++i]);
    else if (a === "--output") args.output = Number(argv[++i]);
    else rest.push(a);
  }
  if (!rest[0]) { console.error("usage: context-cost.mjs <transcript.jsonl | session id> [--since ISO] [--jumps N] [--json]"); return 2; }
  const file = findTranscript(rest[0]);
  const m = measure(readFileSync(file, "utf8").split("\n"), args);
  const usd = price(m, args);
  if (args.json) { console.log(JSON.stringify({ transcript: file, ...m, usd_floor: usd })); return 0; }
  console.log(`transcript ${file}${args.since ? ` since ${args.since}` : ""}`);
  console.log(`calls ${m.calls} · input ${m.input} · cache write ${m.cache_write} · cache read ${m.cache_read} · output ${m.output}`);
  console.log(`context now ${m.last_context} tokens, re-read by every next call · cost ≥ $${usd} at $${args.input}/$${args.cacheRead}/$${args.cacheWrite}/$${args.output} per M (input/cache read/cache write/output)`);
  for (const j of m.largest_jumps) console.log(`+${j.added} tokens after the call at ${j.at} (${j.after_tools.join(", ") || "no tool"})`);
  return 0;
}

if (import.meta.url === `file://${process.argv[1]}`) process.exit(main(process.argv.slice(2)));
