#!/usr/bin/env node
// commit-follow-up — read commits of the Medicine Wheel's data, find what was said in them that needs following
// up, and leave the answer on the commit as a git note (jgwill/miadi-orchestration-kit#415).
//
//   commit-follow-up.mjs <commit>... [--intention "<what you look for>"] [--with-private] [--issues]
//                                    [--repo <dir>] [--by <who>] [--dry] [--no-note] [--json]
//   commit-follow-up.mjs pass [--since 7.days]      the commits with no note yet, as the switch says
//   commit-follow-up.mjs mode [off|collect|act]     read or set the switch of this clone
//   commit-follow-up.mjs set <item> <url|none> [--repo <dir>]
//   commit-follow-up.mjs show [<commit>]
//   commit-follow-up.mjs push                       send refs/notes/follow-ups to origin
//
// Code extracts the statements; decisions/commit-follow-up.dmdf.json is asked once for each, through `smcx decide`.
// The switch holds for `pass` only. `off` reads nothing, `collect` lists and notes, `act` also hands each statement
// routed to an issue to issue-decision. This command never opens an issue: the agent that runs it does, in its own
// words, because the wheel is private and the repositories are public.
// What was said in a circle that is not public, in a diary or in a mark is counted and named by id. --with-private
// reads it too, and its line says `private`, so nobody proposes it for an issue.
import { createHash } from "node:crypto";
import { execFile, spawnSync } from "node:child_process";
import { existsSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const DOC = fileURLToPath(new URL("../decisions/commit-follow-up.dmdf.json", import.meta.url));
const REPO = process.env.MIADI_MW_DATA_REPO_ROOT || "/var/lib/miadi/mw-data";
const STORE = process.env.MW_SNAPSHOT_STORE_REL || "miadi-chronicle/store";
const ISSUE_DECISION = process.env.MIADI_ISSUE_DECISION || "/etc/claude-code/skills/structural-issue-authoring/decision-model/issue-decision.mjs";
const REF = "follow-ups";
const MODES = ["off", "collect", "act"];
const EMPTY_TREE = "4b825dc642cb6eb9a060e54bf8d69288fbee4904";
const PLACES = { Miadi: "jgwill/Miadi", medicine_wheel: "jgwill/medicine-wheel", orchestration_kit: "jgwill/miadi-orchestration-kit", smcraft: "jgwill/smcraft" };
const LEAST = 40; // characters under which a paragraph says too little to route
const run = promisify(execFile);

export function git(repo, args, { ok = [0], input } = {}) {
  const r = spawnSync("git", ["-C", repo, ...args], { encoding: "utf8", maxBuffer: 256 << 20, input });
  if (r.error) throw r.error;
  if (!ok.includes(r.status)) throw new Error(`git ${args[0]}: ${r.stderr.trim().split("\n")[0]}`);
  return r.stdout;
}

const parse = (line) => { try { return JSON.parse(line); } catch { return null; } };
const edgeKey = (e) => `${e.from_id}->${e.to_id}:${e.kinship_type || e.relationship_type}`;
const keyOf = (file, r) => (file === "edges" ? edgeKey(r) : r.id);
/** Addresses never leave this host inside a statement. */
export const masked = (text) => text.replace(/[\w.%+-]+@[\w-]+(\.[\w-]+)+/g, "<address>");
const itemId = (key, text) => "fu-" + createHash("sha256").update(key + "\n" + text).digest("hex").slice(0, 8);

/** What a commit added or changed in the store: [{ file, key, now, before }], and the subjects its events name. */
export function changesOf(repo, commit) {
  const parent = git(repo, ["rev-parse", "-q", "--verify", commit + "^"], { ok: [0, 1, 128] }).trim() || EMPTY_TREE;
  const before = new Map(), now = new Map(), events = [];
  let file = null;
  for (const line of git(repo, ["diff", "-U0", "--no-color", "--no-ext-diff", parent, commit, "--", STORE + "/*.jsonl"]).split("\n")) {
    const head = line.match(/^(?:---|\+\+\+) (?:[ab]\/.*\/([\w-]+)\.jsonl|\/dev\/null)$/);
    if (head) { file = head[1] ?? file; continue; }
    if (!/^[+-]\{/.test(line)) continue;
    const r = parse(line.slice(1));
    if (!r) continue;
    if (file === "events") { if (line[0] === "+") events.push(r); continue; }
    (line[0] === "+" ? now : before).set(file + "\t" + keyOf(file, r), r);
  }
  return { records: [...now].map(([k, r]) => { const [f, key] = k.split("\t"); return { file: f, key, now: r, before: before.get(k) ?? null }; }), events };
}

/** The store as it stood at a commit, one file at a time. */
export function storeAt(repo, commit) {
  const held = new Map();
  return (file) => {
    if (!held.has(file)) {
      const text = git(repo, ["show", `${commit}:${STORE}/${file}.jsonl`], { ok: [0, 128] });
      held.set(file, text.split("\n").map(parse).filter(Boolean));
    }
    return held.get(file);
  };
}

/** The records an `events:` commit names. They reach git with the next snapshot, so they are read from the newest store. */
export function recordsOfEvents(events, store) {
  const out = new Map();
  for (const { subject } of events) {
    if (subject?.kind === "relation") {
      for (const e of store("edges")) if (`${e.from_id}->${e.to_id}` === subject.id) out.set("edges\t" + edgeKey(e), { file: "edges", key: edgeKey(e), now: e, before: null });
      continue;
    }
    const file = { node: "nodes", beat: "beats", ceremony: "ceremonies", diary: "diary-entries" }[subject?.kind];
    const r = file && store(file).find((x) => x.id === subject.id);
    if (r) out.set(file + "\t" + r.id, { file, key: r.id, now: r, before: null });
  }
  return [...out.values()];
}

function publicBeat(beat, store) {
  const ceremonies = (beat.ceremonies ?? []).map((id) => store("ceremonies").find((c) => c.id === id));
  return ceremonies.length > 0 && ceremonies.every((c) => c?.circle_id && store("nodes").find((n) => n.id === c.circle_id)?.metadata?.is_public === true);
}

const textOf = {
  edges: (r) => (r.kinship_type || r.context?.stated_by ? r.description : ""),
  nodes: (r) => (["human", "agent", "circle"].includes(r.type) ? r.description : ""),
  beats: (r) => r.prose || r.description,
  charts: (r) => (r.github_issue ? "" : r.desired_outcome),
  marks: (r) => r.text,
  "diary-entries": (r) => r.content,
};

/** The statements of a set of changes, one paragraph each, and how many records of each kind hold none that is read. */
export function statementsOf(changes, store) {
  const name = (id) => store("nodes").find((n) => n.id === id)?.name || id || "someone not named";
  const statements = [], unread = {};
  for (const { file, key, now, before } of changes) {
    const text = String(textOf[file]?.(now) ?? "").trim();
    if (!text) { unread[file] = (unread[file] ?? 0) + 1; continue; }
    if (before && String(textOf[file](before) ?? "").trim() === text) continue;
    const by = now.context?.stated_by || now.speaker || now.participant || now.author || null;
    const record = file === "edges" ? `A relation: ${name(now.from_id)} ${now.kinship_type || now.relationship_type} ${name(now.to_id)}. Said by ${name(by)} on ${String(now.created_at).slice(0, 10)}.`
      : `${{ nodes: "A description of " + now.type + " " + now.name, beats: "A turn in a ceremony", charts: "The desired outcome of a chart", marks: "A note left on the wheel", "diary-entries": "A diary entry" }[file]}. Said by ${name(by)} on ${String(now.created_at || now.timestamp || now.at).slice(0, 10)}.`;
    const hidden = file === "diary-entries" || file === "marks" || (file === "beats" && !publicBeat(now, store));
    const parts = text.split(/\n\s*\n/).map((p) => p.trim()).filter((p) => p.length >= LEAST);
    for (const statement of parts.length > 4 ? [text] : parts) statements.push({ id: itemId(key, statement), file, key, record, statement: masked(statement), private: hidden });
  }
  return { statements, unread };
}

/** What code reads by itself: permissions given in a relation, and an old name left in the records of someone renamed. */
export function checksOf(changes, store) {
  const found = [];
  for (const { file, key, now, before } of changes) {
    if (file === "edges") {
      const had = new Set((before?.context?.grants ?? []).map((g) => g.kind + ":" + g.scope));
      const given = (now.context?.grants ?? []).map((g) => g.kind + ":" + g.scope).filter((g) => !had.has(g));
      if (given.length) found.push({ id: itemId(key, "grants " + given), check: "permissions_given", key, says: given.join(", ") });
    }
    if (file === "nodes" && before?.name && before.name !== now.name) {
      for (const n of store("nodes")) {
        if (n.id === now.id || ![n.metadata?.person_id, n.metadata?.facilitator_id].includes(now.id)) continue;
        const where = [["name", n.name], ["intention", n.metadata?.intention]].filter(([, v]) => String(v ?? "").includes(before.name)).map(([k]) => k);
        if (where.length) found.push({ id: itemId(n.id, "old name"), check: "old_name_left", key: n.id, says: `its ${where.join(" and ")} kept the former name of ${now.id}` });
      }
    }
  }
  return found;
}

function smcxPath(env = process.env) {
  const named = env.MIADI_SMCX || "smcx";
  if (named.includes("/")) return existsSync(named) ? named : null;
  return (env.PATH || "").split(":").map((d) => join(d, named)).find((p) => existsSync(p)) ?? null;
}

async function decide(smcx, s, { intention, by }) {
  const args = ["--doc", DOC, "decide", "--json", "--subject", `${s.id} ${s.key}`, "--by", by, `--value=statement=${s.statement}`, `--value=record=${s.record}`, `--value=intention=${intention}`];
  if (process.env.COMMIT_FOLLOW_UP_LEDGER) args.push("--ledger", process.env.COMMIT_FOLLOW_UP_LEDGER);
  let out;
  try { out = (await run(smcx, args, { encoding: "utf8", timeout: 60_000, maxBuffer: 16 << 20 })).stdout; } catch (e) { out = e.stdout; if (!out) return { route: "look_again", place: null, error: String(e.stderr || e.message).trim().split("\n")[0] }; }
  const line = parse(out)?.line;
  if (!line) return { route: "look_again", place: null, error: "the runner answered with no line" };
  return { route: line.outcomes?.route ?? "look_again", place: PLACES[line.answers?.place?.choice] ?? null, decision: line.id, answers: line.answers };
}

/** Four requests at a time, answers in the order of the statements. */
async function inTurn(items, each, width = 4) {
  const out = Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(width, items.length) }, async () => { while (next < items.length) { const i = next++; out[i] = await each(items[i]); } }));
  return out;
}

