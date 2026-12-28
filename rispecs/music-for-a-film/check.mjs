#!/usr/bin/env node
// Checks the two files of music-for-a-film.spec.md: a cue sheet, and the request of the film it answers. It reads JSON and
// the sha256 of the sound when the sound is beside the sheet. It does not listen: a wrong beat written neatly passes.
//
//   node check.mjs <cue-sheet.json> [<request.json>]
//
// Exit 0 when everything holds, 1 when something does not, 2 when a file cannot be read.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SHEET = "miadi.cue-sheet.v1", REQUEST = "miadi.music-request.v1", SHA = /^[0-9a-f]{64}$/;
const same = (a, b) => Math.abs(a - b) < 0.0015; // times are written to the millisecond
const time = (value) => typeof value === "number" && Number.isFinite(value);
const list = (value) => (Array.isArray(value) ? value : []);
const words = (value) => typeof value === "string" && value.trim() !== "";

/** What a film may do with a bar: "yes" cut on it, "listen" have a person hear it first, "no" do not cut on it (rule S5). */
export function relyOn(sheet, onset) {
  if (!sheet.recording) return "yes";
  const said = list(sheet.heard).filter(({ bars }) => onset.bar >= bars?.[0] && onset.bar <= bars?.[1]);
  if (said.some(({ right }) => right !== true)) return "no"; // somebody called it wrong, whatever another person said
  if (said.length) return "yes";
  return list(onset.doubts).length || list(sheet.beat?.doubts).length ? "no" : "listen";
}

/** A program that has a part in the sheet: it cannot be the one who listened. */
const isTool = (name, ...tools) => tools.some((one) => words(one) && words(name) && one.trim().toLowerCase() === name.trim().toLowerCase());

/** What does not hold in a cue sheet, one sentence each. */
export function checkSheet(sheet) {
  const wrong = [], say = (...text) => wrong.push(text.join(" ")), { render, recording } = sheet;
  if (sheet.schema !== SHEET) say(`schema is ${sheet.schema}, not ${SHEET}`);
  if (Boolean(render) === Boolean(recording)) say("a sheet has a render or a recording, and never both");
  if (render && !SHA.test(render.midi_sha256)) say("the render has no sha256 of its MIDI file");
  if (render && !["wav", "mp3"].some((kind) => SHA.test(render[`${kind}_sha256`]))) say("the render has no sha256 of the sound that is heard");
  const onsets = list(sheet.onsets), bars = new Map(onsets.map((one) => [one.bar, one])), end = sheet.notes_end_s;
  if (!onsets.length) say("no bar has a time");
  if (onsets.length && ![0, 1].includes(onsets[0].bar)) say("the first bar is 1, or 0 for what is played before the first one");
  onsets.forEach((one, i) => {
    if (!time(one.s)) return say(`bar ${one.bar} has no time`);
    if (i && one.bar !== onsets[i - 1].bar + 1) say(`bar ${one.bar} follows bar ${onsets[i - 1].bar}`);
    if (i && one.s <= onsets[i - 1].s) say(`bar ${one.bar} is not later than bar ${onsets[i - 1].bar}`);
  });
  if (onsets.length && sheet.bars !== onsets.at(-1).bar) say(`bars says ${sheet.bars}, and the last bar is ${onsets.at(-1).bar}`);
  if (!time(end) || (onsets.length && end <= onsets.at(-1).s)) say("notes_end_s is not after the last bar");

  if (recording) {
    if (!SHA.test(recording.sha256)) say("the recording has no sha256");
    if (!list(recording.played_by).length) say("the recording does not say who played");
    if (!words(sheet.beat?.by?.name)) say("beat does not say who read it");
    if ("bar_s" in sheet) say("bar_s has no meaning for a recording: its bars are not equal");
    if (!(recording.from_s <= onsets[0]?.s && end <= recording.to_s)) say("the bars are not all inside from_s and to_s");
    onsets.forEach((one, i) => {
      const beats = list(one.beats_s), next = onsets[i + 1]?.s ?? end;
      if (!beats.length || !same(beats[0], one.s)) say(`bar ${one.bar} does not start on its first beat`);
      if (beats.some((at, k) => !time(at) || (k && at <= beats[k - 1]) || at >= next)) say(`the beats of bar ${one.bar} are not in order inside the bar`);
    });
    for (const { by, bars: range, right } of list(sheet.heard)) {
      if (!words(by) || typeof right !== "boolean" || !(range?.[0] <= range?.[1]) || !bars.has(range[0]) || !bars.has(range[1])) say("an entry of heard needs who, which bars of the sheet, and right: true or false");
      if (isTool(by, sheet.made_by?.name, sheet.beat?.by?.name, sheet.beat?.by?.model)) say(`${by} made this sheet or read its beat, and is not a person who listened`);
    }
  }
  for (const one of onsets) if ((recording || "rely" in one) && one.rely !== relyOn(sheet, one)) say(`bar ${one.bar} says rely: ${one.rely}, and it is ${relyOn(sheet, one)}`);

  const sections = list(sheet.sections);
  if (!sections.length) say("no section is named");
  sections.forEach((one, i) => {
    const first = bars.get(one.first_bar), after = bars.get(one.last_bar + 1)?.s ?? end;
    if (!words(one.section)) say("a section has no name");
    if (!first || !bars.has(one.last_bar) || one.last_bar < one.first_bar) return say(`${one.section} is on bars that are not in the sheet`);
    if (i && one.first_bar <= sections[i - 1].last_bar) say(`${one.section} starts before ${sections[i - 1].section} ends`);
    if (!same(one.start_s, first.s)) say(`${one.section} starts at ${one.start_s}, and its bar ${one.first_bar} at ${first.s}`);
    if (!same(one.end_s, after)) say(`${one.section} ends at ${one.end_s}, and its last bar at ${after}`);
    if ((recording || "rely" in one) && one.rely !== relyOn(sheet, first)) say(`${one.section} says rely: ${one.rely}, and its first bar is ${relyOn(sheet, first)}`);
    if (recording && !sheet.answers && !words(one.named_by)) say(`${one.section} does not say who named it`);
  });
  return wrong;
}

