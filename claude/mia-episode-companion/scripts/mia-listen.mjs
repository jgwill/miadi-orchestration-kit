#!/usr/bin/env node
// mia-listen — wakes a Claude Code session when the person's next voice take lands in
// an episode's captures/. The Claude Code counterpart of the Pi episode-companion
// observer in Episode 339 (.pi/extensions/episode-companion/observer.cjs). That
// observer stays canonical for the capture contract this file re-implements:
// miadi.episode-capture.v1, byte and SHA-256 receipts on every transcription
// output, a validated English translation, raw audio never read.
//
// What differs: Pi holds a poll inside its session and injects a user message.
// Claude Code cannot, so `await` runs in the background and exits on the first new
// take, which re-invokes the session with this script's output: a Bash command with
// run_in_background, or in code mode a REPL command awaited with a short timeout, which
// moves it to the background (jgwill/miadi-orchestration-kit#182).
// Takes recorded on the phone reach gaia through git, so `origin/<branch>` is read
// from the object store (fetch, never merge) beside the working tree.

import { createHash, randomUUID } from "node:crypto";
import { execFile, execFileSync } from "node:child_process";
import {
  accessSync, constants as fsConstants, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, statSync, writeFileSync,
} from "node:fs";
import { homedir, hostname, tmpdir, userInfo } from "node:os";
import { basename, delimiter, join, posix, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

import {
  cachedParticipation, exchangeIn, importExchange, keepRecords, lineToRetract, markRecord, participationById, participationLine, phoneCaptureReplies,
  pinRecord, readExchange, readReplies, rememberSeat, replyRecord, retractRecord, seatParticipation, takeRecord,
} from "./companion-exchange.mjs";
import { contextLine, join as takePlace, tmuxSeat } from "./companion-participation.mjs";
import { accountPlace, answeredBy, dropBeat, hasEnded, isAccountName, myAccount, processAt, readMove, runs, shareBeat, thisProcess, writeMove } from "./companion-account.mjs";
import { CONVERSATION_FILE, homeOf, invitePerson, peopleOf, personOf, placeKey, readComposition, readConversation } from "./companion-place.mjs";
import { answeredElsewhere, ceremonyOf, drawingAt, drawingHomes, drawingLines, drawingsPage } from "./companion-drawings.mjs";
import { ANNOUNCED, TOLD_AT_ONCE, formatEvents, heldBack, keepLastWake, lastTold, leaseEnded, markHeard, putBack, renew, settled, subscribe, subscriptionLines, unsubscribe, waitingEvents } from "./companion-events.mjs";
import { companionOf, companionOfSession, nodeOf } from "./companions.mjs";
import { keepPostedAtWake, loadRecord, saveRecord, takeNeedsNoReply } from "./keep-posted.mjs";
import { sendNow } from "./seat-box.mjs";
import { messageLines, takeMessage, withMessage, writtenText } from "./take-message.mjs";
import { canLand, landFiles, takeRecords } from "./land-files.mjs";
import { beatLines } from "./beat-beside.mjs";
import { byPerson, isOneOfThem, namesOf, speakerOf } from "./who-spoke.mjs";

const SCRIPT = fileURLToPath(import.meta.url);
const JEV_CHECK = resolve(SCRIPT, "..", "jev-check.mjs");
const CAPTURE_SCHEMA = "miadi.episode-capture.v1";
const STATE_VERSION = 1;
const STABILITY_POLL_MS = 3_000;
// A take this fresh at a first baseline is waiting for the seat starting now.
const CATCH_UP_MS = 15 * 60 * 1000;

// Who Mia companions. The name is the host's, never the plugin's: set
// MIADI_MIA_COMPANION_PERSON_NAME where the seat starts (the SessionStart hook tells Mia
// the same name). Unset, every line says "the person". In a conversation of its own, it is the one
// that conversation names, while its wake is written or its command runs.
let talking = "";
export function personName(env = process.env) {
  return talking || String(env.MIADI_MIA_COMPANION_PERSON_NAME ?? "").trim() || "the person";
}
const Person = (env) => { const n = personName(env); return n[0].toUpperCase() + n.slice(1); };
const possessive = (n) => (/s$/i.test(n) ? `${n}'` : `${n}'s`);

// The takes kept apart by who recorded them (who-spoke.mjs): [{ speaker, name, items }], one entry when one person spoke.
const takeIdOf = (take) => (typeof take === "string" ? take : take.takeId);
export const spokenApart = (episode, takes) => byPerson(takes, (take) => speakerOf(episode.root, takeIdOf(take)), personOf(episode) || personName());
// The takes of `among` recorded by whoever recorded `take`: one return answers them all.
const withTake = (episode, take, among) => spokenApart(episode, among).find((group) => group.items.includes(take))?.items ?? [take];
// One return to several takes is given under the last of them, and names the others.
const lastAndOthers = (items) => {
  const ids = [...new Set(items.map(takeIdOf))];
  return { last: ids.at(-1), others: ids.slice(0, -1).map((id) => ` --also ${id}`).join("") };
};

const EXIT_NO_EPISODE = 2;
const EXIT_UNDELIVERED = 3;
const EXIT_TIMEOUT = 4;
const EXIT_ELSEWHERE = 5; // another account of this host answers this conversation
const EXIT_SEAT_ENDED = 6; // the companion this listener woke is gone

// ---------- capture validation ----------

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function blocked(takeId, blocker) {
  return { ok: false, takeId, blocker };
}

function message(error) {
  return error instanceof Error ? error.message.split("\n")[0] : String(error);
}

// readOutput(relativePath) returns the bytes of one declared transcription output or throws.
export function validateBundle({ takeId, episodeFolder, captureBytes, readOutput }) {
  let meta;
  try {
    meta = JSON.parse(captureBytes.toString("utf8"));
  } catch (error) {
    return blocked(takeId, `capture.json is not valid JSON: ${message(error)}`);
  }
  if (meta?.schema !== CAPTURE_SCHEMA) return blocked(takeId, `capture schema is not ${CAPTURE_SCHEMA}`);
  if (meta?.episode?.path !== episodeFolder) {
    return blocked(takeId, `capture belongs to ${String(meta?.episode?.path ?? "no episode")}, not ${episodeFolder}`);
  }

  const outputs = meta?.transcription?.outputs;
  if (!Array.isArray(outputs) || outputs.length === 0) return blocked(takeId, "capture declares no transcription outputs");

  const validated = [];
  for (const output of outputs) {
    const language = String(output?.language ?? "");
    const filename = String(output?.filename ?? "");
    const relativePath = String(output?.relativePath ?? "");
    const bytes = Number(output?.bytes);
    const expected = String(output?.sha256 ?? "").toLowerCase();

    const safePath = relativePath.startsWith(`captures/${takeId}/`)
      && posix.normalize(relativePath) === relativePath
      && !relativePath.split("/").includes("..")
      && posix.basename(relativePath) === filename;
    if (!filename || !safePath) return blocked(takeId, `transcription output ${filename || language || "?"} has an unsafe path`);
    if (!Number.isSafeInteger(bytes) || bytes < 0) return blocked(takeId, `${filename} has an invalid byte receipt`);
    if (!/^[0-9a-f]{64}$/.test(expected)) return blocked(takeId, `${filename} has an invalid SHA-256 receipt`);

    let data;
    try {
      data = readOutput(relativePath);
    } catch (error) {
      return blocked(takeId, `${filename} is not finalized: ${message(error)}`);
    }
    if (data.byteLength !== bytes) return blocked(takeId, `${filename} byte receipt does not match`);
    if (sha256(data) !== expected) return blocked(takeId, `${filename} SHA-256 receipt does not match`);
    validated.push({ language, filename, relativePath, bytes, sha256: expected, text: data.toString("utf8") });
  }

  const english = validated.find((output) => output.language === "en");
  if (!english) return blocked(takeId, "capture has no validated English translation");

  const signature = sha256(JSON.stringify({
    capture: sha256(captureBytes),
    outputs: validated
      .map(({ language, relativePath, sha256: hash }) => ({ language, relativePath, sha256: hash }))
      .sort((a, b) => a.relativePath.localeCompare(b.relativePath)),
  }));

  return {
    ok: true,
    takeId,
    key: `${takeId}:${english.sha256}`,
    signature,
    sourceFilename: String(meta?.source?.filename ?? meta?.transcription?.sourceFilename ?? ""),
    capturedAt: String(meta?.transcription?.timestamp ?? meta?.storedAt ?? ""),
    english,
    outputs: validated.map(({ text: _text, ...rest }) => rest),
  };
}

// A message the person wrote without recording has no capture.json: message.json holds all of it, and is written last
// (jgwill/miadi-orchestration-kit#390). Null when this message goes with a recording, whose own record is still to come.
export function validateWritten({ takeId, messageBytes }) {
  let event;
  try {
    event = JSON.parse(messageBytes.toString("utf8"));
  } catch (error) {
    return blocked(takeId, `message.json is not valid JSON: ${message(error)}`);
  }
  const text = writtenText(event);
  if (!text) return null;
  if (event.payload.take !== takeId) return blocked(takeId, `message.json belongs to ${String(event.payload.take ?? "no take")}`);
  const relativePath = `captures/${takeId}/message.json`, hash = sha256(messageBytes);
  return {
    ok: true, takeId, written: true, signature: hash,
    // What it says, so the words of its sound file, written down later, do not make it a new message.
    key: `${takeId}:${sha256(JSON.stringify([event.id, text]))}`,
    sourceFilename: "", capturedAt: String(event.occurred_at ?? ""),
    english: { language: "en", filename: "message.json", relativePath, bytes: messageBytes.byteLength, sha256: hash, text }, outputs: [],
  };
}

// ---------- sources ----------

export function scanWorktree(episodeRoot, episodeFolder) {
  const capturesRoot = join(episodeRoot, "captures");
  if (!existsSync(capturesRoot)) return [];
  return readdirSync(capturesRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()
    .map((takeId) => {
      const takeRoot = join(capturesRoot, takeId);
      const captureJson = join(takeRoot, "capture.json");
      if (!existsSync(captureJson)) {
        let written = null;
        try { written = validateWritten({ takeId, messageBytes: readFileSync(join(takeRoot, "message.json")) }); } catch { /* nothing is here yet */ }
        return { ...(written ?? blocked(takeId, "capture.json has not finalized yet")), source: "worktree" };
      }
      const readOutput = (relativePath) => {
        const canonicalTake = realpathSync(takeRoot);
        const canonical = realpathSync(resolve(episodeRoot, relativePath));
        if (!canonical.startsWith(canonicalTake + sep)) throw new Error("resolves outside its take directory");
        if (!statSync(canonical).isFile()) throw new Error("is not a file");
        return readFileSync(canonical);
      };
      let captureBytes;
      try {
        captureBytes = readFileSync(captureJson);
      } catch (error) {
        return { ...blocked(takeId, `capture.json is unreadable: ${message(error)}`), source: "worktree" };
      }
      return { ...withTranscriptFailure(validateBundle({ takeId, episodeFolder, captureBytes, readOutput }), takeRoot), source: "worktree" };
    });
}

// Why a take has no words yet, as phone-capture keeps it beside the take (transcript-error.json),
// so the listener's status says it rather than only that no output is declared (Episode 587).
export function withTranscriptFailure(result, takeRoot) {
  if (result.ok || result.blocker !== "capture declares no transcription outputs") return result;
  try {
    const kept = JSON.parse(readFileSync(join(takeRoot, "transcript-error.json"), "utf8"));
    const next = kept.unreached === true ? "the service that writes the words does not answer, and gaia asks again by itself as soon as it does"
      : kept.limited === true ? `the service that writes the words has reached its limit, and gaia asks again by itself, next at ${kept.nextAt}`
      : typeof kept.nextAt === "string" && kept.nextAt ? `gaia tries again at ${kept.nextAt}` : "gaia does not try again by itself";
    return { ...result, blocker: `no transcript: ${String(kept.error ?? "").slice(0, 300)} (try ${kept.attempts ?? 1}; ${next}; the phone page has Retry transcription)` };
  } catch {
    return result;
  }
}

function git(cwd, args, { encoding = "utf8", timeout = 60_000 } = {}) {
  return execFileSync("git", ["-C", cwd, ...args], {
    encoding, timeout, stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024,
  });
}

function gitContext(episodeRoot) {
  try {
    const prefix = git(episodeRoot, ["rev-parse", "--show-prefix"]).trim();
    let upstream = "origin/main";
    try {
      upstream = git(episodeRoot, ["rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{u}"]).trim() || upstream;
    } catch { /* detached or no upstream: fall back to origin/main */ }
    const slash = upstream.indexOf("/");
    return { prefix, upstream, remote: upstream.slice(0, slash), branch: upstream.slice(slash + 1) };
  } catch {
    return null;
  }
}

function fetchUpstream(episodeRoot, ctx) {
  try {
    git(episodeRoot, ["fetch", "--quiet", ctx.remote, ctx.branch], { timeout: 90_000 });
    return "";
  } catch (error) {
    return `fetch ${ctx.upstream} failed: ${message(error)}`;
  }
}

// One entry per episode: the upstream revision last scanned and what it held. A process that
// serves several episodes (the capture service's companion wake) must never answer one episode
// with another's takes, which a single entry keyed by revision alone did (jgwill/miadi-orchestration-kit#193).
const remoteCache = new Map();

export function scanRemote(episodeRoot, episodeFolder, ctx) {
  let rev;
  try {
    rev = git(episodeRoot, ["rev-parse", ctx.upstream]).trim();
  } catch {
    return [];
  }
  const cached = remoteCache.get(episodeRoot);
  if (cached?.rev === rev) return cached.results;

  const catFile = (relativePath) =>
    git(episodeRoot, ["cat-file", "blob", `${rev}:${ctx.prefix}${relativePath}`], { encoding: "buffer" });
  let listing = "";
  try {
    listing = git(episodeRoot, ["ls-tree", "-r", "--name-only", rev, "--", "captures/"]);
  } catch {
    listing = "";
  }
  const having = (name) => new Set(listing.split("\n").map((line) => line.match(/^captures\/([^/]+)\/([^/]+)$/)).filter((found) => found?.[2] === name).map((found) => found[1]));
  const captured = having("capture.json");
  const written = [...having("message.json")].filter((takeId) => !captured.has(takeId)).map((takeId) => {
    try { return validateWritten({ takeId, messageBytes: catFile(`captures/${takeId}/message.json`) }); } catch { return null; }
  }).filter(Boolean).map((result) => ({ ...result, source: ctx.upstream }));
  const results = [...captured].sort().map((takeId) => {
    let captureBytes;
    try {
      captureBytes = catFile(`captures/${takeId}/capture.json`);
    } catch (error) {
      return { ...blocked(takeId, `capture.json unreadable on ${ctx.upstream}: ${message(error)}`), source: ctx.upstream };
    }
    return { ...validateBundle({ takeId, episodeFolder, captureBytes, readOutput: catFile }), source: ctx.upstream };
  });
  results.push(...written);
  remoteCache.set(episodeRoot, { rev, results });
  return results;
}

// Union by identity. A take present in both places is reported from the worktree.
function scanAll(episode, { fetch }) {
  const warnings = [];
  const local = scanWorktree(episode.root, episode.folder);
  let remote = [];
  if (episode.git) {
    if (fetch) {
      const warning = fetchUpstream(episode.root, episode.git);
      if (warning) warnings.push(warning);
    }
    remote = scanRemote(episode.root, episode.folder, episode.git);
  }
  const byKey = new Map();
  const blockers = new Map();
  for (const result of [...remote, ...local]) {
    if (result.ok) byKey.set(result.key, result);
    else blockers.set(`${result.takeId}@${result.source}`, result);
  }
  // A blocker is stale once the same take validates somewhere.
  const validTakes = new Set([...byKey.values()].map((result) => result.takeId));
  const liveBlockers = [...blockers.values()].filter((result) => !validTakes.has(result.takeId));
  return {
    takes: [...byKey.values()].sort((a, b) => a.takeId.localeCompare(b.takeId)),
    blockers: liveBlockers,
    warnings,
  };
}

// ---------- episode + state ----------

export function findEpisode(start) {
  let dir = resolve(start);
  let conversation = null;
  let root = "";
  for (;;) {
    if (existsSync(join(dir, "episode.yaml"))) break;
    if (!conversation && existsSync(join(dir, CONVERSATION_FILE))) {
      conversation = readConversation(dir);
      root = conversation ? dir : "";
      // About a composition (companion-place.mjs): the place is in the studio, and no episode.yaml is above it.
      if (conversation?.composition) {
        const home = resolve(dir, "..", "..");
        const composition = readComposition(home);
        if (!composition) return null;
        return { root, folder: `${composition.composition}/companion/${conversation.id}`, number: undefined, git: gitContext(root), home, conversation, composition };
      }
    }
    const parent = resolve(dir, "..");
    if (parent === dir) return null;
    dir = parent;
  }
  const manifest = readFileSync(join(dir, "episode.yaml"), "utf8");
  const number = manifest.match(/^episode:\s*(\d+)\s*$/m)?.[1];
  const folder = dir.split(sep).pop();
  // A conversation of its own (companion-place.mjs): its folder is where its takes are, and `home` the episode's.
  if (conversation) {
    return {
      root, folder: [folder, ...relative(dir, root).split(sep)].join("/"), number: number ? Number(number) : undefined,
      git: gitContext(root), home: dir, conversation,
    };
  }
  return { root: dir, folder, number: number ? Number(number) : undefined, git: gitContext(dir) };
}

export function stateDir() {
  return process.env.MIADI_MIA_COMPANION_STATE_DIR
    || join(process.env.XDG_STATE_HOME || join(homedir(), ".local", "state"), "miadi-mia-companion");
}

function statePath(episode) {
  return join(stateDir(), `${placeKey(episode.folder)}.json`);
}

// A heartbeat per episode, so the phone page can say who is in the room. Three states:
//   listening  await is polling. Stale after two minutes, or when its process is gone.
//   answering  await woke on a take and exited; the seat is drafting. Written at the wake
//              and left in place, so the page does not say "nobody is listening" while
//              Mia is answering (the person, 2026-09-29). Stale after fifteen minutes.
//              Until the wake is out it names its process, `giving`: when that one has ended,
//              the wake reached nobody and nobody answers.
//   answered   the reply to what the wake carried was posted; the seat re-arms next. Stale
//              after two minutes. A note with no take id answers nothing: still answering.
// The re-arm overwrites either of the last two with listening.
export const HEARTBEAT_STALE_MS = 120_000;
export const ANSWERING_STALE_MS = 15 * 60 * 1000;

function heartbeatPath(episode) {
  return join(stateDir(), `${placeKey(episode.folder)}.listening.json`);
}

function writeBeat(episode, fields) {
  const beat = { ...fields, at: new Date().toISOString() };
  try {
    mkdirSync(stateDir(), { recursive: true });
    writeFileSync(heartbeatPath(episode), `${JSON.stringify(beat)}\n`, { mode: 0o600 });
  } catch { /* a heartbeat that cannot be written must not stop the seat */ }
  try { shareBeat(accountPlace(episode), beat); } catch { /* the phone page then says nobody listens */ }
}

// `written`: this listener hears messages written without a recording. One started before it could does not say it, and
// goes on running in its seat: the capture service then wakes the seat for such a message (composeWake).
function beat(episode, since) {
  writeBeat(episode, { state: "listening", pid: process.pid, since, written: true });
}

/** Whether a listener runs that hears what this wake carries. */
export function listenerHears(episode, wake = null) {
  const live = listenerOf(episode);
  return live?.state === "listening" && (live.written === true || !wake?.beside);
}

function stopBeating(episode) {
  try { rmSync(heartbeatPath(episode), { force: true }); } catch { /* nothing to remove */ }
  const at = accountPlace(episode);
  if (readMove(at)?.account === myAccount()) try { dropBeat(at); } catch { /* it goes stale in two minutes */ }
}

// The Claude Code process a listener runs under, by its id and the moment it started, or null when there is none (a
// person's terminal) or the host has no /proc. A companion that crashes leaves its listener running: it went on saying
// "listening", every page repeated it, and the next take would have been heard by nobody (jgwill/Miadi#1197).
export function seatProcess(from = process.ppid) {
  try {
    for (let pid = from; pid > 1;) {
      const one = processAt(pid);
      if (one.name === "claude") return { pid, started: one.started };
      pid = one.parent;
    }
  } catch { /* no /proc, or a process that just ended: not known */ }
  return null;
}
export function seatEnded(seat) {
  return Boolean(seat) && hasEnded(seat);
}

function loadState(episode) {
  try {
    const state = JSON.parse(readFileSync(statePath(episode), "utf8"));
    if (state?.version === STATE_VERSION && Array.isArray(state.baseline) && Array.isArray(state.delivered)) return state;
  } catch { /* absent or unreadable: a new baseline is taken */ }
  return null;
}

function saveState(episode, state) {
  const path = statePath(episode);
  mkdirSync(stateDir(), { recursive: true });
  const tmp = `${path}.${process.pid}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
  renameSync(tmp, path);
}

// A listener writes down what it heard before it gives its wake, which takes some seconds. Until the wake is out the state
// names it, in `giving`: its process, the keys it wrote down, and what was owed for them before. When that process has ended
// (stopped, killed, or the machine), nobody has the wake, and what it wrote down is unheard again.
function takeBack(episode, state) {
  if (!state?.giving || !hasEnded(state.giving)) return state;
  const { giving, ...rest } = state;
  const [keys, marks] = [new Set(giving.keys), new Set(giving.marks)];
  const back = {
    ...rest, delivered: state.delivered.filter((key) => !keys.has(key)), marksHeard: heardMarks(state).filter((key) => !marks.has(key)),
    owed: [...owedOf(state).filter((one) => !one.keys.some((key) => keys.has(key))), ...owedOf(giving)],
  };
  saveState(episode, back);
  return back;
}
function wakeIsOut(episode) {
  const state = loadState(episode);
  if (state?.giving?.pid !== process.pid) return;
  const { giving, ...rest } = state;
  saveState(episode, rest);
}

// Takes already present when a seat first listens are its baseline: heard by
// someone before, never a wake for this seat. Except a take from the last few
// minutes: the person records, then starts the session in that episode, and that
// take is meant for it. Only a first baseline is affected.
// In a conversation moved to this account, what was heard before the move is what the giving account said: a take
// it answered never wakes this seat, and one it left unanswered does.
function ensureState(episode, takes) {
  const existing = takeBack(episode, loadState(episode));
  const move = readMove(accountPlace(episode));
  if (move?.heard && move.account === myAccount() && existing?.move !== move.id) {
    const state = {
      version: STATE_VERSION, episode: episode.folder, createdAt: existing?.createdAt ?? new Date().toISOString(),
      baseline: move.heard.baseline ?? [], delivered: move.heard.delivered ?? [], marksHeard: move.heard.marksHeard ?? [], move: move.id,
    };
    saveState(episode, state);
    return { state, created: false };
  }
  if (existing) return { state: existing, created: false };
  const fresh = Date.now() - CATCH_UP_MS;
  const state = {
    version: STATE_VERSION,
    episode: episode.folder,
    createdAt: new Date().toISOString(),
    baseline: takes.filter((take) => !(Date.parse(take.capturedAt) > fresh)).map((take) => take.key),
    delivered: [],
    marksHeard: [],
  };
  saveState(episode, state);
  return { state, created: true };
}

// A take the person asked Mia's seat to be started for stays unheard for the first seat that listens,
// however long after it was recorded: a first baseline would count it heard once older than CATCH_UP_MS
// (jgwill/miadi-orchestration-kit#193, phase 3). A take already delivered stays heard.
export function holdForSeat(episode, takeIds) {
  const scan = scanAll(episode, { fetch: false });
  const { state, created } = ensureState(episode, scan.takes);
  const keys = new Set(scan.takes.filter((take) => takeIds.includes(take.takeId)).map((take) => take.key));
  const baseline = state.baseline.filter((key) => !keys.has(key));
  if (baseline.length !== state.baseline.length) saveState(episode, { ...state, baseline });
  return { created, held: scan.takes.filter((take) => keys.has(take.key) && !state.delivered.includes(take.key)).map((take) => take.takeId) };
}

export function listenerOf(episode) {
  try {
    const beat = JSON.parse(readFileSync(heartbeatPath(episode), "utf8"));
    const age = Date.now() - Date.parse(beat.at);
    if (beat.state === "answering") return age > ANSWERING_STALE_MS || (beat.giving && hasEnded(beat.giving)) ? null : beat;
    if (age > HEARTBEAT_STALE_MS) return null;
    if (beat.state === "answered") return beat;
    return runs(beat.pid) ? beat : null; // a heartbeat from a process that died is not a listener
  } catch {
    return null;
  }
}

// The beat a reply leaves while the seat answers. A note, a reply with no take and no mark as keep-posted
// advises, answers nothing the wake carried, so the seat is still answering it (Episode 587, take
// 261214144354: a note at 19:38:52Z turned the beat to answered, stale two minutes later, and the phone page
// said the seat ran with no listener while Mia drafted the reply to take 261214143721). One return answers
// every take of its wake, which asks for it under its last take's id, and those it names beside it (`also`), whichever
// wake gave them. Marks are answered one at a time.
// Null when the reply answered nothing the beat carries: the beat stays as it is.
export function beatAfterReply(present, { take = null, also = [], mark = null, reply = null, answers = null } = {}) {
  const takes = Array.isArray(present?.takes) ? present.takes : [];
  const marks = Array.isArray(present?.marks) ? present.marks : [];
  const covered = take && takes.includes(take) ? answers ?? takes : [];
  const takesLeft = takes.filter((id) => !covered.includes(id) && !also.includes(id));
  const marksLeft = mark ? marks.filter((id) => id !== mark) : marks;
  if (takesLeft.length === takes.length && marksLeft.length === marks.length) return null;
  if (takesLeft.length || marksLeft.length) {
    return { state: "answering", takes: takesLeft, ...(marksLeft.length ? { marks: marksLeft } : {}), since: present.since };
  }
  return { state: "answered", takes, ...(present.marks ? { marks: present.marks } : {}), ...(reply ? { reply } : {}) };
}

function unheard(state, takes) {
  const heard = new Set([...state.baseline, ...state.delivered]);
  return takes.filter((take) => !heard.has(take.key));
}

// ---------- marks (smcraft Spec 83) ----------
//
// The person marks a drawing on his stateloom canvas: elements or an area, a few words, a
// thread of replies. The hub keeps them beside the drawing, `<name>.<smdf|erdf|sqdf|dmdf>.marks.json`.
// A mark waiting on an agent wakes this seat as a take does. The rules mirror smcraft's
// bridge-protocol/src/stage/marks.ts (readMark, marksWaitingOn, markAnchorText) in plain JS:
// this script has no dependency on stateloom packages. A mark is context, never a reason to
// stop listening: every read here is defensive, and a sidecar that does not read is skipped.
//
// Seen-state sits with the takes' in the episode's state file, as `marksHeard`: one key per
// mark and thread length, `<drawing>#<id>@<replies>`. A reply makes a new key, so a mark
// wakes again when the person adds to it or answers an agent's question. A key is dropped
// once its mark stops waiting (answered, resolved, removed), so a reopened mark wakes again.
// No baseline: a take in the baseline was heard by a seat before, while a mark that waits
// on an agent has, by its own status, been answered by nobody.

const MARK_KINDS = ["comment", "question", "looks_good", "delete"];
const MARK_STATUSES = ["open", "answered", "resolved"];
const MARKS_SIDECAR = /\.(smdf|erdf|sqdf|dmdf)\.marks\.json$/i;
const SYSTEM_FILE = /\.sysdf\.json$/i;
const DRAWINGS_DEPTH = 3;
const MARK_TEXT_CHARS = 1200;
const THREAD_REPLIES = 10;

const str = (value) => (typeof value === "string" ? value : "");

function markAuthor(value) {
  const o = value && typeof value === "object" ? value : {};
  const role = o.role === "agent" ? "agent" : "person";
  const name = str(o.name) || str(o.id) || (role === "agent" ? "agent" : "someone");
  return { id: str(o.id) || name, name, role };
}

function markRegion(value) {
  if (!value || typeof value !== "object") return null;
  const box = {};
  for (const key of ["x", "y", "width", "height"]) {
    if (typeof value[key] !== "number" || !Number.isFinite(value[key])) return null;
    box[key] = value[key];
  }
  return box.width > 0 && box.height > 0 ? box : null;
}

/** One mark as a reader can trust it, or null when it says nothing (smcraft readMark). */
export function readMark(value) {
  if (!value || typeof value !== "object") return null;
  const id = str(value.id);
  const text = str(value.text).trim();
  if (!id || !text) return null;
  const replies = (Array.isArray(value.replies) ? value.replies : []).flatMap((reply) => {
    const o = reply && typeof reply === "object" ? reply : {};
    const said = str(o.text).trim();
    return said ? [{ author: markAuthor(o.author), text: said, at: str(o.at) }] : [];
  });
  return {
    id,
    kind: MARK_KINDS.includes(value.kind) ? value.kind : "comment",
    elements: (Array.isArray(value.elements) ? value.elements : []).filter((e) => typeof e === "string" && e.length > 0),
    region: markRegion(value.region),
    level: str(value.level),
    text,
    author: markAuthor(value.author),
    at: str(value.at),
    status: MARK_STATUSES.includes(value.status) ? value.status : "open",
    replies,
  };
}

/** smcraft marksWaitingOn(marks, "agent"): a person's open marks, and an agent's marks a person answered. */
export function waitingOnAgent(mark) {
  return (mark.status === "open" && mark.author.role !== "agent") || (mark.status === "answered" && mark.author.role === "agent");
}

/** What a mark points at, in a few words (smcraft markAnchorText). */
export function markAnchor(mark) {
  const parts = [];
  if (mark.elements.length) parts.push(mark.elements.join(", "));
  if (mark.region) {
    const r = mark.region;
    parts.push(`the area ${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}×${Math.round(r.height)}${mark.level ? ` inside ${mark.level}` : ""}`);
  }
  return parts.length ? parts.join(" in ") : "the drawing";
}

// Files under the episode's diagrams/, or another folder of drawings `at` (and a few folders down), whose name
// matches, relative to the episode. `complete` is false when a folder that exists could not be listed.
function drawingFiles(episodeRoot, pattern, at = "diagrams") {
  const files = [];
  let complete = true;
  const walk = (dir, rel, depth) => {
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch (error) {
      if (error?.code !== "ENOENT") complete = false;
      return;
    }
    for (const entry of entries) {
      if (entry.name.startsWith(".") || entry.name === "node_modules") continue;
      const path = join(dir, entry.name);
      const childRel = `${rel}/${entry.name}`;
      if (entry.isDirectory()) {
        if (depth > 0) walk(path, childRel, depth - 1);
      } else if (pattern.test(entry.name)) {
        try {
          if (statSync(path).isFile()) files.push(childRel);
        } catch { /* a dangling link is not a drawing */ }
      }
    }
  };
  walk(join(episodeRoot, at), at, DRAWINGS_DEPTH);
  return { files: files.sort(), complete };
}

/**
 * Every readable mark this seat answers, on the drawings of `from` (an episode as findEpisode gives it, or an
 * episode's root for its own drawings only). A ceremony's drawings are beside the episode's
 * (companion-drawings.mjs), and one seat answers each mark. Never throws.
 */
export function scanMarks(from) {
  const scan = { marks: [], unreadable: [], problems: [], complete: true };
  try {
    for (const { root, rel: at, mine } of typeof from === "string" ? [{ root: from, rel: "diagrams", mine: () => true }] : drawingHomes(from)) {
      const { files, complete } = drawingFiles(root, MARKS_SIDECAR, at);
      if (!complete) scan.complete = false;
      for (const rel of files) {
        const drawing = rel.replace(/\.marks\.json$/i, ".json");
        try {
          const parsed = JSON.parse(readFileSync(join(root, rel), "utf8"));
          for (const raw of Array.isArray(parsed?.marks) ? parsed.marks : []) {
            const mark = readMark(raw);
            if (!mark || !mine(mark)) continue;
            const ref = `${drawing}#${mark.id}`;
            scan.marks.push({ ...mark, drawing, doc: join(root, drawing), ref, key: `${ref}@${mark.replies.length}` });
          }
        } catch (error) {
          scan.unreadable.push(drawing);
          scan.problems.push(`${rel} does not read: ${message(error)}`);
        }
      }
    }
  } catch (error) {
    scan.complete = false;
    scan.problems.push(`marks not scanned: ${message(error)}`);
  }
  return scan;
}

function heardMarks(state) {
  return Array.isArray(state.marksHeard) ? state.marksHeard.filter((key) => typeof key === "string") : [];
}

export function unheardMarks(state, scan) {
  const heard = new Set(heardMarks(state));
  return scan.marks.filter((mark) => waitingOnAgent(mark) && !heard.has(mark.key));
}

// The heard keys still worth keeping: marks still waiting at that thread length, and every key
// on a drawing whose sidecar did not read this time (it may be mid-write). Nothing is dropped
// when a folder could not be listed.
export function keptMarks(state, scan) {
  const heard = heardMarks(state);
  if (!scan.complete) return heard;
  const waiting = new Set(scan.marks.filter(waitingOnAgent).map((mark) => mark.key));
  return heard.filter((key) => waiting.has(key) || scan.unreadable.some((drawing) => key.startsWith(`${drawing}#`)));
}

// The system file beside this drawing's home (the episode's, or its ceremony's) that lists it as a member, so
// the canvas opens it inside its system. Empty when none does.
function systemOf(episodeRoot, drawing) {
  try {
    const ceremony = ceremonyOf(relative(episodeRoot, drawing).split(sep).join("/"));
    for (const rel of drawingFiles(episodeRoot, SYSTEM_FILE, ceremony ? `ceremonies/${ceremony}/diagrams` : "diagrams").files) {
      const file = join(episodeRoot, rel);
      try {
        const members = JSON.parse(readFileSync(file, "utf8"))?.members;
        if (Array.isArray(members) && members.some((m) => typeof m?.path === "string" && resolve(file, "..", m.path) === drawing)) return file;
      } catch { /* a system that does not read lists nothing */ }
    }
  } catch { /* no systems */ }
  return "";
}

function clip(text, max) {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max)} … (${flat.length - max} more chars)` : flat;
}

function shellWord(value) {
  return /^[\w.:@%+=,/-]+$/.test(value) ? value : `'${value.replace(/'/g, "'\\''")}'`;
}

