#!/usr/bin/env node
// assembly-install as a command: bin/assembly-install of this package. A JavaScript
// entry like the others, because some installers run every command with node.
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const script = fileURLToPath(new URL('../bin/assembly-install', import.meta.url))
process.exit(spawnSync('bash', [script, ...process.argv.slice(2)], { stdio: 'inherit' }).status ?? 1)
