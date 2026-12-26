// What Orpheus says of the beat jamai-core found in a recording (jamai_beats, Beat This!, called in music.mjs through
// jamai.mjs), and the clicks that let a person hear whether it is right.
//
// Numbers in, numbers and words out: nothing here opens a file or starts a program.
const near = (value) => Math.round(value * 1000) / 1000;
const median = (list) => { const sorted = [...list].sort((a, b) => a - b), half = sorted.length >> 1; return sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2; };

/** jamai-core's warnings in words. One that is not known here is given as it is. */
const WARNINGS = {
  no_downbeats: "it found no first beat of a bar",
  too_few_beats: "it found too few beats to be sure",
  "beat_interval_cv_above_0.20": "the beats are uneven",
  consecutive_downbeats: "two first beats follow each other",
  persistent_tempo_shift: "the beat becomes twice as fast or half as fast",
};
function said(warning, from) {
  const [, name, at] = /^(.*?)(?:@([\d.]+)s)?$/.exec(warning), words = WARNINGS[name];
  return words ? `${words}${at ? ` at ${near(Number(at) + from).toFixed(2)} s` : ""}` : warning;
}

/**
 * The beat of one part, in seconds of the recording: { bpm, between, beats, downbeats, bars, beatsPerBar, unsure? }.
 * jamai-core read the part cut out of the recording, so the start of the part is added to every time.
 *
 * `between` is the slowest and the fastest whole bar, for a person who does not keep one tempo. Null under two bars.
 * `bars` counts the first beats found, and the beats before the first one are not in it. `beatsPerBar` is null when no bar
 * has the usual number. `unsure` says each doubt.
 */
export function beatOf(read, from = 0) {
  const beats = read.beats.map((at) => near(at + from)), downbeats = read.downbeats.map((at) => near(at + from));
  const starts = downbeats.map((at) => beats.indexOf(at)), counts = starts.slice(1).map((start, i) => start - starts[i]);
  const usual = read.beats_per_bar_median ?? null, beatsPerBar = counts.includes(usual) ? usual : null; // a median between two numbers is no bar's
  const whole = counts.map((count, i) => [count, i]).filter(([count]) => count === beatsPerBar);
  const tempos = whole.map(([count, i]) => (60 * count) / (downbeats[i + 1] - downbeats[i]));
  const unsure = (read.warnings ?? []).map((warning) => said(warning, from)), odd = counts.length - whole.length;
  if (odd) unsure.push(beatsPerBar ? `${odd} of ${counts.length} bars do not have ${beatsPerBar} beats` : "the bars it found do not have the same number of beats");
  return {
    bpm: read.bpm === null ? null : Math.round(read.bpm * 10) / 10,
    between: tempos.length > 1 ? [Math.round(Math.min(...tempos)), Math.round(Math.max(...tempos))] : null,
    beats, downbeats, bars: downbeats.length, beatsPerBar, ...(unsure.length ? { unsure } : {}),
  };
}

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
 * slowed down. The clicks go on until the first beat that was found, and arrive on it. `first` is the first beat of a bar.
 * When no bar has the usual number, four clicks count, and none of them is a first.
 */
export function clicksOf({ from, beats, downbeats, beatsPerBar }) {
  if (beats.length < 2) return null;
  const starts = downbeats.map((at) => beats.indexOf(at)), usual = starts.findIndex((start, i) => starts[i + 1] - start === beatsPerBar), known = usual >= 0;
  const count = known ? beatsPerBar : 4, beat = median(beats.slice(1, count + 1).map((at, i) => at - beats[i]));
  let start = beats[0] + (known ? starts[usual] : 0) * beat - count * beat;
  while (start + (count - 1) * beat > from - beat / 4 + 1e-6) start -= count * beat;
  const before = [];
  for (let k = 0; start + k * beat < beats[0] - beat / 2; k += 1) before.push({ at: start + k * beat, first: known && k % count === 0 });
  const clicks = [...before, ...beats.map((at) => ({ at, first: downbeats.includes(at) }))];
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
