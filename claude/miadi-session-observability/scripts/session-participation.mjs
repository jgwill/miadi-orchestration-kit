#!/usr/bin/env node
// A session takes its place in a ceremony, and says where it is until its end (jgwill/Miadi#1124).
//
// The ceremony is named at the launch (`mct new … --ceremony <id>`, or MIADI_CEREMONY in the agent's environment).
// The session writes its own participation, signed with its account's key, through Miadi's doors:
//   POST  /api/ceremony/<id>/participations   once per session: asked again, the door answers the one it holds
//   PATCH /api/ceremony/<id>/participations   where the session is now, kept beside its line with why
//   GET   /api/participations?session_id=     every ceremony this session takes part in
// The states are those Episode 583 draws (SessionParticipation): Joined, then Working at the first prompt,
// Suspended at the end, Working again when it comes back. A session says Returned itself, once its work is
// back in the circle.
//
// A participation says that a session takes part. Nothing said in the session is sent here.
//
// hooks/claude_hooks/session_ceremony.sh runs it. In a hook it never fails the session: a refusal is said in
// plain words, to the session and in the log.
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { homedir, hostname, userInfo } from "node:os";
import { join as path } from "node:path";
import { fileURLToPath } from "node:url";

const USAGE = `usage: session-participation.mjs <command>
  join   --session <id> --ceremony <id> [--role <role>] [--cwd <dir>] [--tmux <name>] [--team <id>] [--source <startup|resume|clear|compact>]
         write this session's participation, or find the one it holds, and bring it back to Working when it was suspended
  begin  --session <id>                 its first prompt: Joined becomes Working
  end    --session <id> [--at <iso>] [--why <reason>] [--worked yes] [--bindings <file>]
         the session ended: Working or Waiting becomes Suspended, with what it needs to come back
  state  --session <id> --state <state> --reason <why> [--ceremony <id>]
         say it yourself: Returned when your work is back in the circle, Waiting when you wait for a person
  show   --session <id>                 the ceremonies this session takes part in, those this account may read
Env: MIADI_ACCOUNT_TOKEN (the account's key, also read from ~/.miadi/person.env), else MIADI_PERSON_TOKEN,
     MIADI_API_URL (default http://127.0.0.1:3335), CLAUDE_CODE_SESSION_ID (the default of --session).`;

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
 * brought back before its shell read that file. An account with none signs with its person's key.
 */
