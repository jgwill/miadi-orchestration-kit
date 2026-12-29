// A companion started in another account of this host, by the person that account's conversation is for
// (jgwill/miadi-orchestration-kit#291; Episode 575, take 261228220938: a button, and no terminal).
//
// `tide companion open --run` is refused in an account whose tide only observes, and an agent may not change that.
// The factory's own door opens a session there with a fixed form, and it is the one used here:
//
//   sudo -n /usr/local/sbin/miadi-local-account tide-act  <account> session-new <name> | type <%pane> | key <%pane> <key>
//   sudo -n /usr/local/sbin/miadi-local-account tide-read <account> terminals | peek <%pane> <lines>
//
// One line is typed: the launcher, in the conversation's folder, with the listener as its first prompt. It ends with
// `exit`, so the session closes with its companion and its name is free again.
//
// Claude Code asks two questions the first time an account opens a folder this way: whether the folder is trusted, and
// whether it may act without asking. The page says both in plain words beside Start, so the person's touch is the yes
// entered here. A question that is neither stays on that screen for them.
//
// Nothing here decides who may start: companion-start.mjs asks whose own account it is.
import { spawn } from "node:child_process";

export const DOOR = "/usr/local/sbin/miadi-local-account";
const LAUNCHERS = { mia: "miacompanionyolo" }; // the companions started this way
// The two answers a person's touch gives, and the one that stands beside each. Whole lines: a yes to more than this
// folder ("… and my home folder", "every listed worktree") is not theirs.
const AGREED = [/^Yes, I trust this (folder|repository|folder and its repository)$/, /^Yes, I accept$/], REFUSED = /^No, exit$/;

const pause = (ms) => new Promise((done) => setTimeout(done, ms));
const word = (text) => (/^[\w@%+=:,./-]+$/.test(text) ? text : `'${text.replace(/'/g, `'\\''`)}'`);

/** One call of the door. Its words when it refuses, without its name. */
export function door(args, { stdin = "", timeoutMs = 20_000 } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn("sudo", ["-n", DOOR, ...args], { stdio: ["pipe", "pipe", "pipe"], timeout: timeoutMs });
    let out = "", err = "";
    child.stdout.on("data", (some) => { out += some; });
    child.stderr.on("data", (some) => { err += some; });
    child.on("error", reject);
    child.on("close", (code) => (code === 0 ? resolve(out) : reject(new Error((err.trim().split("\n").pop() || `the door ended with ${code}`).replace(/^miadi-local-account: /, "")))));
    child.stdin.on("error", () => {}); // a door that refused has closed it
    child.stdin.end(stdin);
  });
}

export const startsElsewhere = (companion) => Object.hasOwn(LAUNCHERS, companion.id);

/** The name tide gives this seat, so every reader of sessions knows it as the companion's. */
export function seatName(number, conversation, companion) {
  return ["episode", number, conversation || companion.id, "companion"].filter(Boolean).join("-");
}

export const seatLine = ({ dir, session, companion }) =>
  `cd ${word(dir)} && ${LAUNCHERS[companion.id]} -n ${word(session)} /${companion.plugin}:mia-listen; exit`;

/**
 * The question on a screen that the person's yes answers: how far the cursor is from that yes. Null for any other screen.
 * Claude Code numbered these answers, and no longer does since 2.1.358 or before.
 */
export function questionOn(screen) {
  const options = String(screen).split("\n").map((line) => /^[\s│|]*(❯|>)?\s*(?:\d\.\s+)?(.*?)[\s│|]*$/.exec(line))
    .map(([, cursor, text]) => ({ here: Boolean(cursor), yes: AGREED.some((one) => one.test(text)), no: REFUSED.test(text) })).filter(({ yes, no }) => yes || no);
  const at = options.findLastIndex((one) => one.here), yes = options.findLastIndex((one) => one.yes);
  return at < 0 || yes < 0 ? null : { away: yes - at };
}

/** Opens the companion's seat in `account` and waits until it listens: { ok, session } or { ok: false, detail }. */
export async function openSeatInAccount({ account, dir, session, companion, listening, run = door, wait = pause, now = Date.now, listenMs = 150_000, shellMs = 25_000 }) {
  const paneOf = async () => JSON.parse(await run(["tide-read", account, "terminals"])).find((row) => row.session_name === session)?.pane_id ?? "";
  const screenOf = async (pane) => String(JSON.parse(await run(["tide-read", account, "peek", pane, "60"])).content ?? "").trim();
  const press = (pane, key) => run(["tide-act", account, "key", pane, key]);
  const failed = (detail) => ({ ok: false, session, detail });
  try {
    let there = false;
    try {
      await run(["tide-act", account, "session-new", session]);
    } catch (error) {
      if (!/already holds a session named/.test(error.message)) return failed(`the ${account} account did not open a session: ${error.message}`);
      there = true; // it was opened before and does not listen yet: it is looked at, and nothing is typed in it
    }
    const pane = await paneOf();
    if (!pane) return failed(`the session ${session} is not seen in the ${account} account`);
    if (!there) {
      // A prompt has come when the screen holds something and stands still.
      for (let last = "", still = 0, until = now() + shellMs; still < 2 && now() < until;) {
        await wait(700);
        const screen = await screenOf(pane).catch(() => "");
        still = screen && screen === last ? still + 1 : 0;
        last = screen;
      }
      await run(["tide-act", account, "type", pane], { stdin: seatLine({ dir, session, companion }) });
      await press(pane, "Enter");
    }
    for (let until = now() + (there ? listenMs / 5 : listenMs); now() < until;) {
      if (listening()) return { ok: true, session };
      await wait(1500);
      if (!(await paneOf())) return listening() ? { ok: true, session } : failed(`${companion.name}'s session closed in the ${account} account before it listened`);
      const question = questionOn(await screenOf(pane).catch(() => ""));
      if (question?.away === 0) {
        await press(pane, "Enter");
        until = now() + listenMs; // a session that stood at the question starts only now
      }
      else if (question) await press(pane, question.away > 0 ? "Down" : "Up"); // the screen is read again before Enter
    }
    return listening() ? { ok: true, session } : failed(`${companion.name}'s session is open in the ${account} account and does not listen yet. It is named ${session}`);
  } catch (error) {
    return failed(`the ${account} account did not answer: ${error.message}`);
  }
}
