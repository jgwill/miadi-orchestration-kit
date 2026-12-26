#!/usr/bin/env node
// A session takes its place in a ceremony, and says where it is until its end (jgwill/Miadi#1124).
//
// The ceremony is named at the launch (`mct new … --ceremony <id>`, or MIADI_CEREMONY in the agent's environment).
// The session writes its own participation, signed with its account's key, through Miadi's doors:
//   POST  /api/ceremony/<id>/participations   once per session: asked again, the door answers the one it holds
//   PATCH /api/ceremony/<id>/participations   where the session is now, kept beside its line with why
//   GET   /api/participations?session_id=     every ceremony this session takes part in, asked at each resume
// The states are those Episode 583 draws (SessionParticipation): Joined, then Working at the first prompt,
// Suspended at the end, Working again when it comes back. A session says Returned itself, once its work is
// back in the circle.
//
// A session that comes back brings back every place its own end suspended, and no other: a place that a person or
// another act suspended or ended stays as it is. The doors do not say who suspended a place. The end writes in
// `left_at` the instant the session's own `session.end` line carries, and that is how a start tells them apart.
//
// A participation says that a session takes part. Nothing said in the session is sent here.
//
// hooks/claude_hooks/session_ceremony.sh runs it. In a hook it never fails the session: a refusal is said in
// plain words, to the session and in the log.
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { homedir, hostname, userInfo } from "node:os";
import { join as path } from "node:path";
import { fileURLToPath } from "node:url";

const USAGE = `usage: session-participation.mjs <command>      exit 1: refused, 2: usage, 3: nobody answered
  join   --session <id> --ceremony <id> [--role <role>] [--cwd <dir>] [--tmux <name>] [--team <id>]
         take a place, at any moment of the session: write its participation, or find the one it holds, and bring it
         back to Working when it was suspended, by anyone
  start  --session <id> [--given <json>] [--source <startup|resume|clear|compact>] [--bindings <file>] [--since <iso>]
         [--cwd <dir>] [--tmux <name>] [--team <id>] [--told context]
         what the hook runs at a start, and answers in lines it reads: join the ceremonies given ([{id, role, source}])
         or named by the session's own lines, and at a resume or a compaction bring back those its own end suspended.
         --since: change nothing once it ended after that instant
  begin  --session <id>                 its first prompt: Joined becomes Working
  end    --session <id> [--at <iso>] [--why <reason>] [--worked yes] [--bindings <file>]
         the session ended: Working or Waiting becomes Suspended, with what it needs to come back
  state  --session <id> --state <state> --reason <why> [--ceremony <id>]
         say it yourself: Returned when your work is back in the circle, Waiting when you wait for a person
  show   --session <id>                 the ceremonies this session takes part in, those this account may read
Env: MIADI_ACCOUNT_TOKEN (the account's key, also read from ~/.miadi/person.env; never a person's key),
     MIADI_API_URL (default http://127.0.0.1:3335), CLAUDE_CODE_SESSION_ID (the default of --session),
     MIADI_DOOR_TIMEOUT_MS (how long one call waits, default 7000: a start makes two in a row, and its hook has 20 s).`;

const str = (value) => (typeof value === "string" ? value.trim() : "");
export const ROLES = ["worker", "witness", "coordinator", "companion"];
export const RUNS = ["Joined", "Working", "Waiting"];

export const apiBase = (env = process.env) => (str(env.MIADI_API_URL) || "http://127.0.0.1:3335").replace(/\/+$/, "");

/** A key travels to https, or to plain http on this machine only. */
export function mayCarryKey(base) {
  try {
    const url = new URL(base);
    return url.protocol === "https:" || (url.protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname));
  } catch {
    return false;
  }
}

/**
 * The account's own key: the environment's, else the line `miadi-local-account bind` wrote, for a session a restore
 * brought back before its shell read that file. An account with none signs nothing: MIADI_PERSON_TOKEN is a person's
 * own sign-in, with all their rights, and no session uses it.
 */