export function accountKey(env = process.env, home = env.HOME || homedir()) {
  if (str(env.MIADI_ACCOUNT_TOKEN)) return str(env.MIADI_ACCOUNT_TOKEN);
  const file = path(home, ".miadi", "person.env");
  if (existsSync(file)) {
    const line = readFileSync(file, "utf8").split("\n").findLast((one) => /^(export\s+)?MIADI_ACCOUNT_TOKEN=/.test(one));
    const value = str(line?.slice(line.indexOf("=") + 1)).replace(/^(["'])(.*)\1$/, "$2");
    if (value) return value;
  }
  return str(env.MIADI_PERSON_TOKEN);
}

/** One call to Miadi. An error carries `status` and the door's own words. */
export async function call(route, { method = "GET", body, env = process.env, fetchImpl = fetch, timeoutMs = 7000 } = {}) {
  const base = apiBase(env);
  const key = accountKey(env);
  if (!key) throw new Error("this account holds no key to Miadi (MIADI_ACCOUNT_TOKEN)");
  if (!mayCarryKey(base)) throw new Error(`${base} is plain http on another host, and the account's key stays home`);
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

const door = (ceremony) => `/api/ceremony/${encodeURIComponent(ceremony)}/participations`;
const change = (participation, fields, reason, options) =>
  call(door(participation.ceremony_id), { ...options, method: "PATCH", body: { participation: participation.id, reason, ...fields } });

export async function ceremoniesOf(session, options = {}) {
  return (await call(`/api/participations?session_id=${encodeURIComponent(session)}`, options)).participations ?? [];
}

/** What the session needs to come back: its folder and its id. */
export const resumeCommand = (session, cwd) => `${cwd ? `cd ${/^[\w@%+=:,./-]+$/.test(cwd) ? cwd : `'${cwd.replace(/'/g, `'\\''`)}'`} && ` : ""}claude --resume ${session}`;

/** Write the participation, or find the one this session holds. A suspended one works again: the session came back. */
export async function join({ session, ceremony, role = "worker", cwd = "", tmux = "", team = "", at = new Date().toISOString(), host = hostname(), account = userInfo().username }, options = {}) {
  const seat = { agent: "claude", host, account, ...(cwd ? { cwd } : {}), ...(tmux ? { tmux } : {}), resume_command: resumeCommand(session, cwd) };
  const { participation, existing } = await call(door(ceremony), {
    ...options,
    method: "POST",
    body: { session: { session_id: session, ...seat }, role, origin: "named", state: "Joined", joined_at: at, ...(team ? { session_type: `${team} on claude` } : {}) },
  });
  if (!existing) return { participation, did: "joined" };
  // It came back: after a reboot, a resume or a compaction. The same line says where it is now, in which pane.
  const back = participation.state === "Suspended" || (participation.left_at && RUNS.includes(participation.state));
  const moved = tmux && participation.session?.tmux !== tmux ? { session: { tmux } } : {};
  if (!back && !moved.session) return { participation, did: "held" };
  const fields = back ? { state: participation.state === "Suspended" ? "Working" : participation.state, left_at: null, resumption: null, ...moved } : moved;
  const after = await change(participation, fields, back ? "The session came back" : "The session is in another tmux session", options);
  return { participation: after.participation, did: back ? "came back" : "held" };
}

/** The first prompt: work begins. */
export async function begin({ session }, options = {}) {
  const joined = (await ceremoniesOf(session, options)).filter((one) => one.state === "Joined" && !one.left_at);
  return Promise.all(joined.map((one) => change(one, { state: "Working" }, "The session received its first prompt", options)));
}

/** True when the session started again after it ended: its end is no longer where it is. */
export function startedAgain(lines, session, at) {
  return lines.some((line) => {
    if (!line.includes(session) || !line.includes('"session.start"')) return false;
    try {
      const one = JSON.parse(line);
      return one.session_id === session && one.event === "session.start" && one.at > at;
    } catch {
      return false;
    }
  });
}

/**
 * The session ended. Working or Waiting becomes Suspended: its work is not back yet, and it can come back. A session
 * that ended before its first prompt keeps its state, and its line says when it left. Returned and Closed stay.
 * Every participation of the session is told, also one a coordinator or a companion's own plugin wrote.
 */
export async function end({ session, at = "", why = "", worked = "", bindings = "" }, options = {}) {
  at ||= new Date().toISOString();
  const held = (await ceremoniesOf(session, options)).filter((one) => RUNS.includes(one.state) && !one.left_at);
  const again = () => bindings && existsSync(bindings) && startedAgain(readFileSync(bindings, "utf8").split("\n"), session, at);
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

const flags = (args) => Object.fromEntries(args.flatMap((arg, at) => (arg.startsWith("--") && args[at + 1] !== undefined ? [[arg.slice(2), args[at + 1]]] : [])));

export async function main(argv, { env = process.env, fetchImpl = fetch, out = (text) => process.stdout.write(`${text}\n`), err = (text) => process.stderr.write(`${text}\n`) } = {}) {
  const [command, ...args] = argv;
  const given = flags(args);
  const session = str(given.session) || str(env.CLAUDE_CODE_SESSION_ID);
  const options = { env, fetchImpl };
  if (!["join", "begin", "end", "state", "show"].includes(command)) {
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
    const why = error?.name === "TimeoutError" || error?.cause ? `Miadi did not answer at ${apiBase(env)}` : str(error?.message) || "Miadi did not answer";
    if (command === "join") out(JSON.stringify({ refused: why, context: refusedLine(given.ceremony, why) }));
    err(why);
    return 1;
  }
}

if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  process.exitCode = await main(process.argv.slice(2));
}
