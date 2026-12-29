#!/usr/bin/env node
// phone-capture — record on the iPhone, land the take in a Chronicle episode on gaia.
//
// The phone records in Safari (MediaRecorder, audio/mp4) and uploads the bytes.
// Everything after the upload is @miadi/capture-service over its file-import
// driver: the take becomes durable in the take library, Groq transcribes it, and
// `assign` binds it to the episode through @miadi/episode-capture as a
// miadi.episode-capture.v1 bundle. The mia-episode-companion listener validates
// exactly that bundle and wakes Mia in the Claude session listening there.
//
// Binds to loopback. `tailscale serve` fronts it with HTTPS, which Safari needs
// before it will open the microphone, and keeps it on the tailnet.

import { execFile, execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import {
  appendFileSync, closeSync, createReadStream, createWriteStream, existsSync, linkSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, realpathSync, renameSync, rmSync, statSync, writeFileSync,
} from "node:fs";
import { copyFile, rm } from "node:fs/promises";
import { promisify } from "node:util";
import { createServer } from "node:http";
import { homedir, hostname, tmpdir, userInfo } from "node:os";
import { basename, dirname, extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { Readable } from "node:stream";
import { tlidOf } from "@miadi/capture";
import { MAX_SOUND_BYTES, sayExtras, SOUND_TYPES, soundType } from "@miadi/companion-message";
import { addTranscript, announceMessage, DRAFT_ID, messageHandler, MessageDrafts, MessageRefusal, pictureHeaders, readTakeMessage, takePicture, takeSound } from "@miadi/companion-message/node";
import { buildOnDisk } from "./build.mjs";
import { startCompanion, startState } from "./companion-start.mjs";
import { startsElsewhere } from "./account-start.mjs";
import { startConversation } from "./conversations.mjs";
import { ceremonyBlock, ceremonyRoom, inRootCeremony, withdrawnIn } from "./ceremony.mjs";
import { CONVERSATION_FILE, ceremonyAbout, ceremonyCircle, folderOf, homeId, listCompositions, listConversations, parseComposition, parsePlace, peopleIn, placeKey, readComposition, readConversation, rootCeremony, STUDIO } from "../scripts/companion-place.mjs";
import { ceremonyDrawings, ceremonyOf, drawingHomes, drawingsPage } from "../scripts/companion-drawings.mjs";
import { companionById, companionsFor, DEFAULT_COMPANION } from "../scripts/companions.mjs";
import { takesAnswered } from "../scripts/companion-exchange.mjs";
import { landFiles, takeRecords } from "../scripts/land-files.mjs";
import { accountsDir, announceService, answeredBy, beginsIn, hasEnded, myAccount, ownAccount, runs } from "../scripts/companion-account.mjs";
import { clean } from "../scripts/companion-events.mjs";
import { companionSeen, seatSeen, wakeAnswered } from "../scripts/companion-wake.mjs";
import { actorOf, miadiPeople, requester, speakerOf } from "../scripts/who-spoke.mjs";
import { miadiAccess, permissionsFor, seatOpens } from "./miadi-access.mjs";
import { askerOf, inviteOf, shownTo, sinceOf } from "./readers.mjs";
import { agreements, identityDir, miadiAgreement, wayBack } from "./shared-creation.mjs";
import { cardKey, fileAnswer, isSound, pieceOf, sameWho, sharingRecords } from "./card-files.mjs";
import { personAt, sentFrom } from "./touch.mjs";
import { mayUnpin, MESSAGE, messageOf, pinRecords } from "./pins.mjs";
import { miadiHasAddress, miadiMail, nextFor, notice, tellRecords } from "./tell.mjs";
import { failureOf, pieceFailures } from "./piece-failures.mjs";
import { beatAsked, beatFinder } from "./beat.mjs";
import { beatShown, isClick } from "../scripts/beat-beside.mjs";
import {
  CaptureService,
  ConcatSegmentJoiner,
  FileImportDriver,
  GROQ_TRANSCRIPTIONS_URL,
  GROQ_TRANSLATIONS_URL,
  GroqTranscriber,
  mimeOf,
  resolveConfig,
  sendJson,
  serveFileRanged,
} from "@miadi/capture-service";

const HERE = fileURLToPath(new URL(".", import.meta.url));
const BUILD = buildOnDisk(HERE); // the code this process is running
const MAX_BYTES = 200 * 1024 * 1024;
const EPISODE_NAME = /^\d{4}-\d{2}-\d{2}-episode-(\d+)-[a-z0-9-]+$/;
// Only containers the Chronicle already gitignores may enter a bundle
// (episodes/CLAUDE.md: raw captures never enter history). iPhone Safari records
// audio/mp4, which lands as .m4a.
const EXTENSIONS = { "audio/mp4": "m4a", "audio/x-m4a": "m4a", "audio/wav": "wav", "audio/x-wav": "wav" };
// A sound file the person made elsewhere is kept as they gave it, so it may be any container a message takes. The
// chronicle ignores the others too, since 2026-12-28 (jgwill/miadi-orchestration-kit#390).
const TAKE_AUDIO = /^\d{12}\.(?:m4a|mp3|wav|ogg|webm)$/;
const MEASURE_FILE_MS = 5 * 60_000; // ffmpeg reads a file of many hours to its end

// A take is uploaded in parts while it records, so a recorder that fails on the phone
// loses at most the last seconds. The person, Episode 120, 2026-10-12: "as soon as I'm
// recording something longer ... when you press stop it just says recording fail and
// that's it. You lose everything." A part nobody finishes becomes a take on its own.
const RECORDING_ID = /^[A-Za-z0-9-]{8,64}$/;
const PART_STALE_MS = 3 * 60 * 1000;
// The person paused: the phone may be locked or in a pocket, and the recording is not over.
const PAUSED_STALE_MS = 60 * 60 * 1000;
const RECOVER_EVERY_MS = 60 * 1000;
// A recording gaia holds and could not store this many times is tried again this often, and once after each start.
const TRIES_AT_ONCE = 3;
const TRY_AGAIN_MS = 60 * 60 * 1000;
// Pictures and typed words no recording took with it are deleted after this long.
const MESSAGE_KEEP_MS = 30 * 24 * 60 * 60 * 1000;
// The control the page loads, as the package ships it.
const MESSAGE_LIB = fileURLToPath(new URL(".", import.meta.resolve("@miadi/companion-message")));
const MAX_DIAGNOSTIC_CHARS = 4000;
const execFileAsync = promisify(execFile);

// A take stored without its transcript is tried again by gaia, with a pause before each try, and the
// person can ask for it on the page. Episode 587, take 261210220649: take 261210215324 was recovered
// from its parts without words, nothing said why, and nothing tried again until Mia ran it by hand.
// The reason is kept beside the take, where the page and the listener read it.
const TRANSCRIPT_RETRY_MS = [60_000, 5 * 60_000, 15 * 60_000];
// Those pauses are for a recording the service refused. When the service itself was not reached, gaia looks for it this
// often, which costs one empty request, and asks as soon as it answers. Episode 598, take 261224170754: gaia had its
// internet back at 17:18, its next try was at 17:31, and the person had to press Retry transcription.
const LOOK_EVERY_MS = 15_000;
// A service that answers and is lost while it is asked is asked again after the first pause, this many times: each one
// sends the whole sound again.
const LOST_TRIES = 10;
// A service that has reached its limit takes the recording later. gaia waits what the service asks, and at least these
// pauses, the last one over and over, until LIMIT_FOR_MS after the first such refusal. The limit on a day's seconds of
// sound is counted over 24 hours. Episode 598, take 261224215530: refused four times in 22 minutes, then left four hours
// without words, because these refusals used up the three tries above.
const LIMIT_RETRY_MS = [60_000, 5 * 60_000, 15 * 60_000, 30 * 60_000, 60 * 60_000];
const LIMIT_FOR_MS = 48 * 60 * 60_000;
// What a refusal for a limit asks to wait, in ms (0 when it names no time), or null when it is another refusal.
export function limitAsks(error) {
  const text = String(error?.message ?? error ?? "");
  if (Number(error?.status) !== 429 && !/\(429\)|rate_limit_exceeded/.test(text)) return null;
  const said = /try again in ((?:\d+(?:\.\d+)?(?:ms|h|m|s))+)/i.exec(text)?.[1] ?? "";
  let ms = 0;
  for (const [, count, unit] of said.matchAll(/(\d+(?:\.\d+)?)(ms|h|m|s)/gi)) ms += Number(count) * { ms: 1, s: 1000, m: 60_000, h: 3_600_000 }[unit.toLowerCase()];
  return Math.ceil(ms);
}
const unreached = (error) => error?.name === "TimeoutError" || /^(fetch failed|terminated)$/.test(error?.message ?? "");
const TRANSCRIPT_ERROR = "transcript-error.json";
// A take gaia recovered from parts says so, with when the last part reached it, so a missing end is
// never silent. When the phone later sends the whole recording, each of the two takes names the other.
const RECOVERED = "recovery.json";

// What a page saw go wrong in a recording gaia holds nothing of: one line each, where whoever looks for a lost
// recording finds it. On 2026-12-28 a recording of 134 seconds gave no byte, and only the service's journal knew.
const DIAGNOSTICS = "diagnostics.jsonl";
const MAX_DIAGNOSTICS_BYTES = 2 * 1024 * 1024;

/** What a file of sound is, by its first bytes, or null. */
function soundTypeOf(path) {
  const head = Buffer.alloc(16), file = openSync(path, "r");
  try { return soundType(head.subarray(0, readSync(file, head))); } finally { closeSync(file); }
}

/** What the person's device calls a file, without the folder it was in. */
const fileName = (name) => basename(String(name ?? "").replace(/\\/g, "/")).replace(/[\u0000-\u001f]/g, "").trim().slice(0, 120);

async function readBody(req, limit) {
  const pieces = [];
  let bytes = 0;
  for await (const chunk of req) {
    bytes += chunk.length;
    if (bytes > limit) throw new Refusal(413, `a part is limited to ${limit / 1024 / 1024} MB`);
    pieces.push(chunk);
  }
  return Buffer.concat(pieces);
}

// Safari's recorder writes fragmented MP4 one slice at a time. Copy the fragments into a
// plain .m4a so every reader takes it; when ffmpeg is missing or refuses, keep the bytes.
async function playable(partFile, extension) {
  const out = partFile.replace(/\.part$/, `.${extension}`);
  if (extension === "m4a") {
    try {
      await execFileAsync("ffmpeg", ["-loglevel", "error", "-y", "-i", partFile, "-c", "copy", "-movflags", "+faststart", out], { timeout: 120_000 });
      return out;
    } catch (_) { /* fall through to a plain copy */ }
  }
  await copyFile(partFile, out);
  return out;
}

// Whether `file` holds, from its first byte, all of the shorter `start`.
function beginsWith(file, start) {
  const files = [openSync(file, "r"), openSync(start, "r")];
  const [held, wanted] = [Buffer.alloc(1024 * 1024), Buffer.alloc(1024 * 1024)];
  try {
    for (;;) {
      const bytes = readSync(files[1], wanted);
      if (!bytes) return true;
      let read = 0;
      for (let more; read < bytes && (more = readSync(files[0], held, read, bytes - read, null)); read += more);
      if (read < bytes || held.compare(wanted, 0, bytes, 0, bytes)) return false;
    }
  } finally {
    files.forEach(closeSync);
  }
}

class Refusal extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function listEpisodes(chronicleRoot) {
  return readdirSync(chronicleRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && EPISODE_NAME.test(entry.name))
    .filter((entry) => existsSync(join(chronicleRoot, entry.name, "episode.yaml")))
    .map((entry) => ({ path: entry.name, number: Number(entry.name.match(EPISODE_NAME)[1]) }))
    // Every episode that can receive a take, highest number first. A cap of 80 once hid
    // everything below Episode 120, including the one the person wanted. A folder without
    // episode.yaml is not listed, because a take cannot be stored there.
    .sort((a, b) => b.number - a.number || b.path.localeCompare(a.path));
}

// The folder of a place: an episode's, a composition's, or that of one of their further conversations, named
// by its path under the chronicle root (scripts/companion-place.mjs).
function episodeDir(chronicleRoot, episode) {
  if (parsePlace(episode)) {
    episodeDir(chronicleRoot, homeId(episode));
    const dir = folderOf(chronicleRoot, episode);
    if (!readConversation(dir)) throw new Refusal(404, `no such conversation: ${episode}`);
    return dir;
  }
  if (parseComposition(episode)) {
    const dir = folderOf(chronicleRoot, episode);
    if (!readComposition(dir)) throw new Refusal(404, `no such composition: ${episode}`);
    return dir;
  }
  if (typeof episode !== "string" || !EPISODE_NAME.test(episode)) throw new Refusal(400, "choose an episode");
  const dir = resolve(chronicleRoot, episode);
  if (!dir.startsWith(resolve(chronicleRoot) + sep) || !existsSync(join(dir, "episode.yaml"))) {
    throw new Refusal(404, `no such episode: ${episode}`);
  }
  return dir;
}

// The folder a take or a reply goes to. A composition has no conversation of its own, so nothing is said to
// it before one is started.
function talkDir(chronicleRoot, episode) {
  const dir = episodeDir(chronicleRoot, episode);
  if (parseComposition(episode)) throw new Refusal(400, "start a conversation about this composition first");
  return dir;
}

// A take recorded about a composition is registered on the wheel with its composition, <shelf>/<slug>, and no
// episode: the capture service knows its folder by the studio's path.
export class StudioRegistry {
  constructor(inner) { this.inner = inner; }
  register(record) {
    const place = parsePlace(record?.episode_path);
    if (!place?.composition) return this.inner.register(record);
    const { episode_path: path, uri, ...rest } = record;
    return this.inner.register({
      ...rest, composition: `${place.shelf}/${place.slug}`,
      uri: typeof uri === "string" ? uri.replace(`miadi-chronicle:${STUDIO}/`, `${STUDIO}:`) : uri,
    });
  }
}

async function receive(req, uploadsDir, extension, coming = () => {}, limit = MAX_BYTES) {
  mkdirSync(uploadsDir, { recursive: true });
  const path = join(uploadsDir, `${randomUUID()}.${extension}`);
  const out = createWriteStream(path, { mode: 0o600 });
  let bytes = 0;
  try {
    for await (const chunk of req) {
      bytes += chunk.length;
      if (bytes > limit) throw new Refusal(413, `a take is limited to ${limit / 1024 / 1024} MB`);
      coming(bytes);
      if (!out.write(chunk)) await new Promise((done) => out.once("drain", done));
    }
    await new Promise((done, fail) => out.end((error) => (error ? fail(error) : done())));
  } catch (error) {
    out.destroy();
    await rm(path, { force: true });
    throw error;
  }
  if (bytes === 0) {
    await rm(path, { force: true });
    throw new Refusal(400, "the recording arrived empty");
  }
  return { path, bytes };
}

// The person speaks English to Mia (his word, 2026-09-21), so English is assumed.
// capture-service writes one transcript per sidecar field, named by language: spoken
// English would otherwise come out as two outputs both named transcription_<take>_EN.txt,
// the second overwriting the first and breaking its receipt. Spoken English is returned
// as the English text alone. Any other language keeps its original plus the translation.
export class SpokenLanguageTranscriber {
  constructor(inner, language) {
    this.inner = inner;
    this.language = language;
    this.name = `${inner.name}+spoken-${language}`;
  }

  async transcribe(filepath, filename, options = {}) {
    const language = options.language ?? this.language;
    const result = await this.inner.transcribe(filepath, filename, { language });
    if (language !== "en") return result;
    return { ...result, language: "en", transcription: "", translation: String(result.transcription ?? "").trim() ? result.transcription : result.translation };
  }
}

// Groq is asked twice for a recording: for its words, then for their translation into English. Spoken English needs the
// first only, and its second answer was thrown away. Each call counts against the service's limits (1,800 seconds of
// sound an hour, 7,200 a day), so every recording cost twice its length, and a six-minute one was refused on its second
// call at each try (Episode 598, take 261225114931). The translation is asked when the first answer holds no words.
export class OneCallForEnglish extends GroqTranscriber {
  async transcribe(filepath, filename, options = {}) {
    if ((options.language ?? this.defaultLanguage) !== "en") return super.transcribe(filepath, filename, options);
    let said = "";
    const fetchImpl = async (url, init) => {
      if (url === GROQ_TRANSLATIONS_URL && said) return new Response(JSON.stringify({ text: "" }));
      const answer = await this.fetchImpl(url, init);
      if (url === GROQ_TRANSCRIPTIONS_URL && answer.ok) said = String((await answer.clone().json().catch(() => null))?.text ?? "").trim();
      return answer;
    };
    return new GroqTranscriber({ keyProvider: this.keyProvider, fetchImpl, defaultLanguage: "en", timeoutMs: this.timeoutMs }).transcribe(filepath, filename, { language: "en" });
  }
}

// Whisper drops the last words when speech runs to the very end of the file. The person, Episode
// 295, 2026-10-21: "if I press stop right after finish talking we lose 10 seconds". The audio
// held every second; the transcript stopped at "when the". The transcriber hears a copy with
// silence after it, and the take keeps its own bytes. When ffmpeg is missing or refuses, it
// hears the take as it is.
const TRAILING_SILENCE_S = 3;
export class TrailingSilenceTranscriber {
  constructor(inner, seconds = TRAILING_SILENCE_S) {
    this.inner = inner;
    this.seconds = seconds;
    this.name = `${inner.name}+silence-${seconds}s`;
  }

  async transcribe(filepath, filename, options = {}) {
    const padded = join(tmpdir(), `phone-capture-${randomUUID()}.m4a`);
    try {
      await execFileAsync("ffmpeg", ["-loglevel", "error", "-y", "-i", filepath, "-af", `apad=pad_dur=${this.seconds}`,
        "-ac", "1", "-ar", "16000", "-c:a", "aac", "-b:a", "64k", padded], { timeout: 120_000 });
    } catch (_) {
      await rm(padded, { force: true });
      return this.inner.transcribe(filepath, filename, options);
    }
    try {
      return await this.inner.transcribe(padded, filename.replace(/\.[^.]+$/, "") + ".m4a", options);
    } finally {
      await rm(padded, { force: true });
    }
  }
}

// ---------- a recording without sound ----------
// Jerry, Episode 598, 2026-12-25: two recordings of 27 and 18 seconds came from an iPhone whose microphone gave nothing,
// with a loudest point of -78 dB. The words service writes "you" or "Thank you" for such a sound, and the person learned
// it from the companion's answer, minutes later. A phone's microphone in a quiet room stays above this line.
const SILENT_BELOW_DB = -70;

/** The loudest point of a recording in dB and its length in seconds: { peak, seconds }, peak null when ffmpeg cannot say. */
export async function loudestOf(filepath, timeout = 60_000) {
  try {
    const { stderr } = await execFileAsync("ffmpeg", ["-hide_banner", "-i", filepath, "-map", "0:a:0", "-af", "volumedetect", "-f", "null", "-"], { timeout, maxBuffer: 8 * 1024 * 1024 });
    const peak = /max_volume: (-?[\d.]+|-inf) dB/.exec(stderr)?.[1];
    const [, h, m, s] = [...stderr.matchAll(/time=(\d+):(\d+):([\d.]+)/g)].at(-1) ?? [];
    return { peak: peak === undefined ? null : peak === "-inf" ? -Infinity : Number(peak), seconds: s === undefined ? 0 : Number(h) * 3600 + Number(m) * 60 + Number(s) };
  } catch (_) {
    return { peak: null, seconds: 0 };
  }
}
const withoutSound = ({ peak }) => peak !== null && peak < SILENT_BELOW_DB;

let measures = null; // whether this host has ffmpeg, asked once
const canMeasure = () => (measures ??= execFileAsync("ffmpeg", ["-version"], { timeout: 10_000 }).then(() => true, () => false));

/**
 * How long a sound file lasts, or a refusal in words for one that holds nothing to hear: a picture named .mp3, a film
 * without sound, a recording of silence. A host that cannot measure takes the file as it is.
 */
export async function soundFile(path) {
  if (!(await canMeasure())) return {};
  const heard = await loudestOf(path, MEASURE_FILE_MS);
  if (heard.peak === null) throw new MessageRefusal(415, "gaia finds no sound it can read in this file");
  if (withoutSound(heard)) throw new MessageRefusal(422, `this file holds ${Math.max(1, Math.round(heard.seconds))} seconds without sound`);
  return { seconds: Math.round(heard.seconds * 10) / 10 };
}

// A take without sound says so, and no service guesses words for it.
export class SoundCheckTranscriber {
  constructor(inner, measure = loudestOf) {
    this.inner = inner;
    this.measure = measure;
    this.name = inner.name;
  }

  async transcribe(filepath, filename, options = {}) {
    const heard = await this.measure(filepath);
    if (!withoutSound(heard)) return this.inner.transcribe(filepath, filename, options);
    const words = `(${Math.max(1, Math.round(heard.seconds))} seconds without sound: the microphone of this phone gave nothing.)`;
    return { transcription: words, translation: words, model: "none", language: "en" };
  }
}

// ---------- replies ----------
// Mia posts her return here (mia-listen.mjs reply), and the page shows it beside the take.
// One append-only JSONL per episode, with a voice sidecar per reply once it has been heard.

const MAX_REPLY_CHARS = 20_000;

// mia-listen writes a heartbeat per episode (listenerOf in mia-listen.mjs holds the same
// rules). The page asks for it, so the person can see who is in the room: a seat listening,
// a seat answering a take, a seat that has just answered and is re-arming, or nobody.
const LISTENER_STALE_MS = 120_000;
const ANSWERING_STALE_MS = 15 * 60 * 1000;
const AWAY = Object.freeze({ state: "away" });

// A seat woken by a mark on the episode's drawings (smcraft Spec 83) names the marks it is
// answering, so a page can say "Mia is answering your mark".
const MARK_ID = /^m-[0-9a-z]{1,40}$/;

export function listenerState(dir, episode) {
  try {
    const beat = JSON.parse(readFileSync(join(dir, `${placeKey(episode)}.listening.json`), "utf8"));
    const age = Date.now() - Date.parse(beat.at);
    const takes = Array.isArray(beat.takes) ? beat.takes.filter((take) => /^\d{12}$/.test(take)) : [];
    const marks = Array.isArray(beat.marks) ? beat.marks.filter((id) => typeof id === "string" && MARK_ID.test(id)).slice(0, 40) : [];
    if (beat.state === "answering") return age > ANSWERING_STALE_MS || (beat.giving && hasEnded(beat.giving)) ? AWAY : { state: "answering", takes, marks };
    if (age > LISTENER_STALE_MS) return AWAY;
    if (beat.state === "answered") return { state: "answered", takes, marks };
    return runs(beat.pid) ? { state: "listening" } : AWAY;
  } catch {
    return AWAY;
  }
}

// The page says when the person is recording, so a reply that lands then waits in silence
// and the seat that posts it is told. On 2026-10-08 (Episode 339) a reply started playing
// in the middle of a take and cut it. Held in memory and kept alive by the page's
// heartbeat: a page that goes quiet stops counting as recording.
const RECORDING_STALE_MS = 45_000;

// The conversation, one thread: the person's takes and Mia's replies in the order they
// happened. A sent take used to hide every earlier reply (the person, 2026-10-08).
const THREAD_LIMIT = 40;
const AROUND = 10; // the messages from before the one a link names, which come with it
const TAKE_ID = /^\d{12}$/;

// Nothing was recorded: the person wrote it, and it is no recording that is broken or still on its way.
const isWritten = (message) => Boolean(message?.payload.text) && !message.payload.voice;

// A sound file of a message, as the page draws it: what it is called, how long it lasts, and what is heard in it.
function soundShown(folder, { path, type, name, seconds, transcript, transcript_error: error }) {
  let words = "";
  try { if (transcript) words = readFileSync(join(folder, transcript.path), "utf8").trim(); } catch { /* the file is played all the same */ }
  return { file: basename(path), type, ...(name ? { name } : {}), ...(seconds ? { seconds } : {}), ...(words ? { words } : {}), ...(!words && error ? { error } : {}) };
}

function listTakes(dir) {
  const captures = join(dir, "captures");
  if (!existsSync(captures)) return [];
  const people = peopleIn(dir);
  return readdirSync(captures, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && TAKE_ID.test(entry.name))
    .map((entry) => {
      const take = entry.name;
      const folder = join(captures, take);
      let at = "", ceremony = "";
      try {
        const capture = JSON.parse(readFileSync(join(folder, "capture.json"), "utf8"));
        at = capture.storedAt || "";
        if (typeof capture.ceremony?.id === "string") ceremony = capture.ceremony.id; // recorded for this ceremony
      } catch {}
      let text = "";
      try { text = readFileSync(join(folder, `transcription_${take}_EN.txt`), "utf8").trim(); } catch {}
      // Why a take has no words yet, and when gaia tries again.
      let transcriptError = null;
      if (!text) {
        try {
          const kept = JSON.parse(readFileSync(join(folder, TRANSCRIPT_ERROR), "utf8"));
          transcriptError = {
            error: String(kept.error ?? "").slice(0, 500), at: String(kept.at ?? ""),
            attempts: Number.isInteger(kept.attempts) ? kept.attempts : 1, nextAt: typeof kept.nextAt === "string" ? kept.nextAt : null,
            ...(kept.unreached === true ? { unreached: true } : {}), ...(kept.limited === true ? { limited: true } : {}),
          };
        } catch {}
      }
      let recovered = null;
      try {
        const seen = JSON.parse(readFileSync(join(folder, RECOVERED), "utf8"));
        recovered = {
          lastPartAt: String(seen.lastPartAt ?? ""), bytes: Number(seen.bytes) || 0,
          supersededBy: TAKE_ID.test(String(seen.supersededBy ?? "")) ? seen.supersededBy : null,
          supersedes: TAKE_ID.test(String(seen.supersedes ?? "")) ? seen.supersedes : null,
        };
      } catch {}
      let canvas = null;
      try {
        const seen = JSON.parse(readFileSync(join(folder, "canvas.json"), "utf8"));
        canvas = { doc: seen.doc ?? null, kind: seen.kind ?? null, focus: seen.focus ?? null };
        // The step on the board while he spoke (a tour, or one of Mia's replies walking it).
        if (seen.step && typeof seen.step === "object") {
          canvas.step = {
            ...(typeof seen.step.title === "string" ? { title: seen.step.title.slice(0, 200) } : {}),
            ...(Number.isInteger(seen.step.index) ? { index: seen.step.index } : {}),
            ...(Number.isInteger(seen.step.count) ? { count: seen.step.count } : {}),
          };
        }
      } catch {}
      const event = readTakeMessage(folder), sent = event?.payload;
      // Written, with nothing recorded: the typed words are what was said, and the message names its ceremony itself.
      const written = !at && isWritten(event);
      if (written) {
        at = event.occurred_at;
        text = sent.text;
        if (dir.endsWith(`${sep}${sent.room.episode}`)) ceremony = sent.room.ceremony ?? "";
      }
      const typed = written ? "" : sent?.text ?? "";
      const message = sent && (typed || sent.pictures.length || sent.sounds.length)
        ? {
          text: typed, pictures: sent.pictures.map((p) => ({ file: basename(p.path), type: p.type, ...(p.name ? { name: p.name } : {}) })),
          ...(sent.sounds.length ? { sounds: sent.sounds.map((sound) => soundShown(folder, sound)) } : {}),
        }
        : null;
      const speaker = speakerOf(dir, take, { people }), beat = beatShown(folder, take);
      return {
        kind: "take", take, at: at || statSync(folder).mtime.toISOString(), text, ...(speaker ? { speaker } : {}), ...(canvas ? { canvas } : {}), ...(message ? { message } : {}),
        ...(written ? { written: true } : {}), ...(sent?.voice?.file ? { file: sent.voice.file.name || "a sound file" } : {}),
        ...(transcriptError ? { transcriptError } : {}), ...(recovered ? { recovered } : {}), ...(ceremony ? { ceremony } : {}), ...(beat ? { beat } : {}),
      };
    });
}

// Who spoke, for the page that asks: `by: { name, you? }` on each take whose recorder is known, and `several` when
// somebody other than the reader speaks there. A login leaves the service only where no name is known for it.
// `whose`: for a reader who is a guest, the person a take is from when nothing recorded who spoke it, "" when that is
// not known either. The host's person reads such a take as their own.
function saidBy(items, viewer, whose = null) {
  const mine = (speaker) => Boolean(viewer.login) && (viewer.logins ?? [viewer.login]).some((one) => speaker.login.toLowerCase() === one.toLowerCase());
  const older = (item) => whose !== null && item.kind === "take" && !item.speaker;
  const several = items.some((item) => (item.speaker ? !mine(item.speaker) : older(item)));
  const named = (speaker) => ({ name: speaker.name, ...(mine(speaker) ? { you: true } : {}) });
  const spoke = new Map(items.filter((item) => item.kind === "take" && item.speaker?.login).map((item) => [item.take, item.speaker]));
  return {
    several,
    // A take says who spoke it, and a reply whom it answers: the person of the take it answers.
    show: ({ speaker, ...item }) => (speaker ? { ...item, by: named(speaker) }
      : older(item) ? { ...item, ...(whose ? { by: { name: whose } } : {}) }
      : item.kind === "reply" && spoke.has(item.take) ? { ...item, to: named(spoke.get(item.take)) } : item),
  };
}

// ---------- marks (smcraft Spec 83) ----------
// The person marks the episode's drawings on his stateloom canvas or in the room: elements or
// an area, a few words, a thread of replies. The hub keeps them beside each drawing as
// `<name>.<smdf|erdf|sqdf|dmdf>.marks.json`. On 2026-10-20 he held a seven-mark conversation on
// Episode 550's drawings, and this page said nothing had been said (lane U, U1 and U14).
// The rules mirror readMark and the scan depth of ../scripts/mia-listen.mjs; every read is
// defensive, and a sidecar that does not parse is skipped.
//
// The thread carries marks only when asked (`include=marks`): a reader built before kind
// "mark" existed may draw it wrong. The stateloom Talk dock renders every item that is not
// a take as one of Mia's replies, with a play button and thumbs.
const MARKS_SIDECAR = /\.(smdf|erdf|sqdf|dmdf)\.marks\.json$/i;
const DRAWINGS_DEPTH = 3;
const MARK_LIMIT = 40;
const MARK_TEXT_CHARS = 4000;
const MARK_REPLIES = 50;
const MARK_STATUSES = ["open", "answered", "resolved"];
const DRAWING_READ_BYTES = 4 * 1024 * 1024;

const clipText = (value, max = MARK_TEXT_CHARS) => (typeof value === "string" ? value.trim().slice(0, max) : "");
const isoOrEmpty = (value) => (typeof value === "string" && !Number.isNaN(Date.parse(value)) ? value.slice(0, 40) : "");

function markAuthorOf(value) {
  const o = value && typeof value === "object" ? value : {};
  const role = o.role === "agent" ? "agent" : "person";
  return { name: clipText(o.name, 120) || clipText(o.id, 120) || (role === "agent" ? "agent" : "someone"), role };
}

function markRegionOf(value) {
  if (!value || typeof value !== "object") return null;
  const box = {};
  for (const key of ["x", "y", "width", "height"]) {
    if (typeof value[key] !== "number" || !Number.isFinite(value[key])) return null;
    box[key] = value[key];
  }
  return box.width > 0 && box.height > 0 ? box : null;
}

// Sidecars under a folder of drawings, the episode's diagrams/ or a ceremony's, at most three folders down.
function markSidecars(drawings) {
  const found = [];
  const walk = (dir, depth) => {
    let entries;
    try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      if (entry.name.startsWith(".") || entry.name === "node_modules") continue;
      const path = join(dir, entry.name);
      if (entry.isDirectory()) { if (depth > 0) walk(path, depth - 1); } else if (MARKS_SIDECAR.test(entry.name)) found.push(path);
    }
  };
  walk(drawings, DRAWINGS_DEPTH);
  return found.sort();
}

// The drawing's own name (settings.name; a state machine keeps it under stateMachine).
function drawingTitle(doc) {
  try {
    if (statSync(doc).size > DRAWING_READ_BYTES) return "";
    const parsed = JSON.parse(readFileSync(doc, "utf8"));
    return clipText((parsed?.settings ?? parsed?.stateMachine?.settings)?.name, 200);
  } catch {
    return "";
  }
}

/** The marks on the episode's own drawings as thread items, the most recently active first, at most `limit`. Never throws. */
export const readEpisodeMarks = (episodeRoot, limit = MARK_LIMIT) => readMarksIn([{ root: episodeRoot, rel: "diagrams" }], { limit });

/**
 * The same, for the drawings of `homes` (`drawingHomes`, ../scripts/companion-drawings.mjs), keeping the marks `mine`
 * answers for. A mark on a ceremony's drawing carries `open`, the page that shows it (`room` is Miadi's address):
 * the loom does not open that drawing, and the episode's room does not hold it.
 */
export function readMarksIn(homes, { limit = MARK_LIMIT, room = "" } = {}) {
  const marks = [];
  for (const { sidecar, ceremony, mine } of homes.flatMap(({ root, rel, mine }) => markSidecars(join(root, rel)).map((sidecar) => ({ sidecar, ceremony: ceremonyOf(`${rel}/`), mine })))) {
    let parsed;
    try { parsed = JSON.parse(readFileSync(sidecar, "utf8")); } catch { continue; }
    const list = Array.isArray(parsed?.marks) ? parsed.marks : [];
    if (!list.length) continue;
    const doc = sidecar.replace(/\.marks\.json$/i, ".json");
    const title = drawingTitle(doc);
    let written = "";
    try { written = statSync(sidecar).mtime.toISOString(); } catch {}
    for (const raw of list) {
      if (!raw || typeof raw !== "object") continue;
      const id = typeof raw.id === "string" && raw.id.length <= 100 ? raw.id : "";
      const text = clipText(raw.text);
      if (!id || !text) continue;
      const replies = (Array.isArray(raw.replies) ? raw.replies : []).flatMap((reply) => {
        const said = clipText(reply?.text);
        return said ? [{ author: markAuthorOf(reply.author), text: said, at: isoOrEmpty(reply.at) }] : [];
      }).slice(-MARK_REPLIES);
      const at = isoOrEmpty(raw.at) || written;
      const lastAt = replies.reduce((latest, reply) => ((Date.parse(reply.at) || 0) > (Date.parse(latest) || 0) ? reply.at : latest), at);
      const region = markRegionOf(raw.region);
      if (mine && !mine({ ...raw, author: markAuthorOf(raw.author), at, replies })) continue;
      const page = ceremony ? drawingsPage(ceremony, basename(doc), { MIADI_URL_BASE_INTERNAL: room }) : "";
      marks.push({
        kind: "mark", id, doc, drawing: basename(doc), ...(title ? { title } : {}), ...(ceremony ? { ceremony } : {}), ...(page ? { open: `${page}&mark=${encodeURIComponent(id)}` } : {}),
        elements: (Array.isArray(raw.elements) ? raw.elements : []).filter((e) => typeof e === "string" && e).slice(0, 40).map((e) => e.slice(0, 200)),
        ...(region ? { region } : {}),
        text, author: markAuthorOf(raw.author), at, lastAt,
        status: MARK_STATUSES.includes(raw.status) ? raw.status : "open",
        replies,
      });
    }
  }
  return marks.sort((a, b) => (Date.parse(b.lastAt) || 0) - (Date.parse(a.lastAt) || 0)).slice(0, limit);
}

// Where the page's links lead: the stateloom loom that opens one drawing (`?doc=`), and the
// Miadi room of an episode (`/chronicle/<episode>#diagrams`). Empty means no link.
export function linkBase(value) {
  const base = String(value ?? "").trim().replace(/\/+$/, "");
  return /^https?:\/\/[^\s"'<>]+$/.test(base) ? base : "";
}

// The page's own address as a phone reaches it, or null. `tailscale serve` publishes the service at the https
// address its public base names. A loopback or plain-http base is not reachable from a phone.
function publicPage(publicBase) {
  let url;
  try {
    url = new URL(String(publicBase ?? "").trim());
  } catch {
    return null;
  }
  return url.protocol !== "https:" || ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ? null : url;
}

// The phone page's address for one episode, which a handoff carries to a phone as a QR code.
export function handoffLink(publicBase, episode) {
  const url = publicPage(publicBase);
  if (!url) return null;
  url.pathname = "/";
  url.search = "";
  url.hash = "";
  url.searchParams.set("episode", episode);
  return url.toString();
}

// The trading chart records spoken notes for labelled examples through /api/takes
// (jgwill/jgtsrc#190, 2026-10-09). It runs on another origin, so these may post.
const CORS_ORIGINS = (process.env.MIADI_PHONE_CAPTURE_CORS_ORIGINS || "https://trading.tail3b11eb.ts.net")
  .split(",").map((origin) => origin.trim()).filter(Boolean);
// A take may say what it is for. A labelling note belongs to its example on the chart,
// not to the conversation, so the listening seat is told not to answer it.
const PURPOSES = new Set(["labelling"]);

// Kept on the request: what a guest may do is read from the same body before the route reads it.
const BODY = Symbol("body");
async function readText(req, limit) {
  let body = "";
  for await (const chunk of req) {
    body += chunk;
    if (body.length > limit) throw new Refusal(413, "request body too large");
  }
  return body;
}
const FAILURE_BYTES = 2048; // a line of ./piece-failures.mjs is far shorter
async function readJson(req, limit = 256 * 1024) {
  if (req[BODY] !== undefined) return req[BODY];
  const body = await readText(req, limit);
  try {
    return (req[BODY] = JSON.parse(body || "{}"));
  } catch {
    throw new Refusal(400, "body is not JSON");
  }
}

// The voice layer refuses a voice whose origin cannot be answered. Checking the same
// rules here moves that refusal to the moment the reply is posted, where the seat can
// fix it. On 2026-09-29 a seat posted by hand with a composed { host, tmux } origin,
// the text reached the page, and every tap on Hear Mia ended in a player error.
export function originProblem(origin) {
  if (!origin || typeof origin !== "object") return "the reply carries no origin";
  const missing = ["user", "host", "cwd", "multiplexer"].filter((key) => typeof origin[key] !== "string" || !origin[key]);
  if (missing.length) return `origin is missing ${missing.join(", ")}`;
  if (origin.multiplexer === "tmux") return origin.session ? null : "a tmux origin needs its session";
  if (origin.multiplexer === "herdr") {
    const absent = ["session", "workspace", "pane"].filter((key) => !origin[key]);
    return absent.length ? `a herdr origin needs ${absent.join(", ")}` : null;
  }
  return `origin.multiplexer is "${origin.multiplexer}": the voice layer answers a tmux or herdr seat only`;
}

// tmux numbers its panes again when it restarts. The session-continuity restore resumes
// each Claude session in a new pane of the same named tmux session and writes where on
// the binding line (<root>/data/terminal_bindings.jsonl). A reply keeps the pane it was
// written from, so after a reboot it names a pane that is gone and the voice layer
// refuses it. On 2026-10-07 gaia rebooted: the seat that wrote ten replies from
// episode-339-mia-companion %85 on 2026-10-03 had been resumed in %19 of that session.
//
// The seat is followed only when the binding line shows the same Claude session: the
// named tmux session and pane find who wrote the reply, the session id finds where that
// writer is now, and the live panes confirm it. Without all three this returns null,
// the origin goes unchanged, and the voice layer gives its own reason.
export function followSeat(origin, { panes, bindings, self, at }) {
  if (origin?.multiplexer !== "tmux" || !origin.session || !origin.pane || !Array.isArray(panes)) return null;
  if (origin.host !== self.host || origin.user !== self.user) return null; // another host's panes are not these
  const live = (session, pane) => panes.some((p) => p.session === session && p.pane === pane);
  if (live(origin.session, origin.pane)) return null;
  const written = Date.parse(at);
  const writer = origin.occupantId || bindings.findLast((b) =>
    b.tmux?.session === origin.session && b.tmux?.pane_id === origin.pane && b.event !== "session.end"
    && !(Date.parse(b.at) > written))?.session_id;
  if (!writer) return null;
  const latest = bindings.findLast((b) => b.session_id === writer);
  if (!latest || latest.event === "session.end" || !live(latest.tmux?.session, latest.tmux?.pane_id)) return null;
  return { ...origin, session: latest.tmux.session, pane: latest.tmux.pane_id, occupantId: writer, observedAt: new Date().toISOString() };
}

// This host's live tmux panes, or null when no tmux server answers.
function tmuxPanes() {
  try {
    return execFileSync("tmux", ["list-panes", "-a", "-F", "#{session_name}\t#{pane_id}"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 3000 })
      .split("\n").filter(Boolean).map((line) => {
        const [session, pane] = line.split("\t");
        return { session, pane };
      });
  } catch {
    return null;
  }
}

// The binding line, rooted the way miadi-session-observability's hooks root it.
function bindingLine() {
  const root = process.env.CLAUDE_SESSIONDATA_ROOT || process.env.MIADI_SESSION_DIR || process.env.MIADI_SESSIONDATA_ROOT
    || process.env.SESSION_DATA_ROOT || "/src/_sessiondata";
  const file = join(root, "data", "terminal_bindings.jsonl");
  if (!existsSync(file)) return [];
  return readFileSync(file, "utf8").split("\n").filter(Boolean).flatMap((line) => {
    try { return [JSON.parse(line)]; } catch { return []; }
  });
}

const POST_WITH_MIA_LISTEN = "Post replies with `mia-listen.mjs reply`, which reads the seat's origin in the same invocation.";

// tailscale serve adds these to every request it forwards. A request without them came
// from a process on this host, which is the only place a reply may come from.
function fromThisHost(req) {
  return !req.headers["x-forwarded-for"] && !req.headers["tailscale-user-login"];
}

function readReplies(repliesDir, episode) {
  const file = join(repliesDir, `${placeKey(episode)}.jsonl`);
  if (!existsSync(file)) return [];
  return readFileSync(file, "utf8").split("\n").filter(Boolean).flatMap((line) => {
    try { return [JSON.parse(line)]; } catch { return []; }
  });
}

function findReply(repliesDir, id) {
  if (!/^[0-9a-f-]{36}$/.test(id) || !existsSync(repliesDir)) return null;
  for (const name of readdirSync(repliesDir).filter((file) => file.endsWith(".jsonl"))) {
    const found = readReplies(repliesDir, name.slice(0, -".jsonl".length)).find((reply) => reply.id === id);
    if (found) return found;
  }
  return null;
}

// The person's thumbs on her replies (Episode 120, 2026-10-12: "with your last message I would
// have really pressed a thumbs up"). One line per press, the latest counts. The text's hash
// lets a Jev run on the same words be matched to his judgment of them.
const FEEDBACK = new Set(["up", "down", ""]);

// Cards under a reply for what it names (a diagram, a review, an issue, a file in the
// episode). Few, short, and only links the person can open: the seat resolves them.
// The loop that made a reply (its Jev run, what was flagged, what the turn did), posted by
// mia-listen. A thumb on the reply becomes a ruling on that run in the decisions ledger, in
// lane-check's shape, so the thumbs calibrate the check (Episode 120, 2026-10-12).
function cleanLoop(loop) {
  if (!loop || typeof loop !== "object" || typeof loop.jev_record !== "string" || !/^[\w-]{8,64}$/.test(loop.jev_record)) return null;
  const words = (list, max, chars) => (Array.isArray(list) ? list : []).filter((x) => typeof x === "string").slice(0, max).map((x) => x.slice(0, chars));
  return {
    jev_record: loop.jev_record,
    run_id: typeof loop.run_id === "string" ? loop.run_id.slice(0, 64) : null,
    decider: typeof loop.decider === "string" ? loop.decider.slice(0, 64) : null,
    flags: words(loop.flags, 10, 40),
    revised_after_check: typeof loop.revised_after_check === "boolean" ? loop.revised_after_check : null,
    facts: words(loop.facts, 20, 400),
  };
}
const THUMB_VERDICT = { up: "ready", down: "revise" };

// The next-act run a reply answers, posted by mia-listen beside the loop (Episode 587, review A4):
// the run's id, the outcome it gave, and what the seat did. A 👍 rules that what the seat did was
// right, as a ruling the protocol's ledger reader counts (it names an outcome of the model's ruling
// decision). A 👎 says the reply missed, not which act was right, so it writes no ruling there.
function cleanNextAct(next) {
  if (!next || typeof next !== "object" || typeof next.decision_id !== "string" || !/^[\w-]{8,64}$/.test(next.decision_id)) return null;
  const outcome = (value) => (typeof value === "string" && /^[a-z_]{1,40}$/.test(value) ? value : null);
  return {
    model: typeof next.model === "string" && /^[\w.-]{1,64}$/.test(next.model) ? next.model : "companion-next-act",
    decision_id: next.decision_id,
    outcome: outcome(next.outcome),
    acted: outcome(next.acted),
    seat_ruled: next.seat_ruled === true,
  };
}

const MAX_RELATED = 6;
function cleanRelated(list) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, MAX_RELATED).flatMap((item) => {
    const href = typeof item?.href === "string" ? item.href.trim() : "";
    const label = typeof item?.label === "string" ? item.label.trim().slice(0, 80) : "";
    if (!/^https?:\/\/\S+$/.test(href) || !label) return [];
    const file = typeof item.file === "string" && servedType(item.file) ? { file: item.file } : {};
    return [{ label, href, kind: typeof item.kind === "string" && /^[a-z]{1,20}$/.test(item.kind) ? item.kind : "link", ...file }];
  });
}

