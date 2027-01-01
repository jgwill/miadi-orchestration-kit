// The door to jamai-core and what Orpheus says of its chords. A stand-in server answers in most tests. The last one asks the
// real jamai-mcp when this host has it. Synthetic sound and a score written for the test only, never a person's recording.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chordsOf, keyOfBoth } from "./chords.mjs";
import { TOOLS, findJamai, openJamai } from "./jamai.mjs";
import { beatsOf } from "./recording.mjs";
import { bare, dir, none, own, says, skip, standIn, tune, which } from "./stand-in.mjs";

const TOOL = fileURLToPath(new URL("music.mjs", import.meta.url));

test("the door looks on the PATH first, then in the folder the host names, in the environment or in miadi.env", () => {
  const path = standIn("path", says("")), named = standIn("named", says(""), { folder: "mcp" }), host = mkdtempSync(join(dir, "host-"));
  writeFileSync(join(host, "miadi.env"), `MIADI_JAMAI_CORE_ROOT="${named.root}"\n`);
  assert.equal(findJamai(none), null);
  assert.deepEqual(findJamai({ ...none, PATH: `${bare}:${path.root}`, MIADI_JAMAI_CORE_ROOT: named.root }), { command: path.file, root: null });
  assert.deepEqual(findJamai({ ...none, MIADI_JAMAI_CORE_ROOT: named.root }), { command: named.file, root: named.root });
  assert.deepEqual(findJamai({ ...none, MIADI_ETC: host }), { command: named.file, root: named.root });
  assert.equal(findJamai({ ...none, MIADI_JAMAI_CORE_ROOT: bare }), null, "a folder without it is not one");
});

test("the door gives a tool's text and the version, and refuses a tool that is not in its list before asking for it", async () => {
  const server = standIn("good", says("three chords")), jamai = await openJamai({ env: { ...none, PATH: `${bare}:${server.root}` } });
  try {
    assert.equal(jamai.version, "9.8.7");
    assert.equal(await jamai.call("jamai_chords_audio", { path: "x.wav" }), "three chords");
    for (const tool of ["jamai_publish_melody", "musescore_live", "jamai_separate"]) await assert.rejects(jamai.call(tool, {}), /not one of the tools Orpheus calls/);
  } finally { jamai.end(); }
  assert.deepEqual(server.asked().map(({ method, params }) => params?.name ?? method), ["initialize", "notifications/initialized", "tools/list", "jamai_chords_audio"]);
  assert.deepEqual([...TOOLS], ["jamai_chords_audio", "jamai_beats", "jamai_midi_notes", "jamai_composition", "jamai_stems"]);
});

test("a tool that this jamai-core does not have is said in one sentence, and is not asked for", async () => {
  const server = standIn("older", says("never"), { tools: ["jamai_chords_audio"] }), jamai = await openJamai({ env: { ...none, PATH: `${bare}:${server.root}` } });
  try { await assert.rejects(jamai.call("jamai_beats", {}), /^Error: the jamai-core of this host has no jamai_beats: it is version 9\.8\.7$/); } finally { jamai.end(); }
  assert.ok(!server.asked().some(({ method }) => method === "tools/call"));
});

test("no token of the host reaches jamai-mcp: it gets its PATH, the home, the language and nothing else", async () => {
  const server = standIn("env", says("")), PATH = `${bare}:${server.root}`;
  const jamai = await openJamai({ env: { ...none, PATH, HOME: "/home/somebody", LANG: "C.UTF-8", LC_ALL: "", LC_CTYPE: "C.UTF-8", MIADI_API_TOKEN: "secret", GITHUB_TOKEN: "secret", ANTHROPIC_API_KEY: "secret" } });
  jamai.end();
  const { PATH: path, ...rest } = server.env();
  assert.ok(path.endsWith(PATH));
  assert.deepEqual(rest, { HOME: "/home/somebody", LANG: "C.UTF-8", LC_CTYPE: "C.UTF-8", PYTHONDONTWRITEBYTECODE: "1" });
});

