#!/usr/bin/env bash
# prep/miadi-tools.sh <stage>: see prep/miadi-chronicle-npm.sh. Ref: jgwill/miadi-orchestration-kit#399
exec bash "$(dirname "$0")/miadi-chronicle-npm.sh" "$1" miadi-tools
