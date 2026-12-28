// LN1 to LN9, a manifest that is safe to draw, and C1 to C13 of the Film Companion family: their meaning is there
// (jgwill/Miadi, rispecs/film-companion/03), their code is here. A result is `passed`, `refused` or `not_taken`.
import { readFileSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { basename, resolve, sep } from "node:path";
import { sha256 } from "./lock.mjs";
import { validate } from "./schema.mjs";
import { opensToAll, readersForm } from "./reader.mjs";
import { readRule } from "./decision.mjs";
import { CUE_FORMATS, digestOf, measuredSeconds } from "./film.mjs";

const SCHEMA = JSON.parse(readFileSync(new URL("../schema/companion.schema.json", import.meta.url), "utf8"));
const SCHEMES = ["https", "rise", ...["chronicle", "circle", "ceremony", "review", "foundation", "notebook", "prototype", "tracing", "media"].map((k) => `miadi-${k}`)];
const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
/** The most ways to choose the facts of one table that the lint reads. The largest table of a book had 49,152. */
const MOST_ANSWERS = 200_000;
const list = (v) => (Array.isArray(v) ? v : []);
const result = (code, name, refused, reason) => ({ code, name, state: reason ? "not_taken" : refused.length ? "refused" : "passed", say: reason ? [reason] : refused });

function* strings(value, at = "") {
  if (typeof value === "string") yield [at, value];
  else if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) yield* strings(v, Array.isArray(value) ? `${at}[${v?.id ?? k}]` : at ? `${at}.${k}` : k);
}

/** What stops a decision table from answering whatever the reader chooses. */
function unanswered({ id, sources, decision: d }) {
  const at = `passages[${id}].decision`, out = d.facts.filter((f) => f.on_the_day >= f.choices.length).map((f) => `${at}.facts[${f.name}].on_the_day is not one of its choices`);
  if (!sources.includes(d.source)) out.push(`${at}.source names ${d.source}, which the sources of its passage do not list`);
  for (const one of d.rules) if (!d.outcomes.some((o) => o.name === one.then)) out.push(`${at}.rules: ${one.then} is not one of its outcomes`);
  if (d.rules.at(-1).if !== "otherwise") out.push(`${at}.rules: the last rule is not "otherwise"`);
  if (out.length) return out;
  // What a reader can choose, whole: a rule stops reading at its first part that settles it, so a fault can hide behind it.
  const chosen = d.facts.map(() => 0);
  let left = d.facts.reduce((n, f) => n * f.choices.length, 1);
  if (left > MOST_ANSWERS) return [`${at}: its facts can be chosen in ${left} ways, and ${MOST_ANSWERS} are read`];
  try {
    const rules = d.rules.map((one) => readRule(one.if));
    for (; left; left -= 1) {
      const values = Object.fromEntries([...d.bars.map((b) => [b.name, b.value]), ...d.facts.map((f, i) => [f.name, f.choices[chosen[i]].value])]);
      for (const holds of rules) holds(values);
      for (let i = 0; i < chosen.length && ++chosen[i] === d.facts[i].choices.length; i += 1) chosen[i] = 0;
    }
  } catch (e) { out.push(`${at}.rules: ${e.message}`); }
  return out;
}

