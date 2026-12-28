// The conversation of one ceremony, for a page that shows a ceremony and not the whole episode
// (jgwill/miadi-orchestration-kit#54, part 3; jgwill/Miadi#1197).
//
// In the episode's root ceremony the companion is the episode's own seat: its takes stay in the episode's
// `captures/`, and `ceremonies/<id>/companion/p<n>.jsonl` says which takes, replies and marks belong there.
// Any other ceremony holds conversations, each in a folder of its own that is a place like an episode
// (../scripts/companion-place.mjs): a take recorded for that ceremony is recorded there, and wakes that seat.
// Nothing is moved, and a request that names no ceremony is answered as before.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { cachedParticipation, readExchange, takesAnswered } from "../scripts/companion-exchange.mjs";
import { listConversations, parseComposition, parsePlace, readCeremony } from "../scripts/companion-place.mjs";

const EXCHANGE_FILE = /^p[1-9]\d*\.jsonl$/;

/**
 * Where the conversation of `ceremony` is kept: { id, root, place, conversations }, or { error, status }.
 * `place` is what a take recorded for it is stored in, null when no conversation is open there.
 */
export function ceremonyRoom({ episode, episodeRoot, ceremony }) {
  if (parsePlace(episode) || parseComposition(episode)) return { status: 400, error: "a ceremony is named with its episode" };
  const found = readCeremony(episodeRoot, ceremony);
  if (!found) return { status: 404, error: `no ceremony ${String(ceremony).slice(0, 100)} in this episode` };
  if (found.root) return { ...found, place: episode, conversations: [] };
  const conversations = listConversations(episodeRoot).filter((one) => one.ceremony === found.id);
  return { ...found, place: conversations.length === 1 ? conversations[0].path : null, conversations };
}

/** The ceremony block of a take stored in `place`: its ceremony, and the seat's participation there when this host knows it. */
export function ceremonyBlock({ place, ceremony = "" }) {
  const id = ceremony || parsePlace(place)?.ceremony || "";
  if (!id) return null;
  const seat = cachedParticipation({ folder: place });
  return { id, ...(seat?.ceremony_id === id ? { participation_id: seat.wheel_participation_id ?? seat.participation_id } : {}) };
}

/** What the root ceremony's exchange says was said in it, retracted lines left out. */
function exchangeOf(episodeRoot, ceremony) {
  const folder = join(episodeRoot, "ceremonies", ceremony, "companion");
  const files = existsSync(folder) ? readdirSync(folder).filter((name) => EXCHANGE_FILE.test(name)) : [];
  const lines = files.flatMap((name) => readExchange(join(folder, name)));
  const taken = new Set(lines.filter((one) => one.kind === "retract").map((one) => one.target));
  const kept = lines.filter((one) => one.kind !== "retract" && !taken.has(one.id));
  const ids = (list, ...kinds) => new Set(list.filter((one) => kinds.includes(one.kind)).map((one) => one.item_id));
  return {
    lines: kept,
    takes: ids(kept, "take"), replies: ids(kept, "reply", "walk"), marks: ids(kept, "mark"),
    retracted: ids(lines.filter((one) => taken.has(one.id)), "take", "reply", "walk", "mark"),
    until: kept.reduce((last, one) => (one.kind === "take" && one.at > last ? one.at : last), ""),
  };
}

const withdrawals = new Map(); // an exchange file → { stamp, ids }: a page asks every ten seconds, and the file seldom changes
/**
 * The ids of the takes, replies and marks somebody asked to withdraw from the conversation kept in `root`, an episode's or a further one's:
 * what the retract lines of its exchanges name (`<ceremony>/<kind>:<item id>`).
 */
export function withdrawnIn(root) {
  const ceremonies = join(root, "ceremonies");
  const folders = [root, ...(existsSync(ceremonies) ? readdirSync(ceremonies).map((id) => join(ceremonies, id, "companion")) : [])];
  const found = new Set();
  for (const folder of folders) {
    for (const name of existsSync(folder) ? readdirSync(folder).filter((one) => EXCHANGE_FILE.test(one)) : []) {
      const file = join(folder, name), { mtimeMs, size } = statSync(file), stamp = `${mtimeMs}:${size}`;
      if (withdrawals.get(file)?.stamp !== stamp) {
        const ids = !readFileSync(file, "utf8").includes('"retract"') ? [] : readExchange(file).filter((one) => one.kind === "retract")
          .map((one) => /\/(?:take|reply|walk|mark):([^/]+)$/.exec(String(one.target))?.[1]).filter(Boolean);
        withdrawals.set(file, { stamp, ids });
      }
      for (const id of withdrawals.get(file).ids) found.add(id);
    }
  }
  return found;
}

/**
 * The root ceremony's part of the episode's conversation: the takes and replies its exchange names, a take
 * recorded for it, and the takes its seat has not read yet, which join it when the seat does. A reply the
 * exchange keeps and this host does not is read from the exchange, without its voice. A mark on a drawing the
 * ceremony itself holds is there from the start.
 */
export function inRootCeremony({ episode, episodeRoot, ceremony, takes, replies, marks = [] }) {
  const said = exchangeOf(episodeRoot, ceremony);
  const shownTakes = takes.filter(({ take, at, ceremony: named }) =>
    !said.retracted.has(take) && (said.takes.has(take) || named === ceremony || (!named && at > said.until)));
  const here = new Set(shownTakes.map((one) => one.take));
  const shownReplies = replies.filter((one) =>
    !said.retracted.has(one.id) && (said.replies.has(one.id) || takesAnswered(one).some((take) => here.has(take)) || (one.mark && said.marks.has(one.mark.id))));
  const held = new Set(replies.map((one) => one.id));
  const elsewhere = said.lines.filter((one) => (one.kind === "reply" || one.kind === "walk") && !held.has(one.item_id)).map((one) => ({
    kind: "reply", id: one.item_id, episode, take: one.answers ?? null, ...(one.also ? { also: one.also } : {}), text: String(one.text ?? ""), seat: "", at: one.at, audio: null,
    unvoiced: "This reply was given on another host, and its voice is there.",
    ...(one.mark ? { mark: one.mark } : {}),
  }));
  return { takes: shownTakes, replies: [...shownReplies, ...elsewhere], marks: marks.filter((one) => one.ceremony === ceremony || said.marks.has(one.id)) };
}
