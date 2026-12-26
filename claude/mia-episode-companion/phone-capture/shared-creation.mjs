// A ceremony is a shared creation: the people who take part in it accept one text, once, with one button
// (jgwill/Miadi#1440, `rispecs/shared-creation/SPEC.md` there). The text and who has accepted are Miadi's answer:
//
//   GET $MIADI_API_URL/api/ceremony/<id>/agreement
//
// This page writes the acceptance, because it is where a person's own network login arrives (./touch.mjs). Each touch
// is one line of `agreements.jsonl` beside Miadi's identity records, on this host, never in an episode's folder:
//
//   { schema, id, at, act: "accept" | "stop", ceremony, person: { id, name }, login, text: { id, version, sha256, lang }, by }
//
// Nothing is kept when Miadi does not answer, when it names nobody by the login, or when the person has no seat there.
import { randomUUID } from "node:crypto";
import { appendFile, stat } from "node:fs/promises";
import { join } from "node:path";

export const AGREEMENTS_FILE = "agreements.jsonl";
const FRESH_MS = 15_000;
const CEREMONY = /^[\w:-]{8,80}$/;

export const identityDir = (env = process.env) => String(env.MIADI_IDENTITY_DIR ?? "").trim() || "/srv/miadi/identity";

/** Asks Miadi for the agreement of a ceremony. Null when it does not answer: then nobody is known to have accepted. */
export function miadiAgreement({ env = process.env, fetchImpl = fetch, now = Date.now, timeoutMs = 5000 } = {}) {
  const kept = new Map();
  return async function agreement(ceremony, { fresh = false } = {}) {
    const token = String(env.MIADI_ACCOUNT_TOKEN ?? "").trim();
    if (!token || !CEREMONY.test(ceremony)) return null;
    const last = kept.get(ceremony);
    if (!fresh && last && now() - last.at < FRESH_MS) return last.answer;
    let answer = null;
    try {
      const base = (String(env.MIADI_API_URL ?? "").trim() || "http://127.0.0.1:3335").replace(/\/+$/, "");
      const response = await fetchImpl(`${base}/api/ceremony/${encodeURIComponent(ceremony)}/agreement`, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(timeoutMs) });
      const said = response.ok ? await response.json() : null;
      if (said && Array.isArray(said.people) && said.text?.sha256) answer = said;
    } catch { /* Miadi is away */ }
    kept.set(ceremony, { at: now(), answer });
    return answer;
  };
}

/** The standing of one person in an answer, or null when they have no seat there and never accepted. */
export const standingIn = (answer, personId) => (personId && answer?.people.find((one) => one.person === personId)) || null;

/** One line, added whole. The folder is Miadi's own: where it is absent, nothing is made up in its place. */
async function keep(dir, act) {
  if (!(await stat(dir).catch(() => null))?.isDirectory()) throw new Refused(500, "failed", "This host has no place for an agreement, so nothing was kept.");
  await appendFile(join(dir, AGREEMENTS_FILE), `${JSON.stringify(act)}\n`, { mode: 0o600 });
}

// `code` names the reason, for a page that says it in its own words and language.
class Refused extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}

const UNKNOWN = "Miadi does not know the login of this device, so \"We make this together\" cannot be accepted from it. Tell whoever invited you here.";