export const noteOf = (repo, commit) => git(repo, ["notes", "--ref", REF, "show", commit], { ok: [0, 1] });

/** The note of a commit: ids, routes and addresses, none of the words. An address already set for an item stays. */
export function noteText(result, former = "") {
  const kept = new Map([...former.matchAll(/^(fu-[0-9a-f]{8}) .*? → (\S+)$/gm)].map((m) => [m[1], m[2]]));
  const line = (id, words) => `${id} ${words}` + (kept.has(id) ? ` → ${kept.get(id)}` : "");
  return [
    `Follow-ups read on ${result.at.slice(0, 10)} by ${result.by}`,
    ...result.items.map((i) => line(i.id, [i.route, i.place, i.private && "private", i.key, i.decision].filter(Boolean).join(" · "))),
    ...result.checks.map((c) => line(c.id, `${c.check} · ${c.key}`)),
    ...(result.not_read.length ? [`${result.not_read.length} said in private, not read: ${result.not_read.map((n) => n.id).join(" ")}`] : []),
    ...(result.items.length + result.checks.length + result.not_read.length ? [] : ["nothing said here needs following up"]),
  ].join("\n") + "\n";
}

export async function readCommit(repo, name, o) {
  const commit = git(repo, ["rev-parse", "--verify", name + "^{commit}"]).trim();
  const { records, events } = changesOf(repo, commit);
  const fromEvents = records.length === 0 && events.length > 0;
  const store = storeAt(repo, fromEvents ? "HEAD" : commit);
  const changes = fromEvents ? recordsOfEvents(events, store) : records;
  const { statements, unread } = statementsOf(changes, store);
  const read = statements.filter((s) => o.withPrivate || !s.private);
  const result = {
    commit, subject: git(repo, ["log", "-1", "--format=%s", commit]).trim(), at: new Date().toISOString(), by: o.by, from_events: fromEvents,
    items: read, checks: checksOf(changes, store), not_read: statements.filter((s) => !read.includes(s)).map(({ id, key }) => ({ id, key })), records: changes.length, unread,
  };
  if (o.dry) return result;
  const answers = await inTurn(read, (s) => decide(o.smcx, s, o));
  result.items = read.map((s, i) => ({ ...s, ...answers[i] }));
  if (o.issues) for (const i of result.items) if (/^issue/.test(i.route) && !i.private && i.place) {
    const r = spawnSync("node", [ISSUE_DECISION, "--repository", i.place, "--asked-by", i.record.match(/Said by (.*) on /)?.[1] ?? "a person on the wheel", "--work", i.statement, "--facts", i.record], { encoding: "utf8", timeout: 90_000 });
    i.issue_decision = (r.stdout || r.stderr || "").split("\n")[0];
  }
  // An engine that did not answer leaves no note, so the next pass reads the commit again.
  result.engine_failed = result.items.filter((i) => i.error).length;
  if (o.note && !result.engine_failed) git(repo, ["notes", "--ref", REF, "add", "-f", "-F", "-", commit], { input: noteText(result, noteOf(repo, commit)) });
  return result;
}

