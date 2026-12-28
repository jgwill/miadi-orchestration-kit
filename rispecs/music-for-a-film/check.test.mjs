// node --test check.test.mjs
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { checkAnswer, checkRequest, checkSheet } from "./check.mjs";

const here = dirname(fileURLToPath(import.meta.url)), example = join(here, "example");
const sheet = () => JSON.parse(readFileSync(join(example, "cue-sheet.json"), "utf8"));
const request = () => JSON.parse(readFileSync(join(example, "request.json"), "utf8"));
const changed = (make, change) => { const one = make(); change(one); return one; };
const refusedSheet = (change, words) => assert.match(checkSheet(changed(sheet, change)).join("\n"), words);
const refusedAnswer = (change, words) => { const both = { sheet: sheet(), request: request() }; change(both); assert.match(checkAnswer(both.sheet, both.request).wrong.join("\n"), words); };

/** A sheet measured from a render, with the fields of the packet proposed for #224 and nothing of ours. */
const rendered = () => ({
  schema: "miadi.cue-sheet.v1", piece: "a-scale", version: "v1", bars: 2, bar_s: 4, notes_end_s: 8,
  render: { midi: "a-scale.mid", midi_sha256: "a".repeat(64), mp3: "a-scale.mp3", mp3_sha256: "b".repeat(64) },
  onsets: [{ bar: 1, s: 0 }, { bar: 2, s: 4 }],
  sections: [{ section: "Up", first_bar: 1, last_bar: 1, start_s: 0, end_s: 4 }, { section: "Down", first_bar: 2, last_bar: 2, start_s: 4, end_s: 8 }],
});

test("the example holds, and its sound is the one the sheet names", () => {
  const folder = mkdtempSync(join(tmpdir(), "music-for-a-film-"));
  try {
    for (const file of ["cue-sheet.json", "request.json"]) copyFileSync(join(example, file), join(folder, file));
    const run = () => spawnSync(process.execPath, [join(here, "check.mjs"), join(folder, "cue-sheet.json"), join(folder, "request.json")], { encoding: "utf8" });
    assert.match(run().stdout, /not checked: kitchen-on-sunday\.wav/);
    execFileSync(process.execPath, [join(example, "make-sound.mjs"), folder]);
    const { status, stdout } = run();
    assert.equal(status, 0, stdout);
    assert.doesNotMatch(stdout, /not checked/);
    writeFileSync(join(folder, "kitchen-on-sunday.wav"), "another take");
    assert.match(run().stdout, /not the file this sheet was measured from/);
    assert.equal(run().status, 1);
  } finally { rmSync(folder, { recursive: true, force: true }); }
});

test("a sheet measured from a render holds as it is", () => assert.deepEqual(checkSheet(rendered()), []));

test("a sheet says one thing it was measured from", () => {
  refusedSheet((one) => { one.render = rendered().render; }, /a render or a recording/);
  refusedSheet((one) => { delete one.recording; }, /a render or a recording/);
  refusedSheet((one) => { one.recording.sha256 = "unknown"; }, /no sha256/);
  refusedSheet((one) => { one.bar_s = 3; }, /bars are not equal/);
});

test("a cue never says more than is known", () => {
  refusedSheet((one) => { one.onsets[8].rely = "listen"; }, /bar 9 says rely: listen, and it is no/);
  refusedSheet((one) => { one.heard = []; }, /bar 1 says rely: yes, and it is listen/);
  refusedSheet((one) => { one.beat.doubts = ["two readings give 80 and 120 beats a minute"]; }, /bar 10 says rely: listen, and it is no/);
  refusedSheet((one) => { one.sections[2].rely = "yes"; }, /its first bar is listen/);
});

test("somebody who says no makes the bar no, whatever another person said", () => {
  refusedSheet((one) => { Object.assign(one.heard[0], { right: false, said: "No, that is not the one. It is twice as fast." }); }, /bar 1 says rely: yes, and it is no/);
  refusedSheet((one) => { one.heard.push({ by: "Tam", bars: [3, 4], right: false }); }, /^bar 3 says rely: yes, and it is no\nbar 4 says rely: yes, and it is no$/);
  refusedSheet((one) => { delete one.heard[0].right; }, /right: true or false/);
});

test("no tool is the one who listened", () => {
  refusedSheet((one) => { one.heard[0].by = "orpheus"; }, /is not a person who listened/);
  refusedSheet((one) => { one.beat.by = { name: "jamai-core", model: "Beat This!" }; one.heard[0].by = "Beat This!"; }, /is not a person who listened/);
  refusedAnswer((both) => { both.request.asked_of = "JamAI"; both.sheet.heard[0].by = "JamAI"; }, /was asked for the music/);
});

test("the times of a sheet agree with each other", () => {
  refusedSheet((one) => { one.sections[1].start_s = 13; }, /Waiting starts at 13/);
  refusedSheet((one) => { one.onsets[3].beats_s[0] = 11; }, /bar 4 does not start on its first beat/);
  refusedSheet((one) => { one.onsets.splice(4, 1); }, /bar 6 follows bar 4/);
  refusedSheet((one) => { one.notes_end_s = 40; }, /not after the last bar/);
});

