#!/usr/bin/env node
// jev-check — before a return reaches the person, run the reply-check decision on it
// (decisions/reply-check.dmdf.json) and print each answer with its flag. Step 5 of the
// mia-episode-companion turn.
//
//   node jev-check.mjs check --episode <dir> --take <id> [--take <id>]... --draft <file|->
//        [--fact "<what this turn did>"]... [--evidence <file>] [--model <m>] [--dry] [--out <file>]
//   node jev-check.mjs models          # the key's service and models; no inference, no charge
//
// The document holds the questions, the bar and the table that raises the flags. The released runner,
// `smcx decide` (@miadi/stateloom-cli 0.1.11 or later, on PATH or at MIADI_SMCX), asks and decides. With two
// or more takes (sent in a row, Episode 587, take 261210221644), decisions/reply-answers-take.dmdf.json runs
// once for each: does the return answer that take?
//
// What leaves the host: the person's take (its validated English text, the words they typed with it and
// how many pictures they added, never a picture), the draft, the facts, and the typed questions. Nothing
// else. The key is read from the environment or one literal line of ~/.env, and it is never printed.
// `--dry` sends nothing and writes nothing.
//
// A flag never blocks delivery, and neither does a check that could not run: the exit code is
// 0 whenever answers came back, flags or not, and 1 only when the check did not run.
//
// Two lines are kept for a check, outside every repository, in ${MIADI_DECISIONS_DIR:-~/.miadi/decisions}:
// the runner's, in reply-check.jsonl, which `smcx decide --replay` reads and which holds no text; and the
// return's, in mia-return.jsonl, with the draft, the facts and each flag, under the same id. The person's
// thumbs are written beside the second, and the thresholds will be set from them.

import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, hostname, tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { onPath, withKey } from "./compact-gate.mjs";
import { definedBy, ranIn } from "./ran-in.mjs";
import { takeMessage, withMessage } from "./take-message.mjs";

const DECISIONS = resolve(dirname(fileURLToPath(import.meta.url)), "..", "decisions");
export const MODEL_DOC = join(DECISIONS, "reply-check.dmdf.json");
export const TAKE_DOC = join(DECISIONS, "reply-answers-take.dmdf.json");
// Refusals the engine confirms, after which asking again cannot charge twice.
const ASK_AGAIN = /was not answered: (?:429|502|503|529) from /;

export function parseArgs(argv) {
  const [command, ...rest] = argv;
  const args = { command, take: [], fact: [], questions: MODEL_DOC, dry: false };
  for (let i = 0; i < rest.length; i += 1) {
    const flag = rest[i];
    const value = () => {
      const next = rest[i + 1];
      if (next === undefined) throw new Error(`${flag} needs a value`);
      i += 1;
      return next;
    };
    if (flag === "--episode") args.episode = value();
    else if (flag === "--take") args.take.push(value());
    else if (flag === "--draft") args.draft = value();
    else if (flag === "--fact") args.fact.push(value());
    else if (flag === "--evidence") args.evidence = value();
    else if (flag === "--questions") args.questions = value();
    else if (flag === "--model") args.model = value();
    else if (flag === "--out") args.out = value();
    else if (flag === "--ledger") args.ledger = value();
    else if (flag === "--dry") args.dry = true;
    else throw new Error(`unknown argument ${flag}`);
  }
  return args;
}

// The validated English text of a take, where the capture contract puts it, or what the person typed without recording.
export function readTake(episode, takeId) {
  const file = join(resolve(episode), "captures", takeId, `transcription_${takeId}_EN.txt`), message = takeMessage(resolve(episode), takeId);
  if (message?.written) return withMessage(message.text, message); // typed, with nothing recorded
  if (!existsSync(file)) throw new Error(`no English transcription for take ${takeId} at ${file}`);
  return withMessage(readFileSync(file, "utf8").trim(), message);
}

export function buildState({ takes, draft, evidence }) {
  const take = takes.length === 1 ? takes[0].text : takes.map((t) => `[take ${t.id}]\n${t.text}`).join("\n\n");
  return { take, draft: draft.trim(), evidence };
}

function readDraft(source) {
  if (!source) throw new Error("check needs --draft <file>, or --draft - with the draft on stdin");
  return source === "-" ? readFileSync(0, "utf8") : readFileSync(source, "utf8");
}

const readModel = (doc) => JSON.parse(readFileSync(doc, "utf8"));
const questionsOf = (model) => model.decisions.filter((d) => d.logic?.kind === "question").map((d) => ({ id: d.name, type: d.logic.type }));
const oneLine = (s) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, 400);

