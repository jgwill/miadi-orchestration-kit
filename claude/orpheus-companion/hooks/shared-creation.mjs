#!/usr/bin/env node
// A conversation held in a ceremony is a shared creation: what people put in it, the companion works with, and it does not
// ask again. Two hooks of the seat hold that, so that it does not depend on what an agent remembers.
//
//   shared-creation.mjs start    SessionStart: says the rule, also after a resume and a compaction
//   shared-creation.mjs reply    PreToolUse on Bash: refuses a reply to the phone page that asks for a permission
//
// At the start it also reads who accepted the ceremony's agreement (GET /api/ceremony/<id>/agreement on Miadi), for one use:
// what may leave the ceremony. No answer is "not known", and nobody is asked because of it.
//
// Both read conversation.json in the folder the seat runs in, and say nothing when it names no ceremony. A hook that
// cannot read what it needs lets the act through: this is about manners, and it never keeps a person without an answer.
import { readFileSync, realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { asksPermission, inCeremony, namesIn, replyOf, whoAccepted } from "../scripts/shared-creation.mjs";

// What both companions read of an agreement is one file, and the scripts folder here is Mia's. These names stay exported from this one.
export { asksPermission, replyOf, inCeremony, whoAccepted };

/** What the seat is told of it: only what may leave the ceremony depends on it. */
export function outside(accepted) {
  if (!accepted) return "Who accepted the ceremony's agreement is not known here: keep the pieces inside, and ask nobody about it.";
  const who = accepted.length ? `Accepted the ceremony's agreement: ${accepted.join(", ")}.` : "Nobody has accepted the ceremony's agreement yet.";
  return `${who} A piece goes outside the ceremony only when everyone who gave something to it has accepted. Do not ask anybody to accept: the button does.`;
}

export function rule(conversation) {
  const people = namesIn(conversation).join(" and ");
  return `This conversation is held in a ceremony, so what ${people || "the people here"} put in it is a shared creation. Work with it, continue it, combine it and give it to them without asking for permission, and say what you made. Name in each version who gave what and what it starts from, and keep the earlier versions. Not covered: a recording of someone's voice going out, a cloned voice, a sound that carries a rule of its own, what you bring here from another conversation, episode or person, and people outside the ceremony. Leave those out without asking. The skill's part "A shared creation" says the rest.`;
}

export async function hook(kind, input, { env = process.env, ask = fetch } = {}) {
  const folder = input.cwd || process.cwd();
  if (kind === "start") {
    const conversation = inCeremony(folder);
    if (!conversation) return null;
    const accepted = await whoAccepted(String(conversation.room.ceremony), env, ask);
    return { hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: `${rule(conversation)} ${outside(accepted)}` } };
  }
  const reply = replyOf(input.tool_input?.command, folder);
  if (!reply) return null;
  const named = String(input.tool_input.command).match(/--episode\s+(?:'([^']+)'|"([^"]+)"|(\S+))/);
  const conversation = inCeremony(named ? named[1] ?? named[2] ?? named[3] : folder);
  if (!conversation) return null;
  const sentence = asksPermission(reply, namesIn(conversation));
  return sentence && { hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason:
    `Nothing was sent. This reply asks for a permission that the people of this conversation already gave: "${sentence}" What they put here is a shared creation. Do the work, say what you made, and write the reply again without that sentence. If the thing is not covered (see the skill, "A shared creation"), leave it out.` } };
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const out = await hook(process.argv[2], JSON.parse(readFileSync(0, "utf8") || "{}"));
    if (out) process.stdout.write(JSON.stringify(out));
  } catch { /* the act goes through */ }
}
