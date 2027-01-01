// The commands of the beat, and those that ask JamAI's tools for something else, run as Orpheus's skill writes them, on a synthetic
// recording and invented files, with a stand-in for jamai-core. A command that the tool no longer takes would leave the seat without
// an answer, and nothing else would say so.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { bare, dir, loose, midiFile, none, rhythm, skip, standIn } from "./stand-in.mjs";

const PLUGIN = fileURLToPath(new URL("..", import.meta.url)), SKILL = readFileSync(join(PLUGIN, "skills/orpheus-companion/SKILL.md"), "utf8");
const commands = [...SKILL.matchAll(/^node "\$\{CLAUDE_PLUGIN_ROOT\}\/music\/music\.mjs" (beat .*)$/gm)].map(([, words]) => words);

test("each command of the beat in the skill does what the skill says", { skip }, () => {
  assert.deepEqual(commands.map((one) => one.replace(/^beat \S+ ?/, "")), ["", "--other", "--touch half --by <name>"]);
  const take = "260101000001", folder = join(dir, "skill", "captures", take), server = standIn("skill", `(tool, { json_out }) => {
    writeFileSync(json_out, JSON.stringify({ beats: [0, 0.6, 1.2, 1.8, 2.4, 3], downbeats: [], bpm: 100, first_bar_s: null, beats_per_bar_median: null, warnings: ["no_downbeats"] }));
    return { content: [{ type: "text", text: "read" }] };
  }`);
  mkdirSync(folder, { recursive: true });
  loose(join(folder, "sound.wav")); renameSync(join(folder, "sound.wav"), join(folder, `${take}.wav`));
  const said = commands.map((one) => {
    const words = one.replaceAll("<take>", take).replace(".m4a", ".wav").replace("<name>", "Ada").split(" ");
    const ran = spawnSync(process.execPath, [join(PLUGIN, "music/music.mjs"), ...words], { cwd: join(dir, "skill"), encoding: "utf8", env: { ...none, PATH: `${bare}:${server.root}` } });
    assert.equal(ran.status, 0, `${one}: ${ran.stderr}`);
    return ran.stdout;
  });
  // the words that the skill tells Orpheus to look for
  assert.match(said[0], /Read by Orpheus, unsure\./);
  assert.match(said[1], /100 beats a minute\.[^]*Read by Beat This!, through jamai-core 9\.8\.7, unsure\.\n {2}\? it does not know where a bar begins/);
  assert.match(said[2], /50 beats a minute\.[^]*Ada settled it on /);
});

test("the commands for a MIDI file, a card and a rhythm do what the skill says", { skip }, () => {
  const lines = [...SKILL.matchAll(/^node "\$\{CLAUDE_PLUGIN_ROOT\}\/music\/music\.mjs" (?:notes|card|stems) .*$/gm)].map(([line]) => line);
  assert.equal(lines.length, 5);
  const home = join(dir, "skill-studio"), piece = join(home, "pieces", "a-river"), made = join(home, "made");
  mkdirSync(piece, { recursive: true }); mkdirSync(made);
  writeFileSync(join(home, "river.mid"), midiFile([{ name: "Reed", notes: [[0, 480, 70]] }]));
  writeFileSync(join(piece, "v6.mp3"), "a sound");
  writeFileSync(join(made, "night.json"), /`(\{"bpm".*\})`/.exec(SKILL)[1]); // the arrangement that the skill gives as its example
  const server = standIn("skill-studio-server", `(tool, given) => {
    const fs = require("node:fs"), say = (text) => ({ content: [{ type: "text", text }] });
    if (tool === "jamai_midi_notes") return say("## piste 0 — 1 note(s)\\n           0   0.000  1.000   0    70    la#4    ^A   80");
    if (tool === "jamai_stems") return (${rhythm})(tool, given);
    const card = given.folder + "/composition.json";
    if (given.action === "new") fs.writeFileSync(card, JSON.stringify({ title: given.title, key: given.key, bpm: given.bpm, clips: [] }));
    if (given.action === "add") { const now = JSON.parse(fs.readFileSync(card)); now.clips.push({ filename: given.file, label: given.label }); fs.writeFileSync(card, JSON.stringify(now)); }
    return say("(no output)");
  }`);
  const run = (line) => {
    const words = line.replace("<file.mid>", "river.mid").replace("<folder>", "pieces/a-river").replace("<title>", "A river").replace("<key>", "Gm").replace("<number>", "100").replace("<file>", "v6.mp3").replace("<name>", line.includes(" stems ") ? "night" : "Ada");
    assert.doesNotMatch(words, /<\w/, "every blank is filled");
    const ran = spawnSync("/bin/sh", ["-c", words], { cwd: home, encoding: "utf8", env: { ...none, CLAUDE_PLUGIN_ROOT: PLUGIN, PATH: `${bare}:${server.root}` } });
    assert.equal(ran.status, 0, `${words}: ${ran.stderr}`);
    return ran.stdout;
  };
  const [notes, check, begun, added, stems] = [lines[0], ...lines.slice(1)].map(run);
  assert.match(notes, /Orpheus counts the same\.[^]*A black key is named as a sharp[^]*A#4$/m);
  assert.match(check, /^Nothing was written/);
  assert.match(begun, /^A card was begun\.[^]*"A river", key "Gm", tempo 100, 0 files/);
  assert.match(added, /"v6\.mp3": "version 6, Orpheus, from version 5 by Ada"/);
  assert.match(stems, /^To hear it: .*\/made\/night\/beat\.mp3$/m);
  assert.ok(existsSync(join(made, "night", "beat.mp3")));
});
