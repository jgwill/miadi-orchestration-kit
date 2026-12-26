// A whole recording read at once: which parts are speech, singing or mouth drums, and in each musical part the sounds,
// their notes, the sounds without pitch, the beat and the bars.
//
// Samples in, numbers out. Nothing here opens a file, prints or imports from Node, and the FFT is handed in, so this
// file can move into @miadi/orpheus-measure beside segmentNotes (jgwill/miadi-orchestration-kit#300). It starts in the
// plugin because the packages of a host's Miadi checkout are rebuilt only when its app is refreshed.
//
// segmentNotes cuts frames of one voice into notes and gives notes to whatever it is handed. This starts from the
// attacks, so it also reads what has no pitch, and it says what it doubts.

export const RATE = 22050;
const STEP = 0.005; // about: a step is a whole number of samples, and every time is counted with the real one
const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
export const noteName = (midi) => `${NAMES[((Math.round(midi) % 12) + 12) % 12]}${Math.floor(Math.round(midi) / 12) - 1}`;
const db = (power) => 10 * Math.log10(power + 1e-12);
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const round = (value, digits = 2) => Math.round(value * 10 ** digits) / 10 ** digits;
const middle = (values) => (values.length ? Float64Array.from(values).sort()[values.length >> 1] : NaN);

// ── frames ───────────────────────────────────────────────────────────────────

/** Every 5 ms: the level in dB, how much the spectrum grew, where its weight is, and its share under 200 Hz and over 3 kHz. */
function frames(samples, rate, { rfft }) {
  const hop = Math.round(rate * STEP), count = Math.floor(samples.length / hop), size = 512, bins = size / 2 + 1;
  const window = Float64Array.from({ length: size }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (size - 1)));
  const [level, growth, centre, low, high] = Array.from({ length: 5 }, () => new Float64Array(count));
  const piece = new Float64Array(size), spectrum = { re: new Float64Array(bins), im: new Float64Array(bins) };
  let [older, old, now] = [new Float64Array(bins), new Float64Array(bins), new Float64Array(bins)];
  for (let f = 0; f < count; f += 1) {
    const mid = f * hop + (hop >> 1);
    let power = 0;
    for (let i = Math.max(0, mid - hop); i < Math.min(samples.length, mid + hop); i += 1) power += samples[i] * samples[i];
    level[f] = db(power / (2 * hop));
    if (level[f] < -65) { [older, old, now] = [old, now.fill(0), older]; continue; }
    for (let i = 0; i < size; i += 1) piece[i] = (samples[mid - size / 2 + i] ?? 0) * window[i];
    rfft(piece, size, spectrum);
    let sum = 1e-9;
    for (let k = 1; k < bins; k += 1) {
      const size4 = Math.sqrt(spectrum.re[k] ** 2 + spectrum.im[k] ** 2) / (size / 4), hz = (k * rate) / size;
      sum += size4;
      centre[f] += size4 * hz;
      if (hz < 200) low[f] += size4;
      if (hz > 3000) high[f] += size4;
      now[k] = Math.log1p(1000 * size4);
      if (now[k] > older[k]) growth[f] += now[k] - older[k];
    }
    centre[f] /= sum; low[f] /= sum; high[f] /= sum;
    [older, old, now] = [old, now, older];
  }
  return { step: hop / rate, count, level, growth, centre, low, high };
}

const PITCH_STEP = 2; // pitch is read every second frame, 10 ms

/**
 * The pitch every 10 ms as a MIDI number, NaN where there is none, and how clear it is (0 to 1). Several periods are kept
 * for each frame and one path is chosen through them, so a single frame does not jump an octave (Boersma 1993). Read under
 * 1200 Hz, so breath and consonants do not hide a voice heard through a phone.
 */
