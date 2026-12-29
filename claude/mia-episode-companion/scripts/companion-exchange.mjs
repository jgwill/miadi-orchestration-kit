#!/usr/bin/env node
// The companion's exchange, kept in the ceremony it serves (jgwill/miadi-orchestration-kit#54,
// jgwill/Miadi#1197). Spec: ../rispecs/companion-in-circle/03-companion-in-circle.spec.md, D3 and D4,
// part 2. Each take the seat hears, each reply and walk it posts and each mark it answers becomes one
// line of <episode>/ceremonies/<ceremony-id>/companion/p<n>.jsonl, where p<n> is the seat's
// participation in that ceremony. One file per participation, so a file has one writer. Append-only,
// one line per id: writing the same item again changes nothing.
// A further conversation keeps its file in its own folder (companion-place.mjs). Where no ceremony gives the seat
// a participation (a composition's conversation, or a companion with no node on the wheel yet), p<n> is the
// seat's place among the conversation's seats, and each line names the conversation instead of a ceremony.
// A conversation that started this way keeps its numbers once its companion has a node: the seat then takes part
// on the wheel, and its exchange goes on in the same file.
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join, relative, sep } from "node:path";

import { CONVERSATION_FILE, placeKey, readConversation, seatNumber } from "./companion-place.mjs";
import { companionOf, nodeOf } from "./companions.mjs";
import { apiBase, call, isCompanionSeat, rootCeremony, tmuxSeat } from "./companion-participation.mjs";
import { stateDir } from "./mia-listen.mjs";
import { takeMessage } from "./take-message.mjs";
import { speakerOf } from "./who-spoke.mjs";

export const EXCHANGE_SCHEMA = "miadi.companion-exchange.v1";
export const MAX_STEPS = 24;
const PARTICIPATION_ID = /^([0-9A-Za-z][0-9A-Za-z-]{7,})\/p([1-9]\d*)$/;
const CONVERSATION_ID = /^\d{10}-[a-z]/;
const str = (value) => (typeof value === "string" ? value.trim() : "");
const firstLine = (error) => String(error?.message ?? error).split("\n")[0].slice(0, 300);

/** "<ceremony-id>/p<n>" as { id, ceremony_id, n }, "<conversation-id>/p<n>" as { id, conversation_id, n }, or null. */
export function parseParticipation(id) {
  const m = str(id).match(PARTICIPATION_ID);
  return m ? { id: m[0], [CONVERSATION_ID.test(m[1]) ? "conversation_id" : "ceremony_id"]: m[1], n: Number(m[2]) } : null;
}

/** The exchange file of a participation, relative to the episode. */
export function exchangePath(participationId) {
  const p = parseParticipation(participationId);
  if (!p) throw new Error(`${participationId} is not a participation id (<ceremony-id>/p<n>)`);
  if (p.conversation_id) return `p${p.n}.jsonl`;
  return `ceremonies/${p.ceremony_id}/companion/p${p.n}.jsonl`;
}

/** The same, relative to the folder the seat's takes are in: a conversation's folder holds its own exchange. */
export function exchangeIn(root, participationId) {
  const path = exchangePath(participationId);
  return readConversation(root) ? path.split("/").pop() : path;
}

// ---------- the seat's participation ----------
//
// Remembered per episode in the seat's state, beside what it heard: the SessionStart hook writes it when it
// joins or finds its participation, and the first lookup through Miadi writes it too. A process with no Claude
// session (the capture service composing a wake) reads it to name the companion's ceremony.

export function participationCachePath(episode) {
  return join(stateDir(), `${placeKey(episode.folder)}.participation.json`);
}

export function cachedParticipation(episode) {
  try {
    const record = JSON.parse(readFileSync(participationCachePath(episode), "utf8"));
    return parseParticipation(record?.participation_id) && str(record?.session_id) ? record : null;
  } catch {
    return null;
  }
}

export function rememberParticipation(episode, record) {
  if (!parseParticipation(record?.participation_id)) return null;
  mkdirSync(stateDir(), { recursive: true });
  const path = participationCachePath(episode);
  const tmp = `${path}.${process.pid}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(record, null, 2)}\n`, { mode: 0o600 });
  renameSync(tmp, path);
  return record;
}

/** True when this conversation's exchange is numbered by its own seats and not by the ceremony's participations. */
const numbersItsSeats = (episode) => {
  if (!episode.conversation) return false;
  const seats = readJson(join(episode.root, CONVERSATION_FILE))?.seats;
  return Array.isArray(seats) && seats.length > 0;
};