/** What does not hold in a request, one sentence each. */
export function checkRequest(request) {
  const wrong = [], say = (text) => wrong.push(text), scenes = list(request.scenes);
  if (request.schema !== REQUEST) say(`schema is ${request.schema}, not ${REQUEST}`);
  for (const key of ["film", "asked_by", "asked_of"]) if (!words(request[key])) say(`the request has no ${key}`);
  if (!["music", "picture"].includes(request.who_moves)) say("who_moves is music or picture");
  if (!(request.fps > 0) || !(request.length_s > 0)) say("the request needs fps and length_s");
  if (!scenes.length) say("no scene is listed");
  scenes.forEach((one, i) => {
    if (!words(one.scene) || !time(one.start_s)) say("a scene needs its name and its start");
    if (i && one.start_s <= scenes[i - 1].start_s) say(`${one.scene} does not start after ${scenes[i - 1].scene}`);
    if (scenes.findIndex(({ scene }) => scene === one.scene) < i) say(`two scenes are named ${one.scene}, so the music of one of them would never be looked at`);
    if (one.start_s >= request.length_s) say(`${one.scene} starts at ${one.start_s}, and the film ends at ${request.length_s}`);
    if (!words(one.feel)) say(`${one.scene} does not say what ${request.asked_by} wants to feel: ask them`);
  });
  const endOf = (at) => scenes[at + 1]?.start_s ?? request.length_s;
  for (const one of list(request.speech)) { const at = scenes.findIndex(({ scene }) => scene === one.scene); if (at < 0 || !(one.from_s < one.to_s) || one.from_s < scenes[at].start_s || one.to_s > endOf(at)) say(`speech from ${one.from_s} to ${one.to_s} is not inside its scene`); }
  for (const one of list(request.shown)) { const at = scenes.findIndex(({ scene }) => scene === one.scene); if (at < 0 || !words(one.what) || !words(one.word) || !(one.at_s >= scenes[at].start_s && one.at_s < endOf(at))) say(`"${one.word}" is not inside its scene`); }
  if (list(request.shown).length && !(request.within_s > 0)) say("words that show something need within_s");
  return wrong;
}

/** Why a recording of this person cannot be in this film, or null when it can (rules C1 to C4). */
function whyNot(player, { sha256, ceremony, voice }, request) {
  if (list(request.recordings).some((one) => one.sha256 === sha256 && one.asked_by === player && words(one.said))) return null;
  if (!words(ceremony) || ceremony !== request.ceremony) return `${player} plays in this recording and did not ask for it in this film`;
  if (request.stays_inside === true) return null; // a shared creation of that ceremony
  if (voice !== false) return `the voice of ${player} goes outside the ceremony, and ${player} did not ask for that`;
  return list(request.accepted).includes(player) ? null : `this film goes outside the ceremony, and ${player} has not accepted its agreement`;
}

