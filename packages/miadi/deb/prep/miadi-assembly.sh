#!/usr/bin/env bash
# prep/miadi-assembly.sh <stage>: see prep/miadi-chronicle-npm.sh. Ref: jgwill/miadi-orchestration-kit#213
exec bash "$(dirname "$0")/miadi-chronicle-npm.sh" "$1" miadi-assembly
