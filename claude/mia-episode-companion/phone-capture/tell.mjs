// A person who is not on the page is told that something is there for them (jgwill/miadi-orchestration-kit#337,
// ../rispecs/pin-and-tell/). They choose it on the page, for each conversation, and stop it there.
//
// What leaves is a mail from the factory's address, sent by Miadi to the person whose login chose it. It says that
// something is there, from whom, and one link. This service never learns the address: it names the person to Miadi.
//
// One file a place, written by this service alone, and no line is changed:
//
//   { schema, id, kind, place, login, at }
//   on     they chose it: `person`, theirs in Miadi, and `page`, the address of the page they chose it on
//   off    they stopped it
//   seen   they were on the page after something came for them
//   told   a mail left: `message`, the one its link opens
//
// One mail stands until they come back. What comes after it waits for them on the page.
import { randomUUID } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { placeKey } from "../scripts/companion-place.mjs";

export const TELL_SCHEMA = "miadi.companion-tell.v1";

const low = (login) => String(login ?? "").trim().toLowerCase();
const time = (at) => Date.parse(at) || 0;

export function tellRecords(dir) {
  const linesOf = (file) => readFileSync(join(dir, file), "utf8").split("\n").flatMap((line) => {
    try { const one = JSON.parse(line); return one?.kind && one.place && one.login ? [one] : []; } catch { return []; }
  });
  const files = () => (existsSync(dir) ? readdirSync(dir).filter((name) => name.endsWith(".jsonl")) : []);

  /** Who is told of a place, as its lines stand: login → { place, login, person, page, since, seen, told }. */
  function standing(lines) {
    const people = new Map();
    for (const { kind, place, login, person, page, at } of lines) {
      if (kind === "on") people.set(low(login), { place, login, person, page, since: at, seen: at, told: "" });
      else if (kind === "off") people.delete(low(login));
      else if (people.has(low(login)) && ["seen", "told"].includes(kind)) people.get(low(login))[kind] = at;
    }
    return people;
  }

  return {
    of: (place, login) => { const file = `${placeKey(place)}.jsonl`; return existsSync(join(dir, file)) ? standing(linesOf(file)).get(low(login)) ?? null : null; },
    everyone: () => files().flatMap((file) => [...standing(linesOf(file)).values()]),
    /** The mail a link was sent in: { place, message, login }, or null. */
    sent: (id) => files().flatMap(linesOf).find((one) => one.kind === "told" && one.id === id) ?? null,
    write(kind, { place, login }, more = {}) {
      const line = { schema: TELL_SCHEMA, id: randomUUID(), kind, place, login, ...more, at: new Date().toISOString() };
      mkdirSync(dir, { recursive: true });
      appendFileSync(join(dir, `${placeKey(place)}.jsonl`), `${JSON.stringify(line)}\n`, { mode: 0o600 });
      return line;
    },
  };
}

/**
 * What to do for one person now. `things`: what is there for them, [{ message, from, at }]. `looked`: when they were last
 * on the page, in ms. Answers { act: "seen" }, { act: "tell", thing } with the last thing that came, or { act: "" }.
 */
export function nextFor(choice, things, { looked = 0, now = Date.now(), graceMs = 120_000 } = {}) {
  const seen = Math.max(time(choice.seen), looked);
  const last = things.reduce((a, b) => (!a || time(b.at) >= time(a.at) ? b : a), null);
  if (!last || time(last.at) <= time(choice.seen)) return { act: "" };
  if (time(last.at) <= seen) return { act: "seen" };
  if (time(choice.told) > seen) return { act: "" }; // one mail stands until they come back
  return now - time(last.at) >= graceMs ? { act: "tell", thing: last } : { act: "" };
}

/** The whole of what leaves. */
export const notice = ({ from, link }) => ({
  subject: `Something is there for you, from ${from}`,
  text: [
    `${from} left something for you in your conversation.`,
    "",
    link,
    "",
    "One mail comes, and no other until you open the conversation. You chose this on that page. To stop it, open the menu there and untick \"Tell me by mail\".",
  ].join("\n"),
});

const miadi = (env, fetchImpl, timeoutMs) => async (person, more = "", init = {}) => {
  const token = String(env.MIADI_ACCOUNT_TOKEN ?? "").trim();
  if (!token || !person) return null;
  try {
    const base = (String(env.MIADI_API_URL ?? "").trim() || "http://127.0.0.1:3335").replace(/\/+$/, "");
    const response = await fetchImpl(`${base}/api/identity/people/${encodeURIComponent(person)}${more}`, { ...init, headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, signal: AbortSignal.timeout(timeoutMs) });
    return response.ok ? await response.json() : null;
  } catch {
    return null; // what went wrong is not repeated: it may hold an address
  }
};

/** Whether Miadi holds an address for a person. The address itself goes no further than this line. */
export function miadiHasAddress({ env = process.env, fetchImpl = fetch, timeoutMs = 8000 } = {}) {
  const ask = miadi(env, fetchImpl, timeoutMs);
  return async (person) => Boolean((await ask(person))?.person?.email);
}

/** Asks Miadi to mail one person. Answers true once it left. */
export function miadiMail({ env = process.env, fetchImpl = fetch, timeoutMs = 20_000 } = {}) {
  const ask = miadi(env, fetchImpl, timeoutMs);
  return async ({ person, subject, text }) => (await ask(person, "/mail", { method: "POST", body: JSON.stringify({ subject, text }) }))?.delivery?.sent === true;
}
