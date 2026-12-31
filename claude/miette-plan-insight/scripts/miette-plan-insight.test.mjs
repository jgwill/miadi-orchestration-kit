import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { actWake, answerWake, carrierOf, episodeOf, isDisabled, isSeatName, isSessionId, jsonLines, listenDeadline, openRequests, pageOf, parseHookInput, planStamp, pressesForThePerson, primerText, readingLines, recommendationLine, seatNameOf, shortKey } from "./lib.mjs";

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), "miette-plan-insight.mjs");
const SID = "4a740ef7-7613-4c69-a608-77456b8bf57f";

test("a plan presented by a session is read from the hook input, inline or by file", () => {
  const inline = parseHookInput(JSON.stringify({ session_id: SID, tool_name: "ExitPlanMode", cwd: "/w", tool_input: { plan: "# Plan\n1. do" } }));
  assert.deepEqual(inline, { sessionId: SID, cwd: "/w", transcriptPath: undefined, plan: "# Plan\n1. do", planFile: undefined });
  assert.equal(parseHookInput({ session_id: SID, tool_name: "ExitPlanMode", tool_input: { planFilePath: "/p.md" } }).planFile, "/p.md");
  assert.equal(parseHookInput({ session_id: SID, tool_name: "Write", tool_input: { plan: "x" } }), null, "only ExitPlanMode");
  assert.equal(parseHookInput({ session_id: "../x", tool_name: "ExitPlanMode", tool_input: { plan: "x" } }), null, "an unsafe id");
  assert.equal(parseHookInput({ session_id: SID, tool_name: "ExitPlanMode", tool_input: {} }), null, "no plan");
  assert.equal(parseHookInput("{torn"), null);
});

test("the seat is named after the planning tmux session, and a seat never opens a seat", () => {
  assert.equal(seatNameOf("ep553-work", SID), "ep553-work-miette-insight");
  assert.equal(seatNameOf("a.b:c", SID), "a-b-c-miette-insight", "tmux refuses . and : in a target");
  assert.equal(seatNameOf(undefined, SID), "plan-4a740ef7-miette-insight");
  assert.equal(isSeatName("ep553-work-miette-insight"), true);
  assert.equal(isSeatName("ep553-work"), false);
  assert.equal(seatNameOf("ep553-work", SID, 2), "ep553-work-2-miette-insight", "a second key from one tmux session gets a number");
  assert.equal(shortKey("mission-miadiRun-2610251115-ep560-261020-fork-02-creative-space-ep560-pt1.v3"), "mission-2610251115-v3");
  assert.equal(seatNameOf(undefined, "mission-miadiRun-2610251115-x-y.v1"), "plan-mission-2610251115-v1-miette-insight");
  assert.equal(isSessionId(SID), true);
  assert.equal(isSessionId("mission-miadiRun-2610251115-x-y.v1"), false);
});

test("the recommendation line is what a one-line summary of an insight carries", () => {
  assert.equal(recommendationLine("# Insight\n\nThe plan makes a seat.\n\n**Recommendation: revise.** Name the episode."), "Recommendation: revise. Name the episode.");
  assert.equal(recommendationLine("I would accept this plan as it is."), "I would accept this plan as it is.");
  assert.equal(recommendationLine("x".repeat(300)).length, 200);
  assert.equal(recommendationLine("I would revise the README so it says the truth.\n\nRecommendation: accept."), "Recommendation: accept.", "the recommendation line wins over an earlier mention of revise");
  assert.equal(
    recommendationLine("## What it makes\n\nA check.\n\n## Recommendation\n\n**Revise.** No yes was found on the issue."),
    "Recommendation: Revise. No yes was found on the issue.",
    "a bare heading takes the verdict from the line under it (the first mission insight, 2026-10-25)"
  );
});

test("tmux unless herdr is named; the plugin turns off for one session with MIADI_MIETTE_PLAN_INSIGHT=0", () => {
  assert.equal(carrierOf({}), "tmux");
  assert.equal(carrierOf({ MIADI_PLAN_INSIGHT_CARRIER: "HERDR" }), "herdr");
  assert.equal(carrierOf({ MIADI_PLAN_INSIGHT_CARRIER: "zellij" }), "tmux");
  assert.equal(isDisabled({ MIADI_MIETTE_PLAN_INSIGHT: "0" }), true);
  assert.equal(isDisabled({}), false);
});

