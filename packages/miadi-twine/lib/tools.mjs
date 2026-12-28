// Where the tools of the lock are on this host, and the compiler's one run.
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LOCK_PATH, pin, readLock, sha256, unmeasured } from "./lock.mjs";

export const HOST_ROOT = "/var/lib/miadi-twine";
/** `MIADI_TWINE_ROOT` names another place than the host's, for a test or an account without the host's rights. */
export const root = () => process.env.MIADI_TWINE_ROOT || HOST_ROOT;
export const lockInUsePath = () => (process.env.MIADI_TWINE_ROOT ? join(root(), "companion-toolchain.lock.json") : "/etc/miadi/companion-toolchain.lock.json");
export function lockInUse() {
  const path = existsSync(lockInUsePath()) ? lockInUsePath() : LOCK_PATH;
  return { path, lock: readLock(path), sha256: sha256(readFileSync(path)) };
}
export function placed(lock) {
  const folder = join(root(), lock.lock_version), ours = pin(lock, "miadi-companion");
  const formats = join(folder, "formats"), own = join(formats, `miadi-companion-${ours.version}`);
  return { folder, formats, tweego: join(folder, "tweego"), format: join(own, "format.js"), formatFolder: own, ours };
}

/** The tools of the lock on this host, each with its digest compared, or the reason they are not used. */
export function tools(lock) {
  const lacking = unmeasured(lock), at = placed(lock);
  if (lacking.length) throw new Error(`the lock has no digest for ${lacking.join(", ")}`);
  for (const [path, id] of [[at.tweego, "tweego"], [at.format, "miadi-companion"]]) {
    if (!existsSync(path)) throw new Error(`${path} is not there. Read the plan first: companion install --plan`);
    const found = sha256(readFileSync(path)), expected = pin(lock, id).sha256;
    if (found !== expected) throw new Error(`${path}: expected ${expected}, found ${found}`);
  }
  return at;
}

/** One Twee file to one page, with the lock's compiler and its one format. Nothing else on the host is read. */
export function compile(at, twee) {
  const work = mkdtempSync(join(tmpdir(), "companion-"));
  try {
    writeFileSync(join(work, "book.twee"), twee);
    execFileSync(at.tweego, ["-o", join(work, "book.html"), join(work, "book.twee")], { cwd: work, env: { HOME: work, PATH: "/usr/bin:/bin", TWEEGO_PATH: at.formats }, stdio: ["ignore", "pipe", "pipe"], timeout: 60_000 });
    return readFileSync(join(work, "book.html"), "utf8");
  } catch (e) {
    throw new Error(`the compiler refused: ${(e.stderr?.toString() || e.message).trim()}`);
  } finally { rmSync(work, { recursive: true, force: true }); }
}
