// The beat of a part, in numbers: what Beat This! found, what Orpheus says of it, which reading plays, what a person's touch
// changes, and the clicks. The command that uses them is in beat-command.test.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { LATE, arrived, asksForOther, beatOf, clicksOf, gaveNothing, keptOf, mixed, ownBeat, playing, scoreOf, standing, tempoOf, touched } from "./beats.mjs";

const near = (value, expected, within, what) => assert.ok(Math.abs(value - expected) <= within, `${what}: ${value}, expected ${expected}`);
const every = (seconds, count, from = 0) => Array.from({ length: count }, (_, i) => Math.round((from + i * seconds) * 1000) / 1000);
const near2 = (value) => Math.round(value * 100) / 100;
/** What Beat This! answers for these beats of the part, which it hears late. */
const read = (beats, downbeats = [], warnings = [], bpm = tempoOf(beats)) => ({ beats: beats.map((at) => at + LATE), downbeats: downbeats.map((at) => at + LATE), bpm, beats_per_bar_median: 4, warnings });

test("the beats of Beat This! are in seconds of the recording, 14 ms earlier than it hears them", () => {
  assert.equal(LATE, 0.014);
  const found = beatOf({ beats: [0.014, 1.014, 2.014], downbeats: [1.014], warnings: ["persistent_tempo_shift@3.000s", "something_new@2.000s"] }, 10.5);
  assert.deepEqual([found.beats, found.downbeats], [[10.5, 11.5, 12.5], [11.5]]);
  assert.deepEqual(found.unsure, ["the beat becomes twice as fast or half as fast at 13.50 s", "something_new@2.000s", "it does not know where a bar begins"]);
});

test("the tempo is that of the whole part, also over the beats that a long note hides and for a person who slows down", () => {
  const steps = (bpm, count) => every(60 / bpm, count).map((at) => Math.round(at * 50) / 50); // Beat This! answers in steps of 20 ms
  for (const bpm of [72, 80, 144, 159]) near(tempoOf(steps(bpm, 60)), bpm, 0.1, "tempo");
  near(tempoOf(steps(72, 60).filter((_, i) => i % 7 !== 3 && i % 7 !== 4)), 72, 0.1, "with beats left out");
  near(tempoOf(steps(120, 60).filter((_, i) => i % 3 !== 1)), 120, 0.1, "with every third one left out");
  const slowing = [0];
  for (let i = 0; i < 40; i += 1) slowing.push(slowing[i] + 0.4 + 0.012 * i); // twice as slow at the end
  near(tempoOf(slowing), (60 * 40) / slowing[40], 0.1, "no beat is counted twice");
  assert.equal(tempoOf([1]), null);
});

test("of two beats 80 ms apart one goes, and a first beat of a bar passes to the one that stays", () => {
  const beats = every(0.6, 61), ones = beats.filter((_, i) => i % 3 === 0), pair = (extra, at) => beats.toSpliced(at, 0, extra);
  const stumbles = pair(1.72, 3); // the beat at 1.8 is heard twice, early in the part, and the bar is given to the wrong one
  const found = beatOf(read(stumbles, ones.map((at) => (at === 1.8 ? 1.72 : at)), [], 100));
  assert.deepEqual([found.bpm, found.beats, found.downbeats, found.beatsPerBar, found.between, found.unsure], [100, beats, ones, 3, null, []]);
  const state = arrived(keptOf(beats, null), found), after = (...acts) => { const { bpm, between, beatsPerBar } = playing(acts.reduce((kept, act) => touched(kept, act), state)); return [bpm, between, beatsPerBar]; };
  assert.deepEqual([after("twice"), after("half"), after("half", "twice")], [[200, null, 3], [50, null, 3], [100, null, 3]]);
  assert.deepEqual(beatOf(read(pair(1.88, 4), [...ones, 1.88].sort((a, b) => a - b), [], 100)).downbeats, ones, "both began a bar: one of them does");
  for (const edge of [[-0.08, ...beats], [...beats, 36.08]]) assert.deepEqual(beatOf(read(edge)).beats, beats, "at an end of the part");
  assert.deepEqual(beatOf(read(every(0.15, 20))).beats.length, 20, "the fastest tempo stays");
});

