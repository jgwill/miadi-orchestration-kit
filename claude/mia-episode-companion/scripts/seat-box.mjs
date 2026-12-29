// The text a person leaves in a companion seat's input box, sent with Enter (Guillaume, Episode 587, takes
// 261223064151 and 261223064948: "When I type something in your terminal, you don't just look. You press enter").
//
// Read from the screen, a long text shows its last rows only ("↑ 5 more" in the rule over the box), and it stays in the
// box. Sent, it reaches the seat whole, as the person's own prompt, in the middle of a turn too. Two callers press Enter:
// the capture service's pass (companion-wake.mjs, every 30 s, listener or not) once the text has been still for a minute,
// and the listener (mia-listen.mjs await) when a take arrives, since the person has then put the keyboard down.
//
// An address alone (a session, a path, a page) is most often the start of a message, or goes with a recording: the
// service's pass gives it ten minutes. On 2026-12-29 it was sent after one, while its author was still saying what it was
// for (Episode 587, take 261229110644).
//
// What is never sent: dim text, which is a suggestion of Claude Code's and nobody's words; a line that begins with "/"
// or "!", which would run a command; a text while the account's usage limit holds, which the limit would refuse; and
// anything while no input box is on the screen (a dialog, a menu). MIADI_SEAT_BOX=0 turns it off.
import { execFileSync } from "node:child_process";
import { limitHolds } from "./compact-gate.mjs";

export const STILL_MS = 60_000; // nobody has written for this long: the text is left, not being typed
export const ADDRESS_STILL_MS = 10 * 60_000; // an address alone: the words that go with it are still to come
export const TAKE_STILL_MS = 5_000; // a take has arrived: its author is on the phone, not at the keyboard
const PRESSES_MAX = 3; // a text Enter does not send is named, never pressed for ever
const READ_BACK_MS = 1_500;

