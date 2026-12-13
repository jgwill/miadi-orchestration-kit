#!/usr/bin/env bash
# Stage the pinned upstream .deb, or also publish it with --publish.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
read -r version checksum < "$here/prep/miadi-retext.release"
asset="miadi-retext_${version}_amd64.deb"
url="https://github.com/miadisabelle/mia-retext/releases/download/v${version}/${asset}"
out="$here/dist/$asset"

verify() {
	printf '%s  %s\n' "$checksum" "$1" | sha256sum --check --status
}

mkdir -p "$here/dist"
if [[ ! -f "$out" ]] || ! verify "$out"; then
	staged=$(mktemp "$out.XXXXXX")
	trap 'rm -f "$staged"' EXIT
	curl --fail --silent --show-error --location --retry 2 "$url" --output "$staged"
	if ! verify "$staged"; then
		echo "SHA-256 mismatch for $asset" >&2
		exit 1
	fi
	chmod 0644 "$staged"
	mv -f "$staged" "$out"
fi

if [[ "$(dpkg-deb -f "$out" Package)" != miadi-retext ||
	"$(dpkg-deb -f "$out" Version)" != "$version" ||
	"$(dpkg-deb -f "$out" Architecture)" != amd64 ]]; then
	echo "Unexpected Debian metadata in $asset" >&2
	exit 1
fi

if [[ "${1:-}" == --publish ]]; then
	publish=${APT_PUBLISH:-/workspace/repos/miadisabelle/mia-parallel-code/scripts/apt-publish.sh}
	bash "$publish" "$out" "$url" >&2
fi

printf '%s\n' "$out"
