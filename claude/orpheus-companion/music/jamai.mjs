// The door to jamai-core, Jerry's music tools (github.com/gmusic1007/jamai-core, MIT). It starts his own server,
// jamai-mcp, on this host, calls a tool by its name and ends the server. Nothing of jamai-core is copied here and nothing
// is sent out.
//
// It looks for jamai-mcp on the PATH, then in the folder the host names in MIADI_JAMAI_CORE_ROOT (the environment, else
// miadi.env). A host without it gets one sentence that says so.
import { spawn, spawnSync } from "node:child_process";
import { accessSync, constants, statSync } from "node:fs";
import { delimiter, dirname, join } from "node:path";
import { createInterface } from "node:readline";
import { hostValue } from "../scripts/companions.mjs";

/** The tools Orpheus calls. Those that publish, play on a speaker or a screen, or change an open score are never here. */
export const TOOLS = Object.freeze(["jamai_chords_audio"]);

/** What jamai-mcp gets of this process's environment, beside its PATH. Nothing else, so no token of the host reaches it. */
const PASSED = ["HOME", "LANG", "LC_ALL", "LC_CTYPE"];

const runs = (file) => { try { accessSync(file, constants.X_OK); return statSync(file).isFile(); } catch { return false; } };

/** Where jamai-mcp is on this host: { command, root }, with root null for the one on the PATH. Null when there is none. */
export function findJamai(env = process.env) {
  const onPath = (env.PATH ?? "").split(delimiter).filter(Boolean).map((folder) => join(folder, "jamai-mcp")).find(runs);
  if (onPath) return { command: onPath, root: null };
  const root = hostValue("MIADI_JAMAI_CORE_ROOT", env), command = root && join(root, "mcp", "jamai-mcp");
  return command && runs(command) ? { command, root } : null;
}

/** The commit of a checkout, because its version is the last release's until the next one. Null when it is not one. */
function commitOf(root) {
  const asked = root ? spawnSync("git", ["-c", `safe.directory=${root}`, "-C", root, "rev-parse", "--short", "HEAD"], { encoding: "utf8" }) : null;
  return asked?.status === 0 ? asked.stdout.trim() : null;
}

/**
 * Start jamai-mcp: { version, commit, call(tool, args), end() }. `call` gives the tool's text. Everything that fails throws
 * with one sentence. The caller ends it.
 */
export async function openJamai({ env = process.env, seconds = 120 } = {}) {
  const found = findJamai(env);
  if (!found) throw new Error("jamai-core is not on this host: jamai-mcp is not on the PATH, and MIADI_JAMAI_CORE_ROOT names no folder that holds it");
  // Its tools need numpy, which the system's Python has and another one first on the PATH may not. No .pyc is written beside them.
  const python = env.MIADI_PYTHON ? dirname(env.MIADI_PYTHON) : "/usr/bin";
  const server = spawn(found.command, [], { stdio: ["pipe", "pipe", "ignore"], env: { ...Object.fromEntries(PASSED.filter((name) => env[name]).map((name) => [name, env[name]])), PATH: [python, env.PATH].filter(Boolean).join(delimiter), PYTHONDONTWRITEBYTECODE: "1" } });
  const waiting = new Map();
  let last = 0, ended = null;
  const stop = (why) => { ended ??= why; for (const { no } of waiting.values()) no(new Error(ended)); waiting.clear(); };
  server.on("error", (error) => stop(`jamai-mcp did not start: ${error.message}`));
  server.on("close", (code) => stop(`jamai-mcp ended before it answered (exit ${code})`));
  server.stdin.on("error", () => {}); // it ended: "close" says so
  createInterface({ input: server.stdout }).on("line", (line) => {
    let message;
    try { message = JSON.parse(line); } catch { return; }
    const asked = waiting.get(message?.id);
    if (!asked) return;
    waiting.delete(message.id);
    if (message.error) asked.no(new Error(`jamai-mcp: ${message.error.message}`)); else asked.ok(message.result);
  });
  const ask = (method, params) => new Promise((ok, no) => {
    if (ended) { no(new Error(ended)); return; }
    const id = (last += 1), late = setTimeout(() => { waiting.delete(id); no(new Error(`jamai-mcp did not answer in ${seconds} s`)); }, seconds * 1000);
    waiting.set(id, { ok: (value) => { clearTimeout(late); ok(value); }, no: (error) => { clearTimeout(late); no(error); } });
    server.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`);
  });
  const end = () => { ended ??= "jamai-mcp was ended"; server.stdin.end(); server.kill(); };
  try {
    const { serverInfo } = await ask("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "orpheus-companion", version: "1" } });
    server.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n');
    return {
      version: serverInfo?.version ?? "unknown", commit: commitOf(found.root), end,
      async call(tool, args) {
        if (!TOOLS.includes(tool)) throw new Error(`${tool} is not one of the tools Orpheus calls`);
        const { content = [], isError } = await ask("tools/call", { name: tool, arguments: args });
        const text = content.map((one) => one.text ?? "").join("\n").trim();
        if (isError) throw new Error(`${tool}: ${text.split("\n").map((line) => line.trim()).filter(Boolean).slice(-2).join(", ") || "it failed"}`);
        return text;
      },
    };
  } catch (error) { end(); throw error; }
}
