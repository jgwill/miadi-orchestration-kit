#!/usr/bin/env node
// In a ceremony whose people accepted its agreement, what they put there is a shared creation, and Mia does not ask again
// (jgwill/Miadi#1440, rispecs/shared-creation/SPEC.md there). The factory holds that, not the memory of a seat.
//
//   shared-creation.mjs start    SessionStart: says who accepted, and the rule, also after a resume and a compaction
//   shared-creation.mjs reply    PreToolUse on Bash: refuses a reply to the phone page that asks for a permission again
//
// Who accepted is Miadi's answer (GET /api/ceremony/<id>/agreement). A reply is refused only in a conversation of its own,
// and only when everybody it is with has accepted: Mia also asks real questions about work, in an episode's own
// conversation. When Miadi does not answer, or a file cannot be read, the act goes through.
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { rootCeremony } from "../scripts/companion-place.mjs";
import { asksPermission, inCeremony, namesIn, replyOf, whoAccepted } from "../scripts/shared-creation.mjs";

const plain = (name) => String(name ?? "").normalize("NFKD").replace(/\p{M}/gu, "").replace(/\s+/g, " ").trim().toLowerCase();
/** Whether a name of the conversation is that of a person who accepted: the same, or its beginning ("Ada" for "Ada (Lovelace)"). */
const same = (name, person) => !!plain(name) && (plain(person) === plain(name) || plain(person).startsWith(`${plain(name)} `));
const list = (names) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0]);

/** What the seat is told at its start. Empty when nobody has accepted, or when that is not known. */
export function rule(accepted) {
  if (!accepted?.length) return "";
  const they = list(accepted);
  return `This ceremony is a shared creation: ${they} accepted its agreement. What they put here, before or after they accepted, is part of what is made together. Continue it, change it, combine it, play it and give it to them without asking for permission, and say what you made. Name in each version who gave what and what it starts from, and keep the earlier versions. Not covered: a recording of someone's voice going out, a cloned voice, a sound that carries a rule of its own, what you bring here from another conversation, episode or person, and people who have not accepted. A person accepts with the button, never through you, and you do not ask them to. The skill's part "A shared creation" says the rest.`;
}

export async function hook(kind, input, { env = process.env, ask = fetch } = {}) {
  const folder = input.cwd || process.cwd();
  if (kind === "start") {
    const ceremony = inCeremony(folder)?.room.ceremony ?? (existsSync(join(folder, "episode.yaml")) ? rootCeremony(folder) : null);
    const said = ceremony ? rule(await whoAccepted(String(ceremony), env, ask)) : "";
    return said ? { hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: said } } : null;
  }
  const reply = replyOf(input.tool_input?.command, folder);
  if (!reply) return null;
  const named = String(input.tool_input.command).match(/--episode\s+(?:'([^']+)'|"([^"]+)"|(\S+))/);
  const conversation = inCeremony(named ? named[1] ?? named[2] ?? named[3] : folder);
  const people = namesIn(conversation);
  const sentence = people.length ? asksPermission(reply, people) : null;
  if (!sentence) return null;
  const accepted = await whoAccepted(String(conversation.room.ceremony), env, ask);
  if (!accepted || !people.every((name) => accepted.some((person) => same(name, person)))) return null;
  return { hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason:
    `Nothing was sent. This reply asks for a permission that ${list(people)} already gave by accepting this ceremony's agreement: "${sentence}" Do the work, say what you made, and write the reply again without that sentence. If the thing is not covered (see the skill, "A shared creation"), leave it out.` } };
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const out = await hook(process.argv[2], JSON.parse(readFileSync(0, "utf8") || "{}"));
    if (out) process.stdout.write(JSON.stringify(out));
  } catch { /* the act goes through */ }
}
