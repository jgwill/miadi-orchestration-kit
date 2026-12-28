// Who a request on this page comes from, for what it may read (Episode 587, December 25, 2026). A conversation with a
// companion is private: it is read by the host's person, by the people it names (../scripts/companion-place.mjs, peopleIn),
// and by those whose seat in Miadi opens it (./miadi-access.mjs, jgwill/Miadi#1427).
//
//   host    a process of this machine: the seats, which post replies and read what they answer
//   person  the host's own person, by the login MIADI_MIA_COMPANION_PERSON_LOGIN names
//   relay   an application of this machine that passes a request on, and has its own rule for who reaches it. `login` is
//           the one Miadi knows the person by, when it says it
//   guest   anyone else. `login` is "" when the network named nobody. `seat`: the login may be asked about in Miadi
//
// `tailscale serve` writes the login, and x-forwarded-host on every request it passes on; it removes a login the caller
// wrote. A second port may be opened for the people of another network (MIADI_PHONE_CAPTURE_GUEST_PORT): what comes
// there is always a guest, because what it says of itself was written on another machine. An invitation counts there, and
// a seat only for the logins this host names in MIADI_PHONE_CAPTURE_GUEST_LOGINS, the people of that network.
import { takesAnswered } from "../scripts/companion-exchange.mjs";
import { requester } from "../scripts/who-spoke.mjs";

const same = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();

const named = (list) => String(list ?? "").split(",").map((one) => one.trim()).filter(Boolean);

export function askerOf(headers = {}, { env = process.env, guestsOnly = false } = {}) {
  const { login, relayed } = requester(headers);
  // `tailscale serve` writes both headers, and a seat is asked about for a login that comes with both.
  const served = Boolean(login && headers["x-forwarded-host"]);
  if (guestsOnly) return { kind: "guest", login: relayed ? "" : login, seat: served && named(env.MIADI_PHONE_CAPTURE_GUEST_LOGINS).some((one) => same(one, login)) };
  if (relayed) return { kind: "relay", login };
  const forwarded = Boolean(headers["x-forwarded-for"] || headers["x-forwarded-host"]);
  if (!login && !forwarded) return { kind: "host", login };
  const own = named(env.MIADI_MIA_COMPANION_PERSON_LOGIN);
  // This machine has not said which login is its person's, so nobody can be told apart from them.
  if (!own.length) return { kind: "person", login };
  if (login) return own.some((one) => same(one, login)) ? { kind: "person", login } : { kind: "guest", login, seat: served };
  return { kind: headers["x-forwarded-host"] ? "guest" : "relay", login };
}

/** The invitation of a login among the people a conversation names: { since }, or null. */
export function inviteOf(people, login) {
  const one = login ? people.find((person) => person.login && same(person.login, login)) : null;
  return one ? { since: one.since ?? "" } : null;
}

/**
 * From when a seat reads a conversation: the moment `from` that Miadi gives for every seat, or the latest hour the
 * conversation names for somebody when that is later. The hour is the conversation's, and a person may come by another
 * account than the one it was set for.
 */
export const sinceOf = (people, from = "") => [from, ...people.map((person) => person.since ?? "")].filter(Boolean).sort((a, b) => Date.parse(b) - Date.parse(a))[0] ?? "";

const from = (at, since) => !since || (Date.parse(at) || 0) >= Date.parse(since);

/**
 * Of a conversation's items, those said since the guest came. A reply to a take or a mark from before stays with what
 * it answers. `marks` are the place's own, for a list that holds the replies without them.
 */
export function shownTo(invite, items, marks = []) {
  if (!invite?.since) return items;
  const since = (kind, key) => new Set([...items, ...marks].filter((item) => item.kind === kind && from(item.at, invite.since)).map((item) => item[key]));
  const takes = since("take", "take"), marked = since("mark", "id");
  const answersThem = (reply) => takesAnswered(reply).every((take) => takes.has(take)) && (!reply.mark?.id || marked.has(reply.mark.id));
  return items.filter((item) => from(item.at, invite.since) && (item.kind !== "reply" || answersThem(item)));
}