test("each way the door can fail is one sentence, and none of them waits for ever", async () => {
  await assert.rejects(openJamai({ env: none }), /^Error: jamai-core is not on this host: [^\n]*MIADI_JAMAI_CORE_ROOT[^\n]*$/);
  const open = (name, answer, more) => openJamai({ env: { ...none, PATH: `${bare}:${standIn(name, answer).root}` }, ...more });
  for (const [name, answer, expected, more] of [
    ["fails", says("Traceback\n  File x\nModuleNotFoundError: No module named 'numpy'\nexit code 1", true), /^Error: jamai_chords_audio: ModuleNotFoundError: No module named 'numpy', exit code 1$/],
    ["advises", says("a report\n  ✗ jamai-beats.py needs torch, which this Python does not have.\n    Install the listening libraries once:   jamai listen-setup\nexit code 3", true), /^Error: jamai_chords_audio: jamai-beats\.py needs torch, which this Python does not have$/],
    ["dies", "() => process.exit(3)", /ended before it answered \(exit 3\)/],
    ["hangs", "() => null", /did not answer in 5 s/, { seconds: 5 }],
  ]) {
    const jamai = await open(name, answer, more);
    try { await assert.rejects(jamai.call("jamai_chords_audio", {}), expected); } finally { jamai.end(); }
  }
  const slow = await open("slow", "() => null");
  try { await assert.rejects(slow.call("jamai_beats", {}, { seconds: 1 }), /did not answer in 1 s/, "a call has its own limit"); } finally { slow.end(); }
  const broken = join(dir, "broken");
  mkdirSync(broken); writeFileSync(join(broken, "jamai-mcp"), "#!/no/such/program\n", { mode: 0o755 });
  await assert.rejects(openJamai({ env: { ...none, PATH: broken } }), /did not start|ended before it answered/);
});

const read = (t, d, chord, more = {}) => ({ t, d, n: d, chord, force: 0.2, bass: "E", extension: null, ...more });
const G2 = 43, note = (midi, at, seconds) => ({ note: "x", midi, at, seconds });

test("a chord keeps its root and its third apart, each with its own doubt, and no bass is given", () => {
  const chords = [
    read(0, 2, "Gm"), // Orpheus hears the B flat: certain
    read(2, 2, "G"), // the B can be an overtone: only jamai-core has it
    read(4, 2, "G", { force: 0.029 }), // Orpheus hears the B flat
    read(6, 1, null, { force: null }),
    read(7, 3, "A", { extension: "Asus4" }),
    read(10, 3, "D7", { force: 0.03, extension: "D7" }),
  ];
  const sounds = [note(G2, 0, 1), note(G2 + 3, 1, 0.5), note(G2 + 4, 1.5, 0.2), note(G2, 2, 2), note(G2 + 15, 4.5, 0.5), note(45, 7, 3), note(42, 10, 1)];
  assert.deepEqual(chordsOf({ chords }, sounds), [
    { at: 0, seconds: 2, chord: "Gm", root: "G", third: "minor" },
    { at: 2, seconds: 2, chord: "G", root: "G", third: "major", unsure: { third: "only jamai-core hears it" } },
    { at: 4, seconds: 2, chord: "G", root: "G", third: "major", unsure: { root: "another root is nearly as strong", third: "Orpheus hears the minor one" } },
    { at: 7, seconds: 3, chord: "A", root: "A", third: null, perhaps: "Asus4", unsure: { third: "none was heard" } },
    { at: 10, seconds: 3, chord: "D7", root: "D", third: "major", perhaps: "D7" },
  ]);
});

test("a root is in doubt over one beat and not where Orpheus names no pitch, and a third is never surer than its root", () => {
  const sounds = [note(G2 + 3, 0, 1), note(G2 + 3, 1, 2), { hit: "low", at: 3, seconds: 2 }];
  assert.deepEqual(chordsOf({ chords: [read(0, 1, "Gm"), read(1, 2, "Gm", { force: 0 }), read(3, 2, "Gm")] }, sounds).map((one) => one.unsure), [
    { root: "it lasts one beat", third: "it depends on the root" },
    { root: "another root is nearly as strong", third: "it depends on the root" },
    { third: "only jamai-core hears it" },
  ]);
});

test("no chord is named where Orpheus hears silence around a hit, and one is where it hears no pitch in a full sound", () => {
  const chords = [read(0, 2, "Em"), read(2, 2, "Em"), read(4, 2, "Em")];
  const sounds = [{ hit: "low", at: 0, seconds: 0.7 }, { hit: "low", at: 2, seconds: 1.9 }, note(40, 4, 0.3)];
  assert.deepEqual(chordsOf({ chords }, sounds).map((one) => one.at), [2, 4]);
});

