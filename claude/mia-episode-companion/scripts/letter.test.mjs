// node --test claude/mia-episode-companion/scripts/letter.test.mjs
// Nothing here asks the engine or sends a letter: the decision is answered by a file, and its ledger is temporary.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { answersIn, awaited, checkAll, checkHeard, checkStructure, checkText, COLLECTIONS, DIAGRAM, doubtsOf, emptyLetter, MODEL_DOC, packetOf, parseArgs, shortDiagram, textOf } from "./letter.mjs";

const SCRIPT = fileURLToPath(new URL("./letter.mjs", import.meta.url));
const SKILL = new URL("../skills/letter-to-an-agent/", import.meta.url);
const AGENT = readFileSync(new URL("../agents/letter-reader.md", import.meta.url), "utf8");
const ERD = JSON.parse(readFileSync(DIAGRAM, "utf8")), MODEL = JSON.parse(readFileSync(MODEL_DOC, "utf8"));
const FILES = ["letter.example.json", "letter.example.md"].map((f) => fileURLToPath(new URL(f, SKILL)));
const example = () => JSON.parse(readFileSync(FILES[0], "utf8")), TEXT = readFileSync(FILES[1], "utf8");
const skip = spawnSync("smcx", ["--version"]).status === 0 ? false : "smcx is not on PATH";
const dir = mkdtempSync(join(tmpdir(), "letter-test-"));
const by = (list, id) => list.find((r) => r.id === id);
/** What is wrong once `change` is made to the example. */
const wrong = (change) => { const l = example(); change(l); return checkStructure(l).errors.join("\n"); };
const wrongText = (from, to) => { assert.ok(TEXT.includes(from), from); return checkText(example(), TEXT.replace(from, to)); };

test("the example of the skill is a whole letter, in both forms", () => {
  assert.deepEqual(checkAll(example(), { text: TEXT }), { errors: [], notes: [] });
});

test("the script knows each part the drawing has, and no other", () => {
  assert.deepEqual(ERD.entities.map((e) => e.name).filter((n) => n !== "Letter").sort(), Object.keys(COLLECTIONS).sort());
  for (const e of ERD.entities) for (const a of e.attributes) if (a.references) assert.ok(ERD.entities.some((x) => x.name === a.references.split(".")[0]), `${e.name}.${a.name}`);
  for (const r of ERD.relationships) for (const end of [r.from, r.to]) assert.ok(ERD.entities.some((e) => e.name === end), end);
});