// A card may name a file of the episode that the episode's room does not show a visitor: what a companion made in
// its conversation's folder. The page reads it here, so the person plays a piece where they asked for it
// (Episode 587). Only what a reply's card names is served, never a path the page gives.
const SERVED_TYPES = {
  ".mp3": "audio/mpeg", ".m4a": "audio/mp4", ".wav": "audio/wav", ".mid": "audio/midi",
  ".abc": "text/plain; charset=utf-8", ".txt": "text/plain; charset=utf-8", ".md": "text/plain; charset=utf-8",
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml", ".pdf": "application/pdf",
  ".html": "text/html; charset=utf-8",
};
// A file a browser runs or draws is not of this service: it was written in an episode, and this address holds a person's
// takes and what records and answers for them. A page keeps its own styles, scripts and pictures, in a sandbox with an
// origin of its own: it reads nothing here, loads nothing from the network, sends no form and opens no window. The
// policy goes with the type that is sent, whatever the file behind it is called.
const SERVED_POLICY = {
  [SERVED_TYPES[".svg"]]: "default-src 'none'; style-src 'unsafe-inline'; sandbox",
  [SERVED_TYPES[".html"]]: "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; base-uri 'none'; form-action 'none'; sandbox allow-scripts",
};
function servedType(file) {
  if (!/^[^/\0\n\\][^\0\n\\]{0,600}$/.test(file) || file.split("/").some((part) => !part || part.startsWith("."))) return "";
  return SERVED_TYPES[extname(file).toLowerCase()] ?? "";
}

/** The file a reply's card names: { path, type }, or null when the card names none or it left the episode. */
export function cardFile(chronicleRoot, reply, index) {
  const card = reply?.related?.[index];
  const type = card?.file ? servedType(card.file) : "";
  if (!type) return null;
  try {
    const root = realpathSync(folderOf(chronicleRoot, homeId(reply.episode)));
    const path = realpathSync(join(root, card.file));
    return path.startsWith(root + sep) && statSync(path).isFile() ? { path, type } : null;
  } catch {
    return null;
  }
}

// A card that opens a drawing on the episode's board (?diagram=, jgwill/Miadi#1213) also walks this
// reply there when its walk starts on that drawing, so the reply waits on it, ready to play
// (jgwill/miadi-orchestration-kit#202). The reply's id exists only here, once it is posted.
export function withWalk(related, replyId, steps) {
  if (!steps.length) return related;
  const first = steps[0]?.doc ?? "";
  return related.map((card) => {
    if (card.kind !== "diagram") return card;
    let url;
    try {
      url = new URL(card.href);
    } catch {
      return card;
    }
    const drawing = url.searchParams.get("diagram");
    if (!drawing || url.searchParams.has("walk")) return card;
    if (first && !first.endsWith(`/diagrams/${drawing}`)) return card;
    url.searchParams.set("walk", replyId);
    return { ...card, href: url.toString() };
  });
}

// A reply may walk the person through diagrams on their stateloom canvas while it is
// heard (smcraft Spec 84): each step names a drawing, what to light in it, and the words
// said there. Each step is voiced on its own, so the canvas plays a step's words while that
// step is lit; the reply's own audio is the steps' words in order, for this page.
const MAX_STEPS = 24;
const MAX_STEP_CHARS = 2000;
const FOCUS = /^(entity|attribute|machine|object|event|state|participant|message):[^\n]{1,200}$/;
const JSON_PATH = /^\/[^\0\n]{1,500}\.json$/;
export function cleanSteps(list) {
  if (!Array.isArray(list)) return [];
  const text = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const finite = (v) => typeof v === "number" && Number.isFinite(v);
  return list.slice(0, MAX_STEPS).flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const say = text(item.say, MAX_STEP_CHARS);
    if (!say) return [];
    const step = { say };
    const title = text(item.title, 120);
    if (title) step.title = title;
    if (typeof item.doc === "string" && JSON_PATH.test(item.doc)) step.doc = item.doc;
    if (typeof item.system === "string" && JSON_PATH.test(item.system) && item.system.endsWith(".sysdf.json")) step.system = item.system;
    if (typeof item.focus === "string" && FOCUS.test(item.focus)) step.focus = item.focus;
    const spotlight = (Array.isArray(item.spotlight) ? item.spotlight : []).filter((f) => typeof f === "string" && FOCUS.test(f)).slice(0, 20);
    if (spotlight.length) step.spotlight = spotlight;
    const r = item.region;
    if (r && [r.x, r.y, r.width, r.height].every(finite) && r.width > 0 && r.height > 0) step.region = { x: r.x, y: r.y, width: r.width, height: r.height };
    return [step];
  });
}

// What the person's canvas showed when a take was recorded there: the drawing, the element
// in hand, the marks open on it. Kept with the take (captures/<take>/canvas.json), so the
// listening seat hears what was being pointed at, not what is on screen when it wakes.
const MAX_CONTEXT_CHARS = 4096;
export function cleanContext(raw) {
  if (!raw) return null;
  let value = raw;
  if (typeof raw === "string") {
    if (raw.length > MAX_CONTEXT_CHARS) throw new Refusal(413, `a take's canvas context is limited to ${MAX_CONTEXT_CHARS} characters`);
    try { value = JSON.parse(raw); } catch { throw new Refusal(400, "context is not JSON"); }
  }
  if (!value || typeof value !== "object") return null;
  const out = {};
  for (const key of ["stage", "doc", "kind", "system", "focus", "who", "at", "url"]) {
    if (typeof value[key] === "string" && value[key]) out[key] = value[key].slice(0, 500);
  }
  for (const key of ["marks", "spotlight"]) {
    if (Array.isArray(value[key])) out[key] = value[key].filter((x) => typeof x === "string").slice(0, 20).map((x) => x.slice(0, 200));
  }
  if (value.visible && typeof value.visible === "object") out.visible = value.visible;
  if (value.tour && typeof value.tour === "object") out.tour = value.tour;
  if (value.step && typeof value.step === "object") out.step = value.step;
  return Object.keys(out).length ? out : null;
}

