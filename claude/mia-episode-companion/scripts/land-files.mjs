// What a conversation writes in the chronicle, the factory commits, without waiting for the companion's turn
// (jgwill/Miadi#1229). The files are named one by one and handed to `inquiry-weave land-files`, which holds the one
// landing mechanism: one landing at a time in the shared checkout, a rejected push merged and pushed again, a failure
// kept as owed for the next landing, and never a recording. Nothing here runs git.
//
//   landFiles(files, { door, subject, by, root })   in the background; says whether it was handed over
//   canLand()                                       whether this host's inquiry-weave knows how
//   takeRecords(root, take)                         the textual records and pictures of a take, by name
//
// MIADI_LAND_FILES names another command, or `off`: then nothing is handed over and the wake prints its commit line.

import { execFileSync, spawn } from "node:child_process";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { takeMessage } from "./take-message.mjs";

const command = (env) => String(env.MIADI_LAND_FILES || "inquiry-weave").trim();

const known = new Map(); // command → whether it lands, asked once a process

export function canLand(env = process.env) {
  const cmd = command(env);
  if (cmd === "off") return false;
  if (!known.has(cmd)) {
    try {
      known.set(cmd, execFileSync(cmd, ["--help"], { encoding: "utf8", timeout: 15_000, stdio: ["ignore", "pipe", "ignore"], env }).includes("land-files"));
    } catch {
      return false; // absent, or too slow to answer now: asked again the next time
    }
  }
  return known.get(cmd);
}

const RECORDS = new Set(["capture.json", "message.json", "transcription.json", "purpose.json", "canvas.json", "recovery.json"]);

/**
 * What a take's folder holds that git keeps, from the episode's root: its textual records, the pictures its message
 * names, and the words of its sound files. Never the recording nor a sound file, and never why a transcription failed,
 * which goes away once it succeeds.
 */
export function takeRecords(root, take) {
  let names = [];
  try { names = readdirSync(join(root, "captures", take)); } catch { return []; }
  const message = takeMessage(root, take);
  return [
    ...names.filter((name) => RECORDS.has(name) || /^transcription_.*\.txt$/.test(name) || name === `${take}.beat.json`).sort().map((name) => `captures/${take}/${name}`),
    ...(message?.pictures ?? []).map((picture) => picture.relativePath),
    ...(message?.sounds ?? []).map((sound) => sound.wordsPath).filter(Boolean),
  ];
}

/**
 * Hands the files over and returns at once: true when a landing was started. It outlives this process, and what it
 * cannot land it keeps as owed itself. `onEnd(code, said)` is for a service that logs how it ended.
 */
export function landFiles(files, { door, subject, by = "", root, env = process.env, onEnd } = {}) {
  const named = [...new Set(files)].filter(Boolean);
  if (!named.length || !root || !canLand(env)) return false;
  try {
    const child = spawn(command(env), [
      "land-files", "--chronicle-root", root, "--door", door, "--subject", subject, ...(by ? ["--by", by] : []), "--", ...named,
    ], { cwd: root, env, detached: true, stdio: ["ignore", onEnd ? "pipe" : "ignore", "ignore"] });
    child.on("error", (error) => onEnd?.(1, error.message));
    if (onEnd) {
      let said = "";
      child.stdout.on("data", (chunk) => { said = (said + chunk).slice(-2000); });
      child.on("close", (code) => onEnd(code, said.trim()));
    }
    child.unref();
    child.stdout?.unref?.();
    return true;
  } catch {
    return false;
  }
}
