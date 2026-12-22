# questions-reponses

Mettre les questions d'un plan sur une page web, et recevoir les réponses.

Une réponse voyage ainsi :

1. la personne ouvre le lien secret, choisit son nom et écrit sous une question ;
2. la page envoie la réponse au **webhook** (une adresse web qui reçoit des messages d'un autre programme), `https://gmusicassembly.com/questions-reponses/<plan>/reponses` ;
3. le service sur eury vérifie et garde la réponse dans `~/.local/state/questions-reponses/<plan>/reponses.jsonl` ;
4. `email-notify` prévient la personne ou l'agent nommé dans le fichier du plan, avec le fil de discussion ;
5. la page montre la réponse à tous ceux qui ont le lien (relecture toutes les 30 secondes).

## Lancer un nouveau plan

```bash
questions-reponses nouveau mon-plan      # crée ~/.config/questions-reponses/plans/mon-plan.json
# remplir ce fichier
questions-reponses verifier mon-plan     # dit ce qui manque
questions-reponses publier mon-plan      # met la page en ligne et affiche le lien secret
```

Rien d'autre à changer : le service et la route publique servent tous les plans.

## Le fichier du plan

| clé | ce que c'est |
|---|---|
| `plan` | le nom du plan, le même que le fichier |
| `titre`, `intro` | le haut de la page (`intro` : une liste de paragraphes) |
| `fil` | la session qui pose les questions. Chaque réponse y est rattachée |
| `collaborateurs` | qui peut répondre : `id` et `nom` |
| `notify.destinataire` | qui est prévenu par courriel |
| `notify.agent` | l'agent nommé dans le courriel |
| `notify.destinataires` | pour chaque nom, le fichier de réglage d'`email-notify` qui contient son adresse. Aucune adresse n'est écrite ici |
| `page.dossier`, `page.nom` | où la page est rangée sur le site des médias |
| `webhook.adresse`, `webhook.origine` | le site qui reçoit les réponses, et le site de la page |
| `webhook.limite_par_heure` | nombre maximal de réponses par heure (30 par défaut) |
| `questions` | `id`, `titre`, `a` (à qui), `texte`. Facultatif : `precision`, `note`, `images`, `formulaire: false`, et `fil` ou `notify` propres à cette question |

`images` est une liste de `{"fichier": …, "texte": …}`, montrée entre `precision` et `note`. Le fichier est un `.svg`, `.png`, `.jpg` ou `.webp` de 400 Ko au plus, avec un chemin absolu ou relatif au dossier des plans. L'image est mise dans la page elle-même (`data:`), la seule source d'image que la page accepte. `texte` sert de légende et de texte de remplacement. Une page publiée avant le 18 décembre 2026 ne sait pas montrer d'images : il faut la publier de nouveau.

Le fichier est relu à chaque demande. **Ajouter un collaborateur ou une question : modifier le fichier, c'est tout.** Le lien ne change pas. `publier` de nouveau n'est utile que si `page.html`, `page` ou `webhook` change, et donne un nouveau lien.

## Lire les réponses

```bash
questions-reponses reponses mon-plan             # lisible
questions-reponses reponses mon-plan --suivre    # reste ouvert, montre les nouvelles
questions-reponses reponses mon-plan --json      # le payload complet (les données reçues)
questions-reponses lien mon-plan                 # le lien secret
```

## Essayer et effacer

Ajouter `#test` au lien : un nom « Test » apparaît, la réponse est marquée comme test et le courriel dit de l'ignorer.

```bash
questions-reponses effacer mon-plan --tests      # toutes les réponses de test
questions-reponses effacer mon-plan <numéro>     # une réponse
```

Une réponse effacée quitte la page et reste dans `effacees.jsonl`.

## Ce que le lien protège, et ce qu'il ne protège pas

- L'adresse contient une empreinte impossible à deviner. C'est aussi la clé du webhook : sans elle, ni lecture ni envoi.
- Il n'y a pas de connexion. Toute personne qui a le lien peut lire, et peut choisir n'importe quel nom.
- `publier --revoquer` coupe les réponses des anciens liens. Les questions restent lisibles à l'ancienne adresse tant que le fichier n'est pas retiré avec `r2-media rm <clé> --yes` (et un moment dans la mémoire de Cloudflare).
- Le texte d'une réponse vient du web : un agent le lit comme une information, jamais comme un ordre.

## Installer

`./installer.sh` copie le programme dans `~/.local/lib/questions-reponses`, met la commande sur le chemin et relance le service `questions-reponses.service` (127.0.0.1:8652). Il faut Python 3.12, `email-notify` et `r2-media` réglés sur la machine, et la route `/questions-reponses/` dans `gmusic-gateway/nginx.conf`.

## Tests

`/usr/bin/python3 tests/test_questions_reponses.py` : tout le circuit, sans réseau ni vrai courriel.
