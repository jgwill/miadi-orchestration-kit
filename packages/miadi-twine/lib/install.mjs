// Places what the lock names, in a folder of its own per lock. The plan is read first, and only that plan is run.
// Nothing is replaced: an update is another lock beside the first, and going back is the earlier lock named again.
import { accessSync, chmodSync, constants, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { canonical } from "./reader.mjs";
import { pin, readLock, sha256, unmeasured } from "./lock.mjs";
import { lockInUsePath, placed, root } from "./tools.mjs";

/** Where the package puts the files of each lock, unused until they are placed. */
export const share = () => process.env.MIADI_TWINE_SHARE || "/usr/share/miadi-twine";
const LOCK = "companion-toolchain.lock.json";
const digest = (path) => (existsSync(path) ? sha256(readFileSync(path)) : null);
export const addressOf = (lock) => pathToFileURL(placed(lock).format).href;

const names = ["storyformats", ".storyformats", "story-formats", "storyFormats", "targets"];
const shelf = () => join(homedir(), "Documents", "Twine", "Stories");
/** The folders this account looks in: formats beside a compiler of its path or in its home, and its Twine books. */
function folders() {
  const beside = (process.env.PATH || "").split(":").filter((d) => d && existsSync(join(d, "tweego")));
  return [...[...new Set(beside), homedir()].flatMap((d) => names.map((n) => join(d, n))), ...(process.env.TWEEGO_PATH || "").split(":").filter(Boolean)];
}
/** Whether this account looks where that file is. A baseline of the host may hold another account's books. */
export const looksThere = (path) => [...folders(), shelf()].some((folder) => path.startsWith(join(folder, "/")));

/** The formats a compiler of this host could read, and the caller's own books. Another person's folders are not read. */
export function belongings({ books } = {}) {
  const seen = {}, note = (path) => { try { const s = statSync(path); if (s.isFile()) seen[path] = { sha256: digest(path), modified: s.mtime.toISOString() }; } catch { /* not readable: not seen */ } };
  const list = (path) => { try { return readdirSync(path); } catch { return []; } };
  for (const folder of folders()) for (const name of list(folder)) note(join(folder, name, "format.js"));
  const library = books || shelf();
  for (const name of list(library)) if (name.endsWith(".html")) note(join(library, name));
  return seen;
}

/** The locks this host can place, or has placed. */
export const known = () => [...new Set([share(), root()].flatMap((d) => { try { return readdirSync(d).filter((v) => existsSync(join(d, v, LOCK))); } catch { return []; } }))].sort();

export function plan(version) {
  const wanted = version ?? readLock().lock_version, from = [share(), root()].map((d) => join(d, wanted)).find((d) => existsSync(join(d, LOCK)));
  if (!from) throw new Error(`this host has no files for the lock ${wanted}. It has: ${known().join(", ") || "none"}`);
  const lock = readLock(join(from, LOCK)), lacking = unmeasured(lock), at = placed(lock);
  if (lacking.length) throw new Error(`the lock ${wanted} has no digest for ${lacking.join(", ")}`);
  const notices = existsSync(join(from, "notices")) ? join(from, "notices") : at.formatFolder;
  const files = [
    { from: existsSync(join(from, "format.js")) ? join(from, "format.js") : at.format, to: at.format, sha256: pin(lock, "miadi-companion").sha256, what: `${at.ours.name_in_twine} ${at.ours.version}, for Twine and for the compiler` },
    { from: join(from, "tweego"), to: at.tweego, sha256: pin(lock, "tweego").sha256, what: "the compiler, used by these commands only", mode: 0o755 },
    ...(existsSync(notices) ? readdirSync(notices).filter((n) => statSync(join(notices, n)).isFile() && n !== "format.js").sort().map((n) => ({ from: join(notices, n), to: join(at.formatFolder, n), sha256: digest(join(notices, n)), what: "a notice" })) : []),
    { from: join(from, LOCK), to: join(at.folder, LOCK), sha256: digest(join(from, LOCK)), what: "the lock" },
  ].map((f) => { const there = digest(f.to); return { ...f, bytes: existsSync(f.from) ? statSync(f.from).size : null, there: there === null ? "to place" : there === f.sha256 ? "already there" : `holds another file, ${there}` }; });
  const current = existsSync(lockInUsePath()) ? readLock(lockInUsePath()).lock_version : null;
  const facts = { lock: wanted, in_use: current, lock_in_use: lockInUsePath(), files: files.map(({ from: f, to, sha256: s, there }) => ({ from: f, to, sha256: s, there })) };
  let mine = true, folder = root();
  while (!existsSync(folder)) folder = dirname(folder);
  try { accessSync(folder, constants.W_OK); } catch { mine = false; }
  return { plan_id: sha256(canonical(facts)).slice(0, 12), lock: wanted, in_use: current, lock_in_use: lockInUsePath(), files, may_write: mine, address: addressOf(lock), toolchain: lock };
}

function put(path, bytes, mode = 0o644) {
  mkdirSync(dirname(path), { recursive: true, mode: 0o755 });
  const beside = `${path}.new-${process.pid}`;
  try { writeFileSync(beside, bytes); chmodSync(beside, mode); renameSync(beside, path); } catch (e) { rmSync(beside, { force: true }); throw e; }
}

export function install(p) {
  // Everything is compared before anything is placed.
  const ready = p.files.map((f) => {
    if (f.there.startsWith("holds")) throw new Error(`${f.to} ${f.there}. Nothing was placed`);
    if (!existsSync(f.from)) throw new Error(`${f.from} is not there. Nothing was placed`);
    const bytes = readFileSync(f.from), found = sha256(bytes);
    if (found !== f.sha256) throw new Error(`${f.from}: expected ${f.sha256}, found ${found}. Nothing was placed`);
    return { ...f, bytes };
  });
  const baseline = join(root(), "baseline.json");
  if (!existsSync(baseline)) put(baseline, `${JSON.stringify({ schema: "miadi.companion-baseline/1", taken_at: new Date().toISOString(), files: belongings() }, null, 2)}\n`);
  for (const f of ready) if (f.there === "to place") put(f.to, f.bytes, f.mode);
  put(p.lock_in_use, readFileSync(join(root(), p.lock, LOCK))); // last: until here the lock in use is the earlier one
  return p.address;
}
