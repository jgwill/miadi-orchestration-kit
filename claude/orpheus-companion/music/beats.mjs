// The beat of a part: what Orpheus reads, what jamai-core finds (jamai_beats, Beat This!, called in music.mjs through
// jamai.mjs), which of the two plays, what a person's touch changes, and the clicks that let them hear whether it is right.
//
// Numbers in, numbers and words out: nothing here opens a file or starts a program.
const near = (value) => Math.round(value * 1000) / 1000;
const median = (list) => { const sorted = [...list].sort((a, b) => a - b), half = sorted.length >> 1; return sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2; };
const nearest = (list, at) => list.reduce((best, one) => (Math.abs(one - at) < Math.abs(best - at) ? one : best), Infinity);
const gapsOf = (beats) => beats.slice(1).map((at, i) => at - beats[i]);

/**
 * Seconds taken off every time of Beat This!, because it hears each beat a little late: 14 ms on the nine rendered scores of
 * mission M47 (December 28, 2026). Orpheus reads the same files within 2 ms, so the delay is not in the sound.
 */
export const LATE = 0.014;

/** jamai-core's warnings in words. One that is not known here is given as it is. */
const WARNINGS = {
  no_downbeats: "it found no first beat of a bar",
  too_few_beats: "it found too few beats to be sure",
  "beat_interval_cv_above_0.20": "the beats are uneven",
  consecutive_downbeats: "two first beats follow each other",
  persistent_tempo_shift: "the beat becomes twice as fast or half as fast",
};
const ABOUT_BARS = /^(no_downbeats|consecutive_downbeats)/;
function said(warning, from) {
  const [, name, at] = /^(.*?)(?:@([\d.]+)s)?$/.exec(warning), words = WARNINGS[name];
  return words ? `${words}${at ? ` at ${near(Number(at) + from).toFixed(2)} s` : ""}` : warning;
}

/**
 * The place of each beat in a count that goes on under a long note, from 0. A reading can leave beats out there, a third of
 * them in two of the scores of M47, and they still count. So the length of a beat is taken from the short gaps of the
 * opening, not from the middle one. Then it follows the person, and slowing down is not a beat left out.
 */
function placesOf(beats) {
  const gaps = gapsOf(beats), opening = gaps.slice(0, 12).sort((a, b) => a - b);
  let beat = opening[Math.floor(0.3 * (opening.length - 1))], place = 0;
  return [0, ...gaps.map((gap) => { const steps = Math.max(1, Math.round(gap / beat)); beat = (beat + gap / steps) / 2; return (place += steps); })];
}

/** The length of a beat, in seconds: the middle one, with a gap that hides beats divided by how many it hides. */
const beatLength = (beats) => { const places = placesOf(beats); return median(gapsOf(beats).map((gap, i) => gap / (places[i + 1] - places[i]))); };

/** Beats a minute over the whole part. The middle beat alone is in steps of 20 ms, which reads 72 as 71.4. Null under two beats. */
export const tempoOf = (beats) => (beats.length < 2 ? null : Math.round((600 * placesOf(beats).at(-1)) / (beats.at(-1) - beats[0])) / 10);

/**
 * The slowest and the fastest stretch of whole bars that hold four beats at least, for a person who does not keep one tempo.
 * Null when they are within 5 %, which the steps of a reading can make: on a bar of two beats they make more.
 */
function betweenOf(beats, places, starts, count) {
  const bars = Math.ceil(4 / count), length = bars * count;
  const tempos = starts.slice(bars).flatMap((end, i) => (places[end] - places[starts[i]] === length ? [(60 * length) / (beats[end] - beats[starts[i]])] : []));
  const [slow, fast] = [Math.min(...tempos), Math.max(...tempos)];
  return tempos.length > 1 && fast > 1.05 * slow ? [Math.round(slow), Math.round(fast)] : null;
}

/** What is said of the bars: with `count` null their beginnings are not known, and the tempo is compared over each four beats. */
function barsOf(beats, downbeats, count, places = placesOf(beats)) {
  const starts = count ? downbeats.map((at) => beats.indexOf(at)) : beats.map((_, i) => i).filter((i) => i % 4 === 0);
  return { between: betweenOf(beats, places, starts, count ?? 4), bars: count ? downbeats.length : null, beatsPerBar: count };
}

const SLOWEST = 20, FASTEST = 400; // beats a minute

