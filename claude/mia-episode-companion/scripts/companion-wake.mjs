#!/usr/bin/env node
// The capture service wakes a companion that runs no listener (jgwill/miadi-orchestration-kit#193,
// jgwill/Miadi#1207).
//
// After a reboot the restore brings back a Mia companion that was only listening without a word, so the
// seat costs nothing until the person speaks (tide 0.9.103). Its listener ended with the machine. This is
// what hears for it: a loop in phone-capture, which runs at boot whether or not a seat exists. Each pass
// lists the panes (`tide agents list --json`), keeps each Mia companion seat (a running claude in an
// episode folder of the chronicle root, launched with this plugin or named for it), and, for an episode
// whose seat is alone and runs no listener, asks `composeWake` for the wake of what it holds unheard. That
// wake goes to tide's schedule queue (`tide schedule add`) as one line naming its file, which the queue types
// only when the seat waits at an empty prompt (the live binding, the pane guard, an empty input box, paste
// mode) and confirms it arrived. A wake is handed once, and no other is composed while its job waits or
// while the seat answers it, so one take gets one reply. Its takes become heard when tide has typed it or the
// seat answered them, never while it is held, so a listener re-armed meanwhile hears them (and the wake is
// withdrawn). A take that was heard and never answered, because the seat stopped in the middle of its turn,
// is given back once the seat has waited at its prompt (returnOwed in mia-listen.mjs).
//
// The same pass sends what a person left in the seat's input box, listener or not: once the text has been still
// for a minute, it presses Enter (seat-box.mjs, jgwill/miadi-orchestration-kit#273).
//
//   companion-wake.mjs tick [--root <chronicle root>]   one pass, one JSON line per seat
//   companion-wake.mjs run  [--interval <sec>=30]       the loop phone-capture runs

