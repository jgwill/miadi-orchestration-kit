// What a compiled page says, read as text, and whether it says what the reader's form says (PA1, PA2, PA3, PA5).
import { canonical } from "./reader.mjs";
import { linkLines } from "./story.mjs";
import { decode, paragraphs } from "./words.mjs";

const ENTITIES = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'", "#39": "'", "#x27": "'", "#34": '"' };
const unescape = (html) => html.replace(/&(lt|gt|amp|quot|apos|#39|#x27|#34);/g, (_, name) => ENTITIES[name]);
const attributes = (tag) => Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, k, v]) => [k, unescape(v)]));

/** The story inside a page Tweego or Twine wrote. Nothing of the page is run. */
export function readStory(html) {
  // The engine's own code names the element too, so the one with attributes is the story.
  const story = /<tw-storydata (?=[^>]*name=)((?:[^>"]|"[^"]*")*)>([\s\S]*?)<\/tw-storydata>/.exec(html);
  if (!story) throw new Error("no story in this page");
  const own = (role) => [...story[2].matchAll(new RegExp(`<(script|style)[^>]*role="${role}"[^>]*>([\\s\\S]*?)</\\1>`, "g"))].map((m) => m[2].trim()).join("\n");
  const passages = [...story[2].matchAll(/<tw-passagedata((?:[^>"]|"[^"]*")*)>([\s\S]*?)<\/tw-passagedata>/g)].map(([, tag, body]) => ({ ...attributes(tag), text: unescape(body) }));
  return { ...attributes(story[1]), script: own("script"), stylesheet: own("stylesheet"), passages };
}

const INSERTS = /^\{miadi [^\n]*\}$/m;
/** A story passage in its parts: the words before the links, decoded, the links as written, the line of inserts. */
export function partsOf(text, lines) {
  const inserts = INSERTS.exec(text)?.[0] ?? "", blocks = text.replace(INSERTS, "").trim().split(/\n{2,}/);
  let first = blocks.length;
  while (first > 0 && /\]\]$/.test(blocks[first - 1]) && /^[^[\n]{1,40}: \[\[/.test(blocks[first - 1])) first--;
  return { words: decode(blocks.slice(0, first).join("\n\n")), links: blocks.slice(first), inserts, expected: lines };
}

export function parity(form, html, format) {
  const story = readStory(html), page = new Map(story.passages.map((p) => [p.name, p])), out = [];
  const add = (code, name, refused) => out.push({ code, name, state: refused.length ? "refused" : "passed", say: refused });
  add("PA1", "the reader's form in the page", page.get("companion-data")?.text.trim() === canonical(form) ? [] : ["companion-data is not the reader's form"]);
  const ids = form.passages.map((p) => p.id), extra = [...page.keys()].filter((name) => name !== "companion-data" && !ids.includes(name));
  const parts = new Map(form.passages.map((p) => [p.id, page.has(p.id) ? partsOf(page.get(p.id).text, linkLines(form, p.concept)) : null]));
  add("PA2", "the same passages and words", [
    ...ids.filter((id) => !page.has(id)).map((id) => `${id} is not in the page`), ...extra.map((name) => `${name} is only in the page`),
    ...form.passages.filter((p) => parts.get(p.id) && parts.get(p.id).words !== paragraphs(p.text)).map((p) => `${p.id} has other words`),
  ]);
  add("PA3", "the same links", form.passages.filter((p) => parts.get(p.id) && JSON.stringify(parts.get(p.id).links) !== JSON.stringify(parts.get(p.id).expected)).map((p) => `${p.id} has other links`));
  add("PA5", "the format of the lock", story.format === format.name && story["format-version"] === format.version ? [] : [`expected ${format.name} ${format.version}, found ${story.format} ${story["format-version"]}`]);
  return out;
}
