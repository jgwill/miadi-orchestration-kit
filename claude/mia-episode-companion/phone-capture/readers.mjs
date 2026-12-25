// Who a request on this page comes from, for what it may read (Episode 587, December 25, 2026). A conversation with a
// companion is private: it is read by the host's person and by the people it names (../scripts/companion-place.mjs, peopleIn).
//
//   host    a process of this machine: the seats, which post replies and read what they answer
//   person  the host's own person, by the login MIADI_MIA_COMPANION_PERSON_LOGIN names
//   relay   an application of this machine that passes a request on, and has its own rule for who reaches it
//   guest   anyone else. `login` is "" when the network named nobody
//
// `tailscale serve` writes the login, and x-forwarded-host on every request it passes on; it removes a login the caller
// wrote. A second port may be opened for the people of another network (MIADI_PHONE_CAPTURE_GUEST_PORT): what comes
// there is always a guest, because what it says of itself was written on another machine.
import { requester } from "../scripts/who-spoke.mjs";

const same = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();

export function askerOf(headers = {}, { env = process.env, guestsOnly = false } = {}) {
  const { login } = requester(headers);
  if (guestsOnly) return { kind: "guest", login };
  const forwarded = Boolean(headers["x-forwarded-for"] || headers["x-forwarded-host"]);
  if (!login && !forwarded) return { kind: "host", login };
  const own = String(env.MIADI_MIA_COMPANION_PERSON_LOGIN ?? "").split(",").map((one) => one.trim()).filter(Boolean);
  // This machine has not said which login is its person's, so nobody can be told apart from them.
  if (!own.length) return { kind: "person", login };
  if (login) return { kind: own.some((one) => same(one, login)) ? "person" : "guest", login };
  return { kind: headers["x-forwarded-host"] ? "guest" : "relay", login };
}

/** The invitation of a login among the people a conversation names: { since }, or null. */
export function inviteOf(people, login) {
  const one = login ? people.find((person) => person.login && same(person.login, login)) : null;
  return one ? { since: one.since ?? "" } : null;
}

const from = (at, since) => !since || (Date.parse(at) || 0) >= Date.parse(since);

/** Of a conversation's items, those said since the guest came. A reply to a take from before stays with that take. */
export function shownTo(invite, items) {
  if (!invite?.since) return items;
  const takes = new Set(items.filter((item) => item.kind === "take" && from(item.at, invite.since)).map((item) => item.take));
  return items.filter((item) => from(item.at, invite.since) && (item.kind !== "reply" || !item.take || takes.has(item.take)));
}
