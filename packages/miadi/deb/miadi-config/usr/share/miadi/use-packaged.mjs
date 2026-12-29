// use-packaged.mjs [--check] — this account runs the commands the Miadi packages install.
//
// An npm copy of a packaged command comes first on PATH and hides it. This removes such copies from
// every npm root the account owns: each Node under nvm, and each npm prefix on PATH. It is run by
// `miadi-config use-packaged`. jgwill/miadi-orchestration-kit#399
//
// A copy stays, and the line says why, when:
//   - a service, a settings file or a running process names it by its path. Removing it would stop that.
//   - it is newer than the packaged release. Upgrade the package first.
//   - it is a link to a checkout, or it also gives a command no package carries.
// The older Nodes go first: PATH can hold several, and the next copy would take over
// (jgwill/miadi-orchestration-kit#284).
// npm lets global packages use each other's modules. A package that stays and used a removed one is
// installed again at the release it has, so it carries its own copy.
//
// Tests set MIADI_PACKAGED_ROOT (a directory standing for /) and MIADI_PS (a file standing for ps).

import { execFileSync, spawnSync } from 'node:child_process'
import { accessSync, constants, existsSync, lstatSync, readdirSync, readFileSync, realpathSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

const check = process.argv.includes('--check')
const slash = process.env.MIADI_PACKAGED_ROOT ?? ''
const home = homedir()
const read = (file) => { try { return readFileSync(file, 'utf8') } catch { return '' } }
const json = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')) } catch { return null } }
const list = (dir) => { try { return readdirSync(dir) } catch { return [] } }
const tilde = (path) => (path.startsWith(`${home}/`) ? `~${path.slice(home.length)}` : path)

if (process.getuid?.() === 0 && !slash) {
  console.error('miadi-config: run use-packaged as the account whose copies hide the packaged commands, not as root')
  process.exit(1)
}

/** npm name -> { deb, version, commands }, read from the wrappers in /usr/bin. */
function packagedCommands() {
  const found = new Map()
  for (const command of list(`${slash}/usr/bin`)) {
    const file = `${slash}/usr/bin/${command}`
    try { if (!lstatSync(file).isFile() || lstatSync(file).size > 4096) continue } catch { continue }
    const at = read(file).match(/^exec \/usr\/lib\/miadi-node\/bin\/node \/usr\/lib\/([^/\s]+)\/node_modules\/((?:@[^/\s]+\/)?[^/\s]+)\//m)
    if (!at) continue
    const [, deb, name] = at
    const entry = found.get(name) ?? { deb, version: json(`${slash}/usr/lib/${deb}/node_modules/${name}/package.json`)?.version, commands: new Set() }
    entry.commands.add(command)
    found.set(name, entry)
  }
  return found
}

/** The npm roots this account can write, the ones further down PATH first. */
function npmRoots() {
  const nvm = join(process.env.NVM_DIR || join(home, '.nvm'), 'versions/node')
  const onPath = (process.env.PATH ?? '').split(':').filter((dir) => dir.endsWith('/bin')).map(dirname)
  const roots = []
  for (const root of [...onPath, ...list(nvm).map((version) => join(nvm, version))]) {
    const modules = join(root, 'lib/node_modules')
    try { accessSync(modules, constants.W_OK) } catch { continue }
    if (!existsSync(join(modules, 'npm/bin/npm-cli.js')) || !existsSync(join(root, 'bin/node'))) continue
    const real = realpathSync(root)
    if (!roots.includes(real)) roots.push(real)
  }
  return roots.reverse()
}

function globals(root) {
  const modules = join(root, 'lib/node_modules')
  return list(modules)
    .flatMap((name) => (name.startsWith('@') ? list(join(modules, name)).map((sub) => `${name}/${sub}`) : [name]))
    .filter((name) => !name.split('/').pop().startsWith('.'))
}

const commandsOf = (name, manifest) =>
  typeof manifest.bin === 'string' ? [name.split('/').pop()] : Object.keys(manifest.bin ?? {})

function newer(a, b) {
  const [x, y] = [a, b].map((v) => String(v).split('-')[0].split('.').map(Number))
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0)
  return false
}

/** What can name a copy by its path: [where it is, its text]. The text is searched, never printed. */
function places() {
  const out = []
  const units = (dir, depth = 0) => {
    for (const name of list(dir)) {
      const file = join(dir, name)
      let stat
      try { stat = lstatSync(file) } catch { continue }
      if (stat.isDirectory() && depth < 2) units(file, depth + 1)
      else if (stat.isFile()) out.push([tilde(file), read(file)])
    }
  }
  units(join(home, '.config/systemd/user'))
  units(`${slash}/etc/systemd/system`)
  for (const name of list(`${slash}/etc/miadi`)) out.push([`/etc/miadi/${name}`, read(`${slash}/etc/miadi/${name}`)])
  for (const name of ['.bashrc', '.profile', '.bash_profile', '.env', '.miadi/person.env', '.claude/settings.json', '.codex/config.toml', '.gemini/settings.json']) {
    out.push([`~/${name}`, read(join(home, name))])
  }
  // .claude.json also keeps history: only what it launches counts.
  const claude = json(join(home, '.claude.json'))
  if (claude) {
    const servers = [claude.mcpServers, ...Object.values(claude.projects ?? {}).map((project) => project?.mcpServers)]
    out.push(['the MCP servers of ~/.claude.json', JSON.stringify(servers)])
  }
  const cron = spawnSync('crontab', ['-l'], { encoding: 'utf8' })
  if (cron.stdout) out.push(['the crontab', cron.stdout])
  const ps = process.env.MIADI_PS
    ? read(process.env.MIADI_PS)
    : execFileSync('ps', ['-eo', 'pid=,args='], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  for (const line of ps.split('\n')) {
    const at = line.trim().match(/^(\d+)\s+(.*)$/)
    if (at && Number(at[1]) !== process.pid) out.push([`running process ${at[1]}`, at[2]])
  }
  return out
}

function npm(root, ...args) {
  const run = spawnSync(join(root, 'bin/node'), [join(root, 'lib/node_modules/npm/bin/npm-cli.js'), ...args, '-g', '--prefix', root, '--no-audit', '--no-fund', '--no-update-notifier', '--loglevel=error'], {
    encoding: 'utf8',
    env: { ...process.env, PATH: `${root}/bin:${process.env.PATH}` },
  })
  return { ok: run.status === 0, text: `${run.stdout ?? ''}${run.stderr ?? ''}`.trim() }
}

/** The packages that stay and used a module of a package in `names` as their own dependency. */
function borrowers(root, names) {
  const modules = join(root, 'lib/node_modules')
  const borrows = (dir) => {
    const manifest = json(join(dir, 'package.json'))
    for (const dep of Object.keys(manifest?.dependencies ?? {})) {
      if (!names.has(dep)) continue
      let at = dir
      let own = false
      while (at.startsWith(`${modules}/`)) {
        if (existsSync(join(at, 'node_modules', dep))) { own = true; break }
        at = dirname(at)
      }
      if (!own) return true
    }
    const nested = join(dir, 'node_modules')
    return list(nested).some((name) => (name.startsWith('@')
      ? list(join(nested, name)).some((sub) => borrows(join(nested, name, sub)))
      : !name.startsWith('.') && borrows(join(nested, name))))
  }
  return globals(root).filter((name) => name !== 'npm' && !names.has(name) && !lstatSync(join(modules, name)).isSymbolicLink() && borrows(join(modules, name)))
}

const packaged = packagedCommands()
if (packaged.size === 0) {
  console.log('note     no Miadi package here installs a command from npm: nothing to do')
  process.exit(0)
}
const named = places()
let failed = 0
let hiding = 0
for (const root of npmRoots()) {
  const modules = join(root, 'lib/node_modules')
  const remove = new Map()
  for (const name of globals(root)) {
    const carried = packaged.get(name)
    if (!carried) continue
    hiding++
    const manifest = json(join(modules, name, 'package.json')) ?? {}
    const commands = commandsOf(name, manifest)
    const what = `${name} ${manifest.version} in ${tilde(root)}`
    const kept = (why) => console.log(`kept     ${what}: ${why}`)
    if (lstatSync(join(modules, name)).isSymbolicLink()) { kept(`it links to ${tilde(realpathSync(join(modules, name)))}`); continue }
    const alone = commands.filter((command) => !carried.commands.has(command))
    if (alone.length) { kept(`${alone.join(', ')} has no packaged copy`); continue }
    if (newer(manifest.version, carried.version)) { kept(`newer than the ${carried.version} ${carried.deb} carries. Upgrade ${carried.deb} first`); continue }
    const paths = [join(modules, name), ...commands.map((command) => join(root, 'bin', command))]
    const escaped = paths.map((path) => path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')
    const pattern = new RegExp(`(?:${escaped})(?![\\w.-])`)
    const users = named.filter(([, text]) => pattern.test(text)).map(([where]) => where)
    if (users.length) { kept(`named by ${users.slice(0, 3).join(', ')}${users.length > 3 ? ` and ${users.length - 3} more` : ''}`); continue }
    remove.set(name, `${what} (${commands.join(', ')}: ${carried.deb} has ${carried.version})`)
  }
  if (remove.size === 0) continue
  const again = borrowers(root, new Set(remove.keys())).map((name) => `${name}@${json(join(modules, name, 'package.json')).version}`)
  if (check) {
    for (const line of remove.values()) console.log(`would remove ${line}`)
    for (const spec of again) console.log(`would install again ${spec}, which uses a module of a removed package`)
    continue
  }
  const gone = npm(root, 'uninstall', ...remove.keys())
  if (!gone.ok) { failed++; console.log(`failed   npm uninstall in ${tilde(root)}: ${gone.text}`); continue }
  for (const line of remove.values()) console.log(`removed  ${line}`)
  if (again.length) {
    const back = npm(root, 'install', ...again)
    if (back.ok) console.log(`again    ${again.join(' ')}: each used a module of a removed package and now carries its own`)
    else { failed++; console.log(`failed   these used a module of a removed package, run it again: npm install -g ${again.join(' ')}\n${back.text}`) }
  }
}
if (hiding === 0) console.log(`ok       no npm copy in this account of the ${packaged.size} packages the Miadi packages carry`)
else if (!check) console.log('note     a shell that already ran one of these remembers its old path: hash -r')
process.exit(failed ? 1 : 0)
