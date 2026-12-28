// node --test claude/mia-episode-companion/scripts/compact-gate.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { bars, BATCH_STEP_MS, compactArgument, inputRegion, measure, MODEL_DOC, onSessionStart, onStop, onToolBatch, paneReadout, texts, typeCompact, loadState, CHUNK, GATE_COMMAND, isStaged, limitHolds, readBox, takeTyper } from "./compact-gate.mjs";

const SCRIPT = fileURLToPath(new URL("./compact-gate.mjs", import.meta.url));
const base = mkdtempSync(join(tmpdir(), "compact-gate-"));
let n = 0;
const envFor = (extra = {}) => {
  const dir = join(base, "s" + ++n);
  return { MIADI_MIA_COMPANION_STATE_DIR: dir, MIADI_COMPACT_GATE_ACTS: join(dir, "acts.jsonl"), PATH: process.env.PATH, HOME: process.env.HOME, ...extra };
};
const companion = () => ({ session: "episode-900-mia-companion" });

const user = (text, extra = {}) => ({ type: "user", isSidechain: false, message: { role: "user", content: text }, ...extra });
const toolResult = () => ({ type: "user", isSidechain: false, message: { role: "user", content: [{ type: "tool_result", tool_use_id: "t", content: "ok" }] } });
const assistant = (blocks, tokens = 0) => ({ type: "assistant", isSidechain: false, message: { model: "claude-opus-5-5", content: blocks, usage: { input_tokens: 2, cache_creation_input_tokens: 1000, cache_read_input_tokens: tokens - 1002, output_tokens: 50 } } });
const tool = (name, input) => ({ type: "tool_use", id: "t", name, input });
const say = (text) => ({ type: "text", text });
const boundary = (preTokens, trigger = "auto") => ({ type: "system", subtype: "compact_boundary", compactMetadata: { trigger, preTokens } });

const PANE = (furniture = "", said = "") => [said, furniture, "─".repeat(40), "❯ ", "─".repeat(40), "  ⏵⏵ auto mode on"].join("\n");

test("the readout is read from the status furniture only, never from the conversation", () => {
  assert.equal(paneReadout(PANE(" ".repeat(60) + "6% until auto-compact")), 94);
  assert.equal(paneReadout(PANE(" ".repeat(60) + "auto-compact next")), 100);
  assert.equal(paneReadout(PANE("", "● the pane said 6% until auto-compact")), null);
  assert.equal(paneReadout("no rules here"), null);
});

test("how full the context is: the pane first, then the window set, the last auto compaction, the default", () => {
  const entries = [boundary(116751), user("go"), assistant([say("done")], 81024)];
  assert.deepEqual(measure({ entries, paneText: PANE(" ".repeat(60) + "6% until auto-compact"), env: {} }), { pct: 94, tokens: 81024, trigger: null, source: "pane" });
  assert.equal(measure({ entries, env: { CLAUDE_CODE_AUTO_COMPACT_WINDOW: "150000" } }).trigger, 117000);
  const m = measure({ entries, env: {} });
  assert.equal(m.source, "last-auto-compaction");
  assert.equal(m.pct, 69.4);
  assert.equal(measure({ entries: [user("go"), assistant([say("x")], 293600)], env: {} }).pct, 80);
  assert.equal(measure({ entries: [user("go"), assistant([say("x")], 1000), boundary(5000, "manual")], env: {} }).source, "none");
});

test("the three texts: the person's last request, the work before it, and the last turn", () => {
  const entries = [
    user("Fix the listener."),
    assistant([tool("Bash", { command: "git commit -m fix", description: "Commit the fix" })], 1000), toolResult(),
    assistant([say("Committed the fix.")], 2000),
    user("Stop hook feedback: write the note"),
    user("Now implement the compact gate. Key: JEV_AI_API_KEY=abc123secret"),
    assistant([tool("Edit", { file_path: "/x/compact-gate.mjs" })], 3000), toolResult(),
    assistant([say("Tests pass.")], 4000),
  ];
  const t = texts(entries, "Tests pass, PR opened.");
  assert.match(t.current_request, /^Now implement the compact gate/);
  assert.doesNotMatch(t.current_request, /abc123secret/);
  assert.match(t.previous_work, /Bash: Commit the fix/);
  assert.match(t.previous_work, /Committed the fix\./);
  assert.match(t.recent_turn, /Edit: \/x\/compact-gate\.mjs/);
  assert.match(t.recent_turn, /Tests pass, PR opened\./);
});

