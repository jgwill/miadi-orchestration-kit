// Run by test-install.sh, copied beside a node_modules that is /usr/share/miadi-tide/node: the
// installed @miadi/tide-contract is imported by its name, as a consumer would, and every subpath it
// exports resolves to a file (jgwill/miadi-orchestration-kit#283).
import assert from "node:assert/strict"
import { existsSync, readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

const name = "@miadi/tide-contract"
const contract = await import(name)
const count = Object.keys(contract).length
assert.ok(count > 0, `${name} exports nothing`)
const pkg = JSON.parse(readFileSync(fileURLToPath(import.meta.resolve(`${name}/package.json`)), "utf8"))
for (const subpath of Object.keys(pkg.exports)) {
  const file = fileURLToPath(import.meta.resolve(name + subpath.slice(1)))
  assert.ok(existsSync(file), `${name} exports ${subpath}, and ${file} is absent`)
}
console.log(`${name} ${pkg.version} imports: ${count} exports, and its ${Object.keys(pkg.exports).length} subpaths resolve`)
