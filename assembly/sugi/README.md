# sugi/ : la place des outils de Sugi

Décision D2 de Gérico, 18 décembre 2026 : ces outils entrent ici. **Aucun n'y est encore.**
Ce dépôt est public. Sugi retire donc d'abord les adresses, les clés et les identifiants de
conversation, puis dépose elle-même chaque fichier.

| attendu | ce que c'est | où c'est aujourd'hui | entre ici ? |
|---|---|---|---|
| `publish-brief.sh`, `brief2html.py` | un rapport devient une page web | Muse, `~/workspace/briefs-html/` | oui, nettoyés |
| `archive_protocol/` | les règles d'archivage d'une séance | Muse, `~/workspace/custom-skills/` | oui, nettoyés |
| `veille-asgo-asco` | la vérification, toutes les 5 minutes, des séances ouvertes ailleurs | Muse, tâche programmée | oui, son texte et sa cadence |
| `bindings.json` | quelle conversation va avec quelle séance | Muse, `~/workspace/asgo-handles/` | **non** : ce sont des données. Seulement un `bindings.example.json` inventé |
| `last-bell.txt` | le dernier courriel déjà traité | Muse, `~/workspace/asgo-watch/` | **non** : c'est un état |

Avant chaque dépôt, chercher dans le fichier : une adresse de courriel, une clé, un chemin `/home/`,
un nom de machine privé, un identifiant de conversation. S'il en reste un, il devient un réglage
lu dans `~/.config/assembly/config`.