test("the line tide types to wake a seat is not the person's request", () => {
  for (const line of ["Tide woke this session, and no person typed this line: miadi-tmux://jgi@gaia:t2-lane wrote to it. The message comes with this prompt.",
    "A message from another agent's session is waiting in this session's inbox. It arrives with this prompt."]) {
    const entries = [user("Draw the plugin."), assistant([say("Drawn.")], 1000), user(line), assistant([say("Read.")], 2000)];
    assert.equal(texts(entries, "").current_request, "Draw the plugin.");
  }
});

const above = [user("Implement the gate."), assistant([say("Done, committed.")], 300000)]; // 81.7% of 367,000

test("below may_at the stop hook ends there, with no engine call", () => {
  const env = envFor();
  let called = 0;
  const out = onStop({ session_id: "s-below", transcript_path: "-" }, { env, seat: companion, readTail: () => [user("x"), assistant([say("y")], 100000)], paneText: "", decide: () => { called++; return {}; } });
  assert.deepEqual(out, {});
  assert.equal(called, 0);
  assert.equal(loadState("s-below", env).last_measure.source, "default-window");
});

test("a seat that is not the companion runs nothing", () => {
  let called = 0;
  const out = onStop({ session_id: "s-other", transcript_path: "-" }, { env: envFor(), seat: () => ({ session: "t8-some-lane" }), readTail: () => above, paneText: "", decide: () => { called++; return {}; } });
  assert.deepEqual(out, {});
  assert.equal(called, 0);
});

test("write_state_then_compact blocks once for the note, then types /compact naming it", () => {
  const env = envFor({ TMUX_PANE: "%900" });
  const typed = [];
  const deps = { env, seat: companion, readTail: () => above, paneText: "", decide: () => ({ outcome: "write_state_then_compact", id: "wtc-1", rule: 5 }), startTyper: (a) => typed.push(a) };
  const out = onStop({ session_id: "s-write", transcript_path: "-", background_tasks: [{ id: "b1", command: "node mia-listen.mjs await" }] }, deps);
  assert.equal(out.decision, "block");
  const note = loadState("s-write", env).pending.note;
  assert.ok(out.reason.includes(note));
  assert.match(out.reason, /restarts each/);
  assert.match(out.reason, /mia-listen\.mjs await/);
  // The seat stops without writing the note: no second block, the ask is dropped.
  assert.deepEqual(onStop({ session_id: "s-write", stop_hook_active: true }, deps), {});
  assert.equal(loadState("s-write", env).pending, undefined);
  assert.equal(typed.length, 0);
  // Asked again, and this time the note is written before the seat stops.
  onStop({ session_id: "s-write", transcript_path: "-" }, deps);
  const p = loadState("s-write", env).pending;
  writeFileSync(p.note, "## Threads\n- the gate: PR open\n");
  assert.deepEqual(onStop({ session_id: "s-write", stop_hook_active: true }, deps), {});
  assert.equal(typed.length, 1);
  assert.ok(typed[0].length < 150, typed[0]);
  assert.ok(typed[0].includes(p.note.split("/").pop()));
  // A Stop after another hook's block does nothing more.
  assert.deepEqual(onStop({ session_id: "s-write", stop_hook_active: true }, deps), {});
  assert.equal(typed.length, 1);
  // After the compaction the note is given back, once.
  const context = onSessionStart({ session_id: "s-write", source: "compact" }, env);
  assert.match(context, /the gate: PR open/);
  assert.match(context, /wtc-1/);
  assert.match(context, /Implement the gate\./);
  assert.equal(onSessionStart({ session_id: "s-write", source: "compact" }, env), null);
});

