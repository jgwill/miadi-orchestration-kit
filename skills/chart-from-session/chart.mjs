#!/usr/bin/env node
// From a session's work to its structural tension chart (jgwill/miadi-orchestration-kit#250).
//
//   chart.mjs read <session>            the session in order of time, its counts and its mode
//   chart.mjs skeleton <session>        a chart.json with every item of the lists already placed
//   chart.mjs check <chart.json>        every source is in the record, every item is placed, no typed words are copied
//   chart.mjs render <chart.json> [--out <file.md>]   the chart, with the list it was rebuilt from beside it
//
// `read` keeps the whole view in ~/.miadi/charts/<session>/view.json, readable by this account only:
// it holds what the person typed. The chart holds none of it, and `check` proves that.
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
export const SCHEMA = "chart-from-session/1";
export const MODEL = join(HERE, "session-mode.dmdf.json");
/** this many words in a row, the same as a typed text, is a copy */
export const COPY_WORDS = 8;
const STATUSES = ["completed", "open", "deleted", "proposed"];

const isWords = (e) => e.kind === "prompt" || e.kind === "steering";
const clip = (s, n) => (s.length > n ? s.slice(0, n - 1) + "…" : s);
const arr = (x) => (Array.isArray(x) ? x : []);

// ---------- the record ----------

export function words(view) { return view.entries.filter(isWords); }

/** The counts the mode is decided on. */
export function facts(view) {
  const last = view.entries.findLastIndex((e) => e.kind === "todo" && e.changes.length > 0);
  const items = view.lists.flatMap((l) => l.items);
  const after = last < 0 ? [] : view.entries.slice(last + 1).filter(isWords);
  return {
    items: items.length,
    open_items: items.filter((i) => i.status !== "completed").length,
    words_after_last_change: after.length,
    after: after.map((e) => e.ref)
  };
}

/** Every item the lists held, with the address a step cites. One that left its list once completed was done, not deleted. */
export function listItems(view) {
  return view.lists.flatMap((l) => [
    ...l.items.map((i, n) => ({ ref: `item:${l.list}/${i.id ?? n + 1}`, text: i.text, status: i.status === "completed" ? "completed" : "open", said: i.status, item: i, list: l })),
    ...l.deleted.map((d, n) => ({ ref: `left:${l.list}/${n + 1}`, text: d.text, status: d.from === "completed" ? "completed" : "deleted", said: d.from ?? null, item: d, list: l }))
  ]);
}

/** Does the record hold this source? Null when it does, else why not. */
export function unresolved(ref, view) {
  const [, kind, rest] = /^([a-z]+):(.+)$/s.exec(ref) ?? [];
  if (!kind) return words(view).some((w) => w.ref === ref) ? null : "no typed text has this number";
  if (kind === "item" || kind === "left") return listItems(view).some((i) => i.ref === ref) ? null : "no list holds it";
  if (kind === "todo") {
    const [, list, step] = /^(.+)#(\d+)$/.exec(rest) ?? [];
    return view.entries.some((e) => e.kind === "todo" && e.list === list && e.step === Number(step)) ? null : "no such change of a list";
  }
  if (kind === "commit") return rest.length >= 7 && view.entries.some((e) => e.kind === "commit" && (e.sha.startsWith(rest) || rest.startsWith(e.sha))) ? null : "the session made no such commit";
  if (kind === "file") return view.entries.some((e) => e.kind === "file" && e.files.some((f) => f.path === rest || f.path.endsWith("/" + rest))) ? null : "the session wrote no such file";
  if (kind === "brief") return words(view).some((w) => w.text.includes(rest)) ? null : "no typed text names this file";
  if (kind === "checked") return null; // what the writer of the chart looked at; `check` asks for its hour
  return "unknown kind of source";
}

// ---------- no typed words ----------

