// What both companions read of a ceremony's agreement (jgwill/Miadi#1440): the sentence that asks a permission again, the
// reply a command sends to the phone page, the conversation of a folder, and who has accepted. The hooks that use them are
// each companion's own: ../hooks/shared-creation.mjs for Mia, orpheus-companion/hooks/shared-creation.mjs for Orpheus,
// where these were first written.
import { existsSync, readFileSync } from "node:fs";
import { isAbsolute, join } from "node:path";

const literal = (name) => String(name).toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** A question a yes does not answer is about the work, and it goes through: it asks which, what or how, or it offers two ways. */
const WORK = [
  /\b(?:which|what|how|where|when)\b[^,;:]*\b(?:can|could|shall|should) (?:i|we)\b[^.!]*\?/i,
  /(?<![a-zà-ÿ])(?:quel(?:le)?s?|comment|où|quand)\b[^,;:]*\b(?:puis-je|est-ce que je peux)\b[^.!]*\?/i,
  /\b(?:should|shall) (?:i|we)\b[^.!]*\bor (?!not\b)[^.!]*\?/i,
  /, (?:or|ou) (?!not\b|non\b|pas\b)[^.!]*\?/i,
];
const asksAboutTheWork = (sentence) => WORK.some((one) => one.test(sentence));
/** A change of the music that is proposed, "Should I change the last chord?", is about the work too, unless it names what a person gave. "May I" stays a permission. */
const PROPOSAL = [
  /\b(?:can|could|shall|should) (?:i|we) (?:add|change|play|keep)\b(?! (?:it|them|this|that|these)(?: please)?\s*[?,])[^.!]*\?/i,
  /\b(?:puis-je|est-ce que je peux) (?:ajouter|changer|jouer|garder|monter|baisser|ralentir)\b[^.!]*\?/i,
];
const proposes = (sentence, names) => {
  const given = ["your", "yours", "their", "theirs", "his", "her", "hers", "you(?: both| two)? (?:sang|gave|sent|put|played|wrote|made|recorded)", "ta", "ton", "tes", "votre", "vos", "leurs?", "tu (?:m'|nous )?as", "vous (?:m'|nous )?avez", ...names.map(literal)].join("|");
  return PROPOSAL.some((one) => one.test(sentence)) && !new RegExp(`(?<![a-zà-ÿ])(?:${given})(?![a-zà-ÿ])`, "i").test(sentence);
};
/** Sentences in which a companion asks a person, or one of `names`, to allow what they already gave. Each needs the asking, not the topic alone. */
const asks = (names) => {
  const who = ["you", "you both", "you two", "both of you", ...names.map(literal)].join("|");
  const whose = ["your", "their", "his", "her", ...names.map((name) => `${literal(name)}['’]s`)].join("|");
  const questions = [
    /\b(?:may|can|could|shall|should) (?:i|we) (?:please )?(?:use|share|give|send|continue|change|combine|add|play|render|keep|put|show|include|work with)\b[^.?!]*\?/i,
    new RegExp(`\\b(?:do|does|would|will|are|is) (?:${who}) (?:agree|consent|allow|permit|authori[sz]e|okay|ok|fine|comfortable)\\b[^.!]*\\?`, "i"),
    /\bis it (?:ok|okay|alright|all right|fine)\b[^.!]*\?/i,
    /\b(?:puis-je|est-ce que je peux|es-tu d'accord|êtes-vous d'accord)(?![a-zà-ÿ])/i,
  ];
  const statements = [
    new RegExp(`\\b(?:with|without|need|needs|want|wait(?:ing)? for|before) (?:${whose}) (?:yes|permission|consent|approval|agreement|go-ahead)\\b`, "i"),
    /\b(?:give|tell|send) me (?:your|a) (?:yes|permission|consent|approval|go-ahead)\b/i,
    /\b(?:avec ta permission|avec votre permission)(?![a-zà-ÿ])/i,
  ];
  return (sentence) => statements.some((one) => one.test(sentence)) || (!asksAboutTheWork(sentence) && !proposes(sentence, names) && questions.some((one) => one.test(sentence)));
};

/** The sentence that asks, or null. */
export function asksPermission(text, names = []) {
  const found = asks(names.filter(Boolean));
  const sentences = String(text ?? "").replace(/\s+/g, " ").match(/[^.?!]+[.?!]*/g) ?? [];
  return sentences.map((one) => one.trim()).find((one) => found(one.replace(/’/g, "'"))) ?? null;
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

/** The names of the people a conversation is with. */
export const namesIn = (conversation) => (conversation?.people ?? []).map((one) => String(one?.name ?? "").trim()).filter(Boolean);

/** The names of those whose acceptance holds now, or null when it is not known. */
export async function whoAccepted(ceremony, env = process.env, ask = fetch) {
  const token = String(env.MIADI_SEAT_TOKEN || env.MIADI_ACCOUNT_TOKEN || "").trim();
  if (!token) return null;
  const base = String(env.MIADI_API_URL || "http://127.0.0.1:3335").trim().replace(/\/+$/, "");
  try {
    const answer = await ask(`${base}/api/ceremony/${encodeURIComponent(ceremony)}/agreement`, { headers: { Authorization: `Bearer ${token}` }, redirect: "error", signal: AbortSignal.timeout(4000) });
    if (!answer.ok) return null;
    const told = await answer.json();
    if (told?.ceremony !== ceremony || !Array.isArray(told.people)) return null;
    return told.people.filter((one) => one?.holds === true).map((one) => String(one.name ?? "").replace(/\s+/g, " ").trim().slice(0, 60)).filter(Boolean);
  } catch { return null; }
}