function pitches(samples, rate, { rfft, irfft }, { lowest = 60, highest = 1600 } = {}) {
  const soft = new Float32Array(samples.length >> 1), keep = Math.exp((-2 * Math.PI * 1200) / rate), hop = Math.round(rate * STEP);
  let one = 0, two = 0;
  for (let i = 0; i < samples.length; i += 1) { one += (1 - keep) * (samples[i] - one); two += (1 - keep) * (one - two); if (i & 1) soft[i >> 1] = two; }
  rate /= 2; // every second sample is enough under 1200 Hz, so a hop of the frames is a pitch step here
  const count = Math.floor(soft.length / hop), size = 512, bins = size + 1;
  const first = Math.floor(rate / highest), last = Math.min(size - 2, Math.ceil(rate / lowest));
  const piece = new Float64Array(size), spectrum = { re: new Float64Array(bins), im: new Float64Array(bins) };
  const power = { re: new Float64Array(bins), im: new Float64Array(bins) }, lags = new Float64Array(2 * size), alike = new Float64Array(size);
  const choices = [];
  for (let f = 0; f < count; f += 1) {
    const start = f * hop + (hop >> 1) - size / 2;
    let mean = 0, energy = 0;
    for (let i = 0; i < size; i += 1) mean += piece[i] = soft[start + i] ?? 0;
    mean /= size;
    for (let i = 0; i < size; i += 1) { piece[i] -= mean; energy += piece[i] ** 2; }
    const found = [];
    if (db(energy / size) > -62) {
      rfft(piece, 2 * size, spectrum);
      for (let k = 0; k < bins; k += 1) power.re[k] = spectrum.re[k] ** 2 + spectrum.im[k] ** 2;
      irfft(power, 2 * size, lags);
      let both = 2 * energy;
      for (let lag = 0; lag <= last + 1; lag += 1) { alike[lag] = (2 * lags[lag]) / (both + 1e-12); both -= piece[lag] ** 2 + piece[size - 1 - lag] ** 2; }
      for (let lag = first; lag <= last; lag += 1) {
        const [before, here, after] = [alike[lag - 1], alike[lag], alike[lag + 1]];
        if (here <= 0.4 || here <= before || here < after) continue;
        const shift = (before - after) / (2 * (before - 2 * here + after) || 1);
        found.push({ hz: rate / (lag + shift), clear: Math.min(1, here - 0.25 * (before - after) * shift) });
      }
      found.sort((a, b) => b.clear + 0.01 * Math.log2(b.hz) - a.clear - 0.01 * Math.log2(a.hz));
    }
    choices.push([{ hz: 0, clear: 0 }, ...found.slice(0, 7)]);
  }
  const SILENT = 0.45, OCTAVE = 0.02, JUMP = 0.5, TURN = 0.12;
  const own = (one) => (one.hz ? 1 - one.clear + OCTAVE * Math.log2(highest / one.hz) : SILENT);
  const back = [];
  let cost = (choices[0] ?? []).map(own);
  for (let f = 1; f < count; f += 1) {
    const past = choices[f - 1], from = [];
    cost = choices[f].map((one, at) => {
      let best = Infinity;
      past.forEach((other, j) => {
        const move = !one.hz && !other.hz ? 0 : !one.hz || !other.hz ? TURN : JUMP * Math.abs(Math.log2(one.hz / other.hz));
        if (cost[j] + move < best) { best = cost[j] + move; from[at] = j; }
      });
      return best + own(one);
    });
    back.push(from);
  }
  const midi = new Float64Array(count).fill(NaN), clear = new Float64Array(count);
  let at = cost.indexOf(Math.min(...cost));
  for (let f = count - 1; f >= 0; f -= 1) {
    const one = choices[f][at];
    if (one.hz) { midi[f] = 69 + 12 * Math.log2(one.hz / 440); clear[f] = one.clear; }
    if (f) at = back[f - 1][at];
  }
  return { count, midi, clear };
}

// ── sounds ───────────────────────────────────────────────────────────────────

/** The highest value within `reach` frames on each side. */
function around(values, reach) {
  const out = new Float64Array(values.length), queue = [];
  let head = 0, right = 0;
  for (let i = 0; i < values.length; i += 1) {
    for (; right < Math.min(values.length, i + reach); right += 1) {
      while (queue.length > head && values[queue[queue.length - 1]] <= values[right]) queue.pop();
      queue.push(right);
    }
    while (queue[head] < i - reach) head += 1;
    out[i] = values[queue[head]];
  }
  return out;
}

