// node --test claude/mia-episode-companion/scripts/commit-follow-up.test.mjs
// A small wheel in a temporary repository. Its people and words are invented: the wheel's own are private and this
// repository is public. No engine is asked: a stand-in answers for smcx, and the table is run from stored answers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { changesOf, checksOf, git, masked, modeOf, noteOf, noteText, readCommit, recordsOfEvents, setAddress, statementsOf, storeAt, waiting } from "./commit-follow-up.mjs";

const DOC = fileURLToPath(new URL("../decisions/commit-follow-up.dmdf.json", import.meta.url));
const SCRIPT = fileURLToPath(new URL("./commit-follow-up.mjs", import.meta.url));
const CASES = JSON.parse(readFileSync(new URL("../decisions/fixtures/commit-follow-up.cases.json", import.meta.url), "utf8"));
const SMCX = process.env.MIADI_SMCX || "smcx";
const noSmcx = spawnSync(SMCX, ["--version"]).status === 0 ? false : "smcx is not on PATH";

const dir = mkdtempSync(join(tmpdir(), "commit-follow-up-"));
const repo = join(dir, "wheel"), store = join(repo, "miadi-chronicle", "store");
mkdirSync(store, { recursive: true });
git(repo, ["init", "-q", "-b", "main"]);
git(repo, ["config", "user.email", "test@example.invalid"]);
git(repo, ["config", "user.name", "test"]);
const lay = (file, rows) => writeFileSync(join(store, file + ".jsonl"), rows.map((r) => JSON.stringify(r)).join("\n") + "\n");
const commit = (m) => { git(repo, ["add", "miadi-chronicle"]); git(repo, ["commit", "-q", "-m", m]); return git(repo, ["rev-parse", "HEAD"]).trim(); };

const WANT = "Robin should be able to answer for a whole team, and the form has no place to say so today.";
const IS = "Robin was drawn in a notebook in the spring and carries that name since that day.";
const closed = { id: "circle:1", type: "circle", name: "Ada's circle", metadata: { is_public: false, person_id: "node:human:1", intention: "Hold what Ada says" } };
const open = { id: "circle:2", type: "circle", name: "The open circle", metadata: { is_public: true } };
const talks = [{ id: "c1", circle_id: "circle:1" }, { id: "c2", circle_id: "circle:2" }, { id: "c3" }];
lay("nodes", [{ id: "node:human:1", type: "human", name: "Ada" }, closed, open]);
lay("ceremonies", talks);
const first = commit("a wheel");
const serves = { from_id: "node:agent:1", to_id: "node:human:1", relationship_type: "SERVES", kinship_type: "SERVES", description: `${IS}\n\n${WANT} Write to ada@example.org.`, context: { stated_by: "node:human:1", grants: [{ kind: "session_full", scope: "all" }] }, created_at: "2026-12-30T10:00:00Z" };
lay("events", [{ subject: { kind: "node", id: "node:agent:1" } }, { subject: { kind: "relation", id: "node:agent:1->node:human:1" } }]);
const events = commit("events: 2");
lay("nodes", [{ id: "node:human:1", type: "human", name: "Adele" }, closed, open, { id: "node:agent:1", type: "agent", name: "Robin", metadata: {} }]);
lay("edges", [serves]);
lay("beats", [{ id: "b1", prose: WANT, ceremonies: ["c1"], speaker: "node:human:1" }, { id: "b2", prose: WANT, ceremonies: ["c2"], speaker: "node:human:1" }, { id: "b3", prose: WANT, ceremonies: ["c3"] }]);
lay("diary-entries", [{ id: "d1", content: WANT }]);
const told = commit("Robin arrives");

test("a relation gives one statement a paragraph, with who said it and no address", () => {
  const at = storeAt(repo, told), { statements } = statementsOf(changesOf(repo, told).records, at);
  const said = statements.filter((s) => s.file === "edges");
  assert.equal(said.length, 2);
  assert.match(said[0].record, /^A relation: Robin SERVES Adele\. Said by Adele on 2026-12-30/);
  assert.ok(said[1].statement.includes("<address>") && !said[1].statement.includes("@"));
  assert.equal(masked("to a.b+c@x.example.org now"), "to <address> now");
});

test("only a turn in a public circle is read: a private circle, no circle and a diary are private", () => {
  const { statements } = statementsOf(changesOf(repo, told).records, storeAt(repo, told));
  assert.deepEqual(Object.fromEntries(statements.filter((s) => s.file !== "edges").map((s) => [s.key, s.private])), { b1: true, b2: false, b3: true, d1: true });
});

