// The beat kept beside a recording, as a wake tells it and as a commit takes it. The people and the takes are invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beatLines, beatRuns, beatShown, whileLooking } from "./beat-beside.mjs";
import { takeRecords } from "./land-files.mjs";

const root = mkdtempSync(join(tmpdir(), "beat-beside-"));
process.env.MIADI_MIA_COMPANION_STATE_DIR = join(root, "state");
const { formatWake } = await import("./mia-listen.mjs");
const folder = (take) => { const path = join(root, "captures", take); mkdirSync(path, { recursive: true }); return path; };
const part = (more, kept = {}) => ({ kind: "sung", from: 1, to: 9, by: "Orpheus", sure: true, bpm: 72, between: null, beatsPerBar: null, beats: [1, 2], downbeats: [], kept: { readings: {}, said: [], ...kept }, ...more });
const keep = (take, ...parts) => writeFileSync(join(folder(take), `${take}.beat.json`), JSON.stringify({ parts }));

test("a wake of a companion for music says each beat, whose it is and what is in doubt, the last change first", () => {
  assert.deepEqual(beatLines(root), []);
  keep("260101000001", part({}));
  keep("260101000002", part({ corrected: { by: "Ada", when: "2026-01-02T10:00:00.000Z" }, beatsPerBar: 3, between: [78, 84] }, { said: [{ did: "one", when: "2026-01-02T10:00:00.000Z" }] }));
  keep("260101000003", part({ by: "Beat This!", sure: false }), part({ from: 12, to: 20, sure: false }, { asked: "2026-01-01T10:00:00.000Z", said: [{ did: "other", when: "2026-01-01T10:00:00.000Z" }] }));
  const lines = beatLines(root).slice(1, -1);
  assert.deepEqual(lines, [
    "- take 260101000002: 72 beats a minute, between 78 and 84, in bars of 3 (Ada corrected or accepted it: it is their tempo)",
    "- take 260101000003, 1 to 9 s: 72 beats a minute (Beat This!'s, unsure, and nobody has said whether it is right)",
    "- take 260101000003, 12 to 20 s: 72 beats a minute (the person says that none of the beats found is right)",
    "- take 260101000001: 72 beats a minute (Orpheus's own, sure)",
  ]);
  const wake = (companion) => { writeFileSync(join(root, "conversation.json"), JSON.stringify({ schema: "miadi.companion-conversation.v1", id: "x", companion, people: [{ name: "Ada" }] })); return formatWake({ root, folder: "2026-01-01-episode-900-beat", number: 900, conversation: { ceremony: "x", companion }, home: root }, [], { rearm: false }); };
  assert.ok(wake("orpheus").includes(lines[0]));
  assert.ok(!wake("mia").includes(lines[0]), "a companion that reads words only is not told");
});

test("the record of a beat is committed with its take, and never the clicks, which hold a voice", () => {
  const take = "260101000001";
  writeFileSync(join(folder(take), `${take}.beat-0a1b2c3d.m4a`), "");
  writeFileSync(join(folder(take), `${take}.beat.run-1.json`), "{}");
  assert.deepEqual(takeRecords(root, take).map((path) => path.split("/").at(-1)), [`${take}.beat.json`]);
});

test("what is being looked for is said while its process runs, and a process that is gone is not", async () => {
  const take = "260101000003", at = folder(take);
  await whileLooking({ folder: at, name: take, state: "waiting", parts: [12] }, async (say) => {
    assert.deepEqual(beatShown(at, take).parts.map((one) => one.looking), [undefined, "waiting"]);
    say("looking");
    assert.equal(beatShown(at, take).parts[1].looking, "looking");
  });
  assert.deepEqual(beatRuns(at, take), []);
  writeFileSync(join(at, `${take}.beat.run-2.json`), JSON.stringify({ pid: 2 ** 22 + 1, started: "1", state: "looking", parts: [12] }));
  assert.deepEqual([beatRuns(at, take), beatShown(at, take).parts[1].looking], [[], undefined]);
});