/** Where a sound starts: the spectrum grows and the level rises, or the level comes back up from a deep valley. */
function attacks({ count, level, growth }) {
  const near = around(level, Math.round(2 / STEP)), heard = (f) => Math.max(-50, near[f] - 38), found = [];
  const reach = Math.round(0.35 / STEP), fresh = new Float64Array(count);
  for (let f = 0; f < count; f += 10) {
    const usual = middle(growth.subarray(Math.max(0, f - reach), f + reach));
    for (let i = f; i < Math.min(count, f + 10); i += 1) fresh[i] = growth[i] - usual;
  }
  const rises = (f) => {
    let from = Infinity, to = -Infinity;
    for (let i = Math.max(0, f - 6); i < f; i += 1) from = Math.min(from, level[i]);
    for (let i = f; i < Math.min(count, f + 4); i += 1) to = Math.max(to, level[i]);
    return to - Math.max(from, near[f] - 50);
  };
  // a recording, or a stretch of one, can start inside a sound
  if (count > 4 && level[2] > heard(2)) found.push({ f: 0, rise: 9 });
  for (let f = 1; f < count; f += 1) {
    let top = true, loudest = -Infinity, rise = 0, start = f, steepest = -Infinity;
    for (let i = Math.max(0, f - 6); top && i <= Math.min(count - 1, f + 6); i += 1) if (fresh[i] > fresh[f] || (fresh[i] === fresh[f] && i < f)) top = false;
    if (!top) continue;
    for (let i = f; i <= Math.min(count - 1, f + 10); i += 1) loudest = Math.max(loudest, level[i]);
    if (loudest < heard(f)) continue;
    for (let i = Math.max(1, f - 4); i <= Math.min(count - 1, f + 4); i += 1) rise = Math.max(rise, rises(i));
    if (!(rise >= 9 && fresh[f] > 15) && !(rise >= 6 && fresh[f] > 70)) continue;
    for (let i = Math.max(1, f - 5); i <= Math.min(count - 2, f + 5); i += 1) if (level[i + 1] - level[i - 1] > steepest) { steepest = level[i + 1] - level[i - 1]; start = i; }
    const before = found[found.length - 1];
    if (before && (start - before.f) * STEP < 0.05) before.rise = Math.max(before.rise, rise);
    else found.push({ f: start, rise });
  }
  const even = Float64Array.from(level, (_, f) => { let sum = 0, n = 0; for (let i = Math.max(0, f - 2); i <= Math.min(count - 1, f + 2); i += 1) { sum += level[i]; n += 1; } return sum / n; });
  const valleys = [];
  found.forEach(({ f: from }, at) => {
    const stop = found[at + 1]?.f ?? count;
    let top = even[from], floor = Infinity, where = from;
    for (let f = from; f < stop; f += 1) {
      if (floor === Infinity) top = Math.max(top, even[f]);
      if (even[f] < Math.min(floor, top - 9)) { floor = even[f]; where = f; }
      if (even[f] > Math.max(floor + 9, heard(f))) {
        if ((where - from) * STEP >= 0.03 && (stop - where) * STEP > 0.05) valleys.push({ f: where, rise: even[f] - floor });
        top = even[f]; floor = Infinity;
      }
    }
  });
  return [...found, ...valleys].sort((a, b) => a.f - b.f);
}

/** The steady pitches inside one sound: the cuts that cost least when each kept pitch costs the same (least squares). */
function steady(voiced) {
  const SPREAD = 0.35, EACH = 10, SHORTEST = 5, runs = [];
  for (const one of voiced) { const run = runs[runs.length - 1]; if (run && one.f === run[run.length - 1].f + 1) run.push(one); else runs.push([one]); }
  return runs.flatMap((run) => {
    const n = run.length, sum = [0], square = [0];
    run.forEach(({ midi }, i) => { sum.push(sum[i] + midi); square.push(square[i] + midi * midi); });
    const cost = (a, b) => (square[b] - square[a] - (sum[b] - sum[a]) ** 2 / (b - a)) / (2 * SPREAD ** 2);
    const best = [0], from = [0];
    for (let b = 1; b <= n; b += 1) {
      best[b] = cost(0, b) + EACH; from[b] = 0;
      for (let a = SHORTEST; a <= b - SHORTEST; a += 1) if (best[a] + cost(a, b) + EACH < best[b]) { best[b] = best[a] + cost(a, b) + EACH; from[b] = a; }
    }
    const cuts = [];
    for (let b = n; b > 0; b = from[b]) cuts.unshift(run.slice(from[b], b));
    return cuts;
  });
}

