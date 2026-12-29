#!/usr/bin/env bash
# Install built .debs in a clean Ubuntu container and check each package given.
#   bash test-install.sh dist/*_<version>_all.deb
#   IMAGE=ubuntu:24.04 bash test-install.sh dist/*_<version>_all.deb
# The host-level check, including the upgrade from the published package, is
# runtime/miadi-host in miadisabelle/workspace.
set -euo pipefail
debs=$(mktemp -d)
node_dir=
trap 'rm -rf "$debs" "$node_dir"' EXIT
cp "$@" "$debs/"
# The tide contract is imported with the Node.js miadi-node carries, mounted beside the debs: the
# container has no other, and miadi-tide does not depend on one.
node_mount=()
if compgen -G "$debs/miadi-tide_*.deb" >/dev/null; then
	. "$(dirname "$0")/prep/node-release.sh"
	chmod 0755 "$node_dir"
	node_mount=(-v "$node_dir:/opt/node:ro")
fi
# A package carries its sources, never the bytecode a test run leaves beside them (#66).
for deb in "$@"; do
	if dpkg-deb -c "$deb" | grep -E '\.pyc$|/__pycache__/'; then
		echo "$deb carries bytecode" >&2
		exit 1
	fi
done
tests=$(cd "$(dirname "$0")/tests" && pwd)
docker run --rm -e DEBIAN_FRONTEND=noninteractive -v "$debs:/tmp/debs:ro" -v "$tests:/tmp/tests:ro" "${node_mount[@]}" "${IMAGE:-ubuntu:22.04}" bash -euc '
  # miadi-terminal depends on python3 and xdg-utils, which a bare image lacks.
  apt-get update -qq >/dev/null
  # miadi-tide needs Python >= 3.11 with venv: native on 24.04, deadsnakes on 22.04.
  if ls /tmp/debs/miadi-tide_*.deb >/dev/null 2>&1 && grep -q "VERSION_CODENAME=jammy" /etc/os-release; then
    apt-get install -y -qq software-properties-common >/dev/null 2>&1
    add-apt-repository -y ppa:deadsnakes/ppa >/dev/null 2>&1
    apt-get update -qq >/dev/null
  fi
  # Upgrade the recognizable legacy PATH link without needing the old checkout.
  if ls /tmp/debs/miadi-tide_*.deb >/dev/null 2>&1; then
    mkdir -p /usr/local/bin
    ln -s /opt/gaia/linux_migration/11-plannotator-tmux-review.sh /usr/local/bin/plannotator-tmux-review
  fi
  # miadi-tmux replaces the distribution tmux: install that first, with a server running, as a
  # host that uses it (jgwill/miadi-orchestration-kit#115).
  if ls /tmp/debs/miadi-tmux_*.deb >/dev/null 2>&1; then
    apt-get install -y -qq tmux >/dev/null 2>&1
    tmux new-session -d -s before -c /tmp
    echo "before: $(tmux -V) from the distribution, its server running session before"
  fi
  if ls /tmp/debs/miadi-music-wheels-*.deb >/dev/null 2>&1; then
    # Only one wheels set fits a host, and apt picks it. Serve the debs as a local repository and
    # install the packages by name, so apt makes the choice, as on a host.
    apt-get install -y -qq apt-utils >/dev/null 2>&1
    mkdir /tmp/repo && cp /tmp/debs/*.deb /tmp/repo/ && (cd /tmp/repo && apt-ftparchive packages . > Packages)
    echo "deb [trusted=yes] file:/tmp/repo ./" > /etc/apt/sources.list.d/local-debs.list
    apt-get update -qq >/dev/null
    names=$(for d in /tmp/repo/*.deb; do dpkg-deb -f "$d" Package; done | grep -v "^miadi-music-wheels-")
    apt-get install -y -qq $names >/tmp/install.log 2>&1 || { tail -30 /tmp/install.log; exit 1; }
  else
    apt-get install -y -qq /tmp/debs/*.deb >/tmp/install.log 2>&1 || { tail -30 /tmp/install.log; exit 1; }
  fi
  grep "^miadi-tide:" /tmp/install.log || true
  if [ -f /etc/miadi/miadi.env ]; then printf "MIADI_URL_BASE=https://example.test\n" >> /etc/miadi/miadi.env; fi

  if dpkg -s miadi >/dev/null 2>&1; then
    dpkg -s miadi | sed -n "s/^Version: /installed miadi /p"
  fi

  if dpkg -s miadi-config >/dev/null 2>&1; then
    grep -qx /etc/miadi/miadi.env /var/lib/dpkg/info/miadi-config.conffiles
    test -z "$(bash -uc ". /usr/share/miadi/env.sh" 2>&1)"
    bash -uc ". /usr/share/miadi/env.sh
      test \"\$MIADI_DATA_DIR\" = /srv/miadi
      test \"\$MIADI_CHRONICLE_ROOT\" = /srv/miadi/episodes/miadi-chronicle
      test \"\$PLANNOTATOR_TMUX_REVIEW_DIR\" = /srv/miadi/tide/reviews/\$(id -un)
      test \"\$PLANNOTATOR_DATA_DIR\" = /srv/miadi/tide/annotations/\$(id -un)
      test \"\$MIADI_WEBHOOK_URL\" = https://example.test/api/workflow/webhook
      test \"\$(MIADI_DATA_DIR=/data bash -c \". /usr/share/miadi/env.sh; echo \\\$MIADI_EPISODES_DIR\")\" = /data/episodes
      echo \"env ok: \$(env | grep -c ^MIADI_) MIADI_* variables, silent under set -u\""
    test "$(bash -lc "echo \$MIADI_DATA_DIR")" = /srv/miadi && echo "a login shell loads it"
    test "$(miadi-config get MIADI_WEBHOOK_URL)" = https://example.test/api/workflow/webhook && echo "miadi-config get resolves"
    miadi-config settings | grep -q "^MIADI_ACCOUNT_TOKEN "
    miadi-config settings | grep -q "^MIADI_PERSON_TOKEN "
    echo "miadi-config knows the identity names"
    { miadi-config check 2>/dev/null || true; } | grep -q "^note     no person on this account"
    echo "miadi-config check says when no person is bound"
    { miadi-config check 2>/dev/null || true; } | grep -q "missing: miadi-config onboard walks through them"
    echo "a failing check names miadi-config onboard"
    { miadi-config check 2>/dev/null || true; } | grep -q "^ok       no other copy on PATH hides one of the [0-9]* commands the miadi packages install"
    # Two commands from one npm copy, one from a plain file: a line for each copy, naming its commands.
    copy=$(mktemp -d); mod="$copy/lib/node_modules/@ada/tools"; mkdir -p "$copy/bin" "$mod" "$copy/plain"
    printf "{\n  \"name\": \"@ada/tools\",\n  \"version\": \"9.9.9\"\n}\n" > "$mod/package.json"
    printf "#!/bin/sh\n" > "$mod/run.js"; chmod 0755 "$mod/run.js"; cp "$mod/run.js" "$copy/plain/miadi-config"
    ln -s ../lib/node_modules/@ada/tools/run.js "$copy/bin/miadi-mirror-monitor"
    ln -s ../lib/node_modules/@ada/tools/run.js "$copy/bin/miadi-hermes-tailnet"
    { PATH="$copy/plain:$copy/bin:$PATH" /usr/bin/miadi-config check 2>/dev/null || true; } > /tmp/hidden.out
    grep -q "^missing  miadi-[a-z-]*, miadi-[a-z-]*: npm.s @ada/tools 9.9.9 in $copy/bin comes before the packaged one on PATH (miadi-config)" /tmp/hidden.out
    grep -q "^missing  miadi-config: $copy/plain/miadi-config comes before the packaged one on PATH" /tmp/hidden.out
    if grep -q "^ok       no other copy on PATH hides" /tmp/hidden.out; then cat /tmp/hidden.out; exit 1; fi
    ln -s /usr/bin "$copy/link"
    { PATH="$copy/link:$PATH" miadi-config check 2>/dev/null || true; } | grep -q "^ok       no other copy on PATH hides"
    rm -rf "$copy"
    echo "a failing check names each packaged command another copy on PATH hides, by npm release or by file, and not a link to the packaged one"
    { miadi-config onboard </dev/null 2>&1 || true; } | grep -q "not with sudo"
    echo "onboard refuses root"
    useradd -m onboarder
    { su onboarder -c "miadi-config onboard </dev/null" 2>&1 || true; } | grep -q "needs a terminal"
    echo "onboard refuses without a terminal"
    yes "" | head -n 30 | su onboarder -c "script -qec \"miadi-config onboard\" /dev/null" > /tmp/onboard.out 2>&1 || true
    grep -q "^\[7/7\] " /tmp/onboard.out
    grep -q "^onboard: [0-9]* changed" /tmp/onboard.out
    test ! -e /home/onboarder/.miadi/person.env
    echo "onboard walks its seven steps at a terminal, and an empty token writes no person.env"
    who=$(mktemp -d); install -d -m 700 "$who/.miadi"
    printf "MIADI_ACCOUNT_PERSON=node:human:1:a\nMIADI_ACCOUNT_TOKEN=t-1\nPATH=/nowhere\n" > "$who/.miadi/person.env"
    test "$(env -i HOME="$who" PATH="$PATH" bash -uc ". /usr/share/miadi/env.sh; echo \$MIADI_ACCOUNT_PERSON \$MIADI_ACCOUNT_TOKEN \$PATH")" = "node:human:1:a t-1 $PATH"
    echo "env.sh loads the two identity names from person.env and nothing else"
    test "$(env -i HOME="$who" PATH="$PATH" MIADI_ACCOUNT_TOKEN=shell bash -uc ". /usr/share/miadi/env.sh; echo \$MIADI_ACCOUNT_TOKEN")" = shell
    echo "a token the shell has wins over person.env"
    test -z "$(env -i HOME="$who" PATH="$PATH" bash -uc ". /usr/share/miadi/env.sh; echo \"\${_miadi_filled:-}\" | grep MIADI_ACCOUNT_ || true")"
    echo "the token stays out of env.sh bookkeeping"
    rm -rf "$who"
    miadi-config settings | grep -q "^MIADI_CHRONICLE_OPEN_URL " && echo "miadi-config knows MIADI_CHRONICLE_OPEN_URL"
    miadi-config settings | grep -q "^MIADI_MUSIC_SOUNDFONT " && echo "miadi-config knows the miadi-music settings"
    miadi-hermes-tailnet --help >/dev/null
    test ! -e /root/.hermes
    echo "Hermes tailnet provisioning is available but opt-in (no profiles or services created)"
    miadi-mirror-monitor --help >/dev/null
    test ! -e /root/.config/autostart/mirror-monitor.desktop
    echo "Monitor mirroring is available but opt-in (no display or user units changed)"
    apt-get install -y -qq --no-install-recommends python3 apache2-bin >/dev/null 2>&1
    MIRROR_MONITOR_SCRIPT=/usr/bin/miadi-mirror-monitor python3 /tmp/tests/mirror-monitor.py
    miadi-config report > /tmp/report.md
    grep -qx "### Miadi packages" /tmp/report.md && grep -q "^ii  miadi-config " /tmp/report.md && echo "miadi-config report names the installed packages"
    miadi-config report --url music | grep -q "^https://github.com/jgwill/miadi-orchestration-kit/issues/new?template=music-feedback.yml&report=%23%23%23%20System" \
      && echo "miadi-config report --url opens the form with the report filled in"
    useradd -m hermes-api-test
    install -m 0644 /tmp/tests/hermes-tailnet-proxy.py /tmp/hermes-tailnet-proxy.py
    su hermes-api-test -s /bin/bash -c "HERMES_TAILNET_INSTALLER=/usr/share/miadi/hermes-tailnet/26-hermes-tailscale-autostart.sh python3 /tmp/hermes-tailnet-proxy.py"
  fi

  if dpkg -s miadi-tmux >/dev/null 2>&1; then
    dpkg -s miadi-tmux | sed -n "s/^Version: /installed miadi-tmux /p"
    hash -r
    test "$(command -v tmux)" = /usr/bin/tmux
    test "$(tmux -V)" = "tmux $(dpkg -s miadi-tmux | sed -n "s/^Version: \([^-]*\)-.*/\1/p")"
    # Removed, its config files may remain (rc): only an installed one (ii) is a second tmux.
    if dpkg-query -W -f="\${db:Status-Abbrev}" tmux 2>/dev/null | grep -q "^ii"; then echo "the distribution tmux is still installed" >&2; exit 1; fi
    tmux -L probe -f /dev/null new-session -d -s probe && tmux -L probe kill-server
    echo "$(tmux -V) at /usr/bin/tmux in place of the distribution tmux, and a server starts"
    # A session named after a circle id is a target by its name (prep/patches/tmux-3.7c).
    tmux -L colons -f /dev/null new-session -d -s "circle:1791110394383:jj1ql8"
    tmux -L colons split-window -t "circle:1791110394383:jj1ql8:0"
    test "$(tmux -L colons display -p -t "circle:1791110394383:jj1ql8:0.1" "#{session_name}:#{pane_index}")" = "circle:1791110394383:jj1ql8:1"
    tmux -L colons has-session -t "circle:1791110394383:jj1ql8" && tmux -L colons kill-server
    echo "a session named circle:1791110394383:jj1ql8 is reached by its name, down to its panes"
    # kill-server from inside a pane of the server it would end is refused (prep/patches/tmux-3.7c).
    tmux -L own -f /dev/null new-session -d -s own
    own="$(tmux -L own display -p "#{socket_path},#{pid},0")"
    if TMUX="$own" TMUX_TMPDIR=/tmp/nowhere tmux kill-server 2>/tmp/own.log; then echo "kill-server from its own pane was not refused" >&2; exit 1; fi
    grep -q "kill-server refused" /tmp/own.log
    tmux -L own has-session -t own
    tmux -L elsewhere -f /dev/null new-session -d -s elsewhere
    TMUX="$own" tmux -L elsewhere kill-server
    tmux -L own has-session -t own
    if tmux -L elsewhere has-session 2>/dev/null; then echo "a client in a pane could not end another server" >&2; exit 1; fi
    tmux -L own kill-server
    echo "kill-server: refused from a pane of that server, TMUX_TMPDIR or not, and it still ends another server"
    # The distribution server runs on from the replaced binary: the postinst names it, and this
    # tmux cannot attach to it (jgwill/miadi-orchestration-kit#115).
    grep -q "^miadi-tmux: user root still runs a tmux 3\\.[0-9a-z]* server from the tmux this package replaced" /tmp/install.log
    test "$(readlink /proc/$(tmux display -p -t before "#{pid}")/exe)" = "/usr/bin/tmux (deleted)"
    if script -qec "TERM=xterm tmux attach -t before" /dev/null </dev/null >/tmp/attach.log 2>&1; then
      echo "tmux attached to the server of the replaced binary" >&2; exit 1
    fi
    grep -q "open terminal failed: not a terminal" /tmp/attach.log
    echo "the server of the replaced tmux: the postinst named it, and tmux cannot attach to it"
    if [ ! -f /usr/share/miadi-terminal/session-continuity/session-continuity.conf ]; then tmux kill-server; fi
  fi

  # miadi-terminal restore, the whole cycle a fresh machine runs (jgwill/gaia#90): enable it over a
  # config that loads the plugins itself, save two sessions, kill the server, start one, and the
  # sessions come back once, in their folders, with the hook that hands the agents to tide run.
  # A container has no systemd user manager, so the units are checked on a host, not here.
  if [ -f /usr/share/miadi-terminal/session-continuity/session-continuity.conf ] && command -v tmux >/dev/null; then
    apt-get install -y -qq git procps >/dev/null 2>&1
    export HOME=/root
    printf "set -g @plugin \x27tmux-plugins/tpm\x27\nrun \x27~/.tmux/plugins/tpm/tpm\x27\n" > ~/.tmux.conf
    miadi-terminal enable restore >/tmp/restore-enable.log 2>&1 || { cat /tmp/restore-enable.log; exit 1; }
    test "$(grep -c "^# moved into miadi-terminal restore: " ~/.tmux.conf)" = 2
    grep -qx "source-file /usr/share/miadi-terminal/session-continuity/session-continuity.conf  # miadi-terminal restore" ~/.tmux.conf
    test -d ~/.tmux/plugins/tmux-continuum
    echo "restore: enable commented out the 2 plugin lines, added its source-file line, cloned the plugins"
    test -f /usr/share/miadi-terminal/session-continuity/server-watch.sh
    grep -q "^ExecStart=/bin/bash /usr/share/miadi-terminal/session-continuity/server-watch.sh" /usr/lib/systemd/user/tmux-server-watch.service
    test -f /usr/lib/systemd/user/tmux-server-watch.service
    grep -q "^PartOf=tmux-server.service" /usr/lib/systemd/user/tmux-server-watch.timer
    grep -q "^Wants=tmux-server-watch.timer" /usr/lib/systemd/user/tmux-server.service
    # A server tmux-server.service did not start: enable prints the switch-over, and the
    # switch-over (by hand here, as the units run it) brings its session back into a server this
    # tmux attaches to (jgwill/miadi-orchestration-kit#115).
    if tmux has-session -t before 2>/dev/null; then
      grep -q "^    tmux kill-server$" /tmp/restore-enable.log || { cat /tmp/restore-enable.log; exit 1; }
      tmux run-shell "$HOME/.tmux/plugins/tmux-resurrect/scripts/save.sh quiet"
      tmux kill-server
      sleep 2
      tmux new-session -d
      for i in $(seq 30); do ls ~/.miadi/navigator/restore/hook-*.log >/dev/null 2>&1 && break; sleep 1; done
      sleep 2
      test "$(tmux list-panes -t before -F "#{pane_current_path}")" = /tmp
      script -qec "TERM=xterm tmux attach -t before \; detach-client" /dev/null </dev/null >/tmp/attach.log 2>&1 || { cat /tmp/attach.log; exit 1; }
      echo "restore: enable printed the switch-over, and after it session before is back in /tmp and tmux attaches"
      tmux kill-server
      rm -rf ~/.local/share/tmux/resurrect ~/.miadi/navigator/restore
      # continuum skips a restore when it counts another tmux process at server start: wait for
      # every tmux process of this cycle to end, not a fixed time (a run failed so on 2026-11-03).
      for i in $(seq 40); do pgrep -x tmux >/dev/null || break; sleep 0.5; done
    fi
    tmux new-session -d -s alpha -c /tmp
    tmux new-session -d -s beta -c /etc
    tmux split-window -t beta -c /var
    sleep 3
    tmux run-shell "$HOME/.tmux/plugins/tmux-resurrect/scripts/save.sh quiet"
    test -e ~/.local/share/tmux/resurrect/last
    tmux kill-server
    sleep 2
    tmux new-session -d
    for i in $(seq 30); do ls ~/.miadi/navigator/restore/hook-*.log >/dev/null 2>&1 && break; sleep 1; done
    sleep 2
    test "$(tmux ls -F "#{session_name}" | sort | tr "\n" " ")" = "alpha beta "
    test "$(tmux list-panes -a -F "#{session_name}:#{pane_current_path}" | sort | tr "\n" " ")" = "alpha:/tmp beta:/etc beta:/var "
    test "$(cat ~/.miadi/navigator/restore/hook-*.log | grep -c "tmux restore finished")" = 1
    echo "restore: after a kill and a new server, alpha and beta came back in /tmp, /etc and /var, restored once"
    grep -h "tide" ~/.miadi/navigator/restore/hook-*.log | head -1 | sed "s/^[^ ]* /restore: hook: /"
    tmux kill-server
  fi

  if dpkg -s miadi-terminal >/dev/null 2>&1; then
    dpkg -s miadi-terminal | sed -n "s/^Version: /installed miadi-terminal /p"
    open=https://example.test/api/chronicle/open?uri=
    test "$(miadi-chronicle-open miadi-chronicle:126)" = "${open}miadi-chronicle%3A126"
    test "$(miadi-chronicle-open "miadi-chronicle:092/126#scene=river).")" = "${open}miadi-chronicle%3A092%2F126%23scene%3Driver"
    test "$(MIADI_CHRONICLE_OPEN_URL=https://tailnet.test/ miadi-chronicle-open miadi-chronicle://311)" = \
      "https://tailnet.test/api/chronicle/open?uri=miadi-chronicle%3A%2F%2F311"
    test "$(miadi-chronicle-open "circle:1790787727155:2slscw.")" = "${open}miadi-circle%3Acircle%3A1790787727155%3A2slscw"
    test "$(miadi-chronicle-open miadi-circle:circle:1790787727155:2slscw)" = "${open}miadi-circle%3Acircle%3A1790787727155%3A2slscw"
    test "$(miadi-chronicle-open ceremony:ep343:talking-circle:1)" = "${open}miadi-ceremony%3Aceremony%3Aep343%3Atalking-circle%3A1"
    test "$(miadi-chronicle-open "miadi-notebook:6c3f477f-3606-47bf-871c-29bf66a3988e.")" = "${open}miadi-notebook%3A6c3f477f-3606-47bf-871c-29bf66a3988e"
    test "$(miadi-chronicle-open miadi-prompt:story/miadiRun-x@3)" = "${open}miadi-prompt%3Astory%2FmiadiRun-x%403"
    test "$(miadi-chronicle-open "miadi-capability://jgwill/Miadi/package/@miadi/inquiry-weave.")" = "${open}miadi-capability%3A%2F%2Fjgwill%2FMiadi%2Fpackage%2F%40miadi%2Finquiry-weave"
    test "$(miadi-chronicle-open "miadi-tmux://mia@gaia:t8-a.")" = "${open}miadi-tmux%3A%2F%2Fmia%40gaia%3At8-a"
    test "$(miadi-chronicle-open "rise://jgwill/Miadi/rispecs/miadi-chronicle-dsl/SPEC.md),")" = "${open}rise%3A%2F%2Fjgwill%2FMiadi%2Frispecs%2Fmiadi-chronicle-dsl%2FSPEC.md"
    echo "the opener builds the open door on the configured front, for a chronicle, ceremony, circle, artefact or rise reference"
    code() { set +e; "$@" >/dev/null 2>&1; echo $?; set -e; }
    test "$(code miadi-chronicle-open)" = 64
    test "$(code miadi-chronicle-open https://example.test)" = 65
    test "$(code miadi-chronicle-open circle:foo)" = 65
    empty=$(mktemp -d)
    test "$(code env -i PATH=/usr/bin:/bin MIADI_ETC="$empty" miadi-chronicle-open miadi-chronicle:126)" = 78
    echo "usage 64, not a reference 65, no front 78"

    plugin=/usr/lib/python3/dist-packages/terminatorlib/plugins/miadi_chronicle_url_handler.py
    python3 - "$plugin" <<PY
