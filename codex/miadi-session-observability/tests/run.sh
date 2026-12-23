#!/usr/bin/env bash
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
python3 "$HERE/tests/native.test.py"
python3 "$HERE/tests/terminal-identity.test.py"
bash "$HERE/hooks/secret_capture_sanitizer.sh" --self-test
for suite in team-resolution episode-resolution binding-mission binding-user files-written publications artifact-comments workspace-clone-guard \
        session-lookup-guard tmux-server-guard secret-print-guard todos session-decisions; do
    bash "$HERE/tests/$suite.sh"
done