const slides = (cut) => Math.abs(cut[cut.length - 1].midi - cut[0].midi) > Math.max(0.6, 0.05 * cut.length);

/** The pitch a short or sliding sound is heard at: the middle one, counting the loud frames more. */
function weighed(cut) {
  const sorted = [...cut].sort((a, b) => a.midi - b.midi), half = sorted.reduce((sum, one) => sum + one.loud, 0) / 2;
  let sum = 0;
  return sorted.find((one) => (sum += one.loud) >= half).midi;
}

/**
 * The notes a voice holds in one sound, each { frames, midi }. A wobble under 0.8 of a semitone is one note, a slide
 * belongs to the note it reaches, and a tail under 80 ms to the note it leaves.
 */
function heldNotes(voiced) {
  const notes = steady(voiced).map((frames) => ({ frames, core: frames }));
  const pitchOf = ({ core }) => middle(core.map((one) => one.midi));
  for (let i = 1; i < notes.length;) {
    const [a, b] = [notes[i - 1], notes[i]], frames = [...a.frames, ...b.frames];
    const joined = b.frames[0].f === a.frames[a.frames.length - 1].f + 1;
    const core = Math.abs(pitchOf(a) - pitchOf(b)) < 0.8 ? [...a.core, ...b.core] : b.core.length < 8 ? a.core : a.core.length < 5 || (joined && a.core.length < 14 && slides(a.core)) ? b.core : null;
    if (core) { notes.splice(i - 1, 2, { frames, core }); i = 1; } else i += 1;
  }
  return notes.map((note) => ({ frames: note.frames, midi: note.core.length < 12 || slides(note.core) ? weighed(voiced.length < 16 ? note.frames : note.core) : pitchOf(note) }));
}

/** Every sound of the recording, with what was measured of it. Times are in seconds from the first sample. */
function sounds(frame, pitch) {
  const { step, count, level } = frame, starts = attacks(frame);
  return starts.map(({ f: from, rise }, at) => {
    const stop = starts[at + 1]?.f ?? count;
    let top = -Infinity, end = from + 1;
    for (let f = from; f < stop; f += 1) {
      top = Math.max(top, level[f]);
      if (f - from > 3 && level[f] < Math.max(top - 26, -56)) {
        let comes = false;
        for (let i = f; i < Math.min(stop, f + 6); i += 1) if (level[i] > top - 22) comes = true;
        if (!comes) break;
      }
      end = f + 1;
    }
    const voiced = [], slopes = [];
    for (let f = Math.floor(from / PITCH_STEP); f < Math.min(pitch.count, Math.ceil(end / PITCH_STEP)); f += 1) if (!Number.isNaN(pitch.midi[f])) voiced.push({ f, at: f * PITCH_STEP * step, midi: pitch.midi[f], clear: pitch.clear[f], loud: 10 ** (level[Math.min(count - 1, f * PITCH_STEP)] / 20) });
    const usual = middle(voiced.map((one) => one.midi)), stray = voiced.filter((one) => Math.abs(one.midi - usual) > 7);
    if (stray.length < 0.25 * voiced.length) for (const one of stray) voiced.splice(voiced.indexOf(one), 1);
    for (let i = 3; i < voiced.length; i += 1) if (voiced[i].f === voiced[i - 3].f + 3) slopes.push(Math.abs(voiced[i].midi - voiced[i - 3].midi));
    let held = 0; // the longest stretch that stays within a semitone and a little
    for (let i = 0; i < voiced.length && voiced.length - i > held; i += 1) {
      let [lowest, highest, j] = [Infinity, -Infinity, i];
      for (; j < voiced.length && (j === i || voiced[j].f === voiced[j - 1].f + 1); j += 1) {
        lowest = Math.min(lowest, voiced[j].midi); highest = Math.max(highest, voiced[j].midi);
        if (highest - lowest > 1.1) break;
      }
      held = Math.max(held, j - i);
    }
    const shape = { centre: 0, low: 0, high: 0 };
    let weight = 1e-12, body = 0;
    for (let f = from; f < end; f += 1) {
      if (level[f] > top - 15) body += 1;
      if (f >= from + 60) continue;
      const loud = 10 ** (level[f] / 20);
      weight += loud;
      for (const key of Object.keys(shape)) shape[key] += frame[key][f] * loud;
    }
    for (const key of Object.keys(shape)) shape[key] /= weight;
    const each = PITCH_STEP * step, seconds = (end - from) * step;
    return { at: from * step, end: end * step, seconds, body: body * step, level: top, rise, ...shape, voiced, sung: Math.min(seconds, voiced.length * each), held: held * each, slope: slopes.length ? middle(slopes) : 0.5 };
  });
}

