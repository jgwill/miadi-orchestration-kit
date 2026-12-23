#!/usr/bin/env node
// replay-decisions — run the recorded decisions of this plugin's models again from their stored answers, and
// say whether the tables still give what was recorded. No engine is asked, and nothing is written.
//
//   node replay-decisions.mjs [<model>]... [--ledgers <dir>] [--json]
//
// <model> is a document of decisions/ without `.dmdf.json`. The default is every document that has a ledger in
// ${MIADI_DECISIONS_DIR:-~/.miadi/decisions}. The exit code is 1 when a run gives another outcome than its line,
// or when a line cannot be read, and 0 otherwise.
//
// Each run is replayed by `smcx decide --replay` through the version of the document it pinned (sha256), found in
// decisions/ or in this repository's history. A run whose version is in neither goes through today's document, and
// is counted under `on today's document`.
//
// The first runs of 2026-12-03 to 2026-12-05 were written by Episode 587's prototype. It keyed a run `decision_id`
// and named no `kind`, and the runner looks for `id` and `kind: "decision"`, so it found none of them. Their
// answers are in the runner's own shape: with those two fields read from the first, they replay.

import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { onPath } from "./compact-gate.mjs";

const DECISIONS = fileURLToPath(new URL("../decisions/", import.meta.url));
const sha256 = (text) => createHash("sha256").update(text).digest("hex");
const rows = (text) => text.split("\n").filter((l) => l.trim()).map((l) => { try { return JSON.parse(l); } catch { return null; } });

/** A recorded run as the runner reads it, or null when the line is no run. */
export function asRun(line) {
  if (line?.kind === "decision" && typeof line.id === "string") return line;
  if (line && line.kind === undefined && typeof line.decision_id === "string" && line.answers) return { kind: "decision", id: line.decision_id, ...line };
  return null;
}

/** Every version of a document this repository holds, by sha256: today's, then the earlier ones. */
export function versionsOf(model, { decisions = DECISIONS } = {}) {
  const file = `${model}.dmdf.json`;
  const today = readFileSync(join(decisions, file), "utf8");
  const found = new Map([[sha256(today), today]]);
  const git = (...args) => spawnSync("git", ["-C", decisions, ...args], { encoding: "utf8", maxBuffer: 16 << 20 });
  for (const commit of (git("log", "--format=%H", "--", file).stdout || "").split("\n").filter(Boolean)) {
    const text = git("show", `${commit}:./${file}`);
    if (text.status === 0) found.set(sha256(text.stdout), text.stdout);
  }
  return { today, found };
}

/** Replays runs of one model. `lines` are the ledger's own, with its rulings or without. */
export function replayModel(model, lines, { env = process.env, decisions = DECISIONS } = {}) {
  const smcx = onPath(env.MIADI_SMCX || "smcx", env);
  if (!smcx) throw new Error("smcx is not on PATH (npm install -g @miadi/stateloom-cli)");
  const runs = lines.map(asRun).filter(Boolean);
  const { today, found } = versionsOf(model, { decisions });
  const byText = new Map();
  let onToday = 0;
  for (const run of runs) {
    const pinned = run.definition?.sha256;
    const text = found.get(pinned) ?? today;
    if (pinned && !found.has(pinned)) onToday += 1;
    byText.set(text, [...(byText.get(text) ?? []), run]);
  }
  const out = { model, runs: runs.length, same: 0, different: [], not_replayable: [], on_today_document: onToday };
  const dir = mkdtempSync(join(tmpdir(), "replay-decisions-"));
  try {
    for (const [text, group] of byText) {
      const doc = join(dir, `${model}.dmdf.json`), ledger = join(dir, "ledger.jsonl");
      writeFileSync(doc, text, { mode: 0o600 });
      writeFileSync(ledger, group.map((r) => JSON.stringify(r)).join("\n") + "\n", { mode: 0o600 });
      const r = spawnSync(smcx, ["--doc", doc, "decide", "--replay", ...group.map((g) => g.id), "--ledger", ledger, "--json"], { encoding: "utf8", timeout: 60_000, maxBuffer: 256 << 20, env });
      let said;
      try { said = JSON.parse(r.stdout); } catch { throw new Error(`${model}: ${String(r.stderr || r.error?.message || r.stdout).trim().slice(0, 300)}`); }
      const seen = new Map((said.replays ?? []).map((x) => [x.id, x]));
      for (const { id, outcomes } of group) {
        const run = seen.get(id)?.run;
        if (run?.same === true) out.same += 1;
        else if (run?.same === false) out.different.push({ id, recorded: outcomes, now: Object.fromEntries(Object.entries(run.outcomes).map(([k, o]) => [k, o.replayed])) });
        else out.not_replayable.push({ id, lacks: run?.lacks ?? ["the line was not read"] });
      }
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  return out;
}

export const models = (decisions = DECISIONS) => readdirSync(decisions).filter((f) => f.endsWith(".dmdf.json")).map((f) => f.replace(/\.dmdf\.json$/, "")).sort();
export const ledgersDir = (env = process.env) => env.MIADI_DECISIONS_DIR || join(homedir(), ".miadi", "decisions");

/** Replays each model that has a ledger in `dir`. */
export function replayLedgers(dir, { only = [], env = process.env } = {}) {
  return models().filter((m) => !only.length || only.includes(m)).filter((m) => existsSync(join(dir, `${m}.jsonl`)))
    .map((m) => { const lines = rows(readFileSync(join(dir, `${m}.jsonl`), "utf8")); return { ...replayModel(m, lines, { env }), unreadable: lines.filter((l) => l === null).length }; });
}

function cli() {
  const args = process.argv.slice(2), only = [];
  let dir = ledgersDir(), json = false;
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === "--ledgers" && args[i + 1]) dir = resolve(args[++i]);
    else if (args[i] === "--json") json = true;
    else if (models().includes(args[i])) only.push(args[i]);
    else { console.error(`usage: replay-decisions.mjs [${models().join("|")}]... [--ledgers <dir>] [--json]`); return 2; }
  }
  const said = replayLedgers(dir, { only });
  if (json) console.log(JSON.stringify(said, null, 2));
  else for (const r of said) {
    console.log(`${r.model.padEnd(26)} ${r.same} of ${r.runs} the same${r.on_today_document ? `, ${r.on_today_document} on today's document` : ""}${r.unreadable ? `, ${r.unreadable} unreadable lines` : ""}`);
    for (const d of r.different) console.log(`  different  ${d.id}  recorded ${JSON.stringify(d.recorded)}  now ${JSON.stringify(d.now)}`);
    for (const d of r.not_replayable) console.log(`  not replayable  ${d.id}  lacks ${d.lacks.join(", ")}`);
  }
  return said.some((r) => r.different.length || r.unreadable) ? 1 : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { process.exitCode = cli(); } catch (error) { console.error(`replay-decisions: ${error.message}`); process.exitCode = 1; }
}
