// One run from a manifest to a book: the lock, the lint, the checks, the reader's form, the story, the page, parity.
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { checks, lint } from "./checks.mjs";
import { sha256 } from "./lock.mjs";
import { parity } from "./parity.mjs";
import { canonical, readersForm } from "./reader.mjs";
import { twee } from "./story.mjs";
import { compile, lockInUse, tools } from "./tools.mjs";

export class Refused extends Error {
  constructor(results) { super("refused"); this.results = results; }
}
const stop = (results) => { if (results.some((r) => r.state === "refused")) throw new Refused(results); return results; };

export function readManifest(path) {
  const text = readFileSync(path, "utf8");
  try { return { text, manifest: JSON.parse(text) }; } catch (e) { throw new Error(`${path} is not JSON: ${e.message}`); }
}

export async function check(path, { film, media, audience } = {}) {
  const { text, manifest } = readManifest(path), answer = audience ? JSON.parse(readFileSync(audience, "utf8")) : null;
  const linted = lint(text, manifest, answer);
  // The checks read the manifest's fields, so they run once its shape is right.
  const results = linted.some((r) => r.code === "LN6" && r.state === "refused") ? linted : [...linted, ...(await checks(text, manifest, { film, media, answer }))];
  return { text, manifest, answer, results };
}

/** The files of a book, in memory. */
export async function build(path, { film, media, audience, title } = {}) {
  const { lock, sha256: lockDigest } = lockInUse(), at = tools(lock);
  const { text, manifest, answer, results } = await check(path, { film, media, audience });
  stop(results);
  const { form, leftOut } = readersForm(manifest, answer);
  const format = { name: at.ours.name_in_twine, version: at.ours.version };
  const story = twee(form, format, title), page = compile(at, story);
  const pairs = stop(parity(form, page, format));
  const files = { "book.twee": story, "book.html": page };
  files["book.json"] = `${JSON.stringify({
    schema: "miadi.companion-book/1", companion_id: manifest.companion_id, companion_version: manifest.companion_version, title: title ?? manifest.companion_id,
    manifest_sha256: sha256(text), reader_form_sha256: sha256(canonical(form)), film_sha256: manifest.film.sha256, sources_left_out: leftOut,
    lock: { version: lock.lock_version, sha256: lockDigest }, story_format: format,
    outputs: Object.entries(files).map(([name, body]) => ({ path: name, sha256: sha256(body), bytes: Buffer.byteLength(body) })),
    checks: [...results, ...pairs].map(({ code, state, say }) => ({ code, state, ...(state === "not_taken" ? { reason: say[0] } : {}) })),
  }, null, 2)}\n`;

  return { manifest, files, results: [...results, ...pairs] };
}

/** The same, in a folder. A version that was built is never changed in place. */
export async function book(path, { out, ...options } = {}) {
  const { manifest, files, results } = await build(path, options);
  const folder = resolve(out ?? join(dirname(path), "book", manifest.companion_version));
  const empty = existsSync(folder) && !readdirSync(folder).length; // made for the book, and nothing is in it yet
  const differs = existsSync(folder) && !empty && Object.entries(files).find(([name, body]) => !existsSync(join(folder, name)) || readFileSync(join(folder, name), "utf8") !== body);
  if (differs) throw new Error(`${folder} already holds another build of version ${manifest.companion_version}. Raise companion_version, or name another folder with --out`);
  if (empty || !existsSync(folder)) {
    mkdirSync(dirname(folder), { recursive: true });
    const work = mkdtempSync(join(empty ? folder : dirname(folder), ".book-"));
    try {
      for (const [name, body] of Object.entries(files)) writeFileSync(join(work, name), body);
      chmodSync(work, 0o777 & ~process.umask()); // a temporary folder is its owner's only, and a book is for others
      if (empty) { for (const name of Object.keys(files)) renameSync(join(work, name), join(folder, name)); rmSync(work, { recursive: true }); } else renameSync(work, folder);
    } catch (e) { rmSync(work, { recursive: true, force: true }); throw e; }
  }
  return { folder, files, results };
}