export function modeOf(repo, env = process.env) {
  const said = env.MIADI_FOLLOW_UP || git(repo, ["config", "--get", "miadi.followUp"], { ok: [0, 1] }).trim() || "collect";
  if (!MODES.includes(said)) throw new Error(`the switch reads "${said}" and takes ${MODES.join(", ")}`);
  return said;
}

/** Commits of the period that hold records and have no note. An `events:` commit is left out: its records come with the next snapshot. */
export function waiting(repo, since) {
  const noted = new Set(git(repo, ["notes", "--ref", REF, "list"], { ok: [0, 1] }).split("\n").map((l) => l.split(" ")[1]).filter(Boolean));
  return git(repo, ["log", "--reverse", `--since=${since}`, "--format=%H", "--", `${STORE}/*.jsonl`, `:(exclude)${STORE}/events.jsonl`]).split("\n").filter((c) => c && !noted.has(c));
}

export function setAddress(repo, item, url) {
  for (const row of git(repo, ["notes", "--ref", REF, "list"], { ok: [0, 1] }).split("\n").filter(Boolean)) {
    const commit = row.split(" ")[1], text = noteOf(repo, commit);
    if (!text.split("\n").some((l) => l.startsWith(item + " "))) continue;
    const now = text.split("\n").map((l) => (l.startsWith(item + " ") ? l.replace(/ → \S+$/, "") + ` → ${url}` : l)).join("\n");
    git(repo, ["notes", "--ref", REF, "add", "-f", "-F", "-", commit], { input: now });
    return commit;
  }
  return null;
}

