// node --test tests/use-packaged.test.mjs
// miadi-config use-packaged against real npm, two Node roots and a registry served here: what it
// removes, what it keeps and why, and that a package which used a removed one still loads.
// jgwill/miadi-orchestration-kit#399
import assert from 'node:assert/strict'
import { execFile, execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

const run = promisify(execFile)
const script = join(dirname(fileURLToPath(import.meta.url)), '../miadi-config/usr/share/miadi/use-packaged.mjs')
const npmDir = realpathSync(join(dirname(realpathSync(process.execPath)), '../lib/node_modules/npm'))
const work = mkdtempSync(join(tmpdir(), 'use-packaged-'))
const home = join(work, 'home')
const slash = join(work, 'slash')
const old = join(home, '.nvm/versions/node/v22.0.0')
const now = join(home, '.nvm/versions/node/v24.0.0')
const tarballs = new Map()
let registry, env

function release(name, version, { bin, dependencies } = {}) {
  const dir = join(work, 'src', `${name}-${version}`, 'package')
  mkdirSync(dir, { recursive: true })
  const lines = Object.keys(dependencies ?? {}).map((dep) => `require(${JSON.stringify(dep)});`).join('\n')
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name, version, main: 'index.js', ...(bin ? { bin: Object.fromEntries(bin.map((b) => [b, 'index.js'])) } : {}), ...(dependencies ? { dependencies } : {}) }))
  writeFileSync(join(dir, 'index.js'), `#!/usr/bin/env node\n${lines}\nif (require.main === module) console.log('${name} ${version}')\n`)
  const file = join(work, `${name}-${version}.tgz`)
  execFileSync('tar', ['czf', file, '-C', dirname(dir), 'package'])
  tarballs.set(`${name}-${version}`, { file, manifest: JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) })
}

const npm = (root, ...args) => run(process.execPath, [join(npmDir, 'bin/npm-cli.js'), ...args, '-g', '--prefix', root, '--no-audit', '--no-fund'], { env })
const use = async (extra = {}, ...args) => (await run(process.execPath, [script, ...args], { env: { ...env, ...extra } })).stdout

function wrapper(command, deb, name, version) {
  mkdirSync(join(slash, 'usr/bin'), { recursive: true })
  mkdirSync(join(slash, 'usr/lib', deb, 'node_modules', name), { recursive: true })
  writeFileSync(join(slash, 'usr/bin', command), `#!/bin/sh\n# ${command}\nexec /usr/lib/miadi-node/bin/node /usr/lib/${deb}/node_modules/${name}/index.js "$@"\n`)
  chmodSync(join(slash, 'usr/bin', command), 0o755)
  writeFileSync(join(slash, 'usr/lib', deb, 'node_modules', name, 'package.json'), JSON.stringify({ name, version }))
}