// ── speech or music ──────────────────────────────────────────────────────────

/**
 * How much one sound leans to music (above 0) or to speech (below). A sung pitch stays where it is, a spoken one slides,
 * and a sound made on purpose comes out of silence. The weights are a logistic fit over 722 sounds: machine voices in
 * English and French, the same sentences sung by a vocoder on a known melody, synthetic hums and mouth drums, and one real
 * recording. Fitted without the real recording, they already separated its parts.
 */
function lean(sound) {
  const pitched = sound.sung >= 0.05;
  const evidence = -0.8 + 0.044 * Math.min(50, sound.rise) + (pitched ? -2.2 + 8.7 * Math.min(0.4, sound.held) + 1.22 * Math.min(1, sound.held / sound.sung) - 2 * Math.min(1, sound.slope) : 0);
  return clamp(evidence, -3, 3) * clamp(sound.seconds / 0.3, 1, 4);
}

/** The sounds in runs of speech and of music. A change of side costs less where there is a pause. */
function runs(all, spoken) {
  const words = (sound) => (!spoken ? 0 : spoken.some((one) => sound.at < one.end && sound.end > one.start) ? -0.7 : 0.7);
  const leans = all.map((sound) => lean(sound) + words(sound)), back = [];
  let cost = [leans[0] / 2, -leans[0] / 2];
  for (let i = 1; i < all.length; i += 1) {
    const change = 7.5 - 4.5 * clamp((all[i].at - all[i - 1].end) / 0.3, 0, 1);
    back.push([0, 1].map((side) => (cost[1 - side] + change < cost[side] ? 1 - side : side)));
    cost = [0, 1].map((side) => Math.min(cost[side], cost[1 - side] + change) + (side ? -leans[i] : leans[i]) / 2);
  }
  const sides = [];
  for (let i = all.length - 1, side = cost[1] < cost[0] ? 1 : 0; i >= 0; i -= 1) { sides[i] = side; if (i) side = back[i - 1][side]; }
  const out = [];
  all.forEach((sound, i) => {
    const run = out[out.length - 1];
    if (run && run.music === Boolean(sides[i]) && sound.at - run.sounds[run.sounds.length - 1].end < 1.5) { run.sounds.push(sound); run.lean += leans[i]; }
    else out.push({ music: Boolean(sides[i]), sounds: [sound], lean: leans[i] });
  });
  return out;
}

// ── one musical part ─────────────────────────────────────────────────────────

/** A sound with no pitch, in one of four kinds: low, click, bright short, bright long. */
function hit(sound) {
  const bright = sound.high >= 0.3 || sound.centre >= 2500, low = sound.low >= 0.3 || sound.centre < 700;
  const kind = low && sound.body > 0.02 ? "low" : sound.body <= 0.06 ? "click" : bright ? (sound.seconds >= 0.17 ? "bright long" : "bright short") : sound.centre < 1500 ? "low" : "bright short";
  return { hit: kind, ...(low || bright || sound.body <= 0.06 ? {} : { unsure: "between low and bright" }) };
}