test("compact_now types at once and gives the facts back after the compaction", () => {
  const env = envFor({ TMUX_PANE: "%901" });
  const typed = [];
  const out = onStop({ session_id: "s-now", transcript_path: "-", cwd: "/srv/ep" }, { env, seat: companion, readTail: () => above, paneText: "", decide: () => ({ outcome: "compact_now", id: "wtc-2" }), startTyper: (a) => typed.push(a) });
  assert.deepEqual(out, {});
  assert.equal(typed.length, 1);
  assert.equal(onSessionStart({ session_id: "s-now", source: "startup" }, env), null);
  const context = onSessionStart({ session_id: "s-now", source: "compact" }, env);
  assert.match(context, /compact_now/);
  assert.match(context, /No note was written/);
});

test("a run with no outcome takes the model's failure branch: nothing is typed", () => {
  const env = envFor({ TMUX_PANE: "%902" });
  const typed = [];
  const out = onStop({ session_id: "s-fail", transcript_path: "-" }, { env, seat: companion, readTail: () => above, paneText: "", decide: () => ({ outcome: null, why: "no key" }), startTyper: (a) => typed.push(a) });
  assert.deepEqual(out, {});
  assert.equal(typed.length, 0);
  assert.equal(loadState("s-fail", env).last_decision.outcome, bars().failure);
});

// A fake pane: what was typed shows in the input box.
function fakePane({ guardCodes = [0], echo = true, compacting = true } = {}) {
  const calls = [];
  let box = "";
  const guard = () => (guardCodes.length > 1 ? guardCodes.shift() : guardCodes[0]);
  const tmux = (args) => {
    calls.push(args);
    if (args[0] === "send-keys" && args[3] === "-l") { assert.equal(args[4], "--"); if (echo) box += args[5]; return ""; }
    if (args[0] === "send-keys" && args[3] === "Enter") { box = ""; return ""; }
    if (args[0] === "capture-pane") return ["─".repeat(30), "❯ " + box, "─".repeat(30), "  ⏵⏵", calls.some((c) => c[3] === "Enter") && compacting ? "Compacting conversation…" : ""].join("\n");
    return "";
  };
  return { guard, tmux, calls, sleep: async () => {} };
}

// ---------- inside a turn ----------

const at = (tokens) => () => [user("Implement the gate."), assistant([tool("Bash", { command: "npm test" })], tokens)]; // of 367,000
const batch = (env, tokens, now, extra = {}) => onToolBatch({ session_id: "s-turn", transcript_path: "-", ...extra }, { env, seat: companion, readTail: at(tokens), paneText: "", now });
const actsOf = (env) => (existsSync(env.MIADI_COMPACT_GATE_ACTS) ? readFileSync(env.MIADI_COMPACT_GATE_ACTS, "utf8").trim().split("\n").map((l) => JSON.parse(l)) : []);

test("a long turn is told once per crossing to write its state and end, and no engine is asked", () => {
  // smcx is a file that says when it was run: the hook must never reach it.
  const env = envFor({ MIADI_MIA_COMPANION_PERSON_NAME: "Ada" });
  env.MIADI_SMCX = join(base, "smcx-never");
  writeFileSync(env.MIADI_SMCX, "#!/bin/sh\ntouch " + join(base, "smcx-was-run") + "\n", { mode: 0o755 });
  const { may_at, mid_turn_at, must_at } = bars();
  assert.ok(may_at < mid_turn_at && mid_turn_at < must_at);
  let now = Date.now();
  const step = (tokens) => batch(env, tokens, (now += BATCH_STEP_MS));
  assert.equal(step(290_000), null, "79%: nothing is said");
  const said = step(294_000);
  assert.match(said, /^Not from Ada, from the compact gate: the context is at 80\.1% /);
  assert.match(said, /write your state at \S+s-turn-\d{10}\.md .*end the turn\.$/);
  assert.equal(said.split("\n").length, 1);
  for (const tokens of [300_000, 330_000, 360_000]) assert.equal(step(tokens), null, "said once above the bar");
  assert.equal(step(60_000), null, "after a compaction the measure is low again");
  assert.ok(step(310_000), "a new crossing is a new ask");
  assert.deepEqual(actsOf(env).map((a) => [a.act, a.pct]), [["asked-in-turn", 80.1], ["asked-in-turn", 84.5]]);
  assert.ok(!existsSync(join(base, "smcx-was-run")));
});

