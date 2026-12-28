// A message pinned at the top of a conversation, for everybody who may read it (jgwill/miadi-orchestration-kit#337,
// ../rispecs/pin-and-tell/). A pin and an unpin are lines of their own, in one file a place that this service alone
// writes. No line is ever changed: what stands is what the lines say when they are read in order.
//
//   { schema, id, kind: "pin" | "unpin", place, message: "reply:<id>" | "take:<id>", by, at }
//   by: { login, name } for a person, { companion } for the companion of the place
//
// A companion's own pin is also a line of its exchange (../scripts/companion-exchange.mjs), which its seat writes.
import { randomUUID } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { placeKey } from "../scripts/companion-place.mjs";

export const PIN_SCHEMA = "miadi.companion-pin.v1";
export const MESSAGE = /^(?:reply:[0-9a-f-]{36}|take:\d{12})$/;

/** The name of a message among a place's items: a reply or a take. "" for an item that is neither. */
export const messageOf = (item) => (item?.kind === "reply" ? `reply:${item.id}` : item?.kind === "take" ? `take:${item.take}` : "");

const same = (a, b) => Boolean(a) && String(a).trim().toLowerCase() === String(b ?? "").trim().toLowerCase();

/**
 * Who takes a pin down: whoever pinned it, and the host's person. `logins` are all those the asker is known by, and
 * `companion` says that the asker is the place's companion.
 */
export const mayUnpin = (pin, { own = false, logins = [], companion = false }) => own || logins.some((login) => same(login, pin.by?.login)) || (companion && Boolean(pin.by?.companion));

export function pinRecords(dir) {
  const fileOf = (place) => join(dir, `${placeKey(place)}.jsonl`);

  /** What is pinned in a place: message → its pin, the one pinned last at the end. */
  function standing(place) {
    const pins = new Map();
    if (!existsSync(fileOf(place))) return pins;
    for (const line of readFileSync(fileOf(place), "utf8").split("\n")) {
      let one;
      try { one = JSON.parse(line); } catch { continue; } // an empty line, or one a stop cut short
      if (!MESSAGE.test(one?.message)) continue;
      if (one.kind === "unpin") pins.delete(one.message);
      else if (one.kind === "pin" && !pins.has(one.message)) pins.set(one.message, one);
    }
    return pins;
  }

  function write(kind, place, message, by) {
    const line = { schema: PIN_SCHEMA, id: randomUUID(), kind, place, message, by, at: new Date().toISOString() };
    mkdirSync(dir, { recursive: true });
    appendFileSync(fileOf(place), `${JSON.stringify(line)}\n`, { mode: 0o600 });
    return line;
  }

  return { standing, pin: (place, message, by) => write("pin", place, message, by), unpin: (place, message, by) => write("unpin", place, message, by) };
}