/**
 * Of two beats that nobody can count, closer than those of the fastest tempo, one goes: the one that stays has the more even
 * gaps on its two sides, and begins the bar when either of them did. Beat This! gives such pairs, 80 ms apart. A person hears
 * a stumble in the clicks, and `placesOf` takes the pair for a beat from there on.
 */
function withoutPairs(beats, downbeats) {
  const uneven = (list, i) => { const gaps = gapsOf(list); return Math.abs((gaps[i - 1] ?? gaps[1]) - (gaps[i] ?? gaps[i - 2])) || 0; };
  let ones = downbeats;
  for (let i = 1; i < beats.length;) {
    if (beats[i] - beats[i - 1] > 60 / FASTEST - 0.001) { i += 1; continue; } // the times are rounded to 1 ms
    const [first, second] = [beats.toSpliced(i, 1), beats.toSpliced(i - 1, 1)], keepsFirst = uneven(first, i - 1) <= uneven(second, i - 1);
    const [stays, goes] = keepsFirst ? [beats[i - 1], beats[i]] : [beats[i], beats[i - 1]];
    ones = [...new Set(ones.map((at) => (at === goes ? stays : at)))];
    beats = keepsFirst ? first : second;
  }
  return { beats, downbeats: ones };
}

/**
 * The tempo that is said for a reading of Beat This!: { bpm, lost? }. It is that of the whole part, or jamai-core's own number
 * when the two are more than 4 % apart, because the count of the beats is then `lost` in long notes. From one and a half times
 * that number, the count is right: most of the gaps hide a beat, and jamai-core gives the slow one. Tried on eleven parts of
 * M47, ten are within 3 %.
 */
function saidTempo(beats, bpm) {
  const whole = tempoOf(beats), ratio = whole / bpm;
  return whole === null || !(bpm > 0) || Math.abs(ratio - 1) <= 0.04 || ratio >= 1.5 ? { bpm: whole } : { bpm: Math.round(bpm * 10) / 10, lost: true };
}

/**
 * The beat that Beat This! found in one part, in seconds of the recording: { bpm, between, bars, beatsPerBar, beats, downbeats,
 * unsure? }. jamai-core read the part cut out of the recording, so the start of the part is added to every time.
 *
 * `beatsPerBar` and `bars` are null when it is not known where a bar begins. It is known when two bars at least, and four out
 * of five of them, have the same number of beats: its first beats were poor on eleven parts. `unsure` says each doubt. Where the
 * count is `lost`, no slowest and fastest stretch is given, because they come from that count: a steady piece had 81 and 164.
 */
export function beatOf(read, from = 0) {
  const time = (at) => near(from + at - LATE), { beats, downbeats } = withoutPairs(read.beats.map(time), read.downbeats.map(time));
  const places = placesOf(beats), starts = downbeats.map((at) => places[beats.indexOf(at)]), counts = gapsOf(starts);
  const times = (count) => counts.filter((one) => one === count).length, usual = counts.reduce((best, one) => (times(one) > times(best) ? one : best), counts[0]);
  const known = times(usual) >= 2 && times(usual) >= 0.8 * counts.length, odd = counts.length - times(usual);
  const unsure = (read.warnings ?? []).filter((warning) => known || !ABOUT_BARS.test(warning)).map((warning) => said(warning, from));
  if (!known) unsure.push("it does not know where a bar begins"); else if (odd) unsure.push(`${odd} of ${counts.length} bars do not have ${usual} beats`);
  const tempo = saidTempo(beats, read.bpm);
  if (tempo.lost) unsure.push("it loses the count in long notes");
  return { ...tempo, ...barsOf(beats, downbeats, known ? usual : null, places), ...(tempo.lost ? { between: null } : {}), beats, downbeats, unsure };
}

/** The beat Orpheus hears in a part (beatsOf in recording.mjs). It does not claim to know where a bar begins. Null when it hears none. */
export const ownBeat = (grid, said) => (grid && grid.beats.length > 1 ? { sure: said === "sure", bpm: grid.bpm, ...barsOf(grid.beats, [], null), beats: grid.beats, downbeats: [], unsure: [] } : null);

/**
 * How many attacks are within 40 ms of a beat, above what chance gives, in standard deviations. It puts two readings in order,
 * and cannot choose between a tempo and its half or its double.
 */
export function scoreOf(beats, attacks) {
  if (beats.length < 2 || !attacks.length) return 0;
  const n = attacks.length, p = Math.min(0.999, 0.08 / beatLength(beats)), hits = attacks.filter((at) => Math.abs(nearest(beats, at) - at) <= 0.04).length;
  return Math.round((10 * (hits - n * p)) / Math.sqrt(n * p * (1 - p))) / 10;
}

