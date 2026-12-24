// node --test claude/mia-episode-companion/scripts/companion-drawings.test.mjs
// The drawings of a ceremony (jgwill/Miadi, rispecs/ceremony-drawings/SPEC.md; jgwill/Miadi#1197): one seat
// answers each mark, its answer stays in the ceremony, and a drawing brought in keeps where it came from.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const base = mkdtempSync(join(tmpdir(), "mia-drawings-"));
const LISTEN = fileURLToPath(new URL("./mia-listen.mjs", import.meta.url));
const DRAWINGS = fileURLToPath(new URL("./companion-drawings.mjs", import.meta.url));
// Hermetic, as mia-listen.test.mjs is: no live Miadi, hub, phone page, engine or pane.
Object.assign(process.env, {
  MIADI_ETC: "/nonexistent", MIADI_API_URL: "http://127.0.0.1:9", STATELOOM_BRIDGE_URL: "http://127.0.0.1:9", MIADI_PHONE_CAPTURE_PORT: "1",
  MIADI_MIA_DECIDE: "0", MIADI_KEEP_POSTED: "0", MIADI_SEAT_BOX: "0", MIADI_MIA_COMPANION_PERSON_NAME: "Ada",
  MIADI_MIA_COMPANION_STATE_DIR: join(base, "state"), MIADI_URL_BASE_INTERNAL: "https://miadi.example",
});
delete process.env.MIADI_MIA_COMPANION_CEREMONY;
// No value of the host these tests run on names a companion's node.
process.env.MIADI_ETC = "/nonexistent";
delete process.env.MIADI_ORPHEUS_PERSON;
delete process.env.SMCRAFT_BRIDGE_URL;

const { answererOf, answeredElsewhere, bringDrawing, drawingAt, drawingLines, listDrawings } = await import("./companion-drawings.mjs");
const { composeWake, findEpisode, findMark, readSteps, relatedCard, scanMarks } = await import("./mia-listen.mjs");

const EPISODE = "2026-01-01-episode-900-fixture";
const OTHER_EPISODE = "2026-01-02-episode-901-other";
const ROOT = "3ebb6644-0000-4000-8000-a75b3831ccb3";
const CIRCLE = "7f0c1a52-0a37-4a5e-9a39-3d8a4a1f2b11";
const ADA = { id: "node:human:a", name: "Ada", role: "person" };
const BEN = { id: "node:human:b", name: "Ben", role: "person" };
const machine = (name) => `${JSON.stringify({ settings: { name }, events: [], state: { name: "Root", states: [{ name: "Witnessing" }] } }, null, 2)}\n`;

let made = 0;
function chronicle() {
  const root = join(base, `chronicle-${++made}`);
  const episode = join(root, EPISODE);
  const opened = (door) => `# Opened\n\n**Opened:** 2026-01-01T10:00:00.000Z by Ada through ${door}\n`;
  for (const [folder, number] of [[EPISODE, 900], [OTHER_EPISODE, 901]]) {
    mkdirSync(join(root, folder, "diagrams"), { recursive: true });
    writeFileSync(join(root, folder, "episode.yaml"), `episode: ${number}\n`);
  }
  for (const [id, door] of [[ROOT, "https://m.example/api/chronicle/episodes/900/circle"], [CIRCLE, "https://m.example/api/ceremonies"]]) {
    mkdirSync(join(episode, "ceremonies", id), { recursive: true });
    writeFileSync(join(episode, "ceremonies", id, "notes.md"), opened(door));
  }
  writeFileSync(join(episode, "diagrams", "walk.smdf.json"), machine("The episode's walk"));
  return {
    root, episode,
    talk(id, at, people = [ADA], { ceremony = CIRCLE, companion = "mia", closed } = {}) {
      const dir = join(episode, "ceremonies", ceremony, "companion", `${id}-${companion}`);
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, "conversation.json"), JSON.stringify({ schema: "miadi.companion-conversation.v1", id: `${id}-${companion}`, companion, room: { kind: "episode", episode: EPISODE, ceremony }, people: people.map(({ id: who, name }) => ({ id: who, name })), at, ...(closed ? { closed_at: closed } : {}) }));
      return findEpisode(dir);
    },
    draw(rel, name, marks) {
      const dir = join(episode, rel);
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, `${name}.smdf.json`), machine(name));
      if (marks) writeFileSync(join(dir, `${name}.smdf.marks.json`), JSON.stringify({ doc: `${name}.smdf.json`, marks }));
    },
    seat: () => findEpisode(episode),
  };
}
const mark = (id, extra = {}) => ({ id, kind: "question", elements: ["state:Witnessing"], text: `about ${id}`, author: ADA, at: "2026-01-05T12:00:00.000Z", status: "open", ...extra });
const ids = (scan) => scan.marks.map((one) => one.id);

