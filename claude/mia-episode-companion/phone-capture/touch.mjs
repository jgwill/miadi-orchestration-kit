// Whether a request is a person's own touch, on a device of theirs, by their own network login (jgwill/Miadi#1440).
//
// A login header alone is not that: every process of this machine can write one, and does when a seat tries the page
// as somebody. So who brought the connection is read from the kernel (/proc/net/tcp), and what the network says of the
// device is asked of the network:
//
//   tailscaled (root)            `tailscale whois` names the device at the other end. Its login is the one the header
//                                gives, it is no tagged device, and it runs no Linux: those are the machines agents run on.
//   a tunnel of this account     another network's own `tailscale serve` wrote the login there, and sshd brought it here.
//                                sshd keeps its descriptors to itself, where any other process of this account shows them.
//   anything else                a process of this machine. Never a touch.
//
// A bearer token is never a touch, whoever it answers as.
import { execFile } from "node:child_process";
import { readFile, readdir, readlink } from "node:fs/promises";
import { promisify } from "node:util";

import { requester } from "../scripts/who-spoke.mjs";

const run = promisify(execFile);
const same = (a, b) => String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase();
const PHONE = "Touch it on your phone or your tablet.";

/** The socket at the other end of a loopback connection: { uid, inode }, or null when it is not on this machine. */
export function peerSocket(table, { remotePort, localPort }) {
  const port = (address) => Number.parseInt(address.split(":").at(-1), 16);
  for (const line of String(table).split("\n").slice(1)) {
    const cells = line.trim().split(/\s+/);
    if (cells.length > 9 && cells[3] === "01" && port(cells[1]) === remotePort && port(cells[2]) === localPort) return { uid: Number(cells[7]), inode: cells[9] };
  }
  return null;
}

// Whether a process of this account shows that it holds the socket. sshd's does not.
async function shownByAProcess(inode, uid) {
  const holds = async (pid) => {
    const status = await readFile(`/proc/${pid}/status`, "utf8").catch(() => "");
    if (Number(/^Uid:\s+(\d+)/m.exec(status)?.[1] ?? -1) !== uid) return "";
    const descriptors = await readdir(`/proc/${pid}/fd`).catch(() => null);
    if (!descriptors) return /^Name:\s+sshd\b/m.test(status) ? "sshd" : "";
    const links = await Promise.all(descriptors.map((fd) => readlink(`/proc/${pid}/fd/${fd}`).catch(() => "")));
    return links.includes(`socket:[${inode}]`) ? "shown" : "";
  };
  const found = new Set(await Promise.all((await readdir("/proc")).filter((name) => /^\d+$/.test(name)).map(holds)));
  return { shown: found.has("shown"), sshd: found.has("sshd") };
}

/** Who brought this connection: "tailscale", "tunnel", or "process" for anything of this machine, the unknown included. */
export async function carrierOf(socket, { uid = process.getuid?.() } = {}) {
  if (!/^(::ffff:)?127\./.test(socket?.remoteAddress ?? "")) return "process";
  const peer = peerSocket(await readFile("/proc/net/tcp", "utf8").catch(() => ""), socket);
  if (!peer) return "process";
  if (peer.uid === 0) return "tailscale";
  if (peer.uid !== uid) return "process";
  const { shown, sshd } = await shownByAProcess(peer.inode, uid);
  return !shown && sshd ? "tunnel" : "process";
}

/** What the network says of the device at an address: { login, device, os, tagged }, or null when it does not say. */
export async function deviceAt(address, { bin = process.env.MIADI_TAILSCALE_BIN || "tailscale" } = {}) {
  if (!/^[\da-f.:]+$/i.test(address)) return null;
  try {
    const { stdout } = await run(bin, ["whois", "--json", address], { timeout: 4000 });
    const { Node: node, UserProfile: user } = JSON.parse(stdout);
    return { login: String(user?.LoginName ?? ""), device: String(node?.ComputedName ?? ""), os: String(node?.Hostinfo?.OS ?? ""), tagged: (node?.Tags ?? []).length > 0 };
  } catch {
    return null;
  }
}

const systemIn = (agent) => /iPhone|iPad|Android|Macintosh|Windows/.exec(agent)?.[0] ?? "";

/**
 * The person at the other end: { login, by: { network, device, os } }, or { why, code } in words for them when this is no
 * touch of theirs. It says nothing of which page the request was sent from (`sentFrom`).
 */
export async function personAt(req, { carrier = carrierOf, device = deviceAt } = {}) {
  const { headers, socket } = req;
  const { login, relayed } = requester(headers);
  if (headers.authorization || relayed || !login || !headers["x-forwarded-host"]) return { code: "login", why: "Only your own login on this page's network accepts. A token does not." };
  const agent = String(headers["user-agent"] ?? "");
  const brought = await carrier(socket);
  if (brought === "tailscale") {
    const from = String(headers["x-forwarded-for"] ?? "").split(",").at(-1).trim();
    const seen = await device(from);
    if (!seen) return { code: "network", why: "The network did not say which device this is. Try again in a moment." };
    if (seen.tagged || !same(seen.login, login)) return { code: "device", why: `This device is not signed in as you. ${PHONE}` };
    if (!seen.os || /linux/i.test(seen.os)) return { code: "device", why: `Agents work on this kind of computer, so it cannot say that it is you. ${PHONE}` };
    return { login, by: { network: "tailnet", device: seen.device, os: seen.os } };
  }
  if (brought === "tunnel") {
    const os = systemIn(agent);
    if (!/^Mozilla\//.test(agent) || /Headless/i.test(agent) || !os) return { code: "device", why: `Agents work on this kind of computer, so it cannot say that it is you. ${PHONE}` };
    return { login, by: { network: "gateway", os } };
  }
  return { code: "login", why: `This came from a program on this host, not from your device. ${PHONE}` };
}

/** Which page sent it: "page" for this one, "site" for a listed site, null for any other or for none. */
export function sentFrom(headers, sites = []) {
  const origin = String(headers.origin ?? "");
  if (!origin || !headers["x-forwarded-host"]) return null;
  if (same(origin, `https://${headers["x-forwarded-host"]}`)) return "page";
  return sites.some((site) => same(site, origin)) ? "site" : null;
}
