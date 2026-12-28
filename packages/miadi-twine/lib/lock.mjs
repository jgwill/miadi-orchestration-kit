// The lock names every tool with its digest. Nothing else is used, and nothing is repaired here.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const LOCK_PATH = fileURLToPath(new URL("../companion-toolchain.lock.json", import.meta.url));
export const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
export const readLock = (path = LOCK_PATH) => JSON.parse(readFileSync(path, "utf8"));
export function pin(lock, id) {
  const found = lock.pins.find((p) => p.pin_id === id || p.pin_id.startsWith(`${id}@`));
  if (!found) throw new Error(`the lock has no ${id}`);
  return found;
}
/** The pins a build uses that have no digest. An empty list is a complete lock. */
export const unmeasured = (lock) => lock.pins.filter((p) => p.needed_on !== "nobody" && !/^[0-9a-f]{64}$/.test(p.sha256 ?? "")).map((p) => p.pin_id);