test("the tempo is jamai-core's own number when the count is lost in long notes, and the count's when jamai-core gives half of it", () => {
  const held = Array.from({ length: 40 }, (_, i) => near2(i + 0.6 * Math.floor(i / 4))); // each fourth beat is held, and not for two
  assert.ok(tempoOf(held) > 64, `counted alone it is ${tempoOf(held)}`);
  const found = beatOf(read(held, [], [], 60)), state = arrived(keptOf(held, null), found);
  assert.deepEqual([found.bpm, found.unsure.at(-1)], [60, "it loses the count in long notes"]);
  // the count is lost here, so what it says of the slowest and the fastest stretch is not repeated
  const wide = [0, 1, 2.6, 3.6, 4.6, 5.6, 7.2, 8.2, 9.2, 10.2, 11.8, 12.8, 13.8, 14.8, 16.4, 17.4, 18.4, 19.4, 21, 22], lost = arrived(keptOf(wide, null), beatOf(read(wide, wide.filter((_, i) => i % 4 === 0), [], 60)));
  for (const acts of [[], ["half"], ["twice"], ["half", "twice"]]) assert.equal(playing(acts.reduce((kept, act) => touched(kept, act), lost)).between, null, acts.join(", "));
  assert.deepEqual([playing(touched(state, "half")).bpm, playing(touched(state, "twice")).bpm, playing(touched(state, "one", { at: [3] })).bpm], [30, 120, 60], "a touch goes from the number that was said");
  const hidden = every(0.5, 60).filter((_, i) => i < 8 || i % 2 === 0); // after two bars, each second beat is under a long note
  assert.equal(beatOf(read(hidden, [], [], 60)).bpm, 120);
  assert.equal(beatOf({ ...read(every(0.5, 20)), bpm: null }).bpm, 120, "jamai-core gave no number");
});

test("where a bar begins is known when four bars out of five have the same number of beats, and two at least", () => {
  const bars = (...counts) => { const beats = every(0.5, counts.reduce((sum, one) => sum + one, 1)), downbeats = [0]; for (const count of counts) downbeats.push(downbeats.at(-1) + count * 0.5); return beatOf(read(beats, downbeats, ["consecutive_downbeats@1.000s"])); };
  const told = ({ bars: count, beatsPerBar, unsure }) => [count, beatsPerBar, unsure];
  const NOT = "it does not know where a bar begins", TWO = "two first beats follow each other at 1.00 s";
  assert.deepEqual(told(bars(3, 3)), [3, 3, [TWO]]);
  assert.deepEqual(told(bars(4, 4, 1, 4, 4)), [6, 4, [TWO, "1 of 5 bars do not have 4 beats"]]);
  assert.deepEqual(told(bars(4, 4, 1, 4)), [null, null, [NOT]], "three out of four: its doubts about the bars are not repeated one by one");
  assert.deepEqual(told(bars(4)), [null, null, [NOT]], "one bar is like no other");
  assert.deepEqual(told(beatOf(read([0, 1], [], ["no_downbeats", "too_few_beats"]))), [null, null, ["it found too few beats to be sure", NOT]]);
});

test("a person who slows down is given between two tempos, and one who keeps the beat is not", () => {
  const slowing = [...every(0.5, 8), ...every(0.6, 8, 4), ...every(0.75, 9, 8.8)], ones = slowing.filter((_, i) => i % 4 === 0);
  assert.deepEqual(beatOf(read(slowing, ones)).between, [80, 120]);
  assert.deepEqual(beatOf(read(slowing)).between, [80, 120], "without its bars, over each four beats");
  assert.equal(beatOf(read(every(60 / 144, 60).map((at) => Math.round(at * 50) / 50))).between, null, "the steps of 20 ms are no change of tempo");
  const uneven = every(60 / 72, 60).map((at, i) => near2(at + [0.03, 0, -0.03, 0, 0, 0][i % 6])); // up to 30 ms early or late, at 72
  assert.equal(beatOf(read(uneven, uneven.filter((_, i) => i % 2 === 0))).between, null, "nor is it in bars of two, compared over two of them");
});

test("the counted score is higher on the beats that were played than between them or at another tempo", () => {
  const attacks = every(0.5, 40, 1), right = scoreOf(attacks, attacks);
  assert.equal(right, Math.round((10 * (40 - 40 * 0.16)) / Math.sqrt(40 * 0.16 * 0.84)) / 10);
  for (const other of [every(0.5, 40, 1.25), every(0.37, 50, 1)]) assert.ok(scoreOf(other, attacks) < right / 2);
  assert.equal(scoreOf([1], attacks), 0);
});