test("inside a turn: another seat, a subagent, and a call too soon after the last measure say nothing", () => {
  const env = envFor(), now = Date.now();
  assert.equal(onToolBatch({ session_id: "s", transcript_path: "-" }, { env, seat: () => ({ session: "t8-other" }), readTail: at(360_000), paneText: "", now }), null);
  assert.equal(batch(env, 360_000, now, { agent_id: "a1" }), null);
  assert.equal(batch(env, 100_000, now), null);
  assert.equal(batch(env, 360_000, now + BATCH_STEP_MS - 1), null, "not measured again yet");
  assert.ok(batch(env, 360_000, now + BATCH_STEP_MS));
});

function askedThenStopped(outcome, { write = true, deps = {} } = {}) {
  const env = envFor({ TMUX_PANE: "%9" }), typed = [];
  assert.ok(batch(env, 310_000, Date.now()));
  const { note } = loadState("s-turn", env).turn_ask;
  if (write) writeFileSync(note, "## Next step\n- run the tests again\n");
  const stop = (extra = {}, more = {}) => onStop({ session_id: "s-turn", transcript_path: "-", ...extra }, { env, seat: companion, readTail: at(312_000), paneText: "", decide: () => ({ outcome, id: "wtc-1", rule: 1 }), startTyper: (a) => typed.push(a), ...more });
  return { env, note, typed, stop, first: stop({}, deps) };
}

test("the note written in the turn is the one the Stop uses: no second note is asked", () => {
  for (const outcome of ["write_state_then_compact", "compact_now"]) {
    const { env, note, typed, first } = askedThenStopped(outcome);
    assert.deepEqual(first, {});
    assert.deepEqual(typed, [compactArgument(note)]);
    assert.match(onSessionStart({ session_id: "s-turn", source: "compact" }, env), /run the tests again/);
    assert.equal(loadState("s-turn", env).turn_ask, undefined);
  }
  const { env, typed, stop, first } = askedThenStopped("write_state_then_compact", { deps: { deferTyper: true } });
  assert.deepEqual([first, typed], [{}, []], "held while the seat posts a keep-posted note");
  stop({ stop_hook_active: true });
  assert.equal(typed.length, 1);
  assert.ok(actsOf(env).some((a) => a.act === "note-written-in-turn"));
});

test("a note the seat did not write in the turn is asked for at the Stop, and a later turn's Stop asks again", () => {
  const none = askedThenStopped("write_state_then_compact", { write: false });
  assert.equal(none.first.decision, "block");
  const { typed, stop, first } = askedThenStopped("not_yet");
  assert.deepEqual([first, typed], [{}, []]);
  assert.equal(stop({}, { decide: () => ({ outcome: "write_state_then_compact", id: "wtc-2" }) }).decision, "block");
});

test("the note comes back after a compaction Claude Code starts on its own, in the turn or after it", () => {
  const { env } = askedThenStopped("not_yet");
  assert.match(onSessionStart({ session_id: "s-turn", source: "compact" }, env), /run the tests again/);
  const inTurn = envFor();
  batch(inTurn, 310_000, Date.now());
  assert.equal(onSessionStart({ session_id: "s-turn", source: "compact" }, inTurn), null, "asked, not written: nothing to give back");
  writeFileSync(loadState("s-turn", inTurn).turn_ask.note, "- halfway\n");
  assert.match(onSessionStart({ session_id: "s-turn", source: "compact" }, inTurn), /asked in the turn[\s\S]*- halfway/);
});