test("each mark of an episode is heard by one seat: the episode's own, or the companion of the ceremony that holds the drawing", () => {
  const c = chronicle();
  const mia = c.talk("2601050900", "2026-01-05T09:00:00.000Z");
  c.draw("diagrams", "plan", [mark("m-episode")]);
  c.draw(`ceremonies/${ROOT}/diagrams`, "threshold", [mark("m-root")]);
  c.draw(`ceremonies/${CIRCLE}/diagrams`, "weaver", [mark("m-circle")]);
  assert.deepEqual(ids(scanMarks(c.seat())), ["m-episode", "m-root"]);
  assert.deepEqual(ids(scanMarks(mia)), ["m-circle"]);
  assert.equal(scanMarks(mia).marks[0].drawing, `ceremonies/${CIRCLE}/diagrams/weaver.smdf.json`);
  assert.equal(scanMarks(mia).marks[0].doc, join(c.episode, "ceremonies", CIRCLE, "diagrams", "weaver.smdf.json"));
});

test("two conversations of one ceremony never answer the same mark, and one opened later takes over nothing", () => {
  const c = chronicle();
  const first = c.talk("2601050900", "2026-01-05T09:00:00.000Z", [BEN]);
  const hers = c.talk("2601051000", "2026-01-05T10:00:00.000Z", [ADA]);
  const all = [mark("m-ada"), mark("m-ben", { author: BEN }), mark("m-cy", { author: { id: "c", name: "Cy", role: "person" } })];
  c.draw(`ceremonies/${CIRCLE}/diagrams`, "weaver", all);
  assert.deepEqual(ids(scanMarks(hers)), ["m-ada"], "the one that names the person who marked");
  assert.deepEqual(ids(scanMarks(first)), ["m-ben", "m-cy"], "the oldest answers a person nobody is talking with");
  const later = c.talk("2601051300", "2026-01-05T13:00:00.000Z", [{ id: "c", name: "Cy" }]);
  assert.deepEqual(ids(scanMarks(later)), [], "Cy's mark was said before Cy's conversation opened");
  assert.deepEqual(ids(scanMarks(first)), ["m-ben", "m-cy"]);
  // Cy writes again on the mark: from then on it is with the companion Cy talks with.
  c.draw(`ceremonies/${CIRCLE}/diagrams`, "weaver", [all[0], all[1], { ...all[2], replies: [{ author: { id: "c", name: "Cy", role: "person" }, text: "and this?", at: "2026-01-05T14:00:00.000Z" }] }]);
  assert.deepEqual([first, hers, later].map((one) => ids(scanMarks(one))), [["m-ben"], ["m-ada"], ["m-cy"]]);
});

test("with no companion open in the ceremony a mark waits, and the first one opened there hears it for good", () => {
  const c = chronicle();
  c.talk("2601040900", "2026-01-04T09:00:00.000Z", [ADA], { closed: "2026-01-04T10:00:00.000Z" });
  c.draw(`ceremonies/${CIRCLE}/diagrams`, "weaver", [mark("m-1")]);
  assert.deepEqual(ids(scanMarks(c.seat())), [], "the episode's own seat does not answer for another ceremony");
  assert.match(answeredElsewhere(c.seat(), `ceremonies/${CIRCLE}/diagrams/weaver.smdf.json`, mark("m-1")), /none is open there/);
  const opened = c.talk("2601061000", "2026-01-06T10:00:00.000Z", [BEN]);
  const after = c.talk("2601061100", "2026-01-06T11:00:00.000Z", [ADA]);
  assert.deepEqual(ids(scanMarks(opened)), ["m-1"]);
  assert.deepEqual(ids(scanMarks(after)), [], "Ada's conversation opened second: Ben's companion may already be answering");
  assert.equal(answererOf(mark("m-1"), []), null);
});