test("code alone lists permissions given and the old name left behind", () => {
  const found = checksOf(changesOf(repo, told).records, storeAt(repo, told));
  assert.deepEqual(found.map((c) => [c.check, c.key]).sort(), [["old_name_left", "circle:1"], ["permissions_given", "node:agent:1->node:human:1:SERVES"]]);
  assert.match(found.find((c) => c.check === "old_name_left").says, /name and intention/);
});

test("an events commit gives the same statements, under the same ids, from the newest store", () => {
  const at = storeAt(repo, "HEAD"), named = changesOf(repo, events);
  assert.equal(named.records.length, 0);
  const ids = (changes, s) => statementsOf(changes, s).statements.filter((x) => x.file === "edges").map((x) => x.id);
  assert.deepEqual(ids(recordsOfEvents(named.events, at), at), ids(changesOf(repo, told).records, storeAt(repo, told)));
});

test("words already there are not read again when another field moves", () => {
  const { records } = changesOf(repo, told), edge = records.find((r) => r.file === "edges");
  assert.equal(statementsOf([{ ...edge, before: { ...edge.now, strength: 0.5 } }], storeAt(repo, told)).statements.length, 0);
});

const standIn = join(dir, "smcx");
writeFileSync(standIn, `#!/usr/bin/env node\nif (process.env.STAND_IN === "down") { console.error("no engine"); process.exit(1); }\nconst yes = process.argv.join(" ").includes("should be able");\nconsole.log(JSON.stringify({ line: { id: "cfu-test", outcomes: { route: yes ? "issue" : "note_only" }, answers: { place: { choice: yes ? "Miadi" : "none" } } } }));\n`);
chmodSync(standIn, 0o755);
const o = { smcx: standIn, by: "test", intention: "none given", note: true };

test("the note holds ids, routes and addresses, none of the words, and keeps an address on a second reading", async () => {
  const r = await readCommit(repo, told, o), item = r.items.find((i) => i.route === "issue");
  let note = noteOf(repo, told);
  assert.ok(note.includes(`${item.id} issue · jgwill/Miadi`) && /3 said in private, not read/.test(note));
  assert.ok(!note.includes("whole team") && !note.includes("notebook"));
  assert.equal(setAddress(repo, item.id, "https://github.com/o/r/issues/1"), told);
  await readCommit(repo, told, o);
  note = noteOf(repo, told);
  assert.equal(note.match(/ → https:\/\/github\.com\/o\/r\/issues\/1$/gm).length, 1);
  assert.equal(setAddress(repo, "fu-00000000", "none"), null);
  assert.equal(git(repo, ["rev-parse", "HEAD"]).trim(), told, "history is not rewritten");
});

test("a private statement read on request says so", async () => {
  const r = await readCommit(repo, told, { ...o, withPrivate: true, note: false });
  assert.equal(r.not_read.length, 0);
  assert.match(noteText(r), /issue · jgwill\/Miadi · private · b1/);
});

test("no note is written when the engine does not answer", async () => {
  process.env.STAND_IN = "down";
  try { git(repo, ["notes", "--ref", "follow-ups", "remove", told]); const r = await readCommit(repo, told, o); assert.ok(r.engine_failed > 0); assert.equal(noteOf(repo, told), ""); } finally { delete process.env.STAND_IN; }
});

test("the switch starts at collect, and a pass leaves out events commits and noted ones", async () => {
  assert.equal(modeOf(repo, {}), "collect");
  assert.throws(() => modeOf(repo, { MIADI_FOLLOW_UP: "always" }), /takes off, collect, act/);
  assert.deepEqual(waiting(repo, "1.day"), [first, told]);
  await readCommit(repo, told, o);
  assert.deepEqual(waiting(repo, "1.day"), [first]);
  const cli = (...a) => spawnSync("node", [SCRIPT, ...a, "--repo", repo], { encoding: "utf8", env: { ...process.env, MIADI_SMCX: standIn, MIADI_FOLLOW_UP: "" } });
  assert.equal(cli("mode", "off").stdout.trim(), "off");
  assert.match(cli("pass").stdout, /switch is off/);
  assert.equal(noteOf(repo, first), "");
  assert.equal(cli("--bogus").status, 2);
});

for (const c of CASES) test(`the table: ${c.id}, ${c.route}`, { skip: noSmcx }, () => {
  const file = join(dir, c.id + ".json");
  writeFileSync(file, JSON.stringify({ answers: c.answers, model: "jev-1.14.0" }));
  const r = spawnSync(SMCX, ["--doc", DOC, "decide", `statement=${c.statement}`, "record=a relation", "intention=none given", "--answers", file, "--ledger", join(dir, "ledger.jsonl"), "--by", "test", "--json"], { encoding: "utf8" });
  assert.equal(JSON.parse(r.stdout).line.outcomes.route, c.route);
});
