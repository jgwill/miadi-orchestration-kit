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
// while the seat answers it, so one take gets one reply.
//
//   companion-wake.mjs tick [--root <chronicle root>]   one pass, one JSON line per seat
//   companion-wake.mjs run  [--interval <sec>=30]       the loop phone-capture runs

import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, realpathSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { composeWake, episodeNumber, findEpisode, personName, readWake, stateDir, tidePanes, writeWake } from "./mia-listen.mjs";

const SCRIPT = fileURLToPath(import.meta.url);
// The statuses of a tide schedule job that may still type into the pane. "submitted" has typed it.
const OPEN_JOB = new Set(["pending", "dispatching"]);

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

// Each episode folder's Mia seats: a running claude whose folder is that episode's, launched with the
// mia-episode-companion plugin or in a tmux session named for a companion.
export function companionSeats(panes, root, folders) {
  const seats = new Map();
  const base = str(root).replace(/\/+$/, "");
  for (const pane of Array.isArray(panes) ? panes : []) {
    const agent = pane?.agent;
    if (!agent || agent.state !== "running" || agent.kind !== "claude") continue;
    const cwd = str(agent.cwd);
    if (!base || !cwd.startsWith(`${base}/`)) continue;
    const folder = cwd.slice(base.length + 1).split("/")[0];
    if (!folders.has(folder)) continue;
    const argv = Array.isArray(agent.argv) ? agent.argv.join(" ") : "";
    if (!argv.includes("mia-episode-companion") && !/mia-companion/.test(str(pane.session))) continue;
    seats.set(folder, [...(seats.get(folder) ?? []), {
      session: str(pane.session), pane: str(pane.pane_id), sessionId: str(agent.session_id), status: str(agent.status),
    }]);
  }
  return seats;
}

export function jobStatus(job, { tide = "tide" } = {}) {
  try {
    return str(JSON.parse(execFileSync(tide, ["schedule", "show", job], { encoding: "utf8", timeout: 20_000, stdio: ["ignore", "pipe", "pipe"] })).status);
  } catch {
    return "unknown";
  }
}

// The one line typed to the seat. The wake itself stays in its file and the seat reads it, as it reads a
// listener's output file: typed whole, many lines arrive as pasted content, and tide cannot confirm them.
export function wakePrompt(wake, episode) {
  const what = wake.takes?.length ? `NEW TAKE${wake.takes.length > 1 ? "S" : ""}` : `NEW MARK${wake.marks?.length > 1 ? "S" : ""}`;
  const number = episodeNumber(episode);
  return `${what} FROM ${personName().toUpperCase()} in episode ${number ?? episode.folder}, while no listener ran on it: `
    + `the capture service wrote the wake your listener would have given to ${wake.file}. Read that file whole and follow it `
    + "as your listener's wake, then re-arm the listener.";
}

// Hand a wake to tide's queue for one seat, due now. Returns the job id.
// --after-limit (ironsilk 0.9.104): a seat held in Claude Code's usage-limit dialog gets the wake once
// the limit has reset, the dialog closed first (jgwill/Miadi#1207). A tide without it is asked without it.
export function scheduleWake(seat, text, { tide = "tide", at = new Date() } = {}) {
  const base = ["schedule", "add", "--session", seat.session, "--pane", seat.pane, "--at", at.toISOString(), "--file", "-"];
  const add = (args) => execFileSync(tide, args, { encoding: "utf8", timeout: 30_000, input: text, stdio: ["pipe", "pipe", "pipe"] });
  let out;
  try {
    out = add([...base, "--after-limit"]);
  } catch (error) {
    if (!/no such option/i.test(String(error.stderr ?? ""))) throw error;
    out = add(base);
  }
  const job = out.trim().split(/\s+/)[0];
  if (!/^[0-9a-f]{32}$/.test(job)) throw new Error(`tide schedule add answered: ${out.trim().slice(0, 160)}`);
  return job;
}

// The episodes the last pass found a Mia seat in, for the phone page: true or false, or null when no
// pass ran in the last two minutes (the loop is off, or tide did not answer).
let lastSeats = null;
export function seatSeen(folder, now = Date.now()) {
  if (!lastSeats || now - lastSeats.at > 120_000) return null;
  return lastSeats.folders.has(folder);
}

// One pass. Returns one record per companion episode with a live seat: what was done, or why nothing.
export async function wakeTick({
  root = process.env.MIADI_CHRONICLE_ROOT, panes, folders, schedule = scheduleWake, status = jobStatus,
  compose = composeWake, at = () => new Date(), starting = () => false,
} = {}) {
  if (!root) return [{ skipped: "no MIADI_CHRONICLE_ROOT" }];
  const listed = panes ?? tidePanes();
  if (!Array.isArray(listed)) return [{ skipped: `tide could not list the panes: ${listed?.error || "no answer"}` }];
  const results = [];
  const found = companionSeats(listed, root, folders ?? companionFolders());
  lastSeats = { at: Date.now(), folders: new Set(found.keys()) };
  for (const [folder, seats] of found) {
    if (seats.length !== 1) {
      results.push({ folder, skipped: `${seats.length} Mia seats run in this episode: ${seats.map((s) => s.session).join(", ")}` });
      continue;
    }
    const [seat] = seats;
    // A seat the phone is starting for a take: tide types /mia-listen into it, so nothing else does.
    if (starting(folder)) {
      results.push({ folder, seat: seat.session, nothing: "Mia's seat is being started for a take; tide primes it" });
      continue;
    }
    const episode = findEpisode(join(root, folder));
    if (!episode) continue;
    const handed = readWake(episode);
    if (handed?.state === "handed" && handed.job) {
      const now = status(handed.job);
      if (OPEN_JOB.has(now)) {
        results.push({ folder, seat: seat.session, waiting: handed.job, status: now });
        continue;
      }
      writeWake(episode, { ...handed, state: ["received", "submitted"].includes(now) ? now : `closed:${now}`, closedAt: at().toISOString() });
    }
    const { wake, reason, again } = await compose(episode, { seatIdle: seat.status === "idle" });
    if (!wake) {
      results.push({ folder, seat: seat.session, nothing: reason });
      continue;
    }
    try {
      const job = schedule(seat, wakePrompt(wake, episode), { at: at() });
      writeWake(episode, { ...wake, state: "handed", job, seat: seat.session, pane: seat.pane, sessionId: seat.sessionId, handedAt: at().toISOString() });
      results.push({ folder, seat: seat.session, handed: job, takes: wake.takes, marks: wake.marks, again: Boolean(again) });
    } catch (error) {
      results.push({ folder, seat: seat.session, held: `not handed, kept for the next pass: ${String(error?.message || error).split("\n")[0]}` });
    }
  }
  return results;
}

let running = false;
export function startWakeLoop({ intervalMs = 30_000, log = (line) => console.log(line), ...options } = {}) {
  const pass = async () => {
    if (running) return;
    running = true;
    try {
      for (const record of await wakeTick(options)) {
        if (record.handed || record.held || (record.skipped && !record.folder)) log(`[companion-wake] ${JSON.stringify(record)}`);
      }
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
