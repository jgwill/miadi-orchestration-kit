// What Orpheus says of the chords jamai-core read (jamai_chords_audio, called in music.mjs through jamai.mjs): the root
// and the third of each one, each with its own doubt, and the key when two readings of it agree.
//
// Numbers in, words out: nothing here opens a file or starts a program.
import { noteName } from "./recording.mjs";

const NAMES = Array.from({ length: 12 }, (_, i) => noteName(i).replace(/-?\d+$/, ""));
const HESITATES = 0.03; // jamai-core's own bar: under it, another root was nearly as strong on one of the beats

/** How long some of these sounds last between two moments. */
const during = (sounds, from, to) => sounds.reduce((sum, { at, seconds }) => sum + Math.max(0, Math.min(to, at + seconds) - Math.max(from, at)), 0);
const apart = (midi, root) => (((midi - root) % 12) + 12) % 12;

/** jamai-core and Orpheus name notes in sharps. A musician writes these two as flats. */
const spelled = (name) => name.replace(/^A#/, "Bb").replace(/^D#/, "Eb");

/** The third Orpheus's own notes give over this root while the chord lasts, by time held, or null when they give none. */
function ownThird(notes, root, from, to) {
  const [minor, major] = [3, 4].map((third) => during(notes.filter((one) => apart(one.midi, root) === third), from, to));
  return minor === major ? null : minor > major ? "minor" : "major";
}

/**
 * The chords of one part: [{ at, seconds, chord, root, third, perhaps?, unsure?: { root?, third? } }], from what
 * jamai-core read and the sounds Orpheus heard. The rules past jamai-core's own bar were found by comparing the reading with
 * the scores of four rendered pieces.
 *
 * - A stretch where Orpheus hears no note, and mostly silence, holds no chord: it is left out.
 * - The root is in doubt when another one is nearly as strong, when the chord lasts one beat, or when Orpheus hears no note in
 *   it.
 * - The third is certain only when both give it. jamai-core hears the overtones of the bass, and the fifth partial of a low G
 *   is a B, so a minor chord can come back major. Orpheus follows one pitch at a time, which is not fooled that way but
 *   seldom meets the third. It is never surer than the root. Null when no third was heard at all.
 * - `perhaps` is the richer chord jamai-core proposes, to be checked by ear.
 *
 * jamai-core also names a bass. Where it was not the root it was the written one 4 times out of 29, so it is not given.
 */
export function chordsOf(read, sounds = []) {
  const notes = sounds.filter((one) => one.note), out = [];
  for (const { t: at, d: seconds, n: beats, chord, force, extension } of read.chords ?? []) {
    const end = at + seconds, heard = during(notes, at, end) > 0;
    if (!chord || (!heard && during(sounds, at, end) < seconds / 2)) continue;
    const [, root, kind] = /^([A-G]#?)(.*)$/.exec(chord), over = NAMES.indexOf(root), unsure = {};
    if (force < HESITATES) unsure.root = "another root is nearly as strong";
    else if (beats === 1) unsure.root = "it lasts one beat";
    else if (!heard) unsure.root = "Orpheus hears no note there";
    const third = /sus/.test(extension ?? "") ? null : /^(m|dim)$/.test(kind) ? "minor" : "major", own = ownThird(notes, over, at, end);
    if (!third) unsure.third = own ? `only Orpheus hears one, ${own}` : "none was heard";
    else if (own !== third) unsure.third = own ? `Orpheus hears the ${own} one` : "only jamai-core hears it";
    else if (unsure.root) unsure.third = "it depends on the root";
    out.push({ at, seconds, chord: spelled(chord), root: spelled(root), third, ...(extension ? { perhaps: spelled(extension) } : {}), ...(Object.keys(unsure).length ? { unsure } : {}) });
  }
  return out;
}

/** The key when Orpheus's reading of the notes and jamai-core's of the chords agree, null when they do not, and both readings. */
export function keyOfBoth(own, read) {
  const [profile, ...functions] = [read.key_krumhansl?.[0]?.[0], ...(read.key_from_chords ?? []).map(([name]) => name)].filter(Boolean);
  const theirs = read.key ? { key: spelled(read.key) } : { key: null, between: [...new Set([profile, ...functions])].slice(0, 2).map(spelled) };
  const mine = own ? { ...own, key: spelled(own.key) } : null;
  return { ...(own && own.key === read.key ? mine : { key: null }), readings: [{ by: "Orpheus", ...(mine ?? { key: null }) }, { by: "jamai-core", ...theirs }] };
}