test("an empty structure has each field, and none of them passes for an answer", () => {
  const empty = emptyLetter();
  for (const e of ERD.entities) {
    const record = e.name === "Letter" ? empty : empty[COLLECTIONS[e.name]][0];
    for (const a of e.attributes) assert.ok(record[a.name], `${e.name}.${a.name}`);
  }
  assert.match(checkStructure(empty).errors.join("\n"), /still holds the template's words/);
});

test("the drawing's own rules are kept: required, allowed, resolved, known", () => {
  assert.match(wrong((l) => { delete by(l.asks, "A1").complete_when; }), /A1\.complete_when: is required/);
  assert.match(wrong((l) => { by(l.claims, "F1").state = "done"; }), /F1\.state: is one of in_use/);
  assert.match(wrong((l) => { by(l.asks, "A2").serves = "G9"; }), /A2\.serves: names G9, and no Goal has that id/);
  assert.match(wrong((l) => { by(l.asks, "A2").urgent = "yes"; }), /A2\.urgent: the drawing has no such field/);
  assert.match(wrong((l) => { l.dates[0].when = "Friday"; }), /D1\.when: is a time with its offset/);
  assert.match(wrong((l) => { by(l.asks, "A2").id = "A1"; }), /A1: is given twice/);
});

test("what a drawing cannot say is checked too", () => {
  assert.match(wrong((l) => { delete by(l.asks, "A2").said_in; }), /A2\.said_in: is required: Ada Rivet asks/);
  assert.match(wrong((l) => { l.options = l.options.slice(0, 1); }), /C1: a choice offers at least two options/);
  assert.match(wrong((l) => { delete l.choices[0].why; }), /C1: a recommendation says whose it is and why/);
  assert.match(wrong((l) => { delete l.missing[0].settled_by; }), /M1\.settled_by: is required: the subject is not settled/);
  assert.match(wrong((l) => { by(l.asks, "A1").after = "A2"; }), /A1\.after: comes back to itself/);
  assert.match(wrong((l) => { l.parties = l.parties.map((p) => ({ ...p, role: p.role === "reader" ? "copy" : p.role })); }), /nobody is the reader/);
});

test("a thing with no address, a claim nothing shows and a letter that asks nothing are pointed at, not refused", () => {
  const l = example();
  delete by(l.things, "T2").where; delete by(l.claims, "F2").evidence; l.asks = []; l.choices = []; l.options = []; l.missing = []; l.dates = [];
  const { errors, notes } = checkStructure(l);
  assert.deepEqual(errors, []);
  for (const said of [/T2: no address/, /F2: nothing named shows it/, /it asks nothing/]) assert.match(notes.join("\n"), said);
  const p = example(); delete by(p.things, "T1").kept;
  assert.match(checkStructure(p).notes.join("\n"), /A1: a permission\. Say who will open what is given/);
});

test("the text and the structure hold the same ids, dates, addresses and needs", () => {
  assert.match(wrongText("M1. ", "").errors.join("\n"), /M1 is in the structure and not in the text/);
  assert.match(wrongText("Answer by id.", "Answer by id, A9 too.").errors.join("\n"), /A9 is in the text and not in the structure/);
  assert.match(wrongText("Friday January 8 2027", "Friday").errors.join("\n"), /D1 is not written as the structure says it/);
  assert.match(wrongText("A3 (needed)", "A3").errors.join("\n"), /A3 is needed, and its paragraph does not say so/);
  assert.match(wrongText("logs/south/", "a folder").errors.join("\n"), /its address is not in the text/);
  assert.match(wrongText("Nilo\n", "Nilo https://elsewhere.example/x\n").errors.join("\n"), /elsewhere\.example\/x is in the text and not in the structure/);
  assert.match(wrongText("relative humidity", "VPD").notes.join("\n"), /VPD is an abbreviation that no term explains/);
  assert.match(wrongText("Nilo\n", "Nilo, /srv/notes/day.md\n").notes.join("\n"), /a path on this host/);
});

test("a person's words, carried as they were said, are named, and their substance is not", () => {
  const said = [{ name: "a take", text: "So I was thinking we could ask Ben to send us the two logs of the south greenhouse before the holidays." }];
  assert.equal(checkHeard({ text: "Ada said: we could ask Ben to send us the two logs of the south greenhouse." }, said).errors.length, 1);
  assert.deepEqual(checkHeard({ text: TEXT, structure: JSON.stringify(example()) }, said).errors, []);
});

test("the first text a structure gives passes the check of the text, in English and in French", () => {
  for (const language of ["en", "fr"]) {
    const l = { ...example(), language };
    assert.deepEqual(checkText(l, textOf(l)).errors, [], language);
  }
});

test("an answer is read by id: an option answers its choice, and what nobody named is said", () => {
  assert.deepEqual(awaited(example()), ["A1", "A2", "A3", "C1"]);
  const { answered, left } = answersIn(example(), "A1: yes. For the visit, O1, on Monday or Tuesday.");
  assert.deepEqual([answered, left.map((l) => l.id)], [["A1", "C1"], ["A2", "A3"]]);
});

test("the reader gets the packet and no diagram: the trial of 2026-12-24 found no gain in it", () => {
  const packet = packetOf(example(), TEXT, checkAll(example(), { text: TEXT }));
  for (const part of ["READERS", "CHECKED BY CODE\nnothing wrong", "THE LETTER, as it would be read", "THE STRUCTURE"]) assert.ok(packet.includes(part), part);
  assert.match(AGENT, /^tools: \[\]$/m);
  assert.ok(!AGENT.includes(shortDiagram().split("\n")[0]));
  for (const n of Array.from({ length: 12 }, (_, i) => i + 1)) assert.ok(AGENT.includes(`**K${n} `), `K${n}`);
});

test("arguments that would be read wrongly are refused", () => {
  assert.throws(() => parseArgs(["decide", "l.json", "--open", "two"]), /is a count/);
  assert.throws(() => parseArgs(["check", "a.json", "b.json"]), /one letter at a time/);
  assert.throws(() => parseArgs(["check", "a.json", "--quick"]), /unknown argument/);
});

const noul = (n) => ({ type: "noul", noul: n });
const cause = (picked, confidence = 0.9) => ({ type: "choice", choice: picked, confidence, probabilities: { nothing: 0, form: 0, subject: 0, [picked]: 1 } });
const CLEAR = { reader_can_act: noul(0.8), unexplained: noul(0.22), disagrees: noul(0.4), cause: cause("nothing") };
/** What the model answers on the example, with the engine's answers given by a file. */
function decided(answers, { change = () => {}, revision = 1, open = 0 } = {}) {
  const at = mkdtempSync(join(dir, "run-")), l = example(); change(l);
  writeFileSync(join(at, "l.json"), JSON.stringify(l)); writeFileSync(join(at, "a.json"), JSON.stringify({ answers, model: "a file" }));
  const r = spawnSync(process.execPath, [SCRIPT, "decide", join(at, "l.json"), "--text", FILES[1], "--revision", String(revision), "--open", String(open), "--answers", join(at, "a.json"), "--ledger", join(at, "ledger.jsonl")], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  const line = JSON.parse(readFileSync(join(at, "ledger.jsonl"), "utf8").trim());
  return { said: r.stdout, line, leaves: line.outcomes.leaves, cause: line.outcomes.missing_cause };
}

test("the decision: send, revise or hold, and which cause", { skip }, () => {
  const is = (got, leaves, why) => assert.deepEqual([got.leaves, got.cause], [leaves, why]);
  is(decided(CLEAR), "send", "nothing");
  is(decided(CLEAR, { open: 1 }), "revise", "form");
  is(decided(CLEAR, { change: (l) => { delete l.asks[0].complete_when; } }), "revise", "form");
  is(decided(CLEAR, { change: (l) => { l.missing[0].blocks = "yes"; } }), "hold", "subject");
  is(decided({ ...CLEAR, cause: cause("subject") }), "hold", "subject");
  is(decided({ ...CLEAR, cause: cause("subject", 0.3) }), "send", "nothing");
  is(decided({ ...CLEAR, disagrees: noul(0.9) }), "revise", "form");
});

test("a doubt that only the engine holds asks for a revision, then goes to the person with the letter", { skip }, () => {
  const doubt = { ...CLEAR, unexplained: noul(0.75) };
  const first = decided(doubt), last = decided(doubt, { revision: 2 });
  assert.deepEqual([first.leaves, last.leaves, last.cause], ["revise", "send", "form"]);
  assert.match(first.said, /doubt {2}a word or a name may stop a reader/);
  assert.match(last.said, /Tell the person the doubt above/);
  assert.equal(decided(doubt, { revision: 2, open: 1 }).leaves, "revise", "what the reader named is repaired first, whatever the count");
});

test("the person's yes is never computed", { skip }, () => {
  const { line } = decided(CLEAR);
  assert.equal(line.status.word, "awaiting_owner");
  assert.equal(MODEL.rulings.decision, "word");
});

test("the doubts are read on the model's own bars", () => {
  assert.deepEqual(doubtsOf(CLEAR), []);
  assert.equal(doubtsOf({ reader_can_act: noul(0.4), unexplained: noul(0.7), disagrees: noul(0.69) }).length, 2);
  assert.doesNotMatch(JSON.stringify(MODEL), /Guillaume|William|Jerry|Sugi/, "the model names no one");
});
