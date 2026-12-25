import { readFileSync } from "node:fs";

// The companions a person can talk with. Everything that differs between two companions is one entry here; the
// listener, the wake, the exchange and the phone page are the same for all of them
// (rispecs/orpheus-episode-companion/05-where-the-companion-runs.spec.md, W3).
//
// A conversation names its companion in conversation.json and in its folder's name. An episode's own
// conversation is Mia's. A companion's seat is a tmux session named `…-<id>-companion` (tide, SEATS).
//
//   plugin      the plugin its seat is launched with, under claude/
//   skill       the skill that says who it is and how a turn goes
//   voice       its persona in the Miadi voice layer (@miadi/voice)
//   hearsSound  true when it measures what was sung or played. Mia reads the words only
//   music       true when it is the one to propose first for a musical composition
//   person      the host value that says its own node on the wheel, MIADI_<COMPANION>_PERSON. Mia signs with her own
//               account and has none here. Another companion's seat runs in the account of its host, so what it
//               signs names the companion by this node. A person says whom an agent comes from before the node
//               exists (/me/agents in Miadi). Until then its seat writes no participation, and never one in the
//               name of another agent.
export const COMPANIONS = Object.freeze({
  mia: Object.freeze({ id: "mia", name: "Mia", plugin: "mia-episode-companion", skill: "mia-episode-companion", voice: "mia" }),
  orpheus: Object.freeze({ id: "orpheus", name: "Orpheus", plugin: "orpheus-companion", skill: "orpheus-companion", voice: "orpheus", hearsSound: true, music: true, person: "MIADI_ORPHEUS_PERSON" }),
});

export const DEFAULT_COMPANION = COMPANIONS.mia;

/** The companions to choose from for a new conversation, the one proposed first at the head. */
export const companionsFor = ({ composition = false } = {}) => Object.values(COMPANIONS).sort((a, b) => (composition ? Number(!!b.music) - Number(!!a.music) : 0));

/** The companion with this id, or null. */
export const companionById = (id) => (Object.hasOwn(COMPANIONS, String(id)) ? COMPANIONS[id] : null);

/** Who answers in this place (an episode as findEpisode gives it): its conversation's companion, else Mia. */
export const companionOf = (episode) => companionById(episode?.conversation?.companion) ?? DEFAULT_COMPANION;

const SESSION = new RegExp(`-(${Object.keys(COMPANIONS).join("|")})-companion$`);

/** The companion a tmux session is named for, or null. */
export const companionOfSession = (session) => companionById(SESSION.exec(String(session ?? ""))?.[1]);

/** The companion whose plugin a command line launches, or null. */
export const companionOfCommand = (command) => Object.values(COMPANIONS).find((one) => String(command ?? "").includes(one.plugin)) ?? null;

/** A value of this host: the environment's, else the one in miadi.env, which a seat opened before it was set reads too. "" when neither has it. */
export function hostValue(name, env = process.env) {
  const given = String(env[name] ?? "").trim();
  if (given) return given;
  try {
    const lines = readFileSync(`${env.MIADI_ETC || "/etc/miadi"}/miadi.env`, "utf8").split("\n");
    return lines.findLast((line) => line.startsWith(`${name}=`))?.slice(name.length + 1).trim().replace(/^(["'])(.*)\1$/, "$2") ?? "";
  } catch {
    return "";
  }
}

/** A companion's own node on the wheel: null for one that signs with its own account, "" while this host names none. */
export const nodeOf = (companion, env = process.env) => (companion?.person ? hostValue(companion.person, env) : null);
