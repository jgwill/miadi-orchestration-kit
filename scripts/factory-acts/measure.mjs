#!/usr/bin/env node
// Which acts agents did on the factory by a raw request, and which by a tool.
//
//   node scripts/factory-acts/measure.mjs --days 14 --out <folder>      collect (about a minute)
//
// It reads the shared session capture through @miadi/hooks-interpreter, the reader the capture's
// guard names, and writes two files in <folder>: `requests.jsonl`, one line per request, and
// `sessions.jsonl`, one line per session (account, launch, plugins, tools used, tools that failed).
// Request bodies and header values are never written. `table.mjs` reads the two files.
import { fork } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { isSiteTest, requestsOf, shapeOf } from "./requests.mjs";

const flag = (name, or) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : or; };
const root = process.env.MIADI_SESSIONDATA_ROOT || "/src/_sessiondata";
const readerPath = flag("reader", join(process.env.MIADI_SRC || "/a/src/Miadi", "packages/hooks-interpreter/dist/index.js"));
const reader = createRequire(import.meta.url)(readerPath);

const CALLS = /^(PreToolUse|pre_tool_call|pre_tool_use)$/;
const FAILED = /^(PostToolUseFailure)$/;
const DOORS = /\b(tide|inquiry-weave|mkepisode|mkchapter|mct|mctgo|miadi-run|miadi-hooks-interpret|mw-repomap|miaco|passages)\b/;

