// Who recorded a take, when several people talk with one companion in one conversation, each on their own
// phone (Episode 587, take 261224094832: Guillaume and Jerry in one ceremony).
//
// phone-capture is reached through `tailscale serve`, which names the person at the other end in two headers it
// alone writes: their login, and the display name of that login. The take keeps the login, and the name found
// for it, in `message.json`:
//
//   "actor": { "kind": "person", "id": "<login>", "name": "Jerry", "named_by": "miadi", "person": "node:human:…" }
//
// The name is the first of these that knows the login, and never the name of another person:
//   conversation  a person of conversation.json with that `login`
//   host          MIADI_MIA_COMPANION_PERSON_LOGIN, the logins of MIADI_MIA_COMPANION_PERSON_NAME, comma separated
//   miadi         the person whose address on Miadi is that login
//   tailscale     the login's own display name
//   login         the login itself
//
// `host_checked` is kept on the last two when the host says which logins are its person's: the login is then not
// theirs. Without it nobody can tell, and `maybeHost` says so, rather than taking the person for a stranger.
//
// A request that came through a proxy and named no login (a tagged device, Miadi's public door) is `unsigned`:
// nobody can say who spoke. A take with no such record, from a recorder that knows no login or from before this
// was kept, is the host's own person's, as it always was, in a conversation that names no second person.
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { peopleIn, rootCeremony } from "./companion-place.mjs";

const str = (value) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "");
const same = (a, b) => str(a).toLowerCase() === str(b).toLowerCase();
const NAMED_BY = new Set(["conversation", "host", "miadi", "tailscale", "login"]);
export const SOMEONE = "someone not named";

/** A header value as text: Tailscale writes a name with accents as RFC 2047 encoded words. */
export function headerText(value) {
  return str(str(value).replace(/(\?=)\s+(?==\?)/g, "$1").replace(/=\?utf-8\?([qb])\?([^?]*)\?=/gi, (whole, how, text) => {
    try {
      if (/b/i.test(how)) return Buffer.from(text, "base64").toString("utf8");
      return decodeURIComponent(text.replace(/%/g, "%25").replace(/_/g, " ").replace(/=([0-9A-F]{2})/gi, "%$1"));
    } catch {
      return whole;
    }
  }));
}

// Miadi passes a person's request on and says who they are itself, by their sign-in there. Only an application of this
// machine is read so: whatever `tailscale serve` passes on carries x-forwarded-host.
const byMiadi = (headers) => Boolean(headers["x-forwarded-for"]) && !headers["x-forwarded-host"] && !headers["tailscale-user-login"];
function relayedSince(headers) {
  const at = byMiadi(headers) ? Date.parse(str(headers["x-miadi-since"])) : NaN;
  return Number.isNaN(at) ? "" : new Date(at).toISOString();
}
function relayedLogins(headers) {
  if (!byMiadi(headers)) return [];
  try { return str(headers["x-miadi-login"]).split(",").map((one) => str(decodeURIComponent(one)).slice(0, 200)).filter(Boolean); } catch { return []; }
}

/**
 * Who a request comes from: { login, display, unsigned }. `unsigned`: it came through a proxy that named no login.
 * `relayed`: Miadi passed them on, and `logins` are all those it knows them by, `login` the first. `since`: it lets
 * them read by a seat alone, from that moment.
 */
export function requester(headers = {}) {
  const logins = relayedLogins(headers), since = relayedSince(headers), relayed = logins.length > 0 || Boolean(since);
  const login = logins[0] || headerText(headers["tailscale-user-login"]).slice(0, 200);
  return {
    login, display: login && !relayed ? headerText(headers["tailscale-user-name"]).slice(0, 80) : "",
    unsigned: !login && Boolean(headers["x-forwarded-for"]),
    ...(relayed ? { relayed, logins, ...(since ? { since } : {}) } : {}),
  };
}

const saysItsLogin = (env) => Boolean(str(env.MIADI_MIA_COMPANION_PERSON_LOGIN).replace(/[\s,]/g, ""));

// What this host knows without asking anyone.
function knownHere(login, people, env) {
  const person = people.find((one) => one.login && same(one.login, login));
  if (person) return { name: person.name, by: "conversation", ...(person.id ? { person: person.id } : {}) };
  const own = str(env.MIADI_MIA_COMPANION_PERSON_NAME);
  if (own && str(env.MIADI_MIA_COMPANION_PERSON_LOGIN).split(",").some((one) => same(one, login))) return { name: own, by: "host" };
  return null;
}