import { existsSync, readdirSync, realpathSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { accountsDir, answeredBy } from "./companion-account.mjs";
import { takesAnswered } from "./companion-exchange.mjs";
import { folderOf, homeOf, personOf, placeAt, placeKey } from "./companion-place.mjs";
import { companionOfCommand, companionOfSession } from "./companions.mjs";
import { sendLeftText } from "./seat-box.mjs";
import { namesOf } from "./who-spoke.mjs";
import { composeWake, episodeNumber, findEpisode, listenerHears, markWakeHeard, personName, readWake, returnOwed, runApart, spokenApart, stateDir, tidePanesApart, writeWake } from "./mia-listen.mjs";

const SCRIPT = fileURLToPath(import.meta.url);
// The statuses of a tide schedule job that may still type into the pane. "submitted" has typed it.
const OPEN_JOB = new Set(["pending", "dispatching"]);
// The statuses of a job that typed the wake, or may have ("uncertain": tide never types twice after it).
const TYPED_JOB = new Set(["submitted", "received", "uncertain"]);

// A claude waiting at its prompt: "shell" is one with a background command running, as its listener is. tide's
// `updated_at` is when that status began.
const QUIET = new Set(["idle", "shell"]);

const str = (value) => (typeof value === "string" ? value : "");

// The episodes a Mia seat has listened on: their state files.
export function companionFolders(dir = stateDir()) {
  try {
    return new Set(readdirSync(dir).filter((name) => /\.json$/.test(name) && !/\.(listening|wake)\.json$/.test(name))
      .map((name) => name.replace(/\.json$/, "")));
  } catch {
    return new Set();
  }
}

// Each episode folder's companion seats: a running claude whose folder is that episode's, launched with a
// companion's plugin or in a tmux session named for a companion (companions.mjs).
export function companionSeats(panes, root, folders) {
  const seats = new Map();
  const base = str(root).replace(/\/+$/, "");
  for (const pane of Array.isArray(panes) ? panes : []) {
    const agent = pane?.agent;
    if (!agent || agent.state !== "running" || agent.kind !== "claude") continue;
    const cwd = str(agent.cwd);
    if (!base) continue;
    // A seat in a conversation's own folder is that conversation's, never the episode's (companion-place.mjs).
    // One about a composition is in the studio, beside the chronicle root.
    const folder = placeAt(base, cwd) ?? (cwd.startsWith(`${base}/`) ? cwd.slice(base.length + 1).split("/")[0] : "");
    if (!folder) continue;
    if (!folders.has(placeKey(folder))) continue;
    const argv = Array.isArray(agent.argv) ? agent.argv.join(" ") : "";
    if (!companionOfCommand(argv) && !/mia-companion/.test(str(pane.session)) && !companionOfSession(pane.session)) continue;
    seats.set(folder, [...(seats.get(folder) ?? []), {
      session: str(pane.session), pane: str(pane.pane_id), sessionId: str(agent.session_id), status: str(agent.status),
      quietSince: QUIET.has(agent.status) ? Number(agent.updated_at) || 0 : 0,
    }]);
  }
  return seats;
}

// A job's status and, while tide holds it, why ("composing": text waits unsent in the seat's input box;
// "busy": the seat is in a turn).
export async function jobStatus(job, { tide = "tide" } = {}) {
  try {
    const shown = JSON.parse(await runApart(tide, ["schedule", "show", job]));
    return { status: str(shown.status), reason: str(shown.reason) };
  } catch (error) {
    // tide answered that the job is gone (deleted by hand): nothing will type it. Any other failure (tide timing
    // out just after a boot) says nothing about the job, so the wake keeps waiting on it.
    if (/Unknown schedule ID/.test(String(error?.stderr ?? ""))) return { status: "gone", reason: "" };
    return { status: "unreachable", reason: String(error?.code || error?.message || "").split("\n")[0] };
  }
}

// Withdraw a wake tide has not typed. tide refuses a job it is typing or has typed.
export const cancelJob = (job, { tide = "tide" } = {}) => runApart(tide, ["schedule", "cancel", job]);

// Every take and mark a wake carries has a reply on the phone page.
export function wakeAnswered(wake, replies) {
  const takes = new Set(replies.flatMap(takesAnswered));
  const marks = new Set(replies.map((reply) => reply?.mark?.id).filter(Boolean));
  const wanted = [...(wake?.takes ?? []).map((take) => takes.has(take)), ...(wake?.marks ?? []).map((mark) => marks.has(mark))];
  return wanted.length > 0 && wanted.every(Boolean);
}

// The one line typed to the seat. The wake itself stays in its file and the seat reads it, as it reads a
// listener's output file: typed whole, many lines arrive as pasted content, and tide cannot confirm them.
// It says plainly what happened: the person recorded on the phone page for the episode's companion, no
// listener ran, and the capture service woke this seat (Episode 587, take 261207120501).
export function wakePrompt(wake, episode) {
  const takes = wake.takes?.length ?? 0;
  const marks = wake.marks?.length ?? 0;
  const what = takes ? `NEW TAKE${takes > 1 ? "S" : ""}` : `NEW MARK${marks > 1 ? "S" : ""}`;
  // Who recorded them, each named (who-spoke.mjs); a mark is the host's person's, or the conversation's.
  const name = (takes && namesOf(spokenApart(episode, wake.takes).map((group) => group.name))) || personOf(episode) || personName();
  const where = `${episode.composition ? `the composition ${episode.composition.shelf}/${episode.composition.slug}` : `episode ${episodeNumber(episode) ?? homeOf(episode).folder}`}${episode.conversation ? `, conversation ${episode.conversation.id}` : ""}`;
  if (takes && wake.late?.length === takes) {
    return `UNANSWERED TAKE${takes > 1 ? "S" : ""} FROM ${name.toUpperCase()} in ${where}. ${name} recorded ${takes > 1 ? "them" : "it"} on the phone page, a companion here heard ${takes > 1 ? "them" : "it"}, `
      + `and no reply reached the page, so the capture service gives ${takes > 1 ? "them" : "it"} back. The wake is in ${wake.file}. Read that file whole, answer it as you `
      + "answer a listener's wake, then re-arm the listener if none runs.";
  }
  // Messages written without a recording are named as such. A listener from before they existed runs on beside this wake.
  const written = wake.written?.length ?? 0, spoken = takes - written;
  const acts = [spoken ? `recorded ${spoken > 1 ? `${spoken} takes` : "a take"}` : "", written ? `wrote ${written > 1 ? `${written} messages` : "a message"}, with no recording,` : ""].filter(Boolean).join(" and ");
  const did = takes
    ? `${name} ${acts} on the phone page for the companion of ${where}`
    : `${name} left ${marks > 1 ? `${marks} marks` : "a mark"} on the phone page for the companion of ${where}`;
  if (wake.beside) {
    return `${what} FROM ${name.toUpperCase()} in ${where}. ${did}. The listener of this seat was started before such messages existed and does not hear them, so the capture service `
      + `gives ${takes > 1 ? "them" : "it"} to you. The wake is in ${wake.file}. Read that file whole, answer it as you answer a listener's wake, and start no second listener.`;
  }
  return `${what} FROM ${name.toUpperCase()} in ${where}. ${did}. No listener ran ${episode.composition ? "there" : "on the episode"}, so the capture service `
    + `woke this seat. The wake your listener would have given is in ${wake.file}. Read that file whole, answer it as you `
    + "answer a listener's wake, then re-arm the listener.";
}

// Which of an episode's Mia seats a wake goes to. One seat: that seat. Several (a helper launched with the
// plugin in the episode folder beside the companion, as ep587-docs-pass is): the one whose tmux session is
// named *-mia-companion. Otherwise none, and why.
export function wakeTarget(seats) {
  if (seats.length === 1) return { seat: seats[0] };
  const named = seats.filter((seat) => companionOfSession(seat.session));
  if (named.length === 1) return { seat: named[0] };
  const all = seats.map((seat) => seat.session).join(", ");
  return {
    why: named.length
      ? `${named.length} sessions named *-mia-companion run in this episode (${named.map((seat) => seat.session).join(", ")}), so none is woken`
      : `${seats.length} Mia seats run in this episode and no session among them is named *-mia-companion (${all}), so none is woken`,
  };
}

// Hand a wake to tide's queue for one seat, due now. Returns the job id.
// --after-limit (ironsilk 0.9.104): a seat held in Claude Code's usage-limit dialog gets the wake once
// the limit has reset, the dialog closed first (jgwill/Miadi#1207). A tide without it is asked without it.
export async function scheduleWake(seat, text, { tide = "tide", at = new Date() } = {}) {
  const base = ["schedule", "add", "--session", seat.session, "--pane", seat.pane, "--at", at.toISOString(), "--file", "-"];
  const add = (args) => runApart(tide, args, { timeout: 30_000, input: text });
  let out;
  try {
    out = await add([...base, "--after-limit"]);
  } catch (error) {
    if (!/no such option/i.test(String(error.stderr ?? ""))) throw error;
    out = await add(base);
  }
  const job = out.trim().split(/\s+/)[0];
  if (!/^[0-9a-f]{32}$/.test(job)) throw new Error(`tide schedule add answered: ${out.trim().slice(0, 160)}`);
  return job;
}

// Whether a usage limit keeps this seat from answering. At the reset Claude Code has the seat go on by itself, or tide
// does (ironsilk 0.9.136, jgwill/Miadi#850): a wake typed before that would end that wait. True while tide watches the
// seat to continue it, or while the account's five hours or week are used up. A tide without `usage` holds nothing.
export async function limitHolds(seat, { tide = "tide", now = Date.now() } = {}) {
  const ask = async (...args) => {
    try {
      return await runApart(tide, ["usage", ...args], { timeout: 45_000 });
    } catch {
      return "";
    }
  };
  const watched = (await ask("continue", "status")).split("\n").some((line) => {
    const [session, state] = line.split(/ {2,}/);
    return session === seat.session && state === "pending";
  });
  if (watched) return true;
  try {
    const claude = JSON.parse(await ask("--json")).subscriptions.find((one) => one.program === "claude");
    return claude.windows.some((window) => ["5h", "week"].includes(window.name) && window.used_percent >= 100 && Date.parse(window.resets_at) > now);
  } catch {
    return false;
  }
}

// The episodes the last pass found a Mia seat in, for the phone page: true or false, or null when no
// pass ran in the last two minutes (the loop is off, or tide did not answer).
let lastSeats = null;
export function seatSeen(folder, now = Date.now()) {
  if (!lastSeats || now - lastSeats.at > 120_000) return null;
  return lastSeats.folders.has(folder);
}

// The seat a take recorded now would wake, for the phone page: { session, wakes: true }, or { wakes: false,
// why } when the episode's seats leave none to wake; null when no seat or no recent pass.
export function companionSeen(folder, now = Date.now()) {
  if (!lastSeats || now - lastSeats.at > 120_000) return null;
  return lastSeats.companions.get(folder) ?? null;
}

// tide's own words, not the command line: its --at changes every pass, and the journal logs a hold once.
const refusalOf = (error) => String(error?.stderr || "").trim().split("\n").filter(Boolean).pop() || String(error?.message || error).split("\n")[0];

// One pass. Returns one record per companion episode with a live seat: what was done, or why nothing.
export async function wakeTick({
  root = process.env.MIADI_CHRONICLE_ROOT, panes, folders, schedule = scheduleWake, status = jobStatus,
  compose = composeWake, at = () => new Date(), starting = () => false, answered = () => false, cancel = cancelJob,
  untold = () => [], told = () => {}, listening = (episode, wake) => listenerHears(episode, wake), heard = markWakeHeard, giveBack = returnOwed, limited = limitHolds, boxes = new Map(), sendBox = sendLeftText,
} = {}) {
  if (!root) return [{ skipped: "no MIADI_CHRONICLE_ROOT" }];
  const listed = panes ?? await tidePanesApart();
  if (!Array.isArray(listed)) return [{ skipped: `tide could not list the panes: ${listed?.error || "no answer"}` }];
  const results = [];
  const found = companionSeats(listed, root, folders ?? companionFolders());
  const companions = new Map();
  const accounts = accountsDir(root);
  const awayFrom = (folder) => answeredBy({ dir: accounts, key: placeKey(folder) });
  for (const [folder, seats] of found) {
    const away = awayFrom(folder);
    const { seat, why } = away ? { why: `it is answered from the ${away.account} account` } : wakeTarget(seats);
    companions.set(folder, seat ? { session: seat.session, wakes: true } : { session: "", wakes: false, why });
  }
  lastSeats = { at: Date.now(), folders: new Set(found.keys()), companions };
  for (const [folder, seats] of found) {
    const { seat, why } = wakeTarget(seats);
    if (!seat) {
      results.push({ folder, skipped: why });
      continue;
    }
    // A seat the phone is starting for a take: tide types /mia-listen into it, so nothing else does.
    if (starting(folder)) {
      results.push({ folder, seat: seat.session, nothing: "Mia's seat is being started for a take; tide primes it" });
      continue;
    }
    // What the person left in the seat's input box, sent once it has been still. The journal gets its length, never its words.
    const left = await sendBox({ pane: seat.pane, memory: boxes });
    if (left?.state === "sent") results.push({ folder, box: true, seat: seat.session, sent: `${left.partial ? "a text longer than its box" : `a text of ${left.text.length} characters`} left in the input box, sent with Enter` });
    if (left?.state === "stuck") results.push({ folder, box: true, seat: seat.session, held: `a text in the input box is not sent: ${left.why}` });
    // Moved to another account: its seat hears the takes, and the one that stays here is never woken for them.
    const away = awayFrom(folder);
    if (away) {
      results.push({ folder, seat: seat.session, nothing: `answered from the ${away.account} account` });
      continue;
    }
    const episode = findEpisode(folderOf(root, folder));
    if (!episode) continue;
    // What the capture service holds for this conversation and could not store: one line, handed once, listener or not.
    for (const { rec, line } of untold(folder)) {
      try {
        const job = await schedule(seat, line, { at: at() });
        told(rec);
        results.push({ folder, about: `recording ${rec}`, seat: seat.session, told: job });
      } catch (error) {
        results.push({ folder, about: `recording ${rec}`, seat: seat.session, held: `the seat is not told yet: ${refusalOf(error)}` });
      }
    }
    const handed = readWake(episode);
    if (handed?.state === "handed" && handed.job) {
      const got = await status(handed.job);
      // The phones are answered while tide is asked: a reply posted meanwhile closed this wake, and it stays closed.
      const still = readWake(episode);
      if (still?.job !== handed.job || still.state !== "handed") {
        results.push({ folder, seat: seat.session, nothing: "the wake was closed while tide was asked about it" });
        continue;
      }
      const { status: now, reason = "" } = typeof got === "string" ? { status: got } : got;
      if (now === "unreachable") {
        results.push({ folder, seat: seat.session, waiting: handed.job, status: now, ...(reason ? { reason } : {}) });
        continue;
      }
      if (OPEN_JOB.has(now)) {
        // A listener was re-armed while tide held the wake: it hears the takes, which are still unheard.
        if (listening(episode, handed)) {
          try {
            await cancel(handed.job);
            writeWake(episode, { ...handed, state: "closed:listener", closedAt: at().toISOString() });
            results.push({ folder, seat: seat.session, cancelled: handed.job, why: "a listener runs on the episode and hears the take" });
          } catch (error) {
            results.push({ folder, seat: seat.session, held: `a listener runs, but job ${handed.job} could not be cancelled: ${String(error?.message || error).split("\n")[0]}` });
          }
          continue;
        }
        // The seat answered the take in its own turn while tide held the wake: typed now, it would be a
        // second reply (Episode 587, take 261207124555, job dfebdbf4 cancelled by hand at 12:51).
        if (answered(folder, handed)) {
          try {
            await cancel(handed.job);
            writeWake(episode, { ...handed, state: "closed:answered", closedAt: at().toISOString(), heardAt: heard(episode, handed, { at: at() }) });
            results.push({ folder, seat: seat.session, cancelled: handed.job, why: "the seat answered it in its own turn before tide typed the wake" });
          } catch (error) {
            results.push({ folder, seat: seat.session, held: `answered, but job ${handed.job} could not be cancelled: ${String(error?.message || error).split("\n")[0]}` });
          }
          continue;
        }
        if (handed.jobStatus !== now || (handed.jobReason ?? "") !== reason) {
          writeWake(episode, { ...handed, jobStatus: now, jobReason: reason, checkedAt: at().toISOString() });
        }
        results.push({ folder, seat: seat.session, waiting: handed.job, status: now, ...(reason ? { reason } : {}) });
        continue;
      }
      // Typed: its takes are heard now, and the page says Mia answers them. Cancelled by hand, or gone, the job
      // typed nothing: they stay unheard, and this pass writes the wake again.
      const typed = TYPED_JOB.has(now);
      const heardAt = typed ? heard(episode, handed, { beat: !answered(folder, handed), at: at() }) : undefined;
      writeWake(episode, { ...handed, state: ["received", "submitted"].includes(now) ? now : `closed:${now}`, closedAt: at().toISOString(), ...(heardAt ? { heardAt } : {}) });
    }
    // What the seat heard and never answered is unheard again: its listener gives it, or the wake below.
    // Whether a usage limit holds it is asked only when something is due, and the takes are given back after the answer.
    const owed = { quietSince: seat.quietSince, now: at().getTime(), answered: (take) => answered(folder, { takes: [take], marks: [] }) };
    let due = false;
    let back = giveBack(episode, { ...owed, held: () => { due = true; return true; } });
    if (due && !(await limited(seat))) back = giveBack(episode, { ...owed, held: () => false });
    if (back.length) results.push({ folder, seat: seat.session, back });
    const { wake, reason, again } = await compose(episode, { seatIdle: seat.status === "idle" });
    if (!wake) {
      results.push({ folder, seat: seat.session, nothing: reason });
      continue;
    }
    // A wake written and not yet handed (tide had no live binding for the seat, say) whose takes the seat
    // answered meanwhile is closed, never handed.
    if (answered(folder, wake)) {
      writeWake(episode, { ...wake, state: "closed:answered", closedAt: at().toISOString(), heardAt: heard(episode, wake, { at: at() }) });
      results.push({ folder, seat: seat.session, nothing: "answered before it was handed: the wake is closed" });
      continue;
    }
    try {
      const job = await schedule(seat, wakePrompt(wake, episode), { at: at() });
      writeWake(episode, { ...wake, state: "handed", job, seat: seat.session, pane: seat.pane, sessionId: seat.sessionId, handedAt: at().toISOString(), heldReason: undefined, heldAt: undefined });
      results.push({ folder, seat: seat.session, handed: job, takes: wake.takes, marks: wake.marks, again: Boolean(again) });
      // Answered while tide took the job: the next pass would find it typed.
      if (answered(folder, wake)) {
        try {
          await cancel(job);
          writeWake(episode, { ...readWake(episode), state: "closed:answered", closedAt: at().toISOString(), heardAt: heard(episode, wake, { at: at() }) });
        } catch { /* typed already: the next pass closes it */ }
      }
    } catch (error) {
      const said = refusalOf(error);
      // The page says why the take is not with the seat yet.
      if (wake.heldReason !== said) writeWake(episode, { ...wake, heldReason: said, heldAt: at().toISOString(), seat: seat.session });
      results.push({ folder, seat: seat.session, held: `not handed, kept for the next pass: ${said}` });
    }
  }
  return results;
}

// What a pass is worth a line in the journal: every wake handed, and a skip or a hold once, when it
// begins or changes, and the pass that ends it. "*" is a pass that could not list the panes.
export function wakeLogger(log) {
  const said = new Map();
  return (records) => {
    const seen = new Set();
    for (const record of records) {
      const key = record.box ? `${record.folder} input box` : record.about ? `${record.folder} ${record.about}` : record.folder ?? "*";
      seen.add(key);
      const why = record.skipped ?? record.held ?? "";
      if (why) {
        if (said.get(key) !== why) log(`[companion-wake] ${JSON.stringify(record)}`);
        said.set(key, why);
        continue;
      }
      if (record.handed || record.cancelled || record.back || record.sent || record.told || said.has(key)) log(`[companion-wake] ${JSON.stringify(record)}`);
      said.delete(key);
    }
    for (const key of [...said.keys()]) {
      if (seen.has(key)) continue;
      if (key === "*") log("[companion-wake] tide lists the panes again");
      said.delete(key);
    }
  };
}

let running = false;
export function startWakeLoop({ intervalMs = 30_000, log = (line) => console.log(line), ...options } = {}) {
  const record = wakeLogger(log);
  const boxes = new Map(); // what each seat's input box showed at the last pass
  const pass = async () => {
    if (running) return;
    running = true;
    try {
      record(await wakeTick({ ...options, boxes }));
    } catch (error) {
      log(`[companion-wake] pass failed: ${String(error?.message || error).split("\n")[0]}`);
    } finally {
      running = false;
    }
  };
  const timer = setInterval(pass, intervalMs);
  timer.unref?.();
  setTimeout(pass, 5_000).unref?.();
  log(`[companion-wake] waking companions with no listener, every ${Math.round(intervalMs / 1000)} s`);
  return timer;
}

async function main(argv) {
  const command = argv[0] ?? "tick";
  const option = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; };
  const root = option("--root") ? resolve(option("--root")) : process.env.MIADI_CHRONICLE_ROOT;
  if (command === "tick") {
    for (const record of await wakeTick({ root })) console.log(JSON.stringify(record));
    return 0;
  }
  if (command === "run") {
    startWakeLoop({ root, intervalMs: Math.max(10, Number(option("--interval") ?? 30)) * 1000 }).ref?.();
    return new Promise(() => {});
  }
  console.error("usage: companion-wake.mjs tick|run [--root <chronicle root>] [--interval <sec>]");
  return 2;
}

if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === realpathSync(SCRIPT)) {
  main(process.argv.slice(2)).then((code) => { process.exitCode = code; });
}
