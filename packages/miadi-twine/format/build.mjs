#!/usr/bin/env node
// Makes `format.js` of Miadi Companion: Chapbook's file at the digest of the lock, unchanged inside, and two marked blocks of ours.
// Reads no clock and nothing from the network, so the same sources give the same bytes.
//   node format/build.mjs <chapbook format.js> <out folder>
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { pin, readLock, sha256 } from "../lib/lock.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const text = (path) => readFileSync(join(here, path), "utf8");
export const BEGIN = "<!-- miadi-companion:begin -->", END = "<!-- miadi-companion:end -->", DATA = "{{STORY_DATA}}", HEAD = "</head>";

/** A story format's fields, read from the text of its file and never run. */
export function readFormat(file) {
  const source = String(file);
  return JSON.parse(source.slice(source.indexOf("{"), source.lastIndexOf("}") + 1));
}

/** Chapbook's `source` again, from ours. */
export const withoutOurBlocks = (source) => source.split(BEGIN).map((part, i) => (i ? part.slice(part.indexOf(END) + END.length) : part)).join("");

export function buildFormat(chapbookFile, lock = readLock()) {
  const about = JSON.parse(text("format.json"));
  const engine = pin(lock, about.engine), found = sha256(chapbookFile);
  if (found !== engine.sha256) throw new Error(`${about.engine}: expected ${engine.sha256}, found ${found}`);
  const chapbook = readFormat(chapbookFile);
  for (const place of [HEAD, DATA]) if (chapbook.source.split(place).length !== 2) throw new Error(`${about.engine}: ${place} is not there exactly once`);

  const notices = `Miadi Companion ${about.version}\n\n${text("../LICENSE").trim()}\n\nThe engine is ${chapbook.name} ${chapbook.version}, unchanged:\n\n${text("../notices/chapbook-2.3.1.LICENSE").trim()}\n\n${text("../notices/chapbook-2.3.1-bundled.txt").trim()}`;
  if (notices.includes("--")) throw new Error("a notice holds two hyphens, which would end its comment");
  const words = Object.fromEntries(["en", "fr"].map((language) => [language, { book: JSON.parse(text(`../words/${language}.json`)).book }]));
  const script = text("src/companion.js").replace("__WORDS__", () => JSON.stringify(words)).replace("__DECISION__", () => text("../lib/decision.mjs").replace(/^\/\/.*\n/gm, "").replace(/^export /gm, "").trim());
  const look = text("src/look.css");
  for (const [name, part] of [["companion.js", script], ["look.css", look]]) if (/<\/(script|style)|\{\{STORY_/i.test(part)) throw new Error(`${name} holds text that would end its element or be replaced`);
  // The look is in the head, so it is there before anything is drawn. The script needs the story, and comes right after it.
  const first = `${BEGIN}<!--\n${notices}\n--><style>\n${look}</style>${END}`, second = `${BEGIN}<script>\n${script}</script>${END}`;
  const source = chapbook.source.replace(HEAD, () => first + HEAD).replace(DATA, () => DATA + second);
  if (withoutOurBlocks(source) !== chapbook.source) throw new Error("the engine changed");
  const { name, version, author, description, url, license } = about;
  return `window.storyFormat(${JSON.stringify({ name, version, author, description, url, license, proofing: false, source })});\n`;
}

if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [chapbook, out] = process.argv.slice(2);
  if (!chapbook || !out) { console.error("node format/build.mjs <chapbook format.js> <out folder>"); process.exit(2); }
  const file = buildFormat(readFileSync(chapbook));
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, "format.js"), file);
  console.log(`${join(out, "format.js")} ${Buffer.byteLength(file)} bytes, sha256 ${sha256(file)}`);
}