/** Asks Miadi for the person whose address is a login, and keeps the answer a while. Never throws: null when it does not know. */
export function miadiPeople({ env = process.env, fetchImpl = fetch, keepMs = 10 * 60_000, timeoutMs = 3000 } = {}) {
  const kept = new Map();
  return async (login) => {
    const key = str(login).toLowerCase();
    const token = str(env.MIADI_ACCOUNT_TOKEN);
    if (!key || !token) return null;
    const before = kept.get(key);
    if (before && Date.now() - before.at < keepMs) return before.person;
    try {
      const base = (str(env.MIADI_API_URL) || "http://127.0.0.1:3335").replace(/\/+$/, "");
      const response = await fetchImpl(`${base}/api/identity/people?search=${encodeURIComponent(key)}`, {
        headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(timeoutMs),
      });
      if (!response.ok) return null;
      const found = ((await response.json()).people ?? []).filter((one) => same(one?.email, key) && str(one?.name));
      const person = found.length === 1 ? { id: str(found[0].id), name: str(found[0].name).slice(0, 80) } : null;
      kept.set(key, { at: Date.now(), person });
      return person;
    } catch {
      return null; // Miadi is away: the login's own display name says it, and the next take asks again
    }
  };
}

/** The `actor` a take keeps for who recorded it, or null when the request says nothing of it. */
export async function actorOf({ login = "", display = "" } = {}, { people = [], env = process.env, ask = async () => null } = {}) {
  if (!login) return null;
  let known = knownHere(login, people, env);
  if (!known) {
    const person = await ask(login);
    if (person) known = { name: person.name, by: "miadi", person: person.id };
  }
  known ??= display ? { name: display, by: "tailscale" } : { name: login, by: "login" };
  return {
    kind: "person", id: login, name: known.name, named_by: known.by, ...(known.person ? { person: known.person } : {}),
    ...(["tailscale", "login"].includes(known.by) && saysItsLogin(env) ? { host_checked: true } : {}),
  };
}

/**
 * Who recorded a take of the folder `root`: { login, name, by, person? }, { unsigned: true, name } when nobody can
 * say, or null when the take keeps no record of it. `maybeHost`: only the login's own name is known, and this host has
 * not said which login is its person's, so it may be them.
 */
export function speakerOf(root, takeId, { people = root ? peopleIn(root) : [], env = process.env } = {}) {
  let message;
  try { message = JSON.parse(readFileSync(join(root, "captures", takeId, "message.json"), "utf8")); } catch { message = null; }
  const actor = message?.actor?.kind === "person" ? message.actor : null;
  const login = str(actor?.id);
  if (!login) return message?.source?.unsigned === true || people.filter((one) => !one.invited).length > 1 ? { login: "", name: SOMEONE, by: "", unsigned: true } : null;
  // A name given to the login since, in the conversation or on this host, comes before the one the take kept.
  const known = knownHere(login, people, env);
  if (known) return { login, ...known };
  const by = NAMED_BY.has(actor.named_by) && str(actor.name) ? actor.named_by : "login";
  const maybeHost = ["tailscale", "login"].includes(by) && Boolean(str(env.MIADI_MIA_COMPANION_PERSON_NAME)) && !saysItsLogin(env) && actor.host_checked !== true;
  return { login, name: by === "login" ? login : str(actor.name).slice(0, 80), by, ...(str(actor.person) ? { person: str(actor.person) } : {}), ...(maybeHost ? { maybeHost } : {}) };
}

/**
 * Whether a speaker is one of the people this conversation or its ceremony names: true, false, or null when neither
 * names anyone, or when the speaker may be the host's person. The ceremony's people are those its `notes.md` names,
 * seated when it opened.
 */
export function isOneOfThem({ home, conversation = null }, speaker) {
  if (!speaker?.login || speaker.maybeHost) return null;
  if (speaker.by === "host" || speaker.by === "conversation") return true;
  const people = conversation?.people ?? [];
  let seats = [];
  try {
    const ceremony = conversation ? conversation.ceremony : rootCeremony(home);
    const note = ceremony ? readFileSync(join(home, "ceremonies", ceremony, "notes.md"), "utf8") : "";
    seats = /^\*\*Participants:\*\*\s+(.+)$/m.exec(note)?.[1].split(",").map(str).filter(Boolean) ?? [];
  } catch { /* no note: only the conversation's people are known */ }
  if (!people.length && !seats.length) return null;
  if (speaker.person && (seats.includes(speaker.person) || people.some((one) => one.id === speaker.person))) return true;
  return speaker.by === "miadi" && people.some((one) => !one.id && same(one.name, speaker.name));
}

/** `items` kept apart by who spoke, each person where they first spoke: [{ speaker, name, items }]. `own` is the host's person. */
export function byPerson(items, speakerFor, own) {
  const groups = new Map();
  for (const item of items) {
    const speaker = speakerFor(item);
    const name = speaker?.name ?? own;
    // A take that keeps no login goes with those of the person it is counted as.
    const known = ["conversation", "host", "miadi"].includes(speaker?.by);
    const key = !speaker || (known && same(name, own)) ? "own" : speaker.login.toLowerCase() || "unsigned";
    if (!groups.has(key)) groups.set(key, { speaker, name, items: [] });
    groups.get(key).items.push(item);
  }
  return [...groups.values()];
}

/** "Guillaume", "Guillaume and Jerry", "Guillaume, Jerry and Ada". */
export const namesOf = (names) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0] ?? "");
