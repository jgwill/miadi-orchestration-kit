#!/usr/bin/env bash
# prep/miadi-twine.sh <stage>: the companion command, and the files of its lock.
# Tweego and Chapbook are fetched from the addresses in packages/miadi-twine/companion-toolchain.lock.json and
# kept only when their digests are the lock's. The format is built here and must have the lock's digest too.
# Its tests run first. Build cache: MIADI_DEB_CACHE (~/.cache/miadi-deb). Needs node 22 or later.
# Ref: jgwill/miadi-orchestration-kit#257
set -euo pipefail
stage=${1:?usage: prep/miadi-twine.sh <stage>}
src=$(cd "$(dirname "$0")/../../../miadi-twine" && pwd)
cache=${MIADI_DEB_CACHE:-$HOME/.cache/miadi-deb}/miadi-twine
lib=$stage/usr/lib/miadi-twine share=$stage/usr/share/miadi-twine doc=$stage/usr/share/doc/miadi-twine
version=$(sed -n 's/^  "lock_version": "\(.*\)",$/\1/p' "$src/companion-toolchain.lock.json")
[ -n "$version" ] || { echo "prep: the lock has no version" >&2; exit 1; }

node "$src/scripts/fetch-upstream.mjs" "$cache" >&2
MIADI_TWINE_UPSTREAM=$cache node --test --test-reporter=dot "$src/tests/companion.test.mjs" >&2

mkdir -p "$lib" "$share/$version/notices" "$share/starter" "$doc"
cp -R "$src/bin" "$src/lib" "$src/words" "$src/schema" "$src/fixtures" "$src/package.json" "$src/companion-toolchain.lock.json" "$lib/"
cp "$cache/tweego" "$cache/format.js" "$src/companion-toolchain.lock.json" "$share/$version/"
cp "$src/LICENSE" "$src"/notices/*.LICENSE "$src"/notices/*.txt "$share/$version/notices/"
cp "$src/format/GRAMMAR.md" "$src/README.md" "$doc/"

# The starter: the example as a page to read or to import in Twine, its source, and the manifest it comes from.
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
format=$(node -p 'JSON.parse(require("fs").readFileSync(process.argv[1])).pins.find((p) => p.role === "story_format").version' "$src/companion-toolchain.lock.json")
install -D -m 0644 "$cache/format.js" "$work/$version/formats/miadi-companion-$format/format.js"
install -D -m 0755 "$cache/tweego" "$work/$version/tweego"
MIADI_TWINE_ROOT=$work node "$src/bin/companion.mjs" book "$src/fixtures/companion/example/companion.json" --film "$src/fixtures/companion/example/film" --title "The seed library" --out "$work/book" >&2
cp "$work/book/book.html" "$share/starter/seed-library.html"
cp "$work/book/book.twee" "$share/starter/seed-library.twee"
cp "$src/fixtures/companion/example/companion.json" "$share/starter/companion.json"

{
	printf 'Format: https://www.debian.org/doc/packaging-manuals/copyright-format/1.0/\nUpstream-Name: miadi-twine\nSource: https://github.com/jgwill/miadi-orchestration-kit\n\n'
	printf 'Files: *\nCopyright: %s\nLicense: Expat\n\n' "$(sed -n 's/^Copyright (c) //p' "$src/LICENSE")"
	printf 'Files: usr/share/miadi-twine/*/format.js\nCopyright: %s\n %s\nLicense: Expat\nComment: Chapbook 2.3.1 is inside, unchanged, with the libraries its file holds.\n The notices follow, and are in the file itself.\n\n' "$(sed -n 's/^Copyright (c) //p' "$src/LICENSE")" "$(sed -n 's/^Copyright (c) //p' "$src/notices/chapbook-2.3.1.LICENSE")"
	printf 'Files: usr/share/miadi-twine/*/tweego\nCopyright: see below\nLicense: BSD-2-Clause\nComment: Tweego 2.1.1, the binary of its official release.\n\n'
	for notice in "$src/LICENSE" "$src"/notices/*.LICENSE "$src"/notices/*.txt "$src"/notices/tweego-2.1.1-bundled/*; do
		printf '%s\n' "---- $(basename "$notice") ----"
		cat "$notice"
		printf '\n'
	done
} > "$doc/copyright"
find "$stage/usr/lib" "$stage/usr/share" -type f -exec chmod 0644 {} +
chmod 0755 "$share/$version/tweego"
echo "miadi-twine: lock $version, format $format, sha256 $(sha256sum "$cache/format.js" | cut -d' ' -f1)" >&2