import ast, re, sys
tree = ast.parse(open(sys.argv[1]).read())
match = next(n.value.value for n in ast.walk(tree)
             if isinstance(n, ast.Assign) and getattr(n.targets[0], "id", "") == "match")
pattern = re.compile(match)
for text, want in [("see miadi-chronicle:126.", "miadi-chronicle:126"),
                   ("git log: miadi-chronicle://092/126#scene=river end", "miadi-chronicle://092/126#scene=river"),
                   ("(miadi-chronicle:311/services-inventory)", "miadi-chronicle:311/services-inventory"),
                   ("see MIADI-CHRONICLE:126.", "MIADI-CHRONICLE:126"),
                   ("seated in circle:1790787727155:2slscw.", "circle:1790787727155:2slscw"),
                   ("<miadi-circle:circle:1790787727155:2slscw?mc.show=card>", "miadi-circle:circle:1790787727155:2slscw?mc.show=card"),
                   ("opened ceremony:ep343:talking-circle:1 today", "ceremony:ep343:talking-circle:1"),
                   ("see miadi-ceremony:3f2a9c1e", "miadi-ceremony:3f2a9c1e"),
                   ("notes in miadi-notebook:6c3f477f-3606-47bf-871c-29bf66a3988e.", "miadi-notebook:6c3f477f-3606-47bf-871c-29bf66a3988e"),
                   ("notes in miadi-notebook://6c3f477f-3606-47bf-871c-29bf66a3988e.", "miadi-notebook://6c3f477f-3606-47bf-871c-29bf66a3988e"),
                   ("traced at miadi-tracing://ceremony/trace/4b1c:9a+e2 today", "miadi-tracing://ceremony/trace/4b1c:9a+e2"),
                   ("built miadi-prototype:ep550-walk, then", "miadi-prototype:ep550-walk"),
                   ("revised miadi-capability://jgwill/medicine-wheel/skill/fire-keeper-check.", "miadi-capability://jgwill/medicine-wheel/skill/fire-keeper-check"),
                   ("uses miadi-capability:jgwill/Miadi/package/@miadi/inquiry-weave, then", "miadi-capability:jgwill/Miadi/package/@miadi/inquiry-weave"),
                   ("for miadi-tmux://mia@gaia:mino-t3-2611071211-fork1-t5-miadi-film-apt-2611071058.", "miadi-tmux://mia@gaia:mino-t3-2611071211-fork1-t5-miadi-film-apt-2611071058"),
                   ("traced at miadi-tracing:ceremony/trace/4b1c:9a+e2;", "miadi-tracing:ceremony/trace/4b1c:9a+e2"),
                   ("ran miadi-prompt:story/miadiRun-2610121030-mia-walk@3 today", "miadi-prompt:story/miadiRun-2610121030-mia-walk@3"),
                   ("spec (rise://jgwill/Miadi/rispecs/miadi-chronicle-dsl/SPEC.md@a9fd1f40#4.1)", "rise://jgwill/Miadi/rispecs/miadi-chronicle-dsl/SPEC.md@a9fd1f40#4.1")]:
    found = pattern.search(text)
    assert found, text
    assert found.group(0).rstrip(".,;:!?)]}\x27\"") == want, (found.group(0), want)