// One question's answer as the return's line has kept it since 0.2.0: its value, one number, and what the number measures.
export function reading(result, yesAt) {
  const a = result?.status === "answered" ? result.answer : null;
  if (a?.type === "noul") return { value: a.yes >= yesAt, p: a.yes, p_measures: "probability that the statement is true", probabilities: null };
  if (a?.type === "choice") return { value: a.choice, p: a.confidence, p_measures: "confidence in the chosen option", probabilities: a.probabilities };
  return { value: null, p: null, p_measures: result?.status === "invalid" ? "nothing: the answer failed validation" : "nothing: the question was not answered", probabilities: null };
}

// One run of a document through the released runner. It throws when nothing was run.
function smcxDecide(doc, values, { subject, ledger, model, dry, env = process.env }) {
  const smcx = onPath(env.MIADI_SMCX || "smcx", env);
  if (!smcx) throw new Error("smcx is not on PATH (npm install -g @miadi/stateloom-cli)");
  const args = ["--doc", doc, "decide", ...values, "--subject", subject, "--by", `jev-check ${hostname()}`, "--json"];
  if (model) args.push("--model", model);
  if (dry) args.push("--dry");
  else args.push("--ledger", ledger);
  if (env.MIADI_JEV_CHECK_ANSWERS && !dry) args.push("--answers", env.MIADI_JEV_CHECK_ANSWERS); // tests: a file answers, nothing is sent
  for (let attempt = 1; ; attempt += 1) {
    const r = spawnSync(smcx, args, { encoding: "utf8", timeout: 100_000, env: dry || env.MIADI_JEV_CHECK_ANSWERS ? env : withKey(env), maxBuffer: 16 << 20 });
    let said = null;
    try { said = JSON.parse(r.stdout); } catch { /* the reason is below */ }
    if (!said || said.refused) throw new Error(oneLine(said?.refused || r.error?.message || r.stderr || `smcx ended with ${r.status}`));
    const failed = said.line?.engine?.map((e) => e.error).find(Boolean);
    if (!failed || attempt === 3 || !ASK_AGAIN.test(failed)) return said;
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1000 * 2 ** (attempt - 1));
  }
}

