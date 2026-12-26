#!/usr/bin/env node
// A conversation held in a ceremony is a shared creation: what people put in it, the companion works with, and it does not
// ask again. Two hooks of the seat hold that, so that it does not depend on what an agent remembers.
//
//   shared-creation.mjs start    SessionStart: says the rule, also after a resume and a compaction
//   shared-creation.mjs reply    PreToolUse on Bash: refuses a reply to the phone page that asks for a permission
//
// Both read conversation.json in the folder the seat runs in, and say nothing when it names no ceremony. A hook that
// cannot read what it needs lets the act through: this is about manners, and it never keeps a person without an answer.
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import { fileURLToPath } from "node:url";

const literal = (name) => String(name).toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Sentences in which a companion asks a person, or one of `names`, to allow what they already gave. Each needs the asking, not the topic alone. */
const asks = (names) => {
  const who = ["you", "you both", "you two", "both of you", ...names.map(literal)].join("|");
  const whose = ["your", "their", "his", "her", ...names.map((name) => `${literal(name)}['’]s`)].join("|");
  return [
    /\b(?:may|can|could|shall|should) (?:i|we) (?:please )?(?:use|share|give|send|continue|change|combine|add|play|render|keep|put|show|include|work with)\b[^.?!]*\?/i,
    new RegExp(`\\b(?:do|does|would|will|are|is) (?:${who}) (?:agree|consent|allow|permit|authori[sz]e|okay|ok|fine|comfortable)\\b[^.!]*\\?`, "i"),
    /\bis it (?:ok|okay|alright|all right|fine)\b[^.!]*\?/i,
    new RegExp(`\\b(?:with|without|need|needs|want|wait(?:ing)? for|before) (?:${whose}) (?:yes|permission|consent|approval|agreement|go-ahead)\\b`, "i"),
    /\b(?:give|tell|send) me (?:your|a) (?:yes|permission|consent|approval|go-ahead)\b/i,
    /\b(?:puis-je|est-ce que je peux|es-tu d'accord|êtes-vous d'accord|avec ta permission|avec votre permission)(?![a-zà-ÿ])/i,
  ];
};

/** The sentence that asks, or null. */
export function asksPermission(text, names = []) {
  const found = asks(names.filter(Boolean));
  const sentences = String(text ?? "").replace(/\s+/g, " ").match(/[^.?!]+[.?!]*/g) ?? [];
  return sentences.map((one) => one.trim()).find((one) => found.some((ask) => ask.test(one))) ?? null;
}

/** What a shell command sends to the phone page: its heredoc, or the file it reads. Null when it sends no reply. */
export function replyOf(command, cwd = process.cwd()) {
  const said = String(command ?? "");
  const at = said.search(/mia-listen\.mjs['"]?\s+reply\b/);
  if (at < 0) return null;
  const rest = said.slice(at);
  const heredoc = rest.match(/<<-?\s*(['"]?)(\w+)\1[^\n]*\n([\s\S]*?)\n\s*\2\b/);
  if (heredoc) return heredoc[3];
  const from = rest.match(/(?:^|\s)<\s*(?:'([^']+)'|"([^"]+)"|([^\s<>|&;]+))/);
  const path = from && (from[1] ?? from[2] ?? from[3]);
  if (!path) return "";
  const file = isAbsolute(path) ? path : join(cwd, path);
  return existsSync(file) ? readFileSync(file, "utf8") : "";
}

/** The conversation of a folder when it is held in a ceremony, or null. */
export function inCeremony(folder) {
  try {
    const told = JSON.parse(readFileSync(join(folder, "conversation.json"), "utf8"));
    return told.schema === "miadi.companion-conversation.v1" && told.room?.ceremony ? told : null;
  } catch { return null; }
}

const namesIn = (conversation) => (conversation.people ?? []).map((one) => String(one?.name ?? "").trim()).filter(Boolean);

export function rule(conversation) {
  const people = namesIn(conversation).join(" and ");
  return `This conversation is held in a ceremony, so what ${people || "the people here"} put in it is a shared creation. Work with it, continue it, combine it and give it to them without asking for permission, and say what you made. Name in each version who gave what and what it starts from, and keep the earlier versions. Not covered: a recording of someone's voice going out, a cloned voice, a sound that carries a rule of its own, and people outside the ceremony. Leave those out without asking. The skill's part "A shared creation" says the rest.`;
}

export function hook(kind, input) {
  const folder = input.cwd || process.cwd();
  if (kind === "start") {
    const conversation = inCeremony(folder);
    return conversation && { hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: rule(conversation) } };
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
    const out = hook(process.argv[2], JSON.parse(readFileSync(0, "utf8") || "{}"));
    if (out) process.stdout.write(JSON.stringify(out));
  } catch { /* the act goes through */ }
}