test("the hook's contract inside a turn, on stdin and stdout", () => {
  const dir = mkdtempSync(join(base, "batch-"));
  const transcript = join(dir, "t.jsonl");
  writeFileSync(transcript, at(330_000)().map((e) => JSON.stringify(e)).join("\n") + "\n");
  const env = { ...envFor({ MIADI_COMPACT_GATE: "on" }), TMUX_PANE: "" };
  const run = () => spawnSync(process.execPath, [SCRIPT, "tool-batch"], { input: JSON.stringify({ session_id: "s-cli", transcript_path: transcript, hook_event_name: "PostToolBatch", tool_calls: [] }), encoding: "utf8", env });
  const first = run();
  assert.equal(first.status, 0, first.stderr);
  const out = JSON.parse(first.stdout).hookSpecificOutput;
  assert.equal(out.hookEventName, "PostToolBatch");
  assert.match(out.additionalContext, /^Not from the person, /);
  assert.equal(run().stdout, "", "the next batch hears nothing");
});

test("the typer never types while someone composes", async () => {
  const f = fakePane({ guardCodes: [1] });
  const r = await typeCompact({ pane: "%1", argument: "Keep threads.", ...f });
  assert.equal(r.typed, false);
  // It reads the box first (a staged command of its own is sent); it sends no key.
  assert.equal(f.calls.filter((c) => c[0] === "send-keys").length, 0);
});

test("the typer waits while the seat is busy, types in small chunks, checks the box, presses Enter, reads back", async () => {
  const f = fakePane({ guardCodes: [2, 2, 0] });
  const r = await typeCompact({ pane: "%1", argument: "Keep open threads. Note ~/.local/state/x.md is given back after.", ...f });
  assert.deepEqual({ typed: r.typed, seen: r.seen }, { typed: true, seen: true });
  const chunks = f.calls.filter((c) => c[3] === "-l").map((c) => c[5]);
  assert.ok(chunks.every((c) => c.length <= CHUNK));
  assert.equal(chunks.join(""), "/compact Keep open threads. Note ~/.local/state/x.md is given back after.");
  assert.equal(f.calls.filter((c) => c[3] === "Enter").length, 1);
});

test("the typer does not press Enter when the box holds something else", async () => {
  const f = fakePane({ echo: false });
  const r = await typeCompact({ pane: "%1", argument: "Keep threads.", ...f });
  assert.equal(r.typed, false);
  assert.equal(f.calls.filter((c) => c[3] === "Enter").length, 0);
});

// A pane whose box shows what was typed only after a few reads, as Claude Code did on gaia on 2026-12-10.
function laggingPane({ lag = 3, initialBox = "", busyReads = 0 } = {}) {
  const calls = [];
  let box = initialBox, shown = initialBox, reads = 0, sinceType = Infinity;
  const tmux = (args) => {
    calls.push(args);
    if (args[0] === "send-keys" && args[3] === "-l") { box += args[5]; sinceType = 0; return ""; }
    if (args[0] === "send-keys" && args[3] === "Enter") { box = ""; shown = ""; return ""; }
    if (args[0] === "capture-pane") {
      reads++;
      if (sinceType !== Infinity && ++sinceType > lag) shown = box;
      const busy = reads <= busyReads ? "  ⏵⏵ bypass permissions on · esc to interrupt" : "  ⏵⏵ bypass permissions on";
      return ["─".repeat(30), "❯ " + shown, "─".repeat(30), busy, calls.some((c) => c[3] === "Enter") ? "Compacting conversation…" : ""].join("\n");
    }
    return "";
  };
  return { guard: () => (box ? 1 : 0), tmux, calls, sleep: async () => {} };
}

