#!/usr/bin/env bash
# ensure.sh — start phone-capture if it is not answering, and keep tailscale serve in
# front of it. Idempotent and lock-guarded, so every session start may run it.
#
#   ensure.sh                report in plain text (used by /mia-listen phone)
#   ensure.sh --hook         read the SessionStart payload on stdin, print hook JSON
#   ensure.sh --install-unit install the systemd user unit miadi-phone-capture.service, so the
#                            service starts at boot whether or not a companion seat exists, and
#                            wakes a seat that runs no listener (jgwill/miadi-orchestration-kit#193)
#   ensure.sh --serve        what that unit runs: prepare, then run the service in the foreground
#
# Does nothing on a host without $MIADI_CHRONICLE_ROOT. Without the unit the service runs detached
# (setsid) and outlives the session that started it. With the unit enabled, starting and restarting
# go through systemd. Its log is <state>/service.log, or the unit's journal.
set -uo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
mode="${1:-}"
port="${MIADI_PHONE_CAPTURE_PORT:-8771}"
https_port="${MIADI_PHONE_CAPTURE_HTTPS_PORT:-8443}"
state="${MIADI_PHONE_CAPTURE_STATE_DIR:-${XDG_STATE_HOME:-$HOME/.local/state}/miadi-phone-capture}"
log="$state/service.log"
payload=""
[ "$mode" = "--hook" ] && payload="$(cat 2>/dev/null || true)"

# One line out. In hook mode: context for the model always, a visible message only
# when something changed or failed.
report() { # $1 visible-or-empty  $2 context
  if [ "$mode" = "--hook" ]; then
    VISIBLE="$1" CONTEXT="$2" node -e '
      const out = { hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: process.env.CONTEXT } };
      if (process.env.VISIBLE) out.systemMessage = process.env.VISIBLE;
      console.log(JSON.stringify(out));'
  else
    echo "${1:-$2}"
  fi
  exit 0
}

answering() {
  curl -s -m 2 "http://127.0.0.1:$port/api/health" 2>/dev/null | grep -q '"capture"'
}

unit=miadi-phone-capture.service
unit_enabled() {
  command -v systemctl >/dev/null && [ "$(systemctl --user is-enabled "$unit" 2>/dev/null)" = "enabled" ]
}

# The running service's build, pid and capture state, "" when nothing answers.
running_health() {
  curl -s -m 2 "http://127.0.0.1:$port/api/health" 2>/dev/null | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{const h=JSON.parse(s);process.stdout.write([h.build||"",h.pid||"",h.capture?.state||""].join("|"))}catch{}})'
}

tailnet_dns() {
  tailscale status --json 2>/dev/null | node -e '
    let s = ""; process.stdin.on("data", (d) => (s += d)).on("end", () => {
      try { process.stdout.write(JSON.parse(s).Self.DNSName.replace(/\.$/, "")); } catch {}
    });' 2>/dev/null
}

install_deps() {
  # Install when the lockfile differs from the one last installed, so a new
  # dependency arrives with the plugin update that needs it.
  local lock_sum
  lock_sum="$(sha256sum "$here/package-lock.json" | cut -d' ' -f1)"
  if [ "$(cat "$here/node_modules/.phone-capture-lock" 2>/dev/null)" != "$lock_sum" ]; then
    (cd "$here" && npm ci --omit=dev --no-audit --no-fund >>"$log" 2>&1 && echo "$lock_sum" > node_modules/.phone-capture-lock)
  fi
}

if [ "$mode" = "--install-unit" ]; then
  [ -n "${MIADI_CHRONICLE_ROOT:-}" ] || { echo "phone-capture: no MIADI_CHRONICLE_ROOT on this host, no unit installed"; exit 1; }
  node_bin="$(command -v node)" || { echo "phone-capture: node is not on PATH"; exit 1; }
  target="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user/$unit"
  mkdir -p "$(dirname "$target")" "$state"
  sed -e "s|@HERE@|$here|g" -e "s|@PATH@|$(dirname "$node_bin"):/usr/local/bin:/usr/bin:/bin|" \
      -e "s|@PERSON@|${MIADI_MIA_COMPANION_PERSON_NAME:-}|" -e "s|@LOGIN@|${MIADI_MIA_COMPANION_PERSON_LOGIN:-}|" "$here/$unit" > "$target"
  systemctl --user daemon-reload
  systemctl --user enable "$unit" >/dev/null 2>&1
  # A service started earlier with setsid holds the port: stop it while it is idle, then start the unit.
  IFS="|" read -r _ pid cstate <<<"$(running_health)"
  if [ -n "$pid" ] && [ "$(systemctl --user show -p MainPID --value "$unit" 2>/dev/null)" != "$pid" ]; then
    [ "$cstate" = "idle" ] || { echo "phone-capture is recording (pid $pid): unit installed and enabled, started at its next idle restart"; exit 0; }
    kill "$pid" 2>/dev/null
    for _ in $(seq 1 40); do answering || break; sleep 0.25; done
  fi
  systemctl --user restart "$unit"
  for _ in $(seq 1 60); do answering && break; sleep 0.25; done
  echo "installed $target ($(systemctl --user is-active "$unit")), node $node_bin (nvm-versioned: run --install-unit again after a node upgrade)"
  exit 0
