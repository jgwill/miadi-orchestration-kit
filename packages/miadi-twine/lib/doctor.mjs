// Says what this host has and what differs from the lock. It reads and compares, and repairs nothing.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "./book.mjs";
import { addressOf, belongings, looksThere } from "./install.mjs";
import { pin, sha256, unmeasured } from "./lock.mjs";
import { lockInUse, lockInUsePath, placed, root } from "./tools.mjs";

const EXAMPLE = fileURLToPath(new URL("../fixtures/companion/example/", import.meta.url));
const inPath = (name) => [...new Set((process.env.PATH || "").split(":").filter(Boolean).map((d) => { try { return join(realpathSync(d), name); } catch { return ""; } }).filter(existsSync))];
const list = (path) => { try { return readdirSync(path); } catch { return []; } };
export const EDITORS = ["/opt/twinery/twine", "/opt/Twine/twine", "/usr/lib/twine/twine", "/Applications/Twine.app/Contents/MacOS/Twine"];

/** The formats a person added to their own Twine, from the list Twine keeps. Null when this account has no such list. */
export function addedToTwine(home = homedir()) {
  for (const path of [join(process.env.XDG_CONFIG_HOME || join(home, ".config"), "Twine", "story-formats.json"), join(home, "Library", "Application Support", "Twine", "story-formats.json")]) {
    try { return JSON.parse(readFileSync(path, "utf8")).filter((f) => f.userAdded).map(({ name, version, url }) => ({ name, version, url })); } catch { /* no list there */ }
  }
  return null;
}

