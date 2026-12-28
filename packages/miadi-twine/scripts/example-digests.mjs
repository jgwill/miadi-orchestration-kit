#!/usr/bin/env node
// Builds the example with the tools of the lock and compares it with fixtures/companion/example/expected.json.
//   node scripts/example-digests.mjs [--write]    --write keeps the digests found, after a change of the format
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { build } from "../lib/book.mjs";
import { sha256 } from "../lib/lock.mjs";

const at = (name) => fileURLToPath(new URL(`../fixtures/companion/example/${name}`, import.meta.url)), title = "The seed library";
const { files } = await build(at("companion.json"), { film: at("film"), title });
const found = `${JSON.stringify({ title, sha256: { "book.twee": sha256(files["book.twee"]), "book.html": sha256(files["book.html"]) } }, null, 2)}\n`;
if (process.argv[2] === "--write") writeFileSync(at("expected.json"), found);
if (readFileSync(at("expected.json"), "utf8") !== found) { console.error(`the example does not build to expected.json. Found:\n${found}`); process.exit(1); }
console.log("the example builds to the digests of expected.json");
