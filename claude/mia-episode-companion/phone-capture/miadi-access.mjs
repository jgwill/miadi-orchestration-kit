// What Miadi says a person may do with the companions, asked by the login their network gave (jgwill/Miadi#1427):
//
//   GET $MIADI_API_URL/api/companion/access?login=<login>
//   { person: { id, name } | null, administrator, companions: [{ id, name, use, start }],
//     episodes: { "<folder>": { why: "seat" | null, ceremonies: ["<id>", …] } }, seat_from: "<time>" }
//
// A seat in an episode's Root Circle opens the episode (`why: "seat"`), and a conversation opens as the ceremony it is
// held in does (`ceremonies`). Either opens what was said from `seat_from` on, and an answer without it opens nothing. The rule is Miadi's, and nothing here adds to it. The administrator's role opens nothing:
// it gives the permissions.
//
// An answer serves for FRESH_MS. After that it serves once more while the next one is asked for, and never past
// OLDEST_MS. The first question Miadi leaves without an answer drops it: null then, and only the invitations kept in
// the files count (./readers.mjs).
import { parsePlace } from "../scripts/companion-place.mjs";

const FRESH_MS = 30_000, OLDEST_MS = 90_000, AGAIN_MS = 10_000;

export function miadiAccess({ env = process.env, fetchImpl = fetch, now = Date.now, timeoutMs = 5000 } = {}) {
  const kept = new Map(); // login → { at, answer }, `answer` null when Miadi did not give one
  const asking = new Map(); // login → the question under way

  async function question(login, token) {
    try {
      const base = (String(env.MIADI_API_URL ?? "").trim() || "http://127.0.0.1:3335").replace(/\/+$/, "");
      const response = await fetchImpl(`${base}/api/companion/access?login=${encodeURIComponent(login)}`, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(timeoutMs) });
      const said = response.ok ? await response.json() : null;
      return said && Array.isArray(said.companions) && said.episodes && typeof said.episodes === "object" ? said : null;
    } catch {
      return null;
    }
  }

  return async function access(login) {
    const key = String(login ?? "").trim().toLowerCase();
    const token = String(env.MIADI_ACCOUNT_TOKEN ?? "").trim();
    if (!key || !token) return null;
    const last = kept.get(key), age = last ? now() - last.at : Infinity;
    if (age < (last?.answer ? FRESH_MS : AGAIN_MS)) return last.answer;
    if (!asking.has(key)) {
      asking.set(key, question(key, token).then((answer) => { kept.set(key, { at: now(), answer }); return answer; }).finally(() => asking.delete(key)));
    }
    return last?.answer && age < OLDEST_MS ? last.answer : asking.get(key);
  };
}

/** Whether a seat opens this place: an episode's own conversation, or one held in a ceremony. A composition has no circle. */
export function seatOpens(access, place) {
  if (!access || Number.isNaN(Date.parse(access.seat_from))) return false;
  const held = parsePlace(place);
  if (held) return Boolean(held.ceremony) && (access.episodes[held.episode]?.ceremonies ?? []).includes(held.ceremony);
  return Object.hasOwn(access.episodes, place) && access.episodes[place].why === "seat";
}

/** What a person may do with one companion: { use, start }. To start one includes talking with it. */
export function permissionsFor(access, companion) {
  const one = access?.companions.find(({ id }) => id === companion);
  return { use: one?.use === true || one?.start === true, start: one?.start === true };
}
