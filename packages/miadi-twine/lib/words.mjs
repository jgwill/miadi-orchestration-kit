// The words of a passage are plain text. The characters Chapbook or Markdown would read as code are written as
// references, from one table (`characters.json`), and the same table brings the words back.
import { readFileSync } from "node:fs";

const TABLE = JSON.parse(readFileSync(new URL("./characters.json", import.meta.url), "utf8"));
const BACK = new Map(Object.entries(TABLE).map(([character, reference]) => [reference, character]));
const ALWAYS = /[&<>[\]{}*_`~#\\|@$^=+]/g;
const as = (character) => TABLE[character];

/** `-`, `.`, `)` and `:` stay as they are in prose, and are written as references only where they would be read as code. */
export function encode(text) {
  return text
    .replace(ALWAYS, as)
    .replace(/^([ \t]*)([-:])/gm, (_, space, c) => space + as(c))
    .replace(/--/g, as("-") + as("-"))
    .replace(/^([ \t]*\d+)([.)])/gm, (_, start, c) => start + as(c))
    .replace(/:(?=\/\/)/g, as(":"))
    .replace(/\b(www)\./gi, (_, www) => www + as("."));
}
export const decode = (text) => text.replace(/&#\d+;/g, (reference) => BACK.get(reference) ?? reference);

/** Paragraphs are separated by one empty line. A line that begins with spaces would be read as a block of code. */
export const paragraphs = (text) => text.replace(/\r\n?/g, "\n").trim().split(/\n[ \t]*\n+/).map((p) => p.split("\n").map((l) => l.trim()).join(" ")).join("\n\n");
export const wordsOf = (language) => JSON.parse(readFileSync(new URL(`../words/${language.slice(0, 2) === "fr" ? "fr" : "en"}.json`, import.meta.url), "utf8"));