test("E flat and B flat are written as flats, in a chord and a key", () => {
  assert.deepEqual(chordsOf({ chords: [read(0, 2, "D#", { extension: "D#maj7" })] }, [note(G2, 0, 2)]), [{ at: 0, seconds: 2, chord: "Eb", root: "Eb", third: "major", perhaps: "Ebmaj7" }]);
  const { key, readings } = keyOfBoth({ key: "A# major", confidence: 80 }, { key: "A# major", key_krumhansl: [], key_from_chords: [] });
  assert.deepEqual([key, readings.map((by) => by.key)], ["Bb major", ["Bb major", "Bb major"]]);
});

test("a key is named only when the two readings agree, and both readings are kept", () => {
  const own = { key: "G minor", confidence: 77 }, read = (key, ...functions) => ({ key, key_krumhansl: [["G minor", 0.8]], key_from_chords: functions.map((name) => [name, 0.5, 0]) });
  assert.deepEqual(keyOfBoth(own, read("G minor", "G minor")), { ...own, readings: [{ by: "Orpheus", ...own }, { by: "jamai-core", key: "G minor" }] });
  assert.deepEqual(keyOfBoth({ key: "G major", confidence: 67 }, read("G minor", "G minor")).key, null);
  assert.deepEqual(keyOfBoth(own, read(null, "C minor", "G minor")), { key: null, readings: [{ by: "Orpheus", ...own }, { by: "jamai-core", key: null, between: ["G minor", "C minor"] }] });
  assert.deepEqual(keyOfBoth(null, read(null)).key, null, "two readings that give none do not agree on one");
});

test("the beat goes to jamai-core from the start of the part to its end, in seconds of the recording", () => {
  assert.deepEqual(beatsOf({ from: 4, to: 6, tempo: { readings: [{ bpm: 90 }, { bpm: 180 }] } }), { bpm: 90, beats: [4, 4.667, 5.333] });
  assert.equal(beatsOf({ from: 0, to: 3, tempo: null }), null);
});

const hear = (env, ...args) => spawnSync(process.execPath, [TOOL, "hear", ...args], { encoding: "utf8", env });

test("without jamai-core, hear gives the notes and the key as before, and says in one sentence why there are no chords", { skip }, () => {
  const file = tune(join(dir, "without.wav")), answer = hear(none, file, "--json");
  assert.equal(answer.status, 0, answer.stderr);
  const heard = JSON.parse(answer.stdout), sung = heard.parts.find((part) => part.sounds);
  assert.match(heard.noChords, /^jamai-core is not on this host/);
  assert.deepEqual(sung.sounds.map((one) => one.note), ["A3", "C4", "E4", "C4", "A3"]);
  assert.deepEqual(Object.keys(sung.key), ["key", "confidence"]);
  assert.ok(!("chords" in sung) && !("chordsBy" in heard));
  assert.match(hear(none, file).stdout, /^No chords: jamai-core is not on this host[^\n]*\.$/m);
});

