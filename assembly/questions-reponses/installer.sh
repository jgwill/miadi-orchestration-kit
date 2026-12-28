#!/bin/sh
# Installe ou met à jour questions-reponses pour ce compte : une copie, la commande, le service.
# Les plans (~/.config/questions-reponses) et les réponses (~/.local/state/questions-reponses)
# ne sont jamais touchés.
set -eu
ici=$(cd "$(dirname "$0")" && pwd)
lib="$HOME/.local/lib/questions-reponses"
mkdir -p "$lib" "$HOME/.local/bin" "$HOME/.config/systemd/user"
install -m 755 "$ici/questions-reponses" "$lib/questions-reponses"
install -m 644 "$ici/page.html" "$ici/exemple.json" "$lib/"
ln -sfn "$lib/questions-reponses" "$HOME/.local/bin/questions-reponses"
install -m 644 "$ici/questions-reponses.service" "$HOME/.config/systemd/user/"
systemctl --user daemon-reload
systemctl --user enable questions-reponses.service
systemctl --user restart questions-reponses.service
sleep 1
curl -fsS http://127.0.0.1:8652/questions-reponses/sante
echo