before(async () => {
  for (const [name, version, more] of [
    ['tool', '1.0.0', { bin: ['tool'] }], ['tool', '1.1.0', { bin: ['tool'] }],
    ['served', '1.0.0', { bin: ['served'] }], ['ahead', '2.0.0', { bin: ['ahead'] }],
    ['wide', '1.0.0', { bin: ['wide', 'wide-extra'] }], ['other', '1.0.0', { bin: ['other'] }],
    ['keeper', '3.0.0', { bin: ['keeper'], dependencies: { tool: '^1.0.0' } }],
  ]) release(name, version, more)
  registry = createServer((request, response) => {
    const name = request.url.slice(1)
    if (name.endsWith('.tgz')) return response.end(readFileSync(join(work, name)))
    const versions = {}
    for (const { file, manifest } of tarballs.values()) {
      if (manifest.name !== name) continue
      const integrity = `sha512-${createHash('sha512').update(readFileSync(file)).digest('base64')}`
      versions[manifest.version] = { ...manifest, dist: { tarball: `http://127.0.0.1:${registry.address().port}/${name}-${manifest.version}.tgz`, integrity } }
    }
    if (!Object.keys(versions).length) { response.statusCode = 404; return response.end('{}') }
    response.end(JSON.stringify({ name, 'dist-tags': { latest: Object.keys(versions).at(-1) }, versions }))
  })
  await new Promise((done) => registry.listen(0, '127.0.0.1', done))
  for (const root of [old, now]) {
    mkdirSync(join(root, 'bin'), { recursive: true })
    mkdirSync(join(root, 'lib/node_modules'), { recursive: true })
    symlinkSync(realpathSync(process.execPath), join(root, 'bin/node'))
    cpSync(npmDir, join(root, 'lib/node_modules/npm'), { recursive: true })
  }
  writeFileSync(join(work, 'ps'), '')
  env = {
    PATH: `${now}/bin:${old}/bin:/usr/bin:/bin`, HOME: home, MIADI_PACKAGED_ROOT: slash, MIADI_PS: join(work, 'ps'),
    npm_config_registry: `http://127.0.0.1:${registry.address().port}/`, npm_config_cache: join(work, 'cache'), npm_config_update_notifier: 'false',
  }
  wrapper('tool', 'miadi-tools', 'tool', '1.1.0')
  wrapper('served', 'miadi-tools', 'served', '1.0.0')
  wrapper('ahead', 'miadi-tools', 'ahead', '1.0.0')
  wrapper('wide', 'miadi-tools', 'wide', '1.0.0')
  await npm(old, 'install', 'tool@1.0.0')
  // In one command, as a sweep installs them: npm then lets keeper use the global tool.
  await npm(now, 'install', 'tool@1.1.0', 'served@1.0.0', 'ahead@2.0.0', 'wide@1.0.0', 'other@1.0.0', 'keeper@3.0.0')
  mkdirSync(join(home, '.config/systemd/user'), { recursive: true })
  writeFileSync(join(home, '.config/systemd/user/web.service'), `[Service]\nEnvironment=SECRET=do-not-print SERVED_BIN=${now}/bin/served\n`)
})
after(() => { registry.close(); rmSync(work, { recursive: true, force: true }) })

test('keeper uses the global copy of tool, which is the case a plain uninstall breaks', () => {
  assert.equal(existsSync(join(now, 'lib/node_modules/keeper/node_modules/tool')), false)
})

test('--check says what would happen and changes nothing', async () => {
  const out = await use({}, '--check')
  assert.match(out, /would remove tool 1\.0\.0 in ~\/\.nvm\/versions\/node\/v22\.0\.0/)
  assert.match(out, /would remove tool 1\.1\.0 in ~\/\.nvm\/versions\/node\/v24\.0\.0/)
  assert.match(out, /would install again keeper@3\.0\.0/)
  assert.ok(existsSync(join(now, 'bin/tool')) && existsSync(join(old, 'bin/tool')))
})

test('a copy a running process names stays while it runs', async () => {
  writeFileSync(join(work, 'ps'), `  4242 node ${old}/bin/tool watch\n  4243 node ${now}/bin/tool-other\n`)
  const out = await use({}, '--check')
  assert.match(out, /kept     tool 1\.0\.0 in \S+v22\.0\.0: named by running process 4242/)
  assert.match(out, /would remove tool 1\.1\.0/, 'a longer name is another command')
  writeFileSync(join(work, 'ps'), '')
})

test('it removes the older Node\'s copy first, keeps what is in use, newer or wider, and keeper still runs', async () => {
  const out = await use()
  assert.ok(out.indexOf('removed  tool 1.0.0') < out.indexOf('removed  tool 1.1.0'))
  assert.match(out, /kept     served 1\.0\.0 .*named by ~\/\.config\/systemd\/user\/web\.service/)
  assert.match(out, /kept     ahead 2\.0\.0 .*newer than the 1\.0\.0 miadi-tools carries/)
  assert.match(out, /kept     wide 1\.0\.0 .*wide-extra has no packaged copy/)
  assert.doesNotMatch(out, /do-not-print|other/)
  assert.equal(existsSync(join(now, 'bin/tool')) || existsSync(join(old, 'bin/tool')), false)
  for (const command of ['served', 'ahead', 'wide', 'other']) assert.ok(existsSync(join(now, 'bin', command)), command)
  const { stdout } = await run(join(now, 'bin/keeper'), [], { env })
  assert.equal(stdout.trim(), 'keeper 3.0.0')
})

test('a second run removes nothing more', async () => {
  assert.doesNotMatch(await use(), /removed|again|failed/)
})