/** `text` is the file as its authors saved it, `answer` the audience answer or null. */
export function lint(text, manifest, answer = null) {
  const m = manifest, all = [...strings(m)];
  const addresses = all.filter(([at]) => /(^|\.)(address|media_ref|approval|consent)$/.test(at));
  const words = [
    ...list(m.passages).flatMap((p) => [[`passages[${p.id}].text`, p.text], [`passages[${p.id}].next_inquiry`, p.next_inquiry]]),
    ...list(m.windows).map((w) => [`windows[${w.id}].title`, w.title]), ...list(m.concepts).map((c) => [`concepts[${c.id}].label`, c.label]),
    ...list(m.phrases).map((p) => [`phrases[${p.id}].text`, p.text]),
  ].filter(([, v]) => typeof v === "string");
  const shape = validate(SCHEMA.$defs.authorsManifest, m, SCHEMA);
  let hidden = [];
  if (!shape.length) {
    const open = new Set(readersForm(m, answer).form.sources.map((s) => s.id));
    hidden = m.sources.filter((s) => !open.has(s.id)).flatMap((s) => [s.title, s.address, s.words].filter(Boolean).flatMap((secret) => words.filter(([, v]) => v.includes(secret)).map(([at]) => `${at} holds words of ${s.id}, which its audience may not open`)));
  }
  return [
    result("LN1", "a tag in a text", all.filter(([, v]) => /<[A-Za-z/!]/.test(v)).map(([at]) => `${at} holds "<" before a letter, "/" or "!"`)),
    result("LN2", "an address of another kind", addresses.filter(([, v]) => !SCHEMES.includes(/^([a-z][a-z0-9+.-]*):/i.exec(v)?.[1].toLowerCase())).map(([at, v]) => `${at}: ${v.slice(0, 60)}`)),
    result("LN3", "a folder of this host", all.filter(([, v]) => v.includes(homedir() + sep) || /(^|[\s("'])(\/(home|Users|root|srv|tmp|var|opt|mnt)\/|~\/|[A-Za-z]:\\|file:)/.test(v)).map(([at]) => `${at} names a folder of a machine`)),
    result("LN4", "the form of an id", ["windows", "concepts", "passages", "sources"].flatMap((k) => list(m[k]).filter((x) => !ID.test(x?.id ?? "")).map((x) => `${k}: ${JSON.stringify(x?.id)}`))),
    result("LN5", "a passage of more than 120 words", list(m.passages).filter((p) => (p.text ?? "").trim().split(/\s+/).length > 120).map((p) => `passages[${p.id}]: ${p.text.trim().split(/\s+/).length} words`)),
    result("LN6", "the shape of the manifest", [...shape, ...[...text.matchAll(/"(start_s|end_s|duration_s)"\s*:\s*(-?\d+\.\d{4,})/g)].map((x) => `${x[1]}: ${x[2]} has more than three decimals`)]),
    result("LN7", "words of a source that stays closed", hidden),
    result("LN9", "a decision that does not answer", shape.length ? [] : m.passages.filter((p) => p.decision).flatMap(unanswered)),
    result("LN8", "nothing written", [...list(m.passages).filter((p) => !p.text?.trim()).map((p) => `passages[${p.id}].text`), ...list(m.windows).filter((w) => !w.title?.trim()).map((w) => `windows[${w.id}].title`), ...list(m.concepts).filter((c) => !c.label?.trim()).map((c) => `concepts[${c.id}].label`)]),
  ];
}

/** `film` is the film's folder, `media` the film's file when it is elsewhere. Without them the checks on files are not taken. */
export async function checks(text, m, { film = null, media = null, answer = null, now = Date.now() } = {}) {
  const out = [], add = (...a) => out.push(result(...a));
  // The film's address gives its place in the film folder. An address of another kind gives its name.
  const inFolder = m.film.media_ref.split(`/film/${m.film.film_id}/`)[1] ?? basename(m.film.media_ref);
  const mediaFile = media ?? (film && resolve(film, inFolder));
  const attempt = async (code, name, fn, missing) => {
    if (missing) return add(code, name, [], missing);
    try { add(code, name, await fn()); } catch (e) { add(code, name, [e.code === "ENOENT" ? `${basename(e.path ?? "")} is not there` : e.message]); }
  };
  const expected = (what, a, b) => (a === b ? [] : [`${what}: expected ${a}, found ${b}`]);
  const noFilm = mediaFile ? null : "no film was given", noFolder = film ? null : "no film folder was given";
  const cuePath = () => realpathSync(resolve(film, m.cues.path));

  await attempt("C1", "render_mismatch", async () => expected("film.sha256", m.film.sha256, await digestOf(mediaFile)), noFilm);
  await attempt("C2", "duration_mismatch", () => {
    const found = measuredSeconds(mediaFile);
    if (found === null) return ["the film's file does not say its length: an MP4 file is read, and no other"];
    return Math.abs(found - m.film.duration_s) > 0.1 ? [`film.duration_s: expected ${m.film.duration_s}, found ${found.toFixed(3)}`] : [];
  }, noFilm);
  await attempt("C3", "cue_mismatch", () => expected("cues.sha256", m.cues.sha256, sha256(readFileSync(cuePath()))), noFolder);
  add("C4", "time_base_unknown", expected("cues.time_base", "film", m.cues.time_base));
  const w = m.windows;
  add("C5", "window_order", [
    ...(w[0].start_s === 0 ? [] : [`windows[${w[0].id}] starts at ${w[0].start_s} and not at 0`]),
    ...w.filter((x) => x.end_s <= x.start_s).map((x) => `windows[${x.id}] ends before it starts`),
    ...w.slice(1).flatMap((x, i) => (x.start_s === w[i].end_s ? [] : [`windows[${x.id}] starts at ${x.start_s}, and the one before ends at ${w[i].end_s}`])),
    ...(Math.abs(w.at(-1).end_s - m.film.duration_s) > 0.5 ? [`the last window ends at ${w.at(-1).end_s}, and the film at ${m.film.duration_s}`] : []),
  ]);
  const phrases = new Map(m.phrases.map((p) => [p.id, p]));
  const inFilm = [
    ...m.phrases.filter((p) => p.end_s <= p.start_s || p.end_s > m.film.duration_s + 0.1).map((p) => `phrases[${p.id}] lies outside the film`),
    ...m.concepts.flatMap((c) => c.cues.filter((id) => !phrases.has(id)).map((id) => `concepts[${c.id}] names the phrase ${id}, which is not there`)),
  ];
  if (inFilm.length || !film) add("C6", "cue_out_of_place", inFilm, inFilm.length ? null : noFolder);
  else await attempt("C6", "cue_out_of_place", () => {
    const read = CUE_FORMATS[m.cues.format];
    if (!read) return [`cues.format: ${m.cues.format} is not read here, ${Object.keys(CUE_FORMATS).join(" and ")} are`];
    const said = new Map(read(readFileSync(cuePath(), "utf8")).map((p) => [p.id, p]));
    return m.phrases.flatMap((p) => (!said.has(p.id) ? [`phrases[${p.id}] is not in the cue file`] : ["start_s", "end_s", "text", ...(said.get(p.id).voice ? ["voice"] : [])].flatMap((k) => expected(`phrases[${p.id}].${k}`, said.get(p.id)[k], p[k]))));
  });
  const ids = (k) => new Set(m[k].map((x) => x.id)), concepts = ids("concepts"), passages = ids("passages"), sources = ids("sources");
  const missing = (at, id, set) => (set.has(id) ? [] : [`${at} names ${id}, which is not there`]);
  add("C7", "link_target_missing", [
    ...m.links.flatMap((l) => [l.from, l.to].flatMap((id) => missing(`links ${l.from} to ${l.to}`, id, concepts))),
    ...m.concepts.flatMap((c) => missing(`concepts[${c.id}]`, c.passage, passages)),
    ...m.passages.flatMap((p) => [
      ...missing(`passages[${p.id}]`, p.concept, concepts), ...[...p.sources, ...(p.further ?? [])].flatMap((id) => missing(`passages[${p.id}]`, id, sources)),
      ...["said", "now"].map((k) => p.claim?.[k]?.source).filter(Boolean).flatMap((id) => (p.sources.includes(id) ? [] : [`passages[${p.id}].claim names ${id}, which its sources do not list`])),
    ]),
  ]);
  const needs = new Map([...concepts].map((id) => [id, m.links.filter((l) => l.kind === "prerequisite" && l.to === id).map((l) => l.from)]));
  const circle = (id, path) => (path.includes(id) ? [...path.slice(path.indexOf(id)), id] : (needs.get(id) ?? []).map((n) => circle(n, [...path, id])).find(Boolean));
  const round = [...concepts].map((id) => circle(id, [])).find(Boolean);
  add("C8", "prerequisite_circle", round ? [round.join(", ")] : []);
  const every = ["windows", "phrases", "concepts", "passages", "sources"].flatMap((k) => m[k].map((x) => x.id));
  add("C9", "duplicate_id", [...new Set(every.filter((id, i) => every.indexOf(id) !== i))]);
  add("C10", "claim_without_reading", m.passages.filter((p) => p.claim).flatMap((p) => [
    ...["said", "now"].filter((k) => p.claim[k]).flatMap((k) => ["status", "source", "read_at"].filter((f) => !p.claim[k][f]).map((f) => `passages[${p.id}].claim.${k} lacks ${f}`)),
    ...(p.claim.said ? [] : [`passages[${p.id}].claim.said is missing`]), ...(p.claim.now === null && !p.next_inquiry ? [`passages[${p.id}]: nobody looked since the film, and no question is left`] : []),
  ]));
  if (!answer) {
    // A source that a page rests on stays in the book, with its title and its address.
    const fewer = readersForm(m).form.sources.map(({ id }) => m.sources.find((s) => s.id === id)).filter((s) => !opensToAll(s, m)).map((s) => `${s.id} (${s.audience})`);
    add("C11", "audience_too_wide", [], `nobody was asked who may open its sources${fewer.length ? `, and it holds sources for fewer people: ${fewer.join(", ")}. Ask before you send it` : ""}`);
  } else {
    const open = new Map(answer.sources.map((s) => [s.id, s.open])), age = now - Date.parse(answer.asked_at);
    add("C11", "audience_too_wide", [
      ...expected("the manifest of the answer", answer.manifest_sha256, sha256(text)), ...expected("the film of the answer", answer.film_sha256, m.film.sha256), ...expected("the audience of the answer", answer.audience, m.access.audience),
      ...(age >= 0 && age < 86_400_000 ? [] : [`the answer is of ${answer.asked_at}, and serves for 24 hours`]),
      ...["episode", "film"].filter((k) => answer[k] !== "yes").map((k) => `its audience may not open its ${k}: ${answer[k]}`),
      ...m.passages.flatMap((p) => p.sources.filter((id) => open.get(id) !== "yes").map((id) => `passages[${p.id}] rests on ${id}, which its audience may not open`)),
    ]);
  }
  await attempt("C12", "path_outside", () => {
    const root = realpathSync(film);
    return cuePath().startsWith(root + sep) ? [] : [`cues.path ends outside the film folder: ${m.cues.path}`];
  }, noFolder);
  add("C13", "language_missing", m.language ? [] : ["language is missing"]);
  return out.sort((a, b) => Number(a.code.slice(1)) - Number(b.code.slice(1)));
}
