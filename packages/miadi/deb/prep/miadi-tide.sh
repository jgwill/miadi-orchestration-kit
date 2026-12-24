#!/usr/bin/env bash
# prep/miadi-tide.sh <stage>: add miadi-tide's built parts to its stage.
# build.sh runs it; nothing it adds is kept in git.
#   - /usr/bin/plannotator-tui, built from the fork at jgwill/Miadi's
#     runtime/plannotator-tui pin (the submodule commit, not the fork's main)
#   - /usr/lib/miadi-tide/: the review script, its pane-write guard, and the
#     daemon store's pruner (run by tide-store-prune.timer)
#   - /usr/share/miadi-tide/shell/line.bash: the shell's side of a draft, from
#     runtime/tide-runtime, loaded by /etc/profile.d/miadi-tide-line.sh
#   - /usr/share/miadi-tide/wheels/: ironsilk from runtime/tide-runtime and the
#     dependency wheels pinned in miadi-tide.constraints.txt, cp311-cp313
#   - /usr/share/miadi-tide/node/@miadi/{tide,tide-contract}: what `pnpm pack`
#     would publish, unpacked (the package is not an npm release), the contract
#     compiled here, and every file their package.json names checked to be there
#   - /usr/share/miadi-tide/SOURCE: where each part came from
# Sources: MIADI_SRC (/a/src/Miadi). The review loop and guard live in
# packages/tide/scripts; no Gaia checkout or host-specific skill installation.
# Build cache: MIADI_DEB_CACHE (~/.cache/miadi-deb). Needs git, rustup's cargo,
# python 3.11+ with pip (MIADI_TIDE_BUILD_PYTHON), node with npm, pnpm, tar. Ref: jgwill/miadi-orchestration-kit#55
set -euo pipefail
stage=${1:?usage: prep/miadi-tide.sh <stage>}
here=$(cd "$(dirname "$0")" && pwd)
MIADI_SRC=${MIADI_SRC:-/a/src/Miadi}
PANE_WRITE_GUARD_SRC=${PANE_WRITE_GUARD_SRC:-$MIADI_SRC/packages/tide/scripts/pane-write-guard.sh}
cache=${MIADI_DEB_CACHE:-$HOME/.cache/miadi-deb}/miadi-tide
lib=$stage/usr/lib/miadi-tide
share=$stage/usr/share/miadi-tide
mkdir -p "$cache" "$lib" "$share/wheels" "$share/node/@miadi" "$stage/usr/bin"

# where <repo> <path>: "<commit>" plus "+local changes" when the path is dirty
where() {
	local c
	c=$(git -C "$1" rev-parse --short=12 HEAD)
	if [ -n "$(git -C "$1" status --porcelain -- "$2")" ]; then c="$c+local changes"; fi
	echo "$c"
}

# 1. plannotator-tui at the pin
pin=$(git -C "$MIADI_SRC" ls-tree HEAD runtime/plannotator-tui | awk '{print $3}')
url=$(git -C "$MIADI_SRC" config -f .gitmodules submodule.runtime/plannotator-tui.url)
[ -n "$pin" ] && [ -n "$url" ] || { echo "prep: no runtime/plannotator-tui pin in $MIADI_SRC" >&2; exit 1; }
cargo_path=$PATH
[ -x "$HOME/.cargo/bin/cargo" ] && cargo_path=$HOME/.cargo/bin:$PATH
echo "prep: plannotator-tui $url @ ${pin:0:7}" >&2
PATH=$cargo_path cargo install --quiet --locked --ignore-rust-version \
	--git "$url" --rev "$pin" --root "$cache/cargo-$pin" plannotator-tui
install -m 0755 "$cache/cargo-$pin/bin/plannotator-tui" "$stage/usr/bin/plannotator-tui"

# 2. the review loop and its guard, side by side, and the daemon store's pruner
install -m 0755 "$MIADI_SRC/packages/tide/scripts/plannotator-tmux-review.sh" "$lib/plannotator-tmux-review.sh"
install -m 0755 "$MIADI_SRC/packages/tide/scripts/plannotator-agent-session.py" "$lib/plannotator-agent-session.py"
install -m 0755 "$PANE_WRITE_GUARD_SRC" "$lib/pane-write-guard.sh"
install -m 0755 "$MIADI_SRC/scripts/ops/tide-store-prune.sh" "$lib/tide-store-prune.sh"

# 3. the tide runtime's wheels: ironsilk plus the pinned dependencies. ironsilk needs Python 3.11 or
# later to build, and a conda python3 first on PATH can be 3.10 (jgi on gaia, 2026-12-14): the build
# takes MIADI_TIDE_BUILD_PYTHON, else the newest python3.13, 3.12 or 3.11 it finds.
py=${MIADI_TIDE_BUILD_PYTHON:-}
if [ -z "$py" ]; then
	for candidate in python3.13 python3.12 python3.11 /usr/bin/python3.13 /usr/bin/python3.12 /usr/bin/python3.11 python3; do
		p=$(command -v "$candidate" 2>/dev/null) || continue
		if "$p" -c 'import sys; sys.exit(sys.version_info < (3, 11))' 2>/dev/null && "$p" -m pip --version >/dev/null 2>&1; then
			py=$p; break
		fi
	done
