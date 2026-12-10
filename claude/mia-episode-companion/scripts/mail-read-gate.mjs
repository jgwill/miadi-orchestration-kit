#!/usr/bin/env node
// mail-read-gate — decide, mail by mail, whether the companion opens a mail and which part of it
// it reads, before any of it enters the seat's context. Guillaume, 2026-12-10 (Episode 587, take
// 261210134553): "is there a way to decide should I read this email or not and after that which
// part should I read ... so that we would have a really ecological sustainable way to actually
// decide what to read."
//
// Two stages, one engine. It adds no questions of its own: each stage is the kit's read gate
// (claude/miadi-witness/scripts/read-gate.mjs, questions 0.1.0), run on a file this script writes.
//   1. Envelope. Only the headers are fetched (sender, its authentication, subject, date, folder,
//      attachment names). Two rules leave a mail closed without asking Jev: a sender that is not a
//      person or agent of the factory (looked up in Miadi's people, never a hand-kept list), and an
//      Inbox mail whose sender is not authenticated. Every other envelope is written as a short
//      file and passed to the read gate with the mission: relevant at or above its read bar opens
//      the mail.
//   2. Parts. An opened mail is fetched into a private folder (~/.miadi/mail-gate/<uid>/, mode 700):
//      the writer's own text (one heading per paragraph, so the gate can name a part), the quoted
//      earlier mail, and each attachment. The read gate decides each part: read, skim, skip, and
//      which section. The seat reads only what that says. Nothing of a body is printed here.
//
// usage: mail-read-gate.mjs --mission "<what Mia is doing now>" [--mission-file F]
//                           [--known "<what Mia already holds>"] [--known-file F]
//                           [--days 2] [--uid 381,382] [--envelopes-only] [--json]
// The answers go to ~/.miadi/decisions/mail-read-gate.jsonl (the read gate's ledger, renamed
// through READ_GATE_LEDGER), with this script's envelope rules beside them.
import { appendFileSync, chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const HERE = fileURLToPath(new URL(".", import.meta.url));
const KIT = join(HERE, "..", "..", "..");
const READ_GATE = process.env.READ_GATE_SCRIPT || join(KIT, "claude", "miadi-witness", "scripts", "read-gate.mjs");
const MIADI_SRC = process.env.MIADI_MAIL_SRC || "/a/src/Miadi-18";
const READ_MAIL = join(MIADI_SRC, "skills", "miadi-factory-mail", "scripts", "read_mail.py");
const MIADI_URL = process.env.MIADI_URL || "http://127.0.0.1:3335";
const LEDGER = process.env.MAIL_READ_GATE_LEDGER || join(homedir(), ".miadi", "decisions", "mail-read-gate.jsonl");
const HOLD = process.env.MAIL_READ_GATE_DIR || join(homedir(), ".miadi", "mail-gate");
export const VERSION = "0.1.1";

function args(argv) {
  const a = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const t = argv[i];
    if (t.startsWith("--")) { const k = t.slice(2); const v = argv[i + 1]; if (v === undefined || v.startsWith("--")) a[k] = true; else { a[k] = v; i++; } }
    else a._.push(t);
  }
  return a;
}

function py(argv) {
  return execFileSync("/usr/bin/python3", ["-I", READ_MAIL, ...argv], { cwd: MIADI_SRC, encoding: "utf8", maxBuffer: 64 << 20 });
}

// A digest of headers only (--chars 0), split into one record per message.
export function parseDigest(text) {
  const out = [];
  for (const block of text.split(/\n(?=--- \d+ \| )/)) {
    const m = block.match(/^--- (\d+) \| ([^|]+) \| "([^"]*)"/m);
    if (!m) continue;
    const field = (name) => { const r = block.match(new RegExp("^" + name + ": (.*(?:\\n [^\\n]*)*)", "m")); return r ? r[1].replace(/\n /g, " ").trim() : ""; };
    const from = field("From");
    const addr = (from.match(/<([^>]+)>/) || [null, from])[1].trim().toLowerCase();
    out.push({
      uid: m[1], date: m[2].trim(), folder: m[3].replace(/^\\+/, ""),
      from, address: addr, sender: field("Sender"),
      to: (block.match(/^To: (.*?)(?: \| Cc: |$)/m) || [null, ""])[1].trim(),
      cc: (block.match(/\| Cc: (.*)$/m) || [null, ""])[1].trim(),
      subject: field("Subject"),
      attachments: [...block.matchAll(/^Attachment: (.*)$/gm)].map((r) => r[1].trim()),
    });
  }
  return out;
}

// The factory's people and agents who have an address, from Miadi itself, read with the seat's own token.
export async function correspondents() {
  const token = process.env.MIADI_ACCOUNT_TOKEN;
  const set = new Map();
  if (!token) return set;
  try {
    const r = await fetch(MIADI_URL + "/api/identity/people", { headers: { authorization: "Bearer " + token } });
    const j = await r.json();
    for (const p of j.people || []) if (p.email) set.set(String(p.email).toLowerCase(), p.name);
  } catch {}
  for (const extra of String(process.env.MAIL_READ_GATE_ALSO || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean)) set.set(extra, extra);
  return set;
}

