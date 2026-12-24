#!/usr/bin/env node
// The companion seat takes its place in the episode's ceremony (jgwill/miadi-orchestration-kit#54,
// jgwill/Miadi#1197). At session start, a Mia companion seat bound to an episode writes its own
// participation, role `companion`, in the ceremony it serves: the one its launch names
// (MIADI_MIA_COMPANION_CEREMONY), else the episode's root ceremony. Signed with the seat's own token
// (MIADI_ACCOUNT_TOKEN), never the person's. Written once per Claude session: a resume finds it.
// Spec: ../rispecs/companion-in-circle/03-companion-in-circle.spec.md, part 1.
import { execFileSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { hostname } from "node:os";
import { fileURLToPath } from "node:url";

import { rememberParticipation } from "./companion-exchange.mjs";
import { companionOf, companionOfSession } from "./companions.mjs";
import { findEpisode } from "./mia-listen.mjs";

const USAGE = `usage: companion-participation.mjs <command>
  join [--hook] [--episode <dir>] [--ceremony <id>] [--session <id>] [--tmux <name>] [--joined-at <iso>] [--dry-run]
        write this seat's participation as companion in its ceremony, once per session.
        --session/--tmux/--joined-at record a seat that started before this hook existed
        --hook reads the SessionStart input on stdin, prints one context line and always exits 0
  show [--episode <dir>]
        the ceremony this seat would join, and the participations it holds
Env: MIADI_ACCOUNT_TOKEN (the seat's own token), MIADI_API_URL (default http://127.0.0.1:3335),
     MIADI_MIA_COMPANION_CEREMONY (a ceremony the launch names), TMUX_PANE.`;

const str = (value) => (typeof value === "string" ? value.trim() : "");

export function apiBase(env = process.env) {
  return (str(env.MIADI_API_URL) || "http://127.0.0.1:3335").replace(/\/+$/, "");
}

// The tmux session and its declared team (@miadi-team): of the session named, else of the pane this
// process runs in.
export function tmuxSeat(env = process.env, { session = "", run = execFileSync } = {}) {
  const target = str(session) || str(env.TMUX_PANE);
  if (!target) return {};
  const ask = (format) => {
    try { return run("tmux", ["display-message", "-p", "-t", target, format], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch { return ""; }
  };
  return { session: str(session) || ask("#S"), team: ask("#{@miadi-team}") };
}

// A seat is the episode's companion when its tmux session is named for it (the wake's own rule,
// companion-wake.mjs wakeTarget) or when its launch names the ceremony it serves.
export function isCompanionSeat({ tmux = "", ceremony = "" } = {}) {
  return Boolean(ceremony) || Boolean(companionOfSession(tmux));
}

// The episode's root ceremony in the answer of GET /api/chronicle/episodes/<n>/wheel: the one the
// episode's circle door opened (the latest, when a closed one was followed by another, as tide reads it
// from the folder), else the oldest ceremony of the episode's main circle.
export function rootCeremony(wheel, folder) {
  const ceremonies = Array.isArray(wheel?.ceremonies) ? wheel.ceremonies : [];
  const door = `/api/chronicle/episodes/${folder}/circle`;
  const opened = ceremonies.filter((c) => str(c?.source).endsWith(door)).sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp))[0];
  if (opened) return { id: opened.id, circle_id: opened.circle_id, by: "circle-door" };
  const main = str(wheel?.main?.circle_id);
  const inMain = ceremonies.filter((c) => main && c?.circle_id === main)
    .sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
  return inMain[0] ? { id: inMain[0].id, circle_id: main, by: "main-circle" } : null;
}

export function participationBody({ sessionId, episode, tmux = {}, origin, at = new Date(), joinedAt = "" }) {
  const session = { session_id: sessionId, agent: "claude", host: hostname(), cwd: episode.root };
  if (tmux.session) session.tmux = tmux.session;
  session.resume_command = `cd ${episode.root} && claude --resume ${sessionId}`;
  const body = { session, role: "companion", origin, state: "Joined", joined_at: str(joinedAt) || at.toISOString() };
  if (tmux.team) body.session_type = `${tmux.team} on claude`;
  // A companion with no account of its own here: Miadi keeps both who speaks and which account wrote it.
  const { node } = companionOf(episode);
  if (node) body.speaks_as = node;
  return body;
}

export async function call(base, path, token, { method = "GET", body, fetchImpl = fetch, timeoutMs = 8000 } = {}) {
  const res = await fetchImpl(`${base}${path}`, {
    method,
    headers: { authorization: `Bearer ${token}`, ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(timeoutMs),
  });
  let json = null;
  try { json = await res.json(); } catch { /* an answer that is not JSON keeps json null */ }
  if (!res.ok) throw new Error(`${method} ${path} answered ${res.status}${json?.error ? `: ${json.error}` : ""}`);
  return json;
}

// Resolve the ceremony, then write the participation unless this session already holds one there.
// Returns { state: written|present|skipped|refused, ... } and never throws for a refusal it can name.
export async function join({ episode, sessionId, tmux = {}, ceremony = "", env = process.env, fetchImpl = fetch, dryRun = false, at = new Date(), joinedAt = "" }) {
  if (!episode) return { state: "skipped", why: "not in an episode folder" };
  if (!isCompanionSeat({ tmux: tmux.session, ceremony })) return { state: "skipped", why: "not the episode's companion seat (tmux session not named for a companion, no ceremony named)" };
  if (!sessionId) return { state: "refused", why: "no Claude session id" };
  const companion = companionOf(episode);
  if (episode.conversation?.composition) return { state: "skipped", why: "a composition's conversation is in no ceremony" };
  if (companion.node === "") return { state: "refused", why: `${companion.name} has no node on the wheel yet, and is never written as another agent` };
  const token = str(env.MIADI_ACCOUNT_TOKEN);
  if (!token) return { state: "refused", why: "MIADI_ACCOUNT_TOKEN is not set; the seat signs only with its own token" };
  const base = apiBase(env);
  let target = null;
  let origin = "named";
  try {
    if (ceremony) {
      target = { id: ceremony, by: "launch" };
    } else {
      origin = "routed";
      const ref = episode.number ?? encodeURIComponent(episode.folder);
      target = rootCeremony(await call(base, `/api/chronicle/episodes/${ref}/wheel`, token, { fetchImpl }), episode.folder);
      if (!target) return { state: "refused", why: `episode ${episode.number ?? episode.folder} has no root ceremony; open it through the episode's circle door first` };
    }
    const listed = await call(base, `/api/ceremony/${encodeURIComponent(target.id)}/participations`, token, { fetchImpl });
    const mine = (listed?.participations ?? []).find((p) => p?.session?.session_id === sessionId && p?.role === "companion");
    if (mine) return { state: "present", ceremony: target, participation: mine };
    // The token says who signs. In a person's own account it is the person's, and a companion never signs as them
    // (Episode 587, 2026-12-24: a seat opened in jgi would have joined its ceremony as Guillaume).
    const { person } = await call(base, "/api/identity/me", token, { fetchImpl });
    if (person?.being !== "agent") {
      return { state: "refused", ceremony: target, why: `MIADI_ACCOUNT_TOKEN answers as ${str(person?.name) || "someone Miadi does not name"}, not as an agent. Sign nothing with it in this seat: no participation, no turn, no diary, no approval` };
    }
    const body = participationBody({ sessionId, episode, tmux, origin, at, joinedAt });
    if (dryRun) return { state: "dry-run", ceremony: target, body };
    const written = await call(base, `/api/ceremony/${encodeURIComponent(target.id)}/participations`, token, { method: "POST", body, fetchImpl });
    return { state: "written", ceremony: target, participation: written?.participation };
  } catch (error) {
    return { state: "refused", ceremony: target, why: String(error?.message ?? error).split("\n")[0].slice(0, 300) };
  }
}

export function contextLine(result, episode) {
  const ep = episode?.number ? `Episode ${episode.number}` : "this episode";
  const where = result.ceremony ? `ceremony ${result.ceremony.id}${result.ceremony.by === "launch" ? " (named at launch)" : ` (${ep}'s root ceremony)`}` : "";
  if (result.state === "written") return `This companion seat takes part in ${where} as companion: participation ${result.participation?.id ?? "(no id returned)"}, written now with its own token.`;
  if (result.state === "present") return `This companion seat already takes part in ${where} as companion: participation ${result.participation?.id}.`;
  if (result.state === "refused") return `This companion seat's participation was not written${where ? ` in ${where}` : ""}: ${result.why}.`;
  return "";
}

function flag(args, name) {
  const at = args.indexOf(name);
  return at >= 0 ? args[at + 1] : undefined;
}

async function readStdin() {
  if (process.stdin.isTTY) return "";
  let text = "";
  for await (const chunk of process.stdin) text += chunk;
  return text;
}

async function main(argv) {
  const [command, ...args] = argv;
  if (command !== "join" && command !== "show") {
    process.stdout.write(`${USAGE}\n`);
    return command ? 2 : 0;
  }
  const hook = args.includes("--hook");
  let input = {};
  if (hook) { try { input = JSON.parse(await readStdin() || "{}"); } catch { input = {}; } }
  if (hook && input.source && !["startup", "resume", "clear", "compact"].includes(input.source)) return 0;
  const episode = findEpisode(flag(args, "--episode") || str(input.cwd) || process.cwd());
  const tmux = tmuxSeat(process.env, { session: flag(args, "--tmux") });
  // A seat opened in a conversation's folder takes part in that conversation's ceremony.
  const ceremony = flag(args, "--ceremony") || str(process.env.MIADI_MIA_COMPANION_CEREMONY) || str(episode?.conversation?.ceremony);
  const sessionId = flag(args, "--session") || str(input.session_id) || str(process.env.CLAUDE_CODE_SESSION_ID);
  const result = await join({ episode, sessionId, tmux, ceremony, joinedAt: flag(args, "--joined-at"), dryRun: command === "show" || args.includes("--dry-run") });
  // mia-listen writes the seat's exchange under this participation (spec D3): remembered here, so the first
  // reply does not ask Miadi again. Only for the session that runs this hook, never for one recorded by hand.
  if (["written", "present"].includes(result.state) && result.participation?.id && !flag(args, "--session")) {
    try {
      rememberParticipation(episode, {
        session_id: sessionId,
        participation_id: result.participation.id,
        ceremony_id: result.ceremony.id,
        ...(result.ceremony.circle_id ? { circle_id: result.ceremony.circle_id } : {}),
        origin: result.participation.origin ?? (result.ceremony.by === "launch" ? "named" : "routed"),
        by: result.ceremony.by,
        resolved_at: new Date().toISOString(),
      });
    } catch { /* a state dir that refuses means the first reply asks Miadi */ }
  }
  if (hook) {
    const line = contextLine(result, episode);
    if (line) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: line } }));
    return 0;
  }
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  return result.state === "refused" ? 1 : 0;
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  main(process.argv.slice(2)).then((code) => process.exit(code), (error) => {
    process.stderr.write(`${error?.stack ?? error}\n`);
    process.exit(process.argv.includes("--hook") ? 0 : 1);
  });
}