fi
[ -n "$py" ] || { echo "prep: no python 3.11 or later with pip; set MIADI_TIDE_BUILD_PYTHON" >&2; exit 1; }
echo "prep: ironsilk built with $("$py" -V 2>&1) ($py)" >&2
"$py" -m pip wheel --quiet --no-deps --wheel-dir "$share/wheels" "$MIADI_SRC/runtime/tide-runtime"
# The ironsilk built here is the one this release names, which the Termux requirements pin. 0.1.98 was
# built from a checkout one version behind and went out without the repair it announced (2026-12-24).
want=$(sed -n 's/^ironsilk==//p' "$here/../termux/miadi-tide/prefix/share/miadi-tide/requirements.txt")
if [ -z "$want" ] || ! compgen -G "$share/wheels/ironsilk-$want-*.whl" >/dev/null; then
	echo "prep: this release names ironsilk ${want:-none}, and $MIADI_SRC built $(cd "$share/wheels" && ls ironsilk-*.whl). Set MIADI_SRC to a checkout at that version" >&2
	exit 1
fi
install -m 0644 "$here/miadi-tide.constraints.txt" "$share/wheels/constraints.txt"
for v in 3.11 3.12 3.13; do
	"$py" -m pip download --quiet --dest "$share/wheels" --only-binary=:all: \
		--python-version "$v" --implementation cp --platform manylinux2014_x86_64 \
		--platform manylinux_2_17_x86_64 --platform any \
		-r <(grep -v '^#' "$here/miadi-tide.constraints.txt")
done
chmod 0644 "$share/wheels"/*
install -D -m 0644 "$MIADI_SRC/runtime/tide-runtime/tide_runtime/shell/line.bash" "$share/shell/line.bash"

# 4. the @miadi/tide sources, as they would be published. They are packed from a scratch workspace
# holding the checkout's files, not its installed or built ones: @miadi/tide-contract is compiled
# there with the TypeScript the checkout's lockfile pins, and a fresh worktree with nothing
# installed gives the same package as one in use (jgwill/miadi-orchestration-kit#283).
ts=$(awk '/^  [^ ]/ {on = ($0 == "  packages/tide-contract:")} on && /^      typescript:/ {t = 1} on && t && /^        version: / {print $2; exit}' "$MIADI_SRC/pnpm-lock.yaml")
[ -n "$ts" ] || { echo "prep: $MIADI_SRC/pnpm-lock.yaml pins no typescript for packages/tide-contract" >&2; exit 1; }
tsc=$cache/typescript-$ts/node_modules/typescript/bin/tsc
[ -f "$tsc" ] || npm install --prefix "$cache/typescript-$ts" --ignore-scripts --no-audit --no-fund --loglevel=error "typescript@$ts" >&2
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
(cd "$MIADI_SRC" && git ls-files -z --cached --others --exclude-standard -- LICENSE packages/annotate-core/package.json packages/tide-contract packages/tide) \
	| tar -C "$MIADI_SRC" --null -T - -cf - | tar -C "$work" -xf -
printf 'packages:\n  - packages/*\n' > "$work/pnpm-workspace.yaml"
printf '{ "private": true }\n' > "$work/package.json"
# What `pnpm install` links: pnpm pack reads the version behind a workspace: range from it.
mkdir -p "$work/packages/tide/node_modules/@miadi"
ln -s ../../../annotate-core "$work/packages/tide/node_modules/@miadi/annotate-core"
echo "prep: @miadi/tide-contract compiled with typescript $ts" >&2
node "$tsc" -p "$work/packages/tide-contract" >&2
for p in tide-contract tide; do
	d=$share/node/@miadi/$p
	mkdir -p "$d" "$work/tgz/$p"
	(cd "$work/packages/$p" && pnpm pack --pack-destination "$work/tgz/$p") > "$work/pack.log" 2>&1 || { cat "$work/pack.log" >&2; exit 1; }
	tar -xzf "$work/tgz/$p"/*.tgz -C "$d" --strip-components=1 --no-same-owner
done
node "$here/packed-files.mjs" "$share/node/@miadi/tide-contract" "$share/node/@miadi/tide"
find "$share/node" -type d -exec chmod 0755 {} +
find "$share/node" -type f -exec chmod 0644 {} +

# 5. provenance
ironsilk=$(ls "$share/wheels"/ironsilk-*.whl | sed 's#.*/ironsilk-\([^-]*\)-.*#\1#')
{
	echo "plannotator-tui: $url @ $pin ($("$stage/usr/bin/plannotator-tui" --version 2>/dev/null))"
	echo "review loop: jgwill/Miadi packages/tide/scripts @ $(where "$MIADI_SRC" packages/tide/scripts)"
	echo "pane-write-guard.sh: $PANE_WRITE_GUARD_SRC"
	echo "tide-store-prune.sh: jgwill/Miadi scripts/ops/tide-store-prune.sh @ $(where "$MIADI_SRC" scripts/ops/tide-store-prune.sh)"
	echo "ironsilk $ironsilk: jgwill/Miadi runtime/tide-runtime @ $(where "$MIADI_SRC" runtime/tide-runtime)"
	for p in tide-contract tide; do
		echo "@miadi/$p $(sed -n 's/^  "version": "\(.*\)",/\1/p' "$share/node/@miadi/$p/package.json"): jgwill/Miadi packages/$p @ $(where "$MIADI_SRC" "packages/$p")"
	done
} > "$share/SOURCE"
chmod 0644 "$share/SOURCE"
cat "$share/SOURCE" >&2