/** What the seat remembers of a participation the wheel holds: where its exchange goes, and the participation's own id. */
function seatRecord(episode, sessionId, { participation, ceremony, at = new Date() }) {
  const record = {
    session_id: sessionId,
    participation_id: participation.id,
    ceremony_id: ceremony.id,
    ...(ceremony.circle_id ? { circle_id: ceremony.circle_id } : {}),
    origin: str(participation.origin) || (ceremony.by === "launch" ? "named" : "routed"),
    by: ceremony.by,
    resolved_at: at.toISOString(),
  };
  return numbersItsSeats(episode)
    ? { ...record, participation_id: `${episode.conversation.id}/p${seatNumber(episode.root, sessionId, at)}`, wheel_participation_id: participation.id }
    : record;
}

/** Keeps what join() answered, so the seat's next line does not ask Miadi again. Null when it holds no participation. */
export function rememberSeat(episode, sessionId, result, at = new Date()) {
  if (!["written", "present"].includes(result?.state) || !parseParticipation(result.participation?.id)) return null;
  return rememberParticipation(episode, seatRecord(episode, sessionId, { participation: result.participation, ceremony: result.ceremony, at }));
}

/**
 * The participation this seat writes under: { participation, from: "cache" | "miadi" }, or { none: why }.
 * Only the episode's companion seat has one (D2): a session whose tmux session is named *-mia-companion, or
 * whose launch names a ceremony. It is found by this Claude session's id among the ceremony's
 * participations with role companion. Never throws.
 */
export async function seatParticipation(episode, { env = process.env, fetchImpl = fetch, tmux, timeoutMs = 5000, at = new Date() } = {}) {
  const sessionId = str(env.CLAUDE_CODE_SESSION_ID);
  const ceremony = str(env.MIADI_MIA_COMPANION_CEREMONY) || str(episode.conversation?.ceremony);
  const cached = cachedParticipation(episode);
  if (cached && sessionId && cached.session_id === sessionId && (!ceremony || cached.ceremony_id === ceremony)) {
    return { participation: cached, from: "cache" };
  }
  // These two are not companion seats: they write nothing and keep quiet about it (D2).
  if (!sessionId) return { none: "no Claude session id in this process", quiet: true };
  const seat = tmux ?? tmuxSeat(env);
  if (!isCompanionSeat({ tmux: seat.session, ceremony })) return { none: "not the episode's companion seat (tmux session not named for a companion, no ceremony named)", quiet: true };
  const companion = companionOf(episode);
  const node = nodeOf(companion, env);
  const unseated = (why) => {
    try {
      return { participation: { session_id: sessionId, participation_id: `${episode.conversation.id}/p${seatNumber(episode.root, sessionId, at)}`, origin: "conversation", by: "conversation", why, resolved_at: at.toISOString() }, from: "conversation" };
    } catch (error) {
      return { none: `${why}, and conversation.json did not take this seat: ${firstLine(error)}` };
    }
  };
  if (episode.conversation?.composition) return unseated("a composition's conversation is in no ceremony");
  if (episode.conversation && node === "") return unseated(`${companion.name} has no node on the wheel yet`);
  const found = await participationInMiadi(episode, { sessionId, ceremony, node, env, fetchImpl, timeoutMs, at });
  // What is said with a companion that has no account of its own is kept, whatever the wheel answers.
  return found.none && episode.conversation && node ? unseated(found.none) : found;
}

async function participationInMiadi(episode, { sessionId, ceremony, node, env, fetchImpl, timeoutMs, at }) {
  const token = str(env.MIADI_ACCOUNT_TOKEN);
  if (!token) return { none: "MIADI_ACCOUNT_TOKEN is not set, so the seat cannot ask Miadi for its participation" };
  const base = apiBase(env);
  let target = null;
  try {
    if (ceremony) target = { id: ceremony, by: "launch" };
    else {
      const ref = episode.number ?? encodeURIComponent(episode.folder);
      target = rootCeremony(await call(base, `/api/chronicle/episodes/${ref}/wheel`, token, { fetchImpl, timeoutMs }), episode.folder);
      if (!target) return { none: `episode ${episode.number ?? episode.folder} has no root ceremony` };
    }
    const listed = await call(base, `/api/ceremony/${encodeURIComponent(target.id)}/participations`, token, { fetchImpl, timeoutMs });
    const mine = (listed?.participations ?? []).find((p) => p?.session?.session_id === sessionId && p?.role === "companion" && (!node || p.speaks_as === node));
    if (!mine) return { none: `this session holds no companion participation in ceremony ${target.id}` };
    if (!parseParticipation(mine.id)) return { none: `participation id ${mine.id} is not <ceremony-id>/p<n>` };
    const record = seatRecord(episode, sessionId, { participation: mine, ceremony: target, at });
    try { rememberParticipation(episode, record); } catch { /* a state dir that refuses is a lookup next time */ }
    return { participation: record, from: "miadi" };
  } catch (error) {
    return { none: `Miadi did not say${target ? ` (ceremony ${target.id})` : ""}: ${firstLine(error)}` };
  }
}