const ATTACKS = every(0.5, 40, 4), PART = { kind: "sung", from: 4, to: 24 };
const kept = (seconds = 0.5, said = "unsure", from = 4) => keptOf(ATTACKS, ownBeat({ bpm: Math.round(600 / seconds) / 10, beats: every(seconds, Math.floor(20 / seconds), from) }, said));
const theirs = (seconds = 0.5, ones = [], from = 0) => beatOf(read(every(seconds, Math.floor(20 / seconds), from), ones), 4);
const now = (state) => { const { by, bpm, sure, corrected, beatsPerBar } = standing(PART, state); return { by, bpm, sure, ...(corrected ? { corrected: corrected.by ?? "" } : {}), ...(beatsPerBar ? { beatsPerBar } : {}) }; };

test("Orpheus's beat plays first. Beat This! is asked when Orpheus is unsure, and by nothing else than a person when it is sure", () => {
  assert.deepEqual(now(kept(0.5, "sure")), { by: "Orpheus", bpm: 120, sure: true });
  assert.deepEqual([kept(0.5, "sure"), kept(), keptOf([4, 5], null)].map(asksForOther), [false, true, false]);
  assert.equal(standing(PART, keptOf([4, 5], null)).noBeat, "Orpheus hears too few sounds for a beat");
  const refused = touched(kept(0.5, "sure"), "other", { by: "Ada" });
  assert.deepEqual([asksForOther(refused), now(refused)], [true, { by: "Orpheus", bpm: 120, sure: false }], "what they refused is no longer sure");
  assert.equal(asksForOther(touched(kept(), "twice")), false, "not over a beat the person settled");
  assert.equal(asksForOther(gaveNothing(kept(), "no libraries")), false, "nor a second time");
});

test("when Beat This! comes it plays, the higher score plays when the tempo is the same, and a person's beat is never replaced", () => {
  assert.deepEqual(now(arrived(kept(0.7), theirs())), { by: "Beat This!", bpm: 120, sure: false });
  assert.deepEqual(now(arrived(kept(), theirs(0.5, [], 0.2))).by, "Orpheus", "the same tempo, off the attacks");
  assert.deepEqual(now(arrived(kept(0.5, "unsure", 4.2), theirs())).by, "Beat This!", "the same tempo, on the attacks");
  assert.deepEqual(now(arrived(kept(0.7, "sure"), theirs())).by, "Orpheus", "Orpheus is sure and nobody refused it");
  const settled = arrived(touched(kept(0.7), "twice", { by: "Ada" }), theirs());
  assert.deepEqual([now(settled).by, now(settled).corrected, Boolean(settled.readings.beatThis)], ["Orpheus", "Ada", true]);
  const refused = touched(kept(0.7, "sure"), "other");
  assert.deepEqual([now(arrived(refused, theirs())).by, arrived(refused, theirs()).other], ["Beat This!", true]);
  const same = arrived(touched(kept(0.5, "sure"), "other"), theirs());
  assert.ok(same.asked && now(same).by === "Orpheus", "Beat This! found what they refused: Orpheus is told");
  assert.ok(gaveNothing(refused, "no libraries").asked && !gaveNothing(kept(), "no libraries").asked);
});

test("twice and half as fast go back to the same beats, keep the count, and say who touched", () => {
  const start = kept(0.5), twice = touched(start, "twice", { by: "Ada", when: "2026-01-01T10:00:00.000Z" });
  assert.deepEqual([now(twice), playing(twice).beats.slice(0, 4)], [{ by: "Orpheus", bpm: 240, sure: true, corrected: "Ada" }, [4, 4.25, 4.5, 4.75]]);
  assert.deepEqual(twice.said, [{ did: "twice", by: "Ada", when: "2026-01-01T10:00:00.000Z" }]);
  assert.deepEqual(playing(touched(twice, "half")), playing(start));
  const bars = { ...arrived(kept(0.7), theirs(0.5, [0.5, 2, 3.5, 5, 6.5])), }; // bars of three from the second beat
  const half = playing(touched(bars, "half"));
  assert.deepEqual([half.beatsPerBar, half.beats.slice(0, 3), half.downbeats.slice(0, 2)], [3, [4.5, 5.5, 6.5], [4.5, 7.5]], "the one stays");
  // without a "one", the half that has more of what was played stays
  const offbeat = keptOf(every(1, 20, 4.5), ownBeat({ bpm: 120, beats: every(0.5, 40, 4) }, "unsure"));
  assert.equal(playing(touched(offbeat, "half")).beats[0], 4.5);
  assert.deepEqual(playing(touched(arrived(kept(0.7), theirs(0.5).beats.length ? beatOf(read([0, 0.5, 1, 2, 2.5]), 4) : null), "twice")).beats, every(0.25, 11, 4), "the clicks go on under a long note");
  assert.throws(() => touched(touched(twice, "twice"), "twice"), /does not go faster than that/);
  assert.throws(() => [1, 2, 3].reduce((state) => touched(state, "half"), start), /does not go slower than that/);
  assert.throws(() => touched(keptOf([4], null), "twice"), /there is no beat to correct/);
});