export function check(args, env = process.env) {
  if (!args.episode) throw new Error("check needs --episode <dir>");
  if (!args.take.length) throw new Error("check needs --take <id>");
  const doc = resolve(args.questions);
  const model = readModel(doc);
  const takes = [...new Set(args.take)].map((id) => ({ id, text: readTake(args.episode, id) }));
  const evidence = [
    ...(args.evidence ? readFileSync(args.evidence, "utf8").split("\n") : []),
    ...args.fact,
  ].map((line) => line.trim()).filter(Boolean);
  const state = buildState({ takes, draft: readDraft(args.draft), evidence });
  const ledgers = dirname(ledgerPath(args, env));
  const dir = mkdtempSync(join(tmpdir(), "jev-check-"));
  let run, perTake;
  try {
    const at = (name, text) => { writeFileSync(join(dir, name), text, { mode: 0o600 }); return `${name}=@${join(dir, name)}`; };
    const values = [at("take", state.take), at("draft", state.draft), at("evidence", evidence.join("\n"))];
    const opts = { subject: takes.map((t) => `take ${t.id}`).join(", "), model: args.model, dry: args.dry, env };
    run = smcxDecide(doc, values, { ...opts, ledger: join(ledgers, "reply-check.jsonl") });
    perTake = takes.length < 2 ? [] : takes.map(({ id }) => ({ id, run: smcxDecide(TAKE_DOC, [...values, `take_id=${id}`], { ...opts, subject: `take ${id}`, ledger: join(ledgers, "reply-answers-take.jsonl") }) }));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  if (!args.dry && run.line?.outcomes?.reply === "not_checked") {
    throw new Error(oneLine(run.line.engine?.map((e) => e.error).find(Boolean) || "no question was answered"));
  }

  const barOf = (m) => m.bars.find((b) => b.name === "yes_at").value;
  const resultOf = (r, name) => r.run?.results?.find((x) => x.decision === name);
  const raised = resultOf(run, "flags")?.outcomes ?? [];
  const answers = questionsOf(model).map(({ id, type }) => {
    const read = reading(resultOf(run, id), barOf(model));
    return { id, class: id, type, ...read, flag: read.value === null ? null : raised.includes(`flag_${id}`) };
  });
  if (perTake.length) {
    const bar = barOf(readModel(TAKE_DOC));
    for (const { id, run: one } of perTake) {
      const read = reading(resultOf(one, "answers_take"), bar);
      answers.push({ id: `answers_take_${id}`, class: "answers_take", type: "noul", take: id, ...read, flag: read.value === null ? null : resultOf(one, "take_check")?.outcome === "left_out" });
    }
  }
  const engine = run.line?.engine?.[0] ?? {};
  const size = (r) => r.requests?.[0]?.estimated_tokens ?? Math.ceil((r.line?.engine?.[0]?.request_bytes ?? 0) / 4);
  const requested = args.model || model.binding.model;
  return {
    id: run.line?.id ?? null,
    at: run.line?.at ?? new Date().toISOString(),
    kind: "mia-return",
    questions_version: model.settings.version,
    decider: args.dry ? "dry" : engine.model ?? requested,
    requested_model: requested,
    run_id: engine.run_id ?? null,
    sent: Boolean(engine.sent),
    episode: resolve(args.episode),
    takes: takes.map((t) => t.id),
    draft: state.draft,
    draft_sha256: createHash("sha256").update(state.draft).digest("hex"),
    evidence,
    usage: engine.paid_input_tokens === undefined ? null : { input_tokens: engine.paid_input_tokens },
    estimated_input_tokens: [run, ...perTake.map((p) => p.run)].reduce((sum, r) => sum + size(r), 0),
    answers,
    ruling_id: null,
    // The runner's line of the same id. A reader that lists a session's decisions counts the check once, there.
    decision_id: run.line?.id ?? null,
    ...ranIn(env),
    ...definedBy(doc, { name: model.settings.name, version: model.settings.version, file: doc === MODEL_DOC ? `claude/mia-episode-companion/decisions/${basename(MODEL_DOC)}` : undefined }),
    outcomes: Object.fromEntries(answers.map((a) => [a.id, a.value])),
  };
}

function print(record) {
  for (const a of record.answers) {
    const mark = a.flag ? "FLAG" : a.flag === false ? " ok " : "  ? ";
    const p = a.p == null ? "  -  " : a.p.toFixed(2);
    console.log(`${mark}  ${a.id.padEnd(26)} ${String(a.value).padEnd(8)} p=${p}`);
  }
  const flags = record.answers.filter((a) => a.flag).map((a) => a.id);
  console.log(`jev-check · ${record.decider} · sent ${record.sent} · ~${record.estimated_input_tokens} input tokens${record.run_id ? ` · run ${record.run_id}` : ""}`);
  console.log(flags.length
    ? `flags: ${flags.join(", ")}. Look again at the draft for each: revise it, or keep it and say why in one line. A flag does not block delivery.`
    : "no flags.");
}

function ledgerPath(args, env = process.env) {
  return args.ledger || join(env.MIADI_DECISIONS_DIR || join(homedir(), ".miadi", "decisions"), "mia-return.jsonl");
}

// The models the key can use. No inference runs, and nothing is charged.
async function models(env = process.env) {
  const key = withKey(env).JEV_AI_API_KEY;
  if (!key) throw new Error("no JEV_AI_API_KEY in the environment or in ~/.env");
  const url = `${(env.JEV_AI_BASE_URL || "https://jev-ai.pro/api").replace(/\/+$/, "")}/v1/models`;
  const response = await fetch(url, { headers: { Authorization: `Bearer ${key}`, Accept: "application/json" }, signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`${response.status} from ${url}`);
  console.log(`jev-ai.pro · JEV_AI_API_KEY · ${url}`);
  for (const model of (await response.json()).models ?? []) console.log(`  ${model.id ?? model.name ?? JSON.stringify(model)}`);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.command === "models") return models();
  if (args.command !== "check") {
    console.log("usage: jev-check.mjs check --episode <dir> --take <id> --draft <file|-> [--fact <line>]... | models");
    process.exitCode = args.command ? 2 : 0;
    return;
  }
  const record = check(args);
  print(record);
  if (args.out) writeFileSync(args.out, `${JSON.stringify(record, null, 2)}\n`);
  if (!args.dry) {
    const path = ledgerPath(args);
    mkdirSync(dirname(path), { recursive: true });
    appendFileSync(path, `${JSON.stringify(record)}\n`);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(`jev-check: the check did not run: ${error.message}. Deliver the return anyway and say so in one line.`);
    process.exitCode = 1;
  });
}