test("reply --mark refuses a mark another seat answers, and names that seat", () => {
  const c = chronicle();
  const mia = c.talk("2601050900", "2026-01-05T09:00:00.000Z");
  c.draw("diagrams", "plan", [mark("m-episode")]);
  c.draw(`ceremonies/${CIRCLE}/diagrams`, "weaver", [mark("m-circle")]);
  const weaver = join(c.episode, "ceremonies", CIRCLE, "diagrams", "weaver.smdf.json");
  assert.equal(findMark(mia, "m-circle").doc, weaver);
  assert.equal(findMark(mia, "m-circle", "diagrams/weaver.smdf.json").doc, weaver);
  assert.throws(() => findMark(mia, "m-episode", "diagrams/plan.smdf.json"), /answered by the episode's own companion, not by this seat/);
  assert.throws(() => findMark(c.seat(), "m-circle", weaver), new RegExp(`answered by the companion of conversation 2601050900-mia, in ceremony ${CIRCLE}`));
  assert.throws(() => findMark(mia, "m-episode"), /no mark m-episode on the ceremony's drawings/);
});

test("diagrams/<file> in a conversation is its ceremony's drawing first, then the episode's; the episode's seat reads as before", () => {
  const c = chronicle();
  const mia = c.talk("2601050900", "2026-01-05T09:00:00.000Z");
  c.draw(`ceremonies/${CIRCLE}/diagrams`, "weaver", []);
  c.draw(`ceremonies/${CIRCLE}/diagrams`, "both", []);
  c.draw("diagrams", "both", []);
  const here = (file) => join(c.episode, "ceremonies", CIRCLE, "diagrams", file);
  assert.equal(drawingAt(mia, "diagrams/both.smdf.json"), here("both.smdf.json"));
  assert.equal(drawingAt(mia, "diagrams/walk.smdf.json"), join(c.episode, "diagrams", "walk.smdf.json"));
  assert.equal(drawingAt(c.seat(), "diagrams/both.smdf.json"), join(c.episode, "diagrams", "both.smdf.json"));
  const steps = join(c.root, "steps.json");
  writeFileSync(steps, JSON.stringify([{ say: "Here.", doc: "diagrams/weaver.smdf.json" }, { say: "And there.", doc: "./diagrams/walk.smdf.json" }]));
  assert.deepEqual(readSteps(steps, mia).map((step) => step.doc), [here("weaver.smdf.json"), join(c.episode, "diagrams", "walk.smdf.json")]);

  const env = { MIADI_URL_BASE_INTERNAL: "https://miadi.example/", MIADI_CHRONICLE_URL_BASE: "https://public.example/chronicle" };
  const card = { label: "The weaver", kind: "diagram", href: `https://miadi.example/ceremony/${CIRCLE}/drawings?diagram=weaver.smdf.json` };
  assert.deepEqual(relatedCard("The weaver=diagrams/weaver.smdf.json", mia, env, { audience: "public" }), card, "never the public address, whatever the episode's audience");
  assert.deepEqual(relatedCard(`The weaver=ceremonies/${CIRCLE}/diagrams/weaver.smdf.json`, c.seat(), env, { audience: "public" }), card);
  assert.equal(relatedCard("Walk=diagrams/walk.smdf.json", mia, env).href, `https://miadi.example/chronicle/${EPISODE}?diagram=walk.smdf.json`);
  assert.throws(() => relatedCard("Up=diagrams/../../x.smdf.json", mia, env), /no such file/);
});

test("a drawing is copied into the ceremony with its source and digest, and never replaces one", () => {
  const c = chronicle();
  const mia = c.talk("2601050900", "2026-01-05T09:00:00.000Z");
  writeFileSync(join(c.root, OTHER_EPISODE, "diagrams", "loom.erdf.json"), '{"settings":{"name":"Loom"},"entities":[]}\n');
  writeFileSync(join(c.root, OTHER_EPISODE, "diagrams", "loom.erdf.marks.json"), '{"marks":[]}');
  const brought = bringDrawing(mia, "miadi-chronicle://901/diagrams/loom.erdf.json", { at: new Date("2026-01-05T12:00:00.000Z") });
  const dir = join(c.episode, "ceremonies", CIRCLE, "diagrams");
  assert.deepEqual(readdirSync(dir).sort(), ["loom.erdf.json", "loom.erdf.origin.json"], "its marks stay with the source");
  assert.deepEqual(JSON.parse(readFileSync(join(dir, "loom.erdf.origin.json"), "utf8")), {
    schema: "miadi.drawing-origin.v1", source: `miadi-chronicle://${OTHER_EPISODE}/diagrams/loom.erdf.json`,
    sha256: brought.origin.sha256, copied_at: "2026-01-05T12:00:00.000Z", copied_by: { id: "mia", name: "Mia" },
  });
  assert.deepEqual(brought.files, [`ceremonies/${CIRCLE}/diagrams/loom.erdf.json`, `ceremonies/${CIRCLE}/diagrams/loom.erdf.origin.json`]);
  assert.equal(listDrawings(mia)[0].since, "same");

  writeFileSync(join(dir, "loom.erdf.json"), '{"settings":{"name":"Loom, developed"},"entities":[]}\n');
  assert.throws(() => bringDrawing(mia, "miadi-chronicle://901/diagrams/loom.erdf.json"), /already holds loom\.erdf\.json, and it is left as it is.*--as loom-2\.erdf\.json/);
  assert.match(readFileSync(join(dir, "loom.erdf.json"), "utf8"), /developed/);
  assert.equal(listDrawings(mia)[0].since, "same", "developing the copy is not a change of its source");
  writeFileSync(join(c.root, OTHER_EPISODE, "diagrams", "loom.erdf.json"), '{"settings":{"name":"Loom 2"},"entities":[]}\n');
  assert.equal(listDrawings(mia)[0].since, "changed");
  assert.equal(bringDrawing(mia, `miadi-chronicle://${OTHER_EPISODE}/diagrams/loom.erdf.json`, { as: "loom-2.erdf.json" }).file, "loom-2.erdf.json");

  const file = join(c.root, "made.sqdf.json");
  writeFileSync(file, '{"settings":{"name":"Made"},"participants":[]}');
  assert.equal(bringDrawing(mia, file).origin.source, `file:${file}`);
  assert.equal(bringDrawing(mia, "diagrams/walk.smdf.json").origin.source, `miadi-chronicle://${EPISODE}/diagrams/walk.smdf.json`);
  assert.equal(bringDrawing(c.seat(), "diagrams/walk.smdf.json").ceremony, ROOT, "the episode's own seat brings it into the root ceremony");
  for (const [bad, why] of [["miadi-chronicle://999/diagrams/x.smdf.json", /no episode 999/], ["rise://a/b/x.smdf.json", /is brought from/], [join(c.root, "none.smdf.json"), /no drawing at/], [join(c.episode, "episode.yaml"), /a drawing's file is/]]) {
    assert.throws(() => bringDrawing(mia, bad), why);
  }
  assert.throws(() => bringDrawing(mia, file, { as: "../up.sqdf.json" }), /a drawing's file is/);
  assert.throws(() => bringDrawing(mia, file, { as: "other.erdf.json" }), /keeps its kind/);
});

test("the wake of a conversation names the ceremony's drawings, their page and the command that brings one in, and never the stage", async () => {
  const c = chronicle();
  const mia = c.talk("2601050900", "2026-01-05T09:00:00.000Z");
  assert.match(drawingLines(mia).join("\n"), /This ceremony holds no drawing yet\.\nBring one in when they ask.*companion-drawings\.mjs" bring/);
  assert.deepEqual(drawingLines(c.seat()), [], "the episode's own wake is as before while its root ceremony holds none");
  bringDrawing(mia, "diagrams/walk.smdf.json");
  writeFileSync(join(c.episode, "ceremonies", CIRCLE, "diagrams", "walk.smdf.marks.json"), JSON.stringify({ marks: [mark("m-1")] }));
  const { wake } = await composeWake(mia, { settleMs: 0 });
  const text = readFileSync(wake.file, "utf8");
  assert.deepEqual(wake.marks, ["m-1"]);
  assert.match(text, /This is Ada marking a drawing of this ceremony\./);
  assert.match(text, new RegExp(`ceremonies/${CIRCLE}/diagrams/walk\\.smdf\\.json · The episode's walk · copied from miadi-chronicle://${EPISODE}/diagrams/walk\\.smdf\\.json, unchanged there since`));
  assert.match(text, new RegExp(`https://miadi\\.example/ceremony/${CIRCLE}/drawings`));
  assert.doesNotMatch(text, /stage control stop|clears the stage/, "a ceremony's drawing is not on the stage");
  assert.match(text, /one Bash call that answers each mark with its one act/);
});

test("the answer is written on the ceremony's mark in the name of its companion, and smcx and the hub are never told", async () => {
  const c = chronicle();
  const orpheus = c.talk("2601050900", "2026-01-05T09:00:00.000Z", [ADA], { companion: "orpheus" });
  c.draw(`ceremonies/${CIRCLE}/diagrams`, "weaver", [mark("m-1")]);
  const bin = join(c.root, "bin");
  mkdirSync(bin);
  writeFileSync(join(bin, "smcx"), `#!/bin/sh\necho called >> "${join(c.root, "smcx.log")}"\n`);
  chmodSync(join(bin, "smcx"), 0o755);
  const received = [];
  const server = createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    received.push(JSON.parse(body));
    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ success: true, id: "r-1", steps: 1, voiced: true }));
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const child = spawn(process.execPath, [LISTEN, "reply", "--mark", "m-1", "--episode", orpheus.root], {
    env: { HOME: process.env.HOME, PATH: `${bin}:/usr/bin:/bin`, MIADI_ETC: "/nonexistent", MIADI_API_URL: "http://127.0.0.1:9", STATELOOM_BRIDGE_URL: "http://127.0.0.1:9", MIADI_MIA_COMPANION_STATE_DIR: process.env.MIADI_MIA_COMPANION_STATE_DIR, MIADI_PHONE_CAPTURE_PORT: String(server.address().port) },
  });
  let said = "", failed = "";
  child.stdout.on("data", (chunk) => { said += chunk; });
  child.stderr.on("data", (chunk) => { failed += chunk; });
  child.stdin.end("It witnesses each session.\n");
  const status = await new Promise((done) => child.on("exit", done));
  server.close();
  assert.equal(status, 0, failed);
  assert.match(said, /answers mark m-1 on weaver\.smdf\.json, in its thread \(its page shows it while it is open\)/);
  assert.equal(existsSync(join(c.root, "smcx.log")), false);
  const doc = join(c.episode, "ceremonies", CIRCLE, "diagrams", "weaver.smdf.json");
  const kept = JSON.parse(readFileSync(doc.replace(/\.json$/, ".marks.json"), "utf8")).marks[0];
  assert.equal(kept.status, "answered");
  assert.deepEqual(kept.replies.map((one) => [one.author, one.text]), [[{ id: "orpheus", name: "Orpheus", role: "agent" }, "It witnesses each session."]]);
  assert.equal(received[0].episode, orpheus.folder, "the reply is the conversation's");
  assert.deepEqual([received[0].mark, received[0].steps[0].doc], [{ id: "m-1", doc }, doc]);
});

test("the command lists and brings, and says what to commit by name", () => {
  const c = chronicle();
  const mia = c.talk("2601050900", "2026-01-05T09:00:00.000Z");
  const run = (...args) => spawnSync(process.execPath, [DRAWINGS, ...args, "--episode", mia.root], { encoding: "utf8" });
  assert.match(run("list").stdout, /holds no drawing/);
  const brought = run("bring", "diagrams/walk.smdf.json");
  assert.equal(brought.status, 0, brought.stderr);
  assert.match(brought.stdout, new RegExp(`open it: https://miadi\\.example/ceremony/${CIRCLE}/drawings\\?diagram=walk\\.smdf\\.json`));
  const again = run("bring", "diagrams/walk.smdf.json");
  assert.deepEqual([again.status, /--as walk-2\.smdf\.json/.test(again.stderr)], [1, true]);
  assert.match(run("list").stdout, /walk\.smdf\.json · The episode's walk · copied from .*unchanged there since/);
});