test("the episode comes from the binding line, then the inventory record, then none", () => {
  assert.deepEqual(episodeOf({ episode: { id: "ep-a", source: "cwd" }, inventory: { episode: { folder: "ep-b" } } }), { folder: "ep-a", source: "binding line (cwd)" });
  assert.deepEqual(episodeOf({ inventory: { episode: { folder: "ep-b" } } }), { folder: "ep-b", source: "inventory record" });
  assert.deepEqual(episodeOf(null), { folder: undefined, source: "none" });
});

test("the primer names the plan, the prompts, the episode, and asks for the episode when none is known", () => {
  const known = primerText({ seat: "s-miette-insight", sessionId: SID, planningTmux: "s", planPath: "/st/plan.md", userInputs: "/sd/u.jsonl", episode: { folder: "ep-a", source: "inventory record" }, stateDir: "/st" });
  assert.match(known, /plan, as presented: \/st\/plan\.md/);
  assert.match(known, /turn by turn: \/sd\/u\.jsonl/);
  assert.match(known, /Its episode: ep-a \(from its inventory record\)/);
  assert.match(known, /Never type into that pane/);
  const byHand = primerText({ seat: "x-miette-insight", sessionId: "mission-m.v1", planPath: "/st/p.md", episode: { source: "none" }, mission: "m.v1", source: "asked by hand: /b.md", stateDir: "/st" });
  assert.match(byHand, /asked for by hand/);
  assert.match(byHand, /belongs to the mission m\.v1/);
  assert.match(byHand, /Ask William in your first turn which episode/);
  assert.equal(/undefined/.test(byHand), false);
});

test("plan versions sort by when they were kept, to the millisecond", () => {
  const a = planStamp(new Date(2026, 9, 25, 11, 0, 0, 5));
  const b = planStamp(new Date(2026, 9, 25, 11, 0, 0, 40));
  assert.equal(a.length, 15);
  assert.ok(a < b);
});

// ---------- the CLI, against a temporary host ----------

function host() {
  const dir = mkdtempSync(join(tmpdir(), "miette-plan-insight-"));
  const bin = join(dir, "bin");
  spawnSync("mkdir", ["-p", bin, join(dir, "sessiondata")]);
  // A stand-in mct that records what it was asked to open, and an interpreter that knows the episode.
  writeFileSync(join(bin, "mct"), `#!/bin/bash\nprintf '%s\\n' "$@" > "${dir}/mct.args"\ncp "\${@: -2:1}" "${dir}/primer.seen" 2>/dev/null\nexit 0\n`, { mode: 0o755 });
  // A stand-in miadi-run: `prompt` prints a pinned version, `observe` records its arguments.
  writeFileSync(join(bin, "miadi-run"), `#!/bin/bash\nif [ "$1" = prompt ]; then echo "# Pinned prompt of $2"; echo "do the work"; exit 0; fi\nprintf '%s\\n' "$@" > "${dir}/observe.args"\nexit 0\n`, { mode: 0o755 });
  spawnSync("mkdir", ["-p", join(dir, "chronicle", "2026-10-20-episode-560-the-desk")]);
  writeFileSync(join(bin, "interp"), `#!/bin/bash\necho '[{"session_id":"${SID}","episode":{"id":"2026-10-12-episode-553-x","source":"cwd"}}]'\n`, { mode: 0o755 });
  const env = {
    PATH: process.env.PATH,
    HOME: dir,
    MIADI_MIETTE_STATE_DIR: join(dir, "state"),
    CLAUDE_SESSIONDATA_ROOT: join(dir, "sessiondata"),
    MIADI_MCT_BIN: join(bin, "mct"),
    MIADI_HOOKS_INTERPRET_BIN: join(bin, "interp"),
    MIADI_PLAN_INSIGHT_REGISTER_BIN: join(bin, "absent"),
    MIADI_RUN_BIN: join(bin, "miadi-run"),
    MIADI_CHRONICLE_ROOT: join(dir, "chronicle")
  };
  return { dir, env, stateOf: (key) => join(dir, "state", key) };
}

