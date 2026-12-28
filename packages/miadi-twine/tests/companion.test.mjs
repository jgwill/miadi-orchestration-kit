// node --test tests/companion.test.mjs
// Needs the two files of the lock and the format built from them: node scripts/fetch-upstream.mjs .upstream
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { buildFormat, readFormat, withoutOurBlocks } from "../format/build.mjs";
import { book, build, Refused } from "../lib/book.mjs";
import { checks, lint } from "../lib/checks.mjs";
import { doctor } from "../lib/doctor.mjs";
import { install, plan } from "../lib/install.mjs";
import { LOCK_PATH, pin, readLock, sha256, unmeasured } from "../lib/lock.mjs";
import { parity, readStory } from "../lib/parity.mjs";
import { decide, readRule } from "../lib/decision.mjs";
import { canonical, readersForm } from "../lib/reader.mjs";
import { twee } from "../lib/story.mjs";
import { decode, encode, paragraphs } from "../lib/words.mjs";

const here = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
const UP = process.env.MIADI_TWINE_UPSTREAM || here(".upstream"), EXAMPLE = here("fixtures/companion/example/companion.json"), FILM = here("fixtures/companion/example/film");
const lock = readLock(), work = mkdtempSync(join(tmpdir(), "companion-test-")), share = join(work, "share"), ROOT = join(work, "host");
const example = () => JSON.parse(readFileSync(EXAMPLE, "utf8"));
const refusedBy = (results) => results.filter((r) => r.state === "refused").map((r) => r.code);
const fill = (into, version = lock.lock_version, change = (l) => l) => {
  const at = join(into, version);
  mkdirSync(join(at, "notices"), { recursive: true });
  for (const name of ["tweego", "format.js"]) cpSync(join(UP, name), join(at, name));
  cpSync(here("LICENSE"), join(at, "notices", "LICENSE"));
  writeFileSync(join(at, "companion-toolchain.lock.json"), JSON.stringify(change({ ...readLock(), lock_version: version }), null, 2));
};
before(() => {
  assert.ok(existsSync(join(UP, "tweego")), "run first: node scripts/fetch-upstream.mjs .upstream");
  Object.assign(process.env, { MIADI_TWINE_ROOT: ROOT, MIADI_TWINE_SHARE: share });
  fill(share);
  install(plan());
});
after(() => rmSync(work, { recursive: true, force: true }));

test("the format: built twice it has the digest of the lock, and Chapbook is unchanged inside", () => {
  assert.deepEqual(unmeasured(lock), []);
  const engine = readFileSync(join(UP, "chapbook-format.js")), one = buildFormat(engine), ours = pin(lock, "miadi-companion"), format = readFormat(one);
  assert.equal(one, buildFormat(engine));
  assert.equal(sha256(one), ours.sha256);
  assert.equal(withoutOurBlocks(format.source), readFormat(engine).source);
  assert.deepEqual([format.name, format.version, format.license, format.proofing], [ours.name_in_twine, ours.version, "MIT", false]);
  for (const words of ["Copyright (c)", "Permission is hereby granted"]) assert.ok(format.source.includes(words), words);
  assert.throws(() => buildFormat(Buffer.concat([engine, Buffer.from(" ")])), /expected .* found/);
});

test("the reader's form is the other family's, byte for byte", () => {
  const at = (name) => readFileSync(here(`fixtures/shared-example/${name}`), "utf8");
  assert.equal(canonical(readersForm(JSON.parse(at("companion.json")), JSON.parse(at("audience.json"))).form), at("companion.reader.json").trim());
});