/** The notes of one sound, or the one hit it is. */
function named(sound) {
  const base = { at: sound.at, seconds: sound.seconds };
  const clear = sound.voiced.length ? sound.voiced.reduce((sum, one) => sum + one.clear, 0) / sound.voiced.length : 0;
  const share = sound.sung / sound.seconds;
  // a drum of the mouth starts above 60 Hz and falls: its pitch is not a note
  const deep = middle(sound.voiced.map((one) => one.midi)), falls = sound.voiced.length > 2 && sound.voiced[0].midi - sound.voiced[sound.voiced.length - 1].midi > 3 && deep < 45;
  if (falls || (deep < 40 && sound.seconds < 0.2 && sound.low >= 0.3) || sound.body <= 0.03 || !(share >= 0.5 || (sound.sung >= 0.025 && sound.centre < 2200 && clear >= 0.75))) return [{ ...base, ...hit(sound) }];
  return heldNotes(sound.voiced).map(({ frames: cut, midi }, i, list) => {
    const whole = Math.round(midi), cents = Math.round(100 * (midi - whole)), sure = cut.reduce((sum, one) => sum + one.clear, 0) / cut.length;
    const at = i ? cut[0].at : sound.at, until = list[i + 1]?.frames[0].at ?? sound.end, from = middle(cut.slice(0, 3).map((one) => one.midi)), arrives = cut.findIndex((one) => Math.abs(one.midi - midi) < 0.5);
    const doubts = [
      ...(sure < 0.8 ? ["faint pitch"] : []),
      ...(cut.length < 8 && share < 0.8 ? ["short pitch"] : []),
      ...(Math.abs(cents) >= 40 ? [`or ${noteName(whole + Math.sign(cents))}`] : []),
    ];
    return {
      at, seconds: until - at, note: noteName(whole), midi: whole, cents, hz: 440 * 2 ** ((midi - 69) / 12),
      ...(!i && Math.abs(midi - from) >= 0.9 && Math.round(from) !== whole && arrives >= 3 && (arrives >= 6 || arrives > 0.2 * cut.length) ? { from: noteName(from) } : {}),
      ...(doubts.length ? { unsure: doubts.join(", ") } : {}),
    };
  });
}

const SPAN = 4, SLOT = 0.005, SLOTS = Math.round(SPAN / SLOT) + 1, BEATS = [60, 190];
let combs = null;

/** For every tempo: how well the time between two attacks falls on its beats, halves and quarters. */
function fits(times, weights) {
  combs ??= Array.from({ length: BEATS[1] - BEATS[0] + 1 }, (_, i) => {
    const bpm = BEATS[0] + i;
    return { bpm, usual: 0.8 + 0.2 * Math.exp(-0.5 * (Math.log2(bpm / 115) / 0.8) ** 2), comb: Float64Array.from({ length: SLOTS }, (_, d) => [1, 2, 4].reduce((sum, parts) => sum + Math.cos((2 * Math.PI * d * SLOT * parts * bpm) / 60) / 3, 0)) };
  });
  const apart = new Float64Array(SLOTS), used = new Set();
  let total = 1e-12;
  for (let i = 0; i < times.length; i += 1) for (let j = i + 1; j < times.length && times[j] - times[i] < SPAN; j += 1) {
    const slot = Math.round((times[j] - times[i]) / SLOT), weight = weights[i] * weights[j] * (1 - (0.6 * (times[j] - times[i])) / SPAN);
    apart[slot] += weight; total += weight; used.add(slot);
  }
  return combs.map(({ bpm, usual, comb }) => { let sum = 0; for (const slot of used) sum += apart[slot] * comb[slot]; return { bpm, fit: (sum / total) * usual }; });
}

/**
 * The tempos a part can be read at, the best first: { said, readings: [{ bpm, sure, counted?, slots, off, step }] }. Attacks
 * are compared only with those of the next four seconds, so a person may drift. `sure` is the share of 200 shuffled
 * versions of the same part whose own best tempo fits less well: speech and loose rhythm stay low, a kept beat goes to 1.
 * `said` is "sure" from 0.95 when no other tempo comes near, and "unsure" otherwise. `counted` marks the same beat counted
 * twice or half as fast. Null under five attacks.
 */
