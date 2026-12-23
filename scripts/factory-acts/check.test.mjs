import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { actsTable, check, filesOfBoxes, placeOf } from "./check.mjs";
import { loadActs, reasonOf } from "./table.mjs";

const KIT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const SPEC = "rispecs/server-and-client-agents";
const DOC = `${SPEC}/09-specify-each-act-has-a-door.md`;

/** A copy of the files the check reads, so a test can take one away. */
function copy(t) {
  const kit = mkdtempSync(join(tmpdir(), "factory-acts-"));
  t.after(() => rmSync(kit, { recursive: true, force: true }));
  for (const path of [SPEC, "skills/factory-acts", "skills/chronicle-episode", "skills/miadi-run", "skills/tide-schedule", "scripts", "teams", ".claude-plugin", "claude/miadi-chronicle-episode-kit", "claude/miadi-session-observability", "claude/mia-episode-companion/scripts", "claude/miadi-film/scripts", "packages/miadi/deb/miadi/DEBIAN", "packages/miadi/deb/miadi-kit/usr", "packages/miadi/deb/miadi-config"])
    cpSync(join(KIT, path), join(kit, path), { recursive: true, verbatimSymlinks: true });
  return kit;
}

test("every act and every box of the drawings has its file in this repository", async () => {
  const { gone } = await check();
  assert.deepEqual(gone, []);
});

test("a file taken away is said, with the act or the box that names it", async (t) => {
  const kit = copy(t);
  assert.deepEqual((await check({ kit })).gone, [], "the copy starts whole");
  rmSync(join(kit, "teams/launches.json"));
  const { gone } = await check({ kit });
  assert.ok(gone.some((line) => line.includes("the box LaunchAlias") && line.includes("teams/launches.json")), gone.join("\n"));
});

test("a box with no row, a row with no box, and a table left behind are each said", async (t) => {
  const kit = copy(t);
  const doc = readFileSync(join(kit, DOC), "utf8");
  writeFileSync(join(kit, DOC), doc.replace("| `Host` |", "| `Machine` |"));
  const skill = join(kit, "skills/factory-acts/SKILL.md");
  writeFileSync(skill, readFileSync(skill, "utf8").replace("`chronicle_person`", "`somebody`"));
  const { gone } = await check({ kit });
  assert.ok(gone.some((line) => line.startsWith("the box Host")));
  assert.ok(gone.some((line) => line.includes("names a box Machine")));
  assert.ok(gone.some((line) => line.includes("does not show acts.json as it is")));
});

test("a file of another repository is not checked without its checkout", () => {
  assert.equal(placeOf("jgwill/Miadi:lib/identity.ts", { kit: "/kit" }), null);
  assert.equal(placeOf("jgwill/Miadi:lib/identity.ts", { kit: "/kit", miadi: "/miadi" }), "/miadi/lib/identity.ts");
  assert.equal(placeOf("teams/launches.json", { kit: "/kit" }), "/kit/teams/launches.json");
});

test("only the implementation table gives the files of a box", () => {
  const rows = filesOfBoxes("| `Out` | `x` | y |\n## What is implemented\n| `Host` | `a/b`, `c` | said |\n## After\n| `Late` | `z` | y |\n");
  assert.deepEqual([...rows], [["Host", ["a/b", "c"]]]);
});

test("an act without a door says why, and a door says why it was not used", () => {
  assert.match(actsTable([{ says: "remove", on_purpose: "a person decides" }]), /\| remove \| none: a person decides \|  \|/);
  const person = loadActs().find((act) => act.id === "person-find");
  const at = "2027-01-01T00:00:00Z";
  assert.equal(reasonOf(person, { plugins: [] }, at), "not listed: the session had no plugin that carries it");
  assert.equal(reasonOf(person, { plugins: ["miadi-chronicle-episode-kit"], tools: {} }, at), "listed, and never called");
  assert.equal(reasonOf(person, {}, "2026-12-01T00:00:00Z"), "the door did not exist yet");
});
