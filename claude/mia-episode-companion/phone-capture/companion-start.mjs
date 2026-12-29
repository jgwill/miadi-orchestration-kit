// Mia's seat started for a take recorded where none runs (jgwill/miadi-orchestration-kit#193, phase 3).
// A take is a message to the episode's companion, so it brings her: her earlier session resumed with what it
// knows, or a new one (`tide companion open` decides). Until 2026-12-15 only the phone page's ticked box did,
// and take 261215050101, recorded from the diagrams of Episode 590, waited for a seat nobody had started.
// One companion, one reply. The take is kept unheard (holdForSeat), so whichever hears first, the new
// seat's listener or the companion wake, answers it once. A seat that appeared meanwhile is used, not a
// second one started.
import { execFile } from "node:child_process";

import { accountPlace, answeredBy, ownAccount } from "../scripts/companion-account.mjs";
import { folderOf, parsePlace, placeKey } from "../scripts/companion-place.mjs";
import { companionSeats, wakeTarget } from "../scripts/companion-wake.mjs";
import { companionOf, companionOfSession, DEFAULT_COMPANION } from "../scripts/companions.mjs";
import { findEpisode, holdForSeat, tidePanesApart } from "../scripts/mia-listen.mjs";
import { openSeatInAccount, seatName, startsElsewhere } from "./account-start.mjs";

const starts = new Map(); // episode folder -> { state: starting|started|used|failed, takes, at, session, detail }

export function startState(folder) {
  const record = starts.get(folder);
  return record ? { state: record.state, takes: record.takes, at: record.at, session: record.session || "", detail: record.detail || "" } : null;
}

// `tide companion open --run` waits for the seat's prompt, then primes it to listen on the episode.
// The service has no terminal, so it says so as the :3335 app does (@miadi/tide openCompanion):
// TIDE_ALLOW_NON_INTERACTIVE_RUN=1 on this one call, after the person sent a take or pressed Start.
export function openSeat(episodeRoot, { tide = "tide", timeoutMs = 240_000, companion = DEFAULT_COMPANION } = {}) {
  return new Promise((resolve) => {
    // A conversation's folder opens its own seat, beside the episode's (tide 0.9.126).
    const which = parsePlace(episodeRoot.split("/").slice(-5).join("/")) ? "--conversation" : "--episode";
    // Mia is tide's default, so a tide that knows no other companion still opens her.
    const seat = companion.id === DEFAULT_COMPANION.id ? [] : ["--seat", companion.id];
    execFile(tide, ["companion", "open", which, episodeRoot, ...seat, "--run", "--format", "json"],
      { encoding: "utf8", timeout: timeoutMs, maxBuffer: 4 << 20, env: { ...process.env, TIDE_ALLOW_NON_INTERACTIVE_RUN: "1" } },
      (error, stdout, stderr) => {
        if (error) {
          const refused = refusalIn(stdout);
          if (refused) { resolve({ ok: false, refused: true, detail: refused }); return; }
          const said = `${stdout || ""}\n${stderr || ""}`.split("\n").map((line) => line.trim()).filter(Boolean);
          // tide's instructions to a person at a terminal, last lines first, said nothing to a person on a phone.
          if (said.some((line) => /ACTIVE_CONTROLLER/.test(line))) { resolve({ ok: false, refused: true, detail: "tide is in observer mode in this account. In a terminal there, run: tide mode controller" }); return; }
          resolve({ ok: false, detail: (said.slice(-2).join(" ") || String(error.message).split("\n")[0]).slice(0, 300) });
          return;
        }
        let plan = null;
        try { plan = JSON.parse(stdout); } catch { /* text answer: the session name is not read */ }
        resolve({ ok: true, session: String(plan?.session ?? plan?.name ?? "") });
      });
  });
}

// tide's own reason for opening no seat, in its plan (exit 4): an episode with no root ceremony, for one
// (jgwill/Miadi#1197, ironsilk 0.9.140). The page says it as it is.
function refusalIn(stdout) {
  try {
    const { refusal } = JSON.parse(stdout);
    return typeof refusal === "string" ? refusal.trim().slice(0, 300) : "";
  } catch {
    return "";
  }
}

// `by` is the login of who touched Start: a conversation answered from their own account starts there, and from any other
// one it waits. `listening` tells when the seat there hears.
export async function startCompanion({ root, folder, takes = [], panes, open = openSeat, hold = holdForSeat, now = () => new Date(), by = "", listening = () => false, openThere = openSeatInAccount }) {
  const episode = findEpisode(folderOf(root, folder));
  if (!episode) return { state: "failed", takes, detail: "no such episode" };
  const away = answeredBy(accountPlace(episode));
  const companion = companionOf(episode), record = starts.get(folder);
  if (away) {
    // What was heard went with the conversation, so the take is unheard there already and nothing is held here.
    if (ownAccount(by) !== away.account || !startsElsewhere(companion)) return { state: "held", takes, detail: `this conversation is answered from the ${away.account} account, and the take waits for the companion there` };
    if (listening()) return { state: "used", takes, detail: "" };
  } else hold(episode, takes);
  if (record?.state === "starting") {
    record.takes = [...new Set([...record.takes, ...takes])];
    return startState(folder);
  }
  // Kept before tide is asked: a second take that arrives meanwhile joins this start.
  const started = { state: "starting", takes, at: now().toISOString() };
  starts.set(folder, started);
  if (away) {
    const session = seatName(episode.number, episode.conversation?.id, companion);
    return begin(folder, started, () => openThere({ account: away.account, dir: episode.root, session, companion, listening }));
  }
  const listed = panes ?? await tidePanesApart();
  const seats = companionSeats(Array.isArray(listed) ? listed : [], root, new Set([placeKey(folder)])).get(folder) ?? [];
  // A seat the wake goes to is used. Helpers launched with the plugin in the episode folder, none of them the
  // companion, hear nothing: the companion is opened beside them.
  const target = seats.length ? wakeTarget(seats).seat ?? seats.find((seat) => companionOfSession(seat.session)) : null;
  if (target) {
    Object.assign(started, { state: "used", session: target.session });
    return startState(folder);
  }
  return begin(folder, started, () => open(episode.root, { companion }));
}

function begin(folder, started, open) {
  started.done = Promise.resolve(open()).then((result) => {
    Object.assign(started, result?.ok ? { state: "started", session: result.session || "" } : { state: "failed", detail: result?.detail || "tide companion open failed" });
    return startState(folder);
  });
  return startState(folder);
}

// For tests: the promise of a start still running.
export function startDone(folder) {
  return starts.get(folder)?.done ?? Promise.resolve(startState(folder));
}

export function forgetStarts() {
  starts.clear();
}