/**
 * A participation named by id (`exchange import --participation`), read from Miadi so its session is known:
 * the replies that session posted are the ones written under it. Throws with what is wrong.
 */
export async function participationById(id, { env = process.env, fetchImpl = fetch, timeoutMs = 8000 } = {}) {
  const p = parseParticipation(id);
  if (!p) throw new Error(`${id} is not a participation id (<ceremony-id>/p<n>)`);
  const token = str(env.MIADI_ACCOUNT_TOKEN);
  if (!token) throw new Error("MIADI_ACCOUNT_TOKEN is not set, so the participation cannot be read from Miadi");
  const listed = await call(apiBase(env), `/api/ceremony/${encodeURIComponent(p.ceremony_id)}/participations`, token, { fetchImpl, timeoutMs });
  const found = (listed?.participations ?? []).find((x) => x?.id === p.id);
  if (!found) throw new Error(`ceremony ${p.ceremony_id} holds no participation ${p.id}`);
  if (found.role !== "companion") throw new Error(`participation ${p.id} has role ${found.role ?? "none"}, not companion`);
  const sessionId = str(found.session?.session_id);
  if (!sessionId) throw new Error(`participation ${p.id} names no session`);
  return { session_id: sessionId, participation_id: p.id, ceremony_id: p.ceremony_id, origin: str(found.origin) || "routed", by: "named" };
}

/** One line naming where the seat's turns and exchange go, for status and the wake. */
export function participationLine(found, episode) {
  const ep = episode?.number ? `Episode ${episode.number}` : "this episode";
  const p = found?.participation;
  if (!p) return `not in a ceremony: ${found?.none ?? "no participation"}. No exchange line is written.`;
  if (p.by === "conversation") return `not in a ceremony: ${p.why}. This conversation's exchange is kept in its own folder, ${exchangeIn(str(episode?.root), p.participation_id)}`;
  const which = episode?.conversation ? "this conversation's" : p.by === "launch" ? "named at launch" : `${ep}'s root ceremony`;
  return `ceremony ${p.ceremony_id} (${which}${p.circle_id ? `, circle ${p.circle_id}` : ""}) · participation ${p.wheel_participation_id ?? p.participation_id} · exchange ${exchangeIn(str(episode?.root), p.participation_id)}`;
}

// ---------- records ----------

function relPath(episodeRoot, path) {
  const value = str(path);
  if (!value || !isAbsolute(value)) return value;
  return value.startsWith(episodeRoot + sep) ? relative(episodeRoot, value).split(sep).join("/") : value;
}

function head(participation, kind, itemId, at) {
  const p = parseParticipation(participation.participation_id);
  return {
    schema: EXCHANGE_SCHEMA,
    id: `${p.ceremony_id ?? p.conversation_id}/${kind}:${itemId}`,
    ...(p.ceremony_id ? { ceremony_id: p.ceremony_id } : { conversation_id: p.conversation_id }),
    participation_id: p.id,
    kind,
    at,
  };
}

function readJson(path) {
  try { return JSON.parse(readFileSync(path, "utf8")); } catch { return null; }
}

/**
 * A take the seat heard, from the take as mia-listen validated it (worktree or upstream). It names the take,
 * its capture and its transcript, and never restates the person's words. A message written without a recording has
 * `written: true` and names its message alone.
 */
