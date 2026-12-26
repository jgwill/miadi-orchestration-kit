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
 * `bars` counts the first beats found, and the beats before the first one are not in it. `unsure` says each doubt.
 */
export function beatOf(read, from = 0) {
  const beats = read.beats.map((at) => near(at + from)), downbeats = read.downbeats.map((at) => near(at + from));
  const starts = downbeats.map((at) => beats.indexOf(at)), counts = starts.slice(1).map((start, i) => start - starts[i]);
  const beatsPerBar = read.beats_per_bar_median ?? null, whole = counts.map((count, i) => [count, i]).filter(([count]) => count === beatsPerBar);
  const tempos = whole.map(([count, i]) => (60 * count) / (downbeats[i + 1] - downbeats[i]));
  const unsure = (read.warnings ?? []).map((warning) => said(warning, from)), odd = counts.length - whole.length;
  if (odd) unsure.push(`${odd} of ${counts.length} bars do not have ${beatsPerBar} beats`);
  return {
    bpm: read.bpm === null ? null : Math.round(read.bpm * 10) / 10,
    between: tempos.length > 1 ? [Math.round(Math.min(...tempos)), Math.round(Math.max(...tempos))] : null,
    beats, downbeats, bars: downbeats.length, beatsPerBar, ...(unsure.length ? { unsure } : {}),
  };
}

/**
 * The clicks over one part: { lead, clicks: [{ at, first }] }. `lead` is the length of the bar of clicks that comes before
 * the recording, and `at` counts from the start of that bar. A time of the recording is `at - lead + from`.
 *
 * That bar has the tempo of the first bar, and its clicks lie so that they arrive on the first "one", also when the phrase
 * begins before it. They go on until the first beat that was found. `first` is the first beat of a bar. When no whole bar
 * was found, four clicks come before and none of them is a first.
 */
export function clicksOf({ from, beats, downbeats }) {
  if (beats.length < 2) return null;
  const known = downbeats.length > 1, count = known ? beats.indexOf(downbeats[1]) - beats.indexOf(downbeats[0]) : 4, one = downbeats[0] ?? beats[0];
  const beat = known ? (downbeats[1] - downbeats[0]) / count : median(beats.slice(1).map((at, i) => at - beats[i]));
  const lead = count * beat, before = [];
  for (let k = 1; one - k * beat >= from - lead - 1e-6; k += 1) if (one - k * beat < beats[0] - beat / 2) before.unshift({ at: one - k * beat, first: known && k % count === 0 });
  const clicks = [...before, ...beats.map((at) => ({ at, first: downbeats.includes(at) }))];
  return { lead: near(lead), clicks: clicks.map(({ at, first }) => ({ at: Math.max(0, near(at - from + lead)), first })) };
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