test("the typer waits for the box to show what it typed before it presses Enter", async () => {
  const f = laggingPane({ lag: 3 });
  const r = await typeCompact({ pane: "%1", argument: "Keep open threads, unanswered takes, running tasks. Note x.md is given back after.", ...f });
  assert.deepEqual({ typed: r.typed, seen: r.seen }, { typed: true, seen: true });
  assert.equal(f.calls.filter((c) => c[3] === "Enter").length, 1);
});

test("a /compact the gate left in the box is sent as it stands, after the seat's turn, not typed again", async () => {
  const f = laggingPane({ initialBox: GATE_COMMAND + " Note 84d6f01c-2612102326.md is given back after.", busyReads: 3 });
  const r = await typeCompact({ pane: "%1", argument: "Keep open threads, unanswered takes, running tasks. Note y.md is given back after.", ...f });
  assert.deepEqual({ typed: r.typed, staged: r.staged, seen: r.seen }, { typed: true, staged: true, seen: true });
  assert.equal(f.calls.filter((c) => c[3] === "-l").length, 0);
  assert.equal(f.calls.filter((c) => c[3] === "Enter").length, 1);
});

// 2026-12-21, episode-587-mia-companion: right after the Stop hooks the screen showed no box while it held a /compact.
const GATE_1 = GATE_COMMAND + " Note 84d6f01c-2612211713.md is given back after.";
const GATE_2 = GATE_COMMAND + " Note 84d6f01c-2612211808.md is given back after.";
function screens(list, { box = "" } = {}) {
  const calls = [];
  let i = 0, sent = false;
  const tmux = (args) => {
    calls.push(args);
    if (args[0] === "send-keys" && args[3] === "-l") { box += args[5]; return ""; }
    if (args[0] === "send-keys" && args[3] === "Enter") { sent = true; box = ""; return ""; }
    const foot = list[Math.min(i++, list.length - 1)];
    if (foot === null) return "\n\n\n";
    return ["─".repeat(30), "❯ " + box, "─".repeat(30), foot, sent ? "Compacting conversation…" : ""].join("\n");
  };
  return { calls, tmux, guard: () => 0, sleep: async () => {}, enters: () => calls.filter((c) => c[3] === "Enter").length, typedKeys: () => calls.filter((c) => c[3] === "-l").length };
}

test("a screen with no input box is waited out, and nothing is typed into it", async () => {
  assert.equal(readBox("\n\n"), null);
  assert.equal(readBox(["─".repeat(30), " Trust this folder?", " ❯ No, exit"].join("\n")), null);
  assert.equal(readBox(PANE()), "");
  const f = screens([null, null, null, "  ⏵⏵ bypass permissions on"]);
  const waits = [];
  const r = await typeCompact({ pane: "%1", argument: "Keep threads.", ...f, onWait: (w) => waits.push(w) });
  assert.deepEqual({ typed: r.typed, seen: r.seen, waits }, { typed: true, seen: true, waits: ["no-box"] });
  const never = screens([null]);
  const n = await typeCompact({ pane: "%1", argument: "Keep threads.", ...never });
  assert.equal(n.typed, false);
  assert.equal(never.typedKeys() + never.enters(), 0);
});

// Claude Code 2.1.353 in panes of 117x8, 117x5 and 40x8, the command typed: what tmux showed.
test("a box whose lower edge is cut by a small pane is never read as empty", () => {
  const rule = "─".repeat(117);
  assert.ok(isStaged(readBox(["", rule, "❯\u00a0" + GATE_1].join("\n"))));
  assert.ok(isStaged(readBox(["", "─".repeat(60), "❯\u00a0" + GATE_1.slice(0, 50), "  " + GATE_1.slice(50), ""].join("\n"))));
  assert.equal(readBox([" ▝▝   ▝▝   /repo", "", "", rule].join("\n")), null);
  assert.equal(readBox(["", "─── ↑ 1 more ───────────────────────", "  unanswered takes, running tasks.", "  Note 84d6f01c-2612211713.md is given"].join("\n")), null);
  assert.equal(readBox(["", rule, "❯\u00a0"].join("\n")), null);
  assert.equal(readBox(["● A rule in a reply:", "─".repeat(40), "  words", rule, "❯\u00a0a person's words"].join("\n")), "a person's words");
});

