// Which account of this host answers a conversation (jgwill/miadi-orchestration-kit#291).
//
// A companion's seat runs in one account, and what it heard, its heartbeat and the capture service's wake are kept
// in that account's home. A seat in another account was therefore invisible: on 2026-12-24, in an invented episode,
// a listener ran in jgi, the phone page said nobody listened, the service opened a second seat in mia, and one take
// got two replies.
//
// So a small record beside the chronicle, in a folder every account that reads the chronicle reaches, says which
// account answers. Its listener listens, and the others refuse to. A reply to a take or a mark from any other
// account is refused by the service, whatever the seat that posts it believes. A conversation nobody moved has no
// record: it is answered in the account the capture service runs in, as it always was.
//
//   <chronicle root>/../.companion-accounts/
//     service.json            the account the capture service runs in, written when it starts
//     <place key>.json        a moved conversation: its account, and what was heard before the move
//     <place key>.listening.json   the heartbeat of a seat outside the service's account, for the phone page
//
// The folder ignores itself in git, and a record counts only on the host that wrote it.
import { randomUUID } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { hostname, userInfo } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { homeOf, placeKey } from "./companion-place.mjs";
import { hostValue } from "./companions.mjs";

export const ACCOUNTS_FOLDER = ".companion-accounts";
const ACCOUNT = /^[a-z_][a-z0-9_-]{0,31}$/;

/** This process's account. The variable is for tests, where one account stands for two. */
export const myAccount = (env = process.env) => env.MIADI_COMPANION_ACCOUNT_FOR_TESTS || userInfo().username;

export const isAccountName = (name) => ACCOUNT.test(String(name ?? ""));

const real = (path) => { try { return realpathSync(path); } catch { return resolve(path); } };

/** The shared folder of a chronicle root. */
export const accountsDir = (chronicleRoot) => join(dirname(real(chronicleRoot)), ACCOUNTS_FOLDER);

/** Where the record of a place is: { dir, key }, for an episode as findEpisode gives it. */
export function accountPlace(episode) {
  const home = homeOf(episode).root;
  // <root>/<episode>, or <root's neighbour the studio>/<shelf>/<slug>: both have the shared folder beside them.
  return { dir: accountsDir(episode.composition ? resolve(home, "..", "..") : resolve(home, "..")), key: placeKey(episode.folder) };
}

function read(path) {
  try {
    const record = JSON.parse(readFileSync(path, "utf8"));
    return record && record.host === hostname() && isAccountName(record.account) ? record : null;
  } catch {
    return null;
  }
}

function write(dir, name, record) {
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
    chmodSync(dir, 0o2770);
  }
  if (!existsSync(join(dir, ".gitignore"))) writeFileSync(join(dir, ".gitignore"), "*\n", { mode: 0o660 });
  const path = join(dir, name);
  const tmp = `${path}.${process.pid}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(record, null, 2)}\n`);
  chmodSync(tmp, 0o660); // the other account replaces it, whatever this one's umask
  renameSync(tmp, path);
  return record;
}

/** The record of a moved conversation, or null when nobody moved it. */
export const readMove = ({ dir, key }) => read(join(dir, `${key}.json`));

export const writeMove = ({ dir, key }, record) => write(dir, `${key}.json`, record);

/** The capture service says, as it starts, in which account it runs. */
export const announceService = (chronicleRoot, { account = myAccount(), at = new Date() } = {}) =>
  write(accountsDir(chronicleRoot), "service.json", { account, host: hostname(), pid: process.pid, at: at.toISOString() });

/** The account the capture service runs in when it is another than `me`, else "". */
export function serviceElsewhere(chronicleRoot, me = myAccount()) {
  const account = read(join(accountsDir(chronicleRoot), "service.json"))?.account ?? "";
  return account === me ? "" : account;
}

/**
 * The other account that answers this conversation: { account, since, moved }, or null when it is `me`, or when
 * nothing says who (a host whose service has not said it yet, and no move).
 */
export function answeredBy({ dir, key }, me = myAccount()) {
  const move = readMove({ dir, key });
  const account = move?.account ?? read(join(dir, "service.json"))?.account ?? "";
  return account && account !== me ? { account, since: move?.at ?? "", moved: Boolean(move) } : null;
}

/**
 * The account of this host that is a person's own, by the login their network gives, or "". The host says it in
 * MIADI_COMPANION_ACCOUNTS (`<login>=<account>`, with commas between), and nothing is inferred: a companion there runs
 * on that person's own subscription. Their companion starts there by itself, and in another account after they confirm.
 */
export function ownAccount(login, env = process.env) {
  const asked = String(login ?? "").trim().toLowerCase();
  if (!asked) return "";
  const pairs = hostValue("MIADI_COMPANION_ACCOUNTS", env).split(",").map((one) => [one.slice(0, one.lastIndexOf("=")).trim().toLowerCase(), one.slice(one.lastIndexOf("=") + 1).trim()]);
  const account = pairs.find(([who]) => who === asked)?.[1] ?? "";
  return isAccountName(account) ? account : "";
}

/** A conversation that begins in an account: the record a move would leave, with nothing heard before. */
export const beginsIn = (at, { place, account, me = myAccount(), now = new Date() }) =>
  writeMove(at, { version: 1, id: randomUUID(), place, host: hostname(), account, from: me, at: now.toISOString(), heard: { baseline: [], delivered: [], marksHeard: [] } });

/** The heartbeat of a seat the service cannot see in its own state: the one a conversation was moved to. */
export function shareBeat(at, beat, me = myAccount()) {
  if (readMove(at)?.account !== me) return;
  write(at.dir, `${at.key}.listening.json`, beat);
}

export function dropBeat({ dir, key }) {
  rmSync(join(dir, `${key}.listening.json`), { force: true });
}

/** Whether a process runs, in any account: the kernel refuses a signal to another account's, which says it is there. */
export function runs(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error?.code === "EPERM";
  }
}

// A process's name, state, parent and the moment it started, on a host with /proc. The moment tells it from a later one with its id.
export function processAt(pid) {
  const stat = readFileSync(`/proc/${pid}/stat`, "utf8");
  const after = stat.slice(stat.lastIndexOf(")") + 2).split(" ");
  return { name: stat.slice(stat.indexOf("(") + 1, stat.lastIndexOf(")")), state: after[0], parent: Number(after[1]), started: after[19] };
}

/** This process, as another one can look for it later: { pid, started }, or its id alone on a host without /proc. */
export function thisProcess() {
  try { return { pid: process.pid, started: processAt(process.pid).started }; } catch { return { pid: process.pid }; }
}

/** Whether the process that thisProcess named has ended. */
export function hasEnded(one) {
  if (!one?.started) return !runs(one?.pid);
  try {
    const now = processAt(one.pid);
    return now.started !== one.started || now.state === "Z";
  } catch (error) {
    return error?.code === "ENOENT" || error?.code === "ESRCH";
  }
}

// companion-account.mjs service <chronicle root>: the other account the capture service runs in, or an empty line.
// phone-capture/ensure.sh asks it, so that a session in one account never starts or stops the service of another.
if (process.argv[1] && real(process.argv[1]) === real(fileURLToPath(import.meta.url))) {
  console.log(process.argv[2] === "service" && process.argv[3] ? serviceElsewhere(process.argv[3]) : "");
}