// The mark on a drawing that a reply answers (mia-listen reply --mark): its id and the
// drawing's absolute path, so a page can say "answering mark …" and open it.
export function cleanMark(value) {
  if (!value || typeof value !== "object") return null;
  const id = typeof value.id === "string" ? value.id : "";
  const doc = typeof value.doc === "string" ? value.doc : "";
  if (!MARK_ID.test(id) || !JSON_PATH.test(doc)) return null;
  return { id, doc };
}

const stepAudio = (repliesDir, id, index) => join(repliesDir, "audio", id, `step-${index}.mp3`);

function readFeedback(repliesDir, episode) {
  const file = join(repliesDir, "feedback", `${placeKey(episode)}.jsonl`);
  const latest = new Map();
  if (!existsSync(file)) return latest;
  for (const line of readFileSync(file, "utf8").split("\n").filter(Boolean)) {
    try { const entry = JSON.parse(line); latest.set(entry.reply, entry.value); } catch { /* a torn line */ }
  }
  return latest;
}

const withCards = (related) => (related.length ? { related } : {});

// `cards` says what one reader is shown of a card that names a file: { open, … }, or null when they are told nothing of it.
function publicReply(reply, repliesDir, feedback = null, cards = null) {
  const voiced = existsSync(join(repliesDir, "audio", `${reply.id}.mp3`));
  const problem = voiced ? null : originProblem(reply.origin);
  return {
    id: reply.id, episode: reply.episode, take: reply.take, ...(reply.also?.length ? { also: reply.also } : {}), text: reply.text, seat: reply.seat, at: reply.at,
    // A companion that answered from another account than this service's says so on the page.
    ...(reply.origin?.user && reply.origin.user !== myAccount() ? { account: String(reply.origin.user).slice(0, 32) } : {}),
    audio: voiced ? `api/replies/${reply.id}/audio` : null,
    ...(problem ? { unvoiced: `This reply cannot be voiced: ${problem}.` } : {}),
    ...(feedback?.get(reply.id) ? { feedback: feedback.get(reply.id) } : {}),
    ...(reply.related?.length
      ? withCards(reply.related.flatMap(({ file, ...card }, index) => {
        const shown = !file ? {} : cards ? cards(reply, index) : { open: `api/replies/${reply.id}/files/${index}` };
        return shown ? [{ ...card, ...shown }] : [];
      }))
      : {}),
    ...(reply.mark ? { mark: reply.mark } : {}),
    ...(reply.steps?.length
      ? { steps: reply.steps.map((step, index) => ({ ...step, audio: existsSync(stepAudio(repliesDir, reply.id, index)) ? `api/replies/${reply.id}/steps/${index}/audio` : null })) }
      : {}),
  };
}