test("a /compact behind a screen with no box is found once the box shows, and is sent once, not typed again", async () => {
  const f = screens([null, null, "  ⏵⏵ bypass permissions on"], { box: GATE_1 });
  const r = await typeCompact({ pane: "%1", argument: "Keep threads.", ...f });
  assert.deepEqual({ typed: r.typed, staged: r.staged }, { typed: true, staged: true });
  assert.deepEqual([f.typedKeys(), f.enters()], [0, 1]);
});

test("only the gate's own commands count as staged, one or several, wrapped anywhere", () => {
  assert.ok(isStaged(GATE_1));
  assert.ok(isStaged(GATE_1 + GATE_2));
  assert.ok(isStaged(GATE_1.replace("2612211713", "26122 11713")));
  assert.ok(!isStaged(GATE_1 + " and keep the survey thread"));
  assert.ok(!isStaged(GATE_1 + " also this " + GATE_2));
  assert.ok(!isStaged("") && !isStaged(GATE_COMMAND));
});

test("the usage limit holds until the time under the box, whatever the line still says after it", () => {
  const at = (h, m, s = 0) => new Date(2026, 11, 21, h, m, s).getTime();
  const foot = (words) => ["─".repeat(30), "❯ ", "─".repeat(30), "  ⚠ Usage limit reached · limit resets " + words, "    Continuing automatically"].join("\n");
  assert.equal(limitHolds(foot("2:30pm"), at(13, 9)), true);
  assert.equal(limitHolds(foot("2:30pm"), at(14, 30, 10)), true);
  assert.equal(limitHolds(foot("2:30pm"), at(14, 31)), false);
  assert.equal(limitHolds(foot("12:30am"), at(23, 0)), true);
  assert.equal(limitHolds(foot("Dec 26, 8pm"), at(14, 31)), true);
  assert.equal(limitHolds(foot("Dec 20, 8pm"), at(14, 31)), false);
  assert.equal(limitHolds(PANE("", "● Usage limit reached · limit resets 2:30pm"), at(13, 9)), false);
});

test("the typer waits for the reset, then sends what it left in the box", async () => {
  let clock = new Date(2026, 11, 21, 14, 0).getTime();
  const f = screens(["  ⚠ Usage limit reached · limit resets 2:30pm · clau.de/wrap-up"], { box: GATE_1 + GATE_2 });
  const r = await typeCompact({ pane: "%1", argument: "Keep threads.", ...f, now: () => clock, sleep: async (ms) => { clock += ms; } });
  assert.deepEqual({ typed: r.typed, staged: r.staged }, { typed: true, staged: true });
  assert.ok(r.waited_ms >= 30 * 60_000 && r.waited_ms < 32 * 60_000, String(r.waited_ms));
  assert.deepEqual([f.typedKeys(), f.enters()], [0, 1]);
});

test("one typer per seat, and a dead one's place is taken", () => {
  const env = envFor();
  const release = takeTyper("s-lock", env, 111, () => true);
  assert.equal(typeof release, "function");
  assert.equal(takeTyper("s-lock", env, 222, () => true), null);
  assert.equal(typeof takeTyper("s-lock", env, 333, () => false), "function");
});

test("a person's text in the box is never sent", async () => {
  const f = laggingPane({ initialBox: "/compact keep only the survey thread" });
  const r = await typeCompact({ pane: "%1", argument: "Keep threads.", ...f });
  assert.equal(r.typed, false);
  assert.equal(f.calls.filter((c) => c[3] === "Enter").length, 0);
});

test("the argument stays short and names the note", () => {
  const a = compactArgument(process.env.HOME + "/.local/state/miadi-mia-companion/compact-gate/84d6f01c-2612101530.md");
  assert.ok(a.length <= 140, a.length + " " + a);
  assert.match(a, /84d6f01c-2612101530\.md/);
  assert.equal(inputRegion(["─".repeat(20), "❯ /compact Keep", "  threads.", "─".repeat(20)].join("\n")), "/compact Keep threads.");
});

