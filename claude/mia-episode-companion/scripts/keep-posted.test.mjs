// node --test claude/mia-episode-companion/scripts/keep-posted.test.mjs
// The runs that go through smcx answer from files (--answers): nothing leaves the host.
import { test } from "node:test";
import assert from "node:assert/strict";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { burstOf, decide, exchangeFacts, keepPostedAtWake, loadRecord, onStop, openTake, readingsOf, codePass, takeTime, MIN_READING_WORDS, NO_REPLY } from "./keep-posted.mjs";
import { onTurnEnd } from "./turn-end.mjs";
import { loadState, onStop as compactStop } from "./compact-gate.mjs";

const TURN_END = fileURLToPath(new URL("./turn-end.mjs", import.meta.url));
const hasSmcx = spawnSync("smcx", ["--version"], { encoding: "utf8" }).status === 0;
const base = mkdtempSync(join(tmpdir(), "keep-posted-"));
let n = 0;
const envFor = (extra = {}) => {
  const dir = join(base, "s" + ++n);
  mkdirSync(dir, { recursive: true });
  return { MIADI_MIA_COMPANION_STATE_DIR: dir, MIADI_KEEP_POSTED_ACTS: join(dir, "acts.jsonl"), MIADI_KEEP_POSTED_LEDGER: join(dir, "keep-posted.jsonl"), MIADI_COMPACT_GATE_ACTS: join(dir, "cg-acts.jsonl"), MIADI_MIA_COMPANION_PERSON_NAME: "Guillaume", PATH: process.env.PATH, HOME: process.env.HOME, ...extra };
};
const readLines = (p) => (existsSync(p) ? readFileSync(p, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const answersFile = (env, answers) => { const f = join(env.MIADI_MIA_COMPANION_STATE_DIR, "answers-" + ++n + ".json"); writeFileSync(f, JSON.stringify(answers)); return f; };
const noul = (yes) => ({ type: "noul", noul: yes });
const said = { reading: "Can you write the model?", take: "Can you write the model? And tell me when it runs.", said: "- nothing", work: "-" };
const companion = () => ({ session: "episode-900-mia-companion" });

const filler = (topic) => " It has to do with " + topic + " and with how the seat works between the take and the reply, which is where the silence is.".repeat(2);
const LONG_TAKE = [
  "I think something gets lost when you stay silent for minutes." + filler("the relation"),
  "Can you write a decision model that tells you when to post a short note?" + filler("the decision model"),
  "Also, it should run when a take arrives, and again in the background while you work." + filler("the moments"),
  "The question to ask is: should I send something now?" + filler("the question"),
  "By the way, the final reply still carries everything." + filler("the reply"),
  "Please put it in the episode companion as an example." + filler("the plugin"),
].join(" ");

test("readings: a take with several requests gives at most four, each long enough; a short take is one", () => {
  const readings = readingsOf(LONG_TAKE);
  assert.ok(readings.length >= 2 && readings.length <= 4, String(readings.length));
  for (const r of readings) assert.ok(r.split(" ").length >= MIN_READING_WORDS, r);
  assert.equal(readings.join(" ").replace(/\s+/g, " "), LONG_TAKE.replace(/\s+/g, " "), "nothing of the take is lost or reordered");
  assert.deepEqual(readingsOf("Yes, go ahead."), ["Yes, go ahead."]);
  assert.deepEqual(readingsOf("  "), []);
});

test("what was already said: minutes since the last reply or note, notes since the take, whether it is answered", () => {
  const now = new Date("2026-12-10T23:30:00Z");
  const lines = [
    { kind: "reply", at: "2026-12-10T22:00:00Z", answers: "t0", text: "The earlier reply." },
    { kind: "take", at: "2026-12-10T23:00:00Z", item_id: "t1" },
    { kind: "reply", at: "2026-12-10T23:05:00Z", answers: null, text: "Heard you, starting." },
    { kind: "reply", at: "2026-12-10T23:18:00Z", answers: null, text: "The model is written." },
  ];
  const f = exchangeFacts(lines, { takeId: "t1", takeAt: "2026-12-10T23:00:00Z", now });
  assert.equal(f.minutes_since_reply, 12);
  assert.equal(f.notes_since_take, 2);
  assert.equal(f.answered, false);
  assert.match(f.said, /the reply to take t0: The earlier reply\.[\s\S]*a note: The model is written\.$/);
  assert.equal(exchangeFacts([...lines, { kind: "reply", at: "2026-12-10T23:29:00Z", answers: "t1", text: "All of it." }], { takeId: "t1", now }).answered, true);
  assert.equal(exchangeFacts([], { now }).minutes_since_reply, NO_REPLY);
});

// jgwill/miadi-orchestration-kit#328: two takes a few minutes apart, and one reply under the later one.
test("one reply to two takes answers both; a line that names one take answers that one; a take marked heard needs none", async () => {
  const { answeredIn, saveRecord, takeNeedsNoReply } = await import("./keep-posted.mjs");
  const env = envFor(), FIRST = "261225220000", SECOND = "261225220800";
  const now = new Date("2026-12-25T22:20:00Z");
  const record = () => ({ folder: "f", takes: { [FIRST]: { heard_at: "2026-12-25T22:01:00Z" }, [SECOND]: { heard_at: "2026-12-25T22:09:00Z" } } });
  const reply = { kind: "reply", at: "2026-12-25T22:15:00Z", answers: SECOND, text: "Both." };
  const both = [{ ...reply, also: [FIRST] }];
  assert.equal(openTake(record(), both, now), null);
  assert.deepEqual([...answeredIn(both)].sort(), [FIRST, SECOND]);
  for (const takeId of [FIRST, SECOND]) assert.equal(exchangeFacts(both, { takeId, now }).answered, true, takeId);
  assert.match(exchangeFacts(both, { now }).said, /the reply to takes 261225220800 and 261225220000: Both\.$/);

  assert.equal(openTake(record(), [reply], now).id, FIRST, "a line from before the field answers the one take it names");
  assert.deepEqual([...answeredIn([reply])], [SECOND]);
  assert.match(exchangeFacts([reply], { now }).said, /the reply to take 261225220800: Both\.$/);

  saveRecord(env, record());
  assert.equal(takeNeedsNoReply(env, "f", "261225229999"), false, "not a take this seat was given");
  assert.equal(takeNeedsNoReply(env, "f", FIRST), true);
  const heard = loadRecord(env, "f");
  assert.equal(openTake(heard, [reply], now), null, "marked heard, and the later take answered");
  assert.equal(openTake(heard, [], now).id, SECOND, "the later one still waits for its reply");
  assert.deepEqual(burstOf([FIRST, SECOND], { answered: answeredIn([], heard), gap: 9 }).unanswered, [SECOND], "and no note is asked for both");
});

test("the model: rules 1 and 2 settle by code, with no engine asked and one ledger line", { skip: !hasSmcx && "smcx is not on PATH" }, async () => {
  const env = envFor();
  env.MIADI_KEEP_POSTED_ANSWERS = answersFile(env, { answers: { answerable_now: noul(0.1), asks_work: noul(0.9), already_said: noul(0.1), news: noul(0.9) } });
  const quiet = await decide({ values: { moment: "turn_end", readings_count: 2, minutes_since_reply: 1.5, notes_since_take: 1 }, texts: said, subject: "test quiet", by: "test", env });
  assert.deepEqual({ outcome: quiet.outcome, rule: quiet.rule, by: quiet.by }, { outcome: "hold", rule: 1, by: "code" });
  const many = await decide({ values: { moment: "turn_end", readings_count: 2, minutes_since_reply: 9, notes_since_take: 4 }, texts: said, subject: "test many", by: "test", env });
  assert.deepEqual({ outcome: many.outcome, rule: many.rule, by: many.by }, { outcome: "hold", rule: 2, by: "code" });
  const lines = readLines(env.MIADI_KEEP_POSTED_LEDGER);
  assert.equal(lines.length, 2);
  assert.equal(lines[0].engine[0].sent, false);
  assert.equal(lines[0].engine[0].model, "code rules, no engine asked");
  assert.deepEqual(lines[0].values, { moment: "turn_end", readings_count: 2, minutes_since_reply: 1.5, notes_since_take: 1, burst_takes: 1 });
  assert.equal(JSON.stringify(lines).includes("Can you write the model"), false, "the texts are kept as hashes, never in clear");
});

test("the model: the engine's answers decide what the code does not", { skip: !hasSmcx && "smcx is not on PATH" }, async () => {
  const env = envFor();
  const run = (values, answers) => decide({ values, texts: said, subject: "test", by: "test", env: { ...env, MIADI_KEEP_POSTED_ANSWERS: answersFile(env, answers) } });
  const take = { moment: "take", readings_count: 3, minutes_since_reply: 40, notes_since_take: 0 };
  const turn = { moment: "turn_end", readings_count: 3, minutes_since_reply: 8, notes_since_take: 1 };
  const a = (an, aw, as, ne) => ({ answers: { answerable_now: noul(an), asks_work: noul(aw), already_said: noul(as), news: noul(ne) } });
  assert.deepEqual(await run(take, a(0.1, 0.9, 0.1, 0.1)).then((r) => [r.outcome, r.rule, r.by]), ["acknowledge", 8, "answers"]);
  assert.deepEqual(await run({ ...take, readings_count: 1 }, a(0.9, 0.1, 0.1, 0.1)).then((r) => [r.outcome, r.rule]), ["hold", 5], "one reading answered at once: the reply is the answer");
  assert.deepEqual(await run(take, a(0.9, 0.1, 0.1, 0.1)).then((r) => [r.outcome, r.rule]), ["answer_now", 6]);
  assert.deepEqual(await run(turn, a(0.1, 0.9, 0.9, 0.9)).then((r) => [r.outcome, r.rule]), ["hold", 4], "a note would repeat what was said");
  assert.deepEqual(await run(turn, a(0.1, 0.9, 0.1, 0.9)).then((r) => [r.outcome, r.rule]), ["progress", 7]);
  assert.deepEqual(await run({ ...turn, notes_since_take: 0 }, a(0.1, 0.9, 0.1, 0.1)).then((r) => [r.outcome, r.rule]), ["acknowledge", 9], "silent since the take, and it asks for work");
  assert.deepEqual(await run(turn, a(0.1, 0.9, 0.1, 0.1)).then((r) => [r.outcome, r.rule]), ["hold", 10]);
  const failed = await run(take, { groups: { reading: { error: "the engine is down" } } });
  assert.equal(failed.outcome, null);
  assert.ok(failed.why, "a run with no answer says why");
  assert.equal(readLines(env.MIADI_KEEP_POSTED_LEDGER).length, 8, "each engine run is one line");
});

const takeOf = (id, text) => ({ takeId: id, source: "worktree", key: id, capturedAt: "t", outputs: [], sourceFilename: "a.m4a", english: { text, relativePath: "captures/" + id + "/transcription_" + id + "_EN.txt" } });
function episodeWith(env, { id = "261210184957", text = LONG_TAKE, lines = [] } = {}) {
  const root = join(env.MIADI_MIA_COMPANION_STATE_DIR, "2026-12-03-episode-900-fixture");
  mkdirSync(join(root, "captures", id), { recursive: true });
  writeFileSync(join(root, "captures", id, "transcription_" + id + "_EN.txt"), text);
  const exchange = join(root, "ceremonies", "c1", "companion", "p1.jsonl");
  mkdirSync(join(exchange, ".."), { recursive: true });
  writeFileSync(exchange, lines.map((l) => JSON.stringify(l) + "\n").join(""));
  return { episode: { root, folder: "2026-12-03-episode-900-fixture", number: 900 }, exchange, take: takeOf(id, text) };
}
const fakePasses = (outcomes) => {
  const seen = [];
  let i = 0;
  return { seen, passes: { code: (o) => { seen.push({ pass: "code", ...o }); return { settled: false }; }, engine: async (o) => { seen.push({ pass: "engine", ...o }); const k = i++; return { outcome: outcomes[k % outcomes.length], id: "kp-" + k, rule: 7, by: "engine" }; } } };
};

test("at the wake: whether to post now, each reading with its note, and the take kept for the turn's end", async () => {
  const env = envFor();
  const { episode, exchange, take } = episodeWith(env, { lines: [{ kind: "reply", at: new Date(Date.now() - 20 * 60_000).toISOString(), answers: "t0", text: "Earlier." }] });
  const { seen, passes } = fakePasses(["acknowledge", "hold", "answer_now", "hold"]);
  const out = await keepPostedAtWake({ episode, takes: [take], exchange, sessionId: "sid-1", by: "mia-listen test", env, passes });
  const lines = out[take.takeId];
  const text = lines.join("\n");
  const readings = readingsOf(LONG_TAKE);
  assert.match(lines[0], /^Keep-posted \(keep-posted 0\.2\.0\): post a note now\. 2 of \d readings justify one\./);
  assert.match(text, /1\. "I think something gets lost[^"]*" → acknowledge \(kp-0, rule 7\)\. Note: say you heard it/);
  assert.match(text, /3\. "[^"]*" → answer_now \(kp-2, rule 7\)\. Note: answer it in one or two sentences, now\./);
  assert.match(text, /reply --episode "[^"]*episode-900-fixture" <<'MIA'/);
  assert.match(text, /"kind": "ruling", "decision_id": "<that id>"/);
  assert.equal(seen.filter((s) => s.pass === "code").length, 1, "the code pass runs once per take: its rules read numbers only");
  assert.equal(seen.filter((s) => s.pass === "engine").length, readings.length, "one engine run per reading");
  const first = seen.find((s) => s.pass === "engine");
  assert.equal(first.values.moment, "take");
  assert.equal(first.values.readings_count, readings.length);
  assert.ok(first.values.minutes_since_reply >= 19.9 && first.values.minutes_since_reply <= 20.2, String(first.values.minutes_since_reply));
  assert.match(first.texts.said, /the reply to take t0: Earlier\./);
  assert.match(first.subject, /^take 261210184957 · reading 1 of \d · episode 900$/);
  const record = loadRecord(env, episode.folder);
  assert.equal(record.session_id, "sid-1");
  assert.equal(record.exchange, exchange);
  assert.deepEqual(record.takes[take.takeId].readings.map((r) => r.outcome), ["acknowledge", "hold", "answer_now", "hold"].slice(0, readings.length));
  assert.equal(JSON.stringify(record).includes("silence is"), false, "the record keeps a gist of each reading, not the take");

  const { formatWake } = await import("./mia-listen.mjs");
  const wake = formatWake(episode, [{ ...take, english: { text: LONG_TAKE } }], { rearm: false, nextAct: { [take.takeId]: ["Next-act decision (x): y.", ""] }, keepPosted: out });
  assert.ok(wake.indexOf("Next-act decision") < wake.indexOf("Keep-posted (keep-posted"), "the wake prints keep-posted after next-act");
});

test("at the wake: one line when it cannot run, nothing when it is off", async () => {
  const env = envFor({ PATH: "/nonexistent" });
  const { episode, exchange, take } = episodeWith(env);
  const out = await keepPostedAtWake({ episode, takes: [take], exchange, env });
  assert.deepEqual(out[take.takeId], ["Keep-posted (keep-posted 0.2.0): not run (smcx is not on PATH).", ""]);
  assert.deepEqual(codePass({ values: {}, texts: {}, subject: "x", env }), { outcome: null, why: "smcx is not on PATH" });
  assert.deepEqual(await keepPostedAtWake({ episode, takes: [take], exchange, env: { ...env, MIADI_KEEP_POSTED: "off" } }), {});
  assert.deepEqual(await keepPostedAtWake({ episode, takes: [], exchange, env }), {});
});

async function seatWithOpenTake(extra = {}) {
  const env = envFor(extra);
  const id = "261210184957";
  const heard = new Date(Date.now() - 14 * 60_000).toISOString();
  const { episode, exchange, take } = episodeWith(env, { id, lines: [
    { kind: "take", at: heard, item_id: id },
    { kind: "reply", at: new Date(Date.now() - 12 * 60_000).toISOString(), answers: null, text: "Heard you. Starting on the model." },
  ] });
  const { passes } = fakePasses(["acknowledge"]);
  await keepPostedAtWake({ episode, takes: [take], exchange, sessionId: "sid-turn", env, passes });
  return { env, episode, exchange, id };
}

test("at a turn's end: with the take unanswered, an advisory that starts by saying it is not from the person", async () => {
  const { env, exchange, id, episode } = await seatWithOpenTake();
  const calls = [];
  const deps = { env, seat: companion, decide: async (o) => { calls.push(o); return { outcome: "progress", id: "kp-77", rule: 6, by: "engine" }; } };
  const out = await onStop({ session_id: "sid-turn", last_assistant_message: "The model validates. Key: JEV_AI_API_KEY=abc123secret" }, deps);
  assert.match(out.advisory, /^Not from Guillaume\. This is an advisory from the keep-posted decision model \(keep-posted 0\.2\.0, run kp-77, rule 6\)/);
  assert.match(out.advisory, new RegExp("take " + id + " is unanswered: 12(\\.\\d)? minutes since your last reply or note, 1 note since the take"));
  assert.match(out.advisory, /\(progress\): say in one or two sentences what your last step settled/);
  assert.ok(out.advisory.includes("reply --episode \"" + episode.root + "\" <<'MIA'"));
  assert.equal(calls.length, 1);
  assert.equal(calls[0].values.moment, "turn_end");
  assert.equal(calls[0].values.notes_since_take, 1);
  assert.match(calls[0].texts.reading, /^1\. I think something gets lost[\s\S]*\(when the take arrived: acknowledge\)/);
  assert.match(calls[0].texts.work, /The model validates/);
  assert.doesNotMatch(calls[0].texts.work, /abc123secret/, "keys are masked before anything leaves");
  assert.equal(loadRecord(env, episode.folder).pending.decision_id, "kp-77");
  // The Stop that follows the block advises nothing more, and notes whether the note went out.
  appendFileSync(exchange, JSON.stringify({ kind: "reply", at: new Date(Date.now() + 1000).toISOString(), answers: null, text: "The model validates." }) + "\n");
  assert.deepEqual(await onStop({ session_id: "sid-turn", stop_hook_active: true }, deps), {});
  assert.equal(calls.length, 1);
  assert.equal(readLines(env.MIADI_KEEP_POSTED_ACTS).at(-1).act, "note-posted");
  assert.equal(loadRecord(env, episode.folder).pending, undefined);
});

test("at a turn's end: nothing runs when the take is answered, in another seat, for another session, or when it is off", async () => {
  const { env, exchange, id } = await seatWithOpenTake();
  let called = 0;
  const deps = (extra = {}) => ({ env: { ...env, ...extra }, seat: companion, decide: async () => { called++; return { outcome: "progress" }; } });
  assert.deepEqual(await onStop({ session_id: "sid-turn" }, { ...deps(), seat: () => ({ session: "t8-some-lane" }) }), {});
  assert.deepEqual(await onStop({ session_id: "another-session" }, deps()), {});
  assert.deepEqual(await onStop({ session_id: "sid-turn" }, deps({ MIADI_KEEP_POSTED: "off" })), {});
  assert.equal(called, 0);
  const held = await onStop({ session_id: "sid-turn" }, { ...deps(), decide: async () => { called++; return { outcome: null, why: "no key" }; } });
  assert.equal(held.advisory, undefined, "a run with no outcome takes the failure route: hold");
  appendFileSync(exchange, JSON.stringify({ kind: "reply", at: new Date().toISOString(), answers: id, text: "The whole reply." }) + "\n");
  assert.equal(openTake(loadRecord(env, "2026-12-03-episode-900-fixture"), readLines(exchange)), null);
  assert.deepEqual(await onStop({ session_id: "sid-turn" }, deps()), {});
  assert.equal(called, 1);
});

// ---------- the end of a turn, shared with the compact gate ----------

const user = (text) => ({ type: "user", isSidechain: false, message: { role: "user", content: text } });
const assistant = (text, tokens) => ({ type: "assistant", isSidechain: false, message: { model: "claude-opus-5-5", content: [{ type: "text", text }], usage: { input_tokens: 2, cache_creation_input_tokens: 1000, cache_read_input_tokens: tokens - 1002, output_tokens: 50 } } });
const above = [user("Implement keep-posted."), assistant("Done, committed.", 300000)];
const gateDeps = (env, outcome, typed) => ({ env, seat: companion, readTail: () => above, paneText: "", decide: () => ({ outcome, id: "wtc-9", rule: 5 }), startTyper: (a) => typed.push(a) });
const ADVICE = { advisory: "Not from Guillaume. This is an advisory from the keep-posted decision model." };

test("turn-end: both ask at once, so one block: the note to the person first, then the continuity note", async () => {
  const env = envFor({ TMUX_PANE: "%950" });
  const typed = [];
  const out = await onTurnEnd({ session_id: "s-both", transcript_path: "-" }, { env, keepPosted: async () => ADVICE, compactDeps: gateDeps(env, "write_state_then_compact", typed) });
  assert.equal(out.decision, "block");
  assert.ok(out.reason.startsWith("Not from Guillaume."));
  const note = loadState("s-both", env).pending.note;
  assert.ok(out.reason.indexOf("from the compact gate (not from Guillaume either), once the note above is posted") > out.reason.indexOf("keep-posted"));
  assert.ok(out.reason.includes(note), "the gate's ask names its continuity note");
  assert.equal(typed.length, 0);
  // The Stop after the block: keep-posted blocks nothing, and the gate starts its typer once its note is written.
  writeFileSync(note, "## Threads\n- keep-posted: PR open\n");
  const after = await onTurnEnd({ session_id: "s-both", stop_hook_active: true }, { env, keepPosted: async () => ({}), compactDeps: gateDeps(env, "write_state_then_compact", typed) });
  assert.deepEqual(after, {});
  assert.equal(typed.length, 1);
});

test("turn-end: a note advised while the gate answers compact_now holds the typer to the next Stop", async () => {
  const env = envFor({ TMUX_PANE: "%951" });
  const typed = [];
  const out = await onTurnEnd({ session_id: "s-defer", transcript_path: "-" }, { env, keepPosted: async () => ADVICE, compactDeps: gateDeps(env, "compact_now", typed) });
  assert.equal(out.decision, "block");
  assert.match(out.reason, /Then end the turn as you were about to\.$/);
  assert.equal(typed.length, 0, "no /compact is typed while the seat resumes to post the note");
  assert.equal(loadState("s-defer", env).pending.typer_deferred, true);
  assert.deepEqual(await onTurnEnd({ session_id: "s-defer", stop_hook_active: true }, { env, keepPosted: async () => ({}), compactDeps: gateDeps(env, "compact_now", typed) }), {});
  assert.equal(typed.length, 1, "the typer starts at the Stop after the note");
  assert.deepEqual(compactStop({ session_id: "s-defer", stop_hook_active: true }, gateDeps(env, "compact_now", typed)), {});
  assert.equal(typed.length, 1, "and only once");
});

test("turn-end: alone, each answers as it is", async () => {
  const env = envFor({ TMUX_PANE: "%952" });
  const typed = [];
  assert.deepEqual(await onTurnEnd({ session_id: "s-cg", transcript_path: "-" }, { env, keepPosted: async () => ({}), compactDeps: gateDeps(env, "compact_now", typed) }), {});
  assert.equal(typed.length, 1, "compact_now with no note advised types at once, as before");
  const kp = await onTurnEnd({ session_id: "s-kp", transcript_path: "-" }, { env, keepPosted: async () => ADVICE, compactDeps: gateDeps(env, "not_yet", typed) });
  assert.deepEqual(kp, { decision: "block", reason: ADVICE.advisory + "\nThen end the turn as you were about to." });
  const failing = await onTurnEnd({ session_id: "s-err", transcript_path: "-" }, { env, keepPosted: async () => { throw new Error("boom"); }, compactDeps: gateDeps(env, "not_yet", typed) });
  assert.deepEqual(failing, {}, "a keep-posted failure never stops the turn's end");
});

test("the hook end to end: node turn-end.mjs stop prints one block, and the ledger holds the run", { skip: !hasSmcx && "smcx is not on PATH" }, async () => {
  const { env, id } = await seatWithOpenTake({ MIADI_KEEP_POSTED: "on", MIADI_COMPACT_GATE: "off" });
  env.MIADI_KEEP_POSTED_ANSWERS = answersFile(env, { answers: { answerable_now: noul(0.2), asks_work: noul(0.9), already_said: noul(0.1), news: noul(0.85) } });
  const r = spawnSync(process.execPath, [TURN_END, "stop"], { input: JSON.stringify({ session_id: "sid-turn", last_assistant_message: "The model validates and its tests pass." }), encoding: "utf8", env });
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout);
  assert.equal(out.decision, "block");
  assert.match(out.reason, /^Not from Guillaume\./);
  assert.match(out.reason, /\(progress\)/);
  const lines = readLines(env.MIADI_KEEP_POSTED_LEDGER);
  assert.equal(lines.length, 1);
  assert.equal(lines[0].subject, "turn end · take " + id + " · episode-900");
  assert.equal(lines[0].outcomes.keep_posted, "progress");
  assert.equal(lines[0].values.moment, "turn_end");
});


// ---------- a burst (0.2.0) ----------
// Guillaume, 2026-12-10 (Episode 587, take 261210221644): he sent takes one after another while the listener was off,
// each read alone justified no note, and he needed one acknowledgement naming each take and what was heard. Mia's
// rulings kp-20261211032726473 and kp-20261211032727130 say so.

const NIGHT = ["261210220649", "261210220958", "261210221322", "261210221644"];
const words = {
  "261210220649": "Mia, the transcription failed on the last one, can you retry it and keep the reason?",
  "261210220958": "It's the phone that stopped: I left the page for about fifteen seconds and Stop and send could not connect.",
  "261210221322": "For tomorrow, I want the phone page and the server to be robust to that, so nothing is lost.",
  "261210221644": "Additionally I expect you will tell me you received my three or four messages and what you heard.",
};
function writeTranscript(root, id) {
  mkdirSync(join(root, "captures", id), { recursive: true });
  writeFileSync(join(root, "captures", id, "transcription_" + id + "_EN.txt"), words[id]);
}

test("a burst: takes each recorded within the gap of the one before, ending at the newest, and which are unanswered", () => {
  assert.equal(takeTime("261210221644") - takeTime("261210221322"), (3 * 60 + 22) * 1000);
  assert.deepEqual(burstOf(NIGHT, { gap: 5 }), { takes: NIGHT, unanswered: NIGHT }, "3.1 to 3.4 minutes apart: one burst");
  assert.deepEqual(burstOf(NIGHT, { gap: 3 }).takes, ["261210221644"], "a gap below the pauses: no burst");
  assert.deepEqual(burstOf([...NIGHT, "261210230000"], { gap: 5 }).takes, ["261210230000"], "a take after a longer pause starts anew");
  assert.deepEqual(burstOf(NIGHT, { gap: 5, answered: new Set(["261210220649"]) }).unanswered, NIGHT.slice(1));
  assert.deepEqual(burstOf(["x", "261210221644"]).takes, ["261210221644"], "an id that is not a time is left out");
});

test("the model: rule 3 settles a burst by code, one acknowledgement, no engine asked", { skip: !hasSmcx && "smcx is not on PATH" }, async () => {
  const env = envFor();
  const burst = await decide({ values: { moment: "take", readings_count: 3, minutes_since_reply: 40, notes_since_take: 0, burst_takes: 3 }, texts: said, subject: "test burst", by: "test", env });
  assert.deepEqual({ outcome: burst.outcome, rule: burst.rule, by: burst.by }, { outcome: "acknowledge", rule: 3, by: "code" });
  const quiet = await decide({ values: { moment: "turn_end", readings_count: 3, minutes_since_reply: 1, notes_since_take: 0, burst_takes: 3 }, texts: said, subject: "test burst quiet", by: "test", env });
  assert.deepEqual([quiet.outcome, quiet.rule], ["hold", 1], "a reply or note under quiet_minutes ago still comes first");
  const lines = readLines(env.MIADI_KEEP_POSTED_LEDGER);
  assert.equal(lines.length, 2);
  assert.equal(lines[0].values.burst_takes, 3);
  assert.equal(lines[0].definition.version, "0.2.0");
  assert.equal(lines[0].engine[0].sent, false);
});

test("at the wake: three takes in a row while the listener was off are read together, and one acknowledgement names each", { skip: !hasSmcx && "smcx is not on PATH" }, async () => {
  const env = envFor();
  const { episode, exchange } = episodeWith(env, { id: NIGHT[1], text: words[NIGHT[1]], lines: [{ kind: "reply", at: new Date(Date.now() - 30 * 60_000).toISOString(), answers: "261210215324", text: "Earlier." }] });
  for (const id of NIGHT.slice(1)) writeTranscript(episode.root, id);
  const takes = NIGHT.slice(1).map((id) => takeOf(id, words[id]));
  const out = await keepPostedAtWake({ episode, takes, exchange, sessionId: "sid-burst", by: "mia-listen test", env });
  const text = out[NIGHT[3]].join("\n");
  assert.match(out[NIGHT[3]][0], /^Keep-posted \(keep-posted 0\.2\.0\): post one acknowledgement now\. 3 takes came in a row, each within 5 minutes of the one before, and 3 are unanswered → acknowledge \(kp-[\d]+, rule 3, by code\)\. Name each take and what you heard in it\./);
  for (const id of NIGHT.slice(1)) assert.match(text, new RegExp("take " + id + " \\(\\d\\d:\\d\\d:\\d\\d, not answered yet\\): \""));
  assert.match(text, /e\.g\. "Heard your 3 takes: 22:09, <what you heard>; 22:13, <what you heard>; 22:16, <what you heard>\./);
  assert.match(out[NIGHT[1]][0], /take 261210220958 is one of the 3 takes that came in a row, read together after take 261210221644\./);
  const ledger = readLines(env.MIADI_KEEP_POSTED_LEDGER);
  assert.equal(ledger.length, 1, "one run for the burst, not one per reading of each take");
  assert.equal(ledger[0].subject, "burst of 3 takes 261210220958 261210221322 261210221644 · episode 900");
  assert.deepEqual(ledger[0].values, { moment: "take", readings_count: 3, minutes_since_reply: ledger[0].values.minutes_since_reply, notes_since_take: 0, burst_takes: 3 });
  assert.deepEqual(loadRecord(env, episode.folder).takes[NIGHT[2]].readings[0].burst, NIGHT.slice(1));
});

test("at the wake: a take after one heard before and unanswered makes a burst; an answered take is named as answered", async () => {
  const env = envFor();
  const { episode, exchange } = episodeWith(env, { id: NIGHT[0], text: words[NIGHT[0]] });
  for (const id of NIGHT) writeTranscript(episode.root, id);
  const seen = [];
  const passes = {
    code: (o) => { seen.push(o); return o.values.burst_takes >= 2 ? { settled: true, outcome: "acknowledge", id: "kp-b" + seen.length, rule: 3, by: "code" } : { settled: true, outcome: "hold", id: "kp-h" + seen.length, rule: 10, by: "code" }; },
    engine: async () => { throw new Error("no engine run is expected"); },
  };
  // Two earlier wakes: the first take answered, the second heard and not answered yet.
  await keepPostedAtWake({ episode, takes: [takeOf(NIGHT[0], words[NIGHT[0]])], exchange, sessionId: "sid-b", env, passes });
  appendFileSync(exchange, JSON.stringify({ kind: "reply", at: new Date().toISOString(), answers: NIGHT[0], text: "Retried, and the reason is kept." }) + "\n");
  const second = await keepPostedAtWake({ episode, takes: [takeOf(NIGHT[1], words[NIGHT[1]])], exchange, sessionId: "sid-b", env, passes });
  assert.match(second[NIGHT[1]][0], /no note now|post a note now/, "one unanswered take is read alone");
  const third = await keepPostedAtWake({ episode, takes: [takeOf(NIGHT[2], words[NIGHT[2]])], exchange, sessionId: "sid-b", env, passes });
  const text = third[NIGHT[2]].join("\n");
  assert.equal(seen.at(-1).values.burst_takes, 2);
  assert.match(seen.at(-1).texts.reading, /^take 261210220649 \(recorded 22:06:49, answered\): Mia, the transcription failed[\s\S]*\ntake 261210220958 \(recorded 22:09:58, not answered yet\): It's the phone that stopped[\s\S]*\ntake 261210221322 \(recorded 22:13:22, not answered yet\): For tomorrow/);
  assert.match(seen.at(-1).texts.take, /^\[take 261210220649\]\nMia, the transcription failed/);
  assert.match(text, /3 takes came in a row[^\n]*and 2 are unanswered → acknowledge \(kp-b\d, rule 3, by code\)/);
  assert.match(text, /take 261210220649 \(22:06:49, answered\)/);
  assert.match(text, /take 261210220958 \(22:09:58, not answered yet\): "It's the phone that stopped/);
});

test("at a turn's end: the open take in a burst asks for one note naming each unanswered take", async () => {
  const env = envFor();
  const { episode, exchange } = episodeWith(env, { id: NIGHT[2], text: words[NIGHT[2]] });
  for (const id of NIGHT) writeTranscript(episode.root, id);
  const quiet = { code: () => ({ settled: true, outcome: "hold", id: "kp-h", rule: 10, by: "code" }), engine: async () => ({ outcome: "hold" }) };
  for (const id of [NIGHT[2], NIGHT[3]]) await keepPostedAtWake({ episode, takes: [takeOf(id, words[id])], exchange, sessionId: "sid-bt", env, passes: quiet });
  appendFileSync(exchange, JSON.stringify({ kind: "take", at: new Date(Date.now() - 6 * 60_000).toISOString(), item_id: NIGHT[3] }) + "\n");
  const calls = [];
  const out = await onStop({ session_id: "sid-bt", last_assistant_message: "Reading the three takes." }, { env, seat: companion, decide: async (o) => { calls.push(o); return { outcome: "acknowledge", id: "kp-88", rule: 3, by: "code" }; } });
  assert.equal(calls[0].values.burst_takes, 2);
  assert.match(calls[0].subject, /^turn end · take 261210221644 · burst of 2 · episode-900$/);
  assert.match(calls[0].texts.reading, /^take 261210221322 \(recorded 22:13:22, not answered yet\): For tomorrow[\s\S]*\n\nThe open take, 261210221644:\n1\. Additionally/);
  assert.match(out.advisory, /\(acknowledge\): say that you heard takes 261210221322 and 261210221644, which came in a row, and in a line each what you heard in it\./);
});