const cli = (args, env, input) => spawnSync(process.execPath, [SCRIPT, ...args], { env, input, encoding: "utf8", timeout: 30_000 });

async function until(check, ms = 15_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (check()) return true;
    await new Promise((r) => setTimeout(r, 100));
  }
  return false;
}

test("the hook keeps the plan, answers at once, and the seat opens with mct new on T3 with the primer", async () => {
  const { dir, env, stateOf } = host();
  try {
    const r = cli(["hook"], env, JSON.stringify({ session_id: SID, tool_name: "ExitPlanMode", cwd: dir, tool_input: { plan: "# Plan\nship it" } }));
    assert.equal(r.status, 0, r.stderr);
    assert.match(JSON.parse(r.stdout).systemMessage, /plan-4a740ef7-miette-insight/);
    const plans = readdirSync(stateOf(SID)).filter((n) => n.startsWith("plan-"));
    assert.equal(plans.length, 1);
    assert.ok(await until(() => existsSync(join(dir, "mct.args"))), `the background opener ran mct: ${existsSync(join(stateOf(SID), "open.log")) ? readFileSync(join(stateOf(SID), "open.log"), "utf8") : "no log"}`);
    const args = readFileSync(join(dir, "mct.args"), "utf8").trim().split("\n");
    assert.deepEqual(args.slice(0, 3), ["new", "T3", "plan-4a740ef7-miette-insight"]);
    assert.ok(args.includes("--remote") && args.includes("-d") && args.includes("--prompt-file"));
    assert.ok(await until(() => JSON.parse(readFileSync(join(stateOf(SID), "seat.json"), "utf8")).opened_at));
    const seat = JSON.parse(readFileSync(join(stateOf(SID), "seat.json"), "utf8"));
    assert.equal(seat.episode, "2026-10-12-episode-553-x");
    assert.equal(seat.carrier, "tmux");
    assert.match(readFileSync(seat.primer, "utf8"), /Its episode: 2026-10-12-episode-553-x/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the same plan presented again is the same version, and a changed plan is a new one", () => {
  const { dir, env, stateOf } = host();
  const present = (plan) => cli(["hook"], env, JSON.stringify({ session_id: SID, tool_name: "ExitPlanMode", cwd: dir, tool_input: { plan } }));
  const versions = () => readdirSync(stateOf(SID)).filter((n) => n.startsWith("plan-")).length;
  try {
    assert.equal(present("# Plan\nship it").status, 0);
    assert.equal(versions(), 1);
    assert.equal(present("# Plan\nship it").status, 0);
    assert.equal(versions(), 1, "a plan a restore presents again wakes nobody");
    assert.equal(present("# Plan\nship it, revised").status, 0);
    assert.equal(versions(), 2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a hook turned off, or given no plan, writes nothing", () => {
  const { dir, env } = host();
  try {
    const off = cli(["hook"], { ...env, MIADI_MIETTE_PLAN_INSIGHT: "0" }, JSON.stringify({ session_id: SID, tool_name: "ExitPlanMode", tool_input: { plan: "x" } }));
    assert.equal(off.status, 0);
    assert.equal(off.stdout, "");
    const empty = cli(["hook"], env, "{not json");
    assert.equal(empty.status, 0);
    assert.equal(existsSync(join(dir, "state")), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a plan asked for by hand files under its mission and the episode given", async () => {
  const { dir, env, stateOf } = host();
  try {
    const brief = join(dir, "brief.md");
    writeFileSync(brief, "# Mission brief\nread the room\n");
    const r = cli(["ask", "--plan", brief, "--for", "ep560-desk", "--mission", "miadiRun-2610251100-x-y.v1", "--episode", "2026-10-20-episode-560-z"], env);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /ep560-desk-miette-insight/);
    const key = "mission-miadiRun-2610251100-x-y.v1";
    assert.ok(await until(() => existsSync(join(stateOf(key), "seat.json")) && JSON.parse(readFileSync(join(stateOf(key), "seat.json"), "utf8")).opened_at));
    const seat = JSON.parse(readFileSync(join(stateOf(key), "seat.json"), "utf8"));
    assert.equal(seat.mission, "miadiRun-2610251100-x-y.v1");
    assert.equal(seat.episode, "2026-10-20-episode-560-z");
    assert.equal(seat.episode_source, "asker");
    const primer = readFileSync(seat.primer, "utf8");
    assert.match(primer, /asked for by hand from tmux ep560-desk/);
    assert.match(primer, /mission miadiRun-2610251100-x-y\.v1/);
    assert.equal(cli(["ask", "--plan", join(dir, "missing.md")], env).status, 2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("open --dry-run prints the plan of opening and opens nothing", () => {
  const { dir, env } = host();
  try {
    cli(["hook"], { ...env, MIADI_MCT_BIN: "/nonexistent" }, JSON.stringify({ session_id: SID, tool_name: "ExitPlanMode", cwd: dir, tool_input: { plan: "p" } }));
    const r = cli(["open", "--session", SID, "--dry-run"], env);
    assert.equal(r.status, 0, r.stderr);
    const plan = JSON.parse(r.stdout);
    assert.equal(plan.seat, "plan-4a740ef7-miette-insight");
    assert.equal(plan.team, "T3");
    assert.equal(plan.carrier, "tmux");
    assert.equal(plan.episode.folder, "2026-10-12-episode-553-x");
    assert.equal(cli(["open"], env).status, 2);
    assert.equal(cli(["open", "--session", "nobody"], env).status, 3);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the listener wakes on a later plan version, and refuses to run twice", () => {
  const { dir, env, stateOf } = host();
  try {
    const hookEnv = { ...env, MIADI_MCT_BIN: "/nonexistent" };
    cli(["hook"], hookEnv, JSON.stringify({ session_id: SID, tool_name: "ExitPlanMode", cwd: dir, tool_input: { plan: "v1" } }));
    const first = readdirSync(stateOf(SID)).find((n) => n.startsWith("plan-"));
    const seatFile = join(stateOf(SID), "seat.json");
    writeFileSync(seatFile, JSON.stringify({ ...JSON.parse(readFileSync(seatFile, "utf8")), heard_plan: join(stateOf(SID), first) }));
    cli(["hook"], hookEnv, JSON.stringify({ session_id: SID, tool_name: "ExitPlanMode", cwd: dir, tool_input: { plan: "v2" } }));
    const woke = cli(["listen", "--session", SID, "--interval", "1"], env);
    assert.equal(woke.status, 0, woke.stderr);
    assert.match(woke.stdout, /MIETTE WAKE/);
    assert.match(woke.stdout, new RegExp(`previous: .*${first}`));
    writeFileSync(join(stateOf(SID), "listener.pid"), JSON.stringify({ pid: process.pid, since: "now" }));
    assert.equal(cli(["listen", "--session", SID], env).status, 5);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// 2026-10-27: a 6-hour default woke the Episode 560 seat nine times with nothing new, and each
// wake read its whole context again from an expired cache. Without --timeout it keeps waiting.
test("the listener has no deadline unless --timeout is given", () => {
  assert.equal(listenDeadline(undefined, 0), Infinity);
  assert.equal(listenDeadline("0", 0), Infinity);
  assert.equal(listenDeadline("30", 0), 60_000);
  assert.equal(listenDeadline("604800", 0), 604_800_000);
});

test("file puts the insight beside the plan, where plan-insight looks, and records it", () => {
  const { dir, env, stateOf } = host();
  try {
    cli(["hook"], { ...env, MIADI_MCT_BIN: "/nonexistent" }, JSON.stringify({ session_id: SID, tool_name: "ExitPlanMode", cwd: dir, tool_input: { plan: "p" } }));
    const insight = join(dir, "insight.md");
    writeFileSync(insight, "Recommendation: accept.\n");
    const r = cli(["file", insight, "--session", SID], env);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /not carried to the wheel/);
    const plans = join(dir, "sessiondata", SID, "plans");
    assert.equal(readFileSync(join(plans, "miette_perspective.md"), "utf8"), "Recommendation: accept.\n");
    assert.ok(existsSync(join(plans, ".miette_perspective.done")));
    assert.equal(JSON.parse(readFileSync(join(stateOf(SID), "seat.json"), "utf8")).insights.length, 1);
    const s = cli(["status", "--session", SID], env);
    assert.match(s.stdout, /insights filed 1/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a mission asked for without a file is read from its pinned prompt, its episode number becomes the folder, and the name of a seat that no longer runs is free for the next mission", async () => {
  const { dir, env, stateOf } = host();
  try {
    const first = cli(["ask", "--mission", "miadiRun-2610251100-desk-a.v1", "--for", "desk", "--episode", "560"], env);
    assert.equal(first.status, 0, first.stderr);
    assert.match(first.stdout, /desk-miette-insight/);
    const key1 = "mission-miadiRun-2610251100-desk-a.v1";
    assert.ok(await until(() => existsSync(join(stateOf(key1), "seat.json")) && JSON.parse(readFileSync(join(stateOf(key1), "seat.json"), "utf8")).opened_at));
    const seat1 = JSON.parse(readFileSync(join(stateOf(key1), "seat.json"), "utf8"));
    assert.equal(seat1.episode, "2026-10-20-episode-560-the-desk");
    const plan = readdirSync(stateOf(key1)).find((n) => n.startsWith("plan-"));
    assert.match(readFileSync(join(stateOf(key1), plan), "utf8"), /Pinned prompt of miadiRun-2610251100-desk-a\.v1/);

    // The first seat does not run here (mct is a stand-in), so its name is free again. A running
    // seat would make this one desk-2-miette-insight (seatNameOf's numbering, tested above).
    const second = cli(["ask", "--mission", "miadiRun-2610251100-desk-b.v1", "--for", "desk"], env);
    assert.equal(second.status, 0, second.stderr);
    assert.match(second.stdout, /seat named desk-miette-insight/);
    assert.equal(JSON.parse(readFileSync(join(dir, "state", "seats", "desk-miette-insight.json"), "utf8")).planning_session, "mission-miadiRun-2610251100-desk-b.v1");
    assert.equal(cli(["ask", "--mission", "x.v1"], { ...env, MIADI_RUN_BIN: join(dir, "absent") }).status, 2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("filing an insight on a mission records it on the mission and keeps the capture root for real sessions", async () => {
  const { dir, env, stateOf } = host();
  try {
    cli(["ask", "--mission", "miadiRun-2610251100-desk-a.v1", "--for", "desk"], { ...env, MIADI_MCT_BIN: "/nonexistent" });
    const key = "mission-miadiRun-2610251100-desk-a.v1";
    const insight = join(dir, "insight.md");
    writeFileSync(insight, "# Insight\n\nRecommendation: accept. It does what was asked.\n");
    const r = cli(["file", insight, "--session", key], env);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /observed on miadiRun-2610251100-desk-a\.v1 as research/);
    const args = readFileSync(join(dir, "observe.args"), "utf8").trim().split("\n");
    assert.deepEqual(args.slice(0, 4), ["observe", "miadiRun-2610251100-desk-a.v1", "--kind", "research"]);
    assert.equal(args[5], "Miette: Recommendation: accept. It does what was asked.");
    assert.ok(existsSync(join(stateOf(key), key, "plans", "miette_perspective.md")), "the register folder carries the key, so missions never share a wheel record");
    assert.equal(existsSync(join(dir, "sessiondata", key)), false, "no folder for a mission in the capture root");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a seat never opens a seat: the hook and an unnamed ask both stand down inside one", () => {
  const { dir, env } = host();
  try {
    const seatEnv = { ...env, MIADI_MIETTE_SEAT: "x-miette-insight" };
    const hooked = cli(["hook"], seatEnv, JSON.stringify({ session_id: SID, tool_name: "ExitPlanMode", tool_input: { plan: "p" } }));
    assert.equal(hooked.status, 0);
    assert.equal(hooked.stdout, "");
    const brief = join(dir, "b.md");
    writeFileSync(brief, "b\n");
    assert.equal(cli(["ask", "--plan", brief], seatEnv).status, 2);
    assert.equal(existsSync(join(dir, "state")), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the plan the primer names is the one heard, and a later answered plan becomes a newer snapshot for the wheel", async () => {
  const { dir, env, stateOf } = host();
  try {
    cli(["hook"], env, JSON.stringify({ session_id: SID, tool_name: "ExitPlanMode", cwd: dir, tool_input: { plan: "v1" } }));
    assert.ok(await until(() => existsSync(join(stateOf(SID), "seat.json")) && JSON.parse(readFileSync(join(stateOf(SID), "seat.json"), "utf8")).opened_at));
    const seatFile = join(stateOf(SID), "seat.json");
    const v1 = JSON.parse(readFileSync(seatFile, "utf8")).heard_plan;
    assert.equal(readFileSync(v1, "utf8"), "v1\n");
    const insight = join(dir, "i.md");
    writeFileSync(insight, "Recommendation: accept.\n");
    cli(["file", insight, "--session", SID], env);
    // v2 arrives and is heard; its insight is filed against it, not against v1.
    cli(["hook"], { ...env, MIADI_MCT_BIN: "/nonexistent" }, JSON.stringify({ session_id: SID, tool_name: "ExitPlanMode", cwd: dir, tool_input: { plan: "v2" } }));
    const v2 = readdirSync(stateOf(SID)).filter((n) => n.startsWith("plan-")).sort().at(-1);
    writeFileSync(seatFile, JSON.stringify({ ...JSON.parse(readFileSync(seatFile, "utf8")), heard_plan: join(stateOf(SID), v2) }));
    await new Promise((r) => setTimeout(r, 1100));
    writeFileSync(insight, "Recommendation: revise.\n");
    cli(["file", insight, "--session", SID], env);
    const plans = join(dir, "sessiondata", SID, "plans");
    const snapshots = readdirSync(plans).filter((n) => n.startsWith(`session_${SID}_`)).sort();
    assert.equal(snapshots.length, 2);
    assert.equal(readFileSync(join(plans, snapshots.at(-1)), "utf8"), "v2\n");
    const seat = JSON.parse(readFileSync(seatFile, "utf8"));
    assert.equal(seat.insights.length, 2);
    assert.equal(seat.insights[1].summary, "Recommendation: revise.");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a seat that starts is told which plan it serves and that its listener is not running", () => {
  const { dir, env } = host();
  try {
    cli(["hook"], { ...env, MIADI_MCT_BIN: "/nonexistent" }, JSON.stringify({ session_id: SID, tool_name: "ExitPlanMode", cwd: dir, tool_input: { plan: "p" } }));
    const r = cli(["session-start"], { ...env, MIADI_MIETTE_SEAT: "plan-4a740ef7-miette-insight" });
    assert.equal(r.status, 0, r.stderr);
    const context = JSON.parse(r.stdout).hookSpecificOutput.additionalContext;
    assert.match(context, /Miette plan insight seat plan-4a740ef7-miette-insight/);
    assert.match(context, /not running: arm \/miette-listen/);
    assert.equal(cli(["session-start"], env).stdout, "", "silent outside a seat");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---------- the plan's page: an answer, a request, what was read (jgwill/miadi-orchestration-kit#417) ----------

const ANSWER = { v: 1, at: "2026-12-31T10:00:00.000Z", by: { name: "Ada" }, act: "change", changes: [{ code: "V1", choice: "take", note: "" }, { code: "V2", choice: "leave", note: "not\nnow" }, { code: "V3", choice: null, note: "" }], words: "Keep it short.", text: "…" };
const REQUEST = { v: 1, id: "r-1", at: "2026-12-31T10:01:00.000Z", by: null, act: "offered", code: "M1", text: "M1. Ask what C1 costs." };

/** A seat that read one plan, with its files, and nothing opened. */
function seated() {
  const h = host();
  cli(["hook"], { ...h.env, MIADI_MCT_BIN: "/nonexistent" }, JSON.stringify({ session_id: SID, tool_name: "ExitPlanMode", cwd: h.dir, tool_input: { plan: "v1" } }));
  const plans = join(h.dir, "sessiondata", SID, "plans");
  mkdirSync(plans, { recursive: true });
  const seat = () => JSON.parse(readFileSync(join(h.stateOf(SID), "seat.json"), "utf8"));
  return { ...h, plans, seat, listen: () => cli(["listen", "--session", SID, "--interval", "1", "--timeout", "60"], h.env) };
}

test("an answer wakes her with what was asked for, left out and undecided", () => {
  const said = answerWake(ANSWER, "work");
  assert.match(said, /Ada answered the plan of work/);
  assert.match(said, /asked for: V1\n/);
  assert.match(said, /left out: V2 \("not now"\)/);
  assert.match(said, /undecided: V3/);
  assert.match(said, /their words: Keep it short\./);
});

test("the listener hears an answer once, and an approval wakes nobody", () => {
  const h = seated();
  try {
    writeFileSync(join(h.plans, "miette_answers.jsonl"), `${JSON.stringify({ ...ANSWER, act: "approve_each", at: "2026-12-31T09:00:00.000Z" })}\n${JSON.stringify(ANSWER)}\n{"v":1,"at":"2026-12-31T1`);
    const woke = h.listen();
    assert.equal(woke.status, 0, woke.stderr);
    assert.equal(woke.stdout.match(/MIETTE WAKE/g).length, 1);
    assert.match(woke.stdout, /re-arm with \/miette-listen/);
    assert.equal(h.seat().heard_answer, ANSWER.at);
    appendFileSync(join(h.plans, "miette_answers.jsonl"), `\n${JSON.stringify({ ...ANSWER, act: "approve_all", at: "2026-12-31T11:00:00.000Z" })}\n`);
    writeFileSync(join(h.plans, "miette_acts.jsonl"), `${JSON.stringify(REQUEST)}\n`);
    const next = h.listen();
    assert.doesNotMatch(next.stdout, /answered the plan/, "the approval is noted, not told");
    assert.equal(h.seat().heard_answer, "2026-12-31T11:00:00.000Z");
  } finally {
    rmSync(h.dir, { recursive: true, force: true });
  }
});

test("a request wakes her once, is taken at once, and her report closes it", () => {
  const h = seated();
  try {
    const acts = join(h.plans, "miette_acts.jsonl");
    writeFileSync(acts, `${JSON.stringify(REQUEST)}\n`);
    const woke = h.listen();
    assert.match(woke.stdout, /The person asks you to do M1, which your reading offers/);
    assert.match(woke.stdout, /acted r-1 --state done\|not_done/);
    assert.deepEqual(jsonLines(readFileSync(acts, "utf8")).map((l) => l.state ?? l.act), ["offered", "taken"]);
    assert.deepEqual(openRequests(readFileSync(acts, "utf8")), []);
    assert.equal(cli(["acted", "r-1", "--state", "done", "--session", SID], h.env).status, 2, "a report says what came of it");
    assert.equal(cli(["acted", "r-9", "--state", "done", "--report", "x", "--session", SID], h.env).status, 2);
    assert.equal(cli(["acted", "r-1", "--state", "done", "--report", "It costs\n a day.", "--session", SID], h.env).status, 0);
    assert.equal(jsonLines(readFileSync(acts, "utf8")).at(-1).report, "It costs a day.");
  } finally {
    rmSync(h.dir, { recursive: true, force: true });
  }
});

test("carrying an answer says whose it is and gives the text as it is", () => {
  assert.match(actWake({ ...REQUEST, act: "carry", code: null, by: { name: "Ada" }, text: "Please apply V1. Name the file." }, "work", "node s"), /Ada asks you to take their answer to work\n[^]*to send as it is: Please apply V1\. Name the file\./);
});

test("file says what was read in the reading, and what to correct", () => {
  assert.deepEqual(readingLines({ recommendation: "revise", changes: [{ code: "V1" }, { code: "V2" }], acts: [{ code: "M1" }] }), ["read: revise, 2 changes (V1, V2), 1 act (M1)"]);
  assert.match(readingLines({ recommendation: "revise", changes: [], acts: [] })[1], /### V1\. <title>/);
  assert.match(readingLines({ recommendation: null, changes: [], acts: [] })[1], /\*\*Recommendation: accept\.\*\*/);
  assert.deepEqual(readingLines(undefined), []);
});

test("file keeps the reading the register command gives, and drops the copy of an earlier one when it gives none", () => {
  const h = seated();
  try {
    const register = join(h.dir, "register");
    writeFileSync(register, `#!/bin/bash\necho '{"id":"plan-perspective:x","reading":{"recommendation":"accept","changes":[],"acts":[]}}'\n`, { mode: 0o755 });
    const insight = join(h.dir, "insight.md");
    writeFileSync(insight, "**Recommendation: accept.** It does what was asked.\n");
    const beside = join(h.plans, "miette_reading.json");
    const r = cli(["file", insight, "--session", SID], { ...h.env, MIADI_PLAN_INSIGHT_REGISTER_BIN: register, MIADI_PUBLIC_URL: "https://app.example/" });
    assert.match(r.stdout, /read: accept\n/);
    assert.match(r.stdout, new RegExp(`its page: https://app\\.example/plans/${SID}`));
    assert.equal(JSON.parse(readFileSync(beside, "utf8")).recommendation, "accept");
    assert.ok(existsSync(h.seat().insights[0].file.replace(/\.md$/, ".json")));
    assert.equal(h.seat().plans_dir, h.plans);
    writeFileSync(register, "#!/bin/bash\necho '{\"id\":\"plan-perspective:x\"}'\n", { mode: 0o755 });
    assert.equal(cli(["file", insight, "--session", SID], { ...h.env, MIADI_PLAN_INSIGHT_REGISTER_BIN: register }).status, 0);
    assert.equal(existsSync(beside), false);
  } finally {
    rmSync(h.dir, { recursive: true, force: true });
  }
});

test("the page is named only where the app's address is known", () => {
  assert.equal(pageOf("a b", {}), undefined);
  assert.equal(pageOf("mission-x.v1", { MIADI_PUBLIC_URL: "https://app.example" }), "https://app.example/plans/mission-x.v1");
});

test("nothing is typed into the planning session from her seat", () => {
  const at = { tmux: "work", panes: ["%12"] };
  for (const command of ["tmux send-keys -t work Enter", "tmux send-keys -t '=work:' -l 'go'", "tmux send -t %12 1", "tmux paste-buffer -t work:0.0", "curl -X POST $U/api/tide/steer -d '{\"pane\":\"%12\"}'", "curl -X POST $U/api/plans/abc/answer -d @a"]) assert.equal(pressesForThePerson({ command }, at), true, command);
  for (const command of ["tide message work --file -", "tmux send-keys -t work-miette-insight x", "tmux send-keys -t %123 x", "tmux capture-pane -p -t work", "curl $U/api/plans/abc"]) assert.equal(pressesForThePerson({ command }, at), false, command);
  const h = seated();
  try {
    const seat = h.seat();
    writeFileSync(join(h.stateOf(SID), "seat.json"), JSON.stringify({ ...seat, planning_tmux: "zz-no-such-session" }));
    const call = JSON.stringify({ tool_name: "Bash", tool_input: { command: "tmux send-keys -t zz-no-such-session Enter" } });
    const refused = JSON.parse(cli(["guard"], { ...h.env, MIADI_MIETTE_SEAT: seat.seat }, call).stdout).hookSpecificOutput;
    assert.equal(refused.permissionDecision, "deny");
    assert.match(refused.permissionDecisionReason, /tide message zz-no-such-session/);
    assert.equal(cli(["guard"], { ...h.env, MIADI_MIETTE_SEAT: "another" }, call).stdout, "", "silent in any other session");
  } finally {
    rmSync(h.dir, { recursive: true, force: true });
  }
});
