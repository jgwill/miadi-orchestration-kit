// node --test claude/mia-episode-companion/scripts/land-files.test.mjs
// A stub stands for inquiry-weave: it writes down what it was asked. The landing itself is tested where it lives,
// in jgwill/Miadi (packages/inquiry-weave/test).
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { canLand, landFiles, takeRecords } from "./land-files.mjs";

const TAKE = "260101000002";

function stub({ knows = true, code = 0 } = {}) {
  const base = mkdtempSync(join(tmpdir(), "land-files-"));
  const calls = join(base, "calls.jsonl");
  const bin = join(base, "inquiry-weave");
  writeFileSync(bin, `#!${process.execPath}
if (process.argv[2] === "--help") { console.log(${JSON.stringify(knows ? "  land-files --door <who> --subject <text> -- <file>..." : "  verify <episode>")}); process.exit(0); }
require("node:fs").appendFileSync(${JSON.stringify(calls)}, JSON.stringify(process.argv.slice(2)) + "\\n");
console.log("kept as owed");
process.exit(${code});
`, { mode: 0o755 });
  return { base, bin, asked: () => (existsSync(calls) ? readFileSync(calls, "utf8").trim().split("\n").map((line) => JSON.parse(line)) : []) };
}

async function until(ready) {
  for (let i = 0; i < 300 && !ready(); i++) await new Promise((done) => setTimeout(done, 100));
  assert.ok(ready(), "what was waited for happened");
}

const after = (call) => call.slice(call.indexOf("--") + 1);
const option = (call, name) => call[call.indexOf(name) + 1];

test("files are handed over by name, once each, with who wrote them, and the caller hears how it ended", async () => {
  const s = stub({ code: 1 });
  const ended = [];
  const env = { ...process.env, MIADI_LAND_FILES: s.bin };
  const files = [join(s.base, "a.json"), join(s.base, "-b.json"), join(s.base, "a.json")];
  assert.equal(landFiles(files, { door: "phone service", subject: "Store a take", by: "Mia", root: s.base, env, onEnd: (...how) => ended.push(how) }), true);
  await until(() => ended.length);
  const [call] = s.asked();
  assert.equal(call[0], "land-files");
  assert.deepEqual(after(call), [join(s.base, "a.json"), join(s.base, "-b.json")]);
  assert.deepEqual(["--chronicle-root", "--door", "--subject", "--by"].map((name) => option(call, name)), [s.base, "phone service", "Store a take", "Mia"]);
  assert.deepEqual(ended, [[1, "kept as owed"]]);
});

test("nothing is handed over where the command is absent, too old, turned off, or no file is named", () => {
  const old = stub({ knows: false });
  const good = stub();
  const root = good.base;
  for (const command of [join(root, "no-such-command"), old.bin, "off"]) {
    const env = { ...process.env, MIADI_LAND_FILES: command };
    assert.equal(canLand(env), false, command);
    assert.equal(landFiles([join(root, "a.json")], { door: "d", subject: "s", root, env }), false, command);
  }
  assert.equal(landFiles([], { door: "d", subject: "s", root, env: { ...process.env, MIADI_LAND_FILES: good.bin } }), false);
  assert.deepEqual([...old.asked(), ...good.asked()], []);
});

function take(root, id = TAKE) {
  const dir = join(root, "captures", id);
  mkdirSync(join(dir, "pictures"), { recursive: true });
  for (const name of ["capture.json", "transcription.json", `transcription_${id}_EN.txt`, "purpose.json", "recovery.json", "canvas.json", "transcript-error.json", `${id}.m4a`, "notes.txt"]) writeFileSync(join(dir, name), "{}");
  writeFileSync(join(dir, "pictures", "1.png"), "png");
  writeFileSync(join(dir, "pictures", "2.png"), "png");
  writeFileSync(join(dir, "message.json"), JSON.stringify({ payload: { text: "Look.", pictures: [{ path: "pictures/1.png" }] } }));
}

test("a take's records are its text and the pictures its message names, never the recording", () => {
  const { base } = stub();
  take(base);
  assert.deepEqual(takeRecords(base, TAKE), [
    "canvas.json", "capture.json", "message.json", "purpose.json", "recovery.json", "transcription.json", `transcription_${TAKE}_EN.txt`, "pictures/1.png",
  ].map((name) => `captures/${TAKE}/${name}`));
  assert.deepEqual(takeRecords(base, "260101000009"), [], "a take that is not there has none");
});
