// node --test film.test.mjs
// No voice is asked for and no page is drawn here. FILM_DRAW=1 also draws the starting folder in Chrome.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { barsOf, captions, filmText, notInAFilm, sentenceStarts, sentences, timetable } from "./film.mjs";

const here = dirname(fileURLToPath(import.meta.url)), command = join(here, "film.mjs");
const run = (...args) => spawnSync(process.execPath, [command, ...args], { encoding: "utf8" });
const inFolder = (work) => { const folder = mkdtempSync(join(tmpdir(), "film-of-the-day-")); try { work(folder); } finally { rmSync(folder, { recursive: true, force: true }); } };

test("a version number and a name do not end a sentence", () => assert.deepEqual(sentences("Version 0.5.2 is out. Does it play? Yes."), ["Version 0.5.2 is out.", "Does it play?", "Yes."]));

// Five voices of the film of December 21 to 27, 2026: the letters of each sentence, the length, the silences measured in
// the voice, and the starts that were found by looking at each voice one by one. Its words stay in its episode.
const letters = (counts) => counts.map((n) => `${"a".repeat(n - 1)}.`).join(" ");
test("the sentences start where they were found by hand in the film of the week", () => {
  const measured = [
    [[66, 35, 40], 9.9, [[1.447, 1.759], [3.425, 3.596], [4.531, 4.757], [5.358, 5.502], [6.852, 7.079], [8.385, 8.517], [9.668, 9.845]], [4.76, 7.08]],
    [[29, 48, 48, 66], 12.591, [[1.694, 1.952], [3.006, 3.116], [3.396, 3.505], [3.914, 4.061], [4.912, 5.131], [6.353, 6.585], [8.382, 8.569], [12.406, 12.527]], [1.95, 5.13, 8.57]],
    [[82, 26, 46], 11.468, [[1.993, 2.093], [5.273, 5.588], [7.639, 7.908], [9.837, 10.045], [10.946, 11.048], [11.207, 11.401]], [5.59, 7.91]],
    [[87, 53], 9.352, [[.8, 1.13], [2.409, 2.515], [5.568, 5.785], [7.238, 7.392], [9.077, 9.3]], [5.78]],
    [[41, 30, 19], 7.445, [[.487, .793], [2.093, 2.283], [3.335, 3.542], [5.671, 5.839], [7.176, 7.384]], [3.54, 5.84]],
  ];
  for (const [counts, length, silences, starts] of measured) { const text = letters(counts), found = sentenceStarts(text, length, silences); assert.equal(found.length, starts.length, `${counts}`); found.forEach((at, i) => assert.ok(Math.abs(at - starts[i]) < .02, `${counts}: ${at} and ${starts[i]}`)); }
});

test("with too few silences there is one caption, and no invented time", () => {
  assert.equal(sentenceStarts("One. Two. Three.", 3, [[1, 1.2]]), null);
  const film = { bar_s: 2, scenes: [{ id: "S1", bars: 40, lead: 1, text: "One. Two." }] }, plan = timetable(film, { S1: { text: "One. Two.", seconds: 3 } });
  assert.match(captions(plan), /S1-1\n00:00:01\.000 --> 00:00:04\.000\nOne\. Two\.\n/);
  plan.scenes[0].starts = [1.5];
  assert.match(captions(plan), /00:00:01\.000 --> 00:00:02\.500\nOne\.\n\nS1-2\n00:00:02\.500 --> 00:00:04\.000\nTwo\./);
});

test("the timetable says what does not fit", () => {
  const film = { bar_s: 2, scenes: [{ id: "S1", bars: 2, lead: 1, text: "Now." }, { id: "S1", bars: 30, text: "Later." }] };
  const said = timetable(film, { S1: { text: "Now.", seconds: 3.5 } }).wrong.join("\n");
  assert.match(said, /S1: its voice ends 0\.50 s after the scene/); assert.match(said, /its words changed after it was spoken/); assert.match(said, /two scenes have one id/);
  assert.match(timetable({ bar_s: 2, scenes: [{ id: "S1", bars: 5 }] }, {}).wrong.join(), /lasts 10 s/);
});

test("the bars of a score are counted by voice, and its comments are not music", () => {
  assert.deepEqual(barsOf('X:1\nK:D\n%%score 1 2\nV:1 name="Harp"\n%%MIDI program 46\n% S1 | the question\nA2 "D|"d2 e2 | f6 |\nz6 |]\nV:2\nz6 | z6 |]\n'), { 1: 3, 2: 2 });
});