export function tempo(parts) {
  const starts = [];
  for (const { at, level = -20, joined = false } of parts) {
    const last = starts[starts.length - 1], weight = 10 ** (level / 60) * (joined ? 0.4 : 1);
    // a click and the note it starts are one attack
    if (last && at - last.at < 0.095) last.weight = Math.max(last.weight, weight); else starts.push({ at, weight });
  }
  if (starts.length < 5) return null;
  const times = starts.map((one) => one.at - starts[0].at), weights = starts.map((one) => one.weight);
  const all = fits(times, weights), top = all.reduce((a, b) => (b.fit > a.fit ? b : a));
  // over 150 a person more often counts every second beat
  const half = top.bpm > 150 ? all.filter((one) => Math.abs(2 * one.bpm - top.bpm) <= 2).reduce((a, b) => (b.fit > a.fit ? b : a)) : top, best = half.fit >= 0.6 * top.fit ? half : top;
  const others = [];
  let seed = 11;
  const chance = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2 ** 32; };
  const between = times.slice(1).map((time, i) => time - times[i]);
  for (let turn = 0; turn < 200; turn += 1) {
    const shuffled = [...between];
    for (let i = shuffled.length - 1; i > 0; i -= 1) { const j = Math.floor(chance() * (i + 1)); [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]; }
    let time = 0;
    const other = [0, ...shuffled.map((gap) => (time += gap * (0.75 + 0.5 * chance())))];
    others.push(Math.max(...fits(other, weights).map((one) => one.fit)));
  }
  const counted = (bpm) => (Math.abs(bpm - 2 * best.bpm) <= 3 ? "twice as fast" : Math.abs(2 * bpm - best.bpm) <= 3 ? "half as fast" : null);
  const peaks = all.filter((one, i) => one.fit > (all[i - 1]?.fit ?? -1) && one.fit >= (all[i + 1]?.fit ?? -1) && Math.abs(one.bpm - best.bpm) > 3 && one.fit > 0.28 * top.fit).sort((a, b) => b.fit - a.fit);
  const share = (one) => others.filter((fit) => fit < one.fit).length / others.length;
  const rival = peaks.find((one) => !counted(one.bpm)), sure = share(top) >= 0.95 && !(rival?.fit > 0.6 * top.fit);
  const readings = [{ ...best, fit: top.fit }, ...peaks.filter((one) => counted(one.bpm)).slice(0, 1), ...(sure ? [] : peaks.filter((one) => !counted(one.bpm)).slice(0, 2))].map((one) => {
    // the sixteenth each attack falls on. The grid follows the person: it moves a third of the way to every attack
    const step = 15 / one.bpm, slots = [];
    let zero = 0, off = 0;
    for (const time of times) { const slot = Math.round((time - zero) / step), late = time - zero - slot * step; slots.push(slot); off += Math.abs(late) / times.length; zero += late / 3; }
    return { bpm: one.bpm, sure: share(one), ...(counted(one.bpm) ? { counted: counted(one.bpm) } : {}), step, off, slots: starts.map(({ at }, i) => ({ at, slot: slots[i] })) };
  });
  return { said: sure ? "sure" : "unsure", readings };
}

/** The notes, hits, tempo and bars of one musical part. */
function music(all) {
  // breath and lips before, after and between the sounds of a phrase are not in it
  const loud = middle(all.map((sound) => sound.level)), meant = (sound) => sound.sung >= 0.05 || sound.level > loud - 12;
  const first = all.findIndex(meant), last = all.findLastIndex(meant);
  if (last >= 0 && all[last + 1]?.at - all[last].end > 0.25) all = all.slice(0, last + 1);
  if (first > 0 && all[first].at - all[first - 1].end > 0.25) all = all.slice(first);
  const read = all.filter((sound) => sound.level >= loud - 25).flatMap((sound) => named(sound).map((one, i) => ({ ...one, level: sound.level, joined: i > 0 })));
  const beat = tempo(read), end = all[all.length - 1].end, notes = read.filter((one) => one.note), hits = read.filter((one) => one.hit);
  const sung = notes.reduce((sum, one) => sum + one.seconds, 0), struck = hits.length / read.length;
  return {
    kind: !hits.length || (struck < 0.15 && sung > 0.5) ? "sung" : !notes.length || (struck > 0.85 && sung < 1) ? "mouth drums" : "sung with mouth drums",
    from: all[0].at, to: end,
    sounds: read.map(({ level, joined, hz, ...one }) => ({
      ...one, at: round(one.at), seconds: round(one.seconds), ...(one.note ? { hz: round(hz, 1) } : {}),
    })),
    tempo: beat && { said: beat.said, readings: beat.readings.map(({ bpm, sure, counted, step, off, slots }) => {
      const beats = (end - all[0].at) / (4 * step);
      return {
        bpm, sure: round(sure), ...(counted ? { counted } : {}), beats: round(beats, 1), barsOfFour: round(beats / 4, 1), offBeatMs: Math.round(off * 1000), chanceMs: Math.round(step * 250),
        sixteenths: read.map((one) => slots.findLast((start) => start.at <= one.at + 1e-6).slot),
      };
    }) },
  };
}