const sameTempo = (one, other) => Math.abs(one.bpm / other.bpm - 1) < 0.04;
/**
 * The same tempo, and four out of five beats of the shorter reading at the places of the longer one: then a person hears no
 * other beat. A reading can leave beats out under a long note, so the longer one is not asked of the shorter.
 */
function sameBeat(one, other) {
  const close = Math.min(0.07, (0.175 * 60) / one.bpm), [few, many] = [one.beats, other.beats].sort((a, b) => a.length - b.length);
  return sameTempo(one, other) && few.filter((at) => Math.abs(nearest(many, at) - at) <= close).length >= 0.8 * few.length;
}

// ── what is kept of a part, and what plays ───────────────────────────────────
//
// kept = { attacks, readings: { orpheus?, beatThis? }, plays, level, one, said, … }
//   plays      the reading that is heard. Everything a person hears is worked out from it, and no sound is read again
//   level      how often it was made twice as fast (above 0) or half as fast (below)
//   one        { at, count }: a first beat the person touched, and the beats in a bar
//   said       each touch: { did, at?, by?, when }
//   settled    the person corrected or accepted what plays: no later reading takes its place
//   rejected   the person said that Orpheus's beat is something else
//   other      what plays is the other beat, which the person asked for
//   asked      when the person said that there is no right one: Orpheus is told
//   noOther    why Beat This! gave nothing, in one sentence
//   failed     it could not be read at all (a library, the tool itself), so that says nothing of the beat and --other asks again
const NAMES = { orpheus: "Orpheus", beatThis: "Beat This!" };
const fresh = { level: 0, one: null };

/** What is kept of a part before anybody touched it, from its attacks and Orpheus's reading. */
export const keptOf = (attacks, own) => ({ attacks, readings: own ? { orpheus: { ...own, score: scoreOf(own.beats, attacks) } } : {}, plays: "orpheus", ...fresh, said: [] });

/** Whether Beat This! is asked: when Orpheus is unsure, or when the person said that it is something else. Never twice, and never over a person's own beat. */
export const asksForOther = ({ readings, settled, rejected, noOther }) => !readings.beatThis && !noOther && !settled && Boolean(rejected || readings.orpheus?.sure === false);

/** What is kept, as if Beat This! had not been asked, when the last time it could not read at all. */
export const askable = ({ noOther, failed, ...kept }) => (failed ? kept : { ...kept, ...(noOther ? { noOther } : {}) });

/** Beat This! has read the part. It plays, unless the person has settled a beat or Orpheus is sure of its own. With one tempo in both, the higher score plays. */
export function arrived({ noOther, failed, ...kept }, reading) { // an earlier answer without a beat does not stand beside it
  const theirs = { ...reading, score: scoreOf(reading.beats, kept.attacks) }, own = kept.readings.orpheus, next = { ...kept, readings: { ...kept.readings, beatThis: theirs } };
  if (kept.settled) return next;
  if (own && kept.rejected && sameBeat(own, theirs)) return { ...next, asked: new Date().toISOString() }; // it is what they refused
  const stays = own && !kept.rejected && (own.sure || (sameTempo(own, theirs) && own.score >= theirs.score));
  return stays ? next : { ...next, plays: "beatThis", ...fresh, ...(kept.rejected ? { other: true } : {}) };
}

/** Beat This! gave nothing, and `why` says it. `failed` when it could not read at all. A person who refused Orpheus's beat has no other one: Orpheus is told. */
export const gaveNothing = ({ failed: before, ...kept }, why, failed = false) => ({ ...kept, noOther: why, ...(failed ? { failed } : {}), ...(kept.rejected && !kept.settled ? { asked: new Date().toISOString() } : {}) });

/** The beats twice, or half, as fast as often as `level` says, with their places in the count. Half as fast keeps `hold`, or else the half with more attacks on it. */
function atLevel(beats, level, hold, attacks) {
  const places = placesOf(beats);
  if (!level) return { grid: beats, places };
  if (level > 0) {
    const grid = [...beats.slice(1).flatMap((at, i) => { const parts = (places[i + 1] - places[i]) * 2 ** level; return Array.from({ length: parts }, (_, k) => near(beats[i] + (k * (at - beats[i])) / parts)); }), beats.at(-1)];
    return { grid, places: grid.map((_, i) => i) };
  }
  const every = 2 ** -level, turns = hold === null ? Array.from({ length: every }, (_, k) => k) : [places[beats.indexOf(hold)] % every];
  const halves = turns.map((turn) => { const on = (_, i) => places[i] % every === turn; return { grid: beats.filter(on), places: places.filter(on).map((place) => (place - turn) / every) }; });
  return halves.reduce((best, one) => (scoreOf(one.grid, attacks) > scoreOf(best.grid, attacks) ? one : best));
}