function whyWaiting(mark) {
  const last = mark.replies.at(-1);
  if (mark.author.role === "agent") return `${last?.author.name ?? "someone"} answered a question ${mark.author.name} asked`;
  if (!last) return "new";
  if (last.author.role === mark.author.role) return `${last.author.name} added to it`;
  return "reopened";
}

export function markLines(mark) {
  const lines = [
    `mark ${mark.id} · ${mark.drawing} · ${mark.kind.replace(/_/g, " ")} by ${mark.author.name}${mark.at ? `, ${mark.at}` : ""} · ${whyWaiting(mark)}`,
    `  on ${markAnchor(mark)}${mark.elements.length && mark.level ? ` (inside ${mark.level})` : ""}`,
    `  "${clip(mark.text, MARK_TEXT_CHARS)}"`,
  ];
  if (mark.replies.length) {
    lines.push("  thread:");
    const shown = mark.replies.slice(-THREAD_REPLIES);
    if (shown.length < mark.replies.length) lines.push(`    (${mark.replies.length - shown.length} earlier replies)`);
    for (const reply of shown) {
      lines.push(`    ${reply.author.name}${reply.author.role === "agent" ? " (agent)" : ""}${reply.at ? `, ${reply.at}` : ""}: ${clip(reply.text, MARK_TEXT_CHARS)}`);
    }
  }
  return lines;
}

// How Mia answers marks: one act per mark, `reply --mark`, which lands the same words in the
// mark's thread, on his phone page and in the companion thread in her voice, and walks his
// canvas to what he marked (review R3, 2026-10-20). The stop comes first: a step left on the
// stage is cleared before her walk starts. Sent after the replies, it would reach the pages
// while they walk her reply, and a stage stop ends that walk (smcraft bridge-react stage.ts,
// `control` → `stop`). `walk` is false when a take's reply already offers steps.
export const STAGE_STOP = `smcx --bridge "$STATELOOM_BRIDGE_URL" stage control stop`;

function markAnswerLines(episode, marks, { walk = true } = {}) {
  const companion = companionOf(episode);
  const word = companion.id.toUpperCase();
  const lines = [
    `Answer each mark with one act, as ${companion.name}. Your words go into its thread on the drawing, to their phone page and the companion thread in your voice, and play on their canvas while it lights what they marked.`,
    ...(onTheStage(marks) ? [
      "First in that Bash call, clear any step left on the stage, so it neither covers your walk nor stays on every canvas that opens later:",
      `  ${STAGE_STOP}`,
    ] : []),
    ...pagesOf(marks),
  ];
  for (const mark of marks) {
    lines.push(
      `  node "${SCRIPT}" reply --mark ${shellWord(mark.id)} --doc "${mark.doc}" --episode "${episode.root}" <<'${word}'`,
      `  <your words for mark ${mark.id}>`,
      `  ${word}`,
    );
  }
  if (walk) {
    const first = marks[0];
    lines.push(
      "Without --steps, one step lights what they marked while your words play. To walk further, write steps, one sentence or two each, with what to light, and add --steps <that file> to that mark's act (the words on stdin stay the thread's):",
      `  [{"say": "…", "doc": "${first.drawing}", "spotlight": ["${first.elements[0] ?? "state:…"}"]}]`,
    );
  }
  return lines;
}

// A ceremony's drawing is shown on its own page and never on the stage, which answers anyone on the tailnet
// (jgwill/Miadi, rispecs/ceremony-drawings/SPEC.md, D2).
const onTheStage = (marks) => marks.some((mark) => !ceremonyOf(mark.drawing));

function pagesOf(marks) {
  const pages = [...new Set(marks.map((mark) => ceremonyOf(mark.drawing)).filter(Boolean))].map((ceremony) => drawingsPage(ceremony));
  return pages.some(Boolean) ? [`A ceremony's drawing is private to who reads that ceremony. Their canvas for it is ${pages.filter(Boolean).join(" and ")}.`] : [];
}

// ---------- answering a mark (reply --mark) ----------

export const MARK_ID = /^m-[0-9a-z]+$/;
const MIA_AUTHOR = Object.freeze({ id: "mia", name: "Mia", role: "agent" });
// phone-capture keeps 2000 characters of a step's words; a longer answer becomes more steps.
const STEP_SAY_CHARS = 1800;

const sidecarOf = (drawing) => drawing.replace(/\.json$/i, ".marks.json");

function readSidecar(drawing) {
  const sidecar = sidecarOf(drawing);
  let raw;
  try {
    raw = readFileSync(sidecar, "utf8");
  } catch (error) {
    throw new Error(`no marks beside ${drawing}: ${message(error)}`);
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new Error(`${sidecar} does not parse, so it is left as it is: ${message(error)}`);
  }
  if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.marks)) throw new Error(`${sidecar} holds no list of marks, so it is left as it is`);
  return { sidecar, parsed };
}

/**
 * The mark `id` on the drawings this seat answers for, or on `doc` when given (`from`: an episode as findEpisode
 * gives it, or an episode's root). Throws with what to do, also when another seat answers that mark.
 */
export function findMark(from, id, doc) {
  const episode = typeof from === "string" ? { root: from } : from;
  const episodeRoot = homeOf(episode).root;
  const answered = (mark) => {
    const other = answeredElsewhere(episode, mark.drawing, mark);
    if (other) throw new Error(`mark ${id} on ${mark.drawing} is answered by ${other}, not by this seat`);
    return mark;
  };
  if (doc) {
    const drawing = drawingAt(episode, doc.replace(/\.marks\.json$/i, ".json"));
    const { parsed } = readSidecar(drawing);
    const mark = parsed.marks.map(readMark).find((m) => m?.id === id);
    if (!mark) throw new Error(`no mark ${id} on ${basename(drawing)}`);
    const rel = drawing.startsWith(episodeRoot + sep) ? drawing.slice(episodeRoot.length + 1) : drawing;
    return answered({ ...mark, drawing: rel, doc: drawing, ref: `${rel}#${id}` });
  }
  const scan = scanMarks(from);
  const found = scan.marks.filter((m) => m.id === id);
  if (found.length === 1) return found[0];
  if (found.length > 1) throw new Error(`mark ${id} is on ${found.map((m) => m.drawing).join(" and ")}: pass --doc <drawing>`);
  const unread = scan.unreadable.length ? ` (${scan.unreadable.join(", ")} did not read)` : "";
  throw new Error(`no mark ${id} on ${episode.conversation?.ceremony ? "the ceremony's drawings this seat answers for" : "the episode's drawings"}${unread}: pass --doc <drawing>`);
}

function sayChunks(text, limit = STEP_SAY_CHARS) {
  const pieces = [];
  for (const para of text.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean)) {
    let rest = para;
    while (rest.length > limit) {
      const space = rest.lastIndexOf(" ", limit);
      const cut = space > 0 ? space : limit;
      pieces.push(rest.slice(0, cut).trim());
      rest = rest.slice(cut).trim();
    }
    if (rest) pieces.push(rest);
  }
  const chunks = [];
  for (const piece of pieces) {
    if (chunks.length && chunks.at(-1).length + 2 + piece.length <= limit) chunks[chunks.length - 1] += `\n\n${piece}`;
    else chunks.push(piece);
  }
  return chunks;
}

/** The walk a mark's answer takes when the seat writes no steps: its words, lighting what was marked. */
export function markSteps(mark, text, system = "") {
  const anchor = {
    doc: mark.doc,
    ...(system ? { system } : {}),
    ...(mark.elements.length ? { spotlight: mark.elements.slice(0, 20) } : {}),
    ...(mark.region ? { region: mark.region } : {}),
  };
  return sayChunks(text).map((say) => ({ say, ...anchor }));
}

/**
 * Mia's words in the mark's thread, written in the sidecar itself: smcraft's replyToMark
 * (bridge-protocol/src/stage/marks.ts) in plain JS. An agent answering a person's mark
 * answers it; a resolved mark stays resolved; the rest of the file is kept as it was.
 * Temp file, then rename. `once` skips a reply already last in the thread with these words.
 */