/** Words in a row, lower case. A path, a command flag, an address or a reference ends the run: naming a file is not quoting. */
function runs(text) {
  const out = [[]];
  for (const raw of text.normalize("NFC").split(/\s+/)) {
    const w = raw.toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
    if (!w) continue;
    if (/[/\\#@_=:]|\.\w|^--/.test(w)) out.push([]);
    else out.at(-1).push(w);
  }
  return out;
}
const grams = (text, n) => runs(text).flatMap((r) => r.slice(0, Math.max(0, r.length - n + 1)).map((_, i) => r.slice(i, i + n).join(" ")));

export function copied(text, view, n = COPY_WORDS) {
  const mine = new Set(grams(text, n));
  if (mine.size === 0) return null;
  return words(view).find((w) => grams(w.text, n).some((g) => mine.has(g)))?.ref ?? null;
}

// ---------- the chart ----------

export function skeleton(view, mode = null) {
  return {
    schema: SCHEMA, session: view.session_id, written_by: "", written_at: new Date().toISOString(), mode,
    charts: [{
      id: "C1", level_of: null,
      desired: { text: "", from: words(view).slice(0, 1).map((w) => w.ref) },
      reality: [{ text: "", from: [] }],
      steps: listItems(view).map((i, n) => ({ id: `C1.${n + 1}`, text: "", status: i.status, from: [i.ref] })),
      went_back: view.lists.flatMap((l) => l.returns.map((r) => ({ text: "", from: [`todo:${l.list}#${r.step}`] })))
    }],
    words_apart: [], not_found: []
  };
}

/** What is wrong with the chart, one line each. Empty when nothing is. */
export function check(chart, view, now = Date.now()) {
  const bad = [];
  const say = (where, what) => bad.push(`${where}: ${what}`);
  if (chart.schema !== SCHEMA) say("chart", `schema is not ${SCHEMA}`);
  if (chart.session !== view.session_id) say("chart", `it is of session ${chart.session}, the view of ${view.session_id}`);
  if (words(view).some((w) => w.clipped)) say("view", "a typed text is cut, so a copy could pass: read the session again");
  if (Object.keys(view.left_out.by_limit).length || Object.keys(view.left_out.by_filter).length) say("view", "entries are left out of it: read the session again");
  if (!chart.written_by) say("chart", "written_by is empty");
  const future = (at) => Date.parse(at ?? "") > now + 60_000;
  if (future(chart.written_at)) say("chart", "written_at is later than now");
  if (!["restructure", "finish_and_revise", "no_list"].includes(chart.mode?.outcome)) say("chart", "mode has no outcome");

  const cited = new Set();
  const statement = (where, text) => {
    if (typeof text !== "string" || !text.trim()) return say(where, "is empty");
    const from = copied(text, view);
    if (from) say(where, `repeats ${COPY_WORDS} words in a row of ${from}; give the substance in other words`);
  };
  const sources = (where, node) => {
    if (arr(node?.from).length === 0) return say(where, "names no source");
    for (const ref of node.from) {
      cited.add(ref);
      const why = unresolved(ref, view);
      if (why) say(where, `${ref}: ${why}`);
      if (ref.startsWith("checked:") && Number.isNaN(Date.parse(node.checked_at ?? ""))) say(where, `${ref} has no checked_at`);
      if (ref.startsWith("checked:") && future(node.checked_at)) say(where, `${ref} was checked later than now`);
    }
  };

  const charts = arr(chart.charts);
  if (charts.length === 0) say("chart", "holds no chart");
  const stepIds = charts.flatMap((c) => arr(c.steps).map((s) => s.id));
  for (const id of new Set([...charts.map((c) => c.id), ...stepIds])) if ([...charts.map((c) => c.id), ...stepIds].filter((x) => x === id).length > 1) say(String(id), "is used twice");
  const placed = new Map(listItems(view).map((i) => [i.ref, i]));
  const seen = new Map();
  for (const c of charts) {
    if (c.desired) {
      statement(`${c.id} desired`, c.desired.text);
      sources(`${c.id} desired`, c.desired);
      if (!arr(c.desired.from).some((r) => !/^[a-z]+:/.test(r)) && !c.level_of) say(`${c.id} desired`, "cites no typed text");
    } else if (!c.desired_not_found) say(`${c.id} desired`, "is absent and desired_not_found does not say so");
    if (c.level_of && !stepIds.includes(c.level_of)) say(c.id, `opens ${c.level_of}, which is no step`);
    if (arr(c.reality).length === 0) say(`${c.id} reality`, "is empty");
    arr(c.reality).forEach((r, n) => { statement(`${c.id} reality ${n + 1}`, r.text); sources(`${c.id} reality ${n + 1}`, r); });
    for (const s of arr(c.steps)) {
      statement(s.id, s.text);
      sources(s.id, s);
      if (!STATUSES.includes(s.status)) say(s.id, `status ${s.status} is none of ${STATUSES.join(", ")}`);
      for (const ref of arr(s.from)) {
        const item = placed.get(ref);
        if (!item) continue;
        if (seen.has(ref)) say(s.id, `${ref} is already placed at ${seen.get(ref)}`);
        seen.set(ref, s.id);
        if (item.status !== s.status) say(s.id, `is ${s.status}, and in the list ${ref} is ${item.status}`);
      }
    }
    arr(c.went_back).forEach((r, n) => { statement(`${c.id} went back ${n + 1}`, r.text); sources(`${c.id} went back ${n + 1}`, r); });
  }
  for (const [ref] of placed) if (!seen.has(ref)) say(ref, "is in the list and in no step");
  for (const l of view.lists) for (const r of l.returns) if (!cited.has(`todo:${l.list}#${r.step}`)) say(`todo:${l.list}#${r.step}`, `an item was ${r.kind.replace(/_/g, " ")} here and the chart does not say so`);
  const apart = new Map(arr(chart.words_apart).map((w) => [w.ref, w.why]));
  for (const [ref, why] of apart) statement(`words_apart ${ref}`, why);
  for (const w of words(view)) if (!cited.has(w.ref) && !apart.has(w.ref)) say(w.ref, "was typed and the chart neither cites it nor sets it apart with a reason");
  arr(chart.not_found).forEach((t, n) => statement(`not_found ${n + 1}`, t));
  return bad;
}

// ---------- the page ----------

export function render(chart, view) {
  const word = new Map(words(view).map((w) => [w.ref, w]));
  const hour = (at) => (at ? at.slice(0, 16).replace("T", " ") : "time unknown");
  const from = (node) => " (" + arr(node.from).map((r) => {
    if (r.startsWith("checked:")) return `checked ${hour(node.checked_at)}: ${r.slice(8)}`;
    return /^(item|left|todo|commit|file|brief):/.test(r) ? "`" + r + "`" : r;
  }).join(", ") + ")";
  const mark = { completed: "[x]", open: "[ ]", deleted: "~~", proposed: "[+]" };
  const out = [`# The chart of session ${chart.session}`, "",
    `Written by ${chart.written_by} on ${hour(chart.written_at)} UTC, from ${hour(view.window.first_at)} to ${hour(view.window.last_at)} of the session (${view.agents.join(", ")}).`,
    `What is done next: **${chart.mode.outcome.replace(/_/g, " ")}**${chart.mode.decision_id ? `, decision \`${chart.mode.decision_id}\`` : ""}${chart.mode.why ? `. ${chart.mode.why}` : "."}`, ""];
  for (const c of arr(chart.charts)) {
    out.push(`## ${c.id}${c.level_of ? `, the level under step ${c.level_of}` : ""}`, "", "**Desired result.** " + (c.desired ? c.desired.text + from(c.desired) : "Not found. " + c.desired_not_found), "", "**Current reality.**", "");
    for (const r of arr(c.reality)) out.push(`- ${r.text}${from(r)}`);
    out.push("", "**Action steps.**", "");
    for (const s of arr(c.steps)) {
      const level = arr(chart.charts).find((x) => x.level_of === s.id);
      out.push(`- ${s.status === "deleted" ? "deleted:" : mark[s.status]} **${s.id}** ${s.text}${from(s)}${level ? ` Opens into ${level.id}.` : ""}`);
    }
    if (arr(c.steps).length === 0) out.push("- none");
    if (arr(c.went_back).length) { out.push("", "**Where it went back on itself.**", ""); for (const r of c.went_back) out.push(`- ${r.text}${from(r)}`); }
    out.push("");
  }
  if (arr(chart.not_found).length) out.push("## Not found in the record", "", ...chart.not_found.map((t) => `- ${t}`), "");
  if (arr(chart.words_apart).length) out.push("## Typed texts the chart sets apart", "", ...chart.words_apart.map((w) => `- ${w.ref}: ${w.why}`), "");
  out.push("## The texts it cites", "", "Their words stay in the capture. Each is named by its id.", "");
  for (const w of word.values()) out.push(`- ${w.ref}: ${w.kind === "prompt" ? "opening prompt" : "steering"}, ${hour(w.at)}, ${w.chars} characters, \`${w.prompt_id ?? w.turn_id ?? "no id"}\``);
  out.push("", "## The list it was rebuilt from", "");
  const safe = (text) => { const c = copied(text, view); return c ? `(its wording repeats ${c}, so it is not copied here)` : clip(text, 300); };
  for (const l of view.lists) {
    out.push(`### \`${l.list}\`, ${l.calls} calls${l.agent_id ? `, kept by subagent ${l.agent_id}` : ""}`, "");
    l.items.forEach((i, n) => out.push(`${n + 1}. [${i.status === "completed" ? "x" : i.status === "in_progress" ? ">" : " "}] ${safe(i.text)}`));
    for (const d of l.deleted) out.push(`- ${d.from === "completed" ? "[x] completed, then left the list" : "deleted"} at call ${d.step}: ${safe(d.text)}`);
    for (const r of l.returns) out.push(`- ${r.kind.replace(/_/g, " ")} at call ${r.step}: ${safe(r.text)}`);
    out.push("");
  }
  if (view.lists.length === 0) out.push("The session kept none.", "");
  return out.join("\n");
}

// ---------- the commands ----------

const home = (session, env) => join(env.MIADI_CHARTS_DIR || join(homedir(), ".miadi", "charts"), session);
const loadView = (session, env, given) => JSON.parse(readFileSync(given || join(home(session, env), "view.json"), "utf8"));

/** The command on PATH when it knows the verb, else the released package through npx. */
function tool(given, name, spec, probe) {
  if (given) return [given];
  const help = spawnSync(name, ["--help"], { encoding: "utf8", timeout: 20_000 });
  return !help.error && (help.stdout + help.stderr).includes(probe) ? [name] : ["npx", "-y", "-p", spec, name];
}
const run = ([cmd, ...pre], args) => spawnSync(cmd, [...pre, ...args], { encoding: "utf8", timeout: 180_000, maxBuffer: 512 << 20 });

function read(session, env, by) {
  const cli = tool(env.MIADI_HOOKS_INTERPRET, "miadi-hooks-interpret", "@miadi/hooks-interpreter@^0.18.1", "timeline");
  const whole = run(cli, ["timeline", session, "--full", "--limit", "1000000", "--json"]);
  if (whole.status !== 0) throw new Error((whole.stderr || whole.error?.message || "").trim());
  const view = JSON.parse(whole.stdout);
  const dir = home(view.session_id, env);
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  writeFileSync(join(dir, "view.json"), whole.stdout, { mode: 0o600 });
  chmodSync(join(dir, "view.json"), 0o600);
  const page = run(cli, ["timeline", session, "--no-git"]);
  const f = facts(view);
  const smcx = tool(env.MIADI_SMCX, "smcx", "@miadi/stateloom-cli@^0.1.9", "decide");
  const args = ["--doc", MODEL, "decide", `items=${f.items}`, `open_items=${f.open_items}`, `words_after_last_change=${f.words_after_last_change}`, "--subject", `session ${view.session_id}`, "--by", by, "--json"];
  if (env.MIADI_SESSION_MODE_LEDGER) args.push("--ledger", env.MIADI_SESSION_MODE_LEDGER);
  const d = run(smcx, args);
  let j = null;
  try { j = JSON.parse(d.stdout); } catch {}
  const outcome = j?.run?.results?.find((r) => r.decision === "mode")?.outcome;
  if (!outcome) throw new Error("the mode was not decided: " + (d.stderr || d.error?.message || "no answer").trim().split("\n").at(-1));
  const mode = { outcome, decision_id: j.line?.id ?? null, facts: { items: f.items, open_items: f.open_items, words_after_last_change: f.words_after_last_change } };
  writeFileSync(join(dir, "mode.json"), JSON.stringify(mode, null, 2) + "\n", { mode: 0o600 });
  return { view, page: page.stdout, mode, after: f.after, dir };
}

export function main(argv, env = process.env, log = console.log, err = console.error) {
  const opt = (name) => { const i = argv.indexOf(name); return i < 0 ? null : argv.splice(i, 2)[1]; };
  const out = opt("--out"); const given = opt("--view"); const by = opt("--by") || env.STATELOOM_AGENT_NAME || env.USER || "agent";
  const [verb, what] = argv;
  if (!what || !["read", "skeleton", "check", "render"].includes(verb)) { err("usage: chart.mjs read|skeleton <session> | check|render <chart.json> [--view <view.json>] [--out <file>] [--by <who>]"); return 2; }
  try {
    if (verb === "read") {
      const r = read(what, env, by);
      log(r.page);
      log(`Mode: ${r.mode.outcome} (${r.mode.decision_id}), from ${JSON.stringify(r.mode.facts)}${r.after.length ? `, typed since: ${r.after.join(", ")}` : ""}`);
      log(`The whole view, for this account only: ${join(r.dir, "view.json")}`);
      return 0;
    }
    if (verb === "skeleton") {
      const view = loadView(what, env, given);
      let mode = null;
      try { mode = JSON.parse(readFileSync(join(home(view.session_id, env), "mode.json"), "utf8")); } catch {}
      const text = JSON.stringify(skeleton(view, mode), null, 2) + "\n";
      if (out) writeFileSync(out, text, { flag: "wx" }); else log(text);
      return 0;
    }
    const chart = JSON.parse(readFileSync(resolve(what), "utf8"));
    const view = loadView(chart.session, env, given);
    const bad = check(chart, view);
    if (bad.length) { bad.forEach((b) => err(b)); err(`${bad.length} to mend`); return 1; }
    if (verb === "check") { log(`ok: ${chart.charts.length} chart(s), ${chart.charts.flatMap((c) => arr(c.steps)).length} steps, every source is in the record and no typed text is copied`); return 0; }
    const page = render(chart, view);
    if (out) writeFileSync(out, page); else log(page);
    return 0;
  } catch (e) { err(e.message); return 1; }
}

// The plugin reaches this file through a link, and Node gives the link in argv.
if (process.argv[1] && existsSync(process.argv[1]) && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) process.exitCode = main(process.argv.slice(2));