test("hear hands Orpheus's beat to jamai-core, gives the chords and says who read them, and a failure costs the chords only", { skip }, () => {
  const kept = join(dir, "beats.json"), reads = `(tool, { json_out, beats_path }) => {
    writeFileSync(${JSON.stringify(kept)}, readFileSync(beats_path));
    const chord = (t, chord, force) => ({ t, d: 1.2, chord, force, bass: "A", extension: null });
    writeFileSync(json_out, JSON.stringify({ tempo_bpm: 100, chords: [chord(1.5, "Am", 0.2), chord(2.7, "E", 0.01)], per_unit: [], key: "A minor", key_krumhansl: [["A minor", 0.8]], key_from_chords: [["A minor", 0.7, 1]] }));
    return { content: [{ type: "text", text: "read" }] };
  }`;
  const file = tune(join(dir, "with.wav")), good = standIn("reads", reads);
  const env = { ...none, PATH: `${bare}:${good.root}` }, answer = hear(env, file, "--json");
  assert.equal(answer.status, 0, answer.stderr);
  const heard = JSON.parse(answer.stdout), sung = heard.parts.find((part) => part.sounds), asked = good.asked().at(-1).params.arguments;
  assert.deepEqual(heard.chordsBy, { name: "jamai-core", version: "9.8.7" });
  assert.equal(asked.path, file);
  assert.ok(asked.beats_path.startsWith(own), asked.beats_path);
  const given = JSON.parse(readFileSync(kept, "utf8"));
  assert.equal(given.bpm, 100);
  assert.equal(given.beats[0], sung.from, "the first beat is the start of the part");
  assert.ok(given.beats.length === 5 && given.beats.at(-1) < sung.to, `one beat for each note: ${given.beats}`);
  assert.deepEqual(sung.chordBeat, { bpm: 100, by: "Orpheus" });
  assert.deepEqual(sung.chords.map(({ chord, unsure }) => [chord, unsure ?? null]), [["Am", null], ["E", { root: "another root is nearly as strong", third: "only jamai-core hears it" }]]);
  assert.equal(sung.key.key, "A minor");
  const text = hear(env, file).stdout;
  assert.match(text, /Key: A minor \(confidence \d+\), and jamai-core says the same\.\n {2}Chords, read by jamai-core 9\.8\.7 on Orpheus's beat of 100:/);
  assert.match(text, /^ +1\.50 +1\.20 {2}A +minor$/m);
  assert.match(text, /^ +2\.70 +1\.20 {2}E\? +major\? +\? root: another root is nearly as strong, third: only jamai-core hears it$/m);

  const bad = hear({ ...none, PATH: `${bare}:${standIn("refuses", says("no beat between 1.5 and 4.4 s\nexit code 1", true)).root}` }, file, "--json");
  assert.equal(bad.status, 0, bad.stderr);
  const part = JSON.parse(bad.stdout).parts.find((one) => one.sounds);
  assert.equal(part.noChords, "jamai_chords_audio: no beat between 1.5 and 4.4 s, exit code 1");
  assert.deepEqual([part.sounds.length, part.key.key, "chords" in part], [5, "A minor", false]);
  assert.deepEqual(readdirSync(own), [], "nothing is left behind");
});

const real = findJamai() ? (skip || (["fluidsynth", "abc2midi"].every(which) ? false : "needs fluidsynth and abc2midi")) : "jamai-core is not on this host (jamai-mcp on the PATH, or MIADI_JAMAI_CORE_ROOT)";

test("the real jamai-core reads the chords of a score written for this test, rendered to sound", { skip: real }, (t) => {
  const file = join(dir, "written.abc"), truth = ["C", "Am", "F", "G", "Em", "Am", "Dm", "G", "C"];
  writeFileSync(file, "X:1\nT:Written for the test\nM:4/4\nL:1/4\nQ:1/4=100\nK:C\n%%MIDI program 0\n[C,CEG]2[CEG][CEG]|[A,,A,CE]2[A,CE][A,CE]|[F,,A,CF]2[A,CF][A,CF]|[G,,B,DG]2[B,DG][B,DG]|[E,,B,EG]2[B,EG][B,EG]|[A,,A,CE]2[A,CE][A,CE]|[D,,A,DF]2[A,DF][A,DF]|[G,,B,DG]2[B,DG][B,DG]|[C,CEG]4|\n");
  const made = spawnSync(process.execPath, [TOOL, "render", file], { encoding: "utf8" });
  assert.equal(made.status, 0, made.stderr);
  const answer = hear(process.env, join(dir, "written.mp3"), "--json");
  assert.equal(answer.status, 0, answer.stderr);
  const heard = JSON.parse(answer.stdout), [part] = heard.parts.filter((one) => one.sounds);
  t.diagnostic(`${heard.chordsBy.name} ${heard.chordsBy.version} ${heard.chordsBy.commit ?? ""}`);
  assert.match(heard.chordsBy.version, /^\d+\.\d+/);
  const at = (time) => part.chords.find((one) => one.at <= time && time < one.at + one.seconds);
  const right = truth.filter((chord, bar) => at(bar * 2.4 + 1.2)?.chord === chord).length, roots = truth.filter((chord, bar) => at(bar * 2.4 + 1.2)?.root === chord[0]).length;
  t.diagnostic(`${roots} of ${truth.length} roots, ${right} with major or minor`);
  assert.ok(roots >= 8, `${roots} roots of ${truth.length}`);
  assert.ok(right >= 7, `${right} chords of ${truth.length}`);
  for (const one of part.chords) if (!one.unsure?.third && !one.unsure?.root) assert.equal(one.chord, truth[Math.floor((one.at + one.seconds / 2) / 2.4)], "a chord given without a doubt is right");
});