fi

if [ "$mode" = "--serve" ]; then
  [ -n "${MIADI_CHRONICLE_ROOT:-}" ] && [ -d "$MIADI_CHRONICLE_ROOT" ] || { echo "phone-capture: MIADI_CHRONICLE_ROOT must name the chronicle root" >&2; exit 2; }
  mkdir -p "$state"
  install_deps || { echo "phone-capture: npm ci failed, see $log" >&2; exit 1; }
  IFS="|" read -r _ pid cstate <<<"$(running_health)"
  if [ -n "$pid" ]; then
    # Another phone-capture, started with setsid before the unit, holds the port.
    [ "$cstate" = "idle" ] || { echo "phone-capture pid $pid is recording; the unit retries" >&2; exit 75; }
    kill "$pid" 2>/dev/null
    for _ in $(seq 1 40); do answering || break; sleep 0.25; done
  fi
  dns="$(tailnet_dns)"
  public="http://127.0.0.1:$port"
  if [ -n "$dns" ]; then
    public="https://$dns:$https_port"
    if [ -z "$(tailscale serve status --json 2>/dev/null | DNS="$dns" PORT="$https_port" node -e '
      let s = ""; process.stdin.on("data", (d) => (s += d)).on("end", () => {
        try { const web = JSON.parse(s).Web || {}; process.stdout.write(web[process.env.DNS + ":" + process.env.PORT] ? "set" : ""); } catch {}
      });' 2>/dev/null)" ]; then
      tailscale serve --bg --https="$https_port" "http://127.0.0.1:$port" >&2 || true
    fi
  fi
  export MIADI_PHONE_CAPTURE_PORT="$port" MIADI_PHONE_CAPTURE_STATE_DIR="$state" MIADI_PHONE_CAPTURE_PUBLIC_URL="$public"
  exec "$here/start.sh"
fi

root="${MIADI_CHRONICLE_ROOT:-}"
if [ -z "$root" ] || [ ! -d "$root" ]; then
  [ "$mode" = "--hook" ] && exit 0
  echo "phone-capture: no MIADI_CHRONICLE_ROOT on this host, nothing to start"; exit 0
fi
command -v node >/dev/null || report "📱 phone-capture not started: node is not on PATH" "phone-capture could not start: node missing."
command -v curl >/dev/null || report "📱 phone-capture not started: curl is not on PATH" "phone-capture could not start: curl missing."

# The service of a host runs in one account, and it said which when it started (scripts/companion-account.mjs). A session
# of another account uses it: it cannot restart it, and starting its own would take the port and split the conversations.
owner="$(node "$here/../scripts/companion-account.mjs" service "$root" 2>/dev/null)"
if [ -n "$owner" ] && ! answering; then
  report "📱 phone-capture does not answer. It runs in the $owner account, and is not started from this one" \
    "phone-capture runs in the $owner account of this host and does not answer now. It is started there, never from this account."
fi

mkdir -p "$state"
exec 9>"$state/ensure.lock"
command -v flock >/dev/null && flock -w 30 9

started=""
restarted=""
# A running service whose code differs from disk is restarted, but only while idle,
# so a plugin update reaches the phone without anyone restarting anything.
if [ -z "$owner" ] && answering; then
  health="$(curl -s -m 2 "http://127.0.0.1:$port/api/health")"
  running_build="$(printf '%s' "$health" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{const h=JSON.parse(s);process.stdout.write([h.build||"",h.pid||"",h.capture?.state||""].join("|"))}catch{}})')"
  IFS="|" read -r build pid cstate <<<"$running_build"
  disk_build="$(node "$here/build.mjs" 2>/dev/null)"
  if [ -n "$pid" ] && [ -n "$disk_build" ] && [ "$build" != "$disk_build" ] && [ "$cstate" = "idle" ]; then
    echo "--- $(date -Is) ensure.sh restarting phone-capture pid $pid for build ${disk_build:0:12}" >>"$log"
    if unit_enabled; then
      systemctl --user restart "$unit"
      for _ in $(seq 1 60); do answering && break; sleep 0.25; done
    else
      kill "$pid" 2>/dev/null
      for _ in $(seq 1 40); do answering || break; sleep 0.25; done
    fi
    restarted="yes"
  fi
fi
if ! answering && unit_enabled; then
  echo "--- $(date -Is) ensure.sh starting $unit" >>"$log"
  systemctl --user start "$unit"
  for _ in $(seq 1 60); do answering && break; sleep 0.25; done
  answering || report "📱 phone-capture ($unit) did not answer within 15s: journalctl --user -u $unit" "phone-capture failed to start; journalctl --user -u $unit says why."
  started="yes"
fi
if ! answering; then
  if curl -s -m 2 -o /dev/null "http://127.0.0.1:$port/" 2>/dev/null; then
    report "📱 phone-capture not started: port $port answers but is not phone-capture" "Port $port is held by another service; phone-capture is not running."
  fi
  # Install when the lockfile differs from the one last installed, so a new
  # dependency arrives with the plugin update that needs it.
  lock_sum="$(sha256sum "$here/package-lock.json" | cut -d' ' -f1)"
  if [ "$(cat "$here/node_modules/.phone-capture-lock" 2>/dev/null)" != "$lock_sum" ]; then
    (cd "$here" && npm ci --omit=dev --no-audit --no-fund >>"$log" 2>&1 && echo "$lock_sum" > node_modules/.phone-capture-lock) \
      || report "📱 phone-capture not started: npm ci failed, see $log" "phone-capture dependencies failed to install."
  fi
  dns="$(tailscale status --json 2>/dev/null | node -e '
    let s = ""; process.stdin.on("data", (d) => (s += d)).on("end", () => {
      try { process.stdout.write(JSON.parse(s).Self.DNSName.replace(/\.$/, "")); } catch {}
    });' 2>/dev/null)"
  public="http://127.0.0.1:$port"
  [ -n "$dns" ] && public="https://$dns:$https_port"
  echo "--- $(date -Is) ensure.sh starting phone-capture → $public" >>"$log"
  MIADI_PHONE_CAPTURE_PORT="$port" MIADI_PHONE_CAPTURE_STATE_DIR="$state" MIADI_PHONE_CAPTURE_PUBLIC_URL="$public" \
    setsid -f "$here/start.sh" >>"$log" 2>&1 </dev/null
  for _ in $(seq 1 40); do answering && break; sleep 0.25; done
  answering || report "📱 phone-capture did not answer within 10s, see $log" "phone-capture failed to start; its log is $log."
  started="yes"
fi

# tailscale serve: add the https mapping when absent, never replace someone else's.
url="http://127.0.0.1:$port"
serve_note=""
if command -v tailscale >/dev/null; then
  dns="${dns:-$(tailscale status --json 2>/dev/null | node -e '
    let s = ""; process.stdin.on("data", (d) => (s += d)).on("end", () => {
      try { process.stdout.write(JSON.parse(s).Self.DNSName.replace(/\.$/, "")); } catch {}
    });' 2>/dev/null)}"
  if [ -n "$dns" ]; then
    target="$(tailscale serve status --json 2>/dev/null | DNS="$dns" PORT="$https_port" node -e '
      let s = ""; process.stdin.on("data", (d) => (s += d)).on("end", () => {
        try {
          const web = JSON.parse(s).Web || {};
          const site = web[process.env.DNS + ":" + process.env.PORT];
          process.stdout.write(site ? (site.Handlers?.["/"]?.Proxy || "other") : "");
        } catch {}
      });' 2>/dev/null)"
    if [ -z "$target" ]; then
      if tailscale serve --bg --https="$https_port" "http://127.0.0.1:$port" >>"$log" 2>&1; then
        url="https://$dns:$https_port"; started="${started:-serve}"
      else
        serve_note=" (tailscale serve refused; see $log)"
      fi
    elif [ "$target" = "http://127.0.0.1:$port" ]; then
      url="https://$dns:$https_port"
    else
      serve_note=" (https $https_port already serves $target; left untouched)"
    fi
  fi
fi

# The session's own episode, when it sits inside one.
episode=""
conversation=""
cwd="$(printf '%s' "$payload" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{process.stdout.write(JSON.parse(s).cwd||"")}catch{}})' 2>/dev/null)"
cwd="${cwd:-$PWD}"
dir="$cwd"
while [ -n "$dir" ] && [ "$dir" != "/" ]; do
  [ -z "$conversation" ] && [ -f "$dir/conversation.json" ] && conversation="$dir"
  if [ -f "$dir/episode.yaml" ]; then episode="$(basename "$dir")${conversation#"$dir"}"; break; fi
  dir="$(dirname "$dir")"
done
link="$url/"
[ -n "$episode" ] && link="$url/?episode=$episode"

person="${MIADI_MIA_COMPANION_PERSON_NAME:-the person}"
context="phone-capture is running on this host. ${person^} can record from the iPhone in Safari at $link$serve_note. Takes land in the chosen episode's captures/, and the service commits their records, never the recording (on a host that cannot, the wake carries the commit line); mia-listen wakes on them."
case "$started" in
  yes) report "📱 phone-capture ${restarted:+re}started · $link$serve_note" "$context" ;;
  serve) report "📱 phone-capture: tailscale serve restored · $link" "$context" ;;
  *) report "" "$context" ;;
esac