function print(r, dry) {
  console.log(`\n${r.commit.slice(0, 7)} ${r.subject}${r.from_events ? " (its records read from the newest store)" : ""}`);
  for (const i of r.items) {
    const a = i.answers ?? {}, n = (q) => a[q]?.noul?.toFixed(2) ?? "-";
    console.log(`  ${i.id} ${dry ? "to ask" : i.route}${i.place ? " · " + i.place : ""}${i.private ? " · private" : ""} · ${i.key}`);
    if (!dry && !i.error) console.log(`      asks ${n("asks_change")} · when ${a.when?.choice ?? "-"} · contract ${n("changes_contract")} · person ${n("person_decides")}`);
    if (i.error) console.log(`      the engine did not answer: ${i.error}`);
    if (i.issue_decision) console.log(`      issue-decision: ${i.issue_decision}`);
    console.log(`      ${i.statement.replace(/\s+/g, " ").slice(0, 160)}`);
  }
  for (const c of r.checks) console.log(`  ${c.id} ${c.check} · ${c.key}\n      ${c.says}`);
  if (r.not_read.length) console.log(`  ${r.not_read.length} said in private, not read (--with-private reads them): ${r.not_read.map((x) => x.id).join(" ")}`);
  if (!r.items.length && !r.checks.length && !r.not_read.length) console.log(`  nothing said here (${r.records} records)`);
}

