// node --test hooks/through-a-link.test.mjs
// The scripts of this plugin are a link to those of mia-episode-companion. A script that compares the link with its real
// path does nothing here, and ends with success. Each script the hooks name is
// called with a word it does not know, at both places.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const hooks = dirname(fileURLToPath(import.meta.url)), scripts = [...new Set([...readFileSync(join(hooks, "hooks.json"), "utf8").matchAll(/scripts\/([\w-]+\.mjs)/g)].map(([, name]) => name))];

const answer = (path) => { const { status, stdout, stderr } = spawnSync(process.execPath, [path, "no-such-word"], { encoding: "utf8", input: "{}" }); return { status, stdout, stderr }; };

test("the hooks name scripts of the other plugin", () => assert.ok(scripts.length >= 3, scripts.join()));

for (const name of scripts) test(`${name} answers from Orpheus's folder as from its own`, () => assert.deepEqual(answer(join(hooks, "..", "scripts", name)), answer(join(hooks, "..", "..", "mia-episode-companion", "scripts", name))));
