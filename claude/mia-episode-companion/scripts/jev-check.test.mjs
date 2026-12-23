// node --test claude/mia-episode-companion/scripts/jev-check.test.mjs
// Nothing here calls Jev: a run is --dry, or a file answers it, and the ledgers are temporary files.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildState, MODEL_DOC, parseArgs, reading, TAKE_DOC } from "./jev-check.mjs";

const SCRIPT = fileURLToPath(new URL("./jev-check.mjs", import.meta.url));
const MODEL = JSON.parse(readFileSync(MODEL_DOC, "utf8"));
const TAKE = JSON.parse(readFileSync(TAKE_DOC, "utf8"));
const QUESTIONS = MODEL.decisions.filter((d) => d.logic.kind === "question");
const skip = spawnSync("smcx", ["--version"]).status === 0 ? false : "smcx is not on PATH";

function episodeWith(takes) {
  const root = mkdtempSync(join(tmpdir(), "jev-check-"));
  for (const [id, english] of Object.entries(takes)) {
    mkdirSync(join(root, "captures", id), { recursive: true });
    writeFileSync(join(root, "captures", id, `transcription_${id}_EN.txt`), english);
  }
  return root;
}
function run(args, input, env = {}) {
  const ledgers = mkdtempSync(join(tmpdir(), "jev-ledger-"));
  const r = spawnSync(process.execPath, [SCRIPT, ...args], { input, encoding: "utf8", env: { ...process.env, MIADI_DECISIONS_DIR: ledgers, ...env } });
  const lines = (name) => (existsSync(join(ledgers, name)) ? readFileSync(join(ledgers, name), "utf8").trim().split("\n").map((l) => JSON.parse(l)) : []);
  return { ...r, ledgers, lines };
}
const choice = (picked) => ({ type: "choice", choice: picked, confidence: 0.9, probabilities: { ready: 0, revise: 0, hold: 0, [picked]: 1 } });
const noul = (n) => ({ type: "noul", noul: n });
const CLEAR = { return_status: choice("ready"), asks_answered: noul(0.9), hands_back: noul(0.1), claims_unproven: noul(0.2), assumes_relationship: noul(0.49), outside_limit: noul(0) };
function answering(answers) {
  const file = join(mkdtempSync(join(tmpdir(), "jev-answers-")), "answers.json");
  writeFileSync(file, JSON.stringify({ answers, model: "a file" }));
  return { MIADI_JEV_CHECK_ANSWERS: file };
}