// The addresses the factory itself wrote to (To and Cc of its Sent mails in the window): a
// correspondent the factory addressed counts as one, even before Miadi holds a record for them.
// Cosmo was such a correspondent on 2026-12-10, and Miadi's people alone closed his mails.
export function addressedBy(envs, ownAddresses) {
  const set = new Set();
  for (const e of envs) if (ownAddresses.has(e.address)) for (const o of ((e.to + "," + e.cc).toLowerCase().match(/[a-z0-9._%+-]+@[a-z0-9.-]+/g) || [])) if (!ownAddresses.has(o)) set.add(o);
  return set;
}

// Stage 1 rules: the ones that leave a mail closed without asking anyone.
export function envelopeRule(env, people, ownAddresses, addressed = new Set()) {
  const self = ownAddresses.has(env.address);
  if (self) {
    const others = (env.to + "," + env.cc).toLowerCase().match(/[a-z0-9._%+-]+@[a-z0-9.-]+/g) || [];
    if (!others.some((o) => people.has(o) || (addressed.has(o) && !ownAddresses.has(o)))) return { rule: "E3-own-mail-to-no-correspondent", open: false };
    return { rule: "ask", open: null };
  }
  if (!people.has(env.address) && !addressed.has(env.address)) return { rule: "E1-sender-not-a-correspondent", open: false };
  if (env.folder === "Inbox" && !/^authenticated/.test(env.sender)) return { rule: "E2-sender-not-authenticated", open: false };
  return { rule: "ask", open: null };
}

function envelopeFile(env, people, dir) {
  const who = people.get(env.address) || env.from.replace(/\s*<[^>]*>/, "");
  const text = [
    "# Mail " + env.uid + ": " + env.subject,
    "",
    "- From: " + who + (env.folder === "Sent" ? " (sent by the factory mailbox)" : ""),
    "- Date: " + env.date,
    "- Folder: " + env.folder,
    "- To: " + (env.to.replace(/[A-Za-z0-9._%+-]+@/g, "") || "-"),
    "- Cc: " + (env.cc.replace(/[A-Za-z0-9._%+-]+@/g, "") || "-"),
    "- Attachments: " + (env.attachments.join("; ") || "none"),
    "",
  ].join("\n");
  const p = join(dir, "envelope-" + env.uid + ".md");
  writeFileSync(p, text);
  return p;
}