export function agreements({ askAccess, askAgreement, dir = identityDir(), log = () => {}, now = () => new Date() }) {
  const words = ({ text, people, shared_creation }) => ({ shared_creation, text, people: people.filter((one) => one.seat || one.accepted).map(({ name, holds, accepted, stopped_at }) => ({ name, holds, accepted, stopped_at })) });

  /**
   * What this page shows of a ceremony's agreement to one login. `unknown` says why it cannot tell who they are: Miadi
   * knows nobody by that login, or this host asks nothing about the people of their network.
   */
  async function read(ceremony, login, touch) {
    const [answer, access] = await Promise.all([askAgreement(ceremony), login ? askAccess(login) : null]);
    if (!answer) return { success: true, ceremony, silent: true };
    const mine = standingIn(answer, access?.person?.id);
    const unknown = touch.code === "guest" ? { code: touch.code, why: touch.why } : access && !access.person?.id ? { code: "unknown", why: UNKNOWN } : null;
    return {
      success: true, ceremony, ...words(answer),
      you: mine ? { name: mine.name, seat: mine.seat, holds: mine.holds, accepted: mine.accepted, stopped_at: mine.stopped_at } : null,
      ...(unknown ? { unknown } : {}),
      // The words of an earlier version they accepted stay readable to them.
      earlier: (answer.earlier_texts ?? []).filter((text) => [mine?.accepted, ...(mine?.before ?? [])].some((one) => one?.sha256 === text.sha256)),
      touch: touch.why ? { ok: false, code: touch.code, why: touch.why } : { ok: true },
    };
  }

  // One at a time, so a button touched twice keeps one line.
  let line = Promise.resolve();
  const inTurn = (work) => (line = line.then(work, work));

  /**
   * One touch. Returns what it did: "accepted", "stopped", or "already" when it was so before. `asks` is the login Miadi
   * knows them by, when it is another one. What is kept names the login the touch came from.
   */
  function act({ login, by, asks = login }, { act: what, ceremony, version, sha256, lang, person }) {
    return inTurn(async () => {
      if (what !== "accept" && what !== "stop") throw new Refused(400, "failed", "Say whether you accept or stop.");
      if (!CEREMONY.test(String(ceremony ?? ""))) throw new Refused(400, "failed", "Name the ceremony.");
      const [answer, access] = await Promise.all([askAgreement(ceremony, { fresh: true }), askAccess(asks)]);
      if (!answer || !access) throw new Refused(502, "away", "Miadi did not answer, so nothing was kept. Touch it again in a moment.");
      if (!access.person?.id) throw new Refused(403, "nobody", "Miadi knows nobody by your login, so nothing was kept.");
      // The page showed the text to one person, and the device is another's: neither of them accepts by that.
      if (person && person !== access.person.id) throw new Refused(403, "other", `This device is signed in to its network as ${access.person.name}, and the page as somebody else, so nothing was kept.`);
      const mine = standingIn(answer, access.person.id);
      if (what === "accept") {
        if (!mine?.seat) throw new Refused(403, "seat", "You have no seat in this ceremony, so nothing was kept. Whoever facilitates it can give you one.");
        if (Number(version) !== answer.text.version || sha256 !== answer.text.sha256) throw new Refused(409, "changed", "The text changed since you read it. Read it again, then touch the button.");
        if (mine.holds && mine.accepted?.current) return "already";
      } else if (!mine?.holds) return "already";
      const text = what === "accept" ? answer.text : { ...mine.accepted, id: answer.text.id };
      await keep(dir, {
        schema: "miadi.agreement-acceptance.v1", id: randomUUID(), at: now().toISOString(), act: what, ceremony,
        person: { id: access.person.id, name: access.person.name }, login,
        text: { id: text.id, version: text.version, sha256: text.sha256, ...(lang === "fr" || lang === "en" ? { lang } : {}) },
        by: { door: "companion-page", ...by },
      });
      await askAgreement(ceremony, { fresh: true });
      log(`agreement of ceremony ${ceremony}: ${what === "accept" ? `version ${text.version} accepted` : "stopped"} by ${access.person.name}`);
      return what === "accept" ? "accepted" : "stopped";
    });
  }
  return { read, act };
}

/**
 * The page of a site to send a person back to, with what happened there, or null when `back` is no page of a listed site.
 * A refusal goes there as its code. The site says it: words in an address could be anybody's.
 */
export function wayBack(back, sites, { done, refused }) {
  let url;
  try { url = new URL(String(back ?? "")); } catch { return null; }
  if (!sites.includes(url.origin) || url.username || url.password) return null;
  for (const name of ["agreement", "agreement_refused"]) url.searchParams.delete(name);
  if (refused) url.searchParams.set("agreement_refused", refused); else url.searchParams.set("agreement", done);
  return url.toString();
}
