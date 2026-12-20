# An interactive bash inside tmux hands tide its unsent line when tide asks, so a draft comes back word for
# word after a reboot (jgwill/Miadi#1319). Installed by miadi-tide.
if [ -n "${BASH_VERSION:-}" ] && [ -n "${TMUX:-}" ] && [ -r /usr/share/miadi-tide/shell/line.bash ]; then
	. /usr/share/miadi-tide/shell/line.bash
fi