async function main(argv) {
  const o = { repo: REPO, since: "7.days", intention: "none given", by: process.env.STATELOOM_AGENT_NAME || process.env.USER || "someone", note: true }, words = [];
  const takes = { "--repo": "repo", "--since": "since", "--intention": "intention", "--by": "by" }, flags = { "--with-private": ["withPrivate", true], "--issues": ["issues", true], "--dry": ["dry", true], "--no-note": ["note", false], "--json": ["json", true] };
  for (let i = 0; i < argv.length; i += 1) {
    if (takes[argv[i]]) { o[takes[argv[i]]] = argv[++i]; if (o[takes[argv[i - 1]]] === undefined) throw new Error(`${argv[i - 1]} takes a value`); } else if (flags[argv[i]]) o[flags[argv[i]][0]] = flags[argv[i]][1];
    else if (argv[i].startsWith("--")) throw new Error("unknown option " + argv[i]);
    else words.push(argv[i]);
  }
  const [verb, ...rest] = words;
  if (!verb) { console.error("usage: commit-follow-up.mjs <commit>... | pass | mode [off|collect|act] | set <item> <url|none> | show [<commit>] | push"); return 2; }
  if (verb === "mode") { if (rest[0]) { if (!MODES.includes(rest[0])) throw new Error("the switch takes " + MODES.join(", ")); git(o.repo, ["config", "miadi.followUp", rest[0]]); } console.log(modeOf(o.repo)); return 0; }
  if (verb === "show") { console.log(rest[0] ? noteOf(o.repo, rest[0]).trim() || "no note" : git(o.repo, ["log", "--notes=" + REF, "--format=%h %s%n%N", "-20"]).replace(/\n{3,}/g, "\n\n").trim()); return 0; }
  if (verb === "push") { git(o.repo, ["push", "origin", "refs/notes/" + REF]); console.log("sent refs/notes/" + REF + " to origin"); return 0; }
  if (verb === "set") { if (!/^fu-[0-9a-f]{8}$/.test(rest[0] ?? "") || !/^(none|https:\/\/\S+)$/.test(rest[1] ?? "")) throw new Error("set takes an item (fu-…) and an https address, or none"); const c = setAddress(o.repo, rest[0], rest[1]); console.log(c ? `${rest[0]} → ${rest[1]} on ${c.slice(0, 7)}` : "no note names " + rest[0]); return c ? 0 : 1; }
  let commits = words;
  if (verb === "pass") {
    const mode = modeOf(o.repo);
    if (mode === "off") { console.log("the switch is off: nothing read"); return 0; }
    if (mode === "act") o.issues = true;
    commits = waiting(o.repo, o.since);
    if (!commits.length) { console.log("no commit waits"); return 0; }
  }
  if (!o.dry && !(o.smcx = smcxPath())) throw new Error("smcx is not on PATH (npm install -g @miadi/stateloom-cli), or name it in MIADI_SMCX");
  const results = [];
  for (const c of commits) { const r = await readCommit(o.repo, c, o); results.push(r); if (!o.json) print(r, o.dry); }
  if (o.json) console.log(JSON.stringify(results, null, 2));
  return results.some((r) => r.engine_failed) ? 1 : 0;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { process.exitCode = await main(process.argv.slice(2)); } catch (error) { console.error("commit-follow-up: " + error.message); process.exitCode = 2; }
}
