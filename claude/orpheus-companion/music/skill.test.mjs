// The commands of the beat that Orpheus's skill gives, run as they are written there on a synthetic recording, with a stand-in for
// jamai-core. A command that the tool no longer takes would leave the seat without a beat, and nothing else would say so.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, renameSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { bare, dir, loose, none, skip, standIn } from "./stand-in.mjs";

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
