#!/usr/bin/env bash
# A long unsent line in a login shell, through a resize and a new tmux server, with the installed tide.
# Runs in test-install.sh's container as an ordinary user; it ends every tmux server of that user.
#   Ref: jgwill/Miadi#1319
set -euo pipefail
[ -f /.dockerenv ] || { echo "run it in test-install.sh's container only" >&2; exit 2; }
cd "$HOME"
export TERM=xterm-256color
name=mctgo-2612200900-t8-a-primer
line="mctgo T8 $name \"$(for i in $(seq 60); do printf 'word%d of a primer, with %d things in it; ' "$i" $((i * 7)); done)end.\""
start() { # start <columns> <rows>: a server whose panes run login shells, as a host's do
	tmux new-session -d -s "$name" -x "$1" -y "$2"
	tmux set-option -g window-size manual
	for _ in $(seq 100); do
		if compgen -G "$HOME/.miadi/navigator/drafts/lines/$(tmux display-message -p -t "$name" '#{pane_pid}').shell" >/dev/null \
			&& tmux capture-pane -p -t "$name" | grep -q '\$ *$'; then return 0; fi
		sleep 0.1
	done
	echo "the login shell did not say it answers" >&2
	exit 1
}
held() { tide drafts list --json --text | jq -rs --arg p "$name:0.0" 'map(select(.pane == $p and .closed_at == null)) | .[0].text'; }
settled() { # wait until the pane draws nothing new
	local now= last= same=0
	for _ in $(seq 200); do
		now=$(tmux capture-pane -p -t "$name")
		if [ "$now" = "$last" ]; then same=$((same + 1)); else same=0; fi
		[ "$same" -lt 5 ] || return 0
		last=$now
		sleep 0.04
	done
}
start 120 34
tmux send-keys -t "$name" -l "$line"
settled
tide drafts observe >/dev/null
[ "$(held)" = "$line" ] || { echo "the draft is not the line" >&2; exit 1; }
tmux resize-window -t "$name" -x 57 -y 31
settled
tide drafts observe >/dev/null
[ "$(held)" = "$line" ] || { echo "the draft changed with the size of its pane" >&2; exit 1; }
tmux kill-server
sleep 1.2 # tmux counts a server's start in whole seconds
start 57 31
tide drafts restore > "$HOME/restore.log" 2>&1 || { cat "$HOME/restore.log" >&2; exit 1; }
grep -q "verified" "$HOME/restore.log" || { cat "$HOME/restore.log" >&2; exit 1; }
tide drafts check
[ "$(held)" = "$line" ] || { echo "the draft is not the line after the restore" >&2; exit 1; }
tmux kill-server
echo "a draft of ${#line} characters: the same after a resize and a new tmux server ($(bash --version | sed -n '1s/.*version \([0-9.]*\).*/bash \1/p'))"