export function replyInSidecar(drawing, id, words, { at = new Date().toISOString(), once = false, author = MIA_AUTHOR } = {}) {
  const said = String(words ?? "").trim();
  if (!said) throw new Error("a reply says something: the words are empty");
  const { sidecar, parsed } = readSidecar(drawing);
  const index = parsed.marks.findIndex((m) => m && typeof m === "object" && m.id === id);
  const mark = index < 0 ? null : readMark(parsed.marks[index]);
  if (!mark) throw new Error(`no mark ${id} on ${basename(drawing)}`);
  const last = mark.replies.at(-1);
  if (once && last && last.author.role === "agent" && last.author.id === author.id && last.text === said) return mark.status;
  const status = mark.status === "resolved" ? "resolved" : author.role !== mark.author.role ? "answered" : "open";
  parsed.marks[index] = { ...parsed.marks[index], status, replies: [...mark.replies, { author: { ...author }, text: said, at }] };
  const tmp = `${sidecar}.${process.pid}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(parsed, null, 2)}\n`);
  renameSync(tmp, sidecar);
  return status;
}

export function commandOnPath(name, env = process.env) {
  for (const dir of String(env.PATH ?? "").split(delimiter)) {
    if (!dir) continue;
    const file = join(dir, name);
    try {
      accessSync(file, fsConstants.X_OK);
      if (statSync(file).isFile()) return file;
    } catch { /* not here */ }
  }
  return "";
}

/**
 * The words into the mark's thread. With smcx on PATH, smcx writes the sidecar and tells the
 * hub in one step, so open canvases update. Without it, or when it fails, the sidecar is
 * written here and the hub is not told: an open canvas shows the answer when it reloads.
 * A ceremony's drawing never reaches the hub, which asks nobody who they are: its page reads the sidecar.
 */
export function answerInThread(mark, words, env = process.env, companion = null) {
  if (ceremonyOf(mark.drawing)) {
    try {
      replyInSidecar(mark.doc, mark.id, words, companion ? { author: { id: companion.id, name: companion.name, role: "agent" } } : {});
      return { ok: true, how: "sidecar", told: "its page shows it while it is open" };
    } catch (error) {
      return { ok: false, error: message(error) };
    }
  }
  const smcx = commandOnPath("smcx", env);
  let failed = "";
  if (smcx) {
    const bridge = env.STATELOOM_BRIDGE_URL || "";
    try {
      const said = execFileSync(smcx, [...(bridge ? ["--bridge", bridge] : []), "--doc", mark.doc, "--name", "Mia", "marks", "reply", mark.id, "--", words], {
        encoding: "utf8", env, timeout: 30_000, stdio: ["ignore", "pipe", "pipe"],
      });
      const line = said.trim().split("\n").at(-1) ?? "";
      return { ok: true, how: "smcx", told: line.includes(" — ") ? line.split(" — ").slice(1).join(" — ") : line || "smcx said nothing" };
    } catch (error) {
      failed = String(error?.stderr ?? "").trim().split("\n")[0] || message(error);
    }
  }
  try {
    replyInSidecar(mark.doc, mark.id, words, { once: Boolean(failed) });
    return {
      ok: true, how: "sidecar",
      told: failed
        ? `smcx failed (${failed}), so the sidecar was written directly and the hub was not told`
        : "smcx is not on PATH, so the sidecar was written directly and the hub was not told: an open canvas shows it when it reloads",
    };
  } catch (error) {
    return { ok: false, error: `${failed ? `smcx failed (${failed}), and ` : ""}${message(error)}` };
  }
}

function voiceWords(answer) {
  if (answer.voiced === true) return "voiced";
  if (answer.unvoiced) return `not voiced: ${answer.unvoiced}`;
  if (answer.voiced === false) return "voice still rendering, their page plays it when ready";
  return "voice not reported by phone-capture";
}

// ---------- output ----------

function episodeLabel(episode) {
  const home = homeOf(episode);
  if (episode.composition) return `the composition "${episode.composition.title}" (${home.folder}), conversation ${episode.conversation.id}`;
  const label = episode.number ? `episode ${episode.number} (${home.folder})` : home.folder;
  return episode.conversation ? `${label}, conversation ${episode.conversation.id}` : label;
}

/** What a commit's subject calls the place. */
function shortLabel(episode) {
  return episode.composition ? `the composition ${episode.composition.shelf}/${episode.composition.slug}` : episode.number ? `Episode ${episode.number}` : episode.folder;
}

/** What composition.json holds, bounded: what a companion needs before it opens a file of the piece. */
export function compositionLines(episode) {
  const { record, title, shelf, slug } = episode.composition;
  const value = (key, name = key) => (typeof record[key] === "string" && record[key].trim() ? [`${name} ${clip(record[key], 80)}`] : Number.isFinite(record[key]) ? [`${name} ${record[key]}`] : []);
  const count = (key) => (Array.isArray(record[key]) && record[key].length ? [`${record[key].length} ${record[key].length === 1 ? key.slice(0, -1) : key}`] : []);
  const clips = (Array.isArray(record.clips) ? record.clips : []).filter((clipped) => typeof clipped?.filename === "string");
  const shown = clips.slice(-8).reverse();
  return [
    `The composition "${title}" (${shelf}/${slug}): ${[...value("key"), ...value("bpm", "tempo"), ...value("rhythm"), ...value("capo"), ...count("chords"), ...count("sections"), ...count("clips")].join(", ") || "nothing written yet"}.`,
    `  folder: ${episode.home} (composition.json and the files of its clips)`,
    ...(typeof record.notes === "string" && record.notes.trim() ? [`  notes: ${clip(record.notes, 400)}`] : []),
    ...(shown.length ? [`  latest clips: ${shown.map((clipped) => `${clipped.filename}${typeof clipped.label === "string" && clipped.label.trim() ? ` (${clip(clipped.label, 60)})` : ""}`).join(", ")}`] : []),
    "Nothing is written in the composition unless they ask for it. What you make goes in this conversation's own folder.",
    "",
  ];
}

const CONTEXT_CHARS = 700;

// What Mia would otherwise go looking for, bounded: the companion ceremony's latest
// note (the one carrying a thread ledger, else the most recently touched) and the
// threads still open. A wake that carries this spares a turn of exploration.
export function wakeContext(episodeRoot, ownCeremony = "", { only = false } = {}) {
  const ceremoniesRoot = join(episodeRoot, "ceremonies");
  if (!existsSync(ceremoniesRoot)) return [];
  const ceremonies = readdirSync(ceremoniesRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(ceremoniesRoot, entry.name, "notes.md")))
    .map((entry) => {
      const dir = join(ceremoniesRoot, entry.name);
      return {
        id: entry.name,
        dir,
        ledger: existsSync(join(dir, "thread-ledger.json")),
        mtime: statSync(join(dir, "notes.md")).mtimeMs,
      };
    })
    .sort((a, b) => Number(b.ledger) - Number(a.ledger) || b.mtime - a.mtime);
  // A conversation of its own carries its own ceremony's note, never another person's.
  const ceremony = only ? ceremonies.find((found) => found.id === ownCeremony) : ceremonies[0];
  if (!ceremony) return [];

  const lines = [];
  const note = readFileSync(join(ceremony.dir, "notes.md"), "utf8").trim();
  if (note) {
    let excerpt = note.slice(0, CONTEXT_CHARS);
    if (note.length > CONTEXT_CHARS) {
      const cut = Math.max(excerpt.lastIndexOf("\n"), excerpt.lastIndexOf(". "));
      if (cut > CONTEXT_CHARS / 2) excerpt = excerpt.slice(0, cut + 1);
      excerpt += ` … (${note.length - excerpt.length} more chars in ceremonies/${ceremony.id}/notes.md)`;
    }
    const whose = ownCeremony ? (ceremony.id === ownCeremony ? ", this seat's ceremony" : ", not the ceremony this seat takes part in") : "";
    lines.push(`Latest ceremony note (ceremonies/${ceremony.id}/notes.md${whose}):`, excerpt, "");
  }
  if (ceremony.ledger) {
    try {
      const ledger = JSON.parse(readFileSync(join(ceremony.dir, "thread-ledger.json"), "utf8"));
      const open = (ledger.threads ?? []).filter((thread) => ["active", "emerging", "blocked"].includes(thread.state));
      if (open.length) {
        lines.push(`Open threads: ${open.slice(0, 8).map((thread) => `${thread.id} (${thread.state})`).join(", ")}`, "");
      }
    } catch { /* an unreadable ledger is context lost, not a failure to wake */ }
  }
  return lines;
}

// What this seat's conversation wrote, handed to the factory to commit (land-files.mjs, jgwill/Miadi#1229): files of
// this place, from its root. False when this host cannot, and then the wake prints the command.
function land(episode, files, subject) {
  if (!episode.git) return false;
  return landFiles(files.map((file) => join(episode.root, file)), { door: "mia-listen", by: companionOf(episode).name, subject: `${subject} in ${shortLabel(episode)}`, root: episode.root });
}

// The takes a wake carries. The capture service commits its own takes when it stores them, so there is usually nothing
// left here: this is for a take that came another way, or from a service that does not commit yet.
function landTakes(episode, takes) {
  const here = [...new Set(takes.filter((take) => take.source === "worktree").map((take) => take.takeId))];
  land(episode, here.flatMap((id) => takeRecords(episode.root, id)), `Store ${here.join(" and ")}`);
}

// The marks beside a drawing, after an answer in one's thread. A drawing of another repository is not the chronicle's:
// the landing refuses it, and it stays as it was.
function landMarks(episode, drawing) {
  if (episode.git) landFiles([resolve(episode.root, sidecarOf(drawing))], { door: "mia-listen", by: companionOf(episode).name, subject: `Answer a mark on ${basename(drawing)} in ${shortLabel(episode)}`, root: episode.root });
}

// Whether the take's textual records are committed in this checkout, and if not, who commits them: the factory, or
// this seat with the one command that commits them by name and pushes (integrating once on a refusal).
export function commitLine(episode, take, exchange = "", starts = [], lands = Boolean(episode.git) && canLand()) {
  // The exchange file (spec D3) is committed by name with the take's textual records. It exists once the
  // take's line is written, and the reply adds its line before the commit runs.
  const kept = lands ? [] : [...(episode.conversation ? [CONVERSATION_FILE] : []), ...(exchange && existsSync(join(episode.root, exchange)) ? [exchange] : [])];
  if (take.source !== "worktree") return [`Committed: yes, on ${take.source}.`, ...exchangeCommitLines(episode, take, kept)].join("\n");
  // A take's own textual records, then those of the starts it carries (Q1, Episode 587): one commit
  // stores the recording and the take that held only its start.
  // What the person typed and the pictures they added are part of the take, and go with it.
  const textual = [take.takeId, ...starts].flatMap((id) => takeRecords(episode.root, id));
  const R = `git -C "${episode.root}"`;
  let tracked = false;
  try {
    git(episode.root, ["ls-files", "--error-unmatch", "--", ...textual]);
    tracked = true;
  } catch { /* at least one textual record is untracked or git is absent */ }
  if (tracked) {
    if (!episode.git) return "Committed: yes.";
    let said;
    try {
      const commit = git(episode.root, ["log", "-1", "--format=%H", "--", ...textual]).trim();
      git(episode.root, ["merge-base", "--is-ancestor", commit, episode.git.upstream]);
      said = `Committed: yes, and pushed (on ${episode.git.upstream}).`;
    } catch {
      said = `Committed: yes, not yet on ${episode.git.upstream}. Push: ${R} push -q`;
    }
    return [said, ...exchangeCommitLines(episode, take, kept)].join("\n");
  }
  if (!episode.git) return "Committed: no, and this folder is not in a git checkout.";
  if (lands) return "Committed: by the factory, which commits this take's records and the exchange by itself. There is nothing for you to commit.";
  const label = shortLabel(episode);
  return [
    `Committed: no. Commit its textual records${kept.length ? " and the exchange" : ""} by name, never the audio${kept.length ? ", after the reply" : ""}:`,
    `  ${R} add -- ${[...textual, ...kept].join(" ")} && ${R} commit -q -m "Store ${[take.takeId, ...starts].join(" and ")} in ${label}" && { ${R} push -q || { ${R} pull -q --no-rebase --no-edit && ${R} push -q; }; }`,
  ].join("\n");
}

// The take is committed already (or read from upstream): the exchange still needs its commit, after the reply.
function exchangeCommitLines(episode, take, kept) {
  if (!kept.length || !episode.git) return [];
  const R = `git -C "${episode.root}"`;
  const label = shortLabel(episode);
  return [
    "The exchange is not committed with it. After the reply, commit it by name:",
    `  ${R} add -- ${kept.join(" ")} && ${R} commit -q -m "Keep the exchange of ${take.takeId} in ${label}" && { ${R} push -q || { ${R} pull -q --no-rebase --no-edit && ${R} push -q; }; }`,
  ];
}

// A take recorded from the trading chart for a labelled example (jgwill/jgtsrc#190)
// carries purpose.json. It belongs to that example, so the seat records it and does not
// answer it on the phone page.
// A take gaia recovered from its parts when the phone stopped reaching it may lack its end (Episode
// 587, take 261210215324), and a whole recording sent later repeats it. Mia is told both.
export function recoveryLines(episode, take) {
  if (take.source !== "worktree") return [];
  try {
    const seen = JSON.parse(readFileSync(join(episode.root, "captures", take.takeId, "recovery.json"), "utf8"));
    const id = (value) => (/^\d{12}$/.test(String(value ?? "")) ? String(value) : "");
    const lines = [];
    if (seen.lastPartAt) {
      lines.push(`  recovered: gaia stored this take from the parts it had received. No part reached it after ${seen.lastPartAt}, so its end may be missing.`);
    }
    if (id(seen.supersededBy)) lines.push(`  the whole recording is take ${id(seen.supersededBy)}: answer that one.`);
    if (id(seen.supersedes)) lines.push(`  this is the whole recording; take ${id(seen.supersedes)} held only its start.`);
    if (id(seen.beside)) lines.push(`  take ${id(seen.beside)} is what the phone sent of the same recording: some of the words may be in both.`);
    return lines.length ? [...lines, ""] : [];
  } catch {
    return [];
  }
}

// Q1 (Episode 587, answered by Mia in lanes/phone-retry/PROGRESS.md, 2026-12-11): a take that held only
// the start of a recording whose whole take is validated is not repeated. It is listed in one line in
// the wake that carries it, heard with that wake, and its records are committed once. Alone, it wakes
// nobody: it rides with the next wake. A start whose whole has not arrived wakes Mia as any take does.
export function wholeTakeOf(episode, take, validated) {
  if (take.source !== "worktree") return "";
  try {
    const seen = JSON.parse(readFileSync(join(episode.root, "captures", take.takeId, "recovery.json"), "utf8"));
    const whole = String(seen.supersededBy ?? "");
    return /^\d{12}$/.test(whole) && whole !== take.takeId && validated.has(whole) ? whole : "";
  } catch {
    return "";
  }
}

// What is ready, split into the takes to answer and the starts whose whole take is validated.
export function foldStarts(episode, ready, validatedTakes) {
  const validated = new Set(validatedTakes.map((take) => take.takeId));
  const answer = [];
  const folded = [];
  for (const take of ready) {
    const whole = wholeTakeOf(episode, take, validated);
    if (whole) folded.push({ take, whole });
    else answer.push(take);
  }
  return { answer, folded };
}

function purposeLines(episode, take) {
  if (take.source !== "worktree") return [];
  try {
    const { purpose } = JSON.parse(readFileSync(join(episode.root, "captures", take.takeId, "purpose.json"), "utf8"));
    if (purpose !== "labelling") return [];
    return ["  purpose: labelling. A spoken note for a labelled example on the trading chart. It belongs to that example: commit it, and do not answer it on the phone page.", ""];
  } catch {
    return [];
  }
}

// What the person's stateloom canvas shows while he speaks (smcraft Spec 83): the drawing,
// the element in hand, where a tour stands, and the marks on that drawing waiting for an
// agent. Read from the hub's `GET /stage/<name>` and the drawing's `.marks.json` beside it.
// Only when STATELOOM_BRIDGE_URL is set; a hub that does not answer in two seconds is a
// wake without the canvas, never a wake held back.
// `skip` names marks the wake already carries in full, so they are not listed twice.
// The host has one default stage. In a further conversation it would show another person's canvas (the first
// live trial, Episode 587, was shown a mark of Episode 567), so that wake carries none.
export async function canvasContext(env = process.env, { skip = [], episode = null, marksOnly = false } = {}) {
  if (episode && readConversation(episode)) return [];
  const bridge = env.STATELOOM_BRIDGE_URL || env.SMCRAFT_BRIDGE_URL;
  if (!bridge) return [];
  const stage = env.STATELOOM_STAGE || "default";
  let state;
  try {
    const token = env.STATELOOM_BRIDGE_TOKEN || env.SMCRAFT_BRIDGE_TOKEN;
    const response = await fetch(`${bridge.replace(/\/$/, "")}/stage/${encodeURIComponent(stage)}`, {
      headers: token ? { authorization: `Bearer ${token}` } : {},
      signal: AbortSignal.timeout(2000),
    });
    if (!response.ok) return [];
    state = await response.json();
  } catch {
    return [];
  }
  const ctx = state?.context;
  if (!ctx?.doc) return [];
  const where = [`${basename(ctx.doc)}${ctx.kind ? ` (${ctx.kind})` : ""}`];
  if (ctx.focus) where.push(`${ctx.focus} in hand`);
  if (ctx.tour) where.push(`tour '${ctx.tour.title ?? ""}' at step ${ctx.tour.index + 1} of ${ctx.tour.count}`);
  const lines = [`On ${possessive(personName())} canvas (stage '${stage}', reported ${ctx.at ?? "?"}): ${where.join(", ")}.`];
  try {
    const sidecar = ctx.doc.replace(/\.json$/i, ".marks.json");
    const raw = existsSync(sidecar) ? JSON.parse(readFileSync(sidecar, "utf8"))?.marks : [];
    const waiting = (Array.isArray(raw) ? raw : []).map(readMark).filter((m) => m && waitingOnAgent(m) && !skip.includes(m.id));
    for (const m of waiting.slice(0, 6)) {
      lines.push(`  mark ${m.id} · ${m.author.name} on ${m.elements.join(", ") || "an area"}: "${clip(m.text, 300)}"`);
    }
    if (waiting.length) {
      lines.push(
        "  They may be speaking about these. Answer one with one act (its thread, their phone in your voice, their canvas lit):",
        `  node "${SCRIPT}" reply --mark <id> --doc "${ctx.doc}"${episode ? ` --episode "${episode}"` : ""} <<'MIA' … MIA`,
      );
    }
  } catch { /* an unreadable sidecar is context lost, not a failure to wake */ }
  // A mark's one act lights what was marked; a step put on the stage beside it would stay there.
  if (!marksOnly) lines.push("  To point at what you mean in your return: show_step (stateloom MCP) or smcx stage show --say \"…\" --spotlight kind:name.");
  lines.push("");
  return lines;
}

// What the person's canvas showed when he recorded a take there (phone-capture keeps it as
// captures/<take>/canvas.json): the drawing, the element in hand, the marks open on it.
// More exact than the canvas at wake time, which may have moved on.
function spokenAtLines(episode, take) {
  if (take.source !== "worktree") return [];
  try {
    const seen = JSON.parse(readFileSync(join(episode.root, "captures", take.takeId, "canvas.json"), "utf8"));
    if (!seen?.doc) return [];
    const parts = [`${basename(seen.doc)}${seen.kind ? ` (${seen.kind})` : ""}`];
    if (seen.focus) parts.push(`${seen.focus} in hand`);
    if (seen.step && typeof seen.step === "object") {
      const place = Number.isInteger(seen.step.index) && Number.isInteger(seen.step.count) ? ` ${seen.step.index + 1} of ${seen.step.count}` : "";
      const said = typeof seen.step.say === "string" && seen.step.say ? `, which said "${seen.step.say.replace(/\s+/g, " ").slice(0, 160)}"` : "";
      parts.push(`while the step${place}${seen.step.title ? ` '${seen.step.title}'` : ""}${seen.step.by ? ` by ${seen.step.by}` : ""} was on screen${said}`);
    }
    if (Array.isArray(seen.spotlight) && seen.spotlight.length) parts.push(`the step lit ${seen.spotlight.join(", ")}`);
    if (Array.isArray(seen.marks) && seen.marks.length) parts.push(`marks open: ${seen.marks.join(", ")}`);
    return [`  spoken at their stateloom canvas, looking at ${parts.join(", ")} (${seen.doc})`, ""];
  } catch {
    return [];
  }
}

