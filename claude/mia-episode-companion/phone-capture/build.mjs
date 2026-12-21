// What code this service runs, as one hash. The service keeps the hash it started with (/api/health), and
// ensure.sh, which runs this file, restarts an idle service whose hash differs from what is on disk. It covers the
// page, the service and the plugin's scripts the service imports: until 0.6.49 it covered the page and server.mjs
// only, so a change to the companion wake stayed on disk while the running service kept the old one.
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = fileURLToPath(new URL(".", import.meta.url));
const modules = (dir) => readdirSync(dir).filter((name) => name.endsWith(".mjs") && !name.endsWith(".test.mjs")).sort().map((name) => join(dir, name));

export function buildOnDisk(here = HERE) {
  const hash = createHash("sha256");
  for (const file of [join(here, "public", "index.html"), join(here, "package-lock.json"), ...modules(here), ...modules(join(here, "..", "scripts"))]) {
    hash.update(readFileSync(file));
  }
  return hash.digest("hex");
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) console.log(buildOnDisk());