const RULE = /[─━]{10,}/;
const SGR = /\x1b\[([0-9;:]*)m/g;
const MORE = /[↑↓] \d+ more/;
const plainOf = (line) => line.replace(SGR, "");
const sleepFor = (ms) => new Promise((done) => setTimeout(done, ms));

export const boxOff = (env = process.env) => /^(0|off|false|no)$/i.test(String(env.MIADI_SEAT_BOX ?? "").trim());

// A line without its colours and without its dim text. The arguments of a colour are skipped: the 2 of "38;5;2" or of
// "38;2;r;g;b" is no dim.
export function undimmed(line) {
  let out = "";
  let dim = false;
  let at = 0;
  for (const match of line.matchAll(SGR)) {
    if (!dim) out += line.slice(at, match.index);
    const codes = match[1].split(/[;:]/);
    for (let i = 0; i < codes.length; i += 1) {
      const code = codes[i];
      if (["38", "48", "58"].includes(code)) i += codes[i + 1] === "5" ? 2 : codes[i + 1] === "2" ? 4 : 0;
      else if (code === "2") dim = true;
      else if (code === "" || code === "0" || code === "22") dim = false;
    }
    at = match.index + match[0].length;
  }
  return dim ? out : out + line.slice(at);
}

// What Claude Code's input box shows, from `capture-pane -e -J`: null when the screen shows no whole box, else { text,
// partial }. `partial`: rows are out of sight, so the text is only the part that shows.
export function seatBox(screen) {
  const lines = String(screen ?? "").split("\n");
  const plain = lines.map(plainOf);
  const rules = plain.flatMap((line, i) => (RULE.test(line) ? [i] : []));
  if (rules.length < 2 || rules.at(-1) - rules.at(-2) < 2) return null;
  const rows = lines.slice(rules.at(-2) + 1, rules.at(-1)).map(undimmed);
  const partial = MORE.test(plain[rules.at(-2)]) || MORE.test(plain[rules.at(-1)]);
  const first = rows[0].replace(/^ +/, "");
  const begins = /^❯(\u00a0|\s*$)/.test(first);
  if (!begins && !(partial && rows[0].startsWith("  "))) return null;
  // Claude Code indents each row after the first. A row that is not was printed by something else.
  if (rows.slice(1).some((row) => row.trim() && !row.startsWith("  "))) return null;
  const text = [begins ? first.slice(2) : rows[0].slice(2), ...rows.slice(1).map((row) => row.slice(2))]
    .map((row) => row.replaceAll("\u00a0", " ").trimEnd()).join("\n").trim();
  return { text, partial };
}

// Only addresses, no words: each row is one run of characters, and one of them holds a ":" or a "/" inside. Claude Code
// breaks a long address over several rows.
export const isAddressAlone = (text) => /^\S+(\n\S+)*$/.test(text) && /[\w)][:/]+[\w~.(]/.test(text.replaceAll("\n", ""));

const isCommand = (box) => !box.partial && /^[/!]/.test(box.text);

function runTmux(args) {
  return execFileSync("tmux", args, { encoding: "utf8", timeout: 5_000, stdio: ["ignore", "pipe", "ignore"] });
}

// One look at a pane: { box, screen, lastKey }, or null when it is not a claude showing its input box. `lastKey`: when a
// client of its tmux session last had a key pressed, 0 when none is attached.
function lookAt(pane, tmux) {
  try {
    const [command, session] = tmux(["display-message", "-p", "-t", pane, "#{pane_current_command}\t#{session_id}"]).trimEnd().split("\t");
    if (command !== "claude") return null;
    const screen = tmux(["capture-pane", "-p", "-e", "-J", "-t", pane]);
    const box = seatBox(screen);
    if (!box) return null;
    let lastKey = 0;
    try {
      lastKey = Math.max(0, ...tmux(["list-clients", "-t", session, "-F", "#{client_activity}"]).split("\n").map((at) => Number(at) * 1000 || 0));
    } catch { /* no client: nobody is typing */ }
    return { box, screen: plainOf(screen), lastKey };
  } catch {
    return null;
  }
}

// Look at a seat's box and send what was left in it. `memory` keeps what the box showed at the last look, so a caller
// that looks once sends nothing. Returns null when the box is empty or out of sight, else { state, text, partial, why? }:
//   typing   its text changed since the last look, or not enough time has passed
//   held     it is not sent, and why
//   sent     Enter was pressed and the box no longer holds it
//   stuck    Enter was pressed and the text is still there
export async function sendLeftText({ pane, memory, stillMs = STILL_MS, commands = false, now = Date.now, tmux = runTmux, sleep = sleepFor, env = process.env } = {}) {
  if (!pane || boxOff(env)) return null;
  const look = lookAt(pane, tmux);
  if (!look || !look.box.text) {
    memory.delete(pane);
    return null;
  }
  const { box, screen, lastKey } = look;
  const said = { text: box.text, partial: box.partial };
  const seen = memory.get(pane);
  if (seen?.text !== box.text) {
    memory.set(pane, { text: box.text, since: now(), presses: 0 });
    return { state: "typing", ...said };
  }
  if (isCommand(box) && !commands) return { state: "held", why: "it is a command", ...said };
  if (limitHolds(screen, now())) return { state: "held", why: "the usage limit holds", ...said };
  const wait = stillMs >= STILL_MS && !box.partial && isAddressAlone(box.text) ? Math.max(stillMs, ADDRESS_STILL_MS) : stillMs;
  if (now() - Math.max(seen.since, lastKey) < wait) return { state: "typing", ...said };
  if (seen.presses >= PRESSES_MAX) return { state: "stuck", why: `Enter was pressed ${PRESSES_MAX} times and the text is still there`, ...said };
  try {
    tmux(["send-keys", "-t", pane, "Enter"]);
  } catch {
    return { state: "stuck", why: "tmux did not press Enter", ...said };
  }
  await sleep(READ_BACK_MS);
  if (lookAt(pane, tmux)?.box.text === box.text) {
    memory.set(pane, { ...seen, since: now(), presses: seen.presses + 1 });
    return { state: "stuck", why: "Enter was pressed and the text is still there", ...said };
  }
  memory.delete(pane);
  return { state: "sent", ...said };
}

// The same in one call: two looks, `stillMs` apart. For a seat about to hear a take, and for its `send` command.
export async function sendNow({ pane, stillMs = TAKE_STILL_MS, sleep = sleepFor, now = Date.now, ...options } = {}) {
  const memory = new Map();
  const first = await sendLeftText({ pane, memory, stillMs, sleep, now, ...options });
  if (first?.state !== "typing") return first;
  await sleep(stillMs + 1_000); // tmux counts the last key in whole seconds
  return sendLeftText({ pane, memory, stillMs, sleep, now, ...options });
}
