#!/usr/bin/env node
// assembly-init as a command: bin/assembly-init of this package, like assembly-install.js.
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const script = fileURLToPath(new URL('../bin/assembly-init', import.meta.url))
process.exit(spawnSync('bash', [script, ...process.argv.slice(2)], { stdio: 'inherit' }).status ?? 1)