// Stage 2: the mail's parts, written where only this seat can read them.
export function splitBody(body) {
  const lines = body.replace(/\r/g, "").split("\n");
  let cut = lines.findIndex((l, i) => /^On .+wrote:\s*$/.test(l) || /^Le .+a écrit\s*:\s*$/.test(l) || (/^>/.test(l) && lines.slice(i).filter((x) => x.trim()).every((x) => /^>/.test(x))));
  if (cut < 0) cut = lines.length;
  const own = lines.slice(0, cut).join("\n").trim();
  const quoted = lines.slice(cut).join("\n").trim();
  const paras = own.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  // A mail written in markdown keeps its own headings: wrapping them in paragraph headings made a
  // part of one line (mail 381, 2026-12-10, where the gate picked "Paragraph 17", a lone heading).
  const native = (own.match(/^#{1,3} \S/gm) || []).length;
  const ownMd = native >= 3 ? own + "\n" : paras.map((p, i) => "## Paragraph " + (i + 1) + "\n" + p).join("\n\n") + "\n";
  return { ownMd, quoted, paragraphs: paras.length, headings: native >= 3 ? "native" : "paragraph" };
}

function gate(files, missionFile, knownFile) {
  if (!files.length) return [];
  const argv = [READ_GATE, "--mission-file", missionFile, "--json"];
  if (knownFile) argv.push("--known-file", knownFile);
  const out = execFileSync(process.execPath, [...argv, ...files], { encoding: "utf8", maxBuffer: 64 << 20, env: { ...process.env, READ_GATE_LEDGER: LEDGER } });
  const start = out.indexOf("[");
  return JSON.parse(out.slice(start));
}

function note(rec) { mkdirSync(join(homedir(), ".miadi", "decisions"), { recursive: true }); appendFileSync(LEDGER, JSON.stringify(rec) + "\n"); }

async function main() {
  const a = args(process.argv.slice(2));
  const mission = a["mission-file"] ? readFileSync(a["mission-file"], "utf8") : (typeof a.mission === "string" ? a.mission : "");
  if (!mission.trim()) { console.error("mail-read-gate: --mission or --mission-file is required"); process.exit(2); }
  const known = a["known-file"] ? readFileSync(a["known-file"], "utf8") : (typeof a.known === "string" ? a.known : "");
  mkdirSync(HOLD, { recursive: true, mode: 0o700 }); chmodSync(HOLD, 0o700);
  const run = new Date().toISOString().replace(/[-:.TZ]/g, "").slice(0, 14);
  const work = join(HOLD, "run-" + run); mkdirSync(work, { mode: 0o700 });
  const missionFile = join(work, "mission.md"); writeFileSync(missionFile, mission);
  const knownFile = known ? join(work, "known.md") : null; if (knownFile) writeFileSync(knownFile, known);

  const digest = parseDigest(py(["--days", String(a.days || 2), "--chars", "0"]));
  const only = typeof a.uid === "string" ? new Set(a.uid.split(",").map((s) => s.trim())) : null;
  const envs = digest.filter((e) => !only || only.has(e.uid));
  const people = await correspondents();
  const own = new Set(String(process.env.MAIL_READ_GATE_SELF || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean));
  for (const e of digest) if (/^miadi\b/i.test(e.from) && e.folder === "Sent") own.add(e.address);

  const addressed = addressedBy(digest, own);
  const asked = [], closed = [];
  const seen = new Map();
  for (const e of envs) {
    // The same mail sent twice (to two addresses) is decided once: same sender name, subject and attachments.
    const key = e.from.replace(/\s*<[^>]*>/, "") + "|" + e.subject + "|" + e.attachments.join(";");
    if (e.folder === "Inbox" && seen.has(key)) { closed.push({ ...e, rule: "E4-duplicate-of-" + seen.get(key) }); note({ kind: "envelope", run, at: new Date().toISOString(), version: VERSION, uid: e.uid, rule: "E4-duplicate", of: seen.get(key), open: false }); continue; }
    if (e.folder === "Inbox") seen.set(key, e.uid);
    const r = envelopeRule(e, people, own, addressed);
    if (r.open === false) { closed.push({ ...e, rule: r.rule }); note({ kind: "envelope", run, at: new Date().toISOString(), version: VERSION, uid: e.uid, rule: r.rule, open: false }); }
    else asked.push(e);
  }
  const envFiles = asked.map((e) => envelopeFile(e, people, work));
  const envRecs = gate(envFiles, missionFile, knownFile);
  const opened = [];
  const rows = [];
  asked.forEach((e, i) => {
    const r = envRecs[i] || {};
    const open = r.verdict === "read" || r.verdict === "skim";
    note({ kind: "envelope", run, at: new Date().toISOString(), version: VERSION, uid: e.uid, rule: "read-gate", decision: r.id, relevant: r.relevant, verdict: r.verdict, open });
    rows.push({ uid: e.uid, part: "envelope", subject: e.subject.slice(0, 70), relevant: r.relevant, verdict: r.verdict });
    if (open) opened.push(e);
  });
  for (const c of closed) rows.push({ uid: c.uid, part: "envelope", subject: c.subject.slice(0, 70), verdict: "closed", rule: c.rule });

  if (!a["envelopes-only"]) {
    for (const e of opened) {
      const dir = join(HOLD, e.uid); mkdirSync(dir, { recursive: true, mode: 0o700 });
      const body = py(["--full", e.uid, "--uid", "--body"]);
      const { ownMd, quoted, paragraphs } = splitBody(body);
      const files = [];
      writeFileSync(join(dir, "own.md"), "# Mail " + e.uid + ", the writer's own text\n\n" + ownMd); files.push(join(dir, "own.md"));
      if (quoted) { writeFileSync(join(dir, "quoted.md"), "# Mail " + e.uid + ", the earlier mail it quotes\n\n" + quoted + "\n"); files.push(join(dir, "quoted.md")); }
      if (e.attachments.length) {
        py(["--full", e.uid, "--uid", "--save", dir]);
        for (const f of readdirSync(dir)) if (f.startsWith(e.uid + "-")) files.push(join(dir, f));
      }
      const recs = gate(files, missionFile, knownFile);
      recs.forEach((r) => rows.push({ uid: e.uid, part: r.path.slice(dir.length + 1), lines: r.lines, relevant: r.relevant, verdict: r.verdict, action: r.action, section: r.section_heading || r.heading || r.section || null, path: r.path }));
      note({ kind: "parts", run, at: new Date().toISOString(), version: VERSION, uid: e.uid, paragraphs, parts: recs.map((r) => ({ decision: r.id, part: r.path.slice(dir.length + 1), verdict: r.verdict })) });
    }
  }
  if (a.json) { console.log(JSON.stringify(rows, null, 2)); return; }
  for (const r of rows) console.log([r.uid, r.part, r.lines ?? "", r.relevant ?? "", r.verdict, r.action ?? "", r.section ? JSON.stringify(r.section) : (r.rule ?? ""), r.path ?? r.subject ?? ""].join(" · "));
  console.log("mail-read-gate " + VERSION + " · run " + run + " · " + envs.length + " envelopes, " + closed.length + " closed by rule, " + opened.length + " opened · ledger " + LEDGER);
}

if (import.meta.url === "file://" + process.argv[1]) main().catch((e) => { console.error("mail-read-gate: " + (e.message || e)); process.exit(1); });
