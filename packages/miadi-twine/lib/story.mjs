// One Twee 3 story from the reader's form. The text of a passage, its links by kind, then one line of inserts.
import { createHash } from "node:crypto";
import { encode, paragraphs, wordsOf } from "./words.mjs";
import { canonical } from "./reader.mjs";

export function ifid(companionId) {
  const b = createHash("sha256").update(companionId).digest().subarray(0, 16);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  return b.toString("hex").toUpperCase().replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}

/** The order of reading: by the first phrase that says the concept. */
export function order(form) {
  const start = new Map(form.phrases.map((p) => [p.id, p.start_s]));
  const first = (c) => Math.min(...c.cues.map((id) => start.get(id)));
  return form.concepts.map((c, i) => ({ ...c, at: first(c), i })).sort((a, b) => a.at - b.at || a.i - b.i);
}

export function linkLines(form, conceptId) {
  const { links: w } = wordsOf(form.language), concept = new Map(form.concepts.map((c) => [c.id, c]));
  const to = (id) => `[[${encode(concept.get(id).label)}->${concept.get(id).passage}]]`;
  const lines = [
    [w.read_first, form.links.filter((l) => l.kind === "prerequisite" && l.to === conceptId).map((l) => l.from)],
    [w.then, form.links.filter((l) => l.kind === "prerequisite" && l.from === conceptId).map((l) => l.to)],
    [w.part_of, form.links.filter((l) => l.kind === "part_of" && l.from === conceptId).map((l) => l.to)],
    [w.holds, form.links.filter((l) => l.kind === "part_of" && l.to === conceptId).map((l) => l.from)],
    [w.related, form.links.filter((l) => l.kind === "related" && [l.from, l.to].includes(conceptId)).map((l) => (l.from === conceptId ? l.to : l.from))],
  ];
  return lines.filter(([, ids]) => ids.length).map(([word, ids]) => `${word}: ${ids.map(to).join(" · ")}`);
}

export function twee(form, format, title = null) {
  // The last scene goes on to the film's end, which may come a little after its own.
  const reading = order(form), windowOf = (at) => form.windows.findIndex((w, i) => w.start_s <= at && (at < w.end_s || i === form.windows.length - 1));
  const phrase = new Map(form.phrases.map((p) => [p.id, p])), passage = new Map(form.passages.map((p) => [p.id, p]));
  const column = new Map(), blocks = [];
  for (const c of reading) {
    const p = passage.get(c.passage), row = Math.max(0, windowOf(c.at)), x = column.get(row) ?? 0;
    column.set(row, x + 1);
    const tags = ["concept", ...new Set(c.cues.map((id) => form.windows[windowOf(phrase.get(id).start_s)]?.id).filter(Boolean))];
    // Inserts alone between two empty lines, so Markdown leaves what they draw as it is.
    const inserts = [...(p.decision ? [`{miadi decision ${p.id}}`] : []), `{miadi film ${p.id}}`, ...(p.claim || p.next_inquiry ? [`{miadi reading ${p.id}}`] : []), `{miadi sources ${p.id}}`, `{miadi flag ${p.id}}`, "{miadi return}"].join(" ");
    const lines = linkLines(form, c.id);
    blocks.push(`:: ${p.id} [${tags.join(" ")}] {"position":"${100 + x * 150},${100 + row * 150}"}\n${encode(paragraphs(p.text))}\n\n${lines.length ? `${lines.join("\n\n")}\n\n` : ""}${inserts}\n`);
  }
  const data = { ifid: ifid(form.companion_id), format: format.name, "format-version": format.version, start: reading[0].passage, zoom: 1 };
  return [
    `:: StoryTitle\n${title ?? form.companion_id}\n`,
    `:: StoryData\n${JSON.stringify(data, null, 2)}\n`,
    ...blocks,
    `:: companion-data [generated] {"position":"100,${100 + form.windows.length * 150}"}\n${canonical(form)}\n`,
  ].join("\n");
}