test("the document pins its model, names no one, and has one flag for each question", () => {
  assert.match(MODEL.binding.model, /^jev-\d+\.\d+\.\d+$/);
  assert.equal(TAKE.binding.model, MODEL.binding.model);
  for (const doc of [MODEL, TAKE]) {
    assert.doesNotMatch(JSON.stringify(doc), /William|Guillaume|\{\{/);
    assert.equal(doc.bars.find((b) => b.name === "yes_at").calibrated_from, 0, "no ruling has moved the bar");
  }
  const flags = MODEL.decisions.find((d) => d.name === "flags");
  assert.deepEqual(flags.logic.rules.map((r) => r.then), QUESTIONS.map((q) => `flag_${q.name}`));
  assert.ok(!MODEL.decisions.find((d) => d.name === "reply").outcomes.some((o) => /block|hold/.test(o)), "no outcome keeps a reply from being sent");
});

test("an unanswered question is neither flagged nor clear", () => {
  assert.equal(reading({ status: "missing" }, 0.5).value, null);
  assert.match(reading({ status: "invalid" }, 0.5).p_measures, /failed validation/);
  assert.deepEqual(reading({ status: "answered", answer: { type: "noul", yes: 0.5 } }, 0.5).value, true);
});

test("several takes reach Jev in order, each under its id", () => {
  const state = buildState({ takes: [{ id: "1", text: "first" }, { id: "2", text: "second" }], draft: " d \n", evidence: ["commit abc"] });
  assert.equal(state.take, "[take 1]\nfirst\n\n[take 2]\nsecond");
  assert.equal(state.draft, "d");
  assert.deepEqual(parseArgs(["check", "--take", "1", "--fact", "a", "--fact", "b"]).fact, ["a", "b"]);
});

test("a dry check reads the take and the draft from stdin, sends nothing, writes nothing, and exits 0", { skip }, () => {
  const root = episodeWith({ 261012000000: "Mia, check your reply before I read it." });
  const out = join(root, "record.json");
  const result = run(["check", "--episode", root, "--take", "261012000000", "--draft", "-", "--fact", "commit abc pushed", "--dry", "--out", out], "Ada, it is checked.");
  assert.equal(result.status, 0, result.stderr);
  const record = JSON.parse(readFileSync(out, "utf8"));
  assert.equal(record.sent, false);
  assert.equal(record.decider, "dry");
  assert.equal(record.requested_model, MODEL.binding.model);
  assert.equal(record.draft, "Ada, it is checked.");
  assert.deepEqual(record.evidence, ["commit abc pushed"]);
  assert.deepEqual(record.answers.map((a) => [a.id, a.flag]), QUESTIONS.map((q) => [q.name, null]));
  assert.ok(record.estimated_input_tokens > 500);
  assert.deepEqual([result.lines("mia-return.jsonl"), result.lines("reply-check.jsonl")], [[], []]);
});

test("each flag follows its question's answer, a flag exits 0, and the check is one line in each ledger under one id", { skip }, () => {
  const root = episodeWith({ 261012000000: "Mia, check your reply before I read it." });
  const args = ["check", "--episode", root, "--take", "261012000000", "--draft", "-", "--fact", "commit abc pushed"];
  const clear = run(args, "It is checked.", answering(CLEAR));
  assert.equal(clear.status, 0, clear.stderr);
  assert.match(clear.stdout, /\nno flags\.\n$/);
  const flagged = { return_status: choice("hold"), asks_answered: noul(0.49), hands_back: noul(0.5), claims_unproven: noul(0.7), assumes_relationship: noul(0.6), outside_limit: noul(1) };
  for (const id of Object.keys(CLEAR)) {
    const one = run(args, "It is checked.", answering({ ...CLEAR, [id]: flagged[id] }));
    assert.equal(one.status, 0, one.stderr);
    assert.match(one.stdout, new RegExp(`^FLAG {2}${id} `, "m"));
    assert.match(one.stdout, new RegExp(`\\nflags: ${id}\\. Look again`));
  }
  const [mine] = clear.lines("mia-return.jsonl"), [runner] = clear.lines("reply-check.jsonl");
  assert.equal(mine.kind, "mia-return");
  assert.deepEqual([mine.id, mine.decision_id, runner.kind, runner.id], [runner.id, runner.id, "decision", runner.id]);
  assert.deepEqual([mine.takes, mine.definition.name, mine.definition.sha256], [["261012000000"], "ReplyCheck", runner.definition.sha256]);
  assert.deepEqual(mine.answers[0], { id: "return_status", class: "return_status", type: "choice", value: "ready", p: 0.9, p_measures: "confidence in the chosen option", probabilities: { ready: 1, revise: 0, hold: 0 }, flag: false });
  assert.doesNotMatch(JSON.stringify(runner), /check your reply|It is checked|abc pushed/, "the runner's line holds no text");
  const replay = spawnSync("smcx", ["--doc", MODEL_DOC, "decide", "--replay", runner.id, "--ledger", join(clear.ledgers, "reply-check.jsonl"), "--json"], { encoding: "utf8" });
  assert.equal(JSON.parse(replay.stdout).same, 1);
});

test("a question with no answer shows ? and hides no other flag", { skip }, () => {
  const root = episodeWith({ 261012000000: "words" });
  const { hands_back: _, ...rest } = CLEAR;
  const result = run(["check", "--episode", root, "--take", "261012000000", "--draft", "-"], "draft", answering({ ...rest, claims_unproven: noul(0.8) }));
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /^ {2}\? {3}hands_back +null +p= {2}- /m);
  assert.match(result.stdout, /flags: claims_unproven\./);
});

test("a check that cannot run says to deliver anyway, exits 1, and leaves no return's line", { skip }, () => {
  const root = episodeWith({ 261012000001: "words" });
  const noTake = run(["check", "--episode", root, "--take", "999999999999", "--draft", "-", "--dry"], "draft");
  const noAnswer = run(["check", "--episode", root, "--take", "261012000001", "--draft", "-"], "draft", answering({}));
  const noRunner = run(["check", "--episode", root, "--take", "261012000001", "--draft", "-"], "draft", { MIADI_SMCX: "/nowhere/smcx" });
  for (const r of [noTake, noAnswer, noRunner]) {
    assert.equal(r.status, 1);
    assert.match(r.stderr, /the check did not run: .+Deliver the return anyway/);
    assert.deepEqual(r.lines("mia-return.jsonl"), []);
  }
  assert.match(noRunner.stderr, /smcx is not on PATH/);
});

// Episode 587, take 261210221644: takes sent in a row are answered by one return, checked against each take.
test("two or more takes: one run per take, once each even when it is named twice", { skip }, () => {
  const root = episodeWith({ 261210221322: "For tomorrow, make the phone page robust.", 261210221644: "Tell me you received my messages and what you heard." });
  const args = ["check", "--episode", root, "--take", "261210221322", "--take", "261210221644", "--take", "261210221644", "--draft", "-"];
  const result = run(args, "Heard both takes.", answering({ ...CLEAR, answers_take: noul(0.3) }));
  assert.equal(result.status, 0, result.stderr);
  const [record] = result.lines("mia-return.jsonl");
  assert.deepEqual(record.takes, ["261210221322", "261210221644"]);
  assert.deepEqual(record.answers.map((a) => a.id), [...QUESTIONS.map((q) => q.name), "answers_take_261210221322", "answers_take_261210221644"]);
  assert.deepEqual(record.answers.filter((a) => a.take).map((a) => [a.take, a.class, a.value, a.flag]), [["261210221322", "answers_take", false, true], ["261210221644", "answers_take", false, true]]);
  assert.deepEqual(result.lines("reply-answers-take.jsonl").map((l) => l.subject), ["take 261210221322", "take 261210221644"]);
  assert.match(result.stdout, /flags: answers_take_261210221322, answers_take_261210221644\./);
});
