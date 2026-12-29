// node --test tests/miadi-coaia-launcher.test.mjs
// claude/miadi-coaia/bin/coaiajs-mcp.sh: which server it starts, and what it says when it has none.
// jgwill/miadi-orchestration-kit#400
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { fileURLToPath } from 'node:url'

const plugin = fileURLToPath(new URL('../claude/miadi-coaia', import.meta.url))
const bin = mkdtempSync(join(tmpdir(), 'miadi-coaia-'))
after(() => rmSync(bin, { recursive: true, force: true }))
for (const tool of ['bash', 'dirname']) symlinkSync(`/usr/bin/${tool}`, join(bin, tool))
const fake = (name) => {
  writeFileSync(join(bin, name), `#!/usr/bin/bash\necho "${name} $*"\n`)
  chmodSync(join(bin, name), 0o755)
  return join(bin, name)
}
const start = (env) => spawnSync('/usr/bin/bash', [join(plugin, 'bin/coaiajs-mcp.sh')], { encoding: 'utf8', env: { PATH: bin, ...env } })

test('with neither the package nor npx it stops and names the package, on stderr', () => {
  const run = start({ MIADI_COAIAJS_MCP_BIN: join(bin, 'absent') })
  assert.equal(run.status, 1)
  assert.equal(run.stdout, '')
  assert.match(run.stderr, /sudo apt install miadi-tools/)
})

test('the packaged server comes first, npx is the pinned fallback, and COAIAJS_MCP names a release', () => {
  const packaged = fake('packaged')
  fake('npx')
  assert.equal(start({ MIADI_COAIAJS_MCP_BIN: packaged }).stdout, 'packaged \n')
  assert.equal(start({ MIADI_COAIAJS_MCP_BIN: join(bin, 'absent') }).stdout, `npx --prefix ${plugin} -y -p coaiajs@0.10.0 coaiajs-mcp\n`)
  assert.match(start({ MIADI_COAIAJS_MCP_BIN: packaged, COAIAJS_MCP: 'coaiajs@9.9.9' }).stdout, /^npx .* -p coaiajs@9\.9\.9 coaiajs-mcp\n$/)
})

test('the fallback is the release miadi-tools pins', () => {
  const pin = readFileSync(new URL('../packages/miadi/deb/prep/miadi-tools.packages', import.meta.url), 'utf8').match(/^coaiajs@\S+/m)[0]
  assert.ok(readFileSync(join(plugin, 'bin/coaiajs-mcp.sh'), 'utf8').includes(`:-${pin}}`), pin)
})