/**
 * The beat of a part readRecording gave, in the form jamai-core reads: { bpm, beats }, the beats in seconds from the start of
 * the recording, even, at the first tempo given. Null when the part has no tempo.
 */
export function beatsOf({ from, to, tempo: beat }) {
  const bpm = beat?.readings[0]?.bpm;
  return bpm ? { bpm, beats: Array.from({ length: Math.ceil(((to - from) * bpm) / 60) }, (_, i) => round(from + (i * 60) / bpm, 3)) } : null;
}

// ── the whole recording ──────────────────────────────────────────────────────

/**
 * Read mono samples: { seconds, parts: [{ kind, from, to, unsure?, sounds?, tempo? }] }, with kind one of "speech", "sung",
 * "mouth drums", "sung with mouth drums" and "silence".
 *
 * `spoken` is a transcript's timed pieces, [{ start, end }] in seconds: it leans the choice and never makes it, because a
 * transcript also writes mouth drums as words. `asMusic` reads everything as one musical part, for a stretch a person or a
 * companion has already chosen. `offset` is added to every time.
 */
export function readRecording(samples, rate, fft, { spoken = null, asMusic = false, offset = 0 } = {}) {
  const seconds = samples.length / rate, all = samples.length >= rate * 0.05 ? sounds(frames(samples, rate, fft), pitches(samples, rate, fft)) : [];
  const parts = [], shift = (time) => round(time + offset);
  // the sounds next to a musical part that lean to music too, as far as they do
  const reaches = (beside, edge) => {
    let sum = 0, most = 1, reach = null;
    for (const sound of beside) { if (Math.abs(sound.at - edge) > 2) break; sum += lean(sound); if (sum > most) { most = sum; reach = sound; } }
    return reach;
  };
  // the stretch inside speech that leans most to music, when it lasts
  const within = (heard) => {
    let best = null, sum = 0, first = 0;
    heard.forEach((sound, i) => {
      if (sum <= 0) { sum = 0; first = i; }
      sum += lean(sound);
      if (sum > (best?.sum ?? 5) && sound.end - heard[first].at > 1.5) best = { sum, from: heard[first].at, to: sound.end };
    });
    return best;
  };
  const silence = (from, to) => { if (to - from >= 1) parts.push({ kind: "silence", from, to }); };
  let last = 0;
  const pieces = !all.length ? [] : asMusic ? [{ music: true, sounds: all, lean: all.reduce((sum, sound) => sum + lean(sound), 0), asked: true }] : runs(all, spoken);
  pieces.forEach((run, i) => {
    const [from, to] = [run.sounds[0].at, run.sounds[run.sounds.length - 1].end], next = pieces[i + 1], doubts = [];
    silence(last, from);
    if (!run.asked && (Math.abs(run.lean) < 6 || Math.abs(run.lean) / run.sounds.length < 0.2)) doubts.push(run.music ? "it could be speech" : "it could be singing");
    const inside = run.music ? null : within(run.sounds);
    if (inside) doubts.push(`${shift(inside.from)} to ${shift(inside.to)} s could be music`);
    if (run.asked && run.lean < 0) doubts.push("it sounds more like speech");
    if (run.music && !run.asked) {
      const [start, stop] = [reaches([...(pieces[i - 1]?.sounds ?? [])].reverse(), from), reaches(next?.sounds ?? [], to)];
      if (start) doubts.push(`it may start at ${shift(start.at)} s`);
      if (stop) doubts.push(`it may run to ${shift(stop.end)} s`);
    }
    parts.push({ from, to, ...(run.music ? music(run.sounds) : { kind: "speech" }), ...(doubts.length ? { unsure: doubts.join(", ") } : {}) });
    last = to;
  });
  silence(last, seconds);
  return { seconds: round(seconds), parts: parts.map(({ kind, from, to, unsure, sounds: heard, tempo: beat }) => ({ kind, from: shift(from), to: shift(to), ...(unsure ? { unsure } : {}), ...(heard ? { tempo: beat, sounds: heard.map((one) => ({ ...one, at: shift(one.at) })) } : {}) })) };
}

