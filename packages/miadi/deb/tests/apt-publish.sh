#!/usr/bin/env bash
# apt-publish.sh against a local server, never the real repository: a publish keeps every package already
# in the index, and an index that cannot be read stops it before anything is written.
#   bash tests/apt-publish.sh <package.deb>    (as the account that holds the signing key)
set -euo pipefail
here=$(cd "$(dirname "$0")/.." && pwd)
deb=${1:?usage: tests/apt-publish.sh <package.deb>}
keys=${GNUPGHOME:-$HOME/.gnupg}; work=$(mktemp -d); server=
trap '[ -z "$server" ] || kill "$server"; rm -rf "$work"' EXIT
mkdir -p "$work/root/dists/stable/main/binary-amd64" "$work/home/.config"
index=$work/root/dists/stable/main/binary-amd64/Packages
cat > "$work/server.py" <<'PY'
import http.server, pathlib, sys
root, flag = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
class H(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        f = root / self.path.lstrip("/")
        code = 503 if flag.exists() else 200 if f.is_file() else 404
        body = f.read_bytes() if code == 200 else b"no"
        self.send_response(code); self.send_header("Content-Length", str(len(body))); self.end_headers(); self.wfile.write(body)
    def do_PUT(self):
        f = root / self.path.lstrip("/"); f.parent.mkdir(parents=True, exist_ok=True)
        f.write_bytes(self.rfile.read(int(self.headers["Content-Length"])))
        self.send_response(200); self.send_header("Content-Length", "0"); self.end_headers()
    def log_message(self, *a): pass
s = http.server.ThreadingHTTPServer(("127.0.0.1", 0), H)
pathlib.Path(sys.argv[3]).write_text(str(s.server_port)); s.serve_forever()
PY
python3 "$work/server.py" "$work/root" "$work/down" "$work/port" & server=$!
for _ in $(seq 50); do [ -s "$work/port" ] && break; sleep 0.1; done
publish() { # the real HOME's token is never read: HOME is empty, the keyring is named
	HOME="$work/home" GNUPGHOME="$keys" APT_PUBLISH_TOKEN=test \
		APT_BASE_URL="http://127.0.0.1:$(cat "$work/port")" bash "$here/apt-publish.sh" "$@"
}
count() { grep -c '^Package:' "$index"; }
publish "$deb" > "$work/log" 2>&1 || { cat "$work/log"; exit 1; }
[ "$(count)" = 1 ] && echo "ok: an absent index starts one"
printf '\nPackage: other-app\nVersion: 1.0\nArchitecture: amd64\nFilename: pool/main/other.deb\n' >> "$index"
publish "$deb" > "$work/log" 2>&1 || { cat "$work/log"; exit 1; }
[ "$(count)" = 2 ] && grep -q '^Package: other-app' "$index" && echo "ok: the other apps' packages are kept"
before=$(cd "$work/root" && find . -type f -exec sha256sum {} + | sort | sha256sum)
touch "$work/down"
if publish "$deb" > "$work/log" 2>&1; then echo "FAIL: published over an index it could not read"; exit 1; fi
grep -q 'nothing published' "$work/log"
[ "$before" = "$(cd "$work/root" && find . -type f -exec sha256sum {} + | sort | sha256sum)" ] && echo "ok: an unreadable index stops the publish, nothing written"