/** Each answer is ok, differs (something to repair), lacks (a person may want it), or not_looked, with why. */
export async function doctor({ baseline } = {}) {
  const rows = [], say = (code, state, ...lines) => rows.push({ code, state, say: lines.flat() });
  const { path: lockPath, lock } = lockInUse(), at = placed(lock), installed = existsSync(lockInUsePath());
  const lacking = unmeasured(lock);
  say("DR1", lacking.length ? "differs" : installed ? "ok" : "lacks", lacking.length ? lacking.map((id) => `the lock has no digest for ${id}`) : installed ? `lock ${lock.lock_version}, ${lockPath}` : `nothing is installed here. The package holds lock ${lock.lock_version}. Read the plan: companion install --plan`);

  let whole = true;
  const on = [["tweego", at.tweego], ["miadi-companion", at.format]].map(([id, path]) => {
    const expected = pin(lock, id).sha256, found = existsSync(path) ? sha256(readFileSync(path)) : null;
    if (found !== expected) whole = false;
    return found === null ? `${path} is not there` : found === expected ? `${pin(lock, id).pin_id} at ${path}` : `${path}: expected ${expected}, found ${found}`;
  });
  say("DR2", whole ? "ok" : installed ? "differs" : "lacks", on);

  const others = inPath("tweego").filter((p) => { try { return realpathSync(p) !== at.tweego; } catch { return true; } });
  say("DR3", "ok", others.length ? `these commands use ${at.tweego}. The path has another, which they do not use: ${others.join(", ")}` : `these commands use ${at.tweego}, and the path has no other`);
  say("DR4", process.env.TWEEGO_PATH ? "differs" : "ok", process.env.TWEEGO_PATH ? `TWEEGO_PATH is ${process.env.TWEEGO_PATH} in this shell. It changes every other story built from it, and not a companion's` : "TWEEGO_PATH is not set in this shell");

  const file = baseline || join(root(), "baseline.json");
  let before = null, badBaseline = false;
  try {
    const candidate = JSON.parse(readFileSync(file, "utf8"));
    if (candidate?.schema === "miadi.companion-baseline/1" && typeof candidate.taken_at === "string" &&
        candidate.files && typeof candidate.files === "object" && !Array.isArray(candidate.files) &&
        Object.values(candidate.files).every((entry) => typeof entry?.sha256 === "string")) {
      before = { ...candidate, files: Object.fromEntries(Object.entries(candidate.files).filter(([path]) => looksThere(path))) };
    } else {
      badBaseline = true;
    }
  } catch (error) {
    badBaseline = Boolean(baseline) || error.code !== "ENOENT";
  }
  const now = belongings(), moved = before && Object.entries(before.files).filter(([path, b]) => existsSync(path) && now[path]?.sha256 !== b.sha256 || !existsSync(path)).map(([path]) => path);
  const compare = (code, what, mine) => {
    if (badBaseline) return say(code, "not_looked", `the baseline at ${file} is unreadable or invalid`);
    const here = Object.keys(now).filter(mine);
    if (!before && here.length) return say(code, "not_looked", `${here.length} ${what} here, and no baseline to compare with. companion doctor --write-baseline <file> writes one`);
    const known = Object.keys(before?.files ?? {}).filter(mine), changed = (moved ?? []).filter(mine);
    if (!here.length && !known.length) return say(code, "ok", `no ${what} here`);
    if (!known.length) return say(code, "ok", `${here.length} ${what} here. The baseline of ${before.taken_at.slice(0, 10)} has none of them, so none is compared`);
    say(code, changed.length ? "differs" : "ok", changed.length ? changed.map((path) => `${path} changed or left since ${before.taken_at.slice(0, 10)}. A person's own edit does this too`) : `${known.length} ${what} as they were on ${before.taken_at.slice(0, 10)}`);
  };
  compare("DR5", "formats for a compiler", (p) => p.endsWith("/format.js"));
  compare("DR6", "books", (p) => p.endsWith(".html"));

  if (!whole) say("DR7", "not_looked", "the example is not built without the tools of the lock");
  else try {
    const expected = JSON.parse(readFileSync(join(EXAMPLE, "expected.json"), "utf8"));
    const { files } = await build(join(EXAMPLE, "companion.json"), { film: join(EXAMPLE, "film"), title: expected.title });
    const wrong = Object.entries(expected.sha256).filter(([name, digest]) => sha256(files[name]) !== digest).map(([name]) => `${name} is not the repository's`);
    say("DR7", wrong.length ? "differs" : "ok", wrong.length ? wrong : `the example "${expected.title}" builds to the digests of the repository`);
  } catch (e) { say("DR7", "differs", e.message); }

  const home = homedir(), shelves = [join(home, ".agents/skills"), join(home, ".claude/skills"), join(home, ".codex/skills")];
  const cache = join(home, ".claude/plugins/cache"), plugins = list(cache).flatMap((m) => list(join(cache, m, "miadi-chronicle-episode-kit")).map((v) => join(cache, m, "miadi-chronicle-episode-kit", v, "skills")));
  const copies = [...shelves, ...plugins].map((d) => join(d, "miadi-film-companion", "SKILL.md")).filter(existsSync).map((path) => ({ path, contract: /^\s*contract:\s*["']?([\w./-]+)/m.exec(readFileSync(path, "utf8"))?.[1] ?? "none" }));
  say("DR8", new Set(copies.map((c) => c.contract)).size > 1 ? "differs" : copies.length ? "ok" : "lacks", copies.length ? copies.map((c) => `${c.path}, contract ${c.contract}`) : "no harness of this account has the skill miadi-film-companion");

  const browsers = ["google-chrome", "chromium", "chromium-browser", "firefox"].flatMap(inPath), cached = list(join(home, ".cache/ms-playwright")).filter((n) => /^(chromium|firefox|webkit)-/.test(n));
  const lacks = [["Chromium", /chrom/], ["Firefox", /firefox/], ["WebKit", /webkit/]].filter(([, is]) => ![...browsers, ...cached].some((b) => is.test(b))).map(([name]) => name);
  say("DR9", lacks.length ? "lacks" : "ok", [...browsers, ...cached].length ? `browsers: ${[...browsers, ...cached].join(", ")}` : "no browser", lacks.length ? `not tested here: ${lacks.join(", ")}` : []);

  const editor = EDITORS.find(existsSync), added = addedToTwine(), ours = pin(lock, "miadi-companion"), mine = added?.find((f) => f.name === ours.name_in_twine && f.version === ours.version);
  say("Twine", editor ? "ok" : "lacks", editor ? `the editor is ${editor}` : "no editor on this host. A book is built and read without it", mine ? `this account's Twine has ${mine.name} ${mine.version}, from ${mine.url}` : [added ? `this account's Twine has not ${ours.name_in_twine} ${ours.version}` : [], whole ? `to add it, in Twine: Story Formats, Add, and ${addressOf(lock)}` : []].flat());
  return rows;
}
