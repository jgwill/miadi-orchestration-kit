#!/usr/bin/env node
// turn-end — the companion seat's Stop hook. Two things read the end of a turn, and they share it here, in one
// process, so neither defeats the other:
//   keep-posted.mjs   with a take unanswered, whether to post a short note to the person now (an advisory).
//   compact-gate.mjs  whether the seat compacts now, writes its continuity note first, or goes on.
// Keep-posted runs first. Its answer decides how the compact gate acts in the same stop:
//   - both ask the seat for something: one block, the note to the person first, then the continuity note.
//     The typer starts at the next Stop, once the continuity note is written (as before).
//   - keep-posted advises and the gate answers compact_now: one block for the note, and the gate's typer is
//     held to the next Stop, so /compact is never typed while the seat is resuming to post the note.
//   - only one of them acts: its answer, as it is.
// A Stop that follows the block (stop_hook_active) blocks nothing: keep-posted notes whether the note went out,
// and the gate starts its typer.
//
//   node turn-end.mjs stop     (the hook; reads the Stop hook input on stdin)
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { onStop as compactStop } from "./compact-gate.mjs";
import { onStop as keepPostedStop, personName } from "./keep-posted.mjs";

const SCRIPT = fileURLToPath(import.meta.url);

export function merge(kp = {}, cg = {}, env = process.env) {
  if (kp.advisory && cg.decision === "block") {
    return { decision: "block", reason: [
      kp.advisory,
      "",
      "Then, from the compact gate (not from " + personName(env) + " either), once the note above is posted:",
      "",
      cg.reason,
    ].join("\n") };
  }
  if (kp.advisory) return { decision: "block", reason: kp.advisory + "\nThen end the turn as you were about to." };
  if (cg.decision === "block") return cg;
  return {};
}

export async function onTurnEnd(input, deps = {}) {
  let kp = {};
  try { kp = (await (deps.keepPosted ?? keepPostedStop)(input, deps.keepPostedDeps)) ?? {}; }
  catch (e) { process.stderr.write("turn-end: keep-posted: " + (e?.message ?? e) + "\n"); }
  let cg = {};
  try { cg = (deps.compact ?? compactStop)(input, { ...(deps.compactDeps ?? {}), deferTyper: Boolean(kp.advisory) }) ?? {}; }
  catch (e) { process.stderr.write("turn-end: compact-gate: " + (e?.message ?? e) + "\n"); }
  return merge(kp, cg, deps.env ?? process.env);
}

async function cli() {
  if (process.argv[2] !== "stop") { process.stderr.write("usage: turn-end.mjs stop   (Stop hook input on stdin)\n"); return 2; }
  let input = {};
  try { input = JSON.parse(readFileSync(0, "utf8") || "{}"); } catch {}
  const out = await onTurnEnd(input);
  if (out.decision) process.stdout.write(JSON.stringify(out));
  return 0;
}

// orpheus-companion reaches this folder through a link, and Node gives the link in argv.
if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === SCRIPT) cli().then((c) => process.exit(c));