test("in a ceremony, what was recorded there is a shared creation, and what goes outside needs the agreement", () => {
  const inside = (change = () => {}) => (both) => {
    both.request.recordings = [];
    both.request.ceremony = both.sheet.recording.ceremony = "miadi-ceremony://an-invented-one";
    both.request.stays_inside = true;
    both.sheet.recording.voice = false;
    change(both);
  };
  const held = { sheet: sheet(), request: request() };
  inside()(held);
  assert.deepEqual(checkAnswer(held.sheet, held.request).wrong, []);
  inside((both) => { both.request.stays_inside = false; both.request.accepted = ["Noor"]; })(held);
  assert.deepEqual(checkAnswer(held.sheet, held.request).wrong, []);
  refusedAnswer(inside((both) => { delete both.request.stays_inside; }), /Noor has not accepted its agreement/);
  refusedAnswer(inside((both) => { both.request.stays_inside = false; both.request.accepted = ["Noor"]; both.sheet.recording.voice = true; }), /the voice of Noor goes outside/);
  refusedAnswer(inside((both) => { both.request.ceremony = "miadi-ceremony://another-one"; }), /did not ask for it/);
});

test("outside a ceremony, a recording is in a film only when each person who plays asked for it", () => {
  refusedAnswer((both) => { both.request.recordings = []; }, /Noor plays in this recording and did not ask/);
  refusedAnswer((both) => { both.request.recordings[0].asked_by = "the film's agent"; }, /Noor plays/);
  refusedAnswer((both) => { both.request.recordings[0].sha256 = "c".repeat(64); }, /Noor plays/);
  refusedAnswer((both) => { both.sheet.recording.played_by.push("Tam"); }, /^Tam plays/);
  refusedAnswer((both) => { both.request.who_moves = "music"; }, /not changed for a film/);
});

test("an answer covers what was asked, or says what it does not", () => {
  refusedAnswer((both) => { both.sheet.answers.not_met = []; }, /"bread" has no answer/);
  refusedAnswer((both) => { both.sheet.answers.shown[0].sound_s = 17.918; }, /from the word/);
  refusedAnswer((both) => { both.request.speech[1].to_s = 28.9; }, /Waiting ends before its words do/);
  refusedAnswer((both) => { both.sheet.sections.pop(); }, /Out of the oven has no music/);
  refusedAnswer((both) => { delete both.sheet.sections[0].how; }, /does not say how the music answers/);
  assert.match(checkAnswer(sheet(), request(), "d".repeat(64)).wrong.join(), /another version of the request/);
});

test("written music starts each scene where the film has it, and an instrument made from a person needs their yes", () => {
  const asked = { ...request(), who_moves: "music", length_s: 10, speech: [], shown: [], recordings: [], scenes: [{ scene: "Up", start_s: 0, feel: "light" }, { scene: "Down", start_s: 4, feel: "tired" }] };
  const made = { ...rendered(), answers: { file_starts_at_s: 0 } };
  made.sections.forEach((one) => { one.how = "one bar"; });
  assert.deepEqual(checkAnswer(made, asked).wrong, []);
  made.render.instruments_of = [{ name: "Noor's whistle", person: "Noor" }];
  assert.match(checkAnswer(made, asked).wrong.join(), /made from sounds of Noor, who did not ask/);
  asked.instruments = [{ name: "Noor's whistle", asked_by: "Noor", said: "Use my whistle at the end." }];
  assert.deepEqual(checkAnswer(made, asked).wrong, []);
  asked.scenes[1].start_s = 4.5;
  assert.match(checkAnswer(made, asked).wrong.join(), /Down starts -0\.500 s/);
});

test("a request says what is wanted, in the person's words", () => {
  assert.deepEqual(checkRequest(request()), []);
  assert.match(checkRequest(changed(request, (one) => { one.scenes[1].feel = ""; })).join(), /Waiting does not say what Noor wants to feel/);
  assert.match(checkRequest(changed(request, (one) => { delete one.asked_of; })).join(), /no asked_of/);
  assert.match(checkRequest(changed(request, (one) => { one.speech[0].to_s = 20; })).join(), /not inside its scene/);
});

test("two scenes of one name, or a scene after the end of the film, do not hold", () => {
  assert.match(checkRequest(changed(request, (one) => { one.scenes[1].scene = one.scenes[0].scene; })).join("\n"), /two scenes are named/);
  const last = request().scenes.at(-1);
  assert.match(checkRequest(changed(request, (one) => { one.length_s = last.start_s - 1; })).join("\n"), new RegExp(`${last.scene} starts at ${last.start_s}, and the film ends at ${last.start_s - 1}`));
  assert.match(checkRequest(changed(request, (one) => { one.length_s = last.start_s; })).join("\n"), /and the film ends at/);
});

test("called through a link, the check still answers", () => {
  const folder = mkdtempSync(join(tmpdir(), "music-for-a-film-"));
  try {
    symlinkSync(join(here, "check.mjs"), join(folder, "cues"));
    const run = (...files) => spawnSync(process.execPath, [join(folder, "cues"), ...files], { encoding: "utf8" });
    assert.match(run(join(example, "cue-sheet.json"), join(example, "request.json")).stdout, /everything holds/);
    assert.equal(run(join(folder, "none.json")).status, 2);
  } finally { rmSync(folder, { recursive: true, force: true }); }
});
