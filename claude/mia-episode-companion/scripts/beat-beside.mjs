// The beat that is kept beside a recording: `<recording>.beat.json`, written by `music.mjs beat` (claude/orpheus-companion/music),
// with `<recording>.beat-<n>.m4a`, the recording with its clicks. While something is being looked for, the process that looks
// says so in `<recording>.beat.run-<pid>.json`. The phone service, the listener and music.mjs read them here.
import { readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { hasEnded, thisProcess } from "./companion-account.mjs";

const read = (path) => { try { return JSON.parse(readFileSync(path, "utf8")); } catch { return null; } };
const list = (folder) => { try { return readdirSync(folder); } catch { return []; } };
export const writeWhole = (path, text) => { const part = `${path}.${process.pid}.part`; writeFileSync(part, text); renameSync(part, path); };

/** The kept beat of `<folder>/<name>.<any>`: { parts }, or null. */
export const keptBeat = (folder, name) => { const kept = read(join(folder, `${name}.beat.json`)); return Array.isArray(kept?.parts) && kept.parts.every((part) => part.kept) ? kept : null; };
export const isClick = (file, name) => file.startsWith(`${name}.beat-`) && /^[0-9a-f]{8}\.m4a$/.test(file.slice(name.length + 6));

/** What is being looked for now: [{ pid, started, state, parts, path }]. `state` is "finding", "waiting" or "looking", and `parts` the starts of the parts, null for the whole recording. */
export function beatRuns(folder, name, names = list(folder)) {
  const runs = names.filter((file) => file.startsWith(`${name}.beat.run-`) && file.endsWith(".json")).map((file) => ({ ...read(join(folder, file)), path: join(folder, file) }));
  return runs.filter((run) => run.pid && !hasEnded(run));
}

/** Say that this process looks, while `work(state)` runs. `state(name)` changes what is said. */
export async function whileLooking({ folder, name, state, parts = null }, work) {
  const path = join(folder, `${name}.beat.run-${process.pid}.json`), say = (now) => writeWhole(path, `${JSON.stringify({ ...thisProcess(), state: now, parts })}\n`);
  say(state);
  try { return await work(say); } finally { rmSync(path, { force: true }); }
}

/** End what is being looked for. Returns whether nothing runs any more. Each process ends the ones it started. */
export async function stopBeat(folder, name, { seconds = 8 } = {}) {
  for (const { pid } of beatRuns(folder, name)) {
    // the file says a number: only a process that runs music.mjs is ended
    let command = "";
    try { command = readFileSync(`/proc/${pid}/cmdline`, "utf8"); } catch { continue; }
    if (command.includes("music.mjs")) try { process.kill(pid, "SIGTERM"); } catch { /* it ended, or it is another account's: then it still runs below */ }
  }
  for (let i = 0; i < seconds * 10; i += 1) { if (!beatRuns(folder, name).length) return true; await sleep(100); }
  return false;
}

/** The beat as a page draws it, without the beats themselves: { parts, at?, state? }, `at` being when it last changed. Null when nobody asked for one. */
export function beatShown(folder, name) {
  const names = list(folder), runs = beatRuns(folder, name, names), kept = names.includes(`${name}.beat.json`) ? keptBeat(folder, name) : null;
  if (!kept && !runs.length) return null;
  const parts = (kept?.parts ?? []).map(({ beats, downbeats, kept: { said, other, asked, noOther, readings }, ...part }) => {
    const run = runs.find((one) => one.parts?.includes(part.from));
    return { ...part, ...(run ? { looking: run.state } : {}), ...(other ? { other } : {}), ...(asked ? { asked } : {}), ...(noOther ? { noOther } : {}), ...(readings.beatThis ? { both: true } : {}) };
  });
  return { ...(runs.some((run) => run.state === "finding") ? { state: "finding" } : {}), ...(kept ? { at: statSync(join(folder, `${name}.beat.json`)).mtimeMs } : {}), parts };
}

/** One part in words: "72 beats a minute, in bars of 4". */
export const beatWords = ({ bpm, between, beatsPerBar, noBeat }) => (noBeat ? "no beat" : `${bpm} beats a minute${between ? `, between ${between[0]} and ${between[1]}` : ""}${beatsPerBar ? `, in bars of ${beatsPerBar}` : ""}`);

/** What a wake says of the beats beside the recordings of a conversation: the ones changed last, one line for each part. */
export function beatLines(root, { max = 3 } = {}) {
  const captures = join(root, "captures"), changed = ({ kept: { said } }) => said.at(-1)?.when ?? "";
  const takes = list(captures).filter((take) => /^\d{12}$/.test(take)).flatMap((take) => { const kept = keptBeat(join(captures, take), take); return kept?.parts.length ? [{ take, parts: kept.parts, at: kept.parts.map(changed).sort().at(-1) }] : []; });
  const order = ({ at, take }) => [at, take].join(" ");
  const lines = takes.sort((a, b) => (order(a) < order(b) ? 1 : -1)).slice(0, max).flatMap(({ take, parts }) => parts.map((part) => {
    const who = part.noBeat ? "Orpheus hears too few sounds for one" : part.corrected ? `${part.corrected.by || "the person"} corrected or accepted it: it is their tempo` : part.kept.asked ? "the person says that none of the beats found is right" : part.sure ? "Orpheus's own, sure" : `${part.by}'s, unsure, and nobody has said whether it is right`;
    return `- take ${take}${parts.length > 1 ? `, ${part.from} to ${part.to} s` : ""}: ${beatWords(part)} (${who})`;
  }));
  return lines.length ? ["Beats beside the recordings of this conversation, the newest first (`music.mjs beat <recording>` prints one):", ...lines, ""] : [];
}