export function takeRecord(episodeRoot, take, participation, { via, now = new Date() } = {}) {
  const dir = join(episodeRoot, "captures", take.takeId);
  const capture = readJson(join(dir, "capture.json"));
  const english = take.english ?? take.outputs?.find((o) => o.language === "en") ?? take.outputs?.[0];
  const seen = readJson(join(dir, "canvas.json"));
  const message = takeMessage(episodeRoot, take.takeId);
  const speaker = speakerOf(episodeRoot, take.takeId);
  const at = str(capture?.storedAt) || str(take.capturedAt) || now.toISOString();
  return {
    ...head(participation, "take", take.takeId, at),
    item_id: take.takeId,
    ...(take.written ? { written: true } : { capture: `captures/${take.takeId}/capture.json` }),
    ...(speaker?.login || str(capture?.recorded_by) ? { recorded_by: speaker?.login || str(capture.recorded_by) } : {}),
    ...(speaker?.login ? { spoken_by: speaker.name } : {}),
    ...(english && !take.written ? { transcript: { path: english.relativePath, sha256: english.sha256, language: english.language || "en" } } : {}),
    ...(message || take.written ? {
      message: {
        path: `captures/${take.takeId}/message.json`, typed: take.written || !!message.text, pictures: (message?.pictures ?? []).map((picture) => picture.relativePath),
        ...(message?.sounds.length ? { sounds: message.sounds.map((sound) => sound.relativePath) } : {}), ...(message?.file ? { file: message.file } : {}),
      },
    } : {}),
    ...(seen?.doc ? { canvas: { doc: relPath(episodeRoot, seen.doc), ...(seen.kind ? { kind: seen.kind } : {}), ...(seen.focus ? { focus: seen.focus } : {}) } } : {}),
    ...(take.source && take.source !== "worktree" ? { read_from: take.source } : {}),
    written_at: now.toISOString(),
    via,
  };
}

/**
 * Every take a reply answers: the one it was given under (`answers` on an exchange line, `take` in phone-capture's own
 * record), and those `reply --also` named beside it. A line from before `also` answers the one take it names.
 */
export function takesAnswered(reply) {
  return [reply?.answers ?? reply?.take, ...(Array.isArray(reply?.also) ? reply.also : [])].filter(Boolean);
}

/** A reply or a walk, with the id phone-capture gave it. Steps are kept inline, at most MAX_STEPS. */
export function replyRecord(episodeRoot, reply, participation, { via, now = new Date() } = {}) {
  const steps = (Array.isArray(reply.steps) ? reply.steps : []).slice(0, MAX_STEPS).map((step) => {
    const out = { ...step };
    for (const key of ["doc", "system"]) if (typeof out[key] === "string") out[key] = relPath(episodeRoot, out[key]);
    return out;
  });
  const kind = steps.length ? "walk" : "reply";
  const text = str(reply.text) || steps.map((step) => str(step.say)).filter(Boolean).join("\n\n");
  return {
    ...head(participation, kind, reply.id, str(reply.at) || now.toISOString()),
    item_id: reply.id,
    answers: reply.take ?? null,
    ...(Array.isArray(reply.also) && reply.also.length ? { also: reply.also } : {}),
    text,
    ...(Array.isArray(reply.related) && reply.related.length ? { related: reply.related } : {}),
    ...(steps.length ? { steps } : {}),
    ...(reply.mark?.id ? { mark: { id: reply.mark.id, ...(reply.mark.doc ? { doc: relPath(episodeRoot, reply.mark.doc) } : {}) } } : {}),
    ...(reply.origin ? { origin: reply.origin } : {}),
    written_at: now.toISOString(),
    via,
  };
}

/** A mark the seat answered: the drawing, the mark's words and who wrote them, and the reply that answered it. */
export function markRecord(episodeRoot, mark, answeredBy, participation, { via, now = new Date() } = {}) {
  return {
    ...head(participation, "mark", mark.id, str(mark.at) || now.toISOString()),
    item_id: mark.id,
    // From the folder this exchange belongs to; a drawing outside a conversation's own folder keeps its whole path.
    drawing: relPath(episodeRoot, mark.doc) || mark.drawing,
    words: mark.text,
    ...(mark.author ? { author: mark.author } : {}),
    answered_by: answeredBy || null,
    written_at: now.toISOString(),
    via,
  };
}

/**
 * A message this seat pinned at the top of the conversation, or took down (jgwill/miadi-orchestration-kit#337). Each is a
 * line of its own, with the id phone-capture gave it. What a person pins is in phone-capture's record, not here.
 */
export function pinRecord(pin, participation, { via, now = new Date() } = {}) {
  return {
    ...head(participation, pin.pinned === false ? "unpin" : "pin", pin.id, str(pin.at) || now.toISOString()),
    item_id: pin.id,
    message: pin.message,
    written_at: now.toISOString(),
    via,
  };
}

/** A line the person asked to withdraw (spec D3). The line stays in the file; readers leave it out. */
export function retractRecord(target, participation, { reason, askedBy, via, now = new Date() } = {}) {
  return {
    ...head(participation, "retract", target.split("/").pop(), now.toISOString()),
    target,
    reason: str(reason),
    asked_by: str(askedBy),
    written_at: now.toISOString(),
    via,
  };
}