/** What does not hold between a sheet and the request it answers, and the scenes as the film gets them. */
export function checkAnswer(sheet, request, requestSha) {
  const wrong = [], say = (text) => wrong.push(text), answers = sheet.answers ?? {}, zero = answers.file_starts_at_s;
  if (!time(zero)) return { wrong: ["the sheet does not say where the sound starts in the film (answers.file_starts_at_s)"], scenes: [] };
  if (requestSha && answers.request_sha256 !== requestSha) say("the sheet answers another version of the request");
  if (sheet.recording) {
    if (request.who_moves !== "picture") say("a recording is not changed for a film: who_moves is picture");
    for (const { by } of list(sheet.heard)) if (isTool(by, request.asked_of)) say(`${by} was asked for the music, and is not a person who listened`);
    for (const player of list(sheet.recording.played_by)) { const why = whyNot(player, sheet.recording, request); if (why) say(why); }
  }
  for (const { name, person } of list(sheet.render?.instruments_of)) if (!list(request.instruments).some((one) => one.name === name && one.asked_by === person && words(one.said))) say(`${name} is made from sounds of ${person}, who did not ask for it in this film`);
  const open = new Set(list(answers.not_met).map(({ what }) => what)), frame = 1 / request.fps;
  const placed = list(request.scenes).map((asked) => { const section = list(sheet.sections).find((one) => one.section === asked.scene); return { asked, section, at: section && section.start_s + zero, end: section && section.end_s + zero }; });
  placed.forEach(({ asked, section, at }, i) => {
    if (!section) { if (!open.has(asked.scene)) say(`${asked.scene} has no music, and not_met does not say so`); return; }
    placed[i].end = placed[i + 1]?.at ?? placed[i].end;
    if (!words(section.how)) say(`${asked.scene} does not say how the music answers "${asked.feel}"`);
    if (request.who_moves === "music" && Math.abs(at - asked.start_s) > frame) say(`${asked.scene} starts ${(at - asked.start_s).toFixed(3)} s from where the film has it`);
  });
  const moved = (name) => { const one = placed.find(({ asked }) => asked.scene === name); return one?.section ? { by: one.at - one.asked.start_s, end: one.end } : null; };
  for (const one of list(request.speech)) { const to = moved(one.scene); if (to && one.to_s + to.by > to.end + 0.0015 && !open.has(one.scene)) say(`${one.scene} ends before its words do`); }
  for (const one of list(request.shown)) {
    const to = moved(one.scene), got = list(answers.shown).find(({ what }) => what === one.what);
    if (!to) continue;
    if (!got) { if (!open.has(one.what)) say(`"${one.word}" has no answer, and not_met does not say so`); continue; }
    if (Math.abs(got.sound_s + zero - one.at_s - to.by) > request.within_s) say(`the sound for "${one.word}" is ${Math.abs(got.sound_s + zero - one.at_s - to.by).toFixed(2)} s from the word`);
    if (sheet.recording && !list(sheet.onsets).some(({ beats_s }) => list(beats_s).some((at) => same(at, got.sound_s)))) say(`the sound for "${one.word}" is not a beat of the sheet`);
  }
  return { wrong, scenes: placed.filter(({ section }) => section).map(({ asked, section, at }) => ({ scene: asked.scene, bar: section.first_bar, file_s: section.start_s, film_s: at, asked_s: asked.start_s, rely: section.rely ?? "yes" })) };
}

const shaOf = (path) => createHash("sha256").update(readFileSync(path)).digest("hex");

function main([sheetPath, requestPath]) {
  if (!sheetPath) { console.error("usage: check.mjs <cue-sheet.json> [<request.json>]"); return 2; }
  let sheet, request;
  try { sheet = JSON.parse(readFileSync(sheetPath, "utf8")); request = requestPath && JSON.parse(readFileSync(requestPath, "utf8")); } catch (error) { console.error(error.message); return 2; }
  const wrong = checkSheet(sheet), { render, recording } = sheet;
  const sounds = recording ? [[recording.file, recording.sha256]] : ["midi", "wav", "mp3"].map((kind) => [render?.[kind], render?.[`${kind}_sha256`]]);
  const missing = [];
  for (const [file, sha] of sounds) if (file) { const path = join(dirname(sheetPath), file); if (!existsSync(path)) missing.push(file); else if (shaOf(path) !== sha) wrong.push(`${file} is not the file this sheet was measured from`); }
  console.log(`${sheet.piece} ${sheet.version}, measured from a ${recording ? "recording" : "render"}: ${sheet.bars} bars`);
  for (const one of missing) console.log(`  not checked: ${one} is not beside the sheet`);
  if (request) {
    const answer = checkAnswer(sheet, request, shaOf(requestPath));
    wrong.push(...checkRequest(request), ...answer.wrong);
    for (const one of answer.scenes) console.log(`  ${one.scene}: bar ${one.bar}, ${one.file_s.toFixed(3)} in the sound, ${one.film_s.toFixed(3)} in the film (asked ${one.asked_s.toFixed(3)}), rely: ${one.rely}`);
  } else for (const one of list(sheet.sections)) console.log(`  ${one.section}: bar ${one.first_bar}, ${one.start_s} s, rely: ${one.rely ?? "yes"}`);
  for (const { what, why } of list(sheet.answers?.not_met)) console.log(`  not met: ${what}. ${why}`);
  for (const one of wrong) console.log(`✗ ${one}`);
  if (!wrong.length) console.log("✓ everything holds");
  return wrong.length ? 1 : 0;
}

// Called through a link, argv holds the link's own path.
if (process.argv[1] && existsSync(process.argv[1]) && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) process.exitCode = main(process.argv.slice(2));
