// What every ledger line of a decision says beside its own fields: the agent session it was run in,
// and the version that decided, by the sha256 of the file that holds its questions.
//
//   appendFileSync(ledger, JSON.stringify({ ...record, ...ranIn(), ...definedBy(file, { … }), outcomes }))
//
// `ran_in` is what smcx writes for a .dmdf.json (jgwill/smcraft, Spec 85), read the same way: an agent
// puts its session's id in the environment of what it starts. With none there is no `ran_in`. With two
// (an agent started from inside another one's session) the nearest parent process says which one ran it,
// and when that cannot be read, none is named. It is not `session` or `session_id`, which in some ledgers
// name the session the decision is about.
//
// One text in each plugin that writes a ledger, since a plugin is installed alone. ran-in.test.mjs
// compares the copies. jgwill/miadi-orchestration-kit#183.

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { basename } from "node:path";

const VARIABLES = [["claude", "CLAUDE_CODE_SESSION_ID"], ["codex", "CODEX_THREAD_ID"], ["pi", "PI_SESSION_ID"]];
const SESSION_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;

function nearestAgent(agents) {
  let pid = process.ppid;
  for (let i = 0; i < 24 && pid > 1; i += 1) {
    let stat, argv = [];
    try { stat = readFileSync(`/proc/${pid}/stat`, "utf8"); } catch { return null; }
    try { argv = readFileSync(`/proc/${pid}/cmdline`, "utf8").split("\0"); } catch { /* another account's */ }
    const end = stat.lastIndexOf(")"), program = basename(argv[0] ?? "");
    const called = [stat.slice(stat.indexOf("(") + 1, end), program, /^node(js)?$/.test(program) ? basename(argv[1] ?? "").replace(/\.[cm]?js$/, "") : ""];
    const agent = agents.find((a) => called.includes(a));
    if (agent) return agent;
    pid = Number(stat.slice(end + 2).split(" ")[1]);
  }
  return null;
}

/** `{ ran_in: { agent, session } }`, or `{}` outside a session. */
export function ranIn(env = process.env, nearest = nearestAgent) {
  const named = VARIABLES.map(([agent, name]) => ({ agent, session: (env[name] ?? "").trim() })).filter((s) => SESSION_ID.test(s.session));
  const one = named.length < 2 ? named[0] : named.find((s) => s.agent === nearest(named.map((n) => n.agent)));
  return one ? { ran_in: one } : {};
}

/** `{ definition: { name, version, sha256, file } }`. `file` is the path in its repository, so the version is found again. */
export function definedBy(path, { name, version, file }) {
  let sha256 = null;
  try { sha256 = createHash("sha256").update(readFileSync(path)).digest("hex"); } catch { /* the line still names the model */ }
  return { definition: { name, version: version ?? null, sha256, ...(file ? { file } : {}) } };
}