export function accountKey(env = process.env, home = env.HOME || homedir()) {
  if (str(env.MIADI_ACCOUNT_TOKEN)) return str(env.MIADI_ACCOUNT_TOKEN);
  const file = path(home, ".miadi", "person.env");
  if (existsSync(file)) {
    const line = readFileSync(file, "utf8").split("\n").findLast((one) => /^(export\s+)?MIADI_ACCOUNT_TOKEN=/.test(one));
    return str(line?.slice(line.indexOf("=") + 1)).replace(/^(["'])(.*)\1$/, "$2");
  }
  return "";
}

/** One call to Miadi. An error carries `status` and the door's own words. */
export async function call(route, { method = "GET", body, env = process.env, fetchImpl = fetch, timeoutMs = Number(env.MIADI_DOOR_TIMEOUT_MS) || 7000 } = {}) {
  const base = apiBase(env);
  const key = accountKey(env);
  if (!key) throw Object.assign(new Error("this account holds no key to Miadi (MIADI_ACCOUNT_TOKEN)"), { asked: false });
  if (!mayCarryKey(base)) throw Object.assign(new Error(`${base} is plain http on another host, and the account's key stays home`), { asked: false });
  const response = await fetchImpl(`${base}${route}`, {
    method,
    headers: { accept: "application/json", authorization: `Bearer ${key}`, ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(timeoutMs),
  });
  const answer = await response.json().catch(() => null);
  if (!response.ok) throw Object.assign(new Error(str(answer?.error) || `Miadi answered ${response.status}`), { status: response.status });
  return answer;
}

/** True when nobody answered: Miadi is away, or it answers that the wheel behind it is. A refusal is an answer. */
export const unanswered = (error) => error?.asked !== false && (!error?.status || error.status >= 500 || error.status === 429);

/** Why a call failed, in words a session reads. */
export const whyOf = (error, env = process.env) =>
  error?.name === "TimeoutError" || error?.cause ? `Miadi did not answer at ${apiBase(env)}` : str(error?.message) || "Miadi did not answer";

const door = (ceremony) => `/api/ceremony/${encodeURIComponent(ceremony)}/participations`;
const change = (participation, fields, reason, options) =>
  call(door(participation.ceremony_id), { ...options, method: "PATCH", body: { participation: participation.id, reason, ...fields } });

export async function ceremoniesOf(session, options = {}) {
  return (await call(`/api/participations?session_id=${encodeURIComponent(session)}`, options)).participations ?? [];
}

/** What the session needs to come back: its folder and its id. */
export const resumeCommand = (session, cwd) => `${cwd ? `cd ${/^[\w@%+=:,./-]+$/.test(cwd) ? cwd : `'${cwd.replace(/'/g, `'\\''`)}'`} && ` : ""}claude --resume ${session}`;

/** Away: suspended, or it left before its first prompt. */
const isAway = (one) => one.state === "Suspended" || Boolean(one.left_at && RUNS.includes(one.state));

/**
 * Say in the participation that the session is here, in this tmux session. One that is away comes back only when
 * `mayReturn`: else it stays as it is, as a returned or a closed one does.
 */
async function sayHere(participation, { tmux = "", mayReturn = true }, options) {
  const away = isAway(participation);
  if (away && !mayReturn) return { participation, did: "stays" };
  const moved = tmux && (away || RUNS.includes(participation.state)) && participation.session?.tmux !== tmux ? { session: { tmux } } : {};
  if (!away && !moved.session) return { participation, did: "held" };
  const fields = away ? { state: participation.state === "Suspended" ? "Working" : participation.state, left_at: null, resumption: null, ...moved } : moved;
  const after = await change(participation, fields, away ? "The session came back" : "The session is in another tmux session", options);
  return { participation: after.participation, did: away ? "came back" : "held" };
}

/** Write the participation, or find the one this session holds. A suspended one works again: the session came back. */
export async function join({ session, ceremony, role = "worker", cwd = "", tmux = "", team = "", at = new Date().toISOString(), host = hostname(), account = userInfo().username, mayReturn = () => true }, options = {}) {
  const seat = { agent: "claude", host, account, ...(cwd ? { cwd } : {}), ...(tmux ? { tmux } : {}), resume_command: resumeCommand(session, cwd) };
  const { participation, existing } = await call(door(ceremony), {
    ...options,
    method: "POST",
    body: { session: { session_id: session, ...seat }, role, origin: "named", state: "Joined", joined_at: at, ...(team ? { session_type: `${team} on claude` } : {}) },
  });
  return existing ? sayHere(participation, { tmux, mayReturn: mayReturn(participation) }, options) : { participation, did: "joined" };
}

/** The instants at which this session's own hooks wrote that it ended. */
export const itsEnds = (lines, session) => bindingsOf(lines, session, "session.end").map((one) => Date.parse(one.at)).filter(Number.isFinite);

/**
 * The ceremonies a start names: those given to it, then every other one the session's own lines named, each with the
 * participation it wrote there. A restore brings a session back without its environment: its lines are what remains.
 */
export function namedBy(given, lines, session) {
  const named = new Map(given.map((one) => [one.id, { ...one }]));
  for (const line of bindingsOf(lines, session)) {
    // Most lines name no ceremony: before 0.1.70 none did, and since then only a session that takes part in one.
    for (const place of [line.ceremonies, line.ceremony].flat()) {
      if (!place?.id) continue;
      const { id, role, participation } = place;
      const one = named.get(id) ?? { id, role: role || "worker", source: "binding" };
      named.set(id, participation ? { ...one, participation } : one);
    }
  }
  return [...named.values()];
}

/** Until 0.1.71 the `session.end` line was written a moment after the instant `left_at` carries: a minute covers it. */
const END_LINE_LAG_MS = 60_000;

/** True when the session's own end is what sent this participation away. */
export function sentAwayByItsEnd(participation, ends) {
  const left = Date.parse(participation.left_at ?? "");
  return ends.some((at) => at >= left && at - left <= END_LINE_LAG_MS);
}

/**
 * The session started, came back or was compacted. The ceremonies it names are joined, and with `ask` every place it
 * holds is read from Miadi: those its own end sent away come back, the others stay as they are, and each running one
 * learns its tmux session. A place written once and no longer listed was taken out, and is not written again.
 * One ceremony that refuses, or does not answer, stops no other. `mayWrite` is asked just before each change.
 */
export async function start({ session, named = [], ask = false, ends = [], mayWrite = () => true, ...seat }, options = {}) {
  const env = options.env ?? process.env;
  const mayReturn = (one) => sentAwayByItsEnd(one, ends);
  const answer = { places: [], refused: [], waiting: [], gone: [] };
  const missed = (one, error) => (unanswered(error) ? answer.waiting : answer.refused).push({ ...one, why: whyOf(error, env) });
  let held = [];
  if (ask) {
    try {
      held = await ceremoniesOf(session, options);
    } catch (error) {
      if (!named.length && !unanswered(error)) return answer;
      for (const one of named.length ? named : [{}]) missed(one, error);
      return answer;
    }
  }
  const naming = (ceremony) => named.find((one) => one.id === ceremony);
  const unlisted = named.filter((one) => !held.some((place) => place.ceremony_id === one.id));
  answer.gone = ask ? unlisted.filter((one) => one.participation) : [];
  const doing = [
    ...held.map((one) => [{ id: one.ceremony_id, source: naming(one.ceremony_id)?.source ?? "miadi", participation: one.id }, () => sayHere(one, { tmux: seat.tmux, mayReturn: mayReturn(one) }, options)]),
    ...unlisted
      .filter((one) => !answer.gone.includes(one))
      .map((one) => [one, () => join({ ...seat, session, ceremony: one.id, role: one.role, mayReturn }, options)]),
  ];
  await Promise.all(
    doing.map(async ([one, act]) => {
      if (!mayWrite()) return;
      try {
        answer.places.push({ ...(await act()), source: one.source });
      } catch (error) {
        missed(one, error);
      }
    }),
  );
  return answer;
}

/** The first prompt: work begins. */
export async function begin({ session }, options = {}) {
  const joined = (await ceremoniesOf(session, options)).filter((one) => one.state === "Joined" && !one.left_at);
  return Promise.all(joined.map((one) => change(one, { state: "Working" }, "The session received its first prompt", options)));
}

/** This session's own lines, of one event when it is named. A torn line is left out. */
function bindingsOf(lines, session, event = "") {
  return lines.flatMap((line) => {
    if (!line.includes(session) || (event && !line.includes(`"${event}"`))) return [];
    try {
      const one = JSON.parse(line);
      return one.session_id === session && (!event || one.event === event) ? [one] : [];
    } catch {
      return [];
    }
  });
}

/** True when the session started again after it ended: its end is no longer where it is. */
export const startedAgain = (lines, session, at) => bindingsOf(lines, session, "session.start").some((one) => one.at > at);

/** Its mirror: the session ended after the start that is still being told, so that start is no longer where it is. */
export const endedSince = (lines, session, at) => bindingsOf(lines, session, "session.end").some((one) => one.at > at);

const linesOf = (file) => (file && existsSync(file) ? readFileSync(file, "utf8").split("\n") : []);

/**
 * The session ended. Working or Waiting becomes Suspended: its work is not back yet, and it can come back. A session
 * that ended before its first prompt keeps its state, and its line says when it left. Returned and Closed stay.
 * Every participation of the session is told, also one a coordinator or a companion's own plugin wrote.
 */
export async function end({ session, at = "", why = "", worked = "", bindings = "" }, options = {}) {
  at ||= new Date().toISOString();
  const held = (await ceremoniesOf(session, options)).filter((one) => RUNS.includes(one.state) && !one.left_at);
  const again = () => startedAgain(linesOf(bindings), session, at);
  const done = [];
  for (const one of held) {
    if (again()) return { done, skipped: "the session started again" };
    const fields = one.state === "Joined" && worked !== "yes" ? { left_at: at } : { state: "Suspended", left_at: at, resumption: one.session?.resume_command || resumeCommand(session, one.session?.cwd) };
    // A participation written in another voice is changed by that voice: the door refuses, and the others go on.
    try {
      done.push((await change(one, fields, `The session ended${why ? ` (${why})` : ""}`, options)).participation);
    } catch (error) {
      if (error.status !== 403) throw error;
    }
  }
  return { done };
}

/** What the session reads at its start: where it takes part, and how it says its work is back. */
export function contextLine({ participation, did, script }) {
  const place = `miadi-ceremony://${participation.ceremony_id}`;
  const how = did === "joined" ? "It is written there now, with this account's key." : did === "came back" ? "It came back: the same participation works again, and no second one was written." : "It is already written there, once.";
  return (
    `This session takes part in the ceremony ${place} as ${participation.role} (participation ${participation.id}, ${participation.state}). ${how} ` +
    `Its place says that it takes part, never what is said in it, and it opens nothing to anyone. ` +
    `When the session ends, that is written for you. When your work is back in the circle, say it: node ${script} state --state Returned --reason "<what came back, in one line>".`
  );
}

export const refusedLine = (ceremony, why) => `This session was started for the ceremony miadi-ceremony://${ceremony}, and its participation was not written: ${why}. It works without it.`;

const HOW = { joined: "written there now", "came back": "it came back", held: "already written there", stays: "not suspended by this session's end, so it stays as it is" };

/** What a session reads at a start that names or finds several places, or one it was not given back. */
export function startLines({ places, refused, waiting, gone }, script) {
  const told = places.filter(({ participation, source }) => source === "env" || source === "tmux" || participation.state === "Suspended" || RUNS.includes(participation.state));
  const here = told.filter((one) => one.did !== "stays");
  const away = told.filter((one) => one.did === "stays");
  const place = ({ participation, did }) => `miadi-ceremony://${participation.ceremony_id} as ${participation.role} (participation ${participation.id}, ${participation.state}, ${HOW[did]})`;
  const lines = [];
  if (here.length === 1) lines.push(contextLine({ ...here[0], script }));
  else if (here.length) {
    lines.push(
      `This session takes part in ${here.length} ceremonies: ${here.map(place).join("; ")}. ` +
        `Each place says that it takes part, never what is said in it, and it opens nothing to anyone. ` +
        `When the session ends, that is written for you. When your work is back in one of their circles, say it there: node ${script} state --ceremony <id> --state Returned --reason "<what came back, in one line>".`,
    );
  }
  for (const one of away) lines.push(`This session's place in ${place(one)}. When a person asks for it again: node ${script} join --ceremony ${one.participation.ceremony_id}.`);
  for (const one of gone) if (one.source === "env" || one.source === "tmux") lines.push(`This session was started for the ceremony miadi-ceremony://${one.id}. Its place there (participation ${one.participation}) is no longer listed in Miadi, so it was not written again. When a person asks for it again: node ${script} join --ceremony ${one.id}.`);
  for (const one of refused) {
    if (!one.participation) lines.push(refusedLine(one.id, one.why));
    else if (one.source !== "miadi") lines.push(`This session's place in the ceremony miadi-ceremony://${one.id} (participation ${one.participation}) was not read or changed: ${one.why}. The session works without it.`);
  }
  for (const one of waiting) {
    if (one.participation) lines.push(`This session's place in the ceremony miadi-ceremony://${one.id} (participation ${one.participation}) was not read: ${one.why}. It is asked again at the next prompt, and the session works meanwhile.`);
    else if (one.id) lines.push(`${refusedLine(one.id, one.why)} It is asked again at the next prompt.`);
  }
  return lines.join("\n");
}

/** What the log keeps of a start: a line for each place, and one for a door that did not answer. */
export function startLog({ places, refused, waiting, gone }) {
  const of = (list) => [...new Set(list.map((one) => one.id).filter(Boolean))].join(", ");
  return [
    ...places.map(({ did, participation }) => `${did} ${participation.id} ${participation.state}`),
    ...refused.map((one) => `not written: ${one.why}${one.id ? ` (${one.id})` : ""}`),
    ...gone.map((one) => `no longer listed: ${one.participation}`),
    ...(waiting.length ? [`not answered: ${waiting[0].why}${of(waiting) ? ` (${of(waiting)})` : ""}. Asked again at the next prompt`] : []),
  ];
}

const flags = (args) => Object.fromEntries(args.flatMap((arg, at) => (arg.startsWith("--") && args[at + 1] !== undefined ? [[arg.slice(2), args[at + 1]]] : [])));

export async function main(argv, { env = process.env, fetchImpl = fetch, out = (text) => process.stdout.write(`${text}\n`), err = (text) => process.stderr.write(`${text}\n`) } = {}) {
  const [command, ...args] = argv;
  const given = flags(args);
  const session = str(given.session) || str(env.CLAUDE_CODE_SESSION_ID);
  const options = { env, fetchImpl };
  if (!["join", "start", "begin", "end", "state", "show"].includes(command)) {
    out(USAGE);
    return command ? 2 : 0;
  }
  if (!session) {
    err("Which session? --session <id>.");
    return 2;
  }
  const script = fileURLToPath(import.meta.url);
  try {
    if (command === "join") {
      const role = str(given.role) || "worker";
      if (!str(given.ceremony) || !ROLES.includes(role)) {
        err(`join needs --ceremony <id>, and a role of ${ROLES.join(", ")}.`);
        return 2;
      }
      const result = await join({ ...given, session, role, at: given.at }, options);
      out(JSON.stringify({ ...result, context: contextLine({ ...result, script }) }));
    } else if (command === "start") {
      const { cwd = "", tmux = "", team = "", bindings = "", since = "", source = "" } = given;
      const lines = linesOf(bindings);
      const mayWrite = () => !since || !endedSince(linesOf(bindings), session, since);
      const ask = source === "resume" || source === "compact";
      const answer = await start({ session, named: namedBy(JSON.parse(given.given || "[]"), lines, session), ask, ends: itsEnds(lines, session), mayWrite, cwd, tmux, team }, options);
      for (const line of startLog(answer)) out(`log ${line.replace(/\s+/g, " ")}`);
      const told = startLines(answer, script);
      if (told) out(`told ${given.told === "context" ? JSON.stringify({ hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: told } }) : told.replace(/\n/g, " ")}`);
      if (answer.places.some((one) => one.participation.state === "Joined")) out("joined");
      const written = new Set(bindingsOf(lines, session, "session.ceremony").map((line) => line.ceremony?.participation));
      for (const { participation: { id, ceremony_id, role }, source: from } of answer.places) {
        if (!written.has(id)) out(`place ${JSON.stringify({ id: ceremony_id, role, source: from, participation: id })}`);
      }
      out(answer.waiting.length ? "waiting" : "answered");
    } else if (command === "begin") {
      out(JSON.stringify({ changed: (await begin({ session }, options)).length }));
    } else if (command === "end") {
      const { done, skipped } = await end({ ...given, session }, options);
      out(JSON.stringify({ ended: done.map((one) => [one.id, one.state]), ...(skipped ? { skipped } : {}) }));
    } else if (command === "show") {
      out(JSON.stringify((await ceremoniesOf(session, options)).map((one) => ({ ceremony: `miadi-ceremony://${one.ceremony_id}`, participation: one.id, role: one.role, state: one.state, joined_at: one.joined_at, left_at: one.left_at })), null, 2));
    } else {
      if (!str(given.state) || !str(given.reason)) {
        err("state needs --state <state> and --reason <why>.");
        return 2;
      }
      const held = (await ceremoniesOf(session, options)).filter((one) => !given.ceremony || one.ceremony_id === given.ceremony);
      if (!held.length) throw new Error("this session takes part in no ceremony this account may read");
      if (held.length > 1) throw new Error(`this session takes part in ${held.length} ceremonies, name one with --ceremony: ${held.map((one) => one.ceremony_id).join(", ")}`);
      const { participation } = await change(held[0], { state: given.state }, given.reason, options);
      out(`${participation.id}: ${participation.state}`);
    }
    return 0;
  } catch (error) {
    const why = whyOf(error, env);
    if (command === "join") out(JSON.stringify({ refused: why, context: refusedLine(given.ceremony, why) }));
    err(why);
    return unanswered(error) ? 3 : 1;
  }
}

if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  process.exitCode = await main(process.argv.slice(2));
}