const smcx = spawnSync("sh", ["-c", "command -v smcx"], { encoding: "utf8" }).stdout.trim();

test("smcx: context_used_pct is a number for the tables and is never sent to the engine", { skip: !smcx && "smcx is not on PATH" }, () => {
  const dir = mkdtempSync(join(base, "smcx-"));
  for (const k of ["a", "b", "c"]) writeFileSync(join(dir, k), "text " + k);
  const values = ["current_request=@" + join(dir, "a"), "previous_work=@" + join(dir, "b"), "recent_turn=@" + join(dir, "c")];
  const dry = JSON.parse(spawnSync(smcx, ["--doc", MODEL_DOC, "decide", "--dry", "--json", ...values, "context_used_pct=87"], { encoding: "utf8" }).stdout);
  const sent = JSON.stringify(dry.requests);
  assert.ok(!sent.includes("context_used_pct") && !sent.includes("87"));
  const yes = { yes: 0.9 }, no = { yes: 0.1 };
  writeFileSync(join(dir, "answers.json"), JSON.stringify({ answers: { switched_gears: no, at_boundary: yes, mid_operation: no, state_on_disk: no } }));
  const outcome = (pct) => {
    const r = spawnSync(smcx, ["--doc", MODEL_DOC, "decide", "--json", "--by", "test", "--ledger", join(dir, "ledger.jsonl"), "--answers", join(dir, "answers.json"), ...values, "context_used_pct=" + pct], { encoding: "utf8" });
    return JSON.parse(r.stdout).run.results.find((x) => x.decision === "compact").outcome;
  };
  assert.equal(outcome(9), "not_yet");
  assert.equal(outcome(80), "write_state_then_compact");
});

test("the hooks' contract on stdin and stdout, through smcx with an answers file", { skip: !smcx && "smcx is not on PATH" }, () => {
  const dir = mkdtempSync(join(base, "cli-"));
  const transcript = join(dir, "t.jsonl");
  writeFileSync(transcript, above.map((e) => JSON.stringify(e)).join("\n") + "\n");
  writeFileSync(join(dir, "answers.json"), JSON.stringify({ answers: { switched_gears: { yes: 0.1 }, at_boundary: { yes: 0.9 }, mid_operation: { yes: 0.1 }, state_on_disk: { yes: 0.1 } } }));
  const env = { ...envFor({ MIADI_COMPACT_GATE: "on", MIADI_COMPACT_GATE_ANSWERS: join(dir, "answers.json"), MIADI_COMPACT_GATE_LEDGER: join(dir, "ledger.jsonl") }), TMUX_PANE: "" };
  const stop = spawnSync(process.execPath, [SCRIPT, "stop"], { input: JSON.stringify({ session_id: "s-cli", transcript_path: transcript, stop_hook_active: false, last_assistant_message: "Done, committed." }), encoding: "utf8", env });
  assert.equal(stop.status, 0, stop.stderr);
  const out = JSON.parse(stop.stdout);
  assert.equal(out.decision, "block");
  const ledger = readFileSync(join(dir, "ledger.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
  assert.equal(ledger.length, 1);
  const note = out.reason.match(/note at (\S+\.md)/)[1];
  writeFileSync(note, "## Threads\n- cli: written\n");
  const start = spawnSync(process.execPath, [SCRIPT, "session-start"], { input: JSON.stringify({ session_id: "s-cli", source: "compact" }), encoding: "utf8", env });
  const ctx = JSON.parse(start.stdout).hookSpecificOutput;
  assert.equal(ctx.hookEventName, "SessionStart");
  assert.match(ctx.additionalContext, /cli: written/);
  assert.match(ctx.additionalContext, new RegExp(ledger[0].id));
  assert.ok(existsSync(env.MIADI_COMPACT_GATE_ACTS));
});
