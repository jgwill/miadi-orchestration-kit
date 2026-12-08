#!/usr/bin/env node
// Checks teams/teams.json against the medicine wheel's vocabularies the kit pins
// (jgwill/miadi-orchestration-kit#215). The kit depends on the wheel as data, one way:
// teams name their kinds of work and their seats' roles in the wheel's terms.
//
//   node scripts/check-teams-wheel.mjs            check the pin and every team
//   node scripts/check-teams-wheel.mjs --json     the same, as JSON
//   node scripts/check-teams-wheel.mjs --latest   also say whether the registry has a newer ontology-core
//
// Exit 0: every name is in the pinned vocabularies. Exit 1: a name or the pin is wrong.
// A team with no kind of work is reported, not refused: the wheel has no kind for that work yet.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = new Set(process.argv.slice(2));
const teamsFile = process.env.MIADI_TEAMS_FILE || join(root, "teams", "teams.json");
const teams = JSON.parse(readFileSync(teamsFile, "utf8"));
const errors = [];
const unnamed = [];

const pin = teams.wheel;
if (!pin || typeof pin.version !== "string" || typeof pin.vocabularies !== "string") {
  errors.push("teams.json has no wheel pin: { package, version, vocabularies }");
}

const vocab = (name) => {
  const file = join(root, pin?.vocabularies ?? "teams/wheel/vocabularies", `${name}.json`);
  try {
    const v = JSON.parse(readFileSync(file, "utf8"));
    if (pin && v.version !== pin.version) errors.push(`${name}.json is version ${v.version}, the pin says ${pin.version}`);
    if (pin && v.package !== pin.package) errors.push(`${name}.json comes from ${v.package}, the pin says ${pin.package}`);
    return new Set(v.entries.map((e) => e.name));
  } catch (e) {
    errors.push(`cannot read ${file}: ${e.message}`);
    return new Set();
  }
};
const workKinds = vocab("work-kinds");
const roles = vocab("participation-roles");

for (const t of teams.teams ?? []) {
  if (!Array.isArray(t.work_kinds)) errors.push(`${t.id}: work_kinds is missing`);
  if (!Array.isArray(t.roles) || t.roles.length === 0) errors.push(`${t.id}: roles is missing or empty`);
  for (const k of t.work_kinds ?? []) if (!workKinds.has(k)) errors.push(`${t.id}: work kind "${k}" is not in the wheel's work-kinds ${pin?.version}`);
  for (const r of t.roles ?? []) if (!roles.has(r)) errors.push(`${t.id}: role "${r}" is not in the wheel's participation-roles ${pin?.version}`);
  if (Array.isArray(t.work_kinds) && t.work_kinds.length === 0) unnamed.push(`${t.id} ${t.name}`);
}

let latest = null;
if (args.has("--latest") && pin?.package) {
  try {
    const res = await fetch(`https://registry.npmjs.org/${pin.package.replace("/", "%2F")}`);
    latest = (await res.json())["dist-tags"]?.latest ?? null;
  } catch (e) {
    latest = `unreachable: ${e.message}`;
  }
}

if (args.has("--json")) {
  console.log(JSON.stringify({ ok: errors.length === 0, pin, latest, errors, teams_without_work_kind: unnamed }, null, 2));
} else {
  console.log(`wheel pin: ${pin?.package ?? "?"} ${pin?.version ?? "?"}${latest ? ` (registry latest: ${latest})` : ""}`);
  console.log(`work kinds: ${[...workKinds].join(", ") || "none"} · roles: ${[...roles].join(", ") || "none"}`);
  console.log(`teams checked: ${(teams.teams ?? []).length}`);
  if (unnamed.length) console.log(`no kind of work in the wheel yet: ${unnamed.join("; ")}`);
  for (const e of errors) console.log(`ERROR ${e}`);
  console.log(errors.length ? "FAIL" : "OK");
}
process.exit(errors.length ? 1 : 0);