test("'this is one' gives bars of four, or of the known count, and two of them in a row give the length of the bar", () => {
  const one = touched(kept(), "one", { at: [5.09], by: "Ada" }), plays = playing(one);
  assert.deepEqual([now(one), plays.downbeats.slice(0, 3), plays.bars], [{ by: "Orpheus", bpm: 120, sure: true, corrected: "Ada", beatsPerBar: 4 }, [5, 7, 9], 10], "the nearest beat, and it is an acceptance");
  const three = touched(one, "one", { at: [5.45, 7.06] });
  assert.deepEqual([playing(three).beatsPerBar, playing(three).downbeats.slice(0, 3)], [3, [4, 5.5, 7]]);
  assert.deepEqual(playing(touched(three, "one", { at: [5] })).downbeats.slice(0, 2), [5, 6.5], "the count that is known stays");
  assert.equal(playing(touched(three, "one", { at: [5, 5.5] })).beatsPerBar, 3, "two beats that follow each other are no bar");
  const half = touched(kept(), "half"); // it keeps 4, 5, 6
  assert.deepEqual(playing(touched(half, "one", { at: [6.55] })).beats.slice(0, 3), [4.5, 5.5, 6.5], "the one was in the other half");
  const gap = arrived(kept(0.7), beatOf(read([0, 0.5, 1, 1.5, 2, 2.5, 4, 4.5, 5, 5.5, 6]), 4));
  assert.deepEqual(playing(touched(gap, "one", { at: [4] })).downbeats, [4, 6, 8, 10], "beats left out under a long note are counted");
});

test("'it is something else' plays the other beat, then tells Orpheus, and the next touch gives the first one back", () => {
  const both = arrived(kept(0.7), theirs()), first = touched(both, "other"), again = touched(first, "other", { when: "2026-01-01T10:00:00.000Z" }), back = touched(again, "other");
  assert.deepEqual([both, first, again, back].map((state) => [now(state).by, Boolean(state.other), state.asked ?? ""]), [["Beat This!", false, ""], ["Orpheus", true, ""], ["Orpheus", true, "2026-01-01T10:00:00.000Z"], ["Beat This!", false, ""]]);
  assert.equal(now(touched(touched(both, "twice"), "other")).corrected, undefined, "what they settled is refused again");
  assert.ok(touched(gaveNothing(kept(), "no libraries"), "other").asked, "there is no other one");
  assert.ok(touched(arrived(kept(), theirs()), "other").asked, "the other one is the same beat");
  const holes = beatOf(read(every(0.5, 40).filter((_, i) => i % 3 !== 1)), 4);
  assert.ok(touched(arrived(kept(), holes), "other").asked, "and with beats left out under long notes it still is");
  assert.equal(touched(arrived(kept(), theirs(0.5, [], 0.25)), "other").plays, "beatThis", "between Orpheus's beats it is another one");
});

const shape = ({ lead, clicks }) => [lead, clicks.map(({ at, first }) => `${at}${first ? "!" : ""}`).join(" ")];
const count = (from, beats, downbeats, beatsPerBar = 4) => shape(clicksOf({ from, beats, downbeats, beatsPerBar }));

