// Whether a file on a card goes to a guest of the conversation (jgwill/Miadi#1440, and the first phase of
// `rispecs/sharing-rules/SPEC.md`, jgwill/Miadi#1428). Facts only, read in this order:
//
//   1. what its person said about this very file, for this guest
//   2. the agreement of the ceremony: both accepted, and the file was put or made in that ceremony
//   3. what its person said about a set the file belongs to: a piece, a conversation. The stricter answer holds
//   4. nothing covers it: it does not go, and its person is asked, on their own page
//
// A guest is told nothing of a file that does not go: the reply comes without its card. What a person says here is one
// line of `sharing-rules.jsonl`, and what happened with a file one line of `sharing-trace.jsonl`, both beside Miadi's
// identity records on this host, never in an episode's folder. The words of a file are in neither.
import { createHash, randomUUID } from "node:crypto";
import { appendFileSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";

export const RULES_FILE = "sharing-rules.jsonl", TRACE_FILE = "sharing-trace.jsonl";

const same = (a, b) => Boolean(a) && String(a).trim().toLowerCase() === String(b ?? "").trim().toLowerCase();
/** Two names of one person: { person, login }. The login their phone shows may differ from the one a line was written for. */
export const sameWho = (a, b) => same(a?.person, b?.person) || same(a?.login, b?.login);

/** No fact says whether a sound holds somebody's voice, so nothing said about a set reaches one unless it names sounds. */
export const isSound = (file) => /\.(?:mp3|m4a|wav)$/i.test(file);
const isTake = (file) => /(?:^|\/)captures\/\d{12}\//.test(file);

/** The folder of the piece a file belongs to (`…/made/<piece>`), or "" for a file that is part of none. */
export function pieceOf(file) {
  const folder = dirname(file);
  return /(?:^|\/)made\/[^/]+$/.test(folder) ? folder : "";
}

/** The address of one card of a reply. It does not count the cards, so it says nothing of the others. */
export const cardKey = (reply, index) => createHash("sha256").update(`${reply.id}\0${index}\0${reply.related[index].file}`).digest("hex").slice(0, 12);

const covers = ({ about, sounds }, { place, address }) =>
  (about.conversation ? about.conversation === place : Boolean(about.piece) && address.startsWith(`${about.piece}/`)) && (sounds === true || !isSound(address));

const STRICT = { share: 0, ask: 1, keep: 2 };
const strictest = (rules) => rules.reduce((a, b) => (STRICT[b.answer] > STRICT[a.answer] ? b : a));

/** Whether somebody was in the agreement when a thing was given: they hold it, or stopped only after. */
const inIt = (standing, at) => Boolean(standing && (standing.holds || (standing.accepted && standing.stopped_at && Date.parse(at) <= Date.parse(standing.stopped_at))));

/** The agreement covers what was put or made in its ceremony. What was brought from elsewhere, and a take's own recording, it does not. */
function agreed({ ceremony, file, own, at, maker }, to, agreement) {
  if (!agreement || !ceremony || agreement.ceremony !== ceremony) return false;
  if (!(file.startsWith(`ceremonies/${ceremony}/`) || (own && isTake(file) && !file.startsWith("ceremonies/")))) return false;
  if (isSound(file) && isTake(file)) return false;
  const standing = (who) => agreement.people.find((one) => who?.person && one.person === who.person);
  return inIt(standing(maker), at) && inIt(standing(to), at);
}

/**
 * The answer for one file and one guest: { answer: "share" | "ask" | "keep", by, rule? }.
 * `thing`: { place, ceremony, own (the episode's own conversation), file, address, at, maker: { person, login } }
 */
export function fileAnswer(thing, to, { agreement = null, rules = [] } = {}) {
  if (sameWho(thing.maker, to)) return { answer: "share", by: "theirs" };
  const theirs = rules.filter((rule) => rule.act === "read" && sameWho(rule.to, to));
  const said = theirs.filter((rule) => rule.about.file === thing.address);
  if (said.length) { const rule = strictest(said); return { answer: rule.answer, by: "file", rule: rule.id }; }
  if (agreed(thing, to, agreement)) return { answer: "share", by: "agreement" };
  const sets = theirs.filter((rule) => covers(rule, thing));
  if (sets.length) { const rule = strictest(sets); return { answer: rule.answer, by: rule.about.piece ? "piece" : "conversation", rule: rule.id }; }
  return { answer: "ask", by: "nothing" };
}

const oneThing = (a, b) => a.act === b.act && sameWho(a.to, b.to) && ["file", "piece", "conversation"].every((kind) => (a.about[kind] ?? "") === (b.about[kind] ?? ""));

/**
 * What the persons of this host said, and the trace. A line about the same thing, person and act replaces the one before.
 * Without a folder nothing is read and nothing is kept.
 */
export function sharingRecords({ dir, now = () => new Date() }) {
  let read = { stamp: "", rules: [] }, traced = null, came = new Set();
  const linesOf = (name) => {
    let text = "";
    if (!dir) return [];
    try { text = readFileSync(join(dir, name), "utf8"); } catch { return []; }
    return text.split("\n").flatMap((line) => { try { return line ? [JSON.parse(line)] : []; } catch { return []; } });
  };
  function rules() {
    let stamp = "";
    if (!dir) return [];
    try { const { mtimeMs, size } = statSync(join(dir, RULES_FILE)); stamp = `${mtimeMs}.${size}`; } catch { return []; }
    if (stamp !== read.stamp) {
      let rules = [];
      for (const rule of linesOf(RULES_FILE)) if (rule.about && rule.to && rule.answer in STRICT) rules = [...rules.filter((one) => !oneThing(one, rule)), rule];
      read = { stamp, rules };
    }
    return read.rules;
  }
  function say(rule) {
    if (!dir) throw new Error("This host has no place for what a person says about a file.");
    const line = { schema: "miadi.sharing-rule.v1", id: randomUUID(), at: now().toISOString(), act: "read", ...rule };
    appendFileSync(join(dir, RULES_FILE), `${JSON.stringify(line)}\n`, { mode: 0o600 });
    return line;
  }
  // The page asks every few seconds, and a sound is read in pieces: the same thing, for the same person, with the same
  // answer, is written the first time.
  const key = ({ event, what, to, answer, rule }) => JSON.stringify([event, what, to.person || to.login, answer, rule ?? ""]);
  function trace(line) {
    remember();
    if (!dir || traced.has(key(line))) return;
    try { appendFileSync(join(dir, TRACE_FILE), `${JSON.stringify({ schema: "miadi.sharing-trace.v1", at: now().toISOString(), act: "read", ...line })}\n`, { mode: 0o600 }); } catch { return; }
    traced.add(key(line));
    if (line.to.person && line.event !== "answered") came.add(line.to.person);
  }
  function remember() {
    if (traced) return;
    const lines = linesOf(TRACE_FILE).filter((one) => one.to);
    traced = new Set(lines.map(key));
    came = new Set(lines.filter((one) => one.to.person && one.event !== "answered").map((one) => one.to.person));
  }
  /** Whether this person has ever come to a card here. A seat alone does not say that they read this page. */
  const met = ({ person }) => { remember(); return came.has(person); };
  return { rules, say, trace, met };
}