async function readOne(id, sinceMs) {
  const { events } = await reader.readSession(id, {
    root,
    fileFilter: (name, stem) => CALLS.test(stem) || FAILED.test(stem) || /^(terminal_binding|files_written)$/.test(stem) || /progressive/.test(name),
    lineFilter: (line, stem) => {
      if (stem === "terminal_binding") return true;
      if (stem === "files_written") return line.includes("/app/api/");
      if (CALLS.test(stem)) return true;
      if (FAILED.test(stem)) return line.includes('"mcp__');
      return line.includes('"tool_use"') && line.includes('"timestamp"');
    },
  });

  const stamps = new Map();
  const bindings = [];
  const routes = new Set();
  for (const e of events) {
    const p = e.payload;
    if (p.argv && p.user) bindings.push(p);
    if (typeof p.path === "string" && p.path.includes("/app/api/") && p.sha256) routes.add(p.path.slice(p.path.indexOf("/app/api/") + 4).replace(/\/route\.tsx?$/, "").replace(/\[[^\]]+\]/g, ":id"));
    if (p.message?.content && p.timestamp) for (const c of p.message.content) if (c.type === "tool_use" && c.id) stamps.set(c.id, p.timestamp);
  }

  const tools = {};
  const failed = {};
  const skills = {};
  const searched = [];
  const commands = {};
  const requests = [];
  const programs = new Map();
  let at = null;
  let account = bindings.at(-1)?.user ?? null;
  let calls = 0;
  const started = bindings[0]?.at ?? null;
  for (const e of events) {
    const p = e.payload;
    const isFailure = FAILED.test(e.native_event ?? "");
    if (e.canonical_event !== "tool.before" && !isFailure) continue;
    const tool = p.tool_name ?? "";
    if (isFailure) { failed[tool] = [...(failed[tool] ?? []), String(p.error ?? "").replace(/\s+/g, " ").slice(0, 160)].slice(-4); continue; }
    at = (!e.at_inferred && e.at) || stamps.get(p.tool_use_id) || at;
    if ((at ? Date.parse(at) : e.at ? Date.parse(e.at) : 0) < sinceMs) continue;
    calls++;
    account ??= /^\/home\/([^/]+)\//.exec(p.transcript_path ?? "")?.[1] ?? null;
    const input = p.tool_input ?? {};
    if (tool.startsWith("mcp__")) tools[tool] = (tools[tool] ?? 0) + 1;
    if (tool === "Skill") skills[input.skill] = (skills[input.skill] ?? 0) + 1;
    if (tool === "ToolSearch") searched.push(String(input.query ?? "").slice(0, 200));
    // A program written to a file sends its requests when a command runs it.
    if (tool === "Write" && /\.(mjs|cjs|js|ts|py|sh)$/.test(String(input.file_path ?? "")) && /\b(fetch|curl|urlopen|requests\.|httpx\.)/.test(String(input.content ?? ""))) programs.set(input.file_path, String(input.content));
    const code = typeof input.command === "string" ? input.command : typeof input.cmd === "string" ? input.cmd : tool === "REPL" ? String(input.code ?? "") : null;
    if (!code) continue;
    // A script's shell calls are captured one by one, so only what the script sends itself is read here.
    if (tool === "REPL" && !/\bfetch\s*\(/.test(code)) continue;
    if (tool !== "REPL") { const d = DOORS.exec(code.replace(/^\s*(cd [^;&]+(&&|;)\s*)+/, "").slice(0, 200)); if (d) commands[d[1]] = (commands[d[1]] ?? 0) + 1; }
    const inScript = String(p.tool_use_id ?? "").startsWith("repl_");
    const sent = requestsOf(tool === "REPL" ? code.replace(/await\s+(sh|\$)\s*\(?`[\s\S]*?`/g, "") : code);
    for (const [path, text] of programs) if (new RegExp(`\\b(node|python3?|bash|sh|tsx)\\b[^|;&\n]*${path.split("/").pop().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`).test(code)) sent.push(...requestsOf(text).map((r) => ({ ...r, form: "program file" })));
    for (const r of sent) {
      const shape = shapeOf(r.path);
      const own = [...routes].some((route) => shape === route || shape.startsWith(`${route}/:id`));
      requests.push({
        session: id, at, account, call: p.tool_use_id ?? null, service: r.service, method: r.method, shape,
        keys: r.query.split("&").map((q) => q.split("=")[0]).filter(Boolean).join(",") || undefined,
        form: r.form, script: inScript || tool === "REPL" || undefined,
        test: isSiteTest(r) ? "asks whether it answers, or draws a page" : own ? "the session was changing this route" : undefined,
      });
    }
  }
  if (calls === 0) return null;
  const argv = bindings.at(-1)?.argv ?? [];
  const plugins = argv.flatMap((a, i) => (argv[i - 1] === "--plugin-dir" ? [a.split("/").filter(Boolean).pop()] : /^--plugin-dir=/.test(a) ? [a.split("/").filter(Boolean).pop()] : []));
  return {
    session: { session: id, account, agent: bindings.at(-1)?.agent ?? null, started, alias: bindings.at(-1)?.launch_alias ?? null, name: bindings.at(-1)?.name?.name ?? null, headless: argv.includes("-p") || argv.includes("--print") || undefined, plugins, cwd: bindings.at(-1)?.cwd ?? null, calls, tools, failed, skills, searched, commands },
    requests,
  };
}

if (process.argv.includes("--worker")) {
  process.on("message", async ({ id, sinceMs }) => {
    try { process.send({ id, result: await readOne(id, sinceMs) }); } catch (error) { process.send({ id, error: String(error?.message ?? error) }); }
  });
} else {
  const days = Number(flag("days", "14"));
  const out = flag("out");
  if (!out) { console.error("usage: measure.mjs --out <folder> [--days 14] [--jobs 3]"); process.exit(2); }
  mkdirSync(out, { recursive: true });
  const until = new Date();
  const sinceMs = until.getTime() - days * 86_400_000;
  const dirs = reader.scanRoot(root).filter((d) => d.newestMs >= sinceMs).sort((a, b) => b.bytes - a.bytes);
  const files = { requests: join(out, "requests.jsonl"), sessions: join(out, "sessions.jsonl") };
  for (const f of Object.values(files)) writeFileSync(f, "");
  const failures = [];
  let withCalls = 0;
  let next = 0;
  const self = fileURLToPath(import.meta.url);
  await Promise.all(Array.from({ length: Number(flag("jobs", "3")) }, () => new Promise((done) => {
    const child = fork(self, ["--worker", "--reader", readerPath], { execArgv: ["--max-old-space-size=3000"] });
    const give = () => { if (next >= dirs.length) { child.disconnect(); done(); return; } child.send({ id: dirs[next++].id, sinceMs }); };
    child.on("message", ({ id, result, error }) => {
      if (error) failures.push(`${id}: ${error}`);
      if (result) { withCalls++; appendFileSync(files.sessions, JSON.stringify(result.session) + "\n"); if (result.requests.length) appendFileSync(files.requests, result.requests.map((r) => JSON.stringify(r)).join("\n") + "\n"); }
      give();
    });
    child.on("exit", (code) => { if (code) { failures.push(`a reader stopped with ${code}`); done(); } });
    give();
  })));
  writeFileSync(join(out, "measure.json"), JSON.stringify({ since: new Date(sinceMs).toISOString(), until: until.toISOString(), days, directories: dirs.length, sessions_with_calls: withCalls, failures }, null, 1) + "\n");
  console.log(`${withCalls} sessions with calls, of ${dirs.length} written to since ${new Date(sinceMs).toISOString()}; ${failures.length} not read`);
  if (failures.length) console.log(failures.slice(0, 5).join("\n"));
  if (!existsSync(files.requests)) process.exit(1);
}