test("the clicks before the recording start on the one, last a whole bar at least, and arrive on the first beat", () => {
  assert.deepEqual(count(5, every(0.5, 6, 5), [5, 6.5], 3), [1.5, "0! 0.5 1 1.5! 2 2.5 3! 3.5 4"], "the phrase begins on the one: one bar");
  assert.deepEqual(count(5, every(0.5, 9, 5), [5.5, 7.5]), [3.5, "0! 0.5 1 1.5 2! 2.5 3 3.5 4! 4.5 5 5.5 6! 6.5 7 7.5"], "it begins on the four: one, two, three, four, one, two, three");
  assert.deepEqual(count(4.9, every(0.5, 5, 5), [5, 7]), [1.9, "0! 0.5 1 1.5 2! 2.5 3 3.5 4!"], "a part cut a little before its one gets no second bar");
  assert.equal(count(4.75, every(0.5, 5, 5), [5, 7])[0], 1.75, "nor one that begins half a beat before");
  assert.deepEqual(count(4, every(0.5, 5, 5), [5, 7]), [3, "0! 0.5 1 1.5 2! 2.5 3 3.5 4! 4.5 5 5.5 6!"], "the first beat was found late: the clicks go on until it");
  assert.deepEqual(count(5, every(0.5, 3, 5), [5.5]), [3.5, "0! 0.5 1 1.5 2! 2.5 3 3.5 4! 4.5"], "a person touched the one of a part shorter than a bar");
});

test("a wrong first bar does not give the count, and with no known bar all the clicks are the same", () => {
  assert.deepEqual(count(5, every(0.5, 10, 5), [5, 5.5, 7.5, 9.5]).map((one, i) => (i ? one.slice(0, 26) : one)), [3.5, "0! 0.5 1 1.5 2! 2.5 3 3.5!"], "a false one on the second beat");
  assert.deepEqual(count(5, every(0.5, 17, 5), [5, 9, 11, 13]).map((one, i) => (i ? one.slice(0, 19) : one)), [2, "0! 0.5 1 1.5 2! 2.5"], "a first beat that was missed");
  // the person slows down, and the first "one" is found at the ninth beat: the clicks have the tempo of the beginning
  const slowing = [5];
  for (let i = 0; i < 16; i += 1) slowing.push(slowing[i] + 0.4 + 0.02 * i);
  const late = clicksOf({ from: 5, beats: slowing, downbeats: [slowing[8], slowing[12], slowing[16]], beatsPerBar: 4 });
  assert.deepEqual([late.lead, late.clicks.slice(0, 5)], [1.72, [0, 0.43, 0.86, 1.29, 1.72].map((at, i) => ({ at, first: i === 0 }))]);
  for (const downbeats of [[], [5, 5.5, 7.5]]) assert.deepEqual(count(5, every(0.5, 5, 5), downbeats, null), [2, "0 0.5 1 1.5 2 2.5 3 3.5 4"], "also where some first beats were found");
  assert.deepEqual(count(5, [5, 6, 6.5, 7.5, 8], [], null), [2, "0 0.5 1 1.5 2 3 3.5 4.5 5"], "a beat left out does not slow the count");
  assert.equal(clicksOf({ from: 0, beats: [0.2], downbeats: [], beatsPerBar: null }), null, "one beat has no click to give");
});

test("the recording is left as it is under its clicks, which are softer than it, and nothing clips", () => {
  const rate = 8000, sound = Float32Array.from({ length: 2 * 2 * rate }, (_, i) => 0.5 * Math.sin((2 * Math.PI * 200 * (i >> 1)) / rate));
  const over = { lead: 1, clicks: [{ at: 0, first: true }, { at: 0.5, first: false }, { at: 1.5, first: true }] }, out = mixed(sound, rate, 2, over);
  assert.equal(out.length, 3 * 2 * rate, "one second longer, in the same two channels");
  const click = (second) => { let top = 0; for (let i = Math.round(second * rate) * 2; i < Math.round((second + 0.04) * rate) * 2; i += 1) top = Math.max(top, Math.abs(out[i] - (i >= 2 * rate ? sound[i - 2 * rate] : 0))); return top; };
  for (const { at } of over.clicks) { assert.ok(click(at) > 0.1, `a click at ${at}`); assert.ok(click(at) < 0.25, `softer than the recording at ${at}: ${click(at)}`); }
  for (const at of [0.25, 1.2, 2.5]) near(click(at), 0, 1e-6, `nothing is added at ${at}`);
  const loud = mixed(sound.map((one) => 2 * one), rate, 2, over);
  assert.ok(loud.every((one) => Math.abs(one) <= 1));
});

