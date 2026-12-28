// A film or a piece of music that did not play in its card: one line for each, so that the reason can be read on this host
// afterwards. On December 28, 2026 a film did not play on a phone, nothing said why, and nothing here could tell
// (Episode 587).
//
// The page says four things, and every one of them has a closed list or a shape of its own: nothing a person wrote can be in
// it. A line holds the time, the address of the piece, the stage that failed, the browser's code and the browser's family.
// It holds nobody's name and no login, and it does not say which conversation.
//
//   ask    Miadi was asked which file the piece is       "http 401" (not signed in there), "http 503", "no answer",
//                                                        "not given" (this account may not open it, or it is not stored)
//   file   the browser took the file, and gave it up     "error 1" to "error 4", as HTMLMediaElement.error numbers them
//   wait   it was pressed, and stood still for 30 s      "ready 1 network 2 seeking", as the browser said it at that moment
//   touch  the browser wanted another touch to play it   "refused"
import { appendFileSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";

const CODES = {
  ask: /^(?:http [1-5]\d\d|no answer|not given)$/,
  file: /^error [1-4]$/,
  wait: /^ready [0-4] network [0-3](?: seeking)?$/,
  touch: /^refused$/,
};
const NAMED = ["episode", "address", "stage", "code", "ago"];
const LONGEST_ADDRESS = 300;
const A_DAY = 24 * 60 * 60;
// About two thousand lines. The older half leaves when it is full.
const MOST_BYTES = 512 * 1024;

/** What the page sent, when each field is one this file names: { address, stage, code, ago }, or null. */
export function failureOf(said) {
  if (!said || typeof said !== "object" || Array.isArray(said) || Object.keys(said).some((name) => !NAMED.includes(name))) return null;
  const { address, stage, code, ago = 0 } = said;
  if (typeof address !== "string" || !address || address.length > LONGEST_ADDRESS) return null;
  if (typeof stage !== "string" || !Object.hasOwn(CODES, stage) || typeof code !== "string" || !CODES[stage].test(code)) return null;
  return Number.isInteger(ago) && ago >= 0 && ago <= A_DAY ? { address, stage, code, ago } : null;
}

/** The browser's family, its version and the kind of device, "Safari 26.1, iPhone". Of the header itself nothing is kept. */
export function browserOf(agent) {
  const text = String(agent ?? "").slice(0, 400);
  const [, family = "", version = ""] = /\b(Edg|EdgiOS|FxiOS|Firefox)\/(\d{1,3}(?:\.\d{1,3})?)/.exec(text) ?? /\b(CriOS|Chrome)\/(\d{1,3}(?:\.\d{1,3})?)/.exec(text) ?? /\b(Version)\/(\d{1,3}(?:\.\d{1,3})?)[^()]* Safari\//.exec(text) ?? [];
  const name = { Edg: "Edge", EdgiOS: "Edge", CriOS: "Chrome", Chrome: "Chrome", FxiOS: "Firefox", Firefox: "Firefox", Version: "Safari" }[family];
  const device = ["iPhone", "iPad", "Android", "Macintosh", "Windows", "Linux"].find((one) => new RegExp(`\\b${one}\\b`).test(text)); // Android says Linux too
  return [name ? `${name} ${version}` : "another browser", device].filter(Boolean).join(", ");
}

/** The lines of this host. Without a file nothing is kept. */
export function pieceFailures({ file = "", now = () => new Date(), mostBytes = MOST_BYTES } = {}) {
  function keep({ address, stage, code, ago }, agent) {
    if (!file) return;
    appendFileSync(file, `${JSON.stringify({ at: new Date(now().getTime() - ago * 1000).toISOString(), address, stage, code, browser: browserOf(agent) })}\n`, { mode: 0o600 });
    if (statSync(file).size <= mostBytes) return;
    const lines = readFileSync(file, "utf8").trimEnd().split("\n");
    writeFileSync(`${file}.new`, `${lines.slice(Math.ceil(lines.length / 2)).join("\n")}\n`, { mode: 0o600 });
    renameSync(`${file}.new`, file);
  }
  return { keep };
}