for text in ["the circle: people", "circle:12", "a ceremony:opening", "Enterprise://x/y/z", "RISE: a framework", "rise://jgwill"]:
    assert not pattern.search(text), text
print("the plugin parses and its pattern finds chronicle, ceremony, circle, artefact and rise references in running text")
PY
    apt-get install -y -qq desktop-file-utils >/dev/null 2>&1
    desktop-file-validate /usr/share/applications/miadi-chronicle-open.desktop
    for scheme in miadi-chronicle miadi-ceremony miadi-circle miadi-foundation miadi-notebook miadi-prototype miadi-tracing miadi-trace miadi-prompt miadi-capability miadi-tmux rise; do
      grep -q "x-scheme-handler/$scheme=miadi-chronicle-open.desktop" /usr/share/applications/mimeinfo.cache
    done
    echo "the scheme handler is valid and registered for every scheme"

    test "$(dpkg-query -W -f="\${Conffiles}\n" miadi-terminal | grep -c -E "^ /etc/(miadi/)?tmux.conf ")" = 2
    grep -qx "source-file -q /etc/miadi/tmux.conf" /etc/tmux.conf
    echo "/etc/tmux.conf reads /etc/miadi/tmux.conf, and dpkg keeps an edited copy of either"
    apt-get install -y -qq tmux python3-configobj >/dev/null 2>&1
    useradd -m reader
    install -m 0755 /tmp/tests/reader-enable.sh /usr/local/bin/reader-enable.sh
    su reader -s /bin/bash -c /usr/local/bin/reader-enable.sh
    python3 /tmp/tests/tmux-click.py /usr/share/miadi-terminal/tmux/miadi-chronicle.conf /usr/bin/miadi-chronicle-open
    miadi-terminal front https://front.test >/dev/null && unset MIADI_CHRONICLE_OPEN_URL
    test "$(miadi-chronicle-open miadi-chronicle:126)" = "https://front.test/api/chronicle/open?uri=miadi-chronicle%3A126"
    echo "miadi-terminal front sets the front through miadi-config"
  fi

  if dpkg -s miadi-tide >/dev/null 2>&1; then
    dpkg -s miadi-tide | sed -n "s/^Version: /installed miadi-tide /p"
    grep -q "(plannotator-tui $(plannotator-tui --version | cut -d" " -f2))" /usr/share/miadi-tide/SOURCE
    echo "plannotator-tui $(plannotator-tui --version | cut -d" " -f2) is the build SOURCE names"
    venv=/usr/lib/miadi-tide/tide-runtime
    grep -qx "include-system-site-packages = false" $venv/pyvenv.cfg
    # pip, and setuptools under Python 3.11 (Debian 12), are what venv seeds, not dependencies.
    test "$($venv/bin/pip list --format=freeze 2>/dev/null | grep -v -E "^(pip|setuptools|ironsilk)==" | sort)" = \
      "$(grep -v "^#" /usr/share/miadi-tide/wheels/constraints.txt | sort)"
    tide --help | grep -q "daemon" && echo "tide $($venv/bin/pip show ironsilk | sed -n "s/^Version: //p") runs from its own venv ($($venv/bin/python -V)), pinned dependencies only"
    test "$(node_pkg() { sed -n "s/^  \"$1\": \"\(.*\)\",/\1/p" /usr/share/miadi-tide/node/@miadi/tide/package.json; }; node_pkg name)" = "@miadi/tide"
    ! grep -q "workspace:" /usr/share/miadi-tide/node/@miadi/*/package.json && echo "the @miadi/tide sources are the packed form, no workspace: ranges"
    mkdir /tmp/contract && ln -s /usr/share/miadi-tide/node /tmp/contract/node_modules
    cp /tmp/tests/tide-contract-import.mjs /tmp/contract/ && /opt/node/bin/node /tmp/contract/tide-contract-import.mjs
    for u in tide-runtime.service tide-store-prune.service tide-store-prune.timer tide-agents-return.service tide-agents-return.timer; do test -f /usr/lib/systemd/user/$u; done
    grep -q "^ExecStart=/usr/bin/tide agents return --run" /usr/lib/systemd/user/tide-agents-return.service && echo "the return of a cut session ships as a user timer, off until enabled"
    tide agents --help | grep -q "return" && echo "tide agents return is there"
    grep -q "^ExecStart=/usr/bin/tide daemon" /usr/lib/systemd/user/tide-runtime.service && echo "the server half ships as user units"
    code() { set +e; "$@" >/dev/null 2>&1; echo $?; set -e; }
    test "$(code tan)" = 64 && echo "tan without a target: 64"
    grep -q PLANNOTATOR_TUI_AUTHOR /usr/bin/plannotator-tui
    echo "the packaged plannotator-tui can write an author"
    grep -q "marks will be unsigned" /usr/lib/miadi-tide/plannotator-tmux-review.sh
    echo "the packaged review loop resolves its person"
    test -x /usr/lib/miadi-tide/plannotator-agent-session.py
    test "$(readlink /usr/local/bin/plannotator-tmux-review)" = /usr/bin/plannotator-tmux-review
    test -f /usr/share/miadi-tide/node/@miadi/tide/scripts/plannotator-agent-session.py
    ! grep -q "/opt/gaia\|linux_migration" /usr/lib/miadi-tide/plannotator-tmux-review.sh
    ! grep -q "/opt/gaia" /usr/share/miadi-tide/node/@miadi/tide/src/annotate.ts
    echo "annotation backend is owned by Miadi and installed without a Gaia checkout"

    # The loop end to end: a review delivered into a pane, through the packaged guard.
    useradd -m annotator
    su annotator -s /bin/bash -c "
      set -e
      tmux new-session -d -s work -x 200 -y 50
      doc=\$HOME/reply.md
      printf \"# Reply\\n\\nThe build passes.\\n\" > \$doc
      plannotator-tui --annotate-block \$doc 1 \"say which build\" >/dev/null
      plannotator-tmux-review work --from-file \$doc --no-tui --submit 2>\$HOME/deliver.log || { cat \$HOME/deliver.log; exit 1; }
      grep -q \"pane-write-guard: clear\" \$HOME/deliver.log
      sleep 1
      tmux capture-pane -p -t work | grep -q \"say which build\"
      tmux kill-server
    "
    echo "tan-style delivery: marked, guarded by the packaged guard, typed into the pane"

    # A draft from a login shell: the shell hands its line over, and the next server gets it back whole
    # (jgwill/Miadi#1319). A file drives it, because this whole script is one quoted argument.
    test "$(sh -c ". /etc/profile.d/miadi-tide-line.sh; echo quiet")" = quiet
    install -m 0755 /tmp/tests/tide-draft-handover.sh /tmp/tide-draft-handover.sh
    su annotator -s /bin/bash -c "bash /tmp/tide-draft-handover.sh"
    test "$(stat -c %a /srv/miadi/tide/reviews) $(stat -c %a /srv/miadi/tide/annotations)" = "1777 1777" && echo "postinst made the review loop folders, sticky and open to every user"
    if dpkg -s miadi-config >/dev/null 2>&1; then
      su - annotator -s /bin/bash -c "printf \"# Reply\\n\\nKept.\\n\" > \$HOME/kept.md && plannotator-tui --annotate-block \$HOME/kept.md 1 \"kept in the data root\" >/dev/null"
      ls /srv/miadi/tide/annotations/annotator/clients/plannotator-tui/annotations/*/*/annotations.json >/dev/null && echo "a login shell marks into /srv/miadi/tide/annotations/<user>"
    fi

    apt-get remove -y -qq miadi-tide >/dev/null 2>&1
    test ! -e $venv && echo "remove takes the venv with it"
  fi

  if dpkg -s miadi-film >/dev/null 2>&1; then
    dpkg -s miadi-film | sed -n "s/^Version: /installed miadi-film /p"
    miadi-film check
    # Kdenlive renders through MLT: a one-second clip from melt, headless, proves the engine runs.
    melt -quiet color:red out=24 -consumer avformat:/tmp/film-check.mp4 vcodec=libx264 an=1 >/dev/null
    codec=$(ffprobe -v error -select_streams v:0 -show_entries stream=codec_name -of csv=p=0 /tmp/film-check.mp4)
    test "$codec" = h264 || { echo "melt did not render an h264 clip (got: ${codec:-nothing})" >&2; exit 1; }
    echo "melt renders a clip Kdenlive can use"
  fi

  if dpkg -s miadi-twine >/dev/null 2>&1; then
    dpkg -s miadi-twine | sed -n "s/^Version: /installed miadi-twine /p"
    companion doctor | tee /tmp/doctor.txt
    grep -q "^DR1   has: lock " /tmp/doctor.txt && grep -q "^DR2   has: " /tmp/doctor.txt && grep -q "^DR7   has: the example" /tmp/doctor.txt
    format=$(ls /var/lib/miadi-twine/*/formats/miadi-companion-*/format.js)
    grep -q "file://$format" /tmp/doctor.txt
    head -c 21 "$format" | grep -q "window.storyFormat({\""
    # An account without rights builds the starter from its manifest: the same bytes as the package carries.
    starter=/usr/share/miadi-twine/starter
    su nobody -s /bin/bash -c "HOME=/tmp companion book $starter/companion.json --title \"The seed library\" --out /tmp/starter" >/dev/null
    cmp /tmp/starter/book.html $starter/seed-library.html && cmp /tmp/starter/book.twee $starter/seed-library.twee
    echo "miadi-twine builds the starter without Twine, byte for byte"
    before=$(find /var/lib/miadi-twine -type f -exec sha256sum {} + | sort)
    su nobody -s /bin/bash -c "HOME=/tmp companion install --plan" | grep -q "^This account cannot write there"
    companion doctor >/dev/null
    test "$before" = "$(find /var/lib/miadi-twine -type f -exec sha256sum {} + | sort)" && echo "a plan and a doctor change nothing"
    apt-get remove -y -qq miadi-twine >/dev/null 2>&1
    test -f "$format" && test ! -e /usr/bin/companion && echo "remove keeps the format a person added to Twine"
    apt-get purge -y -qq miadi-twine >/dev/null 2>&1
    test ! -e /var/lib/miadi-twine && test ! -e /etc/miadi/companion-toolchain.lock.json && echo "purge takes it away"
  fi

  if dpkg -s miadi-music >/dev/null 2>&1; then
    dpkg -s miadi-music | sed -n "s/^Version: /installed miadi-music /p"
    grep "^miadi-music-measure:" /tmp/install.log
    tag=$(python3 -c "import sys; print(\"cp%d%d\" % sys.version_info[:2])")
    test "$(dpkg -l "miadi-music-wheels-*" | awk "/^ii/ {print \$2}")" = "miadi-music-wheels-$tag" && echo "apt chose miadi-music-wheels-$tag, the set for this python3, and no other"
    miadi-music check
    test "$(miadi-music python -c "import sys; print(sys.prefix)")" = /usr/lib/miadi-music/venv && echo "miadi-music python runs the venv"
    printf "X:1\nT:check\nM:4/4\nL:1/4\nK:C\nCDEF|G4|]\n" > /tmp/check.abc
    abc2midi /tmp/check.abc -o /tmp/check.mid >/dev/null
    fluidsynth -ni -F /tmp/check.wav -r 44100 "$(miadi-music env | sed -n "s/^MIADI_MUSIC_SOUNDFONT=//p")" /tmp/check.mid >/dev/null 2>&1
    miadi-music python -c "import wave, numpy; w = wave.open(\"/tmp/check.wav\"); x = numpy.frombuffer(w.readframes(w.getnframes()), dtype=numpy.int16); assert numpy.abs(x).max() > 1000; print(\"an ABC tune renders to sound:\", round(w.getnframes() / w.getframerate(), 1), \"s\")"
    apt-get install --reinstall -y -qq "miadi-music-wheels-$tag" >/tmp/reinstall.log 2>&1
    grep -q "^miadi-music-measure: numpy" /tmp/reinstall.log && miadi-music python -c "import scipy.signal" \
      && echo "a wheels package replaced triggers the venv rebuild"
    apt-get remove -y -qq miadi-music-measure >/dev/null 2>&1
    test ! -e /usr/lib/miadi-music/venv && echo "remove takes the venv with it"
  fi

  if dpkg -s miadi-perms >/dev/null 2>&1; then
    dpkg -s miadi-perms | sed -n "s/^Version: /installed miadi-perms /p"
    # A container has no systemd: the enabled state is the symlink postinst made.
    test -L /etc/systemd/system/timers.target.wants/miadi-perms.timer && echo "miadi-perms.timer is enabled at install"
    grep -qx "ExecStart=/usr/bin/miadi-perms" /usr/lib/systemd/system/miadi-perms.service
    # With /src present, MIADI_SESSIONDATA_ROOT resolves to /src/_sessiondata, as on gaia.
    useradd -m writer
    mkdir -p /src/_sessiondata && chown writer /src/_sessiondata
    su writer -s /bin/sh -c "umask 022; mkdir /src/_sessiondata/s1; echo x > /src/_sessiondata/s1/log; ln -s /etc/passwd /src/_sessiondata/s1/link; touch /src/_sessiondata/open; chmod 664 /src/_sessiondata/open"
    before=$(stat -c %Z /src/_sessiondata/open)
    sleep 1.1
    miadi-perms | tee /tmp/perms.log
    grep -qx "miadi-perms: /src/_sessiondata: g+rw on 3 entries" /tmp/perms.log
    test "$(find /src/_sessiondata ! -type l ! -perm -g+rw | wc -l)" = 0
    test "$(stat -c %a /etc/passwd)" = 644
    test "$(stat -c %Z /src/_sessiondata/open)" = "$before"
    echo "miadi-perms opened the 3 entries that lacked g+rw, left the open file and the symlink target alone"
    miadi-perms /nonexistent | grep -qx "miadi-perms: /nonexistent does not exist, skipped" && echo "a missing directory is skipped"
    apt-get remove -y -qq miadi-perms >/dev/null 2>&1 && test ! -e /usr/bin/miadi-perms && echo "remove takes the command and units with it"
  fi

  if dpkg -s miadi-feedback >/dev/null 2>&1; then
    dpkg -s miadi-feedback | sed -n "s/^Version: /installed miadi-feedback /p"
    for c in install music question; do grep -qx /etc/miadi/feedback.d/$c.conf /var/lib/dpkg/info/miadi-feedback.conffiles; done
    miadi-feedback channels | grep -qx "LABEL=feedback:question" && echo "miadi-feedback reads its three channels"
    test -f /usr/lib/systemd/user/miadi-feedback.timer && test ! -e /etc/systemd/user/timers.target.wants/miadi-feedback.timer \
      && echo "the timer is installed and off until a user enables it"
    test -r /usr/share/miadi-feedback/briefs/install.md && test -r /usr/share/miadi-feedback/briefs/question.md
    apt-get remove -y -qq miadi-feedback >/dev/null 2>&1 && test ! -e /usr/bin/miadi-feedback && echo "remove takes the command with it"
  fi

  if dpkg -s miadi-kit >/dev/null 2>&1; then
    dpkg -s miadi-kit | sed -n "s/^Version: /installed miadi-kit /p"
    out=$(miadi-kit update --check)
    for h in claude codex copilot gemini pi; do echo "$out" | grep -q "^$h .* not on PATH$"; done
    echo "$out" | grep -qx "0 would move. Nothing changed." && echo "miadi-kit skips each harness a clean host lacks"
    if miadi-kit update --harness nope 2>/dev/null; then echo "miadi-kit took an unknown harness" >&2; exit 1; fi
    grep -qx "miadi-chronicle-client .*" /usr/share/miadi-kit/seats/codex-terminal && echo "the codex-terminal seat names its plugins"
    if out=$(miadi-kit install --seat codex-terminal --check); then echo "install passed without codex" >&2; exit 1; fi
    echo "$out" | grep -q "^codex .* not on PATH$" && echo "install says a clean host lacks codex"
    if miadi-kit install --seat nope 2>/dev/null; then echo "miadi-kit took an unknown seat" >&2; exit 1; fi
    apt-get remove -y -qq miadi-kit >/dev/null 2>&1 && test ! -e /usr/bin/miadi-kit && echo "remove takes the command with it"
  fi

  if dpkg -s miadi-server >/dev/null 2>&1; then
    test -x /usr/bin/miadi-server
    grep -qx "ExecStart=/usr/bin/miadi-server" /usr/lib/systemd/user/miadi-server.service
    bash /tmp/tests/miadi-server.sh
  fi

  if dpkg -s miadi-node >/dev/null 2>&1; then
    dpkg -s miadi-node | sed -n "s/^Version: /installed miadi-node /p"
    test "$(/usr/lib/miadi-node/bin/node --version)" = "v$(dpkg -s miadi-node | sed -n "s/^Version: \([^-]*\)-.*/\1/p")"
    ! command -v node >/dev/null && ! command -v npm >/dev/null && echo "miadi-node runs from /usr/lib/miadi-node and puts no node or npm on PATH"
  fi

  if dpkg -s miadi-chronicle-client >/dev/null 2>&1; then
    dpkg -s miadi-chronicle-client | sed -n "s/^Version: /installed miadi-chronicle-client /p"
    for cmd in inquiry-weave passages mkepisode mkchapter; do "$cmd" --help >/dev/null; done
    init="{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"initialize\",\"params\":{\"protocolVersion\":\"2024-11-05\",\"capabilities\":{},\"clientInfo\":{\"name\":\"test-install\",\"version\":\"0\"}}}"
    for mcp in inquiry-weave-mcp miadi-voice-mcp medicine-wheel-mcp; do
      (printf "%s\n" "$init"; sleep 3) | timeout 30 "$mcp" 2>/dev/null | grep -q "\"serverInfo\"" || { echo "$mcp did not answer initialize"; exit 1; }
    done
    echo "the client commands answer, and inquiry-weave-mcp, miadi-voice-mcp and medicine-wheel-mcp complete an initialize handshake"
  fi

  if dpkg -s miadi-chronicle-server >/dev/null 2>&1; then
    dpkg -s miadi-chronicle-server | sed -n "s/^Version: /installed miadi-chronicle-server /p"
    for cmd in miadi-hooks-interpret plan-insight-register miadi-transcription miadi-episode-capture; do "$cmd" --help >/dev/null; done
    { miadi-hooks --help 2>&1 || true; } | grep -q "usage: miadi-hooks"
    { miadi-hooks-interpret draft not-an-address 2>&1 || true; } | grep -q "expected a miadi-tmux URI"
    echo "miadi-hooks-interpret draft reads the address with the inquiry-weave it carries"
    miadi-hooks-interpret --help | grep -q "^  timeline" || { echo "miadi-hooks-interpret has no timeline"; exit 1; }
    grep -q "^ExecStart=/bin/bash -c .*/usr/bin/miadi-capture-service" /usr/lib/systemd/user/miadi-capture-service.service
    test -z "$(printf "{}" | miadi-chart-pulse stop)" || { echo "miadi-chart-pulse checked a session with no store"; exit 1; }
    printf "%s" "{\"session_id\":\"install\",\"cwd\":\"/tmp\",\"tool_input\":{\"command\":\"git status\"}}" | MIADI_CHART_PULSE_STORE=/tmp/store miadi-chart-pulse record
    echo "miadi-chart-pulse runs on miadi-node with its module, and checks nothing without a store"
    inbox=$(mktemp -d)
    MIADI_CAPTURE_HOST=127.0.0.1 MIADI_CAPTURE_PORT=8799 MIADI_CAPTURE_INBOX=$inbox miadi-capture-service >/tmp/capture.log 2>&1 &
    capture=$!
    for i in $(seq 1 40); do (exec 3<>/dev/tcp/127.0.0.1/8799) 2>/dev/null && break; sleep 0.5; done
    exec 3<>/dev/tcp/127.0.0.1/8799
    printf "GET /api/captures HTTP/1.0\r\nHost: test\r\n\r\n" >&3
    head -1 <&3 | grep -q " 200 " || { cat /tmp/capture.log; exit 1; }
    exec 3>&-
    kill $capture
    echo "the server commands answer, and miadi-capture-service serves /api/captures"
  fi

  if dpkg -s miadi-tools >/dev/null 2>&1; then
    dpkg -s miadi-tools | sed -n "s/^Version: /installed miadi-tools /p"
    for cmd in cnarrative coaia coaia-narrative composition hermes-conductor hooks-artifact-composer mct miaco miadi-chronicle \
      miadi-media miadi-repomap miadi-rispecs-builder mw-repomap tushell; do "$cmd" --help >/dev/null 2>&1 </dev/null || { echo "$cmd --help failed"; exit 1; }; done
    { llmops 2>&1 || true; } | grep -q "^usage: llmops"
    { miadi-foundations 2>&1 || true; } | grep -q "^miadi-foundations <command>"
    { coaiajs-media-proxy 2>&1 || true; } | grep -q "COAIA_MEDIA_PROXY_API_KEY is required"
    { miadi-media-door 2>&1 || true; } | grep -q "No media configuration"
    coaia fuse skills --help | grep -q "^  push " && coaia fuse topics --help | grep -q "^  assignments "
    init="{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"initialize\",\"params\":{\"protocolVersion\":\"2024-11-05\",\"capabilities\":{},\"clientInfo\":{\"name\":\"test-install\",\"version\":\"0\"}}}"
    for mcp in coaiajs-mcp miadi-rispecs-builder-mcp; do
      (printf "%s\n" "$init"; sleep 3) | timeout 30 "$mcp" 2>/dev/null | grep -q "\"serverInfo\"" || { echo "$mcp did not answer initialize"; exit 1; }
    done
    test ! -e /usr/bin/miadi-factory-runner && echo "the $(dpkg -L miadi-tools | grep -c "^/usr/bin/.") tools answer with no Node on the host, coaiajs-mcp and miadi-rispecs-builder-mcp complete an initialize handshake, and the runner is left to its own unit"
    if dpkg -s miadi-config >/dev/null 2>&1; then
      runuser -u nobody -- env HOME=/tmp miadi-config use-packaged | grep -q "^ok       no npm copy in this account of the [0-9]* packages" && echo "use-packaged finds the packaged commands and no npm copy"
      if miadi-config use-packaged 2>/dev/null; then echo "use-packaged ran as root" >&2; exit 1; fi
    fi
  fi

  if dpkg -s miadi-node >/dev/null 2>&1; then
    installed=$(for p in miadi-tools miadi-chronicle-client miadi-chronicle-server miadi-node; do dpkg -s $p >/dev/null 2>&1 && echo $p; done)
    apt-get remove -y -qq $installed >/dev/null 2>&1
    test ! -e /usr/lib/miadi-node && test ! -e /usr/lib/miadi-chronicle-client && test ! -e /usr/lib/miadi-chronicle-server && test ! -e /usr/lib/miadi-tools && echo "remove takes /usr/lib/miadi-node and what runs on it"
  fi

  if dpkg -s miadi-config >/dev/null 2>&1; then
    apt-get remove -y -qq miadi-config >/dev/null 2>&1 && test -f /etc/miadi/miadi.env && echo "remove keeps the edited conffile"
  fi
'
