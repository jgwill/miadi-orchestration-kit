#!/usr/bin/env node
// Fetches the two files the lock names, Tweego and Chapbook, and keeps them only when their digests are the lock's.
// Then builds Miadi Companion's format.js beside them. For the builder of the package, in a place of its own.
//   node scripts/fetch-upstream.mjs <folder> [--relock]    --relock writes the digest of a changed format in the lock
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { inflateRawSync } from "node:zlib";
import { buildFormat } from "../format/build.mjs";
import { LOCK_PATH, pin, readLock, sha256 } from "../lib/lock.mjs";

const [folder, relock] = process.argv.slice(2);
if (!folder) { console.error("node scripts/fetch-upstream.mjs <folder> [--relock]"); process.exit(2); }
const lock = readLock(), tweego = pin(lock, "tweego"), chapbook = pin(lock, "chapbook"), ours = pin(lock, "miadi-companion");
mkdirSync(folder, { recursive: true });

const same = (name, bytes, expected) => { if (sha256(bytes) !== expected) throw new Error(`${name}: expected ${expected}, found ${sha256(bytes)}`); return bytes; };
async function get(name, url, expected) {
  const at = join(folder, name);
  if (existsSync(at) && sha256(readFileSync(at)) === expected) return readFileSync(at);
  let last;
  for (let i = 0; i < 4; i++) {
    try {
      const answer = await fetch(url, { signal: AbortSignal.timeout(60_000) });
      if (!answer.ok) throw new Error(`HTTP ${answer.status}`);
      const bytes = same(name, Buffer.from(await answer.arrayBuffer()), expected);
      writeFileSync(at, bytes);
      return bytes;
    } catch (e) { last = e; if (/expected .* found/.test(e.message)) throw e; }
  }
  throw new Error(`${name}: ${last.message}`);
}
/** One file of a zip archive, by its name. */
function unzip(zip, name) {
  let at = zip.readUInt32LE(zip.lastIndexOf(Buffer.from("PK\x05\x06", "latin1")) + 16);
  while (zip.readUInt32LE(at) === 0x02014b50) {
    const n = zip.readUInt16LE(at + 28), skip = n + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
    if (zip.toString("utf8", at + 46, at + 46 + n) === name) {
      const from = zip.readUInt32LE(at + 42), body = from + 30 + zip.readUInt16LE(from + 26) + zip.readUInt16LE(from + 28);
      const packed = zip.subarray(body, body + zip.readUInt32LE(at + 20));
      return zip.readUInt16LE(at + 10) === 0 ? packed : inflateRawSync(packed);
    }
    at += 46 + skip;
  }
  throw new Error(`the archive has no ${name}`);
}

const [zip, engine] = await Promise.all([get("tweego.zip", tweego.taken_from, tweego.archive_sha256), get("chapbook-format.js", chapbook.taken_from, chapbook.sha256)]);
writeFileSync(join(folder, "tweego"), same("tweego", unzip(zip, "tweego"), tweego.sha256), { mode: 0o755 });
const format = buildFormat(engine, lock);
if (relock === "--relock" && ours.sha256 !== sha256(format)) {
  writeFileSync(LOCK_PATH, readFileSync(LOCK_PATH, "utf8").replace(/("pin_id": "miadi-companion@[\s\S]*?"sha256": )(null|"[0-9a-f]*")/, (_, before) => `${before}"${sha256(format)}"`));
  console.log(`lock: miadi-companion is ${sha256(format)}`);
} else same("miadi-companion format.js", format, ours.sha256);
writeFileSync(join(folder, "format.js"), format);
console.log(`${folder}: tweego, chapbook-format.js and format.js have the digests of the lock`);
