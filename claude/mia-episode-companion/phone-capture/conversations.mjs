// A further conversation with a companion in an episode, Mia or another (Episode 587, take 261216065021: Jerry talks with Mia while
// Guillaume does, in another ceremony). Its folder, its record and why a take lands there as it does in
// an episode: ../scripts/companion-place.mjs. The ceremony is opened in the episode's main circle through
// Miadi's own door, with the account this service runs as (MIADI_ACCOUNT_TOKEN: Mia's), never a person's.
// Starting a conversation starts no seat: its first recording does, as in an episode.
// One about a composition of the studio is in no ceremony: nothing is asked of Miadi.
import { createConversation, readComposition } from "../scripts/companion-place.mjs";
import { DEFAULT_COMPANION } from "../scripts/companions.mjs";

const str = (value) => (typeof value === "string" ? value.trim() : "");

/** Asks Miadi for a new ceremony in the episode's main circle. Returns its id, or throws with what is wrong. */
export async function openCeremony({ episode, person, companion = DEFAULT_COMPANION, env = process.env, fetchImpl = fetch, timeoutMs = 30_000 }) {
  const token = str(env.MIADI_ACCOUNT_TOKEN);
  if (!token) throw new Error("this service has no Miadi account (MIADI_ACCOUNT_TOKEN), so it cannot open a ceremony");
  const base = (str(env.MIADI_API_URL) || "http://127.0.0.1:3335").replace(/\/+$/, "");
  // The door writes the ceremony's note in the episode and lands it when this account may write.
  const headers = { authorization: `Bearer ${token}` };
  const ask = async (path, init = {}) => {
    const response = await fetchImpl(`${base}${path}`, { ...init, headers: { ...headers, ...(init.body ? { "content-type": "application/json" } : {}) }, signal: AbortSignal.timeout(timeoutMs) });
    const body = await response.json().catch(() => null);
    if (!response.ok) throw new Error(`Miadi answered ${response.status}${str(body?.error) ? `: ${str(body.error)}` : ""}`);
    return body;
  };
  const found = await ask(`/api/chronicle/episodes/${encodeURIComponent(episode)}/circle`);
  const circle = str(found?.main?.circle?.id);
  if (!circle) throw new Error("this episode has no circle yet: open it in the episode's room, then start the conversation");
  const opened = await ask(`/api/circles/${encodeURIComponent(circle)}/ceremonies`, {
    method: "POST",
    body: JSON.stringify({ type: "talking_circle", direction: "east", episode_path: episode, intention: `${person} talks with ${companion.name} in this episode.` }),
  });
  const id = str(opened?.ceremony?.id);
  if (!id) throw new Error("Miadi opened no ceremony");
  return id;
}

/** `login` is the person's own, when it is known: they read the conversation. `startedBy` is the account of the device that pressed Start, which may not be the person who talks. */
export async function startConversation({ episodeRoot, episode, person, login = "", companion = DEFAULT_COMPANION, startedBy = "", host = "", open = openCeremony, at = new Date() }) {
  const ceremony = readComposition(episodeRoot) ? undefined : await open({ episode, person, companion });
  return createConversation(episodeRoot, { ceremony, companion: companion.id, people: [{ name: person, ...(login ? { login } : {}) }], host, startedBy, at });
}
