// "Find the beat", the button under a recording in a conversation with a companion that hears sound: the service's part.
// What is found, and what a touch changes, is worked out by `music.mjs beat` of Orpheus's plugin, in a process of its own, and
// kept beside the recording (../scripts/beat-beside.mjs). Nothing here reads a sound.
import { execFile, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { basename, dirname, extname } from "node:path";
import { fileURLToPath } from "node:url";
import { beatRuns, beatShown, beatWords, keptBeat, stopBeat } from "../scripts/beat-beside.mjs";

const MUSIC = fileURLToPath(new URL("../../orpheus-companion/music/music.mjs", import.meta.url));
export const BEAT_ACTS = Object.freeze(["find", "stop", "twice", "half", "one", "other"]);
const FIND_MS = 10 * 60_000; // Orpheus's own beat takes seconds, and longer for a recording of an hour on a busy host
const ASK_AGAIN_MS = 10 * 60_000; // whether this host has jamai_beats
export const TELL_AFTER_MS = 60_000; // after the last touch, so that two or three touches are one line

const nameOf = (file) => basename(file, extname(file));
class BeatRefusal extends Error { constructor(status, message) { super(message); this.status = status; } }

/** `music`: the command, which a test replaces. `changed({ place, take })`: what is kept beside that recording changed. */
export function beatFinder({ music = MUSIC, log = () => {}, changed = () => {}, tellAfterMs = TELL_AFTER_MS, env = process.env } = {}) {
  const run = (args, file = "") => new Promise((ok, no) => {
    execFile(process.execPath, [music, "beat", ...(file ? [file] : []), ...args, "--json"], { env, timeout: FIND_MS, maxBuffer: 64 << 20 }, (error, stdout, stderr) => {
      try { ok(JSON.parse(stdout)); } catch {
        const why = String(stderr).trim().split("\n").at(-1).replaceAll(`${dirname(file)}/`, "");
        no(new BeatRefusal(422, error?.killed ? "the beat took too long to find" : why || "the beat could not be looked for"));
      }
    });
  });

  // The button is there only when this host can ask Beat This!. A page is never kept waiting for that answer.
  let can = false, asked = 0, asking = null;
  function possible() {
    if (Date.now() - asked > ASK_AGAIN_MS && existsSync(music)) {
      asked = Date.now();
      asking = run(["--check"]).catch((error) => ({ can: false, why: error.message })).then((answer) => {
        if (answer.can !== can || !answer.can) log(`find the beat: ${answer.can ? "this host has jamai_beats" : `not offered here, ${answer.why}`}`);
        can = answer.can;
      });
    }
    return can;
  }
  const ready = async () => { possible(); await asking; return can; };

  // Beat This! takes minutes. This answers as soon as it reads, or waits for its turn, and the page asks for the rest.
  const look = (at, part = null) => new Promise((begun) => {
    const child = spawn(process.execPath, [music, "beat", at.file, "--other", ...(part === null ? [] : ["--part", String(part)])], { env, stdio: ["ignore", "ignore", "pipe"] });
    let said = "";
    child.stderr.on("data", (some) => { said = (said + some).slice(-2000); begun(); });
    child.on("error", (error) => { said = error.message; begun(); });
    child.on("close", (code) => {
      if (code === 2) log(`find the beat, take ${at.take}: ${said.trim().split("\n").at(-1)}`);
      note(at);
      begun();
    });
  });

  // The touches on one recording follow each other. A stop never waits behind them.
  const turns = new Map(); // key → the last one
  function inTurn(key, work) {
    const turn = (turns.get(key) ?? Promise.resolve()).then(work, work);
    turns.set(key, turn);
    const over = () => { if (turns.get(key) === turn) turns.delete(key); };
    turn.then(over, over);
    return turn;
  }

  const unread = ({ kept: { readings, settled, noOther } }) => !settled && !noOther && !readings.beatThis;
  const shown = (file) => beatShown(dirname(file), nameOf(file)) ?? { parts: [] };

  /**
   * One act of a person on the recording `file` of a take. `part` counts from 0, `at` is one or two times in the recording, and
   * `by` is the person's name. `heard` names the clicks they were listening to: when others play now, the touch was not about
   * them, and it is refused. Answers the beat as the page draws it.
   */
  async function act({ place, take, file, act: did, part = 0, at = [], heard = "", by = "" }) {
    const where = { place, take, file };
    if (did === "stop") {
      if (!(await stopBeat(dirname(file), nameOf(file)))) throw new BeatRefusal(409, "it is being looked for from another account of this host, and only that one stops it");
      return shown(file);
    }
    return inTurn(keyOf(where), async () => {
      if (did === "find") {
        let parts;
        try { ({ parts } = await run([], file)); } catch (error) { if (/it was stopped$/.test(error.message)) return shown(file); throw error; }
        note(where);
        if (parts.some((one) => one.sure === false && unread(one)) && !beatRuns(dirname(file), nameOf(file)).length) await look(where);
        return shown(file);
      }
      const now = shown(file).parts[part]?.click?.file;
      if (heard && now && heard !== now) throw new BeatRefusal(409, "The beat has changed since you heard it. Listen to this one first.");
      const { parts } = await run(["--touch", did, "--part", String(part), ...(at.length ? ["--at", at.join(",")] : []), ...(by ? ["--by", by] : [])], file);
      note(where);
      if (did === "other" && unread(parts[part])) await look(where, part);
      return shown(file);
    });
  }

  // ---------- what the companion is told ----------
  // A beat that a person corrected, and one they say is not there, are a line in the seat. Everything else waits beside the
  // recording for its next turn, and so does what was not told yet when this service ends.
  const keyOf = ({ place, take }) => `${take} ${place}`;
  const due = new Map(), told = new Map(); // key → { place, take, file, when }, and the `when` that was told last
  const partsOf = (file) => keptBeat(dirname(file), nameOf(file))?.parts ?? [];
  function note(at) {
    const when = partsOf(at.file).map((part) => part.corrected?.when ?? part.kept.asked ?? "").sort().at(-1) ?? "", key = keyOf(at);
    if (when && when !== told.get(key)) due.set(key, { ...at, when }); else due.delete(key);
    changed(at);
  }
  /** The lines that are due in the seat of a place, as the wake loop hands them over: [{ rec, line }]. */
  function untold(place, where, now = Date.now()) {
    return [...due].filter(([, one]) => one.place === place && now - Date.parse(one.when) >= tellAfterMs).map(([key, { take, file }]) => {
      const parts = partsOf(file), said = parts.filter((part) => part.corrected || part.kept.asked).map((part) => {
        const who = part.corrected?.by || part.kept.said.at(-1)?.by || "A person", spot = parts.length > 1 ? ` from ${part.from} to ${part.to} s` : "";
        return part.corrected ? `${who} settled the beat${spot}: ${beatWords(part)}. It is their own beat, and no reading replaces it.`
          : `${who} touched "It is something else"${spot}, and there is no other beat to give. Ask them to count it aloud, or to clap it alone for a few seconds.`;
      });
      return { rec: `${BEAT}${key}`, line: `THE BEAT OF A RECORDING in ${where}, no person wrote this line. Take ${take}: ${said.join(" ")} To read it: node "${music}" beat "${file}". When it changes what you told them or what you made, say so in a reply that has no take id. Otherwise send nothing.` };
    });
  }
  /** The line `rec` was handed over. False when it is not one of these. */
  function toldSeat(rec) {
    if (!rec.startsWith(BEAT)) return false;
    const key = rec.slice(BEAT.length), one = due.get(key);
    if (one) { told.set(key, one.when); due.delete(key); }
    return true;
  }

  return { possible, ready, act, untold, toldSeat };
}
const BEAT = "beat ";

/** What the page asks for, checked: { act, part, at, heard? }. Null when it says something else. */
export function beatAsked(body) {
  const { do: act = "find", part = 0, heard = "" } = body ?? {}, at = body?.at === undefined ? [] : [body.at].flat();
  const fits = BEAT_ACTS.includes(act) && typeof heard === "string" && Number.isInteger(part) && part >= 0 && at.every((time) => typeof time === "number" && Number.isFinite(time) && time >= 0) && (act === "one" ? at.length === 1 || at.length === 2 : at.length === 0);
  return fits ? { act, part, at, ...(heard ? { heard } : {}) } : null;
}
