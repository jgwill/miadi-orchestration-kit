#!/usr/bin/env node
// companion: a book that goes with a film, from one manifest, and the tools it needs on a host.
// Exit code: 0 done, 1 refused with a reason, 2 could not look.
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { book, check, readManifest, Refused } from "../lib/book.mjs";
import { lint } from "../lib/checks.mjs";
import { doctor } from "../lib/doctor.mjs";
import { belongings, install, plan } from "../lib/install.mjs";

const HELP = `companion book <companion.json> [--film <folder>] [--media <file>] [--audience <file>] [--title <words>] [--out <folder>]
    Builds the book: book.html to read or to import in Twine, book.twee its source, book.json what was checked.
companion check <companion.json> [--film <folder>] [--media <file>] [--audience <file>]
    The same checks, and writes nothing.
companion lint <companion.json>
    The manifest alone, without its film.
companion doctor [--baseline <file>] [--write-baseline <file>]
    What this host has and lacks. Changes nothing.
companion install --plan [--lock <version>]
    Prints what would be placed, and an identifier. Changes nothing.
companion install --plan-id <identifier> [--lock <version>]
    Runs that plan and no other. --lock with an earlier version goes back to it.
Every command takes --json.`;

const { values: o, positionals: [command, manifest] } = (() => {
  try {
    const text = { type: "string" }, yes = { type: "boolean" };
    return parseArgs({ allowPositionals: true, options: { film: text, media: text, audience: text, title: text, out: text, baseline: text, "write-baseline": text, lock: text, "plan-id": text, plan: yes, json: yes, help: yes } });
  } catch (e) { console.error(e.message); console.error(HELP); process.exit(2); }
})();
const print = (value, lines) => console.log(o.json ? JSON.stringify(value, null, 2) : lines.join("\n"));
const MARK = { passed: "passed", refused: "REFUSED", not_taken: "not taken" };
const rows = (results) => results.map((r) => `${r.code.padEnd(5)} ${MARK[r.state]}${r.state === "passed" ? "" : `: ${r.say.join("; ")}`}`);
const need = () => { if (!manifest) throw new Error(`companion ${command} <companion.json>`); if (!existsSync(manifest)) throw new Error(`${manifest} is not there`); return manifest; };

const commands = {
  async book() {
    const { folder, results } = await book(need(), o), page = join(folder, "book.html"), left = results.filter((r) => r.state === "not_taken");
    print({ folder, page, checks: results }, [`Built: ${page}`, `Open it: ${pathToFileURL(page).href}`, `Its source for Twine: ${join(folder, "book.twee")}`, `${results.length - left.length} checks passed.`, ...rows(left)]);
  },
  async check() {
    const { results } = await check(need(), o);
    print(results, rows(results));
    if (results.some((r) => r.state === "refused")) process.exitCode = 1;
  },
  lint() {
    const { text, manifest: m } = readManifest(need()), results = lint(text, m);
    print(results, rows(results));
    if (results.some((r) => r.state === "refused")) process.exitCode = 1;
  },
  async doctor() {
    if (o["write-baseline"]) {
      if (existsSync(o["write-baseline"])) throw new Error(`${o["write-baseline"]} is already there`);
      writeFileSync(o["write-baseline"], `${JSON.stringify({ schema: "miadi.companion-baseline/1", taken_at: new Date().toISOString(), files: belongings() }, null, 2)}\n`);
    }
    const found = await doctor(o);
    print(found, found.flatMap((r) => [`${r.code.padEnd(5)} ${{ ok: "has", differs: "DIFFERS", lacks: "lacks", not_looked: "not looked" }[r.state]}: ${r.say[0]}`, ...r.say.slice(1).map((line) => `      ${line}`)]));
    if (found.some((r) => r.state === "differs")) process.exitCode = 1;
  },
  install() {
    if (!o.plan && !o["plan-id"]) throw new Error("companion install --plan, then companion install --plan-id <identifier>");
    const p = plan(o.lock);
    if (o.plan) {
      const { toolchain, ...shown } = p;
      return print(shown, [`Lock ${p.lock}. In use now: ${p.in_use ?? "none"}.`, ...p.files.map((f) => `${f.there}: ${f.to}\n    ${f.what}, ${f.bytes} bytes, sha256 ${f.sha256}`), `last: ${p.lock_in_use}`,
        "Left alone: every other story format and every book of this host.", ...(p.may_write ? [] : ["This account cannot write there: the host's owner runs it."]), `To run this plan: companion install --plan-id ${p.plan_id}${o.lock ? ` --lock ${o.lock}` : ""}`]);
    }
    if (o["plan-id"] !== p.plan_id) throw new Refused([{ code: "plan", state: "refused", say: [`${o["plan-id"]} is not the plan of this host now, which is ${p.plan_id}. Read it again: companion install --plan`] }]);
    const address = install(p);
    print({ lock: p.lock, address }, [`Lock ${p.lock} is in use.`, "In Twine: the Twine menu, Story Formats, Add, and this address:", address]);
  },
};

if (!command || o.help) { console.log(HELP); process.exit(command || o.help ? 0 : 2); }
if (!commands[command]) { console.error(`companion has no command ${command}\n${HELP}`); process.exit(2); }
try { await commands[command](); } catch (e) {
  if (e instanceof Refused) { print(e.results, rows(e.results.filter((r) => r.state === "refused"))); process.exitCode = 1; } else { console.error(`companion ${command}: ${e.message}`); process.exitCode = 2; }
}
