// The check prep/miadi-tide.sh runs on what it packed: a file package.json names and the tarball
// lacks stops the build (jgwill/miadi-orchestration-kit#283).
//   node --test tests/packed-files.mjs
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { test } from "node:test"

const CHECK = join(import.meta.dirname, "../prep/packed-files.mjs")

function packed(manifest, files) {
  const dir = mkdtempSync(join(tmpdir(), "packed-files-"))
  for (const file of files) {
    mkdirSync(dirname(join(dir, file)), { recursive: true })
    writeFileSync(join(dir, file), "")
  }
  writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "@miadi/x", version: "1.0.0", ...manifest }))
  const run = spawnSync(process.execPath, [CHECK, dir], { encoding: "utf8" })
  return { status: run.status, said: run.stderr }
}

const contract = {
  main: "./dist/index.js",
  types: "./dist/index.d.ts",
  exports: { ".": { types: "./dist/index.d.ts", default: "./dist/index.js" }, "./schema/a.json": "./schema/a.json" },
}

test("the contract as 0.1.94 carried it, without dist, is refused and each absent file is named", () => {
  const { status, said } = packed(contract, ["schema/a.json"])
  assert.equal(status, 1)
  assert.match(said, /names \.\/dist\/index\.js, which is not in the packed files/)
  assert.match(said, /names \.\/dist\/index\.d\.ts, which is not in the packed files/)
})

test("the compiled contract passes", () => {
  const { status, said } = packed(contract, ["schema/a.json", "dist/index.js", "dist/index.d.ts"])
  assert.equal(status, 0)
  assert.match(said, /the 3 files its package\.json names are packed/)
})

test("a file only exports names is checked too, and so is bin", () => {
  assert.equal(packed(contract, ["dist/index.js", "dist/index.d.ts"]).status, 1)
  assert.equal(packed({ bin: { x: "bin/x.js" } }, []).status, 1)
  assert.equal(packed({ bin: "bin/x.js" }, ["bin/x.js"]).status, 0)
})

test("a pattern needs one match, and an export closed with null names nothing", () => {
  assert.equal(packed({ exports: { "./*": "./dist/*.js", "./inner/*": null } }, ["dist/a/b.js"]).status, 0)
  assert.equal(packed({ exports: { "./*": "./dist/*.js" } }, ["dist/a.d.ts"]).status, 1)
})