/** The first beat that begins a bar of the usual length, else the first one of them. */
function firstBar(beats, downbeats, count) {
  const places = placesOf(beats), starts = downbeats.map((at) => places[beats.indexOf(at)]);
  return downbeats[Math.max(0, starts.findIndex((start, i) => starts[i + 1] - start === count))];
}

/** What plays: { bpm, between, bars, beatsPerBar, beats, downbeats }. Null when there is no beat. */
export function playing({ readings, plays, level, one, attacks }) {
  const read = readings[plays];
  if (!read) return null;
  const { bpm, between, bars, beatsPerBar, beats, downbeats, lost } = read;
  if (!level && !one) return { bpm, between, bars, beatsPerBar, beats, downbeats };
  // a beat made twice or half as fast keeps its count and its "one"
  const mark = one ?? (beatsPerBar ? { at: firstBar(beats, downbeats, beatsPerBar), count: beatsPerBar } : null);
  const { grid, places } = atLevel(beats, level, mark && nearest(beats, mark.at), attacks);
  if (grid.length < 2) return { bpm: null, between: null, bars: null, beatsPerBar: null, beats: grid, downbeats: [] };
  const start = mark && places[grid.indexOf(nearest(grid, mark.at))], ones = mark ? grid.filter((_, i) => (places[i] - start) % mark.count === 0) : [];
  return { bpm: Math.round(bpm * 2 ** level * 10) / 10, ...barsOf(grid, ones, mark?.count ?? null, places), ...(lost ? { between: null } : {}), beats: grid, downbeats: ones };
}

/** The four touches on the card. */
export const TOUCHES = Object.freeze(["twice", "half", "one", "other"]);
const LONGEST_BAR = 12;

/**
 * One touch of a person: what is kept after it. Throws one sentence when it cannot be done.
 *
 * `at`, for "one", is the time in the recording that they touched, or two times when they touched two "ones" in a row: the beats
 * between them are the length of the bar. With one time the known length stays, and it is four when none is known.
 */
export function touched(kept, did, { at = [], by = "", when = new Date().toISOString() } = {}) {
  const next = { ...kept, said: [...kept.said, { did, ...(at.length ? { at } : {}), ...(by ? { by } : {}), when }] };
  if (did === "other") return another(next, when);
  const read = kept.readings[kept.plays], before = playing(kept);
  if (!before) throw new Error("there is no beat to correct");
  if (did === "twice" || did === "half") next.level = kept.level + (did === "twice" ? 1 : -1);
  else {
    // a beat that "half as fast" left out can be the "one": then the other half plays
    const touch = (time) => nearest(kept.level < 0 ? read.beats : before.beats, time);
    next.one = { at: touch(at.at(-1)), count: before.beatsPerBar ?? 4 };
    if (at.length > 1) {
      const { beats } = playing(next), places = placesOf(beats), place = (time) => places[beats.indexOf(nearest(beats, touch(time)))], apart = Math.abs(place(at.at(-1)) - place(at[0]));
      if (apart >= 2 && apart <= LONGEST_BAR) next.one.count = apart;
    }
  }
  const { bpm } = playing(next);
  if (!(bpm >= SLOWEST && bpm <= FASTEST)) throw new Error(`the beat does not go ${did === "twice" ? "faster" : "slower"} than that`);
  delete next.asked;
  return { ...next, settled: true };
}

/** "It is something else": the other beat plays. When it was heard already, or when there is none, Orpheus is told, and the next touch gives the first one back. */
function another(next, when) {
  const { asked, ...rest } = { ...next, settled: false }, to = next.plays === "orpheus" ? "beatThis" : "orpheus", there = next.readings[to], here = next.readings[next.plays];
  if (!next.readings.beatThis && !next.noOther) return { ...rest, rejected: true }; // Beat This! is asked, and plays when it comes
  if (there && !(here && sameBeat(here, there)) && (!next.other || asked)) return { ...rest, plays: to, ...fresh, other: !next.other };
  return { ...rest, asked: when };
}