// What a voice reads: the words, without the labels and markup that only a screen needs.
export function speakable(text) {
  return text
    .split("\n")
    .map((line) => line.replace(/^\s*(🧠|🌸)\s*:?\s*/u, "").replace(/^#+\s*/, "").replace(/^\s*[-*]\s+/, ""))
    .join("\n")
    .replace(/\*\*|__|`/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// Edge-TTS renders at about the speed of speech, and the voice layer gives one render
// 120 s: on 2026-10-07 a 2181-character reply took 133 s and was refused. A long reply is
// voiced in parts cut at paragraphs, then sentences, then spaces. The engine writes bare
// MPEG frames with no ID3 header, so the parts join by concatenation.
const VOICE_PART_CHARS = 900;
const VOICE_PARTS_AT_ONCE = 4;

export function voiceParts(text, limit = VOICE_PART_CHARS) {
  const pieces = []; // [text, paragraph index]
  text.split(/\n{2,}/).map((para) => para.trim()).filter(Boolean).forEach((para, index) => {
    if (para.length <= limit) { pieces.push([para, index]); return; }
    for (const sentence of (para.match(/[^.!?]+(?:[.!?]+|$)/g) ?? [para]).map((s) => s.trim()).filter(Boolean)) {
      let rest = sentence;
      while (rest.length > limit) {
        const space = rest.lastIndexOf(" ", limit);
        const cut = space > 0 ? space : limit;
        pieces.push([rest.slice(0, cut).trim(), index]);
        rest = rest.slice(cut).trim();
      }
      if (rest) pieces.push([rest, index]);
    }
  });
  const parts = [];
  let previous = -1;
  for (const [piece, index] of pieces) {
    const joint = index === previous ? " " : "\n\n";
    if (parts.length && parts.at(-1).length + joint.length + piece.length <= limit) parts[parts.length - 1] += joint + piece;
    else parts.push(piece);
    previous = index;
  }
  return parts;
}

// One take at a time: the capture service holds a single recorder.
function serializer() {
  let tail = Promise.resolve();
  return (work) => {
    const run = tail.then(work, work);
    tail = run.catch(() => {});
    return run;
  };
}

// How long a posted reply waits for its voice, so the seat hears a refusal while it can
// still fix it. A longer render finishes after the answer, and the page plays it then.
const VOICE_AT_POST_MS = 20_000;

export function createApp({
  service, studio = service, chronicleRoot, uploadsDir, repliesDir, listenerDir, voice = null, defaultEpisode = "",
  locate = () => null, log = () => {}, partStaleMs = PART_STALE_MS, recoverEveryMs = RECOVER_EVERY_MS, decisionsLedger = "",
  readGateLedger = "", nextActLedger = "",
  links = {}, transcriptRetryMs = TRANSCRIPT_RETRY_MS, limitRetryMs = LIMIT_RETRY_MS, limitForMs = LIMIT_FOR_MS,
  // Whether the service that writes the words answers at all: a promise of true or false. Without it, every failure waits its pause.
  wordsServiceAnswers = null, lookEveryMs = LOOK_EVERY_MS,
  // What a person's seats and permissions in Miadi open to them, by their login; null when Miadi does not answer.
  askAccess = miadiAccess(),
  // Who accepted the text of a ceremony, as Miadi answers it, whose touch a request is, and where an acceptance is kept
  // (./shared-creation.mjs, ./touch.mjs). `sites`: the addresses of Miadi whose own button may post here.
  askAgreement = miadiAgreement(), touchOf = personAt, agreementsDir = "", sites = [],
  // The person of a login: by their address, else by the sign-in Miadi knows (a GitHub login is no address).
  failuresFile = "", // where a piece that did not play in its card leaves a line (./piece-failures.mjs)
  tellTo = "", ownPerson = "", tellAfterMs = 120_000, tellEveryMs = 0, sendMail = async () => false, hasAddress = async () => false,
  askMiadi = ((people) => async (login) => (await people(login)) ?? (await askAccess(login))?.person ?? null)(miadiPeople()),
  cancelWake = (job) => execFileAsync("tide", ["schedule", "cancel", job], { timeout: 20_000 }),
  openCompanion = startCompanion, newConversation = startConversation, messagesDir = join(uploadsDir, "messages"), eventsFile = "", pausedStaleMs = PAUSED_STALE_MS, tryAgainMs = TRY_AGAIN_MS,
  // Commits files of the chronicle by name, in the background (scripts/land-files.mjs). Without it nothing here is committed.
  land = null, landAfterMs = 1000,
  beatOptions = {}, // what a test gives to "Find the beat" (./beat.mjs)
}) {
  // The pictures and typed words of a message, held here until its recording is stored.
  const drafts = new MessageDrafts(messagesDir);
  const messages = messageHandler({ drafts, basePath: "/api/messages", inspectSound: ({ path }) => soundFile(path) });
  // `page` is this page's own origin: Miadi lets that one, and no other, read what a person's sign-in there opens to
  // them (its lib/phone-page-origin.ts, jgwill/Miadi#1197).
  const own = publicPage(service.config.publicBaseUrl)?.origin;
  const linkBases = { loom: linkBase(links.loom), room: linkBase(links.room), ...(own ? { page: own } : {}) };
  const agreement = agreements({ askAccess, askAgreement, dir: agreementsDir, log });
  const sharing = sharingRecords({ dir: agreementsDir });
  const pins = pinRecords(join(repliesDir, "pins"));
  const tells = tellRecords(join(repliesDir, "tell"));
  const failures = pieceFailures({ file: failuresFile });
  const siteOrigins = [linkBases.room, ...sites].flatMap((site) => { try { return [new URL(site).origin]; } catch { return []; } });
  const serial = serializer();
  let storedIn = 0; // the second the last take's id was made in
  const voicing = new Map(); // reply id → in-flight synthesis, so two taps make one voice
  const recorders = new Map(); // episode → who records there: login → { name, since, seen }

  // Binds a stored take to its place. The studio is beside the chronicle, so its takes are bound by a service
  // that reaches both.
  // `ceremony` is the block capture.json keeps; a take bound again without one keeps the one it had.
  const assign = (filename, episode, ceremony = null) => (parsePlace(episode)?.composition ? studio : service).assign({ filename, episode_path: episode, ...(ceremony ? { ceremony } : {}) });

  // What a request about a take names: `episode=`, a place, and with `ceremony=` the conversation of that ceremony of the
  // episode (./ceremony.mjs). `ceremony` comes back only for the root ceremony, whose takes stay in the episode's
  // captures/: any other ceremony's conversation is a place of its own, and its folder names the ceremony.
  function placeOf(url) {
    const episode = url.searchParams.get("episode") || defaultEpisode;
    const named = url.searchParams.get("ceremony") || "";
    if (!named) {
      talkDir(chronicleRoot, episode);
      return { episode, ceremony: "" };
    }
    const room = roomOf(episode, named);
    if (!room.place) {
      throw new Refusal(409, room.conversations.length
        ? `${room.conversations.length} conversations are open in this ceremony: name one of them, ${room.conversations.map((one) => one.path).join(" or ")}, as the episode`
        : "no conversation with a companion is open in this ceremony: open one there first");
    }
    return { episode: room.place, ceremony: room.root ? room.id : "" };
  }

  function roomOf(episode, ceremony) {
    const room = ceremonyRoom({ episode, episodeRoot: episodeDir(chronicleRoot, episode), ceremony });
    if (room.error) throw new Refusal(room.status, room.error);
    return room;
  }

  // The other account of this host that answers in a place, or null when it is `account`, this service's own unless
  // told (scripts/companion-account.mjs).
  const accounts = accountsDir(chronicleRoot);
  const awayFrom = (episode, account = myAccount()) => answeredBy({ dir: accounts, key: placeKey(episode) }, account);

  // What a start is to this reader: in the account that is their own, `startsThere`, with one touch; in this service's
  // while they have their own, `confirms` names it and they are asked first. Where it is another person's account,
  // `startedBy` names that person: nobody else's message starts it, and the page says so.
  function startFor(episode, login) {
    const elsewhere = startsElsewhere(companionAt(episode)), own = elsewhere ? ownAccount(login) : "", away = awayFrom(episode);
    if (away && own === away.account) return { startsThere: true };
    if (away) {
      const whose = elsewhere ? peopleIn(folderOf(chronicleRoot, episode)).find((person) => person.login && ownAccount(person.login) === away.account) : null;
      return whose ? { startedBy: whose.name } : {};
    }
    return own && own !== myAccount() ? { confirms: myAccount() } : {};
  }

  // Who answers in a place: its conversation's companion, else Mia.
  function companionAt(episode) {
    const found = parsePlace(episode) ? readConversation(folderOf(chronicleRoot, episode)) : null;
    return companionById(found?.companion) ?? DEFAULT_COMPANION;
  }

  // Who is in the room, plus what the page needs where nobody listens: whether the last companion-wake
  // pass saw a Mia seat in the episode (it wakes it on a take), and a seat started from this page
  // (jgwill/miadi-orchestration-kit#193, phase 3).
  function presenceOf(episode) {
    // Answered from another account: that seat's own heartbeat, and no seat to wake or start here.
    const away = awayFrom(episode);
    if (away) return { ...listenerState(accounts, episode), account: away.account, seat: true, companion: null, start: startState(episode), takeStarts: true };
    return { ...(wakingState(episode) ?? listenerState(listenerDir, episode)), seat: seatSeen(episode), companion: companionSeen(episode), start: startState(episode), takeStarts: true };
  }

  // The wake the capture service handed for this episode (scripts/companion-wake.mjs writes it).
  function wakeFile(episode) {
    return join(listenerDir, `${placeKey(episode)}.wake.json`);
  }

  function wakeOf(episode) {
    try {
      const wake = JSON.parse(readFileSync(wakeFile(episode), "utf8"));
      return wake && typeof wake === "object" ? wake : null;
    } catch {
      return null;
    }
  }

  // Handed to tide and not yet typed: the seat has not read it, so Mia is not answering yet. The page
  // says it waits and why, until the job is typed (Episode 587, take 261207124555: held "composing" while
  // the page said she was answering).
  function wakingState(episode) {
    const wake = wakeOf(episode);
    const handed = wake?.state === "handed" && wake.job && (!wake.jobStatus || ["pending", "dispatching"].includes(wake.jobStatus));
    // Written and not handed yet: tide refused it (no live binding for the seat), or the next pass hands it.
    const written = wake?.state === "pending" && seatSeen(episode) !== false;
    if (!handed && !written) return null;
    const refused = typeof wake.heldReason === "string" ? wake.heldReason : "";
    const clean = (list, test) => (Array.isArray(list) ? list.filter((item) => typeof item === "string" && test(item)) : []);
    return {
      state: "waking", takes: clean(wake.takes, (take) => /^\d{12}$/.test(take)), marks: clean(wake.marks, (id) => MARK_ID.test(id)).slice(0, 40),
      session: typeof wake.seat === "string" ? wake.seat : (companionSeen(episode)?.session || ""),
      why: handed ? (typeof wake.jobReason === "string" ? wake.jobReason : "") : (/no matching live binding/.test(refused) ? "unbound" : refused),
    };
  }

  function answeredWake(episode, wake) {
    return wakeAnswered(wake, readReplies(repliesDir, episode));
  }

  // A reply posted for every take the handed wake carries: the seat answered in its own turn, so the
  // wake tide still holds would be a second reply. Withdrawn before the seat is free to receive it.
  async function settleWake(episode) {
    const wake = wakeOf(episode);
    if (!["handed", "pending"].includes(wake?.state) || !answeredWake(episode, wake)) return;
    if (wake.state === "pending" || !wake.job) {
      // Written and never handed: nothing to cancel, it is only closed.
      const tmp = `${wakeFile(episode)}.${process.pid}.tmp`;
      writeFileSync(tmp, `${JSON.stringify({ ...wake, state: "closed:answered", closedAt: new Date().toISOString() }, null, 2)}\n`, { mode: 0o600 });
      renameSync(tmp, wakeFile(episode));
      log(`[companion-wake] {"folder":${JSON.stringify(episode)},"closed":"answered before it was handed"}`);
      return;
    }
    try {
      await cancelWake(wake.job);
      const now = wakeOf(episode);
      if (now?.job === wake.job) {
        const tmp = `${wakeFile(episode)}.${process.pid}.tmp`;
        writeFileSync(tmp, `${JSON.stringify({ ...now, state: "closed:answered", closedAt: new Date().toISOString() }, null, 2)}\n`, { mode: 0o600 });
        renameSync(tmp, wakeFile(episode));
      }
      log(`[companion-wake] {"folder":${JSON.stringify(episode)},"cancelled":${JSON.stringify(wake.job)},"why":"answered in the seat's own turn before tide typed the wake"}`);
    } catch (error) {
      log(`[companion-wake] {"folder":${JSON.stringify(episode)},"held":"answered, but job ${wake.job} could not be cancelled: ${String(error?.stderr || error?.message || error).trim().split("\n")[0].replace(/"/g, "'")}"}`);
    }
  }

  // A take stored with its words is a message to the episode's companion: where nobody listens and no seat
  // would be woken by it, it starts her. Not a take with a purpose (a label for a drawing, say), nor one the
  // person sent with start=0 (the phone page's box, unticked). Returns the start, or null.
  const alone = new Set(); // takes sent with start=0, for a transcript that arrives later
  async function bringCompanion({ episode, take, purpose = "", start = "" }) {
    // Sent with start=0: the box unticked, or somebody who may not start this companion.
    if (start === "0") alone.add(take);
    if (purpose || alone.has(take) || awayFrom(episode)) return null;
    if (start !== "1") {
      const seen = presenceOf(episode);
      if (seen.state !== "away" || seen.companion?.wakes === true) return null;
    }
    const started = await companionFor(episode, [take]);
    const { name } = companionAt(episode);
    log(`take ${take}: ${started.state === "starting" ? `${name}'s seat is starting` : `${name}'s seat: ${started.state}`}${started.session ? ` (${started.session})` : ""}${started.detail ? `, ${started.detail}` : ""}`);
    return started;
  }

  // Start Mia's seat for these takes, or use the one that appeared.
  async function companionFor(episode, takes, asked = {}) {
    try {
      return await openCompanion({ root: chronicleRoot, folder: episode, takes, ...asked });
    } catch (error) {
      return { state: "failed", takes, detail: String(error?.message || error).slice(0, 200) };
    }
  }

  // In another account the companion runs on that person's own subscription, so their touch starts it (./touch.mjs) and
  // a login in a header does not.
  async function startThere(req, asker, body) {
    const { name } = companionAt(body.episode);
    if (sentFrom(req.headers, []) !== "page") throw new Refusal(403, `This was not sent by this page, so ${name} was not started.`);
    const touch = await touching(req, asker);
    if (touch.why) throw new Refusal(403, `${touch.why} ${name} was not started.`);
    return { by: touch.login, listening: () => presenceOf(body.episode).state !== "away" };
  }

  async function postCompanionStart(req, asker) {
    const body = await readJson(req);
    episodeDir(chronicleRoot, body.episode);
    const takes = (Array.isArray(body.takes) ? body.takes : [body.take]).filter((take) => typeof take === "string" && /^\d{12}$/.test(take));
    const start = startFor(body.episode, requester(req.headers).login);
    // In their own account a person starts the companion before they said anything. Here a seat is opened for a take.
    if (!takes.length && !start.startsThere) throw new Refusal(400, "name the take the companion's seat is started for");
    if (start.confirms && body.confirmed !== true) throw new Refusal(409, `This starts ${companionAt(body.episode).name} in the ${start.confirms} account, not in yours. Confirm it first.`);
    const there = start.startsThere ? await startThere(req, asker, body) : {};
    return { success: true, episode: body.episode, companion: await companionFor(body.episode, takes, there) };
  }

  // Who talks with a companion in this episode: its own conversation first, then the others, each with its presence.
  // A composition has only the conversations people started about it.
  const named = ({ id, name }) => ({ id, name });
  function listPlaces(url, guest = null) {
    const episode = homeId(url.searchParams.get("episode") || defaultEpisode);
    const composition = !!parseComposition(episode);
    // A guest is offered the companions they may start, and told which conversations they only read.
    const companions = companionsFor({ composition }).filter((one) => !guest || permissionsFor(guest.access, one.id).start);
    return { success: true, episode, companions: companions.map(named), conversations: placesIn(episode).filter(({ path }) => mayRead(guest, path)).map((one) => ({ ...one, ...hushed(guest, one.path) })) };
  }

  // The ceremony a conversation is held in, and its talking circle as that ceremony's notes name it.
  function heldIn(root, ceremony) {
    const circle = ceremony ? ceremonyCircle(root, ceremony) : null;
    return { ...(ceremony ? { ceremony } : {}), ...(circle ? { circle } : {}) };
  }

  function placesIn(episode, further = listConversations(episodeDir(chronicleRoot, episode))) {
    const root = folderOf(chronicleRoot, episode);
    const shown = (path) => { const seen = presenceOf(path); return { state: seen.state, start: seen.start?.state ?? "", ...(seen.companion?.wakes === true ? { wakes: true } : {}) }; };
    return [
      // The episode's own conversation is held in its root ceremony, when it has one.
      ...(parseComposition(episode) ? [] : [{ path: episode, people: [], ...heldIn(root, rootCeremony(root)), companion: named(DEFAULT_COMPANION), presence: shown(episode) }]),
      ...further.map(({ path, id, companion, people, ceremony, at }) => (
        { path, id, ...heldIn(root, ceremony), at, about: ceremonyAbout(root, ceremony), companion: named(companionById(companion)), people: people.map((person) => person.name), presence: shown(path) }
      )),
    ];
  }

  // GET /api/conversations/open: the conversations of each episode and composition that holds further ones, by its
  // path, so the page's search reaches a ceremony's companion. Its own door, and not fields of /api/episodes: the
  // Miadi app passes that one on to every writer, and what a ceremony is for is read by the people of its circle.
  function listOpen(guest = null) {
    const homes = {};
    for (const { path } of [...listEpisodes(chronicleRoot), ...listCompositions(chronicleRoot)]) {
      const further = listConversations(folderOf(chronicleRoot, path));
      const read = further.length ? (guest ? placesIn(path, further).filter((one) => mayRead(guest, one.path)) : placesIn(path, further)) : [];
      if (read.length) homes[path] = read;
    }
    return { success: true, homes };
  }

  // GET /api/episodes. A guest finds the episodes that hold a conversation they are invited to, and why there are no others.
  function listHomes(guest = null) {
    const [episodes, compositions] = [listEpisodes(chronicleRoot), listCompositions(chronicleRoot)];
    if (!guest) return { success: true, defaultEpisode, episodes, compositions };
    if (guest.unknown && !placesOf(guest).length) throw notKnown();
    const open = new Set(placesOf(guest).map(homeId));
    const theirs = (list) => list.filter(({ path }) => open.has(path));
    return { success: true, defaultEpisode: open.has(homeId(defaultEpisode)) ? defaultEpisode : "", episodes: theirs(episodes), compositions: theirs(compositions), yours: placesOf(guest), closed: closedWords() };
  }

  // ---------- who reads what (./readers.mjs) ----------
  const closedWords = () => `This conversation is private. Ask ${String(process.env.MIADI_MIA_COMPANION_PERSON_NAME ?? "").trim() || "the person it belongs to"} to invite you.`;
  const closed = () => new Refusal(403, closedWords());
  // What a seat opens is Miadi's to say. While Miadi does not answer, it is not known: nothing opens, and nobody is told
  // that it is not theirs. The page asks again, and a recording on its way is sent again.
  const notKnown = () => new Refusal(503, "Miadi does not answer now, so gaia cannot tell yet if this is open to you.");
  const shutTo = (guest) => (guest.unknown ? notKnown() : closed());
  // What opens a place to a guest: their name there, from the hour it says, or else their seat in Miadi, from the moment
  // Miadi gives for every seat. A limit set by name holds for whoever is seated too.
  function opening(guest, place) {
    if (!guest.login) return null;
    const people = peopleIn(episodeDir(chronicleRoot, place));
    const invite = inviteOf(people, guest.login);
    if (invite) return { ...invite, by: "name" };
    return seatOpens(guest.access, place) ? { since: sinceOf(people, guest.access.seat_from), by: "seat" } : null;
  }
  const mayRead = (guest, place) => !guest || Boolean(opening(guest, place));
  // Whoever is named in a conversation answers in it. A seat reads, and answers with the permission to talk with its companion.
  const mayTalk = (guest, place, by = opening(guest, place)?.by) => by === "name" || (by === "seat" && permissionsFor(guest.access, companionAt(place).id).use);
  const mayStart = (guest, companion) => permissionsFor(guest.access, companion.id).start;
  const host = () => String(process.env.MIADI_MIA_COMPANION_PERSON_NAME ?? "").trim();
  // The person a conversation was opened for, as the seat's listener names them (../scripts/mia-listen.mjs).
  function personOf(place) {
    const own = peopleIn(episodeDir(chronicleRoot, place)).filter((one) => !one.invited);
    return own.length === 1 ? own[0].name : own.length ? "" : host();
  }
  // Two lines on a phone hold it whole. The words in quotes are the permission's name in Miadi.
  const lacks = (act, { name }) => new Refusal(403, `${act === "start" ? `You may not start ${name}` : "You read this, and may not answer"}. Ask ${host() || "the person this page belongs to"} for "${act === "start" ? "Start" : "Talk with"} ${name}".`);
  // For the page, before anybody records: { talk: false, why } where a guest only reads, nothing elsewhere.
  const hushed = (guest, place) => (!guest || mayTalk(guest, place) ? {} : { talk: false, why: lacks("use", companionAt(place)).message });
  // A take starts the companion that is away, unless its sender may not start it. The page then says that it waits.
  const seenBy = (guest, place, presence) => (guest ? { ...presenceWithin(guest, place, presence), ...(mayStart(guest, companionAt(place)) ? {} : { takeStarts: false }) } : presence);
  function placesOf(guest) {
    if (!guest.login) return [];
    return [...listEpisodes(chronicleRoot), ...listCompositions(chronicleRoot)]
      .flatMap(({ path }) => [path, ...listConversations(folderOf(chronicleRoot, path)).map((one) => one.path)])
      .filter((place) => mayRead(guest, place));
  }
  function seesTake(guest, place, take) {
    const found = listTakes(episodeDir(chronicleRoot, place)).filter((one) => one.take === take);
    return shownTo(guest, found).length > 0;
  }
  // What a limit leaves of a place's takes and replies. Its marks say which replies answer something from before.
  const cut = (limit, place, items) => (limit?.since ? shownTo(limit, items, marksOf(place, { every: true })) : items);
  function seesReply(guest, reply) {
    const takes = listTakes(episodeDir(chronicleRoot, reply.episode));
    return cut(guest, reply.episode, [...takes, { kind: "reply", take: reply.take, also: reply.also, mark: reply.mark, at: reply.at }]).some((item) => item.kind === "reply");
  }
  // Who is there, without the takes and marks from before that the companion may still be answering.
  function presenceWithin(limit, place, presence) {
    if (!limit?.since) return presence;
    const seen = new Set(shownTo(limit, [...listTakes(folderOf(chronicleRoot, place)), ...marksOf(place, { every: true })]).map((item) => item.take ?? item.id));
    const kept = (one) => ({ ...one, ...Object.fromEntries(["takes", "marks"].filter((list) => Array.isArray(one[list])).map((list) => [list, one[list].filter((id) => seen.has(id))])) });
    return { ...kept(presence), ...(presence.start && typeof presence.start === "object" ? { start: kept(presence.start) } : {}) };
  }

  // Miadi passes its readers' requests on by its own rule, and names them. A limit set by name holds there too, and
  // whoever reads by a seat alone (`since`) reads from that moment.
  function relayedLimit({ relayed, logins, since }, place) {
    if (!relayed) return null;
    const people = peopleIn(folderOf(chronicleRoot, place));
    return logins.map((login) => inviteOf(people, login)).find(Boolean) ?? (since ? { since: sinceOf(people, since) } : null);
  }
  const presenceFor = (guest, viewer, place, presence = presenceOf(place)) => {
    const seen = guest ? seenBy(guest, place, presence) : presenceWithin(relayedLimit(viewer, place), place, presence);
    return seen.takeStarts === false ? seen : { ...seen, ...startFor(place, guest?.login ?? viewer?.login) };
  };
  // ---------- the files of a reply's cards (./card-files.mjs) ----------
  const ownLogins = () => String(process.env.MIADI_MIA_COMPANION_PERSON_LOGIN ?? "").split(",").map((one) => one.trim()).filter(Boolean);
  const isOwn = (login) => ownLogins().some((one) => sameWho({ login: one }, { login }));
  const known = async (login) => (login ? (await askAccess(login))?.person?.id ?? "" : "");
  // What Miadi says of the host's person. It may not hold the login they have here: this host then says who they are there.
  const hostAccess = async (login) => {
    const access = await askAccess(login);
    return access && !access.person?.id && ownPerson ? { ...access, person: { id: ownPerson, name: host() } } : access;
  };
  const hostPerson = async () => {
    const [login = ""] = ownLogins();
    return { login, person: (login && (await hostAccess(login))?.person?.id) || "", name: host() };
  };
  const ceremonyOf = (place) => parsePlace(place)?.ceremony || (parseComposition(homeId(place)) ? "" : rootCeremony(folderOf(chronicleRoot, place))) || "";
  // Who answers for a file: the person whose take holds it, else the person the conversation was opened for.
  async function makerOf(place, file) {
    const take = /^(.*?)captures\/(\d{12})\//.exec(file);
    const spoke = take && listTakes(join(folderOf(chronicleRoot, homeId(place)), take[1])).find((one) => one.take === take[2])?.speaker;
    const opened = peopleIn(folderOf(chronicleRoot, place)).find((one) => !one.invited);
    const login = take ? spoke?.login : opened?.login;
    return !login || isOwn(login) ? hostPerson() : { login, person: await known(login), name: (take ? spoke : opened).name };
  }
  // The answers for one reader, by reply and card, of the replies given.
  async function answersFor(place, replies, to) {
    const ceremony = ceremonyOf(place), own = !parsePlace(place);
    const agreement = ceremony ? await askAgreement(ceremony) : null, rules = sharing.rules();
    const answers = new Map();
    for (const reply of replies) for (const [index, { file }] of (reply.related ?? []).entries()) {
      if (!file) continue;
      const thing = { place, ceremony, own, file, address: `${homeId(place)}/${file}`, at: reply.at, maker: await makerOf(place, file) };
      answers.set(`${reply.id}/${index}`, { ...thing, ...fileAnswer(thing, to, { agreement, rules }) });
    }
    return answers;
  }
  // Which of the replies given each reader sees, from their hour on. The place is read once for them all.
  function seenIn(place, replies) {
    const said = replies.map((reply) => ({ ...reply, kind: "reply" }));
    let read = null;
    return (limit) => {
      if (limit?.since) read ??= { items: [...listTakes(folderOf(chronicleRoot, place)), ...said], marks: marksOf(place, { every: true }) };
      return new Set((limit?.since ? shownTo(limit, read.items, read.marks) : said).filter((item) => item.kind === "reply").map((reply) => reply.id));
    };
  }
  const traceOf = (event, reply, answer, to) => sharing.trace({ event, what: answer.address, reply: reply.id, to: { person: to.person, login: to.login }, answer: answer.answer, by: answer.by, ...(answer.rule ? { rule: answer.rule } : {}), ...(reply.seat ? { seat: reply.seat } : {}) });
  // The guest a request reads for, or null: the host's person and this machine read every file.
  async function readerOf(guest, viewer) {
    const logins = guest ? [guest.login] : viewer.relayed ? viewer.logins : null;
    if (!logins || logins.some(isOwn)) return null;
    return { login: logins[0] ?? "", person: guest?.access?.person?.id ?? await known(logins[0]) };
  }
  // The other people who read a place, each from an hour: those it names, and those with a seat in its ceremony who
  // accepted its agreement or have come to a card here. Nobody is asked about somebody who never opened the page.
  async function readersOf(place) {
    const people = peopleIn(folderOf(chronicleRoot, place)), mine = await hostPerson(), ceremony = ceremonyOf(place);
    const named = await Promise.all(people.filter((one) => one.login && !isOwn(one.login)).map(async ({ name, login, since = "" }) => ({ name, login, person: await known(login), since })));
    const from = mine.login ? (await askAccess(mine.login))?.seat_from ?? "" : "";
    const seated = ceremony && !Number.isNaN(Date.parse(from)) ? (await askAgreement(ceremony))?.people ?? [] : [];
    return [...named, ...seated.filter((one) => one.seat && (one.accepted || sharing.met(one)) && !sameWho(one, mine) && !named.some((other) => sameWho(one, other))).map(({ name, person }) => ({ name, person, login: "", since: sinceOf(people, from) }))];
  }
  // What a reader is shown of a card with a file. A guest is shown those that go to them, and nothing of the others. The
  // host's person is shown them all, and who does not have one.
  async function cardsFor(place, replies, { guest = null, viewer = {}, asker = null }) {
    const kept = replies.filter((reply) => reply.related?.some((card) => card.file));
    if (!kept.length) return null;
    const reader = await readerOf(guest, viewer), sees = seenIn(place, kept);
    if (reader) {
      const answers = await answersFor(place, kept, reader), seen = sees(guest ?? relayedLimit(viewer, place));
      return (reply, index) => {
        const answer = answers.get(`${reply.id}/${index}`);
        if (seen.has(reply.id)) traceOf(answer.answer === "share" ? "shown" : "held", reply, answer, reader);
        return answer.answer === "share" ? { open: `api/replies/${reply.id}/files/${cardKey(reply, index)}` } : null;
      };
    }
    if (asker?.kind !== "person" || !ownLogins().length) return null;
    const mine = await hostPerson();
    const others = await Promise.all((await readersOf(place)).map(async (one) => ({ ...one, answers: await answersFor(place, kept, one), seen: sees(one) })));
    return (reply, index) => {
      const readers = others.flatMap(({ name, person, login, answers, seen }) => {
        const { answer, by, maker, file } = answers.get(`${reply.id}/${index}`);
        if (!seen.has(reply.id) || !sameWho(maker, mine) || (answer === "share" && by !== "file" && by !== "piece")) return [];
        return [{ to: person || login, name, has: answer === "share", kept: answer === "keep", piece: answer === "ask" && Boolean(pieceOf(file)) && !isSound(file) }];
      });
      return { open: `api/replies/${reply.id}/files/${index}`, ...(readers.length ? { readers } : {}) };
    };
  }
  // One touch of the host's person on a card: this file goes to somebody, every written file of its piece does, or it stays.
  async function postSharing(req, asker, id, at) {
    if (sentFrom(req.headers, []) !== "page") throw new Refusal(403, "This was not sent by this page, so nothing changed.");
    const touch = await touching(req, asker);
    if (touch.why) throw new Refusal(403, `${touch.why} Nothing changed.`);
    if (asker.kind !== "person" || !isOwn(touch.login)) throw closed();
    const { to, say } = await readJson(req);
    const reply = findReply(repliesDir, id), index = cardAt(reply, at);
    if (!reply?.related?.[index]?.file) throw new Refusal(404, "this reply names no such file");
    const reader = (await readersOf(reply.episode)).find((one) => to && (one.person || one.login) === to);
    if (!reader) throw new Refusal(404, "Nobody of that name reads this conversation. Nothing changed.");
    const mine = await hostPerson();
    const thing = (await answersFor(reply.episode, [reply], reader)).get(`${reply.id}/${index}`);
    if (!sameWho(thing.maker, mine)) throw new Refusal(403, `${thing.maker.name || "Another person"} answers for this file. Nothing changed.`);
    const piece = say === "piece" && !isSound(thing.file) ? pieceOf(thing.address) : "";
    if (!["this", "keep"].includes(say) && !piece) throw new Refusal(400, "say whether this file goes, every file of its piece, or that it stays");
    const rule = sharing.say({ by: mine, to: { person: reader.person, login: reader.login, name: reader.name }, about: piece ? { piece } : { file: thing.address }, answer: say === "keep" ? "keep" : "share", touch: touch.by });
    sharing.trace({ event: "answered", what: piece || thing.address, reply: reply.id, to: { person: reader.person, login: reader.login }, answer: rule.answer, by: piece ? "piece" : "file", rule: rule.id });
    log(`sharing: ${piece ? "the written files of a piece" : "a file"} on a card ${rule.answer === "share" ? "goes to" : "stays from"} ${reader.name}`);
    return { success: true, has: rule.answer === "share", name: reader.name };
  }
  // POST /api/piece-failures { episode, address, stage, code, ago } — a film or a piece of music did not play in its card.
  // Whoever reads the conversation may say it, of a piece that a message they see there names, and of nothing else.
  async function postPieceFailure(req, guest) {
    if (sentFrom(req.headers, []) !== "page") throw new Refusal(403, "This was not sent by this page, so nothing was kept.");
    const said = await readJson(req, FAILURE_BYTES), failure = failureOf(said);
    if (!failure) throw new Refusal(400, "say which piece did not play, at which stage and with which code, and nothing more");
    const dir = episodeDir(chronicleRoot, said.episode), withdrawn = withdrawnIn(dir);
    const limit = guest ?? relayedLimit(requester(req.headers), said.episode);
    const names = (reply) => !withdrawn.has(reply.id) && reply.related?.some((card) => card.kind === "piece" && card.href === failure.address);
    if (!readReplies(repliesDir, said.episode).some((reply) => names(reply) && seesReply(limit, reply))) throw new Refusal(404, "no message here names this piece");
    failures.keep(failure, req.headers["user-agent"]);
    return { success: true };
  }
  // A card of a reply by its place in the list, or by the address a guest is given.
  const cardAt = (reply, at) => (/^\d$/.test(at) ? Number(at) : (reply?.related ?? []).findIndex((card, index) => card.file && cardKey(reply, index) === at));

  // Such a reader reaches the routes that cut what they show, and no other.
  const CUT_ROUTES = new Set(["/api/thread", "/api/replies", "/api/recorder", "/api/takes", "/api/takes/part", "/api/takes/diagnostic"]);
  function admitRelayed({ pathname }, viewer) {
    if (!viewer.since || CUT_ROUTES.has(pathname)) return;
    const reply = findReply(repliesDir, pathname.match(/^\/api\/replies\/([0-9a-f-]{36})\/(?:voice|audio|feedback|steps\/\d{1,2}\/audio)$/)?.[1] ?? "");
    if (!reply || !seesReply(relayedLimit(viewer, reply.episode), reply)) throw closed();
  }

  // What a guest asks for, before any route reads it. Everything that is not named here is refused to them, so a route
  // added later is closed until somebody opens it. Returns the guest with their invitation, whose `since` cuts what the
  // route shows.
  async function admit(req, url, guest) {
    const { pathname } = url;
    const reads = req.method === "GET" || req.method === "HEAD", sends = req.method === "POST";
    const at = (place) => {
      const open = opening(guest, place);
      if (!open) throw shutTo(guest);
      return { ...guest, ...open, place };
    };
    // To say something there. Where its companion is away, only somebody who may start it brings it.
    const talks = (seat) => {
      const companion = companionAt(seat.place);
      if (!mayTalk(guest, seat.place, seat.by)) throw lacks("use", companion);
      // Whoever has an account of their own starts it in this service's only when they said so (start=1).
      const unasked = startFor(seat.place, guest.login).confirms && url.searchParams.get("start") !== "1";
      if (unasked || !mayStart(guest, companion)) url.searchParams.set("start", "0");
      return seat;
    };
    const named = () => {
      if (url.searchParams.get("ceremony")) throw closed(); // it may gather conversations they are not in
      return at(url.searchParams.get("episode") || defaultEpisode);
    };
    // A recording is continued, and asked about, by the phone that began it.
    const ofTheirs = (seat) => {
      const held = readPartMeta(recordingId(url));
      if (held && String(held.from?.login ?? "").toLowerCase() !== guest.login.toLowerCase()) throw closed();
      return seat;
    };
    if (reads && (pathname === "/" || pathname === "/index.html" || pathname.startsWith("/lib/") || pathname === "/api/health" || pathname === "/api/links")) return guest;
    if (reads && ["/api/episodes", "/api/conversations/open"].includes(pathname)) return guest;
    if (!guest.login && !pathname.startsWith("/t/")) throw closed();
    if (reads && pathname === "/api/conversations") return guest;
    if (pathname.startsWith("/api/messages/")) {
      if (!placesOf(guest).some((place) => mayTalk(guest, place))) throw shutTo(guest);
      return guest;
    }
    if (reads && ["/api/handoff", "/api/thread", "/api/replies", "/api/recorder", "/api/agreement"].includes(pathname)) return named();
    if (reads && pathname === "/api/takes/part") return ofTheirs(named());
    if (sends && ["/api/takes", "/api/takes/part", "/api/takes/written", "/api/takes/quiet"].includes(pathname)) return ofTheirs(talks(named()));
    const take = pathname.match(/^\/api\/takes\/(\d{12})\/((?:pictures|sounds)\/[\w.-]{1,20}|transcribe|beat(?:\/[\w.-]{1,40})?)$/);
    if (take) {
      const seat = take[2] === "transcribe" || take[2] === "beat" ? talks(at((await readJson(req)).episode || defaultEpisode)) : named();
      if (!seesTake(seat, seat.place, take[1])) throw closed();
      return seat;
    }
    if (sends && pathname === "/api/recorder") return talks(at((await readJson(req)).episode));
    // Whoever may talk there pins. Whoever pinned takes it down, and reading is enough for that.
    if (sends && pathname === "/api/pins") {
      const body = await readJson(req), seat = at(body.episode);
      if (body.pinned !== false && !mayTalk(guest, seat.place, seat.by)) throw lacks("use", companionAt(seat.place));
      return seat;
    }
    // The link of a mail opens a conversation only to whoever reads it (./tell.mjs). The choice to be told is a reader's.
    if (reads && pathname.startsWith("/t/")) return guest;
    if (sends && pathname === "/api/tell") return at((await readJson(req)).episode);
    if (sends && pathname === "/api/piece-failures") return at((await readJson(req, FAILURE_BYTES)).episode);
    if (sends && pathname === "/api/companion/start") {
      const body = await readJson(req);
      const seat = at(body.episode), companion = companionAt(seat.place);
      if (!mayStart(guest, companion)) throw lacks("start", companion);
      // With no take named it is a start before any message, and nothing of the conversation is asked about.
      const named = Array.isArray(body.takes) ? body.takes : body.take === undefined ? [] : [body.take];
      if (!named.every((take) => seesTake(seat, seat.place, take))) throw closed();
      return seat;
    }
    if (sends && pathname === "/api/takes/diagnostic") {
      if (!placesOf(guest).length) throw closed();
      return guest;
    }
    // A conversation of their own, in an episode that opens to them, with a companion they may start. They read it, being its person.
    if (sends && pathname === "/api/conversations") {
      const body = await readJson(req);
      if (!placesOf(guest).some((place) => homeId(place) === body.episode)) throw closed();
      const companion = companionAsked(body);
      if (companion && !mayStart(guest, companion)) throw lacks("start", companion);
      return guest;
    }
    const said = pathname.match(/^\/api\/replies\/([0-9a-f-]{36})\/(voice|audio|feedback|steps\/\d{1,2}\/audio|files\/(?:\d|[0-9a-f]{12}))$/);
    if (said) {
      const reply = findReply(repliesDir, said[1]);
      if (!reply) throw new Refusal(404, `no such reply: ${said[1]}`);
      const seat = at(reply.episode);
      if (!seesReply(seat, reply)) throw closed();
      return said[2] === "feedback" ? talks(seat) : seat; // a thumb is the person's ruling on the reply
    }
    const sound = pathname.startsWith("/api/captures/audio/") && TAKE_AUDIO.test(basename(pathname));
    if (reads && sound) {
      if (!placesOf(guest).some((place) => seesTake(at(place), place, basename(pathname).slice(0, 12)))) throw closed();
      return guest;
    }
    throw closed();
  }

  // The companion a new conversation is asked for: the one named, else the first proposed there. Null for a name nobody carries.
  const companionAsked = ({ companion, episode }) => (companion === undefined ? companionsFor({ composition: !!parseComposition(episode) })[0] : companionById(companion));

  async function postConversation(req, guest = null, asker = null) {
    const body = await readJson(req);
    const episode = typeof body.episode === "string" ? body.episode : "";
    if (parsePlace(episode)) throw new Refusal(400, "a conversation is started in an episode or about a composition");
    const episodeRoot = episodeDir(chronicleRoot, episode);
    const person = typeof body.person === "string" ? body.person.replace(/\s+/g, " ").trim() : "";
    const companion = companionAsked({ companion: body.companion, episode });
    if (!companion) throw new Refusal(400, "no such companion");
    if (!person || person.length > 60) throw new Refusal(400, `say who talks with ${companion.name}, in at most 60 characters`);
    let made;
    try {
      made = await newConversation({ episodeRoot, episode, person, companion, ...(guest ? { login: guest.login } : {}), startedBy: requester(req.headers).login, host: hostname() });
    } catch (error) {
      throw new Refusal(502, `the conversation was not started: ${error instanceof Error ? error.message : error}`);
    }
    // Whoever has an account here talks with a companion that runs in it.
    const own = startsElsewhere(companion) ? ownAccount(guest?.login) : "";
    const theirs = Boolean(own) && own !== myAccount();
    if (theirs) beginsIn({ dir: accounts, key: placeKey(made.path) }, { place: made.path, account: own });
    landHere(folderOf(chronicleRoot, made.path), [CONVERSATION_FILE], `Conversation ${made.id} starts in ${placeWords(episode)}`);
    log(`conversation ${made.id} with ${companion.name} started in ${episode}${made.ceremony ? `, ceremony ${made.ceremony}` : ""}`);
    // Opening it calls the companion there, with no message needed (Episode 575, take 261228230524). The conversation is
    // open whatever comes of that, so a refusal is said with it.
    const start = theirs ? await startWithConversation(req, asker, made.path) : null;
    return { success: true, episode, conversation: { path: made.path, id: made.id, ceremony: made.ceremony, companion: named(companion), people: made.people.map((who) => who.name) }, ...(start ? { start: { ...start, account: own } } : {}) };
  }

  async function startWithConversation(req, asker, episode) {
    try {
      const { state, detail = "", session = "" } = await companionFor(episode, [], await startThere(req, asker, { episode }));
      log(`conversation ${episode.split("/").at(-1)}: the companion's seat: ${state}${session ? ` (${session})` : ""}${detail ? `, ${detail}` : ""}`);
      return { state, detail };
    } catch (error) {
      if (!(error instanceof Refusal)) throw error;
      return { state: "held", detail: error.message };
    }
  }

  // The people a take of this place may be from, for the name of a login.
  const nameActor = (from, episode) => actorOf(from, { people: peopleIn(folderOf(chronicleRoot, episode)), ask: askMiadi });

  function recordingIn(episode) {
    return [...(recorders.get(episode)?.values() ?? [])].filter((one) => Date.now() - one.seen <= RECORDING_STALE_MS);
  }

  function recorderState(episode) {
    const now = recordingIn(episode);
    return now.length ? { recording: true, since: now.map((one) => one.since).sort()[0] } : { recording: false };
  }

  async function postRecorder(req) {
    const body = await readJson(req);
    episodeDir(chronicleRoot, body.episode);
    // Each phone tells of its own microphone: one that stops says nothing of the other.
    const from = requester(req.headers);
    const name = body.recording === true ? (await nameActor(from, body.episode))?.name ?? "" : "";
    const phones = recorders.get(body.episode) ?? new Map();
    if (body.recording === true) phones.set(from.login, { name, since: phones.get(from.login)?.since ?? new Date().toISOString(), seen: Date.now() });
    else phones.delete(from.login);
    recorders.set(body.episode, phones);
    return { success: true, episode: body.episode, ...recorderState(body.episode) };
  }

  const byTime = (a, b) => (Date.parse(a.at) || 0) - (Date.parse(b.at) || 0);
  const wantsMarks = (url) => url.searchParams.getAll("include").flatMap((value) => value.split(",")).some((value) => value.trim() === "marks");
  const repliesOf = async (place, who) => {
    const feedback = readFeedback(repliesDir, place), replies = readReplies(repliesDir, place), cards = await cardsFor(place, replies, who);
    return replies.map((reply) => ({ kind: "reply", ...publicReply(reply, repliesDir, feedback, cards) }));
  };

  // The marks the companion of this place answers: the episode's own seat, or a conversation's (one seat a mark).
  // `every` gives those of its drawings, whoever answers them now.
  function marksOf(place, { every = false } = {}) {
    const root = folderOf(chronicleRoot, place);
    const conversation = readConversation(root);
    const home = folderOf(chronicleRoot, homeId(place));
    const homes = drawingHomes({ root, folder: place, ...(conversation ? { home, conversation, composition: conversation.composition } : {}) });
    return readMarksIn(every ? homes.map((one) => ({ ...one, mine: null })) : homes, { room: linkBases.room });
  }

  async function listThread(url, viewer = { login: "" }, guest = null, asker = null) {
    const episode = url.searchParams.get("episode") || defaultEpisode;
    const ceremony = url.searchParams.get("ceremony") || "";
    const dir = episodeDir(chronicleRoot, episode);
    if (ceremony) return ceremonyThread(url, episode, dir, ceremony, viewer, asker);
    const limit = guest ?? relayedLimit(viewer, episode);
    if (viewer.login && url.searchParams.get("here") === "1") looked.set(looking(episode, viewer.login), Date.now());
    // All this reader is shown, and nothing else: what is asked for below is cut from it. A line somebody withdrew is left out.
    const withdrawn = withdrawnIn(dir);
    const all = withPins(episode, cut(limit, episode, [...listTakes(dir), ...await repliesOf(episode, { guest, viewer, asker })]).filter((item) => !withdrawn.has(item.id ?? item.take)), { viewer, asker }).sort(byTime);
    const who = saidBy(all, viewer, guest ? personOf(episode) : null);
    const { said, earlier, more } = parted(all, url, who.show);
    // Among what this reader is shown, so a pin on something from before their hour is not there, and nothing says so.
    const pinned = [...pins.standing(episode).keys()].reverse().flatMap((message) => all.filter((item) => messageOf(item) === message)).map(who.show);
    // `include=marks` adds the marks this place's companion answers, capped on their own so they never push a take out.
    const items = wantsMarks(url) ? [...said, ...shownTo(limit, marksOf(episode).filter((mark) => !withdrawn.has(mark.id)))].sort(byTime) : said;
    return { success: true, episode, presence: presenceFor(guest, viewer, episode), recorder: recorderState(episode), ...(who.several ? { several: true } : {}), ...(limit?.since ? { since: limit.since } : {}), ...hushed(guest, episode), ...(companionAt(episode).hearsSound && finder.possible() ? { findBeat: true } : {}), ...(pinned.length ? { pinned } : {}), ...(more ? { more } : {}), ...(earlier ? { earlier } : {}), ...(offered(viewer) ? { tell: { on: Boolean(tells.of(episode, viewer.login)) } } : {}), items };
  }

  // The last messages of a conversation, and those before them that the page asks for: `from`, the moment its first message
  // was sent; `more=1`, one part further back; `message`, back to the one a link names. The page asks every ten seconds and
  // says which earlier part it holds (`known`): one that is the same is not sent again.
  function parted(all, url, show) {
    const asked = (name) => url.searchParams.get(name) || "";
    const moment = (item) => Date.parse(item.at) || 0;
    const last = Math.max(0, all.length - THREAD_LIMIT);
    let first = last;
    const from = Date.parse(asked("from")), named = asked("message");
    if (from) first = Math.min(first, all.filter((item) => moment(item) < from).length);
    if (asked("more") === "1") first = Math.max(0, first - THREAD_LIMIT);
    const at = MESSAGE.test(named) ? all.findIndex((item) => messageOf(item) === named) : -1;
    if (at >= 0 && at < first) first = Math.max(0, at - AROUND);
    while (first > 0 && first < last && moment(all[first - 1]) === moment(all[first])) first -= 1; // a moment names all that was sent in it
    if (first === last) return { said: all.slice(last).map(show), earlier: null, more: last > 0 };
    // The earlier part ends at a tenth message, so that it is not another one each time somebody speaks.
    const end = Math.max(first, last - (last % 10));
    const items = all.slice(first, end).map(show), hash = createHash("sha256").update(JSON.stringify(items)).digest("base64url").slice(0, 22);
    return { said: all.slice(end).map(show), earlier: { from: new Date(moment(all[first])).toISOString(), hash, ...(asked("known") === hash ? {} : { items }) }, more: first > 0 };
  }

  // ---------- pinned messages (./pins.mjs) ----------
  // What the one who asks is to a pin: the host's person, the place's companion (a process of this machine), or their logins.
  const pinner = (asker, viewer) => {
    const logins = viewer.logins ?? [viewer.login].filter(Boolean);
    return { own: asker?.kind === "person" || logins.some(isOwn), logins, companion: asker?.kind === "host" };
  };
  const pinnedBy = ({ by }, place) => by?.name || (by?.companion ? companionById(by.companion)?.name ?? companionAt(place).name : "Somebody");
  /** Each pinned item with who pinned it, when, and whether whoever asks may take it down. */
  function withPins(place, items, { viewer, asker }) {
    const standing = pins.standing(place), who = pinner(asker, viewer);
    if (!standing.size) return items;
    return items.map((item) => {
      const pin = standing.get(messageOf(item));
      return pin ? { ...item, pinned: { by: pinnedBy(pin, place), ...(who.logins.some((login) => sameWho({ login }, { login: pin.by?.login })) ? { you: true } : {}), at: pin.at, ...(mayUnpin(pin, who) ? { unpin: true } : {}) } } : item;
    });
  }

  // POST /api/pins {episode, message: "reply:<id>" | "take:<id>", pinned: true | false}
  async function postPin(req, guest, asker) {
    const { episode, message = "", pinned = true } = await readJson(req);
    const dir = talkDir(chronicleRoot, episode), viewer = requester(req.headers), who = pinner(asker, viewer);
    if (!MESSAGE.test(message) || typeof pinned !== "boolean") throw new Refusal(400, 'name the message, "reply:<id>" or "take:<id>", and pinned as true or false');
    if (!who.companion && !viewer.login) throw new Refusal(403, "The network did not say who you are, so nothing was pinned.");
    // Answered alike for a message that is not there and for one they are not shown.
    const said = [...listTakes(dir), ...readReplies(repliesDir, episode).map((reply) => ({ ...reply, kind: "reply" }))];
    if (!cut(guest ?? relayedLimit(viewer, episode), episode, said).some((item) => messageOf(item) === message)) throw new Refusal(404, "There is no such message in this conversation.");
    const by = who.companion ? { companion: companionAt(episode).id } : { login: viewer.login, name: (await nameActor(viewer, episode))?.name ?? viewer.login };
    const standing = pins.standing(episode).get(message);
    if (pinned === Boolean(standing)) return { success: true, message, pinned };
    if (!pinned && !mayUnpin(standing, who)) throw new Refusal(403, `${pinnedBy(standing, episode)} pinned this, and takes it down${host() ? `, or ${host()} does` : ""}.`);
    const line = pins[pinned ? "pin" : "unpin"](episode, message, by);
    log(`${message} ${pinned ? "pinned" : "unpinned"} in ${episode}`);
    return { success: true, message, pinned, pin: line.id, at: line.at };
  }

  // ---------- a person is told that something is there for them (./tell.mjs) ----------
  // `tellTo` says whom this host offers it to: its own person, "everybody", or "0" for nobody. A choice made while it was
  // offered sends nothing once it is not.
  const offered = ({ login, relayed }) => Boolean(login) && !relayed && tellTo !== "0" && (tellTo === "everybody" || isOwn(login));
  const looked = new Map(); // a place and a login → when that person last had the page in front of them
  const looking = (place, login) => `${placeKey(place)} ${login.toLowerCase()}`;

  // POST /api/tell {episode, on}. A person's own touch, as on an agreement: no program chooses it for them.
  async function postTell(req, asker) {
    const viewer = requester(req.headers), { episode, on } = await readJson(req);
    talkDir(chronicleRoot, episode);
    if (typeof on !== "boolean") throw new Refusal(400, "say on as true or false");
    if (sentFrom(req.headers, []) !== "page") throw new Refusal(403, "This was not sent by this page, so nothing changed.");
    if (!offered(viewer)) throw new Refusal(403, "This page does not send mail to you yet. Nothing changed.");
    const now = tells.of(episode, viewer.login);
    if (on === Boolean(now)) return { success: true, on };
    if (on) {
      const touch = await touchOf(req);
      if (touch.why) throw new Refusal(403, `${touch.why} Nothing changed.`);
      // The host's person may come by a login that Miadi does not hold. The host then says who they are there.
      const person = (await known(viewer.login)) || (isOwn(viewer.login) ? ownPerson : "");
      if (!person || !(await hasAddress(person))) throw new Refusal(409, `${person ? "Miadi holds no mail address for you." : "Miadi does not know you by the login you have here, so it has no address for you."}${isOwn(viewer.login) ? "" : ` Ask ${host() || "the person this page belongs to"} to add it.`}`);
      tells.write("on", { place: episode, login: viewer.login }, { person, page: req.headers.origin, ...(asker.seat ? { seat: true } : {}) });
    } else tells.write("off", now);
    log(`tell: ${on ? "chosen" : "stopped"} by a person of ${episode}`);
    return { success: true, on };
  }

  // What is there for one person: the answers to what they said, what the companion says to nobody by name, and what
  // somebody else pinned. Read as they would read it now, so a conversation closed to them holds nothing for them.
  async function thingsFor({ place, login, seat }) {
    const dir = folderOf(chronicleRoot, place), own = isOwn(login) || !ownLogins().length;
    let limit = null;
    if (!own) {
      const guest = { login, access: seat ? await askAccess(login) : null };
      const open = opening(guest, place);
      if (!open) return [];
      limit = { ...guest, ...open, place };
    }
    const said = cut(limit, place, [...listTakes(dir), ...readReplies(repliesDir, place).map((reply) => ({ ...reply, kind: "reply" }))]);
    const theirs = new Set(said.filter((item) => item.kind === "take" && (item.speaker?.login ? sameWho({ login }, { login: item.speaker.login }) : own && !item.speaker)).map((item) => item.take));
    const from = companionAt(place).name;
    const answers = said.filter((item) => item.kind === "reply" && (item.take ? takesAnswered(item).some((take) => theirs.has(take)) : own || !item.mark)).map((item) => ({ message: messageOf(item), from, at: item.at }));
    const shown = new Set(said.map(messageOf));
    const pinned = [...pins.standing(place)].filter(([message, { by }]) => shown.has(message) && !sameWho({ login }, { login: by?.login }) && !theirs.has(message.replace(/^take:/, "")))
      .map(([message, pin]) => ({ message, from: pinnedBy(pin, place), at: pin.at }));
    return [...answers, ...pinned];
  }

  const waits = new Map(); // a mail Miadi did not send is asked for again ten minutes later, six times at most
  async function tellDue(now = Date.now()) {
    for (const choice of tells.everyone().filter(offered)) {
      try {
        const key = looking(choice.place, choice.login);
        const { act, thing } = nextFor(choice, await thingsFor(choice), { looked: looked.get(key), now, graceMs: tellAfterMs });
        if (act === "seen") { tells.write("seen", choice); waits.delete(key); }
        if (act !== "tell") continue;
        const { times = 0, until = 0 } = waits.get(key) ?? {};
        if (times >= 6 || now < until) continue;
        const id = randomUUID();
        if (await sendMail({ person: choice.person, ...notice({ from: thing.from, link: `${choice.page}/t/${id}` }) })) {
          tells.write("told", choice, { id, message: thing.message });
          waits.delete(key);
          log(`tell: a mail left for a person of ${choice.place}`);
        } else {
          waits.set(key, { times: times + 1, until: now + 10 * 60_000 });
          log(`tell: a mail for a person of ${choice.place} did not leave (${times + 1} of 6)`);
        }
      } catch (error) { log(`tell: ${choice.place} was not looked at: ${error?.code ?? error?.name ?? "error"}`); }
    }
  }
  if (tellEveryMs > 0) {
    let telling = null;
    setInterval(() => { telling ??= tellDue().finally(() => { telling = null; }); }, tellEveryMs).unref?.();
  }

  // GET /t/<id>, the link of a mail: the conversation at that message, or this page alone, which then says what is closed.
  function followTold(id, guest) {
    const sent = tells.sent(id);
    return sent && (!guest || mayRead(guest, sent.place)) ? `/?${new URLSearchParams({ episode: sent.place, message: sent.message })}` : "/";
  }

  // GET /api/thread?episode=&ceremony= — the same items, for one ceremony of the episode. Its companion is the
  // seat a take recorded for it wakes, so the presence is that seat's. An item of a further conversation names
  // its place, where its pictures and files are read.
  async function ceremonyThread(url, episode, dir, named, viewer, asker) {
    const room = roomOf(episode, named);
    let said, marks = [];
    const from = (place, items) => cut(relayedLimit(viewer, place), place, items);
    if (room.root) {
      const kept = inRootCeremony({ episode, episodeRoot: dir, ceremony: room.id, takes: listTakes(dir), replies: await repliesOf(episode, { viewer, asker }), marks: wantsMarks(url) ? marksOf(episode) : [] });
      said = from(episode, [...kept.takes, ...kept.replies]);
      marks = from(episode, kept.marks);
    } else {
      said = (await Promise.all(room.conversations.map(async ({ path }) => from(path, [...listTakes(folderOf(chronicleRoot, path)).map((take) => ({ ...take, episode: path })), ...await repliesOf(path, { viewer, asker })])))).flat();
      // Everyone here reads the ceremony, so its page shows every mark on its drawings, whichever companion answers it.
      if (wantsMarks(url)) marks = shownTo(viewer.since ? { since: viewer.since } : null, readMarksIn([{ root: dir, rel: ceremonyDrawings(room.id) }], { room: linkBases.room }));
    }
    const place = room.place ?? room.conversations.at(-1)?.path ?? null;
    const who = saidBy(said, viewer);
    return {
      success: true, episode, ceremony: room.id, place,
      presence: place ? presenceFor(null, viewer, place) : { state: "away" }, recorder: recorderState(place ?? episode),
      ...(who.several ? { several: true } : {}),
      items: [...said.sort(byTime).slice(-THREAD_LIMIT).map(who.show), ...marks].sort(byTime),
    };
  }

  // One voice per reply, rendered once and cached as a file on this host.
  function render(reply) {
    if (!voicing.has(reply.id)) {
      voicing.set(reply.id, (async () => {
        const moved = locate(reply.origin, reply.at);
        if (moved) log(`reply ${reply.id}: its seat moved from ${reply.origin.session} ${reply.origin.pane} to ${moved.session} ${moved.pane} (Claude session ${moved.occupantId})`);
        // With steps, her voice is the steps' words, each step voiced as its own file so
        // the canvas plays it while that step is lit; the reply's audio joins them in order.
        const sections = reply.steps?.length ? reply.steps.map((step) => step.say) : [reply.text];
        const parts = sections.flatMap((section, index) => voiceParts(speakable(section)).map((text) => ({ text, index })));
        // The voice layer binds a voice to an episode's folder, and refuses any other name there.
        const piece = parsePlace(reply.episode);
        const about = piece?.composition
          ? { metadata: { composition: `${piece.shelf}/${piece.slug}`, conversation: piece.conversation } }
          : { episode: reply.episode };
        const voiced = [];
        for (let at = 0; at < parts.length; at += VOICE_PARTS_AT_ONCE) {
          voiced.push(...await Promise.all(parts.slice(at, at + VOICE_PARTS_AT_ONCE).map(({ text }) => voice.render({
            text,
            ...about,
            persona: companionAt(reply.episode).voice,
            lang: "en",
            source: "phone-capture",
            origin: moved ?? reply.origin,
          }))));
        }
        mkdirSync(join(repliesDir, "audio"), { recursive: true });
        if (reply.steps?.length) {
          mkdirSync(join(repliesDir, "audio", reply.id), { recursive: true });
          reply.steps.forEach((_, index) => {
            const own = voiced.filter((__, at) => parts[at].index === index);
            writeFileSync(stepAudio(repliesDir, reply.id, index), Buffer.concat(own), { mode: 0o600 });
          });
        }
        writeFileSync(join(repliesDir, "audio", `${reply.id}.mp3`), Buffer.concat(voiced), { mode: 0o600 });
      })().finally(() => voicing.delete(reply.id)));
    }
    return voicing.get(reply.id);
  }

  async function postReply(req) {
    if (!fromThisHost(req)) throw new Refusal(403, "replies are posted from this host only");
    const body = await readJson(req, MAX_REPLY_CHARS * 4 + 8192);
    talkDir(chronicleRoot, body.episode);
    const steps = cleanSteps(body.steps);
    // A reply that is only steps reads as its steps' words.
    const text = (typeof body.text === "string" ? body.text.trim() : "") || steps.map((step) => step.say).join("\n\n");
    if (!text) throw new Refusal(400, "a reply needs text, or steps that say something");
    if (text.length > MAX_REPLY_CHARS) throw new Refusal(413, `a reply is limited to ${MAX_REPLY_CHARS} characters`);
    if (body.take !== undefined && !/^\d{12}$/.test(String(body.take))) throw new Refusal(400, "take must be a 12-digit take id");
    // The other takes the same reply answers (`mia-listen reply <take> --also <take>`).
    const also = body.also ?? [];
    if (!Array.isArray(also) || also.some((id) => !TAKE_ID.test(String(id))) || (also.length && body.take === undefined)) throw new Refusal(400, "also lists the other 12-digit take ids this reply answers, beside take");
    // One account answers a conversation, and this is where two seats that both believe they do are told apart.
    const from = typeof body.origin?.user === "string" ? body.origin.user : "";
    const away = body.take !== undefined || body.mark ? awayFrom(body.episode, from) : null;
    if (away && (from || away.moved)) {
      throw new Refusal(409, `this conversation is answered from the ${away.account} account, and this answer comes from ${from ? `the ${from} account` : "a seat that does not name its account"}. It was not posted`);
    }
    const reply = {
      id: randomUUID(),
      episode: body.episode,
      take: body.take === undefined ? null : String(body.take),
      ...(also.length ? { also: also.map(String) } : {}),
      text,
      seat: typeof body.seat === "string" ? body.seat.slice(0, 200) : "",
      origin: body.origin && typeof body.origin === "object" ? body.origin : null,
      at: new Date().toISOString(),
    };
    const related = withWalk(cleanRelated(body.related), reply.id, steps);
    if (related.length) reply.related = related;
    if (steps.length) reply.steps = steps;
    const mark = cleanMark(body.mark);
    if (mark) reply.mark = mark;
    const loop = cleanLoop(body.loop);
    if (loop) reply.loop = loop;
    const nextAct = cleanNextAct(body.next_act);
    if (nextAct) reply.next_act = nextAct;
    mkdirSync(repliesDir, { recursive: true });
    appendFileSync(join(repliesDir, `${placeKey(reply.episode)}.jsonl`), `${JSON.stringify(reply)}\n`, { mode: 0o600 });
    const pin = body.pin === true ? pins.pin(reply.episode, messageOf({ kind: "reply", id: reply.id }), { companion: companionAt(reply.episode).id }) : null;
    if (reply.take || reply.mark) await settleWake(reply.episode);
    // Told to the seat that posts: while the person records, the reply shows on his page and
    // waits in silence until he has sent his take.
    const now = recordingIn(reply.episode);
    const names = [...new Set(now.map((one) => one.name).filter(Boolean))];
    const recording = now.length ? { recording: true, ...(names.length ? { recording_by: names } : {}) } : {};
    // The text is kept either way: the person can still read and copy it.
    const problem = originProblem(reply.origin);
    const counted = { ...(steps.length ? { steps: steps.length } : {}), ...(mark ? { mark } : {}), ...(pin ? { pinned: true, pin: pin.id, pinned_at: pin.at } : {}) };
    // `voiced` says whether her voice for it exists when this answers; false with no
    // `unvoiced` reason means it is still rendering and the page plays it once it is ready.
    if (problem) return { success: true, id: reply.id, ...recording, ...counted, voiced: false, unvoiced: `${problem}. ${POST_WITH_MIA_LISTEN}` };
    if (!voice) return { success: true, id: reply.id, ...recording, ...counted, voiced: false, unvoiced: "the voice layer is not configured on this host" };
    // Voiced now, while the pane that wrote it is the pane its origin names. The mp3 is a
    // file on this host, so a later reboot that renumbers the panes cannot take it away.
    let timer;
    const refused = await Promise.race([
      render(reply).then(() => "", (error) => {
        const reason = error instanceof Error ? error.message : String(error);
        log(`reply ${reply.id}: not voiced: ${reason}`);
        return reason;
      }),
      new Promise((done) => { timer = setTimeout(done, VOICE_AT_POST_MS, ""); }),
    ]).finally(() => clearTimeout(timer));
    return {
      success: true, id: reply.id, ...recording, ...counted,
      voiced: !refused && existsSync(join(repliesDir, "audio", `${reply.id}.mp3`)),
      ...(refused ? { unvoiced: `the voice layer refused: ${refused}` } : {}),
    };
  }

  async function listReplies(url, viewer = {}, guest = null, asker = null) {
    const episode = url.searchParams.get("episode") || defaultEpisode;
    const withdrawn = withdrawnIn(episodeDir(chronicleRoot, episode));
    const take = url.searchParams.get("take");
    const mark = url.searchParams.get("mark");
    const kept = readReplies(repliesDir, episode).filter((reply) => !withdrawn.has(reply.id)).map((reply) => ({ ...reply, kind: "reply" }));
    const limit = guest ?? relayedLimit(viewer, episode);
    const replies = (limit?.since ? cut(limit, episode, [...listTakes(episodeDir(chronicleRoot, episode)), ...kept]).filter((item) => item.kind === "reply") : kept)
      .filter((reply) => (!take || takesAnswered(reply).includes(take)) && (!mark || reply.mark?.id === mark))
      .reverse()
      .slice(0, 10);
    const cards = await cardsFor(episode, replies, { guest, viewer, asker });
    const presence = presenceFor(guest, viewer, episode);
    return { success: true, episode, listening: presence.state !== "away", presence, recorder: recorderState(episode), replies: replies.map((reply) => publicReply(reply, repliesDir, readFeedback(repliesDir, episode), cards)) };
  }

  // POST /api/replies/<id>/feedback {value: "up" | "down" | ""} — the person's judgment of one reply.
  async function giveFeedback(req, id) {
    const reply = findReply(repliesDir, id);
    if (!reply) throw new Refusal(404, `no such reply: ${id}`);
    const body = await readJson(req);
    const value = String(body.value ?? "");
    if (!FEEDBACK.has(value)) throw new Refusal(400, 'feedback is "up", "down" or "" to take it back');
    const entry = {
      reply: id, episode: reply.episode, take: reply.take ?? null, value, at: new Date().toISOString(),
      by: requester(req.headers).login || undefined,
      text_sha256: createHash("sha256").update(reply.text ?? "").digest("hex"),
    };
    mkdirSync(join(repliesDir, "feedback"), { recursive: true });
    appendFileSync(join(repliesDir, "feedback", `${placeKey(reply.episode)}.jsonl`), `${JSON.stringify(entry)}\n`, { mode: 0o600 });
    log(`reply ${id}: feedback ${value || "taken back"}`);
    // A thumb is the person's ruling on the Jev run that checked this reply. Taking a thumb
    // back writes no ruling; the feedback file keeps that he did.
    let ruling = null;
    if (value && reply.loop?.jev_record && decisionsLedger) {
      ruling = {
        kind: "ruling", id: `rul-${reply.loop.jev_record}`, decision_id: reply.loop.jev_record,
        decided_by: entry.by || "william", words: value === "up" ? "👍 on the phone page" : "👎 on the phone page",
        reading: null, source: "thumb", verdict: THUMB_VERDICT[value], reply: id, at: entry.at,
      };
      mkdirSync(resolve(decisionsLedger, ".."), { recursive: true });
      appendFileSync(decisionsLedger, `${JSON.stringify(ruling)}\n`);
    }
    // A 👍 is also his ruling on the next act the seat took for this take, in the protocol's shape.
    let nextActRuling = null;
    if (value === "up" && reply.next_act?.acted && nextActLedger) {
      nextActRuling = {
        kind: "ruling", id: `rul-${reply.next_act.decision_id}-${id.slice(0, 8)}`, decision_id: reply.next_act.decision_id,
        outcome: reply.next_act.acted, decided_by: entry.by || "william", words: "👍 on the phone page",
        source: "thumb", reply: id, at: entry.at,
      };
      mkdirSync(resolve(nextActLedger, ".."), { recursive: true });
      appendFileSync(nextActLedger, `${JSON.stringify(nextActRuling)}\n`);
    }
    return { success: true, reply: id, value, ...(ruling ? { ruling: ruling.id } : {}), ...(nextActRuling ? { next_act_ruling: nextActRuling.id } : {}) };
  }

  // ---- The read gate's rulings (Episode 567, fork 01, 2026-11-03). The witness plugin's
  // read-gate.mjs asks Jev whether a file bears on a seat's mission and keeps each verdict in
  // ~/.miadi/decisions/read-gate.jsonl. Here the person rules on each verdict, one tap: read or
  // skip. The ruling record keeps read-gate.mjs's shape, so its `rulings` and `calibrate`
  // read what this page writes. A ruling after a ruling counts; the latest is in force.
  const READ_GATE_RULINGS = new Set(["read", "skip"]);
  function readGateRecords() {
    if (!readGateLedger || !existsSync(readGateLedger)) return [];
    return readFileSync(readGateLedger, "utf8").split("\n").filter(Boolean)
      .map((line) => { try { return JSON.parse(line); } catch { return null; } }).filter(Boolean);
  }

  // GET /api/rulings?limit=N — the decisions no ruling answers yet, newest first.
  function listRulings(url) {
    const records = readGateRecords();
    const ruled = new Map(records.filter((r) => r.kind === "ruling" && r.decision_id).map((r) => [r.decision_id, r]));
    const limit = Math.min(200, Math.max(1, Number(url.searchParams.get("limit")) || 60));
    const pending = records.filter((r) => r.kind === "decision" && !ruled.has(r.id)).sort((a, b) => String(b.at).localeCompare(String(a.at)));
    return {
      success: true, pending: pending.length, ruled: ruled.size, ledger: Boolean(readGateLedger),
      decisions: pending.slice(0, limit).map((d) => ({
        id: d.id, at: d.at, mission: String(d.mission ?? "").slice(0, 160), path: d.path, lines: d.lines ?? null, basis: d.basis ?? null,
        verdict: d.verdict, relevant: d.relevant ?? null, action: d.action ?? null, section: d.section ?? null,
      })),
    };
  }

  // POST /api/rulings/<decision id> {verdict: "read" | "skip", words?} — the person's ruling on one verdict.
  async function postRuling(req, id) {
    const records = readGateRecords();
    const decision = records.find((r) => r.kind === "decision" && r.id === id);
    if (!decision) throw new Refusal(404, `no such read-gate decision: ${id}`);
    const body = await readJson(req);
    const verdict = String(body.verdict ?? "");
    if (!READ_GATE_RULINGS.has(verdict)) throw new Refusal(400, 'verdict is "read" or "skip"');
    const words = typeof body.words === "string" && body.words.trim() ? body.words.trim().slice(0, 500) : null;
    const ruling = {
      kind: "ruling", id: `rul-${decision.id}`, decision_id: decision.id, path: decision.path, verdict,
      decided_by: String(req.headers["tailscale-user-login"] ?? "") || "william",
      jev_verdict: decision.verdict ?? null, jev_relevant: decision.relevant ?? null,
      agrees: decision.verdict === verdict || (decision.verdict === "skim" && verdict === "read"),
      words, source: "phone", at: new Date().toISOString(),
    };
    mkdirSync(resolve(readGateLedger, ".."), { recursive: true });
    appendFileSync(readGateLedger, `${JSON.stringify(ruling)}\n`);
    log(`read-gate ${decision.id}: ruled ${verdict}${ruling.agrees ? "" : ` against ${decision.verdict}`}`);
    return { success: true, ruling: ruling.id, decision: decision.id, verdict, agrees: ruling.agrees };
  }

  // The companion's voice for one reply, through the Miadi voice layer (its own persona, bound to the
  // episode, answering to the seat that wrote the words). Rendered once, then cached so
  // Safari gets byte ranges from a local file.
  async function voiceReply(id) {
    const reply = findReply(repliesDir, id);
    if (!reply) throw new Refusal(404, `no such reply: ${id}`);
    const file = join(repliesDir, "audio", `${id}.mp3`);
    if (existsSync(file)) return { success: true, audio: `api/replies/${id}/audio` };
    if (!voice) throw new Refusal(503, "the voice layer is not configured on this host");
    const problem = originProblem(reply.origin);
    if (problem) throw new Refusal(422, `this reply cannot be voiced: ${problem}. ${POST_WITH_MIA_LISTEN}`);
    try {
      await render(reply);
    } catch (error) {
      throw new Refusal(502, `the voice layer refused: ${error instanceof Error ? error.message : error}`);
    }
    return { success: true, audio: `api/replies/${id}/audio` };
  }

  async function nextSecond() {
    while (Math.floor(Date.now() / 1000) <= storedIn) await new Promise((done) => setTimeout(done, 1005 - (Date.now() % 1000)));
  }

  // Audio already on disk, copied into the take library under an id of its own.
  // `begun` is told the name of the copy before it is made. A copy that fails is removed: what it copies stays where it is.
  async function intoLibrary(path, episode, actor, begun = null) {
    // A take's id is its time to the second. Two people who send at once would get one id, and the second take would
    // replace the first: it waits for the next second.
    await nextSecond();
    const { filename } = await service.start({
      import_path: path,
      episode_path: episode,
      source: "phone-capture",
      ...(actor ? { recorded_by: actor.id } : {}),
    });
    storedIn = Math.floor(Date.now() / 1000);
    begun?.(filename);
    try {
      return await service.stop({ episode_path: episode });
    } catch (error) {
      // Its recorder stays in a take it could not write (a full disk), and refuses every take after it: this one is
      // over, and the next one gets a recorder of its own.
      service.recorder = null;
      if (begun) dropCopy(filename);
      throw new Refusal(500, `the take did not finalize: ${error instanceof Error ? error.message : error}`);
    }
  }

  // The take library knows a whole copy by the `.take.json` beside it, which it writes once the copy has ended, with its size.
  function copyIsWhole(filename) {
    try { return JSON.parse(readFileSync(service.store.sidecarPath(filename), "utf8")).bytes === statSync(service.store.takePath(filename)).size; } catch { return false; }
  }
  function dropCopy(filename) {
    for (const file of [service.store.takePath(filename), service.store.sidecarPath(filename)]) rmSync(file, { force: true });
  }

  // Where a message is said, whom it is for, and who sent it from where (../scripts/who-spoke.mjs): the login and its
  // name, or that the request named no login.
  function addressed(episode, actor, from, ceremony = "") {
    const place = parsePlace(episode);
    return {
      ...(place
        ? { room: place.composition ? { kind: "composition", shelf: place.shelf, slug: place.slug } : { kind: "episode", episode: place.episode, ceremony: place.ceremony }, companion: { id: companionAt(episode).id, conversation: place.conversation } }
        : ceremony ? { room: { kind: "episode", episode, ceremony } } : { episode }),
      source: { kind: "phone", system: "phone-capture", instance: hostname(), ...(from.unsigned ? { unsigned: true } : {}) },
      ...(actor ? { actor } : {}),
    };
  }

  // What is heard in the sound files that go with a message, each on its own: the file's words, never the person's. One
  // that cannot be written down now says why, and the message goes all the same.
  async function wordsOfSounds(message) {
    const words = {};
    for (const { id, path, file } of message ? drafts.sounds(message) : []) {
      try {
        if (!service.transcriber) throw new Error("this host writes no words down");
        const { transcription, translation } = await service.transcriber.transcribe(path, file, {});
        const text = String(translation || transcription || "").trim();
        words[id] = text ? { text, language: "en" } : { error: "no words were heard in it" };
      } catch (error) {
        words[id] = { error: error instanceof Error ? error.message : String(error) };
        log(`message ${message}: the words of its sound file ${file} are missing: ${words[id].error}`);
      }
    }
    return words;
  }

  function announce(take, message) {
    if (!eventsFile) return;
    try { announceMessage(eventsFile, message); } catch (error) { log(`take ${take}: its message event was not written: ${error.message}`); }
  }

  // The take pipeline for audio already on disk: import, finalize, transcribe, assign.
  // Runs inside serial(): the capture service holds a single recorder. `file`: the name of a sound file the person made
  // elsewhere and sent as if they had just said it.
  async function storeFile({ path, bytes, episode, ceremony = "", purpose = "", from = {}, canvas = null, by = "upload", message = "", start = "", rec = "", file = "" }) {
    const actor = await nameActor(from, episode);
    // The service can stop once a recording is a take and before its record says so, while its words are written or the
    // wheel is told of it. The take begun then is finished. A second one would be heard twice, and answered twice.
    // The same when it could not be bound to its episode: each try takes the copy of the one before. A copy that was cut
    // short is made anew.
    const begun = rec ? readPartMeta(rec)?.storing : null;
    const same = begun?.bytes === bytes, whole = same && copyIsWhole(begun.filename);
    if (same && !whole) dropCopy(begun.filename);
    const storing = (filename) => { const meta = readPartMeta(rec); if (meta) keepPartMeta({ ...meta, storing: { tlid: basename(filename, extname(filename)), filename, bytes } }); };
    const stopped = whole ? begun : await intoLibrary(path, episode, actor, rec ? storing : null);

    let english = "";
    let transcriptError = "", away = false;
    try {
      const transcribed = await service.transcribe({ filename: stopped.filename });
      english = transcribed.transcription.english || transcribed.transcription.translation || "";
    } catch (error) {
      transcriptError = error instanceof Error ? error.message : String(error);
      away = Boolean(wordsServiceAnswers) && unreached(error);
    }
    // Bound either way: the audio is safe in its episode, and a later
    // transcription re-stores the bundle rather than duplicating it.
    // The message is written first: the listener wakes on capture.json, which `assign` writes last, and
    // by then the pictures and typed words are in the take's folder.
    const folder = join(episodeDir(chronicleRoot, episode), "captures", stopped.tlid);
    const words = await wordsOfSounds(message);
    mkdirSync(folder, { recursive: true });
    const place = parsePlace(episode);
    let sent = drafts.store(folder, {
      ...addressed(episode, actor, from),
      take: stopped.tlid, draft: message, words, voice: { recording: stopped.filename, ...(file ? { file: { name: file } } : {}) },
      // A label for a drawing is kept with its example. It is not words for Mia to answer.
      purpose: purpose ? "material" : "message",
    });
    let assigned;
    try {
      assigned = await assign(stopped.filename, episode, ceremonyBlock({ place: episode, ceremony }));
    } catch (error) {
      // Nothing was stored, and the phone sends the recording again: leave no folder without a take.
      if (!existsSync(join(folder, "capture.json"))) rmSync(folder, { recursive: true, force: true });
      throw error;
    }
    sent = nameTranscript(folder, stopped.tlid) ?? sent;
    announce(stopped.tlid, sent);
    const withIt = sayExtras(sent.payload);
    if (purpose || canvas) {
      const takeDir = join(episodeDir(chronicleRoot, episode), "captures", stopped.tlid);
      mkdirSync(takeDir, { recursive: true });
      if (purpose) writeFileSync(join(takeDir, "purpose.json"), `${JSON.stringify({ purpose, at: new Date().toISOString() })}\n`);
      if (canvas) writeFileSync(join(takeDir, "canvas.json"), `${JSON.stringify(canvas, null, 2)}\n`);
    }
    // Kept beside the take and in the log, on every path that stores one (the recovery path used to drop it).
    const asks = transcriptError && !away ? limitAsks(transcriptError) : null;
    const failure = transcriptError
      ? keepTranscriptFailure({
        episode, take: stopped.tlid, error: transcriptError, by, attempts: 1, tries: 0, away, start,
        ...(asks === null ? {} : { limit: { count: 1, since: Date.now() } }),
        nextAt: away ? Date.now() + lookEveryMs : asks !== null ? afterLimit(asks) : transcriptRetryMs.length ? Date.now() + transcriptRetryMs[0] : null,
      })
      : null;
    landTake(episode, stopped.tlid);
    const presence = presenceOf(episode);
    return {
      success: true,
      episode,
      take: stopped.tlid,
      filename: stopped.filename,
      bytes,
      bundle: assigned.bundle,
      listening: presence.state !== "away",
      presence,
      registered: assigned.registered,
      english,
      ...(ceremony || place?.ceremony ? { ceremony: ceremony || place.ceremony } : {}),
      ...(purpose ? { purpose } : {}),
      ...(canvas ? { canvas: true } : {}),
      ...(withIt ? { with: withIt } : {}),
      ...(transcriptError ? { transcriptError, transcriptRetryAt: failure.nextAt, ...(failure.unreached ? { transcriptUnreached: true } : {}), ...(failure.limited ? { transcriptLimited: true } : {}) } : {}),
    };
  }

  // ---------- a message written without a recording ----------
  // What a person typed, with the pictures and sound files they added, kept where a take is and under an id of the same
  // kind, with message.json and no recording (jgwill/miadi-orchestration-kit#390). It is known by the page's id, as a
  // recording is, from the moment gaia has it: asked again after a lost answer it is not stored twice, and a service
  // that stops here stores it once it is back (recoverParts). Runs inside serial().
  async function storeWritten(rec) {
    const meta = readPartMeta(rec);
    if (meta.state !== "open") return doneAnswer(meta);
    const { episode, ceremony = "", message, start = "", from = {} } = meta, captures = join(episodeDir(chronicleRoot, episode), "captures");
    const mine = meta.storing?.tlid && readTakeMessage(join(captures, meta.storing.tlid));
    let take = meta.storing?.tlid ?? "", sent = mine || null;
    if (!sent) {
      const words = await wordsOfSounds(message), actor = await nameActor(from, episode);
      if (take) rmSync(join(captures, take), { recursive: true, force: true }); // begun, and it holds no message
      do {
        await nextSecond();
        storedIn = Math.floor(Date.now() / 1000);
        take = tlidOf(new Date());
      } while (existsSync(join(captures, take)));
      keepPartMeta({ ...readPartMeta(rec), storing: { tlid: take } });
      const folder = join(captures, take);
      mkdirSync(folder, { recursive: true });
      try {
        sent = drafts.store(folder, { ...addressed(episode, actor, from, ceremony), take, draft: message, words, purpose: "message", occurredAt: meta.startedAt });
      } catch (error) {
        rmSync(folder, { recursive: true, force: true });
        throw error;
      }
    }
    announce(take, sent);
    await closePart(rec, { state: "stored", take, whole: true });
    landTake(episode, take);
    log(`message ${rec}: written without a recording, stored as ${take} in ${episode}`);
    if (start === "0") alone.add(take);
    const companion = await bringCompanion({ episode, take, start }), withIt = sayExtras({ ...sent.payload, text: "" });
    const { already: _already, ...answer } = doneAnswer(readPartMeta(rec));
    return { ...answer, written: true, ...(withIt ? { with: withIt } : {}), ...(companion ? { companion } : {}) };
  }

  // POST /api/takes/written?episode=&rec=&message=&start= — send it. `rec` is its own id, `message` names what was typed.
  async function postWritten(req, url) {
    const { episode, ceremony } = placeOf(url);
    const rec = recordingId(url), message = messageId(url);
    if (!rec || !message) throw new Refusal(400, "a written message names itself (rec) and what was typed (message)");
    const held = readPartMeta(rec);
    if (held && !held.written) throw new Refusal(409, "this id is a recording's");
    if (!held) {
      if (!drafts.read(message).text.trim()) throw new Refusal(422, "a message without a recording needs words");
      const now = new Date().toISOString();
      writePartMeta({ rec, episode, ceremony, message, written: true, state: "open", bytes: 0, start: url.searchParams.get("start") || "", from: requester(req.headers), startedAt: now, updatedAt: now, diagnostics: [] });
    }
    return serial(() => storeWritten(rec));
  }

  // The take's message names its words once `assign` has put them in the folder: now, or on a later try.
  function nameTranscript(folder, take) {
    try {
      const words = readJsonFile(join(folder, "capture.json"))?.transcription?.outputs ?? [];
      const english = words.find((output) => output.language === "en") ?? words[0];
      return english ? addTranscript(folder, { path: english.filename, language: english.language }) : null;
    } catch (error) {
      log(`take ${take}: its message does not name its transcription: ${error.message}`);
      return null;
    }
  }

  // ---------- a take stored without its transcript ----------
  // gaia's own tries wait in uploads/take-<take>.retry.json: {episode, take, tries, nextAt}, and `unreached` when it was
  // the service that did not answer. Its nextAt is then the first look, and the looks after it are not written down.
  // `limits` and `limitSince` count the refusals for a limit and say when the first one came.
  const retryPath = (take) => join(uploadsDir, `take-${take}.retry.json`);
  function readJsonFile(path) {
    try { return JSON.parse(readFileSync(path, "utf8")); } catch (_) { return null; }
  }

  function takeFolder(episode, take, { written = false } = {}) {
    if (!TAKE_ID.test(String(take ?? ""))) throw new Refusal(400, "a take id is 12 digits");
    const folder = join(episodeDir(chronicleRoot, episode), "captures", take);
    if (!existsSync(join(folder, "capture.json")) && !(written && readTakeMessage(folder))) throw new Refusal(404, `no take ${take} in ${episode}`);
    return folder;
  }

  // The take library names a take's audio by its id; the bundle says which container it is.
  function takeFilename(folder, take) {
    const capture = readJsonFile(join(folder, "capture.json"));
    const name = String(capture?.audio?.filename ?? capture?.source?.filename ?? "");
    if (!TAKE_AUDIO.test(name) || !name.startsWith(`${take}.`)) throw new Refusal(422, `take ${take} names no audio this service stored`);
    return name;
  }

  // ---------- the beat of a recording (./beat.mjs) ----------
  const finder = beatFinder({ log, ...beatOptions, changed: ({ place, take }) => landTake(place, take) });
  // POST /api/takes/<take>/beat {episode, do: "find" | "stop" | "twice" | "half" | "one" | "other", at, part}
  async function postBeat(req, take) {
    const body = await readJson(req), episode = body.episode || defaultEpisode, asked = beatAsked(body);
    if (typeof episode !== "string") throw new Refusal(400, "episode names the place of the recording");
    if (!asked) throw new Refusal(400, "do is find, stop, twice, half, one or other, and one names one or two times of the recording in at");
    if (!companionAt(episode).hearsSound) throw new Refusal(409, `${companionAt(episode).name} does not measure sound: the beat is found in a conversation with a companion for music`);
    if (!(await finder.ready())) throw new Refusal(501, "this host cannot look for the beat of a recording");
    const folder = takeFolder(episode, take), file = join(folder, takeFilename(folder, take));
    if (!existsSync(file)) throw new Refusal(404, `the sound of take ${take} is not on this host`);
    const by = asked.act === "find" || asked.act === "stop" ? "" : (await nameActor(requester(req.headers), episode))?.name ?? "";
    return { success: true, episode, take, beat: await finder.act({ place: episode, take, file, ...asked, by }) };
  }

  // When gaia asks again after a refusal for a limit, or null once it has asked for long enough.
  function afterLimit(asks, count = 0, since = Date.now()) {
    if (Date.now() - since > limitForMs) return null;
    return Date.now() + Math.max(asks, limitRetryMs[Math.min(count, limitRetryMs.length - 1)] ?? 0);
  }

  function keepTranscriptFailure({ episode, take, error, by, attempts, tries = 0, nextAt = null, away = false, limit = null, start = "" }) {
    const record = {
      take, error: String(error).slice(0, 2000), at: new Date().toISOString(), by, attempts,
      nextAt: nextAt ? new Date(nextAt).toISOString() : null, ...(away && nextAt ? { unreached: true } : {}), ...(limit && nextAt ? { limited: true } : {}),
    };
    try {
      writeFileSync(join(episodeDir(chronicleRoot, episode), "captures", take, TRANSCRIPT_ERROR), `${JSON.stringify(record, null, 2)}\n`);
    } catch (failure) {
      log(`take ${take}: why its transcription failed could not be kept beside it: ${failure.message}`);
    }
    try {
      if (nextAt) {
        mkdirSync(uploadsDir, { recursive: true });
        writeFileSync(retryPath(take), `${JSON.stringify({ episode, take, tries, nextAt: record.nextAt, ...(start === "0" ? { start } : {}), ...(record.unreached ? { unreached: true } : {}), ...(limit ? { limits: limit.count, limitSince: new Date(limit.since).toISOString() } : {}) })}\n`, { mode: 0o600 });
      } else {
        rmSync(retryPath(take), { force: true });
      }
    } catch (_) { /* the take and its reason are kept; only gaia's own next try is lost */ }
    log(`take ${take}: transcription failed (try ${attempts}, ${by}): ${record.error}${record.unreached ? `; gaia looks for the service from ${record.nextAt}, every ${lookEveryMs / 1000} s, and asks again as soon as it answers` : record.nextAt ? `; gaia tries again at ${record.nextAt}` : "; gaia does not try again by itself"}`);
    return { error: record.error, at: record.at, attempts, nextAt: record.nextAt, ...(record.unreached ? { unreached: true } : {}), ...(record.limited ? { limited: true } : {}) };
  }

  // Transcribe a stored take and bind its words to the episode, as Mia did by hand for take
  // 261210215324 at 03:02:35Z. by: "person" (the page's Retry transcription) or "gaia" (its own try).
  async function retryTranscript({ episode, take, by, start = "" }) {
    const folder = takeFolder(episode, take);
    const filename = takeFilename(folder, take);
    return serial(async () => {
      const kept = readJsonFile(join(folder, TRANSCRIPT_ERROR));
      const waiting = readJsonFile(retryPath(take));
      const attempts = (Number.isInteger(kept?.attempts) ? kept.attempts : 0) + 1;
      try {
        const transcribed = await service.transcribe({ filename });
        await assign(filename, episode);
        nameTranscript(folder, take);
        rmSync(join(folder, TRANSCRIPT_ERROR), { force: true });
        rmSync(retryPath(take), { force: true });
        landTake(episode, take);
        log(`take ${take}: transcribed on try ${attempts} (${by})${transcribed.cached ? ", from words already there" : ""}`);
        const english = transcribed.transcription?.english || transcribed.transcription?.translation || "";
        const purpose = readJsonFile(join(folder, "purpose.json"))?.purpose || "";
        const companion = await bringCompanion({ episode, take, purpose, start: waiting?.start === "0" ? "0" : start });
        return { success: true, episode, take, english, presence: presenceOf(episode), ...(companion ? { companion } : {}) };
      } catch (error) {
        const why = error instanceof Error ? error.message : String(error);
        // A take the library no longer holds will not transcribe on a later try either.
        const gone = Number(error?.status) === 404 || error?.name === "TakeNotFoundError";
        const away = !gone && Boolean(wordsServiceAnswers) && unreached(error);
        const asks = gone || away ? null : limitAsks(error);
        // A refusal for a limit uses none of the tries: the same recording passes once there is room again.
        const tries = (Number.isInteger(waiting?.tries) ? waiting.tries : 0) + (by === "gaia" && asks === null ? 1 : 0);
        const count = Number.isInteger(waiting?.limits) ? waiting.limits : 0, since = Date.parse(waiting?.limitSince) || Date.now();
        let nextAt = null;
        // `tries` counts what gaia asked once the service answered: the time it was away uses none of them.
        const pause = away ? tries < LOST_TRIES && transcriptRetryMs[0] : transcriptRetryMs[tries];
        if (!gone && by === "gaia" && asks === null && pause) nextAt = Date.now() + pause;
        if (by === "gaia" && asks !== null) nextAt = afterLimit(asks, count, since);
        if (!gone && by !== "gaia") nextAt = Date.parse(waiting?.nextAt) || (away ? Date.now() + lookEveryMs : asks !== null ? afterLimit(asks) : null);
        const limit = asks === null ? null : { count: by === "gaia" ? count + 1 : Math.max(count, 1), since };
        const transcriptError = keepTranscriptFailure({ episode, take, error: why, by, attempts, tries, nextAt, away, limit, start: waiting?.start });
        return { success: false, episode, take, error: why, transcriptError };
      }
    });
  }

  // gaia's own tries, each when its pause is over, and those that wait for the service once it answers. One round at a
  // time: a look that comes due while another round still asks joins it.
  let round = null, nextLook = 0;
  const retryTranscripts = (options) => (round ??= tryTranscripts(options).finally(() => { round = null; }));
  async function tryTranscripts({ now = Date.now() } = {}) {
    let names = [];
    try { names = readdirSync(uploadsDir).filter((name) => /^take-\d{12}\.retry\.json$/.test(name)); } catch (_) { return []; }
    const tried = [];
    let answers = null; // asked once a round, and only when a take waits for it
    for (const name of names) {
      const waiting = readJsonFile(join(uploadsDir, name));
      if (!waiting || !(Date.parse(waiting.nextAt) <= now)) continue;
      if (waiting.unreached && wordsServiceAnswers && !(answers ??= await wordsServiceAnswers())) continue;
      try {
        tried.push(await retryTranscript({ episode: waiting.episode, take: waiting.take, by: "gaia" }));
      } catch (error) {
        rmSync(join(uploadsDir, name), { force: true });
        log(`take ${waiting.take}: gaia stops trying to transcribe it: ${error instanceof Error ? error.message : error}`);
      }
    }
    return tried;
  }

  // The factory commits what this service writes of a take, without waiting for the companion's turn (jgwill/Miadi#1229):
  // its textual records and pictures by name, never its recording. A moment later, since the record of a recovery is
  // written after the take, and one landing takes both.
  const landing = new Map(); // place/take → the timer
  function landTake(episode, take) {
    if (!land) return;
    const key = `${episode}/${take}`;
    clearTimeout(landing.get(key));
    landing.set(key, setTimeout(() => {
      landing.delete(key);
      try {
        const root = episodeDir(chronicleRoot, episode);
        landHere(root, takeRecords(root, take), `Store ${take} in ${placeWords(episode)}`);
      } catch (error) { log(`Store ${take} in ${placeWords(episode)}: ${error.message}`); } // renamed meanwhile: a beat can take minutes, and nothing else would catch this
    }, landAfterMs));
  }
  function landHere(root, files, subject) {
    if (!land || !files.length) return;
    const handed = land(files.map((file) => join(root, file)), {
      door: "phone service", subject, root,
      onEnd: (code, said) => { if (code !== 0) log(`${subject}: not committed yet: ${said || `exit ${code}`}`); },
    });
    if (!handed) log(`${subject}: this host's inquiry-weave commits no files, so the companion does`);
  }
  const placeWords = (episode) => {
    const place = parsePlace(episode);
    if (place?.composition) return `the composition ${place.shelf}/${place.slug}`;
    const number = EPISODE_NAME.exec(place?.episode ?? episode)?.[1];
    return number ? `Episode ${Number(number)}` : episode;
  };

  // What a take says about its recovery, merged into its recovery.json.
  function noteRecovery(episode, take, fields) {
    try {
      const path = join(episodeDir(chronicleRoot, episode), "captures", take, RECOVERED);
      writeFileSync(path, `${JSON.stringify({ ...(readJsonFile(path) ?? {}), ...fields }, null, 2)}\n`);
      landTake(episode, take);
    } catch (error) {
      log(`take ${take}: ${RECOVERED} not written: ${error instanceof Error ? error.message : error}`);
    }
  }

  // A recording's parts and its record live beside the uploads, named by the page's id.
  function recordingId(url) {
    const rec = url.searchParams.get("rec") || "";
    if (rec && !RECORDING_ID.test(rec)) throw new Refusal(400, "a recording id is 8 to 64 letters, digits or dashes");
    return rec;
  }
  // The message whose pictures and typed words go with a recording, named by the page's control.
  function messageId(url) {
    const id = url.searchParams.get("message") || "";
    if (id && !DRAFT_ID.test(id)) throw new Refusal(400, "a message id is 8 to 64 letters, digits or dashes");
    return id;
  }
  const partPath = (rec) => join(uploadsDir, `rec-${rec}.part`);
  const metaPath = (rec) => join(uploadsDir, `rec-${rec}.json`);
  const unkept = new Map(); // recording → its record, while the disk refuses to keep it
  function readPartMeta(rec) {
    if (unkept.has(rec)) return unkept.get(rec);
    try { return JSON.parse(readFileSync(metaPath(rec), "utf8")); } catch (_) { return null; }
  }
  // Written beside it and put in its place: on a full disk the record stays as it was, and gaia still knows what it holds.
  function writePartMeta(meta) {
    mkdirSync(uploadsDir, { recursive: true });
    const tmp = `${metaPath(meta.rec)}.tmp`;
    try {
      writeFileSync(tmp, `${JSON.stringify(meta)}\n`, { mode: 0o600 });
      renameSync(tmp, metaPath(meta.rec));
    } catch (error) {
      rmSync(tmp, { force: true });
      throw error;
    }
    unkept.delete(meta.rec);
  }
  // What gaia learns of a recording while it stores it. A disk that refuses it does not stop the storing.
  function keepPartMeta(meta) {
    try { writePartMeta(meta); } catch (_) { unkept.set(meta.rec, meta); }
  }
  const UNTRIED = { storing: undefined, attempts: undefined, triedAt: undefined, lastError: undefined, told: undefined };
  async function closePart(rec, fields) {
    const meta = readPartMeta(rec);
    // The parts it is held beside are a take too, or will be one: that take names this one.
    const parts = meta?.beside && fields.take ? readPartMeta(meta.beside) : null;
    if (parts) keepPartMeta({ ...parts, beside: fields.take });
    if (parts?.take) noteRecovery(parts.episode, parts.take, { beside: fields.take });
    if (meta) writePartMeta({ ...meta, ...UNTRIED, ...fields, closedAt: new Date().toISOString() });
    await rm(partPath(rec), { force: true });
  }
  // Three times gaia could not put it in the episode. It holds it, and tries again when `nextTry` says.
  const isStuck = (meta) => meta?.state === "open" && (meta.attempts ?? 0) >= TRIES_AT_ONCE;
  const openedAt = Date.now();
  const nextTry = (meta) => (Date.parse(meta.triedAt) >= openedAt ? Date.parse(meta.triedAt) + tryAgainMs : 0);
  // A stored recording that may still have an end: gaia stored what it held while no part came, or a page sent it as
  // the whole and gaia kept how long that was. More of it is then never answered "already stored".
  const cutShort = (meta) => Boolean(meta?.take) && (meta.state === "recovered" || (meta.state === "stored" && meta.whole === true));
  const coming = new Map(); // recording → how many bytes of the whole recording have come in, until it is stored
  // The whole recording is on gaia's disk. Said from this moment, while the answer to the phone still waits for the words,
  // and kept in the place of its parts, so a service that stops here stores it when it is back (recoverParts). A
  // recording of a few seconds sent no part: it had no record, and sent again after a lost answer it became two takes.
  // Answers the recording it is held as. A phone whose storage refused some slices, or that was closed as it wrote the
  // last one, sends less than the parts gaia has. When gaia has all of it, what gaia has is the whole recording. When it
  // does not, the parts stay as they are, and what the phone sent is held beside them as a recording of its own.
  function holdWhole(rec, upload, fields) {
    const meta = readPartMeta(rec);
    if (meta && meta.state !== "open") return rec;
    if (meta?.bytes > upload.bytes) {
      if (!beginsWith(partPath(rec), upload.path)) return holdWhole(`${rec}-${upload.bytes}`, upload, { ...fields, beside: rec });
      rmSync(upload.path, { force: true });
      linkSync(partPath(rec), upload.path);
      upload.bytes = meta.bytes;
    }
    const now = new Date().toISOString();
    rmSync(`${partPath(rec)}.whole`, { force: true });
    linkSync(upload.path, `${partPath(rec)}.whole`);
    renameSync(`${partPath(rec)}.whole`, partPath(rec));
    writePartMeta({
      state: "open", startedAt: now, diagnostics: [], ...meta, rec, ...Object.fromEntries(Object.entries(fields).filter(([, value]) => value)),
      bytes: upload.bytes, whole: true, paused: false, updatedAt: now,
    });
    return rec;
  }

  // Where the words of a stored take are: here, being written, waiting for gaia's next try, or given up until someone asks.
  function wordsOf(episode, take) {
    const folder = join(episodeDir(chronicleRoot, episode), "captures", take);
    if (existsSync(join(folder, `transcription_${take}_EN.txt`))) return { state: "here" };
    if (!existsSync(join(folder, "capture.json")) && isWritten(readTakeMessage(folder))) return { state: "here" }; // they are what was typed
    const kept = readJsonFile(join(folder, TRANSCRIPT_ERROR));
    if (!kept) return { state: "writing" };
    if (!kept.nextAt) return { state: "stopped", error: String(kept.error ?? "").slice(0, 500) };
    const next = kept.unreached ? Math.max(Date.parse(kept.nextAt), nextLook) : Date.parse(kept.nextAt);
    return { state: "waiting", error: String(kept.error ?? "").slice(0, 500), nextAt: new Date(next).toISOString(), ...(kept.unreached ? { unreached: true } : {}), ...(kept.limited ? { limited: true } : {}) };
  }

  // Whether the companion has a take: its listener gave it to the seat, the seat answers it now, or a reply names it. What
  // the listener wrote down and is still giving (`giving`, mia-listen.mjs) has not reached the seat.
  function heardThere(episode, take, presence) {
    const seat = readJsonFile(join(listenerDir, `${placeKey(episode)}.json`));
    const among = (keys) => (Array.isArray(keys) ? keys : []).some((key) => String(key).startsWith(`${take}:`));
    return (!among(seat?.giving?.keys) && (among(seat?.delivered) || (["answering", "answered"].includes(presence.state) && presence.takes.includes(take))))
      || readReplies(repliesDir, episode).some((reply) => takesAnswered(reply).includes(take));
  }

  function doneAnswer(meta) {
    const presence = presenceOf(meta.episode);
    const words = wordsOf(meta.episode, meta.take);
    return {
      success: true, episode: meta.episode, take: meta.take, bytes: meta.bytes, already: meta.state,
      listening: presence.state !== "away", presence, english: "",
      ...(words.error ? { transcriptError: words.error, transcriptRetryAt: words.nextAt ?? null, ...(words.unreached ? { transcriptUnreached: true } : {}), ...(words.limited ? { transcriptLimited: true } : {}) } : {}),
    };
  }

  // GET /api/takes/part?rec= — where a recording is, for the phone that made it: it asks before it sends again after a lost
  // answer, and says on its page what gaia says here. state: none, open (gaia holds `bytes` of it, `whole` once it has
  // the last one), stored or recovered (it is `take`). `coming`: how much of the whole recording has come in so far.
  function whereIs(rec) {
    const meta = readPartMeta(rec);
    const said = {
      success: true, rec, state: meta?.state ?? "none", bytes: meta?.bytes ?? 0, take: meta?.take ?? null, whole: meta?.whole === true,
      updatedAt: meta?.updatedAt ?? null, ...(meta?.message ? { message: meta.message } : {}), ...(meta?.recoveredTake ? { recovered: meta.recoveredTake } : {}),
      ...(coming.has(rec) ? { coming: coming.get(rec) } : {}), ...(meta?.written ? { written: true } : {}), ...(meta?.quiet ? { quiet: quietShown(meta) } : {}),
      ...(isStuck(meta) ? { stuck: String(meta.lastError ?? "").slice(0, 300), nextTry: new Date(nextTry(meta) || Date.now()).toISOString() } : {}),
    };
    if (!meta?.take || meta.state === "open") return said;
    try {
      const done = doneAnswer(meta);
      return { ...done, ...said, words: wordsOf(meta.episode, meta.take), heard: heardThere(meta.episode, meta.take, done.presence) };
    } catch { return said; } // its episode is no longer there: gaia still says that it has it
  }

  // ---------- a recording that holds no sound ----------
  // The page asks (`quiet=ask`), and gaia measures the whole recording before it is a take. Without sound it is held: the
  // page says it, and the person sends what they typed, or records again. Nobody answered after the time gaia gives a
  // stopped recording: it is stored as a take, so a soft voice under the line is not lost (jgwill/miadi-orchestration-kit#390).
  // `sound`: its companion listens to the sound itself, so the person may send it as it is.
  const quietShown = ({ quiet, state, episode }) => ({ seconds: quiet.seconds, asked: state === "open" && !quiet.answer, ...(companionAt(episode).hearsSound ? { sound: true } : {}) });
  const asksStill = (meta, now) => Boolean(meta?.quiet) && !meta.quiet.answer && now - Date.parse(meta.quiet.at) < partStaleMs;
  async function heldQuiet(rec, path) {
    const meta = readPartMeta(rec);
    if (!meta || meta.state !== "open" || meta.sound || meta.recoveredTake) return null;
    const heard = await loudestOf(path);
    if (!withoutSound(heard)) return null;
    const seconds = Math.max(1, Math.round(heard.seconds));
    // What was typed stays with the person: they send it, or it goes with their next recording.
    writePartMeta({ ...readPartMeta(rec), quiet: { seconds, at: new Date().toISOString() }, message: "" });
    log(`recording ${rec}: ${seconds} seconds without sound, held until the person says what to do`);
    return { success: true, held: true, rec, episode: meta.episode, bytes: meta.bytes, quiet: quietShown(readPartMeta(rec)) };
  }
  // POST /api/takes/quiet?episode=&rec=&do=send|aside[&message=] — what the person answered. Aside, it is no take, and its
  // sound stays with gaia. `send`: it goes as it is, for a companion who listens to the sound.
  async function answerQuiet(url) {
    placeOf(url);
    const rec = recordingId(url), act = url.searchParams.get("do");
    const message = messageId(url);
    if (!rec || !["send", "aside"].includes(act)) throw new Refusal(400, "name the recording (rec), and do=send or do=aside");
    return serial(async () => {
      const meta = readPartMeta(rec);
      if (!meta?.quiet) throw new Refusal(404, `gaia holds no recording ${rec} without sound`);
      if (meta.state !== "open") return meta.take ? doneAnswer(meta) : { success: true, rec, aside: true };
      if (act === "aside") {
        writePartMeta({ ...meta, state: "aside", quiet: { ...meta.quiet, answer: act }, closedAt: new Date().toISOString() });
        log(`recording ${rec}: put aside by the person, its sound stays in the uploads`);
        return { success: true, rec, aside: true };
      }
      writePartMeta({ ...meta, quiet: { ...meta.quiet, answer: act }, ...(message ? { message } : {}) });
      const stored = await storeHeld(rec);
      if (!stored) throw new Refusal(503, "gaia holds the sound and could not store it yet; it tries again by itself");
      return stored;
    });
  }

  // POST /api/takes/part?rec=&offset=&episode=&ceremony= — the next bytes of a take still recording.
  // `offset` is how many bytes the page believes gaia holds. A resent part is ignored, an
  // overlapping one keeps only its new tail, and a gap is answered 409 with what gaia has.
  async function appendPart(req, url) {
    const { episode, ceremony } = placeOf(url);
    const rec = recordingId(url);
    if (!rec) throw new Refusal(400, "a part needs the recording's id (rec)");
    const type = String(req.headers["content-type"] ?? "").split(";")[0].trim().toLowerCase();
    const extension = EXTENSIONS[type];
    if (!extension) throw new Refusal(415, `record as audio/mp4 (received ${type || "no content type"})`);
    const offset = Number(url.searchParams.get("offset") ?? "0");
    if (!Number.isInteger(offset) || offset < 0) throw new Refusal(400, "offset is a whole number of bytes");
    const purpose = url.searchParams.get("purpose") || "";
    if (purpose && !PURPOSES.has(purpose)) throw new Refusal(400, `unknown purpose: ${purpose}`);
    const canvas = cleanContext(url.searchParams.get("context"));
    const message = messageId(url);
    const paused = url.searchParams.get("paused") === "1";
    const body = await readBody(req, MAX_BYTES);

    const now = new Date().toISOString();
    const meta = readPartMeta(rec) ?? {
      rec, episode, type, extension, purpose,
      ...(canvas ? { canvas } : {}),
      from: requester(req.headers),
      ...(url.searchParams.get("start") === "0" ? { start: "0" } : {}),
      state: "open", bytes: 0, startedAt: now, diagnostics: [],
    };
    // gaia stored what it held as a take while no part reached it, and the phone kept recording. Episode
    // 587, recording mxidsuon-ypbqsbfb: gaia's network dropped at 02:50:20Z and came back ten minutes
    // later; the take kept 419 s of about ten minutes. The recording opens again and the phone sends it
    // from its start, so the take stored from it has its end and names the partial one.
    // The same when a second page of the phone sent as the whole what this one still records (`cutShort`).
    if (cutShort(meta) && offset + body.length > meta.bytes) {
      writePartMeta({ ...meta, state: "open", bytes: 0, whole: false, recoveredTake: meta.take, take: undefined, closedAt: undefined, reopenedAt: now, updatedAt: now });
      log(`recording ${rec}: the phone holds more than the ${meta.bytes} bytes stored as take ${meta.take}; opened again, from its start`);
      return {
        success: false, conflict: true, reopened: true, rec, bytes: 0, recovered: meta.take,
        error: `gaia stored the first ${meta.bytes} bytes as take ${meta.take} while no part reached it; send the recording again from its start`,
      };
    }
    if (meta.state !== "open") return { success: true, rec, state: meta.state, take: meta.take, bytes: meta.bytes };
    if (meta.whole) return { success: true, rec, bytes: meta.bytes }; // being stored: what comes after it waits for the next part
    if (offset > meta.bytes) return { success: false, conflict: true, rec, bytes: meta.bytes, error: `gaia holds ${meta.bytes} bytes of this recording` };
    const fresh = body.subarray(Math.min(body.length, meta.bytes - offset));
    if (meta.bytes + fresh.length > MAX_BYTES) throw new Refusal(413, `a take is limited to ${MAX_BYTES / 1024 / 1024} MB`);
    mkdirSync(uploadsDir, { recursive: true });
    if (fresh.length) appendFileSync(partPath(rec), fresh, { mode: 0o600 });
    const bytes = meta.bytes + fresh.length;
    writePartMeta({ ...meta, episode, ceremony, message, paused, bytes, updatedAt: now });
    // Measured until the first sound comes. `silent` is how many seconds hold none, and the page tells the person while
    // they still speak.
    if (meta.sound || !fresh.length) return { success: true, rec, bytes };
    const heard = await loudestOf(partPath(rec));
    const held = readPartMeta(rec);
    if (heard.peak !== null && !withoutSound(heard) && held?.state === "open") writePartMeta({ ...held, sound: true });
    return { success: true, rec, bytes, ...(withoutSound(heard) ? { silent: Math.round(heard.seconds) } : {}) };
  }

  // POST /api/takes/diagnostic {rec, episode, ...} — what the page saw when recording went
  // wrong, kept with the recording and written to the service log.
  async function recordDiagnostic(req) {
    const body = await readJson(req);
    const rec = String(body.rec ?? "");
    if (!RECORDING_ID.test(rec)) throw new Refusal(400, "a diagnostic names its recording (rec)");
    const note = JSON.stringify(body).slice(0, MAX_DIAGNOSTIC_CHARS);
    // A phone whose network came back sends again what got no answer: `id` tells the same note from a new one.
    const id = RECORDING_ID.test(String(body.id ?? "")) ? String(body.id) : "";
    const meta = readPartMeta(rec);
    const said = { success: true, rec, held: meta?.bytes ?? 0, state: meta?.state ?? "none" };
    if (id && (meta ? (meta.diagnostics ?? []).some((one) => one.id === id) : diagnosticKept(id))) return said;
    log(`recording ${rec}: ${note}`);
    const kept = { at: new Date().toISOString(), ...(id ? { id } : {}), note };
    if (meta) writePartMeta({ ...meta, diagnostics: [...(meta.diagnostics ?? []), kept].slice(-20) });
    else keepDiagnostic({ rec, ...kept });
    return said;
  }
  const diagnosticsPath = join(uploadsDir, DIAGNOSTICS);
  function diagnosticKept(id) {
    try { return readFileSync(diagnosticsPath, "utf8").includes(`"id":${JSON.stringify(id)},"note"`); } catch { return false; }
  }
  function keepDiagnostic(line) {
    try {
      mkdirSync(uploadsDir, { recursive: true });
      if (existsSync(diagnosticsPath) && statSync(diagnosticsPath).size > MAX_DIAGNOSTICS_BYTES) renameSync(diagnosticsPath, `${diagnosticsPath}.1`);
      appendFileSync(diagnosticsPath, `${JSON.stringify(line)}\n`, { mode: 0o600 });
    } catch (error) {
      log(`recording ${line.rec}: what the page saw is in this journal only: ${error.message}`);
    }
  }

  // What the seat of a conversation is told once: a recording that gaia holds for it and could not store, and a beat that a
  // person settled or refused (./beat.mjs).
  const stuck = new Set(); // as the last sweep found them
  function untold(episode) {
    const beats = finder.untold(episode, placeWords(episode));
    return [...beats, ...[...stuck].map(readPartMeta).filter((meta) => isStuck(meta) && !meta.told && meta.episode === episode).map((meta) => ({
      rec: meta.rec,
      line: `A ${meta.written ? "MESSAGE" : "RECORDING"} WAITS ON GAIA in ${placeWords(episode)}, no person wrote this. The capture service could not put the ${meta.written ? "written message" : "recording"} ${meta.rec}, begun ${String(meta.startedAt).slice(0, 16).replace("T", " ")} UTC, `
        + `in the conversation after ${TRIES_AT_ONCE} tries: ${clean(meta.lastError, 200).replace(/\.$/, "")}. gaia holds ${meta.whole || meta.written ? "it whole" : "what arrived of it"}, and tries again every hour and after each start of the service. `
        + `Nobody has ${meta.written ? "read" : "heard"} it yet. Find what stops it and repair that. You are told this once.`,
    }))];
  }
  function toldSeat(rec) {
    if (finder.toldSeat(rec)) return;
    const meta = readPartMeta(rec);
    if (meta) keepPartMeta({ ...meta, told: new Date().toISOString() });
  }

  // Parts that stopped growing and were never finished become takes, so a phone that
  // crashed, lost its network or threw away its recorder still leaves what gaia received.
  async function recoverParts({ now = Date.now() } = {}) {
    let names = [];
    try { names = readdirSync(uploadsDir).filter((name) => /^rec-.+\.json$/.test(name)); } catch (_) { return []; }
    const recovered = [];
    for (const name of names) {
      const rec = name.slice(4, -5);
      const meta = readPartMeta(rec);
      if (isStuck(meta)) stuck.add(rec); else stuck.delete(rec);
      if (!meta || meta.state !== "open" || (!meta.bytes && !meta.written) || (isStuck(meta) && now < nextTry(meta))) continue;
      if (coming.has(rec)) continue; // its whole recording is coming in, or is being stored
      if (asksStill(meta, now)) continue; // the page asks the person what to do with a recording that holds no sound
      if (!meta.whole && !meta.written && now - Date.parse(meta.updatedAt ?? meta.startedAt) < (meta.paused ? Math.max(partStaleMs, pausedStaleMs) : partStaleMs)) continue;
      const answer = await serial(() => storeHeld(rec, now));
      if (answer) recovered.push(answer);
    }
    return recovered;
  }

  // One recording, or one written message, gaia holds and has not stored. Answers what storeFile answers, or null when
  // it could not be stored, which its record then says. Runs inside serial().
  async function storeHeld(rec, now = Date.now()) {
    const fresh = readPartMeta(rec);
    if (!fresh || fresh.state !== "open" || coming.has(rec) || asksStill(fresh, now)) return null;
    let file = "";
    try {
      if (fresh.written) return await storeWritten(rec);
      // A file the person chose is kept as they gave it. What a phone recorded is made whole for every reader.
      if (fresh.file) await copyFile(partPath(rec), file = partPath(rec).replace(/\.part$/, `.${fresh.extension}`));
      else file = await playable(partPath(rec), fresh.extension);
      const stored = await storeFile({ path: file, bytes: fresh.bytes, episode: fresh.episode, ceremony: fresh.ceremony ?? "", purpose: fresh.purpose, from: fresh.from ?? { login: fresh.recordedBy ?? "" }, canvas: fresh.canvas ?? null, by: "recovery", message: fresh.message ?? "", start: fresh.start, rec, file: fresh.file ?? "" });
      const lastPartAt = fresh.updatedAt ?? fresh.startedAt;
      const supersedes = fresh.recoveredTake;
      // The network can come back while the words are written: what came then is not in this take. The recording stays
      // open with all gaia holds of it, and is stored too, as for a start stored before the phone came back.
      const held = readPartMeta(rec) ?? fresh;
      const more = held.bytes > fresh.bytes;
      const whole = fresh.whole === true || (held.whole === true && held.bytes === fresh.bytes);
      // Whole, its end is not missing, and the page has nothing to say about it.
      if (!whole || supersedes) noteRecovery(fresh.episode, stored.take, { rec, bytes: fresh.bytes, ...(whole ? {} : { lastPartAt }), recoveredAt: new Date().toISOString(), ...(supersedes ? { supersedes } : {}), ...(TAKE_ID.test(held.beside) ? { beside: held.beside } : {}) });
      if (supersedes) noteRecovery(fresh.episode, supersedes, { supersededBy: stored.take });
      if (more) writePartMeta({ ...held, ...UNTRIED, recoveredTake: stored.take });
      else await closePart(rec, { state: whole ? "stored" : "recovered", take: stored.take, ...(supersedes ? { supersedes } : {}) });
      log(`recording ${rec}: recovered ${fresh.bytes} bytes as take ${stored.take} in ${fresh.episode}; ${whole ? "it had arrived whole" : `no part reached gaia after ${lastPartAt}`}${supersedes ? `; it holds more than take ${supersedes}` : ""}${more ? `; ${held.bytes} bytes are here now, and are stored next` : ""}`);
      if (fresh.start === "0") alone.add(stored.take);
      if (!stored.transcriptError) await bringCompanion({ episode: fresh.episode, take: stored.take, purpose: fresh.purpose });
      return stored;
    } catch (error) {
      const why = error instanceof Error ? error.message : String(error);
      // Its record as it is now: what came meanwhile is in the file, and stays counted.
      const attempts = (fresh.attempts ?? 0) + 1;
      keepPartMeta({ ...(readPartMeta(rec) ?? fresh), attempts, triedAt: new Date().toISOString(), lastError: why });
      if (attempts >= TRIES_AT_ONCE) stuck.add(rec);
      log(`recording ${rec}: recovery failed (try ${attempts}): ${why}${attempts === TRIES_AT_ONCE ? "; gaia tries again every hour and after each start, and its companion is told once" : ""}`);
      return null;
    } finally {
      if (file) await rm(file, { force: true });
    }
  }
  const sweep = () => {
    try { drafts.sweep(MESSAGE_KEEP_MS); } catch (_) { /* the next sweep tries again */ }
    return recoverParts().catch(() => {});
  };
  const look = () => {
    nextLook = Date.now() + lookEveryMs;
    return retryTranscripts().catch(() => {});
  };
  if (recoverEveryMs > 0) {
    setTimeout(sweep, 5_000).unref?.();
    setInterval(sweep, recoverEveryMs).unref?.();
    setTimeout(look, 5_000).unref?.();
    setInterval(look, lookEveryMs).unref?.();
  }

  async function storeTake(req, url) {
    const { episode, ceremony } = placeOf(url);
    // A sound file made elsewhere, by the name the person's device gives it: known by its bytes, and by no header.
    const file = url.searchParams.has("file") ? fileName(url.searchParams.get("file")) || "a sound file" : "";
    let type = String(req.headers["content-type"] ?? "").split(";")[0].trim().toLowerCase();
    let extension = file ? "sound" : EXTENSIONS[type];
    if (!extension) throw new Refusal(415, `record as audio/mp4 (received ${type || "no content type"})`);

    const purpose = url.searchParams.get("purpose") || "";
    if (purpose && !PURPOSES.has(purpose)) throw new Refusal(400, `unknown purpose: ${purpose}`);
    const rec = recordingId(url);
    const given = cleanContext(url.searchParams.get("context"));
    const start = url.searchParams.get("start") || "";
    const message = messageId(url);
    const upload = await receive(req, uploadsDir, extension, (bytes) => { if (rec) coming.set(rec, bytes); }, file ? MAX_SOUND_BYTES : MAX_BYTES)
      .catch((error) => { coming.delete(rec); throw error; });
    const from = requester(req.headers);
    try {
      if (file) {
        type = soundTypeOf(upload.path) ?? "";
        if (!type) throw new Refusal(415, "gaia takes m4a, mp3, wav, ogg and webm sound files");
        await soundFile(upload.path);
        extension = SOUND_TYPES[type];
        const named = upload.path.replace(/sound$/, extension);
        renameSync(upload.path, named);
        upload.path = named;
      }
      const held = rec ? holdWhole(rec, upload, { episode, ceremony, type, extension, purpose, canvas: given, start, message, from, file }) : "";
      const quiet = held && !file && url.searchParams.get("quiet") === "ask" ? await heldQuiet(held, upload.path) : null;
      if (quiet) return quiet;
      const answer = await serial(async () => {
        // Sent again after gaia already stored its parts: answer with that take, never a second one.
        const earlier = held ? readPartMeta(held) : null;
        // Unless gaia recovered only the start: the phone sends more than gaia held, and that is the
        // end the recovered take is missing. It is stored too, and the partial take names it.
        // Or unless more of it comes than what was stored as the whole: a second page of the phone once sent what the
        // first was still recording, and the end the first one sent was answered "already stored".
        const longer = cutShort(earlier) && upload.bytes > (earlier.bytes ?? 0);
        if (earlier && earlier.state !== "open" && earlier.take && !longer) return doneAnswer(earlier);
        if (earlier?.state === "aside") return { success: true, rec: held, episode, aside: true };
        const canvas = given ?? earlier?.canvas ?? null;
        const answer = await storeFile({ path: upload.path, bytes: upload.bytes, episode, ceremony, purpose, from, canvas, message, start, rec: held, file });
        const partial = longer ? earlier.take : earlier?.recoveredTake;
        if (partial) {
          noteRecovery(earlier.episode || episode, partial, { supersededBy: answer.take });
          noteRecovery(episode, answer.take, { rec, bytes: upload.bytes, supersedes: partial });
          answer.supersedes = partial;
          log(`recording ${rec}: the whole recording, ${upload.bytes} bytes, is take ${answer.take}; take ${partial} held the first ${earlier.bytes || "?"} bytes gaia received`);
        }
        if (held) await closePart(held, { state: "stored", take: answer.take, bytes: upload.bytes, whole: true, ...(partial ? { supersedes: partial } : {}) });
        return answer;
      });
      // Once the transcript is ready. A take sent again (already stored) starts nothing. One without a
      // transcript starts her when its words arrive (retryTranscript).
      if (answer?.take && !answer.already) {
        if (start === "0") alone.add(answer.take);
        const companion = answer.transcriptError
          ? (start === "1" ? { state: "held", takes: [answer.take], detail: "no transcript yet, so no seat was started" } : null)
          : await bringCompanion({ episode: answer.episode, take: answer.take, purpose, start });
        if (companion) {
          answer.companion = companion;
          answer.presence = presenceOf(answer.episode);
        }
      }
      return answer;
    } finally {
      coming.delete(rec);
      await rm(upload.path, { force: true });
    }
  }

  // ---------- a ceremony is a shared creation (./shared-creation.mjs, jgwill/Miadi#1440) ----------
  // Whose touch this is. On the door of another network, only the logins this host names are asked about in Miadi.
  const NOT_ASKED = "This host does not ask Miadi about the people of your network yet, so it cannot tell who you are there.";
  // This host says who somebody is in Miadi for its own person alone, on its own network. Whoever another network says they
  // are, by its gateway or on the guests' door, is whom Miadi knows by that login, or nobody.
  const asking = (asker, login, network) => (asker.kind === "person" && isOwn(login) && network !== "gateway" ? hostAccess : askAccess);
  async function touching(req, asker) {
    const touch = await touchOf(req);
    if (touch.login) touch.ask = asking(asker, touch.login, touch.by?.network);
    return touch.why || asker.kind === "person" || (asker.kind === "guest" && asker.seat) ? touch : { code: "guest", why: NOT_ASKED };
  }
  async function readAgreement(req, url, asker) {
    const place = url.searchParams.get("episode") || defaultEpisode;
    const root = episodeDir(chronicleRoot, place);
    const ceremony = parsePlace(place)?.ceremony || (parseComposition(place) ? "" : rootCeremony(root));
    if (!ceremony) return { success: true, ceremony: "" };
    const touch = await touching(req, asker);
    const login = touch.login ?? (asker.kind === "person" || asker.seat ? asker.login : "");
    return agreement.read(ceremony, login, touch, touch.ask ?? asking(asker, login));
  }
  // The button of this page (JSON), and the button of a ceremony's page on a listed site (a form, which goes back there).
  // It is not among the routes `admit` opens: it asks for no conversation, and lets nobody in without a touch of their
  // own and a seat in the ceremony.
  async function postAgreement(req, res, asker) {
    const form = String(req.headers["content-type"] ?? "").startsWith("application/x-www-form-urlencoded");
    const body = form ? Object.fromEntries(new URLSearchParams(await readText(req, 16 * 1024))) : await readJson(req, 16 * 1024);
    const from = sentFrom(req.headers, siteOrigins);
    let done = "", refused = null;
    try {
      if (from !== (form ? "site" : "page")) throw Object.assign(new Refusal(403, "This was not sent by a page of Miadi, so nothing was kept."), { code: "failed" });
      const touch = await touching(req, asker);
      if (touch.why) throw Object.assign(new Refusal(403, touch.why), { code: touch.code });
      done = await agreement.act(touch, body);
    } catch (error) {
      if (!error?.status) throw error;
      refused = error;
    }
    if (!form) {
      if (refused) sendJson(res, refused.status, { success: false, code: refused.code ?? "failed", error: refused.message });
      else sendJson(res, 200, { success: true, done });
      return;
    }
    const back = from === "site" ? wayBack(body.back, siteOrigins, { done, refused: refused && (refused.code ?? "failed") }) : null;
    if (back) { res.writeHead(303, { location: back, "cache-control": "no-store" }).end(); return; }
    const words = refused?.message ?? (done === "stopped" ? "You stopped. What was made before stays shared." : "You accepted. We make this together.");
    res.writeHead(refused?.status ?? 200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'" });
    res.end(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>We make this together</title><body style="margin:0;padding:24px;background:#0b1512;color:#e8f1ec;font:1.1rem/1.5 system-ui">${words.replace(/[&<>]/g, (sign) => `&#${sign.charCodeAt(0)};`)}</body></html>`);
  }

  const handle = async function handle(req, res, { guestsOnly = false } = {}) {
    const url = new URL(req.url ?? "/", "http://phone-capture");
    try {
      if (guestsOnly) for (const name of ["x-miadi-login", "x-miadi-since"]) delete req.headers[name]; // Miadi is on this machine, and never comes by that door
      const asker = askerOf(req.headers, { guestsOnly });
      // The listed origins (the trading chart, a stateloom canvas) may send takes and read the
      // conversation. A reply is still posted from this host only (postReply checks it).
      if (url.pathname.startsWith("/api/") && req.headers.origin) {
        const allowed = CORS_ORIGINS.includes(req.headers.origin);
        if (allowed) {
          res.setHeader("access-control-allow-origin", req.headers.origin);
          res.setHeader("vary", "origin");
        }
        if (req.method === "OPTIONS") {
          if (!allowed) throw new Refusal(403, `origin not allowed: ${req.headers.origin}`);
          res.writeHead(204, {
            "access-control-allow-methods": "GET, POST, DELETE",
            "access-control-allow-headers": "content-type",
            "access-control-max-age": "600",
          }).end();
          return;
        }
      }
      if (req.method === "POST" && url.pathname === "/api/agreement") { await postAgreement(req, res, asker); return; }
      const access = asker.kind === "guest" && asker.seat ? await askAccess(asker.login) : null;
      const unknown = asker.kind === "guest" && asker.seat === true && !access && Boolean(String(process.env.MIADI_ACCOUNT_TOKEN ?? "").trim());
      const guest = asker.kind === "guest" ? await admit(req, url, { login: asker.login, access, ...(unknown ? { unknown } : {}) }) : null;
      if (!guest) admitRelayed(url, requester(req.headers));
      if (req.method === "GET" && (url.pathname === "/" || url.pathname === "/index.html")) {
        res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
        createReadStream(join(HERE, "public", "index.html")).pipe(res);
        return;
      }
      const lib = url.pathname.match(/^\/lib\/companion-message\/(index|extras|menu|on-the-go|on-the-go-state)\.js$/);
      if (lib && req.method === "GET") {
        res.writeHead(200, { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-store" });
        createReadStream(join(MESSAGE_LIB, `${lib[1]}.js`)).pipe(res);
        return;
      }
      // What the On-the-go mode says, made once and carried by the package. A phone asks for a sound by ranges.
      const said = url.pathname.match(/^\/lib\/companion-message\/sounds\/((?:en|fr)\/[a-z-]{1,40}(?:\.[a-z]{1,20})?\.mp3|(?:up|down)\.wav)$/);
      if (said && req.method === "GET") {
        const file = join(MESSAGE_LIB, "..", "sounds", said[1]);
        if (!existsSync(file)) throw new Refusal(404, "no such sound");
        await serveFileRanged(req, res, file, said[1].endsWith(".wav") ? "audio/wav" : "audio/mpeg");
        return;
      }
      if (url.pathname.startsWith("/api/messages/")) {
        const body = req.method === "POST" ? { body: Readable.toWeb(req), duplex: "half" } : {};
        const out = await messages(new Request(url, { method: req.method, headers: { "content-type": req.headers["content-type"] ?? "" }, ...body }));
        res.writeHead(out.status, Object.fromEntries(out.headers)).end(Buffer.from(await out.arrayBuffer()));
        return;
      }
      // One picture that came with a take, for the conversation on the page.
      const pictureRoute = url.pathname.match(/^\/api\/takes\/(\d{12})\/pictures\/([\w.-]{1,20})$/);
      if (pictureRoute && req.method === "GET") {
        const folder = takeFolder(url.searchParams.get("episode") || defaultEpisode, pictureRoute[1], { written: true });
        const found = takePicture(folder, pictureRoute[2]);
        if (!found) throw new Refusal(404, `take ${pictureRoute[1]} has no picture ${pictureRoute[2]}`);
        res.writeHead(200, pictureHeaders(found.type));
        createReadStream(found.path).pipe(res);
        return;
      }
      // One sound file that came with a message, for whoever reads the conversation. A phone asks for it by ranges.
      const soundRoute = url.pathname.match(/^\/api\/takes\/(\d{12})\/sounds\/([\w.-]{1,20})$/);
      if (soundRoute && (req.method === "GET" || req.method === "HEAD")) {
        const found = takeSound(takeFolder(url.searchParams.get("episode") || defaultEpisode, soundRoute[1], { written: true }), soundRoute[2]);
        if (!found) throw new Refusal(404, `take ${soundRoute[1]} has no sound file ${soundRoute[2]}`);
        res.setHeader("x-content-type-options", "nosniff");
        await serveFileRanged(req, res, found.file, found.type);
        return;
      }
      if (req.method === "GET" && url.pathname === "/api/health") {
        sendJson(res, 200, guest ? { success: true, build: BUILD } : { success: true, pid: process.pid, build: BUILD, defaultEpisode, capture: service.status() });
        return;
      }
      if (req.method === "GET" && url.pathname === "/api/links") {
        sendJson(res, 200, { success: true, ...linkBases });
        return;
      }
      if (req.method === "GET" && url.pathname === "/api/handoff") {
        const episode = url.searchParams.get("episode") || defaultEpisode;
        episodeDir(chronicleRoot, episode);
        const href = handoffLink(service.config.publicBaseUrl, episode);
        sendJson(res, 200, href
          ? { success: true, episode, phone: { label: "Phone page", href } }
          : { success: true, episode, phone: null, reason: "this service has no tailnet address: its public base is not https" });
        return;
      }
      if (req.method === "GET" && url.pathname === "/api/episodes") {
        sendJson(res, 200, listHomes(guest));
        return;
      }
      if (req.method === "GET" && url.pathname === "/api/conversations/open") { sendJson(res, 200, listOpen(guest)); return; }
      if (url.pathname === "/api/conversations") {
        if (req.method === "GET") { sendJson(res, 200, listPlaces(url, guest)); return; }
        if (req.method === "POST") { sendJson(res, 200, await postConversation(req, guest, asker)); return; }
      }
      if (req.method === "POST" && url.pathname === "/api/takes/part") {
        const out = await appendPart(req, url);
        sendJson(res, out.conflict ? 409 : 200, out);
        return;
      }
      if (req.method === "GET" && url.pathname === "/api/takes/part") {
        const rec = recordingId(url);
        if (!rec) throw new Refusal(400, "name the recording (rec)");
        sendJson(res, 200, whereIs(rec));
        return;
      }
      if (req.method === "POST" && url.pathname === "/api/takes/diagnostic") {
        sendJson(res, 200, await recordDiagnostic(req));
        return;
      }
      // POST /api/takes/<take>/transcribe {episode} — the page's Retry transcription.
      const transcribeRoute = url.pathname.match(/^\/api\/takes\/(\d{12})\/transcribe$/);
      if (transcribeRoute && req.method === "POST") {
        const body = await readJson(req);
        const out = await retryTranscript({ episode: typeof body.episode === "string" && body.episode ? body.episode : defaultEpisode, take: transcribeRoute[1], by: "person", start: url.searchParams.get("start") === "0" ? "0" : "" });
        sendJson(res, out.success ? 200 : 502, out);
        return;
      }
      const beatRoute = url.pathname.match(/^\/api\/takes\/(\d{12})\/beat(?:\/([\w.-]{1,40}))?$/);
      if (beatRoute && !beatRoute[2] && req.method === "POST") { sendJson(res, 200, await postBeat(req, beatRoute[1])); return; }
      // The recording with its clicks. It holds a person's voice, so whoever does not read the take does not hear it.
      if (beatRoute?.[2] && (req.method === "GET" || req.method === "HEAD")) {
        const file = join(takeFolder(url.searchParams.get("episode") || defaultEpisode, beatRoute[1]), beatRoute[2]);
        if (!isClick(beatRoute[2], beatRoute[1]) || !existsSync(file)) throw new Refusal(404, `take ${beatRoute[1]} has no clicks ${beatRoute[2]}`);
        await serveFileRanged(req, res, file, "audio/mp4");
        return;
      }
      if (req.method === "POST" && ["/api/takes", "/api/takes/written", "/api/takes/quiet"].includes(url.pathname)) {
        const kept = await (url.pathname === "/api/takes" ? storeTake(req, url) : url.pathname === "/api/takes/written" ? postWritten(req, url) : answerQuiet(url));
        sendJson(res, 200, kept.presence ? { ...kept, presence: presenceFor(guest, requester(req.headers), kept.episode, kept.presence) } : kept);
        return;
      }
      if (req.method === "POST" && url.pathname === "/api/companion/start") {
        sendJson(res, 200, await postCompanionStart(req, asker));
        return;
      }
      if (url.pathname === "/api/recorder") {
        if (req.method === "POST") { sendJson(res, 200, await postRecorder(req)); return; }
        if (req.method === "GET") {
          const episode = url.searchParams.get("episode") || defaultEpisode;
          episodeDir(chronicleRoot, episode);
          sendJson(res, 200, { success: true, episode, ...recorderState(episode) });
          return;
        }
      }
      if (req.method === "GET" && url.pathname === "/api/agreement") { sendJson(res, 200, await readAgreement(req, url, asker)); return; }
      if (req.method === "GET" && url.pathname === "/api/thread") {
        sendJson(res, 200, await listThread(url, requester(req.headers), guest, asker));
        return;
      }
      if (url.pathname === "/api/replies") {
        if (req.method === "POST") { sendJson(res, 200, await postReply(req)); return; }
        if (req.method === "GET") { sendJson(res, 200, await listReplies(url, requester(req.headers), guest, asker)); return; }
      }
      const mailed = url.pathname.match(/^\/t\/([0-9a-f-]{36})$/);
      if (req.method === "GET" && mailed) { res.writeHead(302, { location: followTold(mailed[1], guest), "cache-control": "no-store" }).end(); return; }
      if (req.method === "POST" && url.pathname === "/api/tell") { sendJson(res, 200, await postTell(req, asker)); return; }
      if (req.method === "POST" && url.pathname === "/api/piece-failures") { sendJson(res, 200, await postPieceFailure(req, guest)); return; }
      if (req.method === "POST" && url.pathname === "/api/pins") { sendJson(res, 200, await postPin(req, guest, asker)); return; }
      if (req.method === "GET" && url.pathname === "/api/rulings") { sendJson(res, 200, listRulings(url)); return; }
      const rulingRoute = url.pathname.match(/^\/api\/rulings\/(rg-\d{17}-\d+)$/);
      if (rulingRoute && req.method === "POST") { sendJson(res, 200, await postRuling(req, rulingRoute[1])); return; }
      const stepRoute = url.pathname.match(/^\/api\/replies\/([0-9a-f-]{36})\/steps\/(\d{1,2})\/audio$/);
      if (stepRoute && (req.method === "GET" || req.method === "HEAD")) {
        const [, id, at] = stepRoute;
        const reply = findReply(repliesDir, id);
        const index = Number(at);
        if (!reply?.steps?.[index]) throw new Refusal(404, `no step ${index} in reply ${id}`);
        const file = stepAudio(repliesDir, id, index);
        if (!existsSync(file)) await voiceReply(id);
        await serveFileRanged(req, res, file, "audio/mpeg");
        return;
      }
      const sharingRoute = url.pathname.match(/^\/api\/replies\/([0-9a-f-]{36})\/files\/(\d)\/sharing$/);
      if (sharingRoute && req.method === "POST") { sendJson(res, 200, await postSharing(req, asker, sharingRoute[1], sharingRoute[2])); return; }
      const fileRoute = url.pathname.match(/^\/api\/replies\/([0-9a-f-]{36})\/files\/(\d|[0-9a-f]{12})$/);
      if (fileRoute && (req.method === "GET" || req.method === "HEAD")) {
        const reply = findReply(repliesDir, fileRoute[1]), index = cardAt(reply, fileRoute[2]), reader = await readerOf(guest, requester(req.headers));
        const found = cardFile(chronicleRoot, reply, index);
        const answer = found && reader ? (await answersFor(reply.episode, [reply], reader)).get(`${reply.id}/${index}`) : null;
        if (answer) traceOf(answer.answer === "share" ? "opened" : "held", reply, answer, reader);
        // A file that does not go answers as one that is not there.
        if (!found || (answer && answer.answer !== "share")) throw new Refusal(404, "this reply names no such file");
        res.setHeader("x-content-type-options", "nosniff");
        if (SERVED_POLICY[found.type]) res.setHeader("content-security-policy", SERVED_POLICY[found.type]);
        await serveFileRanged(req, res, found.path, found.type);
        return;
      }
      const replyRoute = url.pathname.match(/^\/api\/replies\/([0-9a-f-]{36})\/(voice|audio|feedback)$/);
      if (replyRoute) {
        const [, id, what] = replyRoute;
        if (what === "feedback" && req.method === "POST") { sendJson(res, 200, await giveFeedback(req, id)); return; }
        if (what === "voice" && req.method === "POST") { sendJson(res, 200, await voiceReply(id)); return; }
        if (what === "audio" && (req.method === "GET" || req.method === "HEAD")) {
          const file = join(repliesDir, "audio", `${id}.mp3`);
          // Render on demand, so a play started inside the tap does not need a second one.
          if (!existsSync(file)) await voiceReply(id);
          await serveFileRanged(req, res, file, "audio/mpeg");
          return;
        }
      }
      // The registration uri every take carries answers here.
      const audioPrefix = "/api/captures/audio/";
      if ((req.method === "GET" || req.method === "HEAD") && url.pathname.startsWith(audioPrefix)) {
        const filename = decodeURIComponent(url.pathname.slice(audioPrefix.length));
        const filepath = service.store.takePath(filename);
        if (!existsSync(filepath)) throw new Refusal(404, `no such take: ${filename}`);
        await serveFileRanged(req, res, filepath, mimeOf(filename));
        return;
      }
      throw new Refusal(404, `no such route: ${req.method} ${url.pathname}`);
    } catch (error) {
      const status = error instanceof Refusal ? error.status : Number(error?.status) || 500;
      if (!res.headersSent) sendJson(res, status, { success: false, error: error instanceof Error ? error.message : String(error) });
      else res.destroy();
    }
  };
  handle.recoverParts = recoverParts;
  handle.retryTranscripts = retryTranscripts;
  handle.answeredWake = answeredWake;
  handle.untold = untold;
  handle.toldSeat = toldSeat;
  return handle;
}

// The Miadi voice layer through its own client: publish, then fetch the rendered mp3.
async function voiceLayer() {
  let createVoiceClient;
  try {
    ({ createVoiceClient } = await import("@miadi/voice-client"));
  } catch {
    return null;
  }
  const base = (process.env.MIADI_API_URL || "http://127.0.0.1:3335").replace(/\/+$/, "");
  const client = createVoiceClient({ baseUrl: base });
  return {
    async render(request) {
      const message = await client.publish(request);
      const url = client.audioUrl(message);
      if (!url) throw new Error("the voice layer produced no audio for this reply");
      // The token goes to the voice layer's own address only, never to a Blob URL.
      const token = process.env.MIADI_API_TOKEN_WRITER;
      const own = url.startsWith(`${base}/`);
      const response = await fetch(url, own && token ? { headers: { authorization: `Bearer ${token}` } } : {});
      if (!response.ok) throw new Error(`audio fetch answered ${response.status}`);
      return Buffer.from(await response.arrayBuffer());
    },
  };
}

async function main() {
  const chronicleRoot = process.env.MIADI_CHRONICLE_ROOT;
  if (!chronicleRoot || !existsSync(chronicleRoot)) {
    console.error("phone-capture: MIADI_CHRONICLE_ROOT must name an existing chronicle root");
    process.exit(2);
  }
  const port = Number(process.env.MIADI_PHONE_CAPTURE_PORT || 8771);
  const host = process.env.MIADI_PHONE_CAPTURE_HOST || "127.0.0.1";
  const stateDir = process.env.MIADI_PHONE_CAPTURE_STATE_DIR
    || join(process.env.XDG_STATE_HOME || join(homedir(), ".local", "state"), "miadi-phone-capture");
  const publicUrl = process.env.MIADI_PHONE_CAPTURE_PUBLIC_URL || `http://${host}:${port}`;

  const config = resolveConfig(process.env, {
    port,
    host,
    takesDir: process.env.MIADI_CAPTURE_INBOX || join(stateDir, "takes"),
    driver: "file-import",
    publicBaseUrl: publicUrl,
    chronicleRoot,
    device: process.env.MIADI_CAPTURE_DEVICE || "iphone",
    language: process.env.MIADI_CAPTURE_LANGUAGE || "en",
  });
  const parts = {
    driver: new FileImportDriver(),
    joiner: new ConcatSegmentJoiner(),
    transcriber: new SoundCheckTranscriber(new SpokenLanguageTranscriber(new TrailingSilenceTranscriber(new OneCallForEnglish({ defaultLanguage: config.language })), config.language)),
  };
  const service = new CaptureService({ config, ...parts });
  service.registryClient = new StudioRegistry(service.registryClient);
  // The same take library. It only binds a stored take to a composition's conversation.
  const studio = new CaptureService({ config: { ...config, chronicleRoot: dirname(resolve(chronicleRoot)) }, ...parts, registryClient: service.registryClient });
  // Any answer will do, a refusal too: it says that the service is there. No key and no sound go with it.
  const wordsService = new URL("/", GROQ_TRANSCRIPTIONS_URL);
  const wordsServiceAnswers = () => fetch(wordsService, { method: "HEAD", signal: AbortSignal.timeout(5_000) }).then(() => true, () => false);
  const flushed = await service.flushPending().catch(() => ({ delivered: 0, remaining: -1 }));

  const handle = createApp({
    service,
    studio,
    wordsServiceAnswers,
    chronicleRoot,
    uploadsDir: join(stateDir, "uploads"),
    repliesDir: join(stateDir, "replies"),
    listenerDir: process.env.MIADI_MIA_COMPANION_STATE_DIR
      || join(process.env.XDG_STATE_HOME || join(homedir(), ".local", "state"), "miadi-mia-companion"),
    voice: await voiceLayer(),
    defaultEpisode: process.env.MIADI_PHONE_CAPTURE_EPISODE || "",
    locate: (origin, at) => followSeat(origin, {
      panes: tmuxPanes(), bindings: bindingLine(), self: { host: hostname(), user: userInfo().username }, at,
    }),
    log: (line) => console.log(`[phone-capture] ${line}`),
    decisionsLedger: join(process.env.MIADI_DECISIONS_DIR || join(homedir(), ".miadi", "decisions"), "mia-return.jsonl"),
    readGateLedger: process.env.READ_GATE_LEDGER || join(process.env.MIADI_DECISIONS_DIR || join(homedir(), ".miadi", "decisions"), "read-gate.jsonl"),
    nextActLedger: join(process.env.MIADI_DECISIONS_DIR || join(homedir(), ".miadi", "decisions"), "companion-next-act.jsonl"),
    // Every message a person sends is announced here, one event a line, for a reader on this host.
    eventsFile: process.env.MIADI_COMPANION_EVENTS || join(process.env.MIADI_HOME || join(homedir(), ".miadi"), "companion", "events.jsonl"),
    links: { loom: process.env.MIADI_PHONE_CAPTURE_LOOM_URL, room: process.env.MIADI_PHONE_CAPTURE_ROOM_URL },
    sites: String(process.env.MIADI_PHONE_CAPTURE_SITE_ORIGINS ?? "").split(",").map((site) => site.trim()).filter(Boolean),
    land: landFiles,
    failuresFile: join(stateDir, "piece-failures.jsonl"),
    // Only the service names the host's own records. An app opened without a folder, as a test does, keeps nothing.
    agreementsDir: identityDir(),
    // Whom this page offers to tell by mail: its own person, or everybody who reads here (rispecs/pin-and-tell/, T7).
    tellTo: String(process.env.MIADI_COMPANION_TELL ?? "").trim(), ownPerson: String(process.env.MIADI_MIA_COMPANION_PERSON_ID ?? "").trim(),
    tellEveryMs: 30_000, sendMail: miadiMail(), hasAddress: miadiHasAddress(),
  });
  try { announceService(chronicleRoot); } catch (error) { console.error(`[phone-capture] this service's account is not announced to the other accounts: ${error.message}`); }
  createServer(handle).listen(port, host, () => {
    console.log(`[phone-capture] http://${host}:${port} → ${publicUrl}`);
    console.log(`[phone-capture] chronicle ${chronicleRoot} · takes ${config.takesDir} · wheel ${config.mwApiUrl}`);
    console.log(`[phone-capture] spoken language ${config.language} · groq key ${process.env.GROQ_API_KEY ? "present" : "absent: takes will store without transcript"} · voice token ${process.env.MIADI_API_TOKEN_WRITER ? "present" : "absent"}`);
    if (flushed.delivered || flushed.remaining > 0) {
      console.log(`[phone-capture] pending registrations: ${flushed.delivered} delivered, ${flushed.remaining} queued`);
    }
  });
  // The door for the people of another network, whose requests a tunnel brings to this machine: every one of them is a
  // guest's (./readers.mjs), and none passes for a process of this machine.
  const guestPort = Number(process.env.MIADI_PHONE_CAPTURE_GUEST_PORT || 0);
  if (guestPort) {
    createServer((req, res) => handle(req, res, { guestsOnly: true })).listen(guestPort, "127.0.0.1", () => console.log(`[phone-capture] guests: http://127.0.0.1:${guestPort}`));
  }
  if (!String(process.env.MIADI_MIA_COMPANION_PERSON_LOGIN ?? "").trim()) {
    console.log("[phone-capture] MIADI_MIA_COMPANION_PERSON_LOGIN is not set: everyone who reaches this page reads every conversation");
  }
  // A take that lands in an episode whose Mia seat runs no listener wakes that seat once, through tide's
  // schedule queue (scripts/companion-wake.mjs, jgwill/miadi-orchestration-kit#193). MIADI_COMPANION_WAKE=0 turns it off.
  if (process.env.MIADI_COMPANION_WAKE !== "0") {
    import("../scripts/companion-wake.mjs")
      .then(({ startWakeLoop }) => startWakeLoop({ root: chronicleRoot, starting: (folder) => startState(folder)?.state === "starting", answered: handle.answeredWake, untold: handle.untold, told: handle.toldSeat, log: (line) => console.log(`[phone-capture] ${line}`) }))
      .catch((error) => console.error(`[phone-capture] companion wake not started: ${error.message}`));
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
