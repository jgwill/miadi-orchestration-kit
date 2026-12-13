#!/usr/bin/env bash
# Build every package here (a directory with DEBIAN/control) into dist/.
# Each gets /usr/share/doc/<package>/copyright from LICENSE.
#   bash build.sh            -> dist/<package>_<version>_<arch>.deb, one path per line
#   bash build.sh <package>  -> only that package
# The Retext add-on is staged from its pinned GitHub Release.
# <arch> is the control file's Architecture. A package with prep/<package>.sh
# has it run as `prep/<package>.sh <stage>` after the tree's modes are set, to
# add what is built rather than kept in git (a binary, wheels); it sets its own
# file modes.
# A package with a directory under termux/ also gets a Termux build,
#   -> dist/termux/<package>_<version>_all.deb (termux/README.md). A directory
# under termux/ with no Ubuntu package beside it is a Termux-only package: its
# control file carries its own Version and it needs no include file.
#   bash build.sh termux/<package>  -> only that package's Termux build
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
stage=
trap 'rm -rf "$stage"' EXIT
mkdir -p "$here/dist"

copyright() { # copyright <package>: the Debian copyright file, from LICENSE
	printf 'Format: https://www.debian.org/doc/packaging-manuals/copyright-format/1.0/\n'
	printf 'Upstream-Name: %s\nSource: https://github.com/jgwill/miadi-orchestration-kit\n\n' "$1"
	printf 'Files: *\nCopyright: %s\nLicense: Expat\n' "$(sed -n 's/^Copyright (c) //p' "$here/LICENSE")"
	sed -n '/^Permission/,$p' "$here/LICENSE" | sed 's/^$/./; s/^/ /'
}

only=${1:-}
termux_only=
case "$only" in termux/*) only=${only#termux/} termux_only=1 ;; esac
for control in "$here"/*/DEBIAN/control; do
	[ -z "$termux_only" ] || continue
	root=$(dirname "$(dirname "$control")")
	package=$(sed -n 's/^Package: //p' "$control")
	[ -z "$only" ] || [ "$package" = "$only" ] || continue
	version=$(sed -n 's/^Version: //p' "$control")
	arch=$(sed -n 's/^Architecture: //p' "$control")
	stage=$(mktemp -d)
	cp -a "$root/." "$stage/"
	# Running the tests from the source tree leaves bytecode beside the scripts;
	# it is git-ignored, and it must not reach a package either (#66).
	find "$stage" -name __pycache__ -type d -prune -exec rm -rf {} +
	find "$stage" -type d -exec chmod 0755 {} +
	find "$stage" -type f -exec chmod 0644 {} +
	if [ -d "$stage/usr/bin" ]; then find "$stage/usr/bin" -type f -exec chmod 0755 {} +; fi
	for script in preinst postinst prerm postrm; do
		if [ -f "$stage/DEBIAN/$script" ]; then chmod 0755 "$stage/DEBIAN/$script"; fi
	done
	if [ -f "$here/prep/$package.sh" ]; then
		bash "$here/prep/$package.sh" "$stage" >&2
		# Directories prep created carry the builder's umask (007 on gaia): make them traversable.
		find "$stage" -type d -exec chmod 0755 {} +
	fi
	mkdir -p "$stage/usr/share/doc/$package"
	# Third-party runtimes carry their own notices, not the kit's MIT claim.
	if [ ! -f "$stage/usr/share/doc/$package/copyright" ]; then
		copyright "$package" > "$stage/usr/share/doc/$package/copyright"
	fi
	chmod 0755 "$stage/usr" "$stage/usr/share" "$stage/usr/share/doc" "$stage/usr/share/doc/$package"
	chmod 0644 "$stage/usr/share/doc/$package/copyright"
	out="$here/dist/${package}_${version}_${arch}.deb"
	# Pinned binary bundles may select fast compression and stable timestamps (#135).
	compression_args=()
	if [ -f "$here/prep/$package.compression" ]; then
		read -r compressor level < "$here/prep/$package.compression"
		compression_args+=("-Z$compressor" "-z${level:-6}")
	fi
	if [ -f "$here/prep/$package.epoch" ]; then
		SOURCE_DATE_EPOCH=$(<"$here/prep/$package.epoch") dpkg-deb "${compression_args[@]}" --root-owner-group --build "$stage" "$out" >/dev/null
	else
		dpkg-deb "${compression_args[@]}" --root-owner-group --build "$stage" "$out" >/dev/null
	fi
	rm -rf "$stage"
	echo "$out"
done

if [[ -z "$termux_only" && ( -z "$only" || "$only" == miadi-retext ) ]]; then
	bash "$here/retext-release.sh"
fi

# Termux builds: the same tree, the paths termux/<package>/include names,
# relocated under the Termux prefix.
PREFIX=/data/data/com.termux/files/usr
for control in "$here"/termux/*/control; do
	[ -f "$control" ] || continue
	variant=$(dirname "$control")
	package=$(basename "$variant")
	[ -z "$only" ] || [ "$package" = "$only" ] || continue
	if [ -f "$here/$package/DEBIAN/control" ]; then
		version=$(sed -n 's/^Version: //p' "$here/$package/DEBIAN/control")
	else
		version=$(sed -n 's/^Version: //p' "$control")
	fi
	stage=$(mktemp -d)
	mkdir -p "$stage/DEBIAN" "$stage$PREFIX"
	sed "s/@VERSION@/$version/" "$control" > "$stage/DEBIAN/control"
	# A Termux revision of the Ubuntu version (`Version: @VERSION@-1`) names the build.
	version=$(sed -n 's/^Version: //p' "$stage/DEBIAN/control")
	for script in postinst prerm; do
		if [ -f "$variant/$script" ]; then install -m 0755 "$variant/$script" "$stage/DEBIAN/$script"; fi
	done
	while IFS= read -r path; do
		[ -n "$path" ] || continue
		mkdir -p "$stage$PREFIX/$(dirname "${path#usr/}")"
		cp -a "$here/$package/$path" "$stage$PREFIX/${path#usr/}"
	done < <(cat "$variant/include" 2>/dev/null || true)
	# termux/<package>/prefix/: what only the Termux build has, laid out as under the prefix.
	if [ -d "$variant/prefix" ]; then cp -a "$variant/prefix/." "$stage$PREFIX/"; fi
	find "$stage" -name __pycache__ -type d -prune -exec rm -rf {} +
	find "$stage$PREFIX" -type f -exec sed -i "s#/usr/#$PREFIX/#g; s#/etc/miadi#$PREFIX/etc/miadi#g" {} +
	find "$stage" -type d -exec chmod 0755 {} +
	find "$stage$PREFIX" -type f -exec chmod 0644 {} +
	if [ -d "$stage$PREFIX/bin" ]; then find "$stage$PREFIX/bin" -type f -exec chmod 0755 {} +; fi
	mkdir -p "$stage$PREFIX/share/doc/$package"
	chmod 0755 "$stage$PREFIX/share" "$stage$PREFIX/share/doc" "$stage$PREFIX/share/doc/$package"
	copyright "$package" > "$stage$PREFIX/share/doc/$package/copyright"
	chmod 0644 "$stage$PREFIX/share/doc/$package/copyright"
	mkdir -p "$here/dist/termux"
	out="$here/dist/termux/${package}_${version}_all.deb"
	dpkg-deb --root-owner-group --build "$stage" "$out" >/dev/null
	rm -rf "$stage"
	echo "$out"
done