test("a private word in a film's texts is said", () => {
  assert.deepEqual(notInAFilm("film.json", "42 files came, and 5 went back, at 0:54, in version 0.5.2"), []);
  for (const [text, said] of [["write to someone@example.org", /an email address/], ["http://host.tail0000.ts.net:8443", /a host's address/], ["at 100.64.0.1", /an IP address/], [`ghp_${"a".repeat(36)}`, /a token/]]) assert.match(notInAFilm("stage.js", text).join(), said);
  assert.match(notInAFilm("stage.js", "a Name left out", ["name"]).join(), /leaves out/);
  const film = { title: "A week", never: ["a name"] }; assert.deepEqual(notInAFilm("film.json", filmText(film), film.never), []);
  assert.match(notInAFilm("film.json", filmText({ ...film, title: "A name" }), film.never).join(), /film\.json holds "a name"/);
});

test("a folder begins once, and a wrong command says so", () => inFolder((folder) => {
  assert.equal(run().status, 2); assert.equal(run("new", join(folder, "one")).status, 1);
  const made = run("new", join(folder, "one"), "--title", "L'été, en deux minutes"); assert.equal(made.status, 0, made.stderr);
  const film = JSON.parse(readFileSync(join(folder, "one", "film.json"), "utf8")); assert.equal(film.title, "L'été, en deux minutes"); assert.equal(film.name, "l-ete-en-deux-minutes");
  const again = run("new", join(folder, "one"), "--title", "Another"); assert.equal(again.status, 1); assert.match(again.stderr, /is not empty/);
  assert.match(run("plan", join(folder, "one")).stderr, /S1 has no voice yet/); assert.match(run("plan", folder).stderr, /has no film\.json/); assert.match(run("join", join(folder, "one")).stderr, /has no voice yet/);
  writeFileSync(join(folder, "one", "music", "film.abc"), "X:1\nK:D\nV:1\nz6 | z6 |]\n"); assert.match(run("music", join(folder, "one")).stderr, /voice 1 has 2 bars, and the film has 12/);
}));

// In place of the voice server: two sounds of one second with a silence between them, and a refusal for the word "refuse".
const STAND_IN = `#!/usr/bin/env node
const { spawnSync } = require("node:child_process"), { appendFileSync } = require("node:fs"), dir = process.env.STAND_IN; let held = "";
const send = (m) => process.stdout.write(JSON.stringify({ jsonrpc: "2.0", ...m }) + "\\n");
process.stdin.on("data", (c) => { held += c; for (let at; (at = held.indexOf("\\n")) >= 0; held = held.slice(at + 1)) { const m = JSON.parse(held.slice(0, at));
  if (m.id === 1) send({ id: 1, result: {} });
  if (m.id === 2) { const given = m.params.arguments; appendFileSync(dir + "/asked", given.text + "\\n"); if (/refuse/.test(given.text)) { send({ id: 2, result: { isError: true, content: [{ text: "no voice here" }] } }); continue; }
    const path = dir + "/" + process.pid + ".mp3"; spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "sine=440:d=1", "-f", "lavfi", "-i", "anullsrc=r=44100:cl=mono:d=0.5", "-f", "lavfi", "-i", "sine=440:d=1", "-filter_complex", "[0][1][2]concat=n=3:v=0:a=1", path]);
    send({ id: 2, result: { content: [{ text: JSON.stringify({ message: { id: "one", metadata: { voice: "stand-in" } }, playable: { path } }) }] } }); } } });
`;
const noFfmpeg = spawnSync("ffmpeg", ["-version"]).status !== 0;

test("only the words that changed are spoken, and a refusal is said", { skip: noFfmpeg }, () => inFolder((folder) => {
  const one = join(folder, "one"), path = join(one, "film.json"), voices = () => JSON.parse(readFileSync(join(one, "narration", "voices.json"), "utf8")), asked = () => (existsSync(join(folder, "asked")) ? readFileSync(join(folder, "asked"), "utf8").trim().split("\n") : []);
  writeFileSync(join(folder, "npx"), STAND_IN); chmodSync(join(folder, "npx"), 0o755); run("new", one, "--title", "A trial");
  const speak = (...args) => spawnSync(process.execPath, [command, "voice", one, ...args], { encoding: "utf8", env: { ...process.env, PATH: `${folder}:${process.env.PATH}`, STAND_IN: folder, TMUX_PANE: "" } });
  const write = (...texts) => { const film = JSON.parse(readFileSync(path, "utf8")); film.scenes.forEach((s, i) => { s.text = texts[i]; }); writeFileSync(path, JSON.stringify(film)); };
  write("One thing. Another.", "A third thing. A fourth."); const first = speak(); assert.equal(first.status, 0, first.stderr);
  assert.equal(asked().length, 2); assert.ok(Math.abs(voices().S1.starts[0] - 1.5) < .1, JSON.stringify(voices().S1)); assert.ok(existsSync(join(one, "narration", "S2.mp3")));
  write("One thing. Another.", "A fifth thing. A fourth."); assert.equal(speak().status, 0); assert.deepEqual(asked().slice(2), ["A fifth thing. A fourth."]);
  assert.match(speak().stdout, /every scene is spoken/); assert.equal(asked().length, 3); assert.match(speak("S7").stderr, /no scene is named S7/);
  write("One thing. Another.", "Please refuse. Now."); const refused = speak(); assert.equal(refused.status, 1); assert.match(refused.stderr, /no voice here/); assert.equal(voices().S2.text, "A fifth thing. A fourth.");
}));

test("called through a link, the command still answers", () => inFolder((folder) => { symlinkSync(command, join(folder, "film")); assert.equal(spawnSync(process.execPath, [join(folder, "film")]).status, 2); }));

test("the starting folder draws", { skip: !process.env.FILM_DRAW }, () => inFolder((folder) => {
  const one = join(folder, "one"); assert.equal(run("new", one, "--title", "A trial").status, 0);
  const path = join(one, "film.json"), film = JSON.parse(readFileSync(path, "utf8")); film.scenes.forEach((s) => { delete s.text; s.bars = 14; }); writeFileSync(path, JSON.stringify(film));
  const drawn = run("stills", one, "10,40"); assert.equal(drawn.status, 0, drawn.stderr); assert.match(drawn.stdout, /sheet\.jpg/);
  writeFileSync(join(one, "stage.js"), 'scene("S1", () => () => {});'); assert.match(run("stills", one, "10").stderr, /stage\.js draws no S2|draws no S2/);
}));