/** A part as it is written beside the recording: what stands now, and what it was made from. */
export function standing({ kind, from, to }, kept) {
  const now = playing(kept), last = kept.said.at(-1);
  if (!now) return { kind, from, to, noBeat: "Orpheus hears too few sounds for a beat", kept };
  const sure = Boolean(kept.settled || (kept.plays === "orpheus" && !kept.rejected && kept.readings.orpheus.sure)), unsure = kept.settled ? [] : kept.readings[kept.plays].unsure;
  return {
    kind, from, to, by: NAMES[kept.plays], sure, ...now, ...(unsure.length ? { unsure } : {}),
    ...(kept.settled ? { corrected: { ...(last.by ? { by: last.by } : {}), when: last.when } } : {}), kept,
  };
}

// ── the clicks ───────────────────────────────────────────────────────────────

/**
 * The clicks over one part: { lead, clicks: [{ at, first }] }. `lead` is how long the clicks last before the recording, and
 * `at` counts from the first click. A time of the recording is `at - lead + from`.
 *
 * A person takes the first click for the "one", so the count always starts on it. A whole bar of clicks at least comes before
 * the recording, and its last click a quarter of a beat before it or more. When the phrase begins on the "one", that is one
 * bar. When it begins on the "four", a person hears "one, two, three, four, one, two, three" first. So `lead` changes from one
 * recording to another: read it, do not work it out.
 *
 * The count and its "one" are those of the first bar that has the usual number of beats, because the first one that was found
 * can be wrong. The tempo is that of the beats that open the part, because that bar can come later, when the person has
 * slowed down. The clicks go on until the first beat that was found, and arrive on it. `first` is the first beat of a bar, and
 * its click is higher. When nobody knows where a bar begins (`beatsPerBar` null), four clicks count and all of them are the same.
 */
export function clicksOf({ from, beats, downbeats, beatsPerBar }) {
  if (beats.length < 2) return null;
  const known = beatsPerBar !== null && downbeats.length > 0, count = known ? beatsPerBar : 4, beat = beatLength(beats.slice(0, count + 1));
  let start = beats[0] + (known ? placesOf(beats)[beats.indexOf(firstBar(beats, downbeats, count))] : 0) * beat - count * beat;
  while (start + (count - 1) * beat > from - beat / 4 + 1e-6) start -= count * beat;
  const before = [];
  for (let k = 0; start + k * beat < beats[0] - beat / 2; k += 1) before.push({ at: start + k * beat, first: known && k % count === 0 });
  const clicks = [...before, ...beats.map((at) => ({ at, first: known && downbeats.includes(at) }))];
  return { lead: near(from - start), clicks: clicks.map(({ at, first }) => ({ at: near(at - start), first })) };
}

const CLICK = 0.04, TONES = { beat: 1000, first: 1600 }; // seconds, hertz

/**
 * The recording of the part with its clicks: interleaved samples in, `lead` seconds longer out. A click is 0.4 of what the
 * recording reaches in its loud moments, so it stays softer. Everything is turned down together when the sum would clip.
 */
export function mixed(samples, rate, channels, { lead, clicks }) {
  const offset = Math.round(lead * rate), frames = samples.length / channels, out = new Float32Array((offset + frames) * channels);
  out.set(samples, offset * channels);
  const step = Math.round(rate / 10) * channels, peaks = [];
  for (let i = 0; i < samples.length; i += step) { let top = 0; for (let j = i; j < Math.min(samples.length, i + step); j += 1) top = Math.max(top, Math.abs(samples[j])); peaks.push(top); }
  peaks.sort((a, b) => a - b);
  const loud = 0.4 * (peaks[Math.floor(0.9 * (peaks.length - 1))] ?? 0);
  for (const { at, first } of clicks) {
    const start = Math.round(at * rate), turn = (2 * Math.PI * (first ? TONES.first : TONES.beat)) / rate;
    for (let i = 0; i < CLICK * rate && start + i < offset + frames; i += 1) for (let c = 0; c < channels; c += 1) out[(start + i) * channels + c] += loud * Math.exp(-i / (0.01 * rate)) * Math.sin(turn * i);
  }
  let top = 0;
  for (const one of out) top = Math.max(top, Math.abs(one));
  if (top > 1) for (let i = 0; i < out.length; i += 1) out[i] /= top;
  return out;
}