test("words that look like code come back as they were, and none is left as code", () => {
  for (const words of ["[[a->b]] [if x] [JavaScript]", "{miadi film p-x} {back link}", "<b>&amp;</b> & <", "a: 1\n--\nb", "- one\n1. two\n2) three\n# four\n> five", "*a* _b_ `c` ~~d~~ \\ | @ $ ^ = +", "https://a.example www.a.example", "é ’ « » — 日本 😀", "&#91; written by hand"]) {
    const code = encode(words);
    assert.equal(decode(code), words);
    assert.doesNotMatch(code.replace(/&#\d+;/g, "·"), /[<>[\]{}*_`~|@$^=+\\]|^--$|^\s*[-#]|^\s*\d+[.)]|:\/\//m, words);
  }
  assert.equal(paragraphs("one\r\n  two\n\n\n    three"), "one two\n\nthree");
});

const LINT = {
  LN1: (m) => (m.passages[0].text = "A <img src=x> here."), LN2: (m) => (m.sources[1].address = "javascript:alert(1)"), LN3: (m) => (m.passages[0].text = "It is in /home/someone/film."),
  LN5: (m) => (m.passages[0].text = "word ".repeat(121)), LN6: (m) => (m.extra = 1), LN8: (m) => (m.passages[0].text = " "),
  LN9: (m) => (m.passages.find((p) => p.decision).decision.rules[1].if = "packets <= keep_one"),
};
const CHECKS = {
  C1: (m) => (m.film.sha256 = "0".repeat(64)), C2: (m) => ((m.film.duration_s = 84.4), (m.windows.at(-1).end_s = 84.4)), C3: (m) => (m.cues.sha256 = "0".repeat(64)), C4: (m) => (m.cues.time_base = "narration"),
  C5: (m) => (m.windows[1].start_s += 1), C6: (m) => (m.phrases[0].text += " more"), C7: (m) => (m.links[0].to = "nowhere"),
  C8: (m) => { const l = m.links.find((x) => x.kind === "prerequisite"); m.links.push({ from: l.to, to: l.from, kind: "prerequisite" }); },
  C9: (m) => (m.windows[1].id = m.windows[0].id), C10: (m) => (m.passages.find((p) => p.claim).claim.said.status = ""), C12: (m) => (m.cues.path = "../companion.json"), C13: (m) => (m.language = ""),
};
test("the example passes the lint and the checks", async () => {
  const text = readFileSync(EXAMPLE, "utf8");
  assert.deepEqual(refusedBy([...lint(text, example()), ...(await checks(text, example(), { film: FILM }))]), []);
});
for (const [code, change] of Object.entries({ ...LINT, ...CHECKS })) test(`${code} refuses its fault`, async () => {
  const m = example();
  change(m);
  const text = JSON.stringify(m), found = refusedBy(code.startsWith("L") ? lint(text, m) : await checks(text, m, { film: FILM }));
  assert.ok(found.includes(code), `refused by ${found.join(", ") || "none"}`);
});
test("LN9 refuses a rule that fails only for some of the choices a reader can make", () => {
  const read = (rule) => {
    const m = example();
    m.passages.find((p) => p.decision).decision.rules[0].if = rule;
    return lint(JSON.stringify(m), m).find((r) => r.code === "LN9");
  };
  const { rules } = example().passages.find((p) => p.decision).decision;
  assert.equal(read(rules[0].if).state, "passed");
  // The two facts before it are not as on the day, so no single change of a choice reaches the name that is misspelt.
  const hidden = read('hall_open == "no" and packets_left == 0 and wil_return.yes < yes_at');
  assert.equal(hidden.state, "refused");
  assert.match(hidden.say[0], /wil_return has no value/);
});
test("C11: when nobody was asked, it names the sources a book holds for fewer people than its own readers", async () => {
  const say = async (audience, change = () => {}) => {
    const m = example();
    m.access.audience = audience;
    change(m);
    const found = (await checks(JSON.stringify(m), m)).find((r) => r.code === "C11");
    assert.equal(found.state, "not_taken");
    return found.say[0];
  };
  const rests = example().passages.find((p) => p.sources.length).sources[0];
  const forNamed = (m) => (m.sources.find((s) => s.id === rests).audience = "named");
  assert.doesNotMatch(await say("community", (m) => m.sources.forEach((s) => (s.audience = "community"))), /fewer people/);
  assert.match(await say("public", forNamed), new RegExp(`fewer people: .*${rests} \\(named\\)`));
});
test("C11: an answer that is old, or closes a source a passage rests on, is refused", async () => {
  const m = example(), text = JSON.stringify(m), now = Date.parse("2026-12-26T12:00:00Z");
  const answer = (change = {}) => ({ manifest_sha256: sha256(text), film_sha256: m.film.sha256, audience: m.access.audience, asked_at: "2026-12-26T11:00:00Z", episode: "yes", film: "yes", sources: m.sources.map((s) => ({ id: s.id, open: "yes" })), ...change });
  const state = async (a) => (await checks(text, m, { answer: a, now })).find((r) => r.code === "C11").state;
  assert.equal(await state(answer()), "passed");
  assert.equal(await state(answer({ asked_at: "2026-12-24T11:00:00Z" })), "refused");
  assert.equal(await state(answer({ sources: m.sources.map((s) => ({ id: s.id, open: "no" })) })), "refused");
  assert.equal(await state(answer({ film: "no" })), "refused");
});
test("without the film, its checks are said as not taken and never as passed", async () => {
  const results = await checks(readFileSync(EXAMPLE, "utf8"), example());
  for (const code of ["C1", "C2", "C3", "C6", "C11", "C12"]) assert.equal(results.find((r) => r.code === code).state, "not_taken", code);
});

test("a decision table: the first rule that holds answers, and what cannot be read is an error", () => {
  const { decision } = example().passages.find((p) => p.decision), then = (...choices) => decide(decision, choices).then;
  assert.deepEqual(decide(decision, decision.facts.map((f) => f.on_the_day)), { rule: 1, then: "ask_the_keeper" });
  assert.deepEqual([then(1, 2, 0), then(0, 1, 0), then(0, 1, 2), then(0, 2, 2)], ["wait", "leaves", "ask_the_keeper", "leaves"]);
  const holds = (rule) => readRule(rule)({ a: 1, b: 0.5, word: "film" });
  assert.deepEqual(['a > b and word == "film"', "a < b or a == 1", "not (a < b or b < a)", "a < b and a < b or a == 1", 'word != "film"', "b.yes >= 0.5", "otherwise"].map(holds), [true, true, false, true, false, true, true]);
  for (const wrong of ["a", "a ==", "a = 1", "(a == 1", "a == 1 b", "nobody > 1", 'a == "1"', "constructor == 1", "a == 1; alert(1)", "otherwise and a == 1", ""]) assert.throws(() => holds(wrong), /in: /, wrong);
});

const expected = JSON.parse(readFileSync(here("fixtures/companion/example/expected.json"), "utf8"));
test("the example builds to the digests of the repository, and a built version is never changed in place", async () => {
  const out = join(work, "book"), made = await book(EXAMPLE, { film: FILM, title: expected.title, out });
  for (const [name, digest] of Object.entries(expected.sha256)) assert.equal(sha256(readFileSync(join(out, name))), digest, name);
  assert.equal(statSync(out).mode & 0o777, 0o777 & ~process.umask(), "others may open the folder as the umask says");
  assert.deepEqual(JSON.parse(readFileSync(join(out, "book.json"), "utf8")).outputs.map((o) => o.path), ["book.twee", "book.html"]);
  await book(EXAMPLE, { film: FILM, title: expected.title, out });
  await assert.rejects(book(EXAMPLE, { film: FILM, title: "Another title", out }), /already holds another build/);
  assert.equal(readFileSync(join(out, "book.html"), "utf8"), made.files["book.html"]);
});
test("a folder made for the book, with nothing in it, takes the book and stays the same folder", async () => {
  const out = join(work, "made-first");
  mkdirSync(out, { mode: 0o700 });
  const { ino } = statSync(out);
  await book(EXAMPLE, { film: FILM, title: expected.title, out });
  assert.deepEqual(readdirSync(out).sort(), ["book.html", "book.json", "book.twee"]);
  assert.deepEqual([statSync(out).ino, statSync(out).mode & 0o777], [ino, 0o700]);
  await assert.rejects(book(EXAMPLE, { film: FILM, title: "Another title", out }), /already holds another build/);
});
test("words that come after the last scene's end belong to the last scene", async () => {
  const m = example(), last = m.concepts.at(-1);
  m.windows.at(-1).end_s = 83.6;
  for (const p of m.phrases) if (last.cues.includes(p.id)) Object.assign(p, { start_s: 83.7, end_s: 83.9 });
  assert.deepEqual(refusedBy([...lint(JSON.stringify(m), m), ...(await checks(JSON.stringify(m), m))]), []);
  const story = twee(readersForm(m).form, { name: "Miadi Companion", version: "1.0.0" });
  assert.match(story, new RegExp(`^:: ${last.passage} \\[concept ${m.windows.at(-1).id}\\] \\{"position":"\\d+,${100 + (m.windows.length - 1) * 150}"\\}$`, "m"));
});
test("a refused manifest leaves no book", async () => {
  const at = join(work, "refused.json"), m = example();
  CHECKS.C7(m); writeFileSync(at, JSON.stringify(m));
  await assert.rejects(book(at, { out: join(work, "refused") }), Refused);
  assert.equal(existsSync(join(work, "refused")), false);
});
test("parity refuses a page that says something else", async () => {
  const { files } = await build(EXAMPLE, { film: FILM }), page = files["book.html"], { form } = readersForm(example()), ours = pin(lock, "miadi-companion"), format = { name: ours.name_in_twine, version: ours.version };
  assert.deepEqual(refusedBy(parity(form, page, format)), []);
  const story = page.lastIndexOf("<tw-storydata"), text = form.passages[0].text.slice(0, 20);
  assert.deepEqual(refusedBy(parity(form, page.slice(0, story) + page.slice(story).replace(text, "Something else"), format)), ["PA2"]);
  assert.deepEqual(refusedBy(parity(form, page.slice(0, story) + page.slice(story).replace("-&gt;p-loan]]", "-&gt;p-label]]"), format)), ["PA3"]);
  assert.deepEqual(refusedBy(parity(form, page, { ...format, version: "9.0.0" })), ["PA5"]);
  assert.equal(readStory(page).script + readStory(page).stylesheet, "");
});

const tree = (folder) => (existsSync(folder) ? readdirSync(folder, { recursive: true }).map(String).sort().map((name) => { const at = join(folder, name), s = statSync(at); return `${name} ${s.mtimeMs} ${s.isFile() ? sha256(readFileSync(at)) : ""}`; }) : []);
test("install: only the plan that was read, everything compared first, another lock beside, and back again", () => {
  const root = join(work, "second-host");
  process.env.MIADI_TWINE_ROOT = root;
  try {
    const first = plan();
    assert.deepEqual(tree(root), [], "a plan writes nothing");
    fill(share, "9.0.0-test", (l) => ({ ...l, note: "another lock" }));
    install(first);
    assert.equal(plan().in_use, lock.lock_version);
    assert.notEqual(plan().plan_id, first.plan_id, "the plan of yesterday is not today's");
    install(plan("9.0.0-test"));
    assert.equal(plan().in_use, "9.0.0-test");
    assert.ok(existsSync(join(root, lock.lock_version, "formats", `miadi-companion-${pin(lock, "miadi-companion").version}`, "format.js")), "the address given to Twine still works");
    install(plan(lock.lock_version));
    assert.equal(plan().in_use, lock.lock_version);
    fill(share, "0.3.0-test");
    writeFileSync(join(share, "0.3.0-test", "tweego"), "not the compiler");
    assert.throws(() => install(plan("0.3.0-test")), /expected .* found .* Nothing was placed/);
    assert.equal(existsSync(join(root, "0.3.0-test")), false);
    assert.throws(() => plan("9.9.9"), /no files for the lock/);
  } finally { process.env.MIADI_TWINE_ROOT = ROOT; }
});
test("doctor: says what is there and what is not, and changes nothing", async () => {
  const state = (rows) => Object.fromEntries(rows.map((r) => [r.code, r.state])), was = tree(ROOT);
  const well = state(await doctor());
  assert.deepEqual([well.DR1, well.DR2, well.DR3, well.DR7], ["ok", "ok", "ok", "ok"]);
  assert.deepEqual(tree(ROOT), was);
  process.env.TWEEGO_PATH = "/somewhere";
  assert.equal(state(await doctor()).DR4, "differs");
  delete process.env.TWEEGO_PATH;
  process.env.MIADI_TWINE_ROOT = join(work, "bare-host");
  try {
    const bare = state(await doctor());
    assert.deepEqual([bare.DR1, bare.DR2, bare.DR7], ["lacks", "lacks", "not_looked"]);
    assert.equal(existsSync(process.env.MIADI_TWINE_ROOT), false);
  } finally { process.env.MIADI_TWINE_ROOT = ROOT; }
});
test("doctor: a book or a format that moved since the baseline is named", async () => {
  const home = join(work, "home"), books = join(home, "Documents", "Twine", "Stories"), at = join(work, "baseline.json"), was = process.env.HOME;
  mkdirSync(books, { recursive: true }); writeFileSync(join(books, "one.html"), "one"); writeFileSync(join(books, "two.html"), "two");
  process.env.HOME = home;
  try {
    execFileSync(process.execPath, [here("bin/companion.mjs"), "doctor", "--write-baseline", at], { env: process.env });
    writeFileSync(join(books, "two.html"), "changed");
    const row = (await doctor({ baseline: at })).find((r) => r.code === "DR6");
    assert.equal(row.state, "differs"); assert.equal(row.say.length, 1); assert.match(row.say[0], /two\.html/);
  } finally { process.env.HOME = was; }
});
test("doctor: a baseline that holds another account's books compares only this account's", async () => {
  const at = join(work, "baseline-of-two.json"), mine = join(work, "home-of-mine"), theirs = join(work, "home-of-theirs"), was = process.env.HOME, files = {};
  for (const home of [mine, theirs]) {
    const book = join(home, "Documents", "Twine", "Stories", "one.html");
    mkdirSync(join(home, "Documents", "Twine", "Stories"), { recursive: true }); writeFileSync(book, home);
    files[book] = { sha256: sha256(home === mine ? home : "what it was"), modified: "2026-12-26T00:00:00.000Z" };
  }
  writeFileSync(at, JSON.stringify({ schema: "miadi.companion-baseline/1", taken_at: "2026-12-26T00:00:00.000Z", files }));
  process.env.HOME = mine;
  try {
    const row = (await doctor({ baseline: at })).find((r) => r.code === "DR6");
    assert.equal(row.state, "ok"); assert.match(row.say[0], /^1 books as they were/);
  } finally { process.env.HOME = was; }
});
test("doctor reports a damaged baseline and still checks the toolchain", async () => {
  const at = join(work, "damaged-baseline.json");
  for (const text of ['{"files":', '{}', '{"files":{"one.html":null}}']) {
    writeFileSync(at, text);
    const rows = await doctor({ baseline: at });
    assert.equal(rows.find((r) => r.code === "DR7").state, "ok");
    for (const code of ["DR5", "DR6"]) {
      const row = rows.find((r) => r.code === code);
      assert.equal(row.state, "not_looked");
      assert.match(row.say[0], /baseline.*unreadable or invalid/);
    }
    assert.equal(readFileSync(at, "utf8"), text);
  }
});
test("the command: 0 done, 1 refused, 2 could not look", () => {
  const run = (...args) => spawnSync(process.execPath, [here("bin/companion.mjs"), ...args], { encoding: "utf8", env: process.env });
  const at = join(work, "broken.json"), m = example();
  LINT.LN1(m); writeFileSync(at, JSON.stringify(m));
  assert.equal(run("lint", EXAMPLE).status, 0);
  const refused = run("book", at, "--out", join(work, "never"));
  assert.equal(refused.status, 1); assert.match(refused.stdout, /LN1 +REFUSED: passages\[/);
  assert.equal(run("lint", join(work, "nowhere.json")).status, 2);
  assert.equal(run("dance").status, 2);
  assert.equal(run("install", "--plan-id", "0").status, 1);
  assert.ok(JSON.parse(run("doctor", "--json").stdout).length > 8);
});
