#!/usr/bin/env node
// asgo, asgox, asgoh as commands: each runs its shell function from shell/asgo.sh,
// with this package's bin/ first and the mct this package pins.
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readFileSync } from 'node:fs'

export function run(name) {
  const home = join(dirname(fileURLToPath(import.meta.url)), '..')
  const require = createRequire(import.meta.url)
  let dir = dirname(require.resolve('@miadi/chronicle-tui'))
  while (true) {
    try {
      if (JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).name === '@miadi/chronicle-tui') break
    } catch {}
    dir = dirname(dir)
  }
  const script = 'mct() { "$ASGO_NODE" "$ASGO_MCT" "$@"; }; source "$ASSEMBLY_TEAMS_HOME/shell/asgo.sh"; fn=$1; shift; "$fn" "$@"'
  const r = spawnSync('bash', ['-c', script, name, name, ...process.argv.slice(2)], {
    stdio: 'inherit',
    env: {
      ...process.env,
      ASSEMBLY_TEAMS_HOME: home,
      ASGO_NODE: process.execPath,
      ASGO_MCT: join(dir, 'dist/mct.js'),
      PATH: `${join(home, 'bin')}:${process.env.PATH}`,
    },
  })
  process.exit(r.status ?? 1)
}
