// What Orpheus says of the chords jamai-core read (jamai_chords_audio, called in music.mjs through jamai.mjs): the root,
// the third and the bass of each one, each with its own doubt, and the key when two readings of it agree.
//
// Numbers in, words out: nothing here opens a file or starts a program.
import { noteName } from "./recording.mjs";

const NAMES = Array.from({ length: 12 }, (_, i) => noteName(i).replace(/-?\d+$/, ""));
/** The notes of the four kinds of chord jamai-core names, in semitones over the root. */
const NOTES = { "": [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], dim: [0, 3, 6] };
const HESITATES = 0.03; // jamai-core's own bar: under it, another root was nearly as strong on one of the beats

/** The third Orpheus's own notes give over this root while the chord lasts, by time held, or null when they give none. */
function ownThird(sounds, root, from, to) {
  const held = { 3: 0, 4: 0 };
  for (const { midi, at, seconds } of sounds) {
    const over = (((midi - root) % 12) + 12) % 12;
    if (over === 3 || over === 4) held[over] += Math.max(0, Math.min(to, at + seconds) - Math.max(from, at));
  }
  return held[3] === held[4] ? null : held[3] > held[4] ? "minor" : "major";
}

/**
 * The chords of one part: [{ at, seconds, chord, root, third, bass?, perhaps?, unsure?: { root?, third?, bass? } }].
 *
 * jamai-core hears the overtones of the bass, and the fifth partial of a low G is a B, so a minor chord can come back major.
 * Orpheus follows one pitch at a time, which is not fooled that way but seldom meets the third. So the third is certain only
 * when both give it. `third` is null when no third was heard at all. `bass` is there when it is not the root. `perhaps` is
 * the richer chord jamai-core proposes, to be checked by ear.
 */
export function chordsOf(read, sounds = []) {
  const notes = sounds.filter((one) => one.note), beats = read.per_unit ?? [];
  return (read.chords ?? []).filter((one) => one.chord).map(({ t: at, d: seconds, chord, force, bass, extension }) => {
    const [, root, kind] = /^([A-G]#?)(.*)$/.exec(chord), over = NAMES.indexOf(root), unsure = {};
    const third = /sus/.test(extension ?? "") ? null : /^(m|dim)$/.test(kind) ? "minor" : "major", own = ownThird(notes, over, at, at + seconds);
    if (force < HESITATES) unsure.root = "another root is nearly as strong";
    if (!third) unsure.third = own ? `only Orpheus hears one, ${own}` : "none was heard";
    else if (own !== third) unsure.third = own ? `Orpheus hears the ${own} one` : "only jamai-core hears it";
    if (bass && bass !== root) {
      const during = beats.filter((one) => one.t >= at - 1e-6 && one.t < at + seconds - 1e-6), same = during.filter((one) => one.bass === bass).length;
      if (!NOTES[kind]?.includes((NAMES.indexOf(bass) - over + 12) % 12)) unsure.bass = "it is not a note of the chord";
      else if (same < (2 / 3) * during.length) unsure.bass = `on ${same} of ${during.length} beats`;
    }
    return { at, seconds, chord, root, third, ...(bass && bass !== root ? { bass } : {}), ...(extension ? { perhaps: extension } : {}), ...(Object.keys(unsure).length ? { unsure } : {}) };
  });
}

/** The key when Orpheus's reading of the notes and jamai-core's of the chords agree, null when they do not, and both readings. */
export function keyOfBoth(own, read) {
  const [profile, ...functions] = [read.key_krumhansl?.[0]?.[0], ...(read.key_from_chords ?? []).map(([name]) => name)].filter(Boolean);
  const theirs = read.key ? { key: read.key } : { key: null, between: [...new Set([profile, ...functions])].slice(0, 2) };
  return {
    ...(own && own.key === read.key ? own : { key: null }),
    readings: [{ by: "Orpheus", ...(own ?? { key: null }) }, { by: "jamai-core", ...theirs }],
  };
}
