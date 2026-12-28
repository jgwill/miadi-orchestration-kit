#!/usr/bin/env node
// which-account.mjs: in which local account do the next sessions start?
//
//   node which-account.mjs --sessions 3 [--accounts mia,jgi] [--each 25] [--json]
//
// It reads `tide usage` in each account and gives each session to the account whose five-hour window keeps the
// most room. Accounts: --accounts, else MIADI_DISPATCH_ACCOUNTS, else this account alone. Another account is read
// with sudo. An account that cannot be read is named and gets no session.
// Exit: 0 every session has a place, 3 at least one has to wait for a reset, 4 no account could be read, 2 usage.
//
// Why (Episode 587, miadi-chronicle://587, 2026-12-23): every mission ran in one account while the other stood at
// 11%. The first reached its five-hour limit at 08:35, and three missions stopped before their end.
import { execFileSync } from "node:child_process";
import { userInfo } from "node:os";
import { existsSync, realpathSync } from "node:fs";
import { pathToFileURL } from "node:url";

// What one mission takes of a five-hour window. That morning four long missions took a whole one in about two hours.
export const EACH = 25;
// Room left for the person's own work and for the end of a mission.
export const KEEP = 15;
const WEEK_FULL = 95;

export function room(usage, now = Date.now()) {
  const claude = (usage?.subscriptions || []).find((s) => s.program === "claude" && s.state === "signed-in");
  const five = claude?.windows?.find((w) => w.name === "5h"), week = claude?.windows?.find((w) => w.name === "week");
  if (!five) return null;
  const used = (w) => (w && Date.parse(w.resets_at) > now ? w.used_percent : 0);
  return { five: used(five), week: used(week), resets: five.resets_at, weekResets: week?.resets_at };
}

export function place(accounts, sessions, each = EACH, now = Date.now()) {
  const list = accounts.map((a) => ({ name: a.name, room: room(a.usage, now), given: 0 }));
  const open = list.filter((a) => a.room && a.room.week < WEEK_FULL);
  const after = (a) => 100 - a.room.five - each * (a.given + 1);
  let waiting = 0;
  for (let i = 0; i < sessions; i += 1) {
    const best = open.filter((a) => after(a) >= KEEP).sort((a, b) => after(b) - after(a) || a.room.week - b.room.week)[0];
    if (best) best.given += 1; else waiting += 1;
  }
  const next = list.filter((a) => a.room).map((a) => (a.room.week < WEEK_FULL ? a.room.resets : a.room.weekResets)).filter(Boolean).sort()[0] || null;
  return { accounts: list, waiting, next: waiting ? next : null };
}

function read(name) {
  const own = name === userInfo().username;
  try {
    const out = own ? execFileSync("tide", ["usage", "--refresh", "--json"], { encoding: "utf8", timeout: 60_000 })
      : execFileSync("sudo", ["-n", "-u", name, "-H", "bash", "-lc", "tide usage --refresh --json"], { encoding: "utf8", timeout: 60_000, stdio: ["ignore", "pipe", "ignore"] });
    return JSON.parse(out.slice(out.indexOf("{")));
  } catch { return null; }
}

function main(argv) {
  const flag = (n) => { const i = argv.indexOf(`--${n}`); return i < 0 ? undefined : argv[i + 1]; };
  const sessions = Number(flag("sessions") ?? 1), each = Number(flag("each") ?? EACH);
  if (argv.includes("--help") || !Number.isInteger(sessions) || sessions < 1 || !(each > 0)) {
    console.error("which-account.mjs --sessions <n> [--accounts a,b] [--each <percent of a five-hour window>] [--json]");
    return 2;
  }
  const names = (flag("accounts") || process.env.MIADI_DISPATCH_ACCOUNTS || userInfo().username).split(",").map((s) => s.trim()).filter(Boolean);
  const answer = place(names.map((name) => ({ name, usage: read(name) })), sessions, each);
  if (argv.includes("--json")) console.log(JSON.stringify(answer, null, 2));
  else {
    const at = (iso) => new Date(iso).toLocaleString("en-CA", { weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false });
    for (const a of answer.accounts) console.log(a.room
      ? `${a.name}: start ${a.given} here. Five hours ${a.room.five}% used, resets ${at(a.room.resets)}. Week ${a.room.week}% used.`
      : `${a.name}: its usage could not be read, so it gets none.`);
    if (answer.waiting) console.log(`${answer.waiting} wait${answer.waiting === 1 ? "s" : ""}: no account has the room before ${answer.next ? at(answer.next) : "a reset nobody could read"}.`);
  }
  if (!answer.accounts.some((a) => a.room)) return 4;
  return answer.waiting ? 3 : 0;
}

// The plugin reaches this file through a link, and Node gives the link in argv.
if (process.argv[1] && existsSync(process.argv[1]) && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) process.exitCode = main(process.argv.slice(2));
