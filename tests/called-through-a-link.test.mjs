// node --test tests/called-through-a-link.test.mjs
// The plugins carry skills as links. Node gives a script the link's path in argv and its real path in import.meta.url,
// so a script that compares the two as they are does nothing when an agent calls it in its skill's folder, and ends with success.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { lstatSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url))), folders = (path) => { try { return readdirSync(path); } catch { return []; } };
const links = folders(join(root, "claude")).flatMap((plugin) => folders(join(root, "claude", plugin, "skills")).map((skill) => join(root, "claude", plugin, "skills", skill))).filter((path) => lstatSync(path).isSymbolicLink());
const commands = links.flatMap((link) => readdirSync(realpathSync(link), { recursive: true }).filter((file) => file.endsWith(".mjs") && !file.endsWith(".test.mjs")).map((file) => join(link, file))).filter((path) => readFileSync(path, "utf8").includes("process.argv[1]"));
const answer = (path) => { const { status, stdout, stderr } = spawnSync(process.execPath, [path, "--help"], { encoding: "utf8", input: "", timeout: 20000 }); return { status, said: (stdout + stderr).replaceAll(dirname(path), "") }; };

test("there are commands that a plugin reaches through a link", () => assert.ok(commands.length >= 4, String(commands.length)));

for (const path of commands) test(`${relative(root, path)} answers as it does at its own place`, () => {
  const own = answer(realpathSync(path)); assert.notEqual(own.said, ""); assert.deepEqual(answer(path), own);
});

test("the story format's builder answers through a link", () => {
  const folder = mkdtempSync(join(tmpdir(), "called-through-a-link-"));
  try { symlinkSync(join(root, "packages", "miadi-twine", "format", "build.mjs"), join(folder, "build.mjs")); assert.equal(spawnSync(process.execPath, [join(folder, "build.mjs")]).status, 2); } finally { rmSync(folder, { recursive: true, force: true }); }
});