/**
 * The one line of this participation's own file that `named` names: a record id, `<kind>:<item id>`, or an
 * item id. Another seat's file is never read, so a seat withdraws only what it wrote itself.
 */
export function lineToRetract(episodeRoot, participationId, named) {
  const path = exchangeIn(episodeRoot, participationId);
  const name = str(named);
  const lines = readExchange(join(episodeRoot, path)).filter((line) => line.kind !== "retract" && str(line.id));
  const found = [...new Set(lines.filter((line) => line.id === name || line.id.split("/").pop() === name || line.item_id === name).map((line) => line.id))];
  if (!name || !found.length) throw new Error(`${path} holds no line ${name || "with an empty name"}`);
  if (found.length > 1) throw new Error(`${name} names ${found.length} lines: ${found.map((id) => id.split("/").pop()).join(", ")}`);
  return found[0];
}

// ---------- the file ----------

export function readExchange(file) {
  if (!existsSync(file)) return [];
  return readFileSync(file, "utf8").split("\n").flatMap((line) => {
    if (!line.trim()) return [];
    try { return [JSON.parse(line)]; } catch { return []; }
  });
}

/** Appends the records whose id the file does not hold yet. Returns { path, written, present }. */
export function keepRecords(episodeRoot, participationId, records, { dryRun = false } = {}) {
  const path = exchangeIn(episodeRoot, participationId);
  const file = join(episodeRoot, path);
  const held = new Set(readExchange(file).map((record) => record.id));
  const fresh = [];
  const present = [];
  for (const record of records) {
    if (held.has(record.id)) present.push(record.id);
    else { held.add(record.id); fresh.push(record); }
  }
  if (fresh.length && !dryRun) {
    mkdirSync(join(file, ".."), { recursive: true });
    // A file that does not end with a newline (a reboot left Episode 587's exchange ending in 295 null bytes,
    // 2026-12-11) gets one before the first record, so a damaged tail costs only its own line. Appended onto it,
    // note e744026b was lost with it, and keep-posted counted no note since take 261210221644.
    const before = existsSync(file) ? readFileSync(file) : null;
    const lineBreak = before?.length && before[before.length - 1] !== 0x0a ? "\n" : "";
    appendFileSync(file, lineBreak + fresh.map((record) => `${JSON.stringify(record)}\n`).join(""));
  }
  return { path, written: fresh.map((record) => record.id), present };
}

// ---------- import: the replies already given ----------

export function phoneCaptureReplies(episode, env = process.env) {
  const dir = str(env.MIADI_PHONE_CAPTURE_STATE_DIR) || join(str(env.XDG_STATE_HOME) || join(homedir(), ".local", "state"), "miadi-phone-capture");
  return join(dir, "replies", `${placeKey(episode.folder)}.jsonl`);
}

export function readReplies(file) {
  return readExchange(file).filter((reply) => reply && typeof reply.id === "string");
}

/**
 * The lines the exchange is missing for what was said before it existed (D4): each reply of the episode
 * that this participation's session posted, and each take the seat heard or a reply answered. Matched by
 * id, so a second import writes nothing. Replies posted by other sessions are left out and named: they are
 * not this participation's words.
 */
export function importExchange(episode, participation, { replies = [], takes = [], heard = [], via = "import", now = new Date(), dryRun = false } = {}) {
  const session = str(participation.session_id);
  const own = [];
  const others = [];
  for (const reply of replies) {
    if (reply.episode && reply.episode !== episode.folder) continue;
    if (session && reply.origin?.occupantId === session) own.push(reply);
    else others.push(reply);
  }
  const wanted = new Set([...heard, ...own.flatMap(takesAnswered)]);
  const byId = new Map(takes.map((take) => [take.takeId, take]));
  const missing = [...wanted].filter((id) => !byId.has(id)).sort();
  const records = [
    ...[...wanted].filter((id) => byId.has(id)).map((id) => takeRecord(episode.root, byId.get(id), participation, { via, now })),
    ...own.map((reply) => replyRecord(episode.root, reply, participation, { via, now })),
  ].sort((a, b) => (Date.parse(a.at) || 0) - (Date.parse(b.at) || 0));
  const kept = keepRecords(episode.root, participation.participation_id, records, { dryRun });
  return {
    ...kept,
    replies: own.length,
    walks: records.filter((record) => record.kind === "walk").length,
    takes: records.filter((record) => record.kind === "take").length,
    others: others.map((reply) => ({ id: reply.id, session: reply.origin?.session ?? "", occupantId: reply.origin?.occupantId ?? "" })),
    missing,
  };
}
