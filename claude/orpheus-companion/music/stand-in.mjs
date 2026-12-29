// For the tests only: a host with nothing of jamai-core on it, a server that stands in for jamai-mcp, and a small tune.
// Synthetic sound only, never a person's recording.
import { after } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { TOOLS } from "./jamai.mjs";
import { MEASURE } from "./music.mjs";

export const which = (name) => spawnSync("sh", ["-c", `command -v ${name}`], { encoding: "utf8" }).stdout.trim();
const built = [MEASURE, "songbird", "jeremyai"].every((names) => [names].flat().some((name) => existsSync(join(process.env.MIADI_SRC || "/src/Miadi", "packages", name, "dist"))));
export const skip = which("ffmpeg") && built ? false : "needs ffmpeg and a built Miadi checkout (MIADI_SRC)";
export const dir = mkdtempSync(join(tmpdir(), "orpheus-jamai-"));
after(() => rmSync(dir, { recursive: true, force: true }));

// ── a host with nothing of jamai-core: ffmpeg and node on the PATH, no folder named, no miadi.env ──
export const bare = join(dir, "bare"), etc = join(dir, "etc"), own = join(dir, "tmp"); // a temporary folder no other process writes in
mkdirSync(bare); mkdirSync(etc); mkdirSync(own);
for (const [name, path] of [["ffmpeg", which("ffmpeg")], ["node", process.execPath]]) if (path) symlinkSync(path, join(bare, name));
export const none = { ...process.env, TMPDIR: own, PATH: bare, MIADI_JAMAI_CORE_ROOT: "", MIADI_ETC: etc, MIADI_PYTHON: join(bare, "python3"), MIADI_BEAT_THIS_LOCK: `orpheus-test-${process.pid}` };

/** A folder that holds a jamai-mcp which answers with `answer(tool, arguments)`, a function given as text, has the tools named, and writes down what it is asked. */
export function standIn(name, answer, { folder = "", tools = TOOLS } = {}) {
  const root = join(dir, name), file = join(root, folder, "jamai-mcp"), asked = join(root, "asked.jsonl");
  mkdirSync(join(root, folder), { recursive: true });
  writeFileSync(file, `#!/usr/bin/env node
const { appendFileSync, readFileSync, writeFileSync } = require("node:fs"), { spawn } = require("node:child_process");
writeFileSync(${JSON.stringify(join(root, "env.json"))}, JSON.stringify(process.env));
const answer = ${answer};
console.log("a line that is not an answer");
require("node:readline").createInterface({ input: process.stdin }).on("line", (line) => {
  const { id, method, params } = JSON.parse(line);
  appendFileSync(${JSON.stringify(asked)}, line + "\\n");
  if (id === undefined) return;
  const result = method === "initialize" ? { serverInfo: { name: "jamai-core", version: "9.8.7" } } : method === "tools/list" ? { tools: ${JSON.stringify(tools.map((tool) => ({ name: tool })))} } : answer(params.name, params.arguments);
  if (result !== null) console.log(JSON.stringify({ jsonrpc: "2.0", id, result }));
});
`);
  chmodSync(file, 0o755);
  return { root, file, env: () => JSON.parse(readFileSync(join(root, "env.json"), "utf8")), asked: () => readFileSync(asked, "utf8").trim().split("\n").map((line) => JSON.parse(line)) };
}
export const says = (text, isError = false) => `() => (${JSON.stringify({ content: [{ type: "text", text }], isError })})`;

/** Notes that begin at the times given. */
export function notes(file, times, seconds, length = 0.5) {
  const rate = 22050, samples = new Float32Array(seconds * rate);
  times.forEach((time, n) => {
    for (let i = 0; i < length * rate; i += 1) {
      const t = i / rate, turn = 2 * Math.PI * 440 * 2 ** (([57, 60, 64, 60, 57][n % 5] - 69) / 12) * t;
      samples[Math.round(time * rate) + i] = 0.2 * Math.min(1, t / 0.012, (length - t) / 0.03) * (Math.sin(turn) + 0.5 * Math.sin(2 * turn) + 0.25 * Math.sin(3 * turn));
    }
  });
  writeFileSync(`${file}.f32`, Buffer.from(samples.buffer));
  assert.equal(spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "f32le", "-ar", String(rate), "-ac", "1", "-i", `${file}.f32`, file]).status, 0);
  return file;
}
/** Five notes at 100 a minute, starting after a second and a half of silence. */
export const tune = (file) => notes(file, [1.5, 2.1, 2.7, 3.3, 3.9], 6);
/** Seven notes that keep no beat, so Orpheus is unsure of the one it reads. */
export const loose = (file) => notes(file, [1, 1.47, 2.35, 2.72, 3.66, 4.27, 5.02], 6, 0.3);
