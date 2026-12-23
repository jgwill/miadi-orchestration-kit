#!/usr/bin/env node
// prep/packed-files.mjs <dir>...: for each unpacked npm package, check that every file its
// package.json names (main, module, types, typings, bin, exports) is there. Prints one line per
// package, and exits 1 naming each absent file. A `*` in an export needs at least one match.
// prep/miadi-tide.sh runs it on what it packed (jgwill/miadi-orchestration-kit#283).
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"

const leaves = (value) =>
  typeof value === "string" ? [value] : value && typeof value === "object" ? Object.values(value).flatMap(leaves) : []

const isFile = (path) => existsSync(path) && statSync(path).isFile()

function present(dir, name) {
  const path = name.replace(/^\.\//, "")
  if (!path.includes("*")) return isFile(join(dir, path))
  const [before, after] = path.split("*")
  return readdirSync(dir, { recursive: true }).some(
    (file) => file.length > before.length + after.length && file.startsWith(before) && file.endsWith(after) && isFile(join(dir, file)),
  )
}

const dirs = process.argv.slice(2)
if (!dirs.length) {
  console.error("usage: prep/packed-files.mjs <dir>...")
  process.exit(64)
}
let absent = 0
for (const dir of dirs) {
  const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"))
  const named = new Set([pkg.main, pkg.module, pkg.types, pkg.typings, pkg.bin, pkg.exports].flatMap(leaves))
  const missing = [...named].filter((name) => !present(dir, name))
  for (const name of missing) console.error(`prep: ${pkg.name}@${pkg.version} names ${name}, which is not in the packed files`)
  if (!missing.length) console.error(`prep: ${pkg.name}@${pkg.version}: the ${named.size} files its package.json names are packed`)
  absent += missing.length
}
process.exit(absent ? 1 : 0)