// The companion's next-act decision model, run on each take of a wake (Episode 587, chapter 8, S1).
// It runs through the released runner (smcx decide, @miadi/stateloom-cli 0.1.9 or later), which writes
// one line to the ledger the document names. It never blocks a wake: without smcx it prints nothing,
// and a failed run prints one line saying why. MIADI_MIA_DECIDE=0 turns it off.
const NEXT_ACT_DOC = resolve(SCRIPT, "..", "..", "decisions", "companion-next-act.dmdf.json");
// Each run names its episode and the seat it decides for (--subject, --by), so a person traces a
// reply to its run without knowing the host's ledger (Episode 587, review A4). The situation names
// the sessions running for the episode, so session_holds_it can answer yes (review A5).
export async function nextActLines(episode, take, canvas = [], env = process.env, { origin, panes } = {}) {
  if (env.MIADI_MIA_DECIDE === "0" || !existsSync(NEXT_ACT_DOC)) return [];
  const spoken = str(take?.english?.text).trim();
  if (!spoken) return [];
  const text = withMessage(spoken, takeMessage(episode.root, take.takeId));
  if (!commandOnPath("smcx", env)) return [];
  let label = "";
  try { label = episodeLabel(episode); } catch { label = str(episode?.root); }
  const seat = origin ?? currentOrigin(env);
  const number = episodeNumber(episode);
  const situation = [
    `The take arrived in ${label}.`,
    ...canvas.filter((line) => typeof line === "string" && line.trim()),
    ...sessionsSituation(episode, seat, panes === undefined ? await tidePanesApart(env) : panes),
    "What the person authorized earlier in the conversation is known to the seat, not to the listener.",
  ].join("\n");
  let dir = "";
  try {
    dir = mkdtempSync(join(tmpdir(), "mia-next-act-"));
    writeFileSync(join(dir, "take.txt"), text);
    writeFileSync(join(dir, "situation.txt"), situation);
    const args = ["--doc", NEXT_ACT_DOC, "decide", `take=@${join(dir, "take.txt")}`, `situation=@${join(dir, "situation.txt")}`,
      "--subject", `take ${take.takeId}${number ? ` · episode ${number}` : ""}`, "--by", seatName(seat), "--json"];
    // The released runner reads the engine's key from its environment only. The listener hands it the
    // key from ~/.env (or TYPESAFE_ENV_FILE), read and never sourced or printed, as lane-check's decider does.
    const childEnv = { ...env };
    if (!childEnv.JEV_AI_API_KEY) {
      try {
        const envFile = env.TYPESAFE_ENV_FILE || join(homedir(), ".env");
        const found = readFileSync(envFile, "utf8").split("\n").map((l) => l.match(/^\s*(?:export\s+)?JEV_AI_API_KEY\s*=\s*["']?([^"'\s#]+)/)).find(Boolean);
        if (found) childEnv.JEV_AI_API_KEY = found[1];
      } catch { /* no file: smcx says so */ }
    }
    let out = "";
    try {
      out = await runApart("smcx", args, { timeout: 120_000, env: childEnv });
    } catch (error) {
      if (error?.code === "ENOENT") return [];
      out = str(error?.stdout);
      if (!out.trim()) return [`Next-act decision: not run (${message(error).split("\n")[0].slice(0, 200)}).`, ""];
    }
    const record = JSON.parse(out);
    if (record?.refused || !record?.line) return [`Next-act decision: not run (${str(record?.refused).split("\n")[0].slice(0, 200) || "the runner wrote no line"}).`, ""];
    const line = record.line;
    const outcomes = Object.entries(line?.outcomes ?? {}).map(([name, value]) => `${name}=${value ?? "none"}`).join(", ");
    return [
      `Next-act decision (companion-next-act ${line?.definition?.version ?? "?"}, ${line?.id ?? "no id"}): ${outcomes || "no outcome"}.`,
      "  Weigh it with the take. When you act otherwise, say so backstage and add a ruling beside it in ~/.miadi/decisions/companion-next-act.jsonl: {\"kind\": \"ruling\", \"decision_id\": \"<that id>\", \"outcome\": \"<what you did>\", \"decided_by\": \"<seat>\", \"words\": \"<why>\", \"at\": \"<ISO time>\"}. smcx decide --replay <that id> then names it.",
      "",
    ];
  } catch (error) {
    return [`Next-act decision: not run (${message(error).split("\n")[0].slice(0, 200)}).`, ""];
  } finally {
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
}

// The keep-posted model (decisions/keep-posted.dmdf.json, scripts/keep-posted.mjs), Episode 587, take 261210184957:
// whether the seat posts a short note now, per reading of the take. Started before the next-act run, so its
// engine runs go on while next-act runs. It never blocks a wake: one line when it cannot run, nothing with
// MIADI_KEEP_POSTED=off. It reads the seat's exchange line for what was already said.
export function startKeepPosted(episode, takes, participation, env = process.env) {
  const own = participation?.participation ?? null;
  let exchange = null;
  try { if (own?.participation_id) exchange = join(episode.root, exchangeIn(episode.root, own.participation_id)); } catch { /* no exchange line */ }
  return keepPostedAtWake({ episode, takes, exchange, sessionId: own?.session_id || str(env.CLAUDE_CODE_SESSION_ID), by: seatName(currentOrigin(env)), env });
}

// The episode's number, from the episode or its folder name (…-episode-587-…).
export function episodeNumber(episode) {
  if (Number.isInteger(episode?.number) && episode.number > 0) return episode.number;
  const found = str(episode?.folder || basename(str(episode?.root))).match(/(?:^|-)episode-0*(\d+)(?:-|$)/);
  return found ? Number(found[1]) : null;
}

// Who a decision is made for: the listener, its host, and the seat it wakes (tmux session,
// Claude session id), read from the origin a reply carries too.
export function seatName(origin) {
  return [`mia-listen ${origin?.host || hostname()}`, origin?.session ? `tmux ${origin.session}` : "", origin?.occupantId ? `claude ${origin.occupantId}` : ""]
    .filter(Boolean).join(" · ");
}

// The panes of the running tmux server and the agent in each (`tide agents list --json`, one
// object per pane). An object with the reason when tide cannot answer.
const panesIn = (out) => out.split("\n").filter((line) => line.trim()).flatMap((line) => {
  try { return [JSON.parse(line)]; } catch { return []; }
});
const noPanes = (error) => ({ error: error?.code === "ENOENT" ? "tide is not on PATH" : message(error).split("\n")[0].slice(0, 160) });
export function tidePanes(env = process.env) {
  try {
    return panesIn(execFileSync("tide", ["agents", "list", "--json"], { encoding: "utf8", timeout: 20_000, env, stdio: ["ignore", "pipe", "ignore"] }));
  } catch (error) {
    return noPanes(error);
  }
}

// A command waited for without holding this process. The capture service runs its pass, and starts a companion, in the
// process that answers the phones: tide takes 3 to 20 s to answer on a loaded host, and every page waited with it
// (jgwill/Miadi#1197). Resolves its stdout. The error carries `stderr` and `stdout`, as execFileSync's does.
export function runApart(command, args, { input = "", timeout = 20_000, env = process.env } = {}) {
  return new Promise((done, failed) => {
    const child = execFile(command, args, { encoding: "utf8", timeout, env, maxBuffer: 16 << 20 }, (error, stdout, stderr) => {
      if (!error) return done(stdout);
      if (error.killed && error.signal) error.message = `${command} did not answer in ${Math.round(timeout / 1000)} s`;
      failed(Object.assign(error, { stdout, stderr }));
    });
    child.stdin?.on("error", () => { /* it ended without reading */ });
    child.stdin?.end(input);
  });
}

export async function tidePanesApart(env = process.env) {
  try {
    return panesIn(await runApart("tide", ["agents", "list", "--json"], { env }));
  } catch (error) {
    return noPanes(error);
  }
}

// The sessions running for an episode besides the seat itself: an agent working in the episode
// folder, or a tmux session named for the episode (ep587-…, episode-587-…), as lanes in a worktree are.
export function episodeSessions(episode, panes, own = "") {
  const number = episodeNumber(episode);
  const named = number ? new RegExp(`(?:^|[^a-z0-9])(?:ep|episode-?)0*${number}(?![0-9])`, "i") : null;
  const root = str(episode?.root).replace(/\/+$/, "");
  const found = new Map();
  for (const pane of Array.isArray(panes) ? panes : []) {
    const agent = pane?.agent;
    const session = str(pane?.session);
    if (!agent || agent.state !== "running" || !session || session === own || found.has(session)) continue;
    const cwd = str(agent.cwd);
    const inFolder = Boolean(root) && (cwd === root || cwd.startsWith(`${root}/`));
    if (!inFolder && !(named && (named.test(session) || named.test(str(agent.name))))) continue;
    found.set(session, {
      session, kind: str(agent.kind) || "agent", status: str(agent.status) || "unknown",
      where: inFolder ? "in the episode folder" : `named for episode ${number}, working in ${cwd || "a folder tide does not know"}`,
    });
  }
  return [...found.values()];
}

function sessionsSituation(episode, origin, panes) {
  if (!Array.isArray(panes)) {
    return [`The listener could not list the sessions (${panes?.error || "no answer"}), so which sessions run for this episode is known to the seat, not to the listener.`];
  }
  const found = episodeSessions(episode, panes, origin?.session);
  if (!found.length) return ["No other session runs in this episode's folder or under its number (tide agents list)."];
  return [
    `Sessions running for this episode besides this seat (tide agents list): ${found.length}.`,
    ...found.slice(0, 8).map((s) => `- ${s.session}: ${s.kind}, ${s.status}, ${s.where}`),
  ];
}

// A wake carries the takes, the marks, or both: one turn answers everything that arrived.
// What the listener did with a text the person had left in this seat's input box when the take arrived (seat-box.mjs).
export function boxLines(box) {
  if (!box?.text) return [];
  const send = `node "${SCRIPT}" send`;
  if (box.state === "sent") return [`${Person()} had also typed in this seat's terminal. The listener pressed Enter: the text arrives whole, as their own prompt, in this turn or just before it. Hear it with the take and answer both.`, ""];
  if (box.state === "typing") return [`${Person()} is typing in this seat's terminal now. The text is sent with Enter once it has been still for a minute. Go on with the take, and use the text when it arrives.`, ""];
  return [`A text waits in this seat's input box and was not sent: ${box.why}. It begins: ${clip(box.text.replace(/\s+/g, " "), 160)}`, `  If ${personName()} means it to run, press Enter on it: ${send}${/command/.test(box.why ?? "") ? " --command" : ""}`, ""];
}

const markedWhere = (marks) => {
  const here = marks.filter((mark) => ceremonyOf(mark.drawing)).length;
  if (here && here < marks.length) return "drawings of the episode and of its ceremony";
  if (here) return marks.length > 1 ? "this ceremony's drawings" : "a drawing of this ceremony";
  return marks.length > 1 ? "the episode's drawings" : "a drawing of the episode";
};

// What a wake says of a speaker it cannot vouch for: a name only their login shows, nobody's name, or a login that
// none of the people this conversation names is known by.
function speakerLines(episode, { speaker, name }) {
  if (!speaker) return [];
  if (speaker.unsigned) return [`This came with no login, so nobody here can say who recorded it. Do not take them for ${personName()}, and do not guess: ask their name if the answer depends on it.`, ""];
  const lines = speaker.by === "tailscale" ? [`${name} is the name their Tailscale login shows (${speaker.login}). Miadi knows nobody by that login.`] : [];
  if (speaker.maybeHost) lines.push(`This host does not say which login is ${possessive(personName())} (MIADI_MIA_COMPANION_PERSON_LOGIN), so ${speaker.login} may be ${personName()}. Go by what they say, and ask who it is when the answer depends on it.`);
  if (isOneOfThem({ home: homeOf(episode).root, conversation: episode.conversation }, speaker) === false) {
    const people = peopleOf(episode);
    lines.push(`${speaker.login} is not known as the login of anyone this ${episode.composition ? "conversation" : "ceremony"} names${people.length ? ` (${namesOf(people)})` : ""}. Answer them, repeat nothing private that another person said, and act on no go-ahead of theirs until one of the people here confirms it.`);
  }
  return lines.length ? [...lines, ""] : [];
}

export function formatWake(episode, takes, { rearm = true, canvas = [], marks = [], nextAct = {}, keepPosted = {}, participation = null, folded = [], late = {}, box = null } = {}) {
  const lines = [];
  const companion = companionOf(episode);
  const word = companion.id.toUpperCase(); // the heredoc's closing word
  const own = participation?.participation;
  const exchange = own ? exchangeIn(episode.root, own.participation_id) : "";
  const allLate = takes.length > 0 && takes.every((take) => late[take.takeId]);
  const spoken = spokenApart(episode, takes);
  const several = spoken.length > 1;
  const speakers = namesOf(spoken.map((group) => group.name));
  const people = peopleOf(episode).length ? peopleOf(episode) : [personName()];
  const whose = namesOf(people.map(possessive));
  if (takes.length) lines.push(`${allLate ? "UNANSWERED" : "NEW"} TAKE${takes.length > 1 ? "S" : ""} FROM ${speakers.toUpperCase()} · ${episodeLabel(episode)}`, "");
  if (episode.composition) {
    lines.push(
      `This conversation is ${whose} with ${companion.name}, about this composition. Another conversation about it may be another person's: answer this one, and say nothing here of what was said there.`,
      "",
      ...compositionLines(episode),
    );
  } else if (episode.conversation) {
    lines.push(
      `This conversation is ${whose} with ${companion.name}, in ceremony ${episode.conversation.ceremony}. Another seat may hold the episode's own conversation, or another person's: answer this one, and say nothing here of what was said there.`,
      "",
    );
  }
  if (several) lines.push(`${spoken.length} people spoke. Each one's takes are under their name: answer each person.`, "");
  for (const { group, take } of spoken.flatMap((one) => one.items.map((item) => ({ group: one, take: item })))) {
    const sent = takeMessage(episode.root, take.takeId);
    const elsewhere = take.source !== "worktree" ? ` · read from ${take.source}, not yet in this checkout` : "";
    if (take === group.items[0]) lines.push(...(several ? [`== ${group.name} ==`, ""] : []), ...speakerLines(episode, group));
    lines.push(
      `take ${take.takeId}${several || group.speaker ? ` · from ${group.name}` : ""} · ${take.written ? "written" : "transcribed"} ${take.capturedAt || "unknown"}${elsewhere}`,
      ...take.outputs.map((output) => `  ${output.language || "?"}: ${output.relativePath} sha256=${output.sha256}`),
      ...(take.written ? ["  words alone, no recording: the person typed them on the phone page"] : [
        ...(sent?.file ? [`  a sound file the person sent as if they had just said it: ${sent.file}. It was not recorded on the page, and another person may be heard in it`] : []),
        `  audio (${companion.hearsSound ? `the words are below; measure the sound when it is music, on this host only` : "custody only, never read"}): ${sent?.file ? `captures/${take.takeId}/` : ""}${take.sourceFilename || "unknown"}`,
      ]),
      "",
      ...(late[take.takeId] ? [
        `  heard before, on ${utcMinute(late[take.takeId])}, and no reply to it reached the phone page: the turn that heard it stopped before answering. It may have done part of the work, so look before doing it again. Answer it now, and say it comes late.`,
        `  If your answer went out without its id, do not answer twice: node "${SCRIPT}" heard ${take.takeId} --episode "${episode.root}"`,
        "",
      ] : []),
      ...purposeLines(episode, take),
      ...recoveryLines(episode, take),
      ...spokenAtLines(episode, take),
      take.written ? "Typed by the person, exact contents:" : "English translation, exact validated contents:",
      take.english.text.trim(),
      "",
      ...messageLines(sent, { hearsSound: companion.hearsSound }),
      commitLine(episode, take, exchange, folded.filter((start) => start.whole === take.takeId).map((start) => start.take.takeId)),
      "",
      ...(nextAct[take.takeId] ?? []),
      ...(keepPosted[take.takeId] ?? []),
    );
  }
  lines.push(...boxLines(box));
  if (companion.hearsSound) lines.push(...beatLines(episode.root));
  for (const { take, whole } of folded) {
    lines.push(`take ${take.takeId}: the start of take ${whole}, not repeated.`);
    // Its whole take was heard before: its records are committed here, once.
    if (!takes.some((carried) => carried.takeId === whole)) {
      const own = commitLine(episode, take);
      if (own.startsWith("Committed: no.")) lines.push(own);
    }
  }
  if (folded.length) lines.push("");
  if (marks.length) lines.push(`NEW MARK${marks.length > 1 ? "S" : ""} FROM ${personName().toUpperCase()} · ${episodeLabel(episode)}`, "");
  for (const mark of marks) lines.push(...markLines(mark), "");

  const what = takes.length && marks.length ? "take or a mark" : takes.length ? "take" : "mark";
  const heard = takes.length && marks.length
    ? "the take text, each mark's text and thread,"
    : takes.length ? "the take text" : `the mark's text and thread${marks.length > 1 ? " for each mark" : ""}`;
  const then = rearm ? ", then re-arm." : ".";
  const doing = takes.every((take) => take.written) ? "writing" : takes.some((take) => take.written) ? "speaking and writing" : "speaking";
  lines.push(
    ...(episode.composition ? [] : episode.conversation ? wakeContext(episode.home, episode.conversation.ceremony, { only: true }) : wakeContext(episode.root, own?.ceremony_id ?? "")),
    ...ceremonyLines(participation, episode, what),
    ...drawingLines(episode),
    ...canvas,
    ...(takes.length ? [`${several ? "These are" : "This is"} ${speakers} ${doing} ${episode.composition ? "about their composition" : "in the episode"}. Answer what ${several ? "each of them says" : "they say"}; do not read it as a task list.`] : []),
    ...(marks.length ? [`This is ${personName()} marking ${markedWhere(marks)}. Answer what they marked, in its thread; do not read it as a task list.`] : []),
    `Turn budget (${companion.skill} skill): this wake carries what an ordinary ${takes.length ? "take" : "mark"} needs.`,
    `1. Hear from the wake. Read a file only if the ${what} names something the wake does not carry; at most two reads.`,
    `2. Draft backstage. Send only ${heard} and the exact draft to the developmental-editor agent, once.`,
    "3. Revise against each recommendation, short enough to say aloud.",
  );
  if (several) {
    lines.push(
      "Write one return for each person. Everyone here reads and hears every return on their own phone: open each with the name of who it answers, and carry nothing one of them said in private into the other's.",
      "4. Jev check: pipe each revised return to jev-check with that person's takes, with one --fact per thing this turn did. Revise or keep each flag, saying why, backstage. A flag, or a check that cannot run, never blocks delivery.",
      ...spoken.flatMap(({ name, items }) => [`  ${name}: node "${JEV_CHECK}" check --episode "${episode.root}" ${items.map((take) => `--take ${take.takeId}`).join(" ")} --draft - --fact "<what this turn did>" <<'${word}' … ${word}`]),
      `5. In that same message: one Bash call that ${onTheStage(marks) ? "clears the stage, " : ""}delivers every return (below)${marks.length ? ", answers each mark with its one act (below)" : ""}, then runs the commits above if any is shown${then}`,
      `Deliver each return under that person's own take, which their phone waits for. ${companion.name}'s voice says them one after the other:`,
      ...spoken.flatMap(({ name, items }) => [`  node "${SCRIPT}" reply ${lastAndOthers(items).last} --episode "${episode.root}"${lastAndOthers(items).others} <<'${word}'`, `  <the final return to ${name}, exactly as given>`, `  ${word}`]),
    );
  } else if (takes.length) {
    lines.push(
      "4. Jev check: pipe the revised return to jev-check (below), with one --fact per thing this turn did. Revise or keep each flag, saying why, backstage. A flag, or a check that cannot run, never blocks delivery.",
      `  node "${JEV_CHECK}" check --episode "${episode.root}" ${takes.map((take) => `--take ${take.takeId}`).join(" ")} --draft - --fact "<what this turn did>" <<'${word}'`,
      "  <the revised return>",
      `  ${word}`,
      marks.length
        ? `5. In that same message: one Bash call that ${onTheStage(marks) ? "clears the stage, " : ""}delivers the return (below), answers each mark with its one act (below), and runs the commit above if one is shown${then}`
        : `5. In that same message: one Bash call that delivers the return (below), then runs the commit above if one is shown${then}`,
      `Deliver the return to ${spoken[0].speaker?.unsigned ? "the" : possessive(speakers)} phone page, which waits for it and can voice it as ${companion.name}:`,
      `  node "${SCRIPT}" reply ${lastAndOthers(takes).last} --episode "${episode.root}"${lastAndOthers(takes).others} <<'${word}'`,
      "  <the final return, exactly as given>",
      `  ${word}`,
    );
  } else {
    lines.push(
      "4. Jev check: jev-check reads takes, and this wake carries marks only, so there is no check to run. Note that backstage.",
      `5. In that same message: one Bash call that ${onTheStage(marks) ? "clears the stage and " : ""}answers each mark with its one act (below)${then}`,
    );
  }
  if (marks.length) lines.push(...markAnswerLines(episode, marks, { walk: !takes.length }));
  // The canvas is the host's person's: where only somebody else spoke, nobody said they are at it.
  if (takes.length && ((canvas.length && spoken.some((group) => group.name === personName())) || marks.length || takes.some((take) => spokenAtLines(episode, take).length))) {
    lines.push(
      "They are at a diagram: you may answer as a walk through it. Write the return as steps, one sentence or two each, with what to light:",
      `  [{"say": "…", "doc": "diagrams/<name>.smdf.json", "spotlight": ["state:…"]}, {"say": "…", "focus": "message:9"}]`,
      `  and add --steps <that file> to the reply above (stdin may then be empty). Each step's words are voiced on their own and play on their canvas while that step is lit; the phone page plays them as one reply.`,
    );
  }
  if (rearm) {
    lines.push(
      `After your ${takes.length ? "return" : "answer"}, re-arm in the background: node "${SCRIPT}" await --episode "${episode.root}"`,
      "  With a Bash tool: run_in_background: true. In code mode (a REPL script): await $`…`.timeout(3000), which moves it to the background; its wake is in the output file the task notification names. Never start a second one while one runs.",
    );
  }
  return lines.join("\n");
}

// Where this seat's turns go and where the exchange is kept (spec D6, jgwill/miadi-orchestration-kit#54). Silent
// when nobody resolved it (the capture service's wake on a host where the seat never remembered it).
function ceremonyLines(participation, episode, what) {
  if (!participation) return [];
  if (participation.participation?.by === "conversation") return [`Ceremony: none (${participation.participation.why}). The exchange of this conversation is kept in ${exchangeIn(episode.root, participation.participation.participation_id)}, in its own folder.`, ""];
  if (!participation.participation) return [`Ceremony: none for this seat (${participation.none}). No exchange line is kept for this ${what}.`, ""];
  return [
    `Ceremony: this seat takes part in ${participationLine(participation, episode)}.`,
    "Turns and diary entries from this seat go to that ceremony. Episode 339's circle stays the room for the relationship itself.",
    "",
  ];
}

// ---------- a wake without a listener (jgwill/miadi-orchestration-kit#193, jgwill/Miadi#1207) ----------
//
// A seat brought back after a reboot runs no listener: the restore relaunches a companion that was only
// listening without waking it, so that it costs nothing until the person speaks. The capture service then
// asks for the wake here when a take lands in the episode: the text `await` would print, written to a file
// the service hands to the seat. The takes it carries are marked heard the moment it is written, and the
// wake stays the one for them until the service records that it was handed, so a take gets one wake and one
// reply however often the service retries.

export function wakePath(episode) {
  return join(stateDir(), `${placeKey(episode.folder)}.wake.json`);
}

export function readWake(episode) {
  try {
    const wake = JSON.parse(readFileSync(wakePath(episode), "utf8"));
    return wake && typeof wake === "object" ? wake : null;
  } catch {
    return null;
  }
}

export function writeWake(episode, wake) {
  mkdirSync(stateDir(), { recursive: true });
  const path = wakePath(episode);
  const tmp = `${path}.${process.pid}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(wake, null, 2)}\n`, { mode: 0o600 });
  renameSync(tmp, path);
  return wake;
}

// Marks the takes named heard by this seat. Returns how many were found.
function markTakesHeard(episode, takeIds, scan = scanAll(episode, { fetch: false })) {
  const keys = scan.takes.filter((take) => takeIds.includes(take.takeId)).map((take) => take.key);
  if (!keys.length) return 0;
  const { state } = ensureState(episode, scan.takes);
  state.delivered = [...new Set([...state.delivered, ...keys])];
  if (state.giving) state.giving.keys = state.giving.keys.filter((key) => !keys.includes(key)); // answered: it does not come back
  saveState(episode, state);
  return keys.length;
}

// ---------- heard and never answered ----------
//
// A seat can stop between hearing a take and answering it. On 2026-12-16 a seat met its usage limit in the
// middle of its turn: the take was counted heard, so nothing brought it back, and it stayed unanswered for five
// days (jgwill/miadi-orchestration-kit#181). So a take is owed a reply from the moment a wake gives it. A reply
// to it, or `heard`, settles that. What is still owed once the seat has waited at its prompt for a while becomes
// unheard again (returnOwed, asked by the capture service): the listener gives it once more, or the service's own
// wake where none runs. Each return waits twice as long as the one before, up to four hours, because a seat still
// at its limit hears the take and cannot answer it. One return answers every take of its wake, so a wake's takes
// are owed together. A spoken label for an example asks for no answer, and is never owed.

export const RETURN_WITHIN_MS = 4 * 3600 * 1000;
export const RETURNS_MAX = 40;

export function owedOf(state) {
  return Array.isArray(state?.owed) ? state.owed.filter((one) => Array.isArray(one?.takes) && Array.isArray(one?.keys)) : [];
}

// The takes a wake gives, owed from now. A take given again keeps when it was first heard and how often it came back.
function owe(state, takes, keys, at) {
  if (!takes.length) return owedOf(state);
  const again = owedOf(state).filter((one) => one.takes.some((take) => takes.includes(take)));
  return [
    ...owedOf(state).filter((one) => !again.includes(one)),
    { takes, keys, at, first: again.map((one) => one.first ?? one.at).sort()[0] ?? at, returns: Math.max(0, ...again.map((one) => one.returns ?? 0)) },
  ];
}

// One return answers every take of one person, so those are owed together, and another person's apart: a reply to
// one of them never settles what the other said. A start folded into its whole take goes with the first.
function owePeople(episode, state, takes, keys, at) {
  const asking = spokenApart(episode, takes).filter((group) => group.items.some((take) => !purposeLines(episode, take).length));
  const ids = new Set(takes.map((take) => take.takeId));
  const of = (key) => key.split(":")[0];
  return asking.reduce((owed, group, index) => {
    const own = [...new Set(group.items.map((take) => take.takeId))];
    return owe({ ...state, owed }, own, keys.filter((key) => own.includes(of(key)) || (index === 0 && !ids.has(of(key)))), at);
  }, owedOf(state));
}

function settleOwed(episode, takeIds) {
  const state = loadState(episode);
  const owed = owedOf(state);
  const left = owed.filter((one) => !one.takes.some((take) => takeIds.includes(take)));
  if (left.length !== owed.length) saveState(episode, { ...state, owed: left });
}

// The takes given back and not heard again yet, each with when it was first heard.
function lateOf(state) {
  return Object.fromEntries(owedOf(state).filter((one) => one.back).flatMap((one) => one.takes.map((take) => [take, one.first ?? one.at])));
}

const utcMinute = (iso) => `${String(iso).slice(0, 16).replace("T", " ")} UTC`;

// Makes unheard again what the seat heard and never answered. `quietSince`: since when the seat waits at its
// prompt (0 while it works). `answered(take)`: a reply to it is on the phone page. `held()`: the usage limit holds, asked
// only when something is due. Returns the takes given back.
export function returnOwed(episode, { quietSince = 0, now = Date.now(), answered = () => false, held = () => false } = {}) {
  const state = loadState(episode);
  const owed = owedOf(state);
  if (!owed.length) return [];
  const open = owed.filter((one) => !one.takes.some((take) => answered(take)));
  const due = open.filter((one) => {
    const returns = one.returns ?? 0;
    const wait = Math.min(ANSWERING_STALE_MS * 2 ** returns, RETURN_WITHIN_MS);
    return !one.back && returns < RETURNS_MAX && quietSince > 0 && now - Math.max(quietSince, Date.parse(one.at) || 0) >= wait;
  });
  const back = due.length && !held() ? due : [];
  if (!back.length && open.length === owed.length) return [];
  const left = open.map((one) => (back.includes(one) ? { ...one, returns: (one.returns ?? 0) + 1, back: new Date(now).toISOString() } : one));
  const keys = new Set(back.flatMap((one) => one.keys));
  saveState(episode, { ...state, delivered: state.delivered.filter((key) => !keys.has(key)), owed: left });
  return back.flatMap((one) => one.takes);
}

// What a wake carries becomes heard when tide has typed it into the seat, or when the seat answered it, never
// when it is written: a wake tide holds (the seat at its usage limit, no live binding for its pane) leaves its
// takes unheard, so a listener re-armed meanwhile hears them (Episode 587, take 261207130423). `beat`: typed and
// not answered yet, so the page says Mia answers it. A wake written before 0.6.23 carries no keys: its takes
// were heard when it was composed. Returns the time they were marked.
export function markWakeHeard(episode, wake, { beat = false, at = new Date() } = {}) {
  const takes = Array.isArray(wake?.takes) ? wake.takes : [];
  const marks = Array.isArray(wake?.marks) ? wake.marks : [];
  if (Array.isArray(wake?.keys) || Array.isArray(wake?.markKeys)) {
    const scan = scanAll(episode, { fetch: false });
    const { state } = ensureState(episode, scan.takes);
    state.delivered = [...new Set([...state.delivered, ...(wake.keys ?? [])])];
    state.marksHeard = [...new Set([...heardMarks(state), ...(wake.markKeys ?? [])])];
    saveState(episode, state);
  } else if (takes.length) {
    markTakesHeard(episode, takes);
  }
  if (beat) {
    const state = loadState(episode);
    const scan = scanAll(episode, { fetch: false });
    const carried = scan.takes.filter((take) => takes.includes(take.takeId));
    if (state && carried.length) saveState(episode, { ...state, owed: owePeople(episode, state, carried, wake.keys ?? carried.map((take) => take.key), at.toISOString()) });
    writeBeat(episode, { state: "answering", takes, ...(marks.length ? { marks } : {}), since: at.toISOString() });
  }
  return at.toISOString();
}

export function cancelWakeJob(job, { tide = "tide" } = {}) {
  execFileSync(tide, ["schedule", "cancel", job], { encoding: "utf8", timeout: 20_000, stdio: ["ignore", "pipe", "pipe"] });
}

// A listener that wakes on what the capture service's wake still carries takes it over: that wake is closed and
// its tide job cancelled, so the take gets one reply. Null when no open wake carries them; `error` when tide
// would not cancel the job (it typed it already).
export function withdrawWake(episode, { takes = [], marks = [] } = {}, { why = "listener", cancel = cancelWakeJob, at = new Date() } = {}) {
  const wake = readWake(episode);
  if (!["pending", "handed"].includes(wake?.state)) return null;
  const carried = [...(wake.takes ?? []), ...(wake.marks ?? [])];
  if (!carried.some((id) => takes.includes(id) || marks.includes(id))) return null;
  if (wake.state === "handed" && wake.job) {
    try {
      cancel(wake.job);
    } catch (error) {
      return { job: wake.job, error: String(error?.stderr || error?.message || error).trim().split("\n").pop() };
    }
  }
  writeWake(episode, { ...wake, state: `closed:${why}`, closedAt: at.toISOString() });
  return { job: wake.job ?? "", closed: `closed:${why}` };
}

// The wake for what this episode holds unheard, or why there is none. A wake already written and not yet
// handed is given again, never a second one. `settleMs`: a take still being written on this host must show
// the same signature on two scans, as `await` requires.
// `seatIdle`: the caller saw the seat waiting at its prompt, so an answering beat is a turn that ended
// without re-arming, and nobody listens.
export async function composeWake(episode, { settleMs = STABILITY_POLL_MS, wait = sleep, at = () => new Date(), seatIdle = false } = {}) {
  const away = answeredBy(accountPlace(episode));
  if (away) return { reason: `answered from the ${away.account} account` };
  const written = readWake(episode);
  // Closed because the seat answered it in its own turn (phone-capture settles it): what it carried is heard.
  if (written?.state === "closed:answered" && !written.heardAt) writeWake(episode, { ...written, heardAt: markWakeHeard(episode, written, { at: at() }) });
  const live = listenerOf(episode);
  // The listener hears what a wake not yet handed carries, since its takes are still unheard.
  if (live?.state === "listening" && live.written === true) {
    if (written?.state === "pending") writeWake(episode, { ...written, state: "closed:listener", closedAt: at().toISOString() });
    return { reason: "a listener runs on this episode" };
  }
  // A listener from before messages could be written: it hears everything else, and this wake carries those alone.
  const beside = live?.state === "listening";
  if (beside && written?.state === "pending" && !written.beside) writeWake(episode, { ...written, state: "closed:listener", closedAt: at().toISOString() });
  const hearable = (takes) => (beside ? takes.filter((take) => take.written) : takes);
  // Written and not handed yet (tide refused it): given again, never a second one.
  if (written?.state === "pending" && (!beside || written.beside)) return { wake: written, again: true };
  if (live?.state === "answering" && !seatIdle) return { reason: "the seat is answering a take" };

  let scan = scanAll(episode, { fetch: false });
  let { state } = ensureState(episode, scan.takes);
  let ready = hearable(unheard(state, scan.takes));
  if (beside && !ready.length) return { reason: "a listener runs on this episode" };
  if (ready.some((take) => take.source === "worktree")) {
    const first = new Map(ready.map((take) => [take.key, take.signature]));
    await wait(settleMs);
    scan = scanAll(episode, { fetch: false });
    ({ state } = ensureState(episode, scan.takes));
    ready = hearable(unheard(state, scan.takes)).filter((take) => take.source !== "worktree" || first.get(take.key) === take.signature);
  }
  let marks = [];
  try {
    if (!beside) marks = unheardMarks(state, scanMarks(episode));
  } catch { /* marks never stop a wake */ }
  const { answer, folded } = foldStarts(episode, ready, scan.takes);
  if (!answer.length && !marks.length) {
    return { reason: folded.length ? `only the start of a take already validated (${folded.map((start) => start.take.takeId).join(", ")}): it rides with the next wake` : "nothing unheard" };
  }

  // Nothing is marked heard here (markWakeHeard): the keys say what tide's typing makes heard. A start it
  // folds is among the keys, so it is heard with the wake.
  const takes = [...new Set(answer.map((take) => take.takeId))];
  const late = lateOf(state);
  const lateTakes = takes.filter((take) => late[take]);
  const canvas = await canvasContext(process.env, { skip: marks.map((mark) => mark.id), episode: episode.root, marksOnly: !answer.length });
  const remembered = cachedParticipation(episode);
  const keeping = startKeepPosted(episode, answer, remembered ? { participation: remembered } : null);
  const nextAct = {};
  for (const take of answer) nextAct[take.takeId] = await nextActLines(episode, take, canvas);
  const keepPosted = await keeping;
  const before = talking;
  talking = personOf(episode); // the capture service writes wakes for several conversations, one at a time
  const text = [
    lateTakes.length && lateTakes.length === takes.length
      ? "(Heard before and never answered: the capture service gives it back.)"
      : beside ? "(The listener of this seat was started before messages could be written without a recording, so the capture service hands you this one. It goes on hearing recordings: start no second one.)"
      : "(No listener ran here when this arrived: the capture service hands you the wake the listener would have given.)",
    "",
    formatWake(episode, answer, { rearm: !beside, marks, canvas, nextAct, keepPosted, folded, late, participation: remembered ? { participation: remembered, from: "cache" } : null }),
  ].join("\n");
  talking = before;
  const dir = join(stateDir(), "wakes");
  mkdirSync(dir, { recursive: true });
  const stamp = at().toISOString().replace(/[-:]/g, "").replace(/\..*$/, "");
  const file = join(dir, `${placeKey(episode.folder)}-${stamp}.txt`);
  writeFileSync(file, `${text}\n`, { mode: 0o600 });
  return { wake: writeWake(episode, {
    version: 1, state: "pending", file, takes, keys: ready.map((take) => take.key),
    marks: marks.map((mark) => mark.id), markKeys: marks.map((mark) => mark.key), composedAt: at().toISOString(),
    ...(lateTakes.length ? { late: lateTakes } : {}), ...(beside ? { beside: true } : {}),
    ...(answer.some((take) => take.written) ? { written: answer.filter((take) => take.written).map((take) => take.takeId) } : {}),
  }) };
}

function presenceLine(beat) {
  if (!beat) return "no";
  if (beat.state === "answering") {
    const marks = Array.isArray(beat.marks) ? beat.marks.map((id) => `mark ${id}`) : [];
    return `answering ${[...(beat.takes ?? []), ...marks].join(", ")}`;
  }
  if (beat.state === "answered") return "answered, re-arm pending";
  return "yes";
}

function markStatusLines(state, marks) {
  const waiting = marks.marks.filter(waitingOnAgent);
  const fresh = new Set(unheardMarks(state, marks).map((mark) => mark.key));
  return [
    `marks waiting on an agent: ${waiting.length ? `${waiting.length}, ${fresh.size} unheard` : "none"}`,
    ...waiting.map((mark) => `  ${mark.id} · ${mark.drawing} · ${mark.author.name} on ${markAnchor(mark)}: "${clip(mark.text, 160)}" (${fresh.has(mark.key) ? "unheard" : "heard"})`),
    ...marks.problems.map((problem) => `warning: ${problem}`),
  ];
}

// The capture service's wake not typed yet: what it carries is still unheard, and this says why.
function wakeStatusLines(wake) {
  if (!["pending", "handed"].includes(wake?.state)) return [];
  const carried = [...(wake.takes ?? []), ...(wake.marks ?? []).map((id) => `mark ${id}`)].join(", ");
  const where = wake.state === "handed"
    ? `handed to tide, job ${wake.job}${wake.jobStatus ? ` ${wake.jobStatus}` : ""}${wake.jobReason ? ` (${wake.jobReason})` : ""}`
    : `written, not handed${wake.heldReason ? `: ${wake.heldReason}` : ""}`;
  return [`capture service wake: ${where} · ${carried}`];
}

function owedStatusLine(state) {
  const owed = owedOf(state);
  if (!owed.length) return [];
  return [`heard, no reply yet: ${owed.map((one) => `${one.takes.join(", ")} (heard ${utcMinute(one.first ?? one.at)}${one.returns ? `, given back ${one.returns} time${one.returns === 1 ? "" : "s"}` : ""})`).join("; ")}`];
}

function ceremonyStatusLine(episode, seat) {
  if (seat?.participation) {
    const lines = readExchange(join(episode.root, exchangeIn(episode.root, seat.participation.participation_id))).length;
    return `${participationLine(seat, episode)} (${lines} line${lines === 1 ? "" : "s"})`;
  }
  const remembered = cachedParticipation(episode);
  const why = seat?.none ?? "not resolved";
  return remembered
    ? `ceremony: this process holds none (${why}); the episode's companion seat on this host, session ${remembered.session_id}: ${participationLine({ participation: remembered }, episode)}`
    : participationLine(seat ?? { none: why }, episode);
}

function accountStatusLine(episode) {
  const at = accountPlace(episode);
  const away = answeredBy(at);
  if (away) return `account: answered from ${away.account}, not from ${myAccount()}${away.since ? `, since ${utcMinute(away.since)}` : ""}. A listener started here stops at once`;
  const move = readMove(at);
  return `account: ${myAccount()}${move ? `, moved from ${move.from} at ${utcMinute(move.at)}` : ""}`;
}

// A recording that is here and whose words are not: somebody spoke a moment ago, and an event waits for them. One that
// stays without words (a transcription that failed) holds events back for these minutes only.
const SPOKEN_LATELY_MS = 10 * 60 * 1000;
function spokenLately(episode, scan) {
  return scan.blockers.some(({ takeId }) => {
    try { return Date.now() - statSync(join(episode.root, "captures", takeId)).mtimeMs < SPOKEN_LATELY_MS; } catch { return false; }
  });
}

// console.log says nothing when its output is closed or full. A wake that reaches nobody must be known.
const writeOut = (text) => new Promise((done, failed) => {
  process.stdout.once("error", failed);
  process.stdout.write(`${text}\n`, (error) => (error ? failed(error) : done()));
});

// What this seat asked to be told of besides people (companion-events.mjs). Nothing when it asked for nothing.
function eventStatusLines(episode) {
  try {
    const lines = subscriptionLines(episode);
    const { events, problems } = waitingEvents(episode);
    const told = lastTold(episode);
    if (!lines.length && !events.length && !problems.length && !told) return [];
    problems.push(...heldBack(episode, events));
    const ended = leaseEnded(episode);
    if (ended) problems.unshift(`no event comes since ${ended}: no listener of this seat started in the 30 days before. Start mia-listen await again to hear what comes from then on`);
    return [`events: ${events.length ? `${events.length} not heard yet` : "none waiting"}${told ? ` · ${told}` : ""}`, ...lines.map((line) => `  hears ${line}`), ...problems.map((problem) => `warning: ${problem}`)];
  } catch (error) {
    return [`warning: events not read: ${message(error)}`];
  }
}

function printStatus(episode, state, scan, created, marks, seat = null) {
  const pending = unheard(state, scan.takes);
  const lastDelivered = state.delivered.at(-1);
  console.log([
    `mia-listen · ${episodeLabel(episode)}`,
    accountStatusLine(episode),
    ceremonyStatusLine(episode, seat),
    `sources: worktree${episode.git ? ` + ${episode.git.upstream}` : " (not a git checkout)"}`,
    `state: ${statePath(episode)}${created ? " (new baseline taken now)" : ""}`,
    `takes validated: ${scan.takes.length} · baseline ${state.baseline.length} · heard by this seat ${state.delivered.length}`,
    `last heard: ${lastDelivered ?? "none"}`,
    `listening now: ${presenceLine(listenerOf(episode))}`,
    `unheard: ${pending.length ? pending.map((take) => {
      const whole = wholeTakeOf(episode, take, new Set(scan.takes.map((valid) => valid.takeId)));
      return `${take.takeId} (${take.source}${whole ? `; the start of take ${whole}, rides with the next wake` : ""})`;
    }).join(", ") : "none"}`,
    ...owedStatusLine(state),
    ...wakeStatusLines(readWake(episode)),
    ...scan.blockers.map((result) => `waiting: ${result.takeId}@${result.source}: ${result.blocker}`),
    ...scan.warnings.map((warning) => `warning: ${warning}`),
    ...markStatusLines(state, marks),
    ...eventStatusLines(episode),
  ].join("\n"));
}

// ---------- commands ----------

function parseArgs(argv) {
  const args = { _: [], interval: 20, timeout: 0, fetch: true, episode: process.cwd() };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--episode") args.episode = argv[++i];
    else if (arg === "--interval") args.interval = Number(argv[++i]);
    else if (arg === "--timeout") args.timeout = Number(argv[++i]);
    else if (arg === "--no-fetch") args.fetch = false;
    else if (arg === "--related") (args.related ??= []).push(argv[++i] ?? "");
    else if (arg === "--steps") args.steps = argv[++i];
    else if (arg === "--also") (args.also ??= []).push(argv[++i] ?? "");
    else if (arg === "--mark") args.mark = argv[++i] ?? "";
    else if (arg === "--doc") args.doc = argv[++i] ?? "";
    else if (arg === "--participation") args.participation = argv[++i] ?? "";
    else if (arg === "--replies") args.replies = argv[++i] ?? "";
    else if (arg === "--reason") args.reason = argv[++i] ?? "";
    else if (arg === "--asked-by") args.askedBy = argv[++i] ?? "";
    else if (arg === "--dry-run") args.dryRun = true;
    else if (arg === "--command") args.command = true;
    else if (arg === "--now") args.now = true;
    else if (arg === "--pin") args.pin = true;
    else if (arg === "--login") args.login = argv[++i] ?? "";
    else if (arg === "--name") args.name = argv[++i] ?? "";
    else if (arg === "--from") args.from = argv[++i] ?? "";
    else if (arg === "--about") (args.about ??= []).push(argv[++i] ?? "");
    else if (arg === "--by") (args.by ??= []).push(argv[++i] ?? "");
    else if (arg === "--ceremony") args.ceremony = argv[++i] ?? "";
    else if (arg === "-h" || arg === "--help") args.help = true;
    else args._.push(arg);
  }
  return args;
}

const USAGE = `usage: mia-listen.mjs <command> [--episode <dir>] [--no-fetch]
  status              what this seat has heard and what is waiting, takes and marks
  await               block until an unheard take validates or a mark on the episode's drawings
                      waits on an agent (smcraft Spec 83), print them as one wake, exit 0
                      [--interval <sec>=20] [--timeout <sec>=0 (none)] → exit 4 on timeout, 6 when the
                      companion it runs under has ended. Events this seat subscribed to wake it too, when no
                      take and no mark waits, in a wake of their own that starts EVENT, no person wrote this
  show <take-id>      print a take as a wake without marking it heard
  heard <take-id>     mark a take heard without printing it; no reply is owed to it any more, and no note
                      is advised about it
  send                press Enter on the text the person left in this seat's own input box, so it arrives whole
                      as their prompt; a command (/ or !) only with [--command] → exit 4 when no text waits,
                      3 when it was not sent. await does it when a take arrives, and the capture service does
                      it once a text has been still for a minute, ten when it is only an address.
                      MIADI_SEAT_BOX=0 turns those two off
  wake                for the capture service, when no listener runs: write the wake that await would
                      print to a file, print {file, takes, marks}; its takes stay unheard until tide
                      types it or a reply answers them; a wake not yet handed is given again, never a
                      second one → exit 4 when nothing is unheard
  reply [<take-id>]   post the return on stdin to the phone page (phone-capture on this host);
                      without a take id it is a message that answers no take
                      [--also <take-id>]... another take the same reply answers, which is then heard too
                      [--related "<label>=<target>"]... a card under the reply for something it
                      names: a file in the episode, miadi-review:<id>, owner/repo#n, or a URL
                      [--steps <steps.json>] a walk through diagrams on the person's stateloom canvas:
                      [{say, doc?, focus?, spotlight?, region?, title?}], each step's words voiced on
                      their own and played while the canvas lights that step; a doc relative to the
                      episode resolves there, and in a conversation diagrams/<file> is its ceremony's
                      drawing first. With steps, stdin may be empty: the words are theirs
                      [--mark <id> [--doc <drawing>]] answer a mark on the drawings of this seat in one
                      act: the reply carries the mark, the same words go into its thread (through
                      smcx, which tells the hub, else written in the sidecar), and without --steps
                      one step lights what was marked
                      [--pin] keep it at the top of the conversation, with its cards, for everybody who may
                      read it, until it is unpinned. For a result somebody will look for, not for every reply
  pin <reply-id>      keep a message already given at the top; a person's own take by its take id
  unpin <reply-id>    take it down: what this companion pinned itself. A person takes down what they pinned,
                      and the person of this host any
  move <account>      have another account of this host answer this conversation, from now on (mia, jgi). Run in
                      the account that answers it now, whose listener then stops by itself. What was heard goes
                      with it: no take is lost and none is answered twice. Refused while a take is being answered:
                      [--now] gives that take to the other account, and a reply this one still posts is refused
  invite --login "<login>" --name "<name>" [--from start|now|<time>]
                      let another person read this conversation on the phone page and record in it, from now on
                      unless said otherwise. The login is the one their phone shows. Only when the person this
                      conversation belongs to wants it: everything said in it from then on is theirs to read
  subscribe pull-requests --about <owner/name> --by <account> [--ceremony <id>]
                      hear, from now on, a pull request that is opened, changed, marked ready or closed by one of
                      these accounts, in this ceremony's work (the conversation's, or the one the seat takes part
                      in). --about takes one pull request too, owner/name#12, or its page. Give --about and --by again
                      for each other one. Other events by their full names, with
                      accounts written provider:name. Name the accounts of the other side: one that sessions of
                      this host share wakes the seat for its own acts
  subscriptions       what this seat hears, and in which ceremony
  unsubscribe <id>    hear it no more
  exchange import     write the exchange lines (spec D3) for what was said before the exchange existed: each
                      reply this participation's session posted (phone-capture's replies/<episode>.jsonl) and
                      each take the seat heard or a reply answered, matched by id, once. Replies other sessions
                      posted are named and left out. [--participation <ceremony-id>/p<n>] (read from Miadi;
                      default: this seat's, else the one remembered for the episode) [--replies <file>] [--dry-run]
  exchange retract <id> --reason "<why>"
                      withdraw one line this seat wrote, when the person asks for it: a record id,
                      <kind>:<item id>, or a take's, reply's or mark's id. The line stays in the file and
                      a retract line names it; the ceremony page, the thread and the circle's memory leave
                      it out. [--asked-by "<name>"] (default: the person this seat talks with) [--dry-run]
reply, heard and await write the seat's exchange lines in ceremonies/<id>/companion/p<n>.jsonl when the seat
takes part in a ceremony of the episode (the companion seat's participation, spec D2); other seats write none.
The episode defaults to the nearest directory above the cwd carrying episode.yaml.
State: $MIADI_MIA_COMPANION_STATE_DIR, else $XDG_STATE_HOME/miadi-mia-companion.`;

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

// Who wrote this reply, read in the same invocation that posts it: the voice layer
// answers a voiced reply to this seat, and a pane id copied from elsewhere would point
// that answer at somebody else's terminal. The Claude session id is the one part a
// reboot does not change: phone-capture follows it on the binding line to the pane the
// restore resumed this seat in.
function currentOrigin(env = process.env) {
  const pane = env.TMUX_PANE;
  const occupantId = env.CLAUDE_CODE_SESSION_ID;
  let session = "";
  if (pane) {
    try {
      session = execFileSync("tmux", ["display-message", "-p", "-t", pane, "#S"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    } catch { /* no tmux server reachable: the pane alone is still a true statement */ }
  }
  return {
    user: userInfo().username,
    host: hostname(),
    cwd: process.cwd(),
    multiplexer: pane ? "tmux" : "none",
    ...(session ? { session } : {}),
    ...(pane ? { pane } : {}),
    ...(occupantId ? { occupantId } : {}),
    observedAt: new Date().toISOString(),
  };
}

async function readStdin() {
  let text = "";
  for await (const chunk of process.stdin) text += chunk;
  return text;
}

// A card under the reply for something it names that the person can open (the person, Episode 120,
// 2026-10-12: "when you relate to something very important they would be joined on the
// actual reply"). A file of a public episode that its room shows opens on the public Miadi domain,
// so it can be shared (jgwill/miadi-orchestration-kit#188, Episode 587, take 261205123011). Any
// other file of the episode opens in the chronicle room over the tailnet. A drawing the episode's
// board draws (diagrams/<name>.smdf|erdf|sqdf.json) opens on that board, full screen, where the
// reply plays and the person answers on it, never as its JSON (jgwill/miadi-orchestration-kit#202).
export function relatedCard(spec, from, env = process.env, { audience = "" } = {}) {
  const episode = homeOf(from);
  const at = spec.indexOf("=");
  if (at <= 0) throw new Error(`--related takes "<label>=<target>": ${spec}`);
  const label = spec.slice(0, at).trim();
  const target = spec.slice(at + 1).trim();
  let match;
  if (/^https?:\/\//.test(target)) return { label, href: target, kind: linkKind(target) };
  if ((match = target.match(/^miadi-media:(?:\/\/)?([0-9a-f]{64})$/))) return { label, href: `https://media.sanctuaireagentique.com/o/${match[1]}`, kind: "piece" };
  if ((match = target.match(/^miadi-review:(?:\/\/)?([0-9a-f-]{36})$/))) {
    return { label, href: `https://miadi-review-service.vercel.app/review/${match[1]}`, kind: "review" };
  }
  if ((match = target.match(/^([\w.-]+\/[\w.-]+)#(\d+)$/))) return { label, href: `https://github.com/${match[1]}/issues/${match[2]}`, kind: "issue" };
  let file = target.replace(/^\.?\//, "");
  // `diagrams/<file>` of a conversation is its ceremony's drawing first, then the episode's.
  if (from !== episode && file.startsWith("diagrams/") && !file.split("/").includes("..")) file = relative(episode.root, drawingAt(from, file)).split(sep).join("/");
  // In a conversation, a path can also start at the conversation's own folder (made/<name>/<name>.mp3).
  if (from !== episode && !file.split("/").includes("..") && existsSync(join(from.root, file))) file = relative(episode.root, join(from.root, file)).split(sep).join("/");
  if (file.split("/").includes("..") || !existsSync(join(episode.root, file))) throw new Error(`no such file in the ${from.composition ? "composition" : "episode"}: ${file}`);
  // A ceremony's drawing opens on its own page, which asks who reads the ceremony: the internal address, never the public one.
  const held = ceremonyOf(file);
  if (held && DRAWN_BY_THE_BOARD.test(`diagrams/${basename(file)}`) && file === `ceremonies/${held}/diagrams/${basename(file)}`) {
    const href = drawingsPage(held, basename(file), env);
    if (!href) throw new Error("set MIADI_URL_BASE_INTERNAL to link a drawing of the ceremony");
    return { label, href, kind: "diagram" };
  }
  const kind = /\.(svg|png|webp|smdf\.json|erdf\.json|sqdf\.json|dmdf\.json)$/.test(file) ? "diagram" : /\.(mp3|m4a|wav)$/i.test(file) ? "sound" : "file";
  // The phone page reads these itself (GET /api/replies/<id>/files/<n>): a sound plays under the reply, and what is in a
  // conversation's folder opens without a sign-in in the room. The room gives a page (.html) as a download only.
  const served = kind === "sound" || /\.html$/i.test(file) || from.composition || !inTheRoom(file) ? { file } : {};
  const drawn = DRAWN_BY_THE_BOARD.exec(file);
  const place = drawn
    ? `${encodeURIComponent(episode.folder)}?diagram=${encodeURIComponent(drawn[1])}`
    : `${encodeURIComponent(episode.folder)}?file=${encodeURIComponent(file)}`;
  const open = publicChronicleBase(env);
  if (audience === "public" && open && inTheRoom(file)) return { label, href: `${open}/${place}`, kind, ...served };
  const room = String(env.MIADI_URL_BASE_INTERNAL || env.MIADI_URL_BASE || "").replace(/\/$/, "");
  if (!room) throw new Error("set MIADI_URL_BASE_INTERNAL to link a file of the episode");
  // A composition has no room in Miadi yet: the page that shows the card opens the file itself, for what it can show.
  if (from.composition && !/\.(mp3|m4a|wav|mid|abc|txt|md|png|jpe?g|webp|svg|pdf|html)$/i.test(file)) throw new Error(`the phone page does not open ${basename(file)}: name a sound, a score, a MIDI file, a picture, a PDF, a page or a text of the composition`);
  if (from.composition) return { label, href: `${room}/chronicle`, kind, ...served };
  return { label, href: `${room}/chronicle/${place}`, kind, ...served };
}

// What the episode page's board draws, and opens full screen from ?diagram= (jgwill/Miadi#1213):
// a state machine, a data model or a scenario directly in diagrams/.
const DRAWN_BY_THE_BOARD = /^diagrams\/([A-Za-z0-9][A-Za-z0-9._-]*\.(?:smdf|erdf|sqdf)\.json)$/;

// The public chronicle the host names: MIADI_CHRONICLE_URL_BASE, else MIADI_PUBLIC_URL's /chronicle
// (/opt/binscripts/etc/bash_env_common exports both). Empty unless it is https.
export function publicChronicleBase(env = process.env) {
  const chronicle = str(env.MIADI_CHRONICLE_URL_BASE).trim().replace(/\/+$/, "");
  const site = str(env.MIADI_PUBLIC_URL).trim().replace(/\/+$/, "");
  const base = chronicle || (site ? `${site}/chronicle` : "");
  return /^https:\/\/[^/\s]+/.test(base) ? base : "";
}

// What a public room shows a visitor: not ceremonies/, captures/ (except a notebook's files and a
// screenwalk's record) or desk/, and no dot segment (@medicine-wheel/episode-vessel isOutsideTheRoom,
// jgwill/Miadi#712). A card to anything else keeps the tailnet address, where the person can open it.
export function inTheRoom(file) {
  const path = posix.normalize(String(file).replace(/\\/g, "/")).replace(/^\.\//, "");
  if (path.split("/").some((segment) => segment.startsWith("."))) return false;
  if (/^captures\/notebook-[^/]+\/[^/].*$/.test(path) || /^captures\/screenwalk-[^/]+\/screenwalk\.json$/.test(path)) return true;
  return !["captures/", "ceremonies/", "desk/"].some((prefix) => path.startsWith(prefix));
}

// Whether a visitor sees the episode, asked of the episode door on the public Miadi domain
// (MIADI_PUBLIC_URL) with no credential: 200 naming the episode means public, 404 means an episode
// for the community, which a visitor does not see (jgwill/Miadi#712). Any other answer, or no public
// base, gives "" and the card keeps the tailnet address. The door is asked by the episode's number:
// on 2026-12-06 the public domain answered 404 by folder name and 200 by number for Episode 587,
// and a number two episodes share is hidden from a visitor, so asking by number fails closed.
export async function episodeAudience(from, env = process.env, fetchImpl = fetch) {
  if (from?.composition) return "";
  const episode = homeOf(from);
  const site = str(env.MIADI_PUBLIC_URL).trim().replace(/\/+$/, "");
  if (!/^https?:\/\/[^/\s]+/.test(site) || !episode?.folder) return "";
  try {
    const ref = episodeNumber(episode) ?? episode.folder;
    const response = await fetchImpl(`${site}/api/chronicle/episodes/${encodeURIComponent(String(ref))}`, {
      headers: { accept: "application/json" }, signal: AbortSignal.timeout(8_000),
    });
    if (response.status === 404) return "community";
    if (!response.ok) return "";
    const body = await response.json().catch(() => null);
    return body?.identity?.name === episode.folder ? "public" : "";
  } catch {
    return "";
  }
}

// True when a --related spec names a file of the episode (not a URL, a review or an issue).
function namesEpisodeFile(spec) {
  const target = spec.slice(spec.indexOf("=") + 1).trim();
  return !/^https?:\/\//.test(target) && !/^miadi-(?:review|media):/.test(target) && !/^[\w.-]+\/[\w.-]+#\d+$/.test(target);
}

// The address of a finished film or piece of music, as jgwill/Miadi `lib/piece-address.ts` reads it. A share link (`/m/…`)
// is given to one person, so it stays a link.
const FINISHED_PIECE = /^https?:\/\/(?:media\.sanctuaireagentique\.com|miadi\.sanctuaireagentique\.com\/media)\/(?:o\/[0-9a-f]{64}|\d{1,5}\/[a-z0-9][a-z0-9-]{0,79}(?:\/v\d{1,3})?)\/?(?:[?#]\S*)?$/;

function linkKind(url) {
  if (FINISHED_PIECE.test(url)) return "piece";
  if (url.includes("miadi-review-service")) return "review";
  if (/github\.com\/[^/]+\/[^/]+\/(issues|pull)\//.test(url)) return "issue";
  if (url.includes("claude.ai/")) return "artifact";
  return "link";
}

// The loop that made a return, kept with it: its Jev run, what the check flagged, whether the
// words changed after the check, and what the turn did (the --fact lines). A thumb on the
// reply then validates the loop, not only the words (the person, Episode 120, 2026-10-12:
// "a thumbs up could reinforce the loop").
export function loopOf(takeId, text, env = process.env) {
  if (!takeId) return null;
  const ledger = join(env.MIADI_DECISIONS_DIR || join(homedir(), ".miadi", "decisions"), "mia-return.jsonl");
  if (!existsSync(ledger)) return null;
  const records = readFileSync(ledger, "utf8").split("\n").filter(Boolean).flatMap((line) => {
    try { return [JSON.parse(line)]; } catch { return []; }
  });
  const run = records.filter((r) => r.kind === "mia-return" && Array.isArray(r.takes) && r.takes.includes(takeId)).at(-1);
  if (!run) return null;
  const finalSha = createHash("sha256").update(text).digest("hex");
  return {
    jev_record: run.id,
    run_id: run.run_id ?? null,
    decider: run.decider ?? null,
    flags: (run.answers ?? []).filter((a) => a.flag).map((a) => a.id),
    revised_after_check: run.draft_sha256 ? run.draft_sha256 !== finalSha : null,
    facts: Array.isArray(run.evidence) ? run.evidence.slice(0, 20) : [],
  };
}

// The next-act run a reply answers, read from its ledger: the run on this take, the outcome it gave,
// and what the seat did (the seat's ruling when it wrote one, else the run's outcome). A thumb on the
// reply then rules on that run: phone-capture writes the ruling (Episode 587, review A4). `acted` is
// null when it is not an outcome a ruling may name (seat_decides), so no thumb writes it.
export function nextActOf(takeId, env = process.env, doc = NEXT_ACT_DOC) {
  if (!takeId) return null;
  const ledger = join(env.MIADI_DECISIONS_DIR || join(homedir(), ".miadi", "decisions"), "companion-next-act.jsonl");
  if (!existsSync(ledger)) return null;
  const records = readFileSync(ledger, "utf8").split("\n").filter(Boolean).flatMap((line) => {
    try { return [JSON.parse(line)]; } catch { return []; }
  });
  const subject = `take ${takeId}`;
  const run = records.filter((r) => r?.kind === "decision" && typeof r.id === "string"
    && (r.subject === subject || str(r.subject).startsWith(`${subject} ·`))).at(-1);
  if (!run) return null;
  const ruling = records.filter((r) => r?.kind === "ruling" && r.decision_id === run.id && typeof r.outcome === "string").at(-1);
  const outcome = typeof run.outcomes?.next_act === "string" ? run.outcomes.next_act : null;
  let rulable = null;
  try {
    const def = JSON.parse(readFileSync(doc, "utf8"));
    rulable = def.decisions?.find((d) => d.name === (def.rulings?.decision ?? "ruling"))?.outcomes ?? null;
  } catch { /* no document: the outcome is not checked */ }
  const acted = ruling?.outcome ?? outcome;
  return {
    model: "companion-next-act",
    decision_id: run.id,
    outcome,
    acted: acted && (!Array.isArray(rulable) || rulable.includes(acted)) ? acted : null,
    seat_ruled: Boolean(ruling),
  };
}

// The steps of a reply that walks the person through diagrams (smcraft Spec 84). A drawing
// named relative to the episode (`diagrams/wave.smdf.json`) is made absolute here, where
// the episode is known: in a conversation, its ceremony's drawing by that name comes before the
// episode's. phone-capture keeps only steps that say something. `from`: an episode, or its root.
export function readSteps(file, from) {
  const episode = typeof from === "string" ? { root: from } : from;
  const parsed = JSON.parse(readFileSync(resolve(file), "utf8"));
  const list = Array.isArray(parsed) ? parsed : parsed?.steps;
  if (!Array.isArray(list) || !list.length) throw new Error(`${file} holds no steps: a JSON list of {say, doc?, focus?, spotlight?}`);
  return list.map((step, index) => {
    if (!step || typeof step.say !== "string" || !step.say.trim()) throw new Error(`step ${index + 1} of ${file} says nothing`);
    const out = { ...step };
    for (const key of ["doc", "system"]) {
      if (typeof out[key] === "string" && out[key] && !out[key].startsWith("/")) out[key] = drawingAt(episode, out[key]);
    }
    return out;
  });
}

// The names a drawing holds, by kind, as a step lights them (smcraft Spec 83 focus names).
// Read from the file itself, so a step that names what is not there is caught before
// the person hears a reply that lights nothing. A kind this does not know is never refused.
export function drawingNames(def, file) {
  const names = new Map();
  const add = (kind, name) => {
    if (typeof name !== "string" || !name) return;
    if (!names.has(kind)) names.set(kind, new Set());
    names.get(kind).add(name);
  };
  if (/\.smdf\.json$/i.test(file)) {
    const walk = (state) => {
      if (!state || typeof state !== "object") return;
      add("state", state.name);
      for (const child of Array.isArray(state.states) ? state.states : []) walk(child);
    };
    for (const child of Array.isArray(def?.state?.states) ? def.state.states : []) walk(child);
    for (const group of Array.isArray(def?.events) ? def.events : []) {
      for (const event of Array.isArray(group?.events) ? group.events : []) add("event", event?.id ?? event?.name);
    }
  } else if (/\.erdf\.json$/i.test(file)) {
    for (const entity of Array.isArray(def?.entities) ? def.entities : []) {
      add("entity", entity?.name);
      for (const attribute of Array.isArray(entity?.attributes) ? entity.attributes : []) add("attribute", `${entity?.name}.${attribute?.name}`);
    }
  } else if (/\.sqdf\.json$/i.test(file)) {
    for (const participant of Array.isArray(def?.participants) ? def.participants : []) add("participant", participant?.name);
    const messages = Array.isArray(def?.messages) ? def.messages : [];
    messages.forEach((message, index) => {
      add("message", String(index + 1));
      add("event", message?.event);
    });
    (Array.isArray(def?.fragments) ? def.fragments : []).forEach((fragment, f) => {
      (Array.isArray(fragment?.messages) ? fragment.messages : []).forEach((message, index) => {
        add("message", `f${f + 1}.${index + 1}`);
        add("event", message?.event);
      });
    });
  } else if (/\.dmdf\.json$/i.test(file)) {
    // A decision model (smcraft Spec 85): its inputs, decisions, knowledge, bars and declared
    // groups by name, and each rule of a table as `rule:<decision>.<n>` (n from 1), with
    // `rule:<decision>.failure` when the table states its failure route.
    for (const input of Array.isArray(def?.inputs) ? def.inputs : []) add("input", input?.name);
    for (const item of Array.isArray(def?.knowledge) ? def.knowledge : []) add("knowledge", item?.name);
    for (const bar of Array.isArray(def?.bars) ? def.bars : []) add("bar", bar?.name);
    for (const group of Array.isArray(def?.groups) ? def.groups : []) add("group", group?.name);
    for (const decision of Array.isArray(def?.decisions) ? def.decisions : []) {
      add("decision", decision?.name);
      if (typeof decision?.name !== "string" || decision?.logic?.kind !== "table") continue;
      (Array.isArray(decision.logic.rules) ? decision.logic.rules : []).forEach((rule, index) => add("rule", `${decision.name}.${index + 1}`));
      if (decision.logic.failure && typeof decision.logic.failure === "object") add("rule", `${decision.name}.failure`);
    }
    // Every kind is checked, also one the document has none of: `bar:x` in a model with no
    // bar names nothing, and the person would hear a step that lights nothing.
    for (const kind of ["input", "decision", "knowledge", "bar", "group", "rule"]) if (!names.has(kind)) names.set(kind, new Set());
  }
  return names;
}

/** What is wrong with a reply's steps against its drawings: missing files, names not there. */
export function stepProblems(steps) {
  const problems = [];
  const cache = new Map();
  let doc;
  steps.forEach((step, index) => {
    if (typeof step.doc === "string" && step.doc) doc = step.doc;
    const named = [...(typeof step.focus === "string" && step.focus ? [step.focus] : []), ...(Array.isArray(step.spotlight) ? step.spotlight : [])];
    if (!doc) return;
    if (!cache.has(doc)) {
      try {
        cache.set(doc, drawingNames(JSON.parse(readFileSync(doc, "utf8")), doc));
      } catch (error) {
        cache.set(doc, error instanceof Error ? error : new Error(String(error)));
      }
    }
    const names = cache.get(doc);
    if (names instanceof Error) {
      if (typeof step.doc === "string") problems.push(`step ${index + 1}: ${existsSync(doc) ? `${basename(doc)} does not read as JSON` : `no drawing at ${doc}`}`);
      return;
    }
    for (const name of named) {
      const at = typeof name === "string" ? name.indexOf(":") : -1;
      if (at < 1) continue;
      const kind = name.slice(0, at);
      const known = names.get(kind);
      if (!known || known.has(name.slice(at + 1))) continue;
      const some = [...known].slice(0, 10).join(", ");
      problems.push(`step ${index + 1}: ${basename(doc)} holds no ${name} (${known.size ? `its ${kind}s: ${some}${known.size > 10 ? ", …" : ""}` : `it has no ${kind}`})`);
    }
  });
  return problems;
}

// While the phone service is restarted, its port refuses every connection for some seconds. A refused reply reached
// nobody, so it is sent again until the service is back. One whose connection was lost on the way may have arrived: it is
// never sent a second time, and the seat is told to look.
const REPLY_WAIT_S = 20;
async function sendOnce(url, request, env = process.env) {
  const asked = env.MIADI_REPLY_WAIT_S === undefined || env.MIADI_REPLY_WAIT_S === "" ? Number.NaN : Number(env.MIADI_REPLY_WAIT_S);
  const until = Date.now() + (asked >= 0 ? asked : REPLY_WAIT_S) * 1000;
  for (let said = false; ; said = true) {
    try {
      return await fetch(url, request);
    } catch (error) {
      if (error?.cause?.code !== "ECONNREFUSED") {
        throw error?.cause?.code ? new Error(`the connection was lost (${error.cause.code}), so it may be on the page. Look there before you send it again`) : error;
      }
      if (Date.now() >= until) throw new Error("the phone service refuses connections");
      if (!said) console.error("mia-listen: the phone service does not answer, as when it restarts. The reply waits for it");
      await sleep(1_000);
    }
  }
}

async function postReply(episode, takeId, text, related = [], steps = [], mark = null, pin = false, also = []) {
  const port = process.env.MIADI_PHONE_CAPTURE_PORT || "8771";
  const origin = currentOrigin();
  const posted = { origin, related, steps };
  const response = await sendOnce(`http://127.0.0.1:${port}/api/replies`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      episode: episode.folder, take: takeId, text, seat: `claude-code@${origin.host}`, origin,
      ...(also.length ? { also } : {}),
      ...(related.length ? { related } : {}),
      ...(steps.length ? { steps } : {}),
      ...(mark ? { mark } : {}),
      ...(pin ? { pin: true } : {}),
      ...(loopOf(takeId, text) ? { loop: loopOf(takeId, text) } : {}),
      ...(nextActOf(takeId) ? { next_act: nextActOf(takeId) } : {}),
    }),
  });
  const answer = await response.json().catch(() => ({}));
  if (!response.ok || !answer.success) throw new Error(answer.error || `HTTP ${response.status}`);
  return { ...answer, posted };
}

// ---------- pinned messages (jgwill/miadi-orchestration-kit#337) ----------

// What the phone service answered of a pin asked with a reply: { said, record } for the terminal and the exchange. A service started
// before pins existed takes the reply and says nothing of the pin, which is then said here.
function pinOf(answer, asked) {
  if (!asked || !answer) return { said: "", record: () => [] };
  if (!answer.pinned) return { said: "mia-listen: not pinned: the phone service that runs does not know pins yet. The reply is there.", record: () => [] };
  return { said: "mia-listen: pinned at the top of the conversation", record: (participation) => [pinRecord({ id: answer.pin, at: answer.pinned_at, message: `reply:${answer.id}` }, participation, { via: "reply" })] };
}

// pin and unpin: a message already given, by its reply id or its take id.
async function pinMessage(episode, named, pinned) {
  const word = pinned ? "pin" : "unpin";
  const about = /^\d{12}$/.test(named) ? `take:${named}` : /^[0-9a-f-]{36}$/.test(named) ? `reply:${named}` : "";
  if (!about) {
    console.error(`mia-listen: ${word} takes the id of a reply, or a 12-digit take id`);
    return EXIT_NO_EPISODE;
  }
  try {
    const response = await fetch(`http://127.0.0.1:${process.env.MIADI_PHONE_CAPTURE_PORT || "8771"}/api/pins`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ episode: episode.folder, message: about, pinned }),
    });
    const answer = await response.json().catch(() => ({}));
    if (!response.ok || !answer.success) throw new Error(answer.error || `HTTP ${response.status}`);
    console.log(answer.pin ? `mia-listen: ${about} ${pinned ? "pinned at the top of the conversation" : "taken down"}` : `mia-listen: ${about} ${pinned ? "was pinned already" : "was not pinned"}`);
    const keptLine = answer.pin ? await keepInExchange(episode, (participation) => [pinRecord({ id: answer.pin, at: answer.at, message: about, pinned }, participation, { via: word })]) : "";
    if (keptLine) console.log(keptLine);
    return 0;
  } catch (error) {
    console.error(`mia-listen: ${about} not ${pinned ? "pinned" : "taken down"}: ${message(error)}`);
    return EXIT_UNDELIVERED;
  }
}

// ---------- the exchange (spec D3, part 2) ----------

// The take lines for takes the seat hears or answers, from the takes as validated.
function takeLines(episode, takeIds, participation, via, scan = scanAll(episode, { fetch: false })) {
  return scan.takes.filter((take) => takeIds.includes(take.takeId))
    .filter((take, index, all) => all.findIndex((other) => other.takeId === take.takeId) === index)
    .map((take) => takeRecord(episode.root, take, participation, { via }));
}

// Writes what `build(participation)` returns into this seat's exchange. Never throws and never changes the
// exit of the command it serves: a seat with no participation, or a file that refuses, is one line saying so.
async function keepInExchange(episode, build, { seat } = {}) {
  try {
    const found = seat ?? await seatParticipation(episode);
    if (!found.participation) return found.quiet ? "" : `mia-listen: no exchange line (${found.none})`;
    const records = build(found.participation);
    if (!records.length) return "";
    const kept = keepRecords(episode.root, found.participation.participation_id, records);
    if (kept.written.length) land(episode, [kept.path, ...(episode.conversation ? [CONVERSATION_FILE] : [])], "Keep the exchange");
    const said = kept.written.length ? kept.written.map((id) => id.split("/").pop()).join(", ") : "nothing new";
    return `mia-listen: kept in the exchange ${kept.path}: ${said}`;
  } catch (error) {
    return `mia-listen: exchange line not written: ${message(error)}`;
  }
}

// A companion that had no node on the wheel when its conversation was opened takes its place in the ceremony the
// next time its seat listens: its SessionStart hook does not run again while it stays open.
export async function joinWhenKnown(episode, { env = process.env, fetchImpl = fetch, tmux = tmuxSeat(env), at = new Date() } = {}) {
  const companion = companionOf(episode);
  const sessionId = env.CLAUDE_CODE_SESSION_ID;
  const ceremony = episode.conversation?.ceremony;
  if (!sessionId || !ceremony || !nodeOf(companion, env) || companionOfSession(tmux.session)?.id !== companion.id) return null;
  if (cachedParticipation(episode)?.session_id === sessionId) return null;
  const result = await takePlace({ episode, sessionId, tmux, ceremony, env, fetchImpl, at });
  rememberSeat(episode, sessionId, result, at);
  return result;
}

// reply --mark: the voiced reply carrying the mark, then the same words in its thread. The
// thread is written even when phone-capture refuses, since that is where he looks; the
// line printed says which half landed, and the exit is 3 unless both did.
async function answerMark(episode, takeId, mark, text, related, given, pin = false, also = []) {
  const steps = given.length ? given : markSteps(mark, text, systemOf(homeOf(episode).root, mark.doc));
  const words = text || given.map((step) => step.say).join("\n\n");
  let answer = null;
  let undelivered = "";
  try {
    answer = await postReply(episode, takeId, text, related, steps, { id: mark.id, doc: mark.doc }, pin, also);
  } catch (error) {
    undelivered = message(error);
  }
  if (answer && takeId) settleOwed(episode, [takeId, ...also]);
  const pinned = pinOf(answer, pin);
  const thread = answerInThread(mark, words, process.env, companionOf(episode));
  if (thread.ok) landMarks(episode, mark.doc);
  const keptLine = await keepInExchange(episode, (participation) => {
    const reply = answer ? replyRecord(episode.root, { id: answer.id, take: takeId ?? null, also, text, related, steps, origin: answer.posted.origin, mark: { id: mark.id, doc: mark.doc } }, participation, { via: "reply" }) : null;
    return [
      ...(takeId ? takeLines(episode, [takeId, ...also], participation, "reply") : []),
      ...(answer || thread.ok ? [markRecord(episode.root, mark, reply?.id ?? null, participation, { via: "reply" })] : []),
      ...(reply ? [reply] : []),
      ...pinned.record(participation),
    ];
  });
  // While the seat answers several marks, or a take beside them, the page keeps saying what is left.
  const present = listenerOf(episode);
  const next = present?.state === "answering" && (answer || thread.ok) ? beatAfterReply(present, { take: takeId, also, mark: mark.id, reply: answer?.id, answers: takeId ? withTake(episode, takeId, present.takes ?? []) : null }) : null;
  if (next) writeBeat(episode, next);
  const count = answer?.steps ?? steps.length;
  console.log([
    answer ? `mia-listen: reply ${answer.id}` : `mia-listen: reply not delivered to phone-capture (${undelivered})`,
    answer ? voiceWords(answer) : "not voiced",
    thread.ok
      ? `answers mark ${mark.id} on ${basename(mark.doc)}, in its thread (${thread.how === "smcx" ? `smcx: ${thread.told}` : thread.told})`
      : `mark ${mark.id} on ${basename(mark.doc)} NOT answered in its thread: ${thread.error}`,
    `${count} step${count === 1 ? "" : "s"} for the canvas`,
    ...(answer?.recording ? [`${namesOf(answer.recording_by ?? []) || Person()} is recording: it waits silent on their page until they send their take`] : []),
  ].join(" · "));
  if (pinned.said) console.log(pinned.said);
  if (keptLine) console.log(keptLine);
  return answer && thread.ok ? 0 : EXIT_UNDELIVERED;
}

// Withdraws one line of this seat's exchange (spec D3): only the seat that holds the participation, only in its file.
async function retractLine(episode, args) {
  const done = args.dryRun ? "would withdraw" : "withdrew";
  if (!args._[2] || !String(args.reason ?? "").trim()) {
    console.error('mia-listen: exchange retract takes the line\'s id and --reason "<why>"');
    return EXIT_NO_EPISODE;
  }
  const seat = await seatParticipation(episode);
  if (!seat.participation) {
    console.error(`mia-listen: nothing withdrawn: this seat holds no participation here (${seat.none})`);
    return EXIT_NO_EPISODE;
  }
  const { participation } = seat;
  try {
    const target = lineToRetract(episode.root, participation.participation_id, args._[2]);
    const kept = keepRecords(episode.root, participation.participation_id, [retractRecord(target, participation, { reason: args.reason, askedBy: args.askedBy || personName(), via: "retract" })], { dryRun: Boolean(args.dryRun) });
    const landing = !args.dryRun && kept.written.length > 0 && land(episode, [kept.path], "Withdraw a line of the companion exchange");
    console.log(kept.written.length
      ? `mia-listen: ${done} ${target.split("/").pop()} in ${kept.path}${!args.dryRun && episode.git && !landing ? `\n  commit it by name: git -C "${episode.root}" add -- ${kept.path} && git -C "${episode.root}" commit -q -m "Withdraw a line of the companion exchange of ${shortLabel(episode)}" -- ${kept.path}` : ""}`
      : `mia-listen: ${target.split("/").pop()} is already withdrawn in ${kept.path}`);
    return 0;
  } catch (error) {
    console.error(`mia-listen: nothing withdrawn: ${message(error)}`);
    return EXIT_NO_EPISODE;
  }
}

// ---------- one account answers (companion-account.mjs) ----------

const moveCommand = (episode, from, to) => `sudo -n -u ${from} -H bash -lc 'node ${SCRIPT} move ${to} --episode ${episode.root}'`;

function setAside(episode, away) {
  return `${shortLabel(episode)} is answered from the ${away.account} account${away.since ? ` since ${utcMinute(away.since)}` : ", where the capture service runs"}, not from ${myAccount()}. `
    + `Start no listener here and answer none of its takes: they are heard there. To bring it to ${myAccount()}: ${moveCommand(episode, away.account, myAccount())}`;
}

function accountExists(name) {
  try { execFileSync("id", ["-u", name], { stdio: "ignore" }); return true; } catch { return false; }
}

// Gives this conversation to another account. The record is written once and is the only change the other side
// needs: its listener starts from what was heard here, this one's stops at its next poll, and the capture service
// neither wakes nor opens a seat here. A take heard and not answered goes with it, unheard.
function moveTo(episode, args) {
  const to = args._[1];
  const me = myAccount();
  if (!isAccountName(to) || !accountExists(to)) {
    console.error(`mia-listen: move takes an account of this host (got '${to ?? ""}')`);
    return EXIT_NO_EPISODE;
  }
  const at = accountPlace(episode);
  const away = answeredBy(at);
  const already = away ? away.account === to : to === me;
  if (already) {
    console.log(`mia-listen: ${shortLabel(episode)} is already answered from the ${to} account`);
    return 0;
  }
  if (away) {
    console.error(`mia-listen: ${shortLabel(episode)} is answered from the ${away.account} account, which gives it: ${moveCommand(episode, away.account, to)}`);
    return EXIT_ELSEWHERE;
  }
  const beat = listenerOf(episode);
  const answering = beat?.state === "answering" ? [...(beat.takes ?? []), ...(beat.marks ?? []).map((id) => `mark ${id}`)] : [];
  if (answering.length && !args.now) {
    console.error(`mia-listen: not moved. ${answering.join(", ")} is being answered here now. Move once the reply is posted, or with --now to have ${to} answer it instead`);
    return EXIT_UNDELIVERED;
  }
  const wake = readWake(episode);
  const withdrawn = wake ? withdrawWake(episode, wake, { why: "moved" }) : null;
  if (withdrawn?.error && !args.now) {
    console.error(`mia-listen: not moved. The capture service's wake for ${(wake.takes ?? []).join(", ") || "a mark"} is being typed into the seat here (${withdrawn.error}). Move once it is answered, or with --now to have ${to} answer it instead`);
    return EXIT_UNDELIVERED;
  }
  const scan = scanAll(episode, { fetch: false });
  const { state } = ensureState(episode, scan.takes);
  const owed = new Set(owedOf(state).flatMap((one) => one.keys));
  const heard = {
    baseline: state.baseline.filter((key) => !owed.has(key)),
    delivered: state.delivered.filter((key) => !owed.has(key)),
    marksHeard: heardMarks(state).filter((key) => !(beat?.marks ?? []).some((id) => answering.length && key.includes(`#${id}@`))),
  };
  const move = writeMove(at, { version: 1, id: randomUUID(), place: episode.folder, host: hostname(), account: to, from: me, at: new Date().toISOString(), heard });
  dropBeat(at);
  saveState(episode, { ...state, owed: [] });
  // The seat here is not asked at its turn's end for a note about a take the other account answers.
  const posted = loadRecord(process.env, episode.folder);
  if (posted) saveRecord(process.env, { ...posted, takes: {}, pending: undefined });
  const waiting = scan.takes.filter((take) => !heard.baseline.includes(take.key) && !heard.delivered.includes(take.key)).map((take) => take.takeId);
  console.log([
    `mia-listen: ${shortLabel(episode)} is answered from the ${to} account since ${utcMinute(move.at)}`,
    `  unheard, and given with it: ${waiting.length ? waiting.join(", ") : "none"}`,
    `  a listener of ${me} stops by itself at its next poll (20 s); the seat stays, and starts none again`,
    `  a seat in ${to} listens with: node ${SCRIPT} await --episode ${episode.root}`,
    `  to bring it back: ${moveCommand(episode, to, me)}`,
  ].join("\n"));
  return 0;
}

// subscribe, subscriptions, unsubscribe: what this seat hears besides people. The seat answers for it, so the account
// that does not answer this conversation cannot change it.
function changeSubscriptions(episode, command, args) {
  if (command === "subscriptions") {
    try {
      const lines = subscriptionLines(episode);
      console.log(lines.length ? lines.join("\n") : `mia-listen: ${episodeLabel(episode)} hears people only`);
      return 0;
    } catch (error) {
      console.error(`mia-listen: ${message(error)}`);
      return EXIT_NO_EPISODE;
    }
  }
  const away = answeredBy(accountPlace(episode));
  if (away) {
    console.error(`mia-listen: nothing changed. ${setAside(episode, away)}`);
    return EXIT_ELSEWHERE;
  }
  try {
    if (command === "unsubscribe") {
      const ended = unsubscribe(episode, args._[1]);
      if (!ended) throw new Error(`no subscription ${args._[1] ?? "(missing id)"} here; subscriptions lists them`);
      const left = waitingEvents(episode).events.length;
      console.log(`mia-listen: ${ended.id} ended${left ? `. ${left === 1 ? "1 event that" : `${left} events that`} came before ${left === 1 ? "waits" : "wait"} here, still to be told` : ""}`);
      return 0;
    }
    // The place that an earlier session took in a ceremony is not this one's.
    const place = cachedParticipation(episode);
    const session = process.env.CLAUDE_CODE_SESSION_ID;
    const another = !args.ceremony && !episode.conversation?.ceremony && place && session && place.session_id !== session;
    if (another) throw new Error(`name the ceremony this is for with --ceremony: an earlier session of this seat took part in miadi-ceremony://${place.ceremony_id}, and this one has taken no place`);
    const ceremony = (args.ceremony || episode.conversation?.ceremony || place?.ceremony_id || "").replace(/^miadi-ceremony:\/{0,2}/, "");
    const { line, already, unheard } = subscribe(episode, { what: args._.slice(1), about: args.about, accounts: args.by, ceremony });
    console.log(`mia-listen: ${already ? "heard already" : "heard from now on"}\n  ${subscriptionLines(episode).find((one) => one.startsWith(`${line.id} `))}`);
    if (unheard.length) console.error(`mia-listen: no source here is known to say ${unheard.join(", ")}. Known: ${ANNOUNCED.join(", ")}`);
    return 0;
  } catch (error) {
    console.error(`mia-listen: ${message(error)}`);
    return EXIT_NO_EPISODE;
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const command = args._[0] ?? "status";
  if (args.help || !["status", "await", "show", "heard", "reply", "wake", "exchange", "send", "move", "invite", "pin", "unpin", "subscribe", "subscriptions", "unsubscribe"].includes(command)) {
    console.log(USAGE);
    return args.help ? 0 : EXIT_NO_EPISODE;
  }

  // Before the episode: a seat's own input box belongs to the seat, wherever it stands.
  if (command === "send") {
    const box = await sendNow({ pane: process.env.TMUX_PANE, commands: Boolean(args.command) });
    if (!box) {
      console.log("mia-listen: no text waits in this seat's input box");
      return EXIT_TIMEOUT;
    }
    const begins = clip(box.text.replace(/\s+/g, " "), 160);
    if (box.state === "sent") {
      console.log(`mia-listen: Enter pressed. The text arrives whole, as ${possessive(personName())} own prompt: ${begins}`);
      return 0;
    }
    console.log(`mia-listen: not sent, ${box.state === "typing" ? "it is being typed now" : box.why}: ${begins}`);
    return EXIT_UNDELIVERED;
  }

  const episode = findEpisode(args.episode);
  if (!episode) {
    console.error(`mia-listen: no episode.yaml at or above ${resolve(args.episode)}, and no conversation about a composition; pass --episode <episode dir>`);
    return EXIT_NO_EPISODE;
  }
  talking = personOf(episode);

  if (command === "move") return moveTo(episode, args);

  if (command === "invite") {
    const since = args.from === "start" ? "" : !args.from || args.from === "now" ? new Date().toISOString() : args.from;
    let made;
    try { made = invitePerson(episode.root, { login: args.login, name: args.name, since }); } catch (error) {
      console.error(`mia-listen: ${error.message}: invite --login "<login>" --name "<name>" [--from start|now|<time>]`);
      return EXIT_NO_EPISODE;
    }
    const { person, file, already } = made;
    console.log(`mia-listen: ${person.name} ${already ? "already reads" : "now reads"} ${shortLabel(episode)} ${person.since ? `from ${person.since}` : "from its start"}, and can record in it\n  written in ${join(episode.root, file)}: commit it by name`);
    return 0;
  }

  if (["subscribe", "subscriptions", "unsubscribe"].includes(command)) return changeSubscriptions(episode, command, args);

  if (command === "status") {
    const scan = scanAll(episode, { fetch: args.fetch });
    const { state, created } = ensureState(episode, scan.takes);
    printStatus(episode, state, scan, created, scanMarks(episode), await seatParticipation(episode));
    return 0;
  }

  if (command === "pin" || command === "unpin") return pinMessage(episode, args._[1] ?? "", command === "pin");

  if (command === "exchange") {
    if (args._[1] === "retract") return retractLine(episode, args);
    if (args._[1] !== "import") {
      console.error("mia-listen: exchange takes one subcommand: import or retract");
      return EXIT_NO_EPISODE;
    }
    let participation = null;
    let how = "";
    try {
      if (args.participation) {
        participation = await participationById(args.participation);
        how = "named, read from Miadi";
      } else {
        const seat = await seatParticipation(episode);
        participation = seat.participation ?? cachedParticipation(episode);
        how = seat.participation ? "this seat's" : participation ? `remembered for the episode's companion seat on this host (this process: ${seat.none})` : seat.none;
      }
    } catch (error) {
      console.error(`mia-listen: ${message(error)}`);
      return EXIT_NO_EPISODE;
    }
    if (!participation) {
      console.error(`mia-listen: no participation to write under (${how}); pass --participation <ceremony-id>/p<n>`);
      return EXIT_NO_EPISODE;
    }
    const repliesFile = args.replies || phoneCaptureReplies(episode);
    const replies = existsSync(repliesFile) ? readReplies(repliesFile) : [];
    const scan = scanAll(episode, { fetch: false });
    const heard = (loadState(episode)?.delivered ?? []).map((key) => String(key).split(":")[0]);
    const result = importExchange(episode, participation, { replies, takes: scan.takes, heard, dryRun: Boolean(args.dryRun) });
    const landing = !args.dryRun && result.written.length > 0 && land(episode, [result.path], "Keep the companion exchange");
    console.log([
      `mia-listen: exchange import${args.dryRun ? " (dry run, nothing kept)" : ""} · participation ${participation.participation_id} (${how}), session ${participation.session_id}`,
      `  ${result.path}: ${result.written.length} line${result.written.length === 1 ? "" : "s"} ${args.dryRun ? "to write" : "written"}, ${result.present.length} already there`,
      `  replies of this session: ${result.replies} (${result.walks} walk${result.walks === 1 ? "" : "s"}) from ${repliesFile}${existsSync(repliesFile) ? "" : " (absent)"}`,
      `  takes heard or answered: ${result.takes}`,
      ...(result.missing.length ? [`  takes named but not validated in this checkout: ${result.missing.join(", ")}`] : []),
      ...(result.others.length ? [`  left out, posted by other sessions: ${result.others.map((o) => `${o.id} (${o.session || o.occupantId || "no origin"})`).join(", ")}`] : []),
      ...(!args.dryRun && result.written.length && episode.git && !landing ? [`  commit it by name: git -C "${episode.root}" add -- ${result.path} && git -C "${episode.root}" commit -q -m "Keep the companion exchange of ${shortLabel(episode)}" -- ${result.path}`] : []),
    ].join("\n"));
    return 0;
  }

  if (command === "reply") {
    // A take id is optional: a message typed to Mia, not spoken, answers no take. Without
    // this path a seat posted to phone-capture by hand, composed its origin, and the voice
    // layer refused to speak it (2026-09-29).
    const takeId = args._[1];
    if (takeId !== undefined && !/^\d{12}$/.test(takeId)) {
      console.error("mia-listen: reply takes an optional 12-digit take id, and the return on stdin");
      return EXIT_NO_EPISODE;
    }
    // --also: the other takes this reply answers. A wrong id would read as answered, so each is found before anything is posted.
    const also = [...new Set(args.also ?? [])].filter((id) => id !== takeId);
    if (also.length && (!takeId || also.some((id) => !/^\d{12}$/.test(id)))) {
      console.error("mia-listen: --also names another 12-digit take that this reply answers, beside the reply's own take id");
      return EXIT_NO_EPISODE;
    }
    const known = also.length ? new Set(scanAll(episode, { fetch: false }).takes.map((take) => take.takeId)) : new Set();
    const unknown = also.filter((id) => !known.has(id));
    if (unknown.length) {
      console.error(`mia-listen: not posted. --also names no validated take of ${episodeLabel(episode)}: ${unknown.join(", ")}`);
      return EXIT_NO_EPISODE;
    }
    // An answer comes from the account the conversation is in. A note, with no take and no mark, may come from any.
    const away = takeId || args.mark !== undefined ? answeredBy(accountPlace(episode)) : null;
    if (away) {
      console.error(`mia-listen: not posted. ${setAside(episode, away)}`);
      return EXIT_ELSEWHERE;
    }
    // --mark: the one act that answers a mark (review R3). The mark is found before anything
    // is posted, so a wrong id or a sidecar that does not parse changes nothing.
    if (args.mark !== undefined && !MARK_ID.test(args.mark)) {
      console.error(`mia-listen: --mark takes a mark id like m-0mvg4iw5pd4sg (got '${args.mark}')`);
      return EXIT_NO_EPISODE;
    }
    if (args.doc !== undefined && args.mark === undefined) {
      console.error("mia-listen: --doc names the drawing of --mark; pass --mark <id> with it");
      return EXIT_NO_EPISODE;
    }
    let mark = null;
    if (args.mark !== undefined) {
      try {
        mark = findMark(episode, args.mark, args.doc);
      } catch (error) {
        console.error(`mia-listen: ${message(error)}`);
        return EXIT_NO_EPISODE;
      }
    }
    let steps = [];
    if (args.steps) {
      try {
        steps = readSteps(args.steps, episode);
        // A walk that answers a mark starts on the mark's drawing unless it names another.
        if (mark && !steps[0].doc) steps[0] = { ...steps[0], doc: mark.doc };
        const problems = stepProblems(steps);
        if (problems.length) throw new Error(`the steps light what their drawings do not hold, so their canvas would show nothing there. Fix them and send again:\n  ${problems.join("\n  ")}`);
      } catch (error) {
        console.error(`mia-listen: ${message(error)}`);
        return EXIT_NO_EPISODE;
      }
    }
    const text = (await readStdin()).trim();
    if (!text && !steps.length) {
      console.error("mia-listen: reply read no text on stdin (and no --steps)");
      return EXIT_NO_EPISODE;
    }
    let related = [];
    try {
      const specs = args.related ?? [];
      const audience = specs.some(namesEpisodeFile) ? await episodeAudience(episode) : "";
      related = specs.map((spec) => relatedCard(spec, episode, process.env, { audience }));
    } catch (error) {
      console.error(`mia-listen: ${message(error)}`);
      return EXIT_NO_EPISODE;
    }
    // The seat answers this take, and those named with it, so they are heard: a wake tide still holds for one, or a
    // listener re-armed later, must not bring it back for a second reply.
    if (takeId) {
      try { markTakesHeard(episode, [takeId, ...also]); } catch { /* a reply never waits on the seen-state */ }
    }
    if (mark) return answerMark(episode, takeId, mark, text, related, steps, Boolean(args.pin), also);
    try {
      const answer = await postReply(episode, takeId, text, related, steps, null, Boolean(args.pin), also);
      const pin = pinOf(answer, args.pin);
      const present = listenerOf(episode);
      const next = present?.state === "answering" ? beatAfterReply(present, { take: takeId, also, reply: answer.id, answers: takeId ? withTake(episode, takeId, present.takes ?? []) : null }) : null;
      if (next) writeBeat(episode, next);
      if (takeId) settleOwed(episode, [takeId, ...also]);
      console.log(`mia-listen: reply${takeId ? ` to ${[takeId, ...also].join(", ")}` : ""} delivered to the phone page (${answer.id})${answer.steps ? `, with ${answer.steps} step${answer.steps === 1 ? "" : "s"} for the canvas` : ""}`);
      if (answer.recording) console.log(`mia-listen: ${namesOf(answer.recording_by ?? []) || Person()} is recording right now. The reply is on their page, silent, and waits until they have sent their take.`);
      if (answer.unvoiced) console.error(`mia-listen: ${Person()} can read it but not hear it: ${answer.unvoiced}`);
      const keptLine = await keepInExchange(episode, (participation) => [
        ...(takeId ? takeLines(episode, [takeId, ...also], participation, "reply") : []),
        replyRecord(episode.root, { id: answer.id, take: takeId ?? null, also, text, related, steps, origin: answer.posted.origin }, participation, { via: "reply" }),
        ...pin.record(participation),
      ]);
      if (pin.said) console.log(pin.said);
      if (keptLine) console.log(keptLine);
      return 0;
    } catch (error) {
      console.error(`mia-listen: reply not delivered to phone-capture: ${message(error)}. It stays in this conversation.`);
      return EXIT_UNDELIVERED;
    }
  }

  if (command === "wake") {
    const result = await composeWake(episode);
    console.log(JSON.stringify(result.wake ? { file: result.wake.file, takes: result.wake.takes, marks: result.wake.marks, again: Boolean(result.again) } : { reason: result.reason }));
    return result.wake ? 0 : EXIT_TIMEOUT;
  }

  if (command === "show" || command === "heard") {
    const takeId = args._[1];
    const scan = scanAll(episode, { fetch: args.fetch });
    const matches = scan.takes.filter((take) => take.takeId === takeId);
    if (!matches.length) {
      console.error(`mia-listen: no validated take ${takeId ?? "(missing id)"} in ${episodeLabel(episode)}`);
      return EXIT_NO_EPISODE;
    }
    if (command === "show") {
      landTakes(episode, matches);
      console.log(formatWake(episode, matches, { rearm: false, canvas: await canvasContext(process.env, { episode: episode.root }), participation: await seatParticipation(episode) }));
      return 0;
    }
    markTakesHeard(episode, [takeId], scan);
    settleOwed(episode, [takeId]);
    try { takeNeedsNoReply(process.env, episode.folder, takeId); } catch { /* a note may be advised once more */ }
    console.log(`mia-listen: ${takeId} marked heard`);
    const keptLine = await keepInExchange(episode, (participation) => takeLines(episode, [takeId], participation, "heard", scan));
    if (keptLine) console.log(keptLine);
    return 0;
  }

  // await
  const intervalMs = Math.max(5, Number.isFinite(args.interval) ? args.interval : 20) * 1000;
  const deadline = args.timeout > 0 ? Date.now() + args.timeout * 1000 : Infinity;
  const settling = new Map(); // key → signature seen on the previous poll (worktree only)
  let heldForTake = false; // marks wait one short poll for a take still settling, to wake once
  let firstPoll = true;
  let lastWarning = "";
  let lastEventProblem = "";
  let saidOfEvents = new Set();
  const listeningSince = new Date().toISOString();
  let woke = false; // a wake that is out leaves the answering beat for the seat's turn
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
    process.on(signal, () => { if (!woke) stopBeating(episode); process.exit(signal === "SIGINT" ? 130 : 143); });
  }
  process.on("exit", () => { if (!woke) stopBeating(episode); });
  // Not waited for: a Miadi that is slow to answer never delays hearing a take.
  joinWhenKnown(episode).then((result) => { if (result) console.error(`mia-listen: ${contextLine(result, episode)}`); }, () => {});
  const seat = seatProcess();
  let renewed = false; // what this seat subscribed to holds while it listens, however long that is
  let notRenewed = "";

  for (;;) {
    if (seatEnded(seat)) {
      console.error(`mia-listen: this listener stopped: its companion (process ${seat.pid}) has ended.`);
      return EXIT_SEAT_ENDED;
    }
    const away = answeredBy(accountPlace(episode));
    if (away) {
      console.log(`mia-listen: this listener stopped. ${setAside(episode, away)}`);
      return EXIT_ELSEWHERE;
    }
    beat(episode, listeningSince);
    try {
      renew(episode, { daily: renewed });
      renewed = true;
      notRenewed = "";
    } catch (error) {
      if (message(error) !== notRenewed) console.error(`mia-listen: subscriptions not renewed: ${message(error)}`);
      notRenewed = message(error);
    }
    const scan = scanAll(episode, { fetch: args.fetch });
    const { state, created } = ensureState(episode, scan.takes);
    if (firstPoll) {
      console.error(`mia-listen: listening on ${episodeLabel(episode)}${created ? `, baseline of ${state.baseline.length} takes taken now` : ""}`);
      firstPoll = false;
    }
    // Marks never stop the listener: whatever goes wrong reading them is a poll without marks.
    let marks = [];
    let markProblems = [];
    try {
      const markScan = scanMarks(episode);
      markProblems = markScan.problems;
      const kept = keptMarks(state, markScan);
      if (kept.length !== heardMarks(state).length) {
        state.marksHeard = kept;
        saveState(episode, state);
      }
      marks = unheardMarks(state, markScan);
    } catch (error) {
      markProblems = [`marks not read: ${message(error)}`];
    }

    const warning = [...scan.warnings, ...markProblems].join("; ");
    if (warning && warning !== lastWarning) console.error(`mia-listen: ${warning}`);
    lastWarning = warning;

    const ready = [];
    let unsettled = 0;
    for (const take of unheard(state, scan.takes)) {
      // A committed take is stable by construction. A take still being written by a
      // recorder on this host must show the same signature on two polls.
      if (take.source !== "worktree" || settling.get(take.key) === take.signature) ready.push(take);
      else {
        settling.set(take.key, take.signature);
        unsettled += 1;
      }
    }
    // A mark that arrives while a take is settling waits for it one short poll, so a take
    // and a mark arriving together make one wake.
    // A start whose whole take is validated wakes nobody by itself: it rides with the next wake (Q1).
    const { answer, folded } = foldStarts(episode, ready, scan.takes);
    const holdMarks = marks.length && !answer.length && unsettled && !heldForTake;
    if (holdMarks) heldForTake = true;

    if (answer.length || (marks.length && !holdMarks)) {
      state.delivered = [...new Set([...state.delivered, ...ready.map((take) => take.key)])];
      const late = lateOf(state);
      const [keys, giver] = [ready.map((take) => take.key), thisProcess()];
      state.giving = { ...giver, keys, marks: marks.map((mark) => mark.key), owed: owedOf(state).filter((one) => one.keys.some((key) => keys.includes(key))) };
      if (answer.length) state.owed = owePeople(episode, state, answer, ready.map((take) => take.key), new Date().toISOString());
      state.marksHeard = [...new Set([...heardMarks(state), ...marks.map((mark) => mark.key)])];
      saveState(episode, state);
      // The capture service may hold a wake for the same takes (the seat was busy when it was handed): this
      // listener answers them, so that wake is withdrawn.
      try {
        const withdrawn = withdrawWake(episode, { takes: ready.map((take) => take.takeId), marks: marks.map((mark) => mark.id) });
        if (withdrawn?.error) console.error(`mia-listen: the capture service handed tide a wake for this (job ${withdrawn.job}) and it could not be withdrawn: ${withdrawn.error}. If it is typed into this seat, it is the same take: answer it once.`);
      } catch { /* the wake is the listener's, whatever the capture service holds */ }
      const answering = {
        state: "answering",
        takes: [...new Set(answer.map((take) => take.takeId))],
        ...(marks.length ? { marks: [...new Set(marks.map((mark) => mark.id))] } : {}),
        since: listeningSince,
      };
      writeBeat(episode, { ...answering, giving: giver });
      const canvas = await canvasContext(process.env, { skip: marks.map((mark) => mark.id), episode: episode.root, marksOnly: !answer.length });
      // The seat's participation names its exchange line, which keep-posted reads for what was already said.
      const participation = await seatParticipation(episode);
      const keeping = startKeepPosted(episode, answer, participation);
      const nextAct = {};
      for (const take of answer) nextAct[take.takeId] = await nextActLines(episode, take, canvas);
      // The seat heard these takes: their lines go into its exchange before the wake names it (spec D3).
      if (answer.length) {
        const keptLine = await keepInExchange(episode, (p) => takeLines(episode, answer.map((take) => take.takeId), p, "listener", scan), { seat: participation });
        if (keptLine) console.error(keptLine);
      }
      // The person recorded, so what they left in this seat's input box is written: it goes in with the take.
      const box = await sendNow({ pane: process.env.TMUX_PANE });
      const keepPosted = await keeping;
      landTakes(episode, [...answer, ...folded.map((start) => start.take)]);
      try {
        await writeOut(formatWake(episode, answer, { marks, canvas, nextAct, keepPosted, participation, folded, late, box }));
      } catch (error) {
        console.error(`mia-listen: the wake could not be written, so what it carried is unheard again: ${message(error)}`);
        return EXIT_UNDELIVERED;
      }
      woke = true;
      wakeIsOut(episode);
      writeBeat(episode, answering);
      return 0;
    }
    // Events come after people: only when no take waits, settles or is being written down, and no mark. Their wake leaves no beat, so a take
    // recorded before the seat listens again is given to it by the capture service.
    if (!unsettled && !marks.length && !spokenLately(episode, scan)) {
      let told = [];
      let wake = () => "";
      try {
        const { events, problems } = waitingEvents(episode);
        for (const problem of problems) if (!saidOfEvents.has(problem)) console.error(`mia-listen: ${problem}`);
        saidOfEvents = new Set(problems);
        if (settled(events)) {
          const batch = events.slice(0, TOLD_AT_ONCE);
          const people = peopleOf(episode);
          const words = { label: episodeLabel(episode), person: people.length ? namesOf(people) : Person(), script: SCRIPT, more: events.length - batch.length, now: Date.now() };
          wake = (some) => formatEvents(episode, some, words);
          const keep = (some) => { try { keepLastWake(episode, wake(some)); } catch (error) { console.error(`mia-listen: this wake is not kept for later: ${message(error)}`); } };
          keep(batch);
          told = markHeard(episode, batch);
          if (told.length && told.length < batch.length) keep(told);
        }
      } catch (error) {
        const problem = `events not read: ${message(error)}`;
        if (problem !== lastEventProblem) console.error(`mia-listen: ${problem}`);
        lastEventProblem = problem;
      }
      if (told.length) {
        try {
          await writeOut(wake(told));
          return 0;
        } catch (error) {
          putBack(episode, told);
          console.error(`mia-listen: the wake could not be written, so ${told.length === 1 ? "its event waits" : `its ${told.length} events wait`} again: ${message(error)}`);
          return EXIT_UNDELIVERED;
        }
      }
    }
    if (Date.now() >= deadline) {
      console.log(`mia-listen: no new take in ${args.timeout}s on ${episodeLabel(episode)}`);
      return EXIT_TIMEOUT;
    }
    await sleep(settling.size ? Math.min(intervalMs, STABILITY_POLL_MS) : intervalMs);
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(SCRIPT)) {
  main().then((code) => { process.exitCode = code; }, (error) => {
    console.error(`mia-listen: ${error instanceof Error ? error.stack : String(error)}`);
    process.exitCode = 1;
  });
}
